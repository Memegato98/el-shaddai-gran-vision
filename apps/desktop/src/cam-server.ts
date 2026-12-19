import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { app } from 'electron';
import selfsigned from 'selfsigned';
import { WebSocketServer, type WebSocket } from 'ws';
import type {
  MobileCamInfo,
  NetworkInterfaceInfo,
  ProjectorState,
  TallyState,
} from './ipc-channels';

interface ConnectedCam {
  info: MobileCamInfo;
  socket: WebSocket;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const VIRTUAL_IFACE_PATTERN =
  /tailscale|zerotier|vethernet|wsl|hyper-v|virtualbox|vmware|docker|loopback|tun|tap/i;

export function listNetworkInterfaces(): NetworkInterfaceInfo[] {
  const interfaces = os.networkInterfaces();
  const list: NetworkInterfaceInfo[] = [];

  for (const [name, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    const isVirtual = VIRTUAL_IFACE_PATTERN.test(name);
    for (const entry of entries) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      if (entry.address.startsWith('169.254.')) continue;
      list.push({ name, address: entry.address, isVirtual });
    }
  }

  return list;
}

export function getLocalLanIp(preferredIp?: string): string {
  const list = listNetworkInterfaces();
  if (preferredIp && preferredIp !== 'auto') {
    const exact = list.find((i) => i.address === preferredIp);
    if (exact) return exact.address;
  }

  const scored = list.map((item) => {
    let score = 0;
    if (!item.isVirtual) score += 100;
    if (/wi-?fi|wlan|wireless/i.test(item.name)) score += 30;
    else if (/ethernet|eth\d|en\d/i.test(item.name)) score += 20;
    if (item.address.startsWith('192.168.')) score += 15;
    else if (item.address.startsWith('10.')) score += 10;
    return { address: item.address, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.address ?? '127.0.0.1';
}

export interface RemoteSceneItem {
  id: number;
  name: string;
}

function buildRemoteControlHtml(): string {
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>El Shaddai — Control Remoto</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #0B132B; color: #fff; font-family: system-ui, sans-serif; padding: 14px; }
    h1 { font-size: 16px; color: #D4AF37; margin-bottom: 4px; }
    .sub { font-size: 12px; color: #94A3B8; margin-bottom: 14px; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 16px; }
    button { border: 1px solid #334155; background: #13224A; color: #fff; border-radius: 12px; padding: 14px 10px; font-weight: 700; font-size: 14px; cursor: pointer; }
    button.primary { background: #00A3FF; border-color: #00E5FF; }
    button.danger { background: #991B1B; border-color: #EF4444; }
    .sec-title { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #00E5FF; margin: 10px 0 8px; }
  </style>
</head>
<body>
  <h1>EL SHADDAI — CONTROL REMOTO</h1>
  <div id="status" class="sub">Conectando...</div>
  <div class="sec-title">Acciones Rápidas</div>
  <div class="grid">
    <button class="primary" onclick="sendCmd({action:'transition'})">Transicionar al Aire</button>
    <button onclick="sendCmd({action:'transition',mode:'cut'})">Cut Rápido</button>
    <button class="danger" onclick="sendCmd({action:'clear-screen'})">Limpiar Pantalla</button>
    <button onclick="sendCmd({action:'toggle-mute',channelId:'mic-pulpit'})">Mute / Unmute Mic</button>
  </div>
  <div class="sec-title">Escenas</div>
  <div id="scenes" class="grid"></div>
  <script>
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(proto + '//' + location.host);
    ws.onopen = () => {
      document.getElementById('status').textContent = 'Conectado al Estudio';
      ws.send(JSON.stringify({ type: 'register-remote' }));
    };
    ws.onclose = () => { document.getElementById('status').textContent = 'Desconectado'; };
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === 'remote-state' && Array.isArray(msg.scenes)) {
        const el = document.getElementById('scenes');
        el.innerHTML = '';
        msg.scenes.forEach(s => {
          const b = document.createElement('button');
          b.textContent = s.name;
          b.onclick = () => sendCmd({ action: 'set-program', sceneId: s.id });
          el.appendChild(b);
        });
      }
    };
    function sendCmd(cmd) {
      if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'remote-command', command: cmd }));
    }
  </script>
</body>
</html>`;
}

function buildLanProjectorHtml(): string {
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>El Shaddai — Proyector en Red</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: radial-gradient(circle at 50% 45%, #13224A, #0B132B 70%);
      color: #FFFFFF;
      font-family: system-ui, -apple-system, sans-serif;
      height: 100vh;
      width: 100vw;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 6vw;
    }
    body.blank { background: #000000; }
    .badge {
      display: inline-block;
      border: 1px solid rgba(212,175,55,0.5);
      background: rgba(212,175,55,0.12);
      color: #D4AF37;
      padding: 8px 22px;
      border-radius: 999px;
      font-size: clamp(16px, 2vw, 26px);
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      margin-bottom: 28px;
    }
    .lines {
      font-size: clamp(28px, 4.2vw, 56px);
      font-weight: 600;
      line-height: 1.32;
      max-width: 1200px;
      white-space: pre-line;
    }
    .ref {
      margin-top: 28px;
      color: #D4AF37;
      font-size: clamp(20px, 2.5vw, 34px);
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
    .lt {
      position: fixed;
      bottom: 36px;
      left: 48px;
      background: rgba(11,19,43,0.92);
      border: 2px solid #D4AF37;
      border-radius: 16px;
      padding: 16px 28px;
      text-align: left;
      max-width: 70vw;
    }
    .lt-title { color: #D4AF37; font-size: clamp(20px, 2.2vw, 32px); font-weight: 700; }
    .lt-sub { color: #FFFFFF; font-size: clamp(15px, 1.5vw, 22px); margin-top: 4px; }
    .status {
      position: fixed;
      top: 10px;
      right: 14px;
      font-size: 11px;
      color: rgba(255,255,255,0.35);
    }
  </style>
</head>
<body>
  <div id="status" class="status">Conectando...</div>
  <div id="stage"></div>
  <div id="lt"></div>
  <script>
    const stage = document.getElementById('stage');
    const ltEl = document.getElementById('lt');
    const statusEl = document.getElementById('status');

    function render(state) {
      const p = state && state.payload ? state.payload : { kind: 'logo', title: 'El Shaddai Gran Visión' };
      document.body.className = p.kind === 'blank' ? 'blank' : '';
      ltEl.innerHTML = '';
      if (p.kind === 'blank') {
        stage.innerHTML = '';
        return;
      }
      if (p.kind === 'logo') {
        stage.innerHTML = '<div class="badge">El Shaddai Gran Visión</div><div class="lines">' + (p.subtitle || 'Bienvenidos a la Casa del Señor') + '</div>';
      } else if (p.kind === 'verse') {
        const txt = (p.lines || []).join(' ');
        const fs = txt.length > 280 ? 'clamp(18px, 2.5vw, 32px)' : txt.length > 140 ? 'clamp(22px, 3.2vw, 42px)' : 'clamp(28px, 4.2vw, 56px)';
        stage.innerHTML = '<div class="lines" style="font-size:' + fs + '">“' + txt + '”</div>' + (p.reference ? '<div class="ref">' + p.reference + '</div>' : '');
      } else if (p.kind === 'hymn') {
        const txt = (p.lines || []).join('\\n');
        const fs = txt.length > 240 ? 'clamp(18px, 2.5vw, 32px)' : txt.length > 130 ? 'clamp(22px, 3.2vw, 42px)' : 'clamp(26px, 4vw, 52px)';
        stage.innerHTML = (p.title ? '<div class="badge">' + p.title + (p.subtitle ? ' • ' + p.subtitle : '') + '</div>' : '') + '<div class="lines" style="font-size:' + fs + '">' + txt + '</div>';
      }
      if (p.lowerThird) {
        ltEl.innerHTML = '<div class="lt"><div class="lt-title">' + p.lowerThird.title + '</div>' + (p.lowerThird.subtitle ? '<div class="lt-sub">' + p.lowerThird.subtitle + '</div>' : '') + '</div>';
      }
    }

    function connect() {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(proto + '//' + location.host);
      ws.onopen = () => {
        statusEl.textContent = 'En línea';
        ws.send(JSON.stringify({ type: 'register-projector' }));
      };
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'projector-state') render(msg.state);
      };
      ws.onclose = () => {
        statusEl.textContent = 'Reconectando...';
        setTimeout(connect, 2000);
      };
    }
    connect();
  </script>
</body>
</html>`;
}

export class MobileCamServer {
  private server: https.Server | null = null;
  private wss: WebSocketServer | null = null;
  private cams = new Map<string, ConnectedCam>();
  private studioSockets = new Set<WebSocket>();
  private projectorSockets = new Set<WebSocket>();
  private remoteSockets = new Set<WebSocket>();
  private latestProjectorState: ProjectorState | null = null;
  private latestScenes: RemoteSceneItem[] = [];
  private port = 4173;
  private onCamsChanged: (cams: MobileCamInfo[]) => void;
  private onRemoteCommand?: (cmd: Record<string, unknown>) => void;

  constructor(
    onCamsChanged: (cams: MobileCamInfo[]) => void,
    onRemoteCommand?: (cmd: Record<string, unknown>) => void
  ) {
    this.onCamsChanged = onCamsChanged;
    this.onRemoteCommand = onRemoteCommand;
  }

  public setRemoteScenes(scenes: RemoteSceneItem[]): void {
    this.latestScenes = scenes;
    const payload = JSON.stringify({ type: 'remote-state', scenes });
    for (const sock of this.remoteSockets) {
      if (sock.readyState === 1) sock.send(payload);
    }
  }

  public async start(options?: {
    port?: number;
    preferredIp?: string;
  }): Promise<{ port: number; url: string; projectorUrl: string; wsUrl: string }> {
    const port = options?.port ?? 4173;
    const ip = getLocalLanIp(options?.preferredIp);

    if (this.server) {
      return {
        port: this.port,
        url: `https://${ip}:${this.port}`,
        projectorUrl: `https://${ip}:${this.port}/projector`,
        wsUrl: `wss://127.0.0.1:${this.port}`,
      };
    }

    this.port = port;
    const distDir = app.isPackaged
      ? path.join(process.resourcesPath, 'mobile-cam', 'dist')
      : path.resolve(__dirname, '../../mobile-cam/dist');

    const pems = await selfsigned.generate(
      [{ name: 'commonName', value: ip }],
      {
        algorithm: 'sha256',
        extensions: [
          {
            name: 'subjectAltName',
            altNames: [
              { type: 7, ip },
              { type: 7, ip: '127.0.0.1' },
            ],
          },
        ],
      }
    );

    return new Promise((resolve, reject) => {
      const server = https.createServer(
        { key: pems.private, cert: pems.cert },
        (req, res) => {
          const reqUrl = (req.url ?? '/').split('?')[0] ?? '/';
          if (reqUrl === '/projector' || reqUrl === '/projector/') {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(buildLanProjectorHtml());
            return;
          }
          if (reqUrl === '/remote' || reqUrl === '/remote/') {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(buildRemoteControlHtml());
            return;
          }

          const relPath = reqUrl === '/' ? 'index.html' : reqUrl.replace(/^\/+/, '');
          const filePath = path.join(distDir, relPath);

          if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
            const ext = path.extname(filePath);
            res.writeHead(200, {
              'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
            });
            fs.createReadStream(filePath).pipe(res);
            return;
          }

          const fallbackIndex = path.join(distDir, 'index.html');
          if (fs.existsSync(fallbackIndex)) {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            fs.createReadStream(fallbackIndex).pipe(res);
            return;
          }

          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            '<html><body style="background:#0B132B;color:#fff;font-family:sans-serif;padding:24px;"><h2>El Shaddai Mobile Cam</h2><p>Ejecuta <code>pnpm --filter @el-shaddai/mobile-cam build</code> para servir la PWA.</p></body></html>'
          );
        }
      );

      const wss = new WebSocketServer({ server });
      wss.on('connection', (ws) => this.handleConnection(ws));

      server.on('error', (err) => reject(err));
      server.listen(this.port, '0.0.0.0', () => {
        this.server = server;
        this.wss = wss;
        resolve({
          port: this.port,
          url: `https://${ip}:${this.port}`,
          projectorUrl: `https://${ip}:${this.port}/projector`,
          wsUrl: `wss://127.0.0.1:${this.port}`,
        });
      });
    });
  }

  private handleConnection(ws: WebSocket): void {
    let registeredCamId: string | null = null;
    let isStudio = false;
    let isProjector = false;
    let isRemote = false;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());

        if (msg.type === 'register-remote') {
          isRemote = true;
          this.remoteSockets.add(ws);
          ws.send(JSON.stringify({ type: 'remote-state', scenes: this.latestScenes }));
          return;
        }

        if (msg.type === 'remote-command' && msg.command) {
          this.onRemoteCommand?.(msg.command as Record<string, unknown>);
          return;
        }

        if (msg.type === 'register-projector') {
          isProjector = true;
          this.projectorSockets.add(ws);
          if (this.latestProjectorState) {
            ws.send(JSON.stringify({ type: 'projector-state', state: this.latestProjectorState }));
          }
          return;
        }

        if (msg.type === 'register-studio') {
          isStudio = true;
          this.studioSockets.add(ws);
          ws.send(JSON.stringify({ type: 'cam-list', cams: this.getConnectedCams() }));
          for (const cam of this.cams.values()) {
            if (cam.socket.readyState === 1) {
              cam.socket.send(JSON.stringify({ type: 'request-offer' }));
            }
          }
          return;
        }

        if (msg.type === 'register-cam') {
          const camId = String(msg.camId);
          registeredCamId = camId;
          const info: MobileCamInfo = {
            id: camId,
            name: String(msg.name || 'Cámara Móvil'),
            tally: 'off',
            connectedAt: new Date().toISOString(),
          };
          this.cams.set(camId, { info, socket: ws });
          this.notifyCamsChanged();
          ws.send(JSON.stringify({ type: 'request-offer' }));
          return;
        }

        if (msg.type === 'offer' || (msg.type === 'ice-candidate' && msg.target === 'studio')) {
          for (const studio of this.studioSockets) {
            if (studio.readyState === 1) {
              studio.send(JSON.stringify(msg));
            }
          }
          return;
        }

        if (msg.type === 'answer' || (msg.type === 'ice-candidate' && msg.target === 'cam')) {
          const cam = this.cams.get(String(msg.camId));
          if (cam && cam.socket.readyState === 1) {
            cam.socket.send(JSON.stringify(msg));
          }
        }
      } catch {
        // Ignore malformed JSON signaling messages
      }
    });

