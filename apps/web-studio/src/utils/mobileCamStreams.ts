const mobileVideoCache = new Map<string, HTMLVideoElement>();
const mobileStreamCache = new Map<string, MediaStream>();
const mobileAudioCache = new Map<string, MediaStream>();
const peerConnections = new Map<string, RTCPeerConnection>();
let studioWs: WebSocket | null = null;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const cb of listeners) cb();
}

export function subscribeMobileStreams(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getMobileCamVideoElement(camId?: string): HTMLVideoElement | null {
  if (camId) {
    const exact = mobileVideoCache.get(camId);
    if (exact && exact.readyState >= 2) return exact;
  }
  for (const video of mobileVideoCache.values()) {
    if (video.readyState >= 2) return video;
  }
  return null;
}

export function getMobileCamStream(camId: string): MediaStream | null {
  return mobileStreamCache.get(camId) ?? null;
}

export function getMobileCamAudioStream(camId: string): MediaStream | null {
  return mobileAudioCache.get(camId) ?? null;
}

export function connectStudioWebRtcSignaling(wsUrl: string): () => void {
  if (!wsUrl) return () => undefined;
  if (studioWs && studioWs.readyState <= 1) {
    return () => undefined;
  }

  const ws = new WebSocket(wsUrl);
  studioWs = ws;

  ws.onopen = () => {
    ws.send(JSON.stringify({ type: 'register-studio' }));
  };

  ws.onmessage = async (event) => {
    try {
      const msg = JSON.parse(event.data as string);

      if (msg.type === 'offer' && msg.camId && msg.offer) {
        const camId = String(msg.camId);
        peerConnections.get(camId)?.close();

        const pc = new RTCPeerConnection();
        peerConnections.set(camId, pc);

        pc.ontrack = async (trackEvent) => {
          const stream = trackEvent.streams[0];
          if (!stream) return;

          if (trackEvent.track.kind === 'audio') {
            mobileAudioCache.set(camId, new MediaStream([trackEvent.track]));
            notifyListeners();
            return;
          }

          mobileStreamCache.set(camId, stream);
          if (stream.getAudioTracks().length > 0) {
            mobileAudioCache.set(camId, new MediaStream(stream.getAudioTracks()));
          }

          const video = document.createElement('video');
          video.muted = true;
          video.playsInline = true;
          video.autoplay = true;
          video.srcObject = stream;
          try {
            await video.play();
          } catch {
            // ignore autoplay
          }
          mobileVideoCache.set(camId, video);
          notifyListeners();
        };

        pc.onicecandidate = (iceEvent) => {
          if (iceEvent.candidate && ws.readyState === WebSocket.OPEN) {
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
        const pc = peerConnections.get(String(msg.camId));
        if (pc) {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
        }
      }
    } catch {
      // ignore signaling error
    }
  };

  ws.onclose = () => {
    if (studioWs === ws) {
      studioWs = null;
    }
  };

  return () => {
    ws.close();
    if (studioWs === ws) studioWs = null;
    for (const pc of peerConnections.values()) pc.close();
    peerConnections.clear();
  };
}
