type TallyState = 'off' | 'preview' | 'program';

const videoEl = document.getElementById('local-video') as HTMLVideoElement;
const statusEl = document.getElementById('status-text') as HTMLElement;
const tallyBadge = document.getElementById('tally-badge') as HTMLElement;
const tallyBorder = document.getElementById('tally-border') as HTMLElement;
const camNameInput = document.getElementById('cam-name') as HTMLInputElement;
const btnConnect = document.getElementById('btn-connect') as HTMLButtonElement;
const btnMic = document.getElementById('btn-mic') as HTMLButtonElement;
const btnFlip = document.getElementById('btn-flip') as HTMLButtonElement;
const qualitySelect = document.getElementById('quality-select') as HTMLSelectElement;

let facingMode: 'environment' | 'user' = 'environment';
let micEnabled = false;
let stream: MediaStream | null = null;
let ws: WebSocket | null = null;
let pc: RTCPeerConnection | null = null;
const camId = `cam-${Math.random().toString(36).slice(2, 8)}`;

function setTally(state: TallyState): void {
  tallyBorder.className = state === 'off' ? '' : state;
  tallyBadge.className = state === 'off' ? '' : state;
  tallyBadge.textContent =
    state === 'program' ? 'AL AIRE' : state === 'preview' ? 'PREVIEW' : 'STANDBY';
}

function getQualityConfig() {
  const q = qualitySelect?.value || '720';
  if (q === '540') return { width: 960, height: 540, bitrate: 2_500_000 };
  if (q === '1080') return { width: 1920, height: 1080, bitrate: 7_500_000 };
  return { width: 1280, height: 720, bitrate: 4_500_000 };
}

async function startCamera(): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('La cámara requiere HTTPS. Acepta el certificado de seguridad.');
  }
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
  }
  const q = getQualityConfig();
  const audioConstraint = micEnabled
    ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    : false;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode,
        width: { ideal: q.width, min: q.width >= 1280 ? 1280 : 960 },
        height: { ideal: q.height, min: q.height >= 720 ? 720 : 540 },
        frameRate: { ideal: 30, max: 30 },
      },
      audio: audioConstraint,
    });
  } catch {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
      audio: audioConstraint,
    });
  }
  videoEl.srcObject = stream;
}

async function connectToStudio(): Promise<void> {
  if (!stream) {
    await startCamera();
  }

  const wsProtocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${wsProtocol}//${location.host}`);

  ws.onopen = () => {
    statusEl.textContent = 'Conectado al Estudio';
    btnConnect.textContent = 'Conectado';
    ws?.send(
      JSON.stringify({
        type: 'register-cam',
        camId,
        name: camNameInput.value.trim() || 'Cámara Móvil',
      })
    );
  };

  ws.onmessage = async (event) => {
    const msg = JSON.parse(event.data as string);
    if (msg.type === 'tally-update') {
      setTally(msg.tally as TallyState);
    } else if (msg.type === 'request-offer') {
      await createAndSendOffer();
    } else if (msg.type === 'answer' && pc) {
      await pc.setRemoteDescription(new RTCSessionDescription(msg.answer));
    } else if (msg.type === 'ice-candidate' && pc && msg.candidate) {
      await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
    }
  };

  ws.onclose = () => {
    statusEl.textContent = 'Desconectado';
    btnConnect.textContent = 'Conectar';
    setTally('off');
  };
}

async function createAndSendOffer(): Promise<void> {
  pc?.close();
  pc = new RTCPeerConnection({ iceServers: [] });
  if (stream) {
    for (const track of stream.getTracks()) {
      if ('contentHint' in track) {
        track.contentHint = 'motion';
      }
      const sender = pc.addTrack(track, stream);
      if (track.kind === 'video') {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) {
          params.encodings = [{}];
        }
        params.encodings[0]!.maxBitrate = getQualityConfig().bitrate;
        params.encodings[0]!.maxFramerate = 30;
        params.encodings[0]!.scaleResolutionDownBy = 1.0;
        params.degradationPreference = 'maintain-resolution';
        sender.setParameters(params).catch(() => undefined);
      }
    }
    const caps = RTCRtpReceiver.getCapabilities?.('video');
    if (caps?.codecs) {
      const h264 = caps.codecs.filter((c) => c.mimeType.toLowerCase() === 'video/h264');
      const others = caps.codecs.filter((c) => c.mimeType.toLowerCase() !== 'video/h264');
      if (h264.length > 0) {
        for (const t of pc.getTransceivers()) {
          if (t.sender?.track?.kind === 'video' && 'setCodecPreferences' in t) {
            t.setCodecPreferences([...h264, ...others]);
          }
        }
      }
    }
  }
  pc.onicecandidate = (e) => {
    if (e.candidate) {
      ws?.send(
        JSON.stringify({
          type: 'ice-candidate',
          camId,
          target: 'studio',
          candidate: e.candidate,
        })
      );
    }
  };

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  ws?.send(
    JSON.stringify({
      type: 'offer',
      camId,
      offer,
    })
  );
}

btnConnect.addEventListener('click', () => {
  connectToStudio().catch((err) => {
    statusEl.textContent = `Error: ${(err as Error).message}`;
  });
});

btnMic.addEventListener('click', async () => {
  micEnabled = !micEnabled;
  btnMic.textContent = micEnabled ? 'Mic: On' : 'Mic: Off';
  await startCamera();
  if (ws && ws.readyState === WebSocket.OPEN) {
    await createAndSendOffer();
  }
});

btnFlip.addEventListener('click', async () => {
  facingMode = facingMode === 'environment' ? 'user' : 'environment';
  await startCamera();
  if (ws && ws.readyState === WebSocket.OPEN) {
    await createAndSendOffer();
  }
});

qualitySelect?.addEventListener('change', async () => {
  await startCamera();
  if (ws && ws.readyState === WebSocket.OPEN) {
    await createAndSendOffer();
  }
});

startCamera().catch(() => {
  statusEl.textContent = 'Permite acceso a cámara para continuar';
});