    ws.on('close', () => {
      if (isStudio) this.studioSockets.delete(ws);
      if (isProjector) this.projectorSockets.delete(ws);
      if (registeredCamId) {
        this.cams.delete(registeredCamId);
        this.notifyCamsChanged();
      }
    });
  }

  public broadcastProjector(state: ProjectorState): void {
    this.latestProjectorState = state;
    const msg = JSON.stringify({ type: 'projector-state', state });
    for (const sock of this.projectorSockets) {
      if (sock.readyState === 1) {
        sock.send(msg);
      }
    }
  }

  public setTally(camId: string, tally: TallyState): MobileCamInfo[] {
    const cam = this.cams.get(camId);
    if (cam) {
      cam.info = { ...cam.info, tally };
      if (cam.socket.readyState === 1) {
        cam.socket.send(JSON.stringify({ type: 'tally-update', tally }));
      }
      this.notifyCamsChanged();
    }
    return this.getConnectedCams();
  }

  public getConnectedCams(): MobileCamInfo[] {
    return Array.from(this.cams.values()).map((c) => c.info);
  }

  private notifyCamsChanged(): void {
    const list = this.getConnectedCams();
    this.onCamsChanged(list);
    for (const studio of this.studioSockets) {
      if (studio.readyState === 1) {
        studio.send(JSON.stringify({ type: 'cam-list', cams: list }));
      }
    }
  }

  public stop(): void {
    this.wss?.close();
    this.server?.close();
    this.wss = null;
    this.server = null;
    this.cams.clear();
    this.studioSockets.clear();
    this.projectorSockets.clear();
    this.remoteSockets.clear();
    this.onCamsChanged([]);
  }
}
