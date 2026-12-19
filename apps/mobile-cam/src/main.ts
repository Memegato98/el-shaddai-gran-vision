type TallyState = 'off' | 'preview' | 'program';

const videoEl = document.getElementById('local-video') as HTMLVideoElement;
const statusEl = document.getElementById('status-text') as HTMLElement;
const tallyBadge = document.getElementById('tally-badge') as HTMLElement;
const tallyBorder = document.getElementById('tally-border') as HTMLElement;
const camNameInput = document.getElementById('cam-name') as HTMLInputElement;
const btnConnect = document.getElementById('btn-connect') as HTMLButtonElement;
const btnFlip = document.getElementById('btn-flip') as HTMLButtonElement;

let facingMode: 'environment' | 'user' = 'environment';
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

async function startCamera(): Promise<void> {
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
  }
  stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  });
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
  pc = new RTCPeerConnection();
  if (stream) {
    for (const track of stream.getTracks()) {
      pc.addTrack(track, stream);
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

btnFlip.addEventListener('click', async () => {
  facingMode = facingMode === 'environment' ? 'user' : 'environment';
  await startCamera();
  if (ws && ws.readyState === WebSocket.OPEN) {
    await createAndSendOffer();
  }
});

startCamera().catch(() => {
  statusEl.textContent = 'Permite acceso a cámara para continuar';
});
