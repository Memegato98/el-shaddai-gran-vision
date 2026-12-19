import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Plus, Power, Smartphone, X } from 'lucide-react';
import type { Scene, SceneSource } from '@el-shaddai/database';
import type { CamServerInfo, MobileCamInfo, TallyState } from '../types/ipc';
import { getMobileCamStream, subscribeMobileStreams } from '../utils/mobileCamStreams';
import { BrandIcon } from './BrandIcon';

interface MobileCamModalProps {
  isOpen: boolean;
  onClose: () => void;
  serverInfo: CamServerInfo;
  scenes: Scene[];
  defaultSceneId: number | null;
  onStartServer: () => Promise<void>;
  onStopServer: () => Promise<void>;
  onSetTally: (camId: string, tally: TallyState) => Promise<void>;
  onAddToScene: (sceneId: number, cam: MobileCamInfo) => Promise<void>;
}

export const MobileCamModal: React.FC<MobileCamModalProps> = ({
  isOpen,
  onClose,
  serverInfo,
  scenes,
  defaultSceneId,
  onStartServer,
  onStopServer,
  onSetTally,
  onAddToScene,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [targetSceneId, setTargetSceneId] = useState<number | null>(defaultSceneId);
  const [addingCamId, setAddingCamId] = useState<string | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    setTargetSceneId((prev) => {
      if (prev && scenes.some((s) => s.id === prev)) return prev;
      return defaultSceneId ?? scenes[0]?.id ?? null;
    });
  }, [defaultSceneId, scenes]);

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

  useEffect(() => {
    if (!isOpen) return;
    return subscribeMobileStreams(() => setTick((n) => n + 1));
  }, [isOpen]);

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
                <div className="mt-3 text-center space-y-1.5">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      Cámara Móvil (QR)
                    </div>
                    <div className="select-all font-mono text-xs font-bold text-accent-cyan">
                      {serverInfo.url}
                    </div>
                  </div>
                  <div className="border-t border-surface-gray/30 pt-1.5">
                    <div className="text-[10px] uppercase tracking-wider text-accent-gold">
                      Proyector Remoto en Red (TV / Navegador)
                    </div>
                    <div className="select-all font-mono text-[11px] font-semibold text-text-pure">
                      {serverInfo.url}/projector
                    </div>
                  </div>
                  <div className="border-t border-surface-gray/30 pt-1.5">
                    <div className="text-[10px] uppercase tracking-wider text-accent-cyan">
                      Control Remoto Web (Tablet / Celular)
                    </div>
                    <div className="select-all font-mono text-[11px] font-semibold text-text-pure">
                      {serverInfo.url}/remote
                    </div>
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
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-heading text-xs font-bold uppercase tracking-wider text-text-pure">
                Cámaras Conectadas ({serverInfo.cams.length})
              </span>
              {scenes.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Escena destino:</span>
                  <select
                    value={targetSceneId ?? ''}
                    onChange={(e) => setTargetSceneId(Number(e.target.value))}
                    className="rounded-lg border border-surface-gray/60 bg-midnight px-2 py-1 text-xs text-text-pure outline-none focus:border-accent-cyan"
                  >
                    {scenes.map((scene) => (
                      <option key={scene.id} value={scene.id}>
                        {scene.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {serverInfo.cams.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-surface-gray/50 p-6 text-center text-xs text-slate-400">
                Escanea el código QR desde el navegador de tu celular y presiona “Conectar”.
              </div>
            ) : (
              <div className="space-y-3 overflow-y-auto max-h-72 pr-1">
                {serverInfo.cams.map((cam) => {
                  const stream = getMobileCamStream(cam.id);
                  const targetScene = scenes.find((s) => s.id === targetSceneId);
                  let alreadyInScene = false;
                  if (targetScene?.sources_json) {
                    try {
                      const parsed = JSON.parse(targetScene.sources_json) as SceneSource[];
                      alreadyInScene =
                        Array.isArray(parsed) &&
                        parsed.some(
                          (src) =>
                            src.type === 'mobile-cam' &&
                            (src.captureSourceId === cam.id || src.deviceId === cam.id)
                        );
                    } catch {
                      alreadyInScene = false;
                    }
                  }

                  return (
                    <div
                      key={cam.id}
                      className="rounded-xl border border-surface-gray/50 bg-midnight/90 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-text-pure">{cam.name}</div>
                          <div className="text-[10px] text-slate-400">ID: {cam.id}</div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {targetSceneId != null && (
                            <button
                              type="button"
                              disabled={alreadyInScene || addingCamId === cam.id}
                              onClick={async () => {
                                setAddingCamId(cam.id);
                                try {
                                  await onAddToScene(targetSceneId, cam);
                                } finally {
                                  setAddingCamId(null);
                                }
                              }}
                              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                                alreadyInScene
                                  ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                  : 'bg-accent-blue text-text-pure hover:bg-accent-blue/90'
                              }`}
                            >
                              {alreadyInScene ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  En {targetScene?.name}
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3.5 w-3.5" />
                                  Enviar a Escena
                                </>
                              )}
                            </button>
                          )}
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
