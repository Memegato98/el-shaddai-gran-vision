import { execFile, spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import { safeStorage } from 'electron';
import type { StreamTarget } from '@el-shaddai/database';
import type { EncoderInfo, HardwareEncoder, StreamState } from './ipc-channels';

export function encryptStreamKey(rawKey: string): string {
  if (!rawKey || rawKey.startsWith('enc:')) return rawKey;
  if (safeStorage.isEncryptionAvailable()) {
    const buf = safeStorage.encryptString(rawKey);
    return `enc:${buf.toString('base64')}`;
  }
  return rawKey;
}

export function decryptStreamKey(storedKey: string): string {
  if (!storedKey.startsWith('enc:')) return storedKey;
  if (safeStorage.isEncryptionAvailable()) {
    try {
      const buf = Buffer.from(storedKey.slice(4), 'base64');
      return safeStorage.decryptString(buf);
    } catch {
      return storedKey;
    }
  }
  return storedKey;
}

export function detectHardwareEncoders(): Promise<EncoderInfo> {
  return new Promise((resolve) => {
    execFile('ffmpeg', ['-hide_banner', '-encoders'], { timeout: 4000 }, (err, stdout) => {
      if (err) {
        resolve({
          ffmpegAvailable: false,
          recommended: 'libx264',
          available: ['libx264'],
        });
        return;
      }

      const candidates: HardwareEncoder[] = ['h264_nvenc', 'h264_qsv', 'h264_vaapi', 'libx264'];
      const available = candidates.filter((enc) => stdout.includes(enc));
      const recommended = available[0] ?? 'libx264';

      resolve({
        ffmpegAvailable: true,
        recommended,
        available: available.length > 0 ? available : ['libx264'],
      });
    });
  });
}

export class FfmpegStreamManager {
  private proc: ChildProcessByStdio<Writable, null, Readable> | null = null;
  private startTime = 0;
  private state: StreamState = {
    isStreaming: false,
    encoderUsed: 'libx264',
    fps: 0,
    droppedFrames: 0,
    bitrateKbps: 0,
    uptimeSec: 0,
    activeTargetsCount: 0,
    lastError: null,
  };
  private onStateChanged: (state: StreamState) => void;

  constructor(onStateChanged: (state: StreamState) => void) {
    this.onStateChanged = onStateChanged;
  }

  public getState(): StreamState {
    if (this.state.isStreaming && this.startTime > 0) {
      return {
        ...this.state,
        uptimeSec: Math.round((Date.now() - this.startTime) / 1000),
      };
    }
    return this.state;
  }

  public async start(
    targets: StreamTarget[],
    options?: { bitrateKbps?: number; fps?: number; encoder?: HardwareEncoder | 'auto' }
  ): Promise<StreamState> {
    if (this.proc) {
      return this.getState();
    }

    const enabled = targets.filter((t) => t.is_enabled === 1);
    if (enabled.length === 0) {
      this.state = {
        ...this.state,
        isStreaming: false,
        lastError: 'Activa al menos un destino RTMP antes de transmitir.',
      };
      this.onStateChanged(this.state);
      return this.state;
    }

    const encoderInfo = await detectHardwareEncoders();
    if (!encoderInfo.ffmpegAvailable) {
      this.state = {
        ...this.state,
        isStreaming: false,
        lastError: 'FFmpeg no encontrado en el PATH del sistema. Instala FFmpeg para transmitir.',
      };
      this.onStateChanged(this.state);
      return this.state;
    }

    const chosenEncoder: HardwareEncoder =
      options?.encoder && options.encoder !== 'auto'
        ? options.encoder
        : encoderInfo.recommended;
    const bitrateKbps = options?.bitrateKbps ?? 4500;
    const fps = options?.fps ?? 60;

    const rtmpUrls = enabled.map((t) => {
      const base = t.rtmp_url.replace(/\/+$/, '');
      const key = decryptStreamKey(t.stream_key);
      return `${base}/${key}`;
    });

    const encoderArgs =
      chosenEncoder === 'h264_nvenc'
        ? ['-c:v', 'h264_nvenc', '-preset', 'p4', '-tune', 'll']
        : chosenEncoder === 'h264_qsv'
          ? ['-c:v', 'h264_qsv', '-preset', 'veryfast']
          : chosenEncoder === 'h264_vaapi'
            ? ['-c:v', 'h264_vaapi']
            : ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency'];

    const outputArgs =
      rtmpUrls.length === 1
        ? ['-f', 'flv', rtmpUrls[0]!]
        : [
            '-f',
            'tee',
            '-map',
            '0:v',
            '-map',
            '0:a?',
            rtmpUrls.map((u) => `[f=flv]${u}`).join('|'),
          ];

    const args = [
      '-re',
      '-f',
      'webm',
      '-i',
      'pipe:0',
      ...encoderArgs,
      '-b:v',
      `${bitrateKbps}k`,
      '-maxrate',
      `${bitrateKbps}k`,
      '-bufsize',
      `${bitrateKbps * 2}k`,
      '-pix_fmt',
      'yuv420p',
      '-g',
      String(fps * 2),
      '-c:a',
      'aac',
      '-b:a',
      '160k',
      '-ar',
      '48000',
      ...outputArgs,
    ];

    const proc = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
    this.proc = proc;
    this.startTime = Date.now();
    this.state = {
      isStreaming: true,
      encoderUsed: chosenEncoder,
      fps,
      droppedFrames: 0,
      bitrateKbps,
      uptimeSec: 0,
      activeTargetsCount: enabled.length,
      lastError: null,
    };
    this.onStateChanged(this.state);

    proc.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      const fpsMatch = text.match(/fps=\s*([\d.]+)/);
      const bitrateMatch = text.match(/bitrate=\s*([\d.]+)kbits\/s/);
      const dropMatch = text.match(/drop=\s*(\d+)/);

      if (fpsMatch || bitrateMatch || dropMatch) {
        this.state = {
          ...this.state,
          fps: fpsMatch ? Math.round(Number(fpsMatch[1])) : this.state.fps,
          bitrateKbps: bitrateMatch
            ? Math.round(Number(bitrateMatch[1]))
            : this.state.bitrateKbps,
          droppedFrames: dropMatch ? Number(dropMatch[1]) : this.state.droppedFrames,
          uptimeSec: Math.round((Date.now() - this.startTime) / 1000),
        };
        this.onStateChanged(this.state);
      }
    });

    proc.on('error', (err) => {
      this.proc = null;
      this.state = {
        ...this.state,
        isStreaming: false,
        lastError: err.message,
      };
      this.onStateChanged(this.state);
    });

    proc.on('close', (code) => {
      this.proc = null;
      const wasStreaming = this.state.isStreaming;
      this.state = {
        ...this.state,
        isStreaming: false,
        lastError:
          wasStreaming && code !== 0 && code !== null
            ? `FFmpeg finalizó con código ${code}`
            : this.state.lastError,
      };
      this.onStateChanged(this.state);
    });

    return this.getState();
  }

  public writeChunk(chunk: Uint8Array): void {
    if (!this.proc || !this.proc.stdin.writable) return;
    this.proc.stdin.write(Buffer.from(chunk));
  }

  public stop(): StreamState {
    if (this.proc) {
      try {
        this.proc.stdin.end();
        this.proc.kill('SIGTERM');
      } catch {
        // Ignore already-closed stdin
      }
      this.proc = null;
    }
    this.state = {
      ...this.state,
      isStreaming: false,
      bitrateKbps: 0,
      fps: 0,
    };
    this.onStateChanged(this.state);
    return this.state;
  }
}
