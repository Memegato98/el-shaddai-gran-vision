import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Power, Smartphone, X } from 'lucide-react';
import type { CamServerInfo, TallyState } from '../types/ipc';
import { BrandIcon } from './BrandIcon';

interface MobileCamModalProps {
  isOpen: boolean;
  onClose: () => void;
  serverInfo: CamServerInfo;
  onStartServer: () => Promise<void>;
  onStopServer: () => Promise<void>;
  onSetTally: (camId: string, tally: TallyState) => Promise<void>;
}

export const MobileCamModal: React.FC<MobileCamModalProps> = ({
  isOpen,
  onClose,
  serverInfo,
  onStartServer,
  onStopServer,
  onSetTally,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!serverInfo.running || !serverInfo.url) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(serverInfo.url, {
      width: 220,
      margin: 2,
      color: { dark: '#0B132B', light: '#FFFFFF' },
    }).then(setQrDataUrl);
  }, [serverInfo.running, serverInfo.url]);

  // Connect studio WebSocket to receive WebRTC streams from mobile cams
  useEffect(() => {
    if (!isOpen || !serverInfo.running || !serverInfo.wsUrl) return;

    const ws = new WebSocket(serverInfo.wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'register-studio' }));
    };

    ws.onmessage = async (event) => {
      const msg = JSON.parse(event.data as string);

      if (msg.type === 'offer' && msg.camId && msg.offer) {
        const camId = String(msg.camId);
        peersRef.current.get(camId)?.close();

        const pc = new RTCPeerConnection();
        peersRef.current.set(camId, pc);

        pc.ontrack = (trackEvent) => {
          const stream = trackEvent.streams[0];
          if (stream) {
            setRemoteStreams((prev) => ({ ...prev, [camId]: stream }));
          }
        };

        pc.onicecandidate = (iceEvent) => {
          if (iceEvent.candidate) {
            ws.send(
              JSON.stringify({
                type: 'ice-candidate',
                camId,
                target: 'cam',
                candidate: iceEvent.candidate,
              })
            );
          }
        };

        await pc.setRemoteDescription(new RTCSessionDescription(msg.offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        ws.send(JSON.stringify({ type: 'answer', camId, answer }));
      } else if (msg.type === 'ice-candidate' && msg.camId && msg.candidate) {
        const pc = peersRef.current.get(String(msg.camId));
        if (pc) {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
        }
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
      for (const pc of peersRef.current.values()) {
        pc.close();
      }
      peersRef.current.clear();
    };
  }, [isOpen, serverInfo.running, serverInfo.wsUrl]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-3xl rounded-2xl border border-surface-gray/60 bg-midnight p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-surface-gray/40 pb-3">
          <div className="flex items-center gap-2.5">
            <BrandIcon name="07-camara-ip" className="h-6 w-6" />
            <div>
              <h3 className="font-heading text-base font-bold text-text-pure">
                Cámaras Móviles por QR / WebRTC
              </h3>
              <p className="text-xs text-slate-400">
                Conecta celulares en la misma red Wi-Fi sin instalar aplicaciones
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-text-pure"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-12 gap-5">
          {/* Left: QR Code & Server Control */}
          <div className="col-span-12 flex flex-col items-center justify-between rounded-2xl border border-surface-gray/40 bg-slate-900/70 p-4 md:col-span-5">
            {serverInfo.running && qrDataUrl ? (
              <>
                <div className="rounded-xl bg-white p-2.5 shadow-glow-cyan">
                  <img src={qrDataUrl} alt="QR Cámara Móvil" className="h-44 w-44" />
                </div>
                <div className="mt-3 text-center">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    URL Local LAN
                  </div>
                  <div className="mt-0.5 select-all font-mono text-xs font-bold text-accent-cyan">
                    {serverInfo.url}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex h-52 flex-col items-center justify-center text-center text-xs text-slate-400">
                <Smartphone className="mb-2 h-10 w-10 text-surface-gray" />
                Inicia el servidor WebRTC local para generar el código QR.
              </div>
            )}

            <button
              type="button"
              onClick={serverInfo.running ? onStopServer : onStartServer}
              className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 font-heading text-xs font-bold uppercase tracking-wider transition ${
                serverInfo.running
                  ? 'border border-red-500/50 bg-red-500/15 text-red-300 hover:bg-red-500/25'
                  : 'bg-accent-blue text-text-pure shadow-glow-blue hover:bg-accent-blue/90'
              }`}
            >
              <Power className="h-4 w-4" />
              {serverInfo.running ? 'Detener Servidor LAN' : 'Iniciar Servidor QR'}
            </button>
          </div>

          {/* Right: Connected Mobile Cams + Tally */}
          <div className="col-span-12 flex flex-col rounded-2xl border border-surface-gray/40 bg-slate-900/70 p-4 md:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-heading text-xs font-bold uppercase tracking-wider text-text-pure">
                Cámaras Conectadas ({serverInfo.cams.length})
              </span>
              <span className="text-[11px] text-accent-gold">Control Tally en Vivo</span>
            </div>

            {serverInfo.cams.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-surface-gray/50 p-6 text-center text-xs text-slate-400">
                Escanea el código QR desde el navegador de tu celular y presiona “Conectar”.
              </div>
            ) : (
              <div className="space-y-3 overflow-y-auto max-h-72 pr-1">
                {serverInfo.cams.map((cam) => {
                  const stream = remoteStreams[cam.id];
                  return (
                    <div
                      key={cam.id}
                      className="rounded-xl border border-surface-gray/50 bg-midnight/90 p-3"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-sm font-semibold text-text-pure">{cam.name}</div>
                          <div className="text-[10px] text-slate-400">ID: {cam.id}</div>
                        </div>
                        <div className="flex gap-1.5">
                          {(['off', 'preview', 'program'] as TallyState[]).map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => onSetTally(cam.id, t)}
                              className={`rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase transition ${
                                cam.tally === t
                                  ? t === 'program'
                                    ? 'bg-red-600 text-text-pure'
                                    : t === 'preview'
                                      ? 'bg-accent-cyan text-midnight'
                                      : 'bg-surface-gray text-text-pure'
                                  : 'bg-slate-800 text-slate-400 hover:text-text-pure'
                              }`}
                            >
                              {t === 'program' ? 'Al Aire' : t === 'preview' ? 'PVW' : 'Off'}
                            </button>
                          ))}
                        </div>
                      </div>

                      {stream && (
                        <video
                          autoPlay
                          playsInline
                          muted
                          ref={(el) => {
                            if (el && el.srcObject !== stream) {
                              el.srcObject = stream;
                            }
                          }}
                          className="mt-2.5 aspect-video w-full rounded-lg border border-surface-gray/40 bg-black object-cover"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
