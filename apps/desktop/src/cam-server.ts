import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { app } from 'electron';
import { WebSocketServer, type WebSocket } from 'ws';
import type { MobileCamInfo, TallyState } from './ipc-channels';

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

export function getLocalLanIp(): string {
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        return entry.address;
      }
    }
  }
  return '127.0.0.1';
}

export class MobileCamServer {
  private server: http.Server | null = null;
  private wss: WebSocketServer | null = null;
  private cams = new Map<string, ConnectedCam>();
  private studioSockets = new Set<WebSocket>();
  private port = 4173;
  private onCamsChanged: (cams: MobileCamInfo[]) => void;

  constructor(onCamsChanged: (cams: MobileCamInfo[]) => void) {
    this.onCamsChanged = onCamsChanged;
  }

  public start(port = 4173): Promise<{ port: number; url: string; wsUrl: string }> {
    if (this.server) {
      const ip = getLocalLanIp();
      return Promise.resolve({
        port: this.port,
        url: `http://${ip}:${this.port}`,
        wsUrl: `ws://${ip}:${this.port}`,
      });
    }

    this.port = port;
    const distDir = app.isPackaged
      ? path.join(process.resourcesPath, 'mobile-cam', 'dist')
      : path.resolve(__dirname, '../../mobile-cam/dist');

    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        const reqUrl = (req.url ?? '/').split('?')[0] ?? '/';
        const relPath = reqUrl === '/' ? 'index.html' : reqUrl.replace(/^\/+/, '');
        const filePath = path.join(distDir, relPath);

        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          const ext = path.extname(filePath);
          res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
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
      });

      const wss = new WebSocketServer({ server });
      wss.on('connection', (ws) => this.handleConnection(ws));

      server.on('error', (err) => reject(err));
      server.listen(this.port, '0.0.0.0', () => {
        this.server = server;
        this.wss = wss;
        const ip = getLocalLanIp();
        resolve({
          port: this.port,
          url: `http://${ip}:${this.port}`,
          wsUrl: `ws://${ip}:${this.port}`,
        });
      });
    });
  }

  private handleConnection(ws: WebSocket): void {
    let registeredCamId: string | null = null;
    let isStudio = false;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());

        if (msg.type === 'register-studio') {
          isStudio = true;
          this.studioSockets.add(ws);
          ws.send(JSON.stringify({ type: 'cam-list', cams: this.getConnectedCams() }));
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
      if (isStudio) {
        this.studioSockets.delete(ws);
      }
      if (registeredCamId) {
        this.cams.delete(registeredCamId);
        this.notifyCamsChanged();
      }
    });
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
    this.onCamsChanged([]);
  }
}
