import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import { app, safeStorage } from 'electron';
import type { StreamTarget } from '@el-shaddai/database';
import type {
  EncoderInfo,
  EncoderProfile,
  EncoderRateControl,
  EncoderSpeedPreset,
  HardwareEncoder,
  StreamCaptureEngine,
  StreamStartOptions,
  StreamState,
  SystemOptimizationReport,
} from './ipc-channels';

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

function getFfmpegBinary(): string {
  try {
    const exeName = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
    const localBin = path.join(app.getPath('userData'), 'bin', exeName);
    if (fs.existsSync(localBin)) return localBin;
  } catch {
    // Ignore if app is not ready
  }
  return 'ffmpeg';
}

function appendStreamLog(line: string): void {
  try {
    const logPath = path.join(app.getPath('userData'), 'stream.log');
    fs.appendFileSync(logPath, `[${new Date().toISOString()}] ${line}\n`);
  } catch {
    // Ignore log write errors
  }
}

function testEncoderWorks(encoder: HardwareEncoder): Promise<boolean> {
  if (encoder === 'libx264') return Promise.resolve(true);
  return new Promise((resolve) => {
    execFile(
      getFfmpegBinary(),
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=256x256:d=0.1',
        '-c:v',
        encoder,
        '-f',
        'null',
        '-',
      ],
      { timeout: 3000, windowsHide: true },
      (err) => resolve(!err)
    );
  });
}

export function detectHardwareEncoders(): Promise<EncoderInfo> {
  return new Promise((resolve) => {
    execFile(
      getFfmpegBinary(),
      ['-hide_banner', '-encoders'],
      { timeout: 4000, windowsHide: true },
      async (err, stdout) => {
      if (err) {
        resolve({
          ffmpegAvailable: false,
          recommended: 'libx264',
          available: ['libx264'],
        });
        return;
      }

      const candidates: HardwareEncoder[] = ['h264_nvenc', 'h264_qsv', 'h264_vaapi', 'libx264'];
      const listed = candidates.filter((enc) => stdout.includes(enc));
      const available: HardwareEncoder[] = [];
      for (const enc of listed) {
        if (await testEncoderWorks(enc)) {
          available.push(enc);
        }
      }
      if (!available.includes('libx264')) available.push('libx264');
      const recommended = available[0] ?? 'libx264';

      resolve({
        ffmpegAvailable: true,
        recommended,
        available,
      });
    });
  });
}

export async function analyzeSystemForStream(): Promise<SystemOptimizationReport> {
  const cpus = os.cpus();
  const cpuModel = cpus[0]?.model?.trim() || 'Procesador desconocido';
  const cpuCores = cpus.length;
  const totalRamGb = Number((os.totalmem() / 1024 ** 3).toFixed(1));
  const freeRamGb = Number((os.freemem() / 1024 ** 3).toFixed(1));
  const encoderInfo = await detectHardwareEncoders();
  const hasHw = encoderInfo.recommended !== 'libx264';

  if (hasHw && cpuCores >= 8 && totalRamGb >= 12) {
    return {
      cpuModel,
      cpuCores,
      totalRamGb,
      freeRamGb,
      tierLabel: 'Alto Rendimiento (GPU Hardware)',
      reason: `GPU compatible (${encoderInfo.recommended}), ${cpuCores} hilos y ${totalRamGb} GB RAM permiten 1080p60 estable.`,
      availableEncoders: encoderInfo.available,
      recommended: {
        encoder: encoderInfo.recommended,
        resolution: '1920x1080',
        fps: '60',
        bitrateKbps: '6000',
        audioBitrateKbps: '160',
        rateControl: 'cbr',
        encoderPreset: 'balanced',
        keyintSec: '2',
        profile: 'high',
      },
    };
  }

  if (hasHw && totalRamGb >= 8) {
    return {
      cpuModel,
      cpuCores,
      totalRamGb,
      freeRamGb,
      tierLabel: 'Broadcast Optimizado (GPU Hardware)',
      reason: `GPU compatible (${encoderInfo.recommended}) ideal para 1080p30 sin sobrecargar CPU ni red.`,
      availableEncoders: encoderInfo.available,
      recommended: {
        encoder: encoderInfo.recommended,
        resolution: '1920x1080',
        fps: '30',
        bitrateKbps: '4500',
        audioBitrateKbps: '160',
        rateControl: 'cbr',
        encoderPreset: 'ultrafast',
        keyintSec: '2',
        profile: 'high',
      },
    };
  }

  if (cpuCores >= 6 && totalRamGb >= 8) {
    return {
      cpuModel,
      cpuCores,
      totalRamGb,
      freeRamGb,
      tierLabel: 'Estándar HD (CPU Software)',
      reason: `Sin encoder GPU dedicado; ${cpuCores} hilos permiten 720p30 fluido con x264 ultrafast.`,
      availableEncoders: encoderInfo.available,
      recommended: {
        encoder: 'libx264',
        resolution: '1280x720',
        fps: '30',
        bitrateKbps: '3000',
        audioBitrateKbps: '128',
        rateControl: 'cbr',
        encoderPreset: 'ultrafast',
        keyintSec: '2',
        profile: 'main',
      },
    };
  }

  return {
    cpuModel,
    cpuCores,
    totalRamGb,
    freeRamGb,
    tierLabel: 'Baja Latencia / Equipo Ligero',
    reason: `Hardware moderado (${cpuCores} hilos, ${totalRamGb} GB RAM): 480p30 garantiza cero cortes.`,
    availableEncoders: encoderInfo.available,
    recommended: {
      encoder: encoderInfo.recommended,
      resolution: '854x480',
      fps: '30',
      bitrateKbps: '1500',
      audioBitrateKbps: '96',
      rateControl: 'cbr',
      encoderPreset: 'ultrafast',
      keyintSec: '2',
      profile: 'main',
    },
  };
}

export class FfmpegStreamManager {
  private proc: ChildProcessByStdio<Writable, null, Readable> | null = null;
  private audioPipe: Writable | null = null;
  private startTime = 0;
  private manualStop = false;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private retryCount = 0;
  private reconnectSeq = 0;
  private waitingForEbmlHeader = false;
  private activeCaptureEngine: StreamCaptureEngine = 'obs-raw';
  private maxPipeQueueBytes = 12 * 1024 * 1024;
  private lastTargets: StreamTarget[] = [];
  private lastOptions: StreamStartOptions | undefined;
  private wantStream = false;
  private wantRecord = false;
  private currentRecordPath: string | null = null;
  private state: StreamState = {
    isStreaming: false,
    isRecording: false,
    recordingPath: null,
    encoderUsed: 'libx264',
    fps: 0,
    droppedFrames: 0,
    bitrateKbps: 0,
    uptimeSec: 0,
    activeTargetsCount: 0,
    lastError: null,
    reconnectSeq: 0,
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
    options?: StreamStartOptions,
    isReconnect = false
  ): Promise<StreamState> {
    if (!isReconnect) {
      this.wantStream = true;
      this.manualStop = false;
      this.retryCount = 0;
      this.lastTargets = targets;
      this.lastOptions = options;
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      if (this.proc) {
        await this.restartPipeline();
        return this.getState();
      }
    }
    return this.launchFfmpeg(targets, options, isReconnect);
  }

  public async startRecording(
    targets: StreamTarget[],
    options?: StreamStartOptions
  ): Promise<StreamState> {
    this.wantRecord = true;
    this.manualStop = false;
    this.lastTargets = targets;
    this.lastOptions = { ...this.lastOptions, ...options };
    const dir =
      options?.recordingDir ||
      path.join(app.getPath('videos'), 'El Shaddai Gran Vision');
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const ext = options?.recordingFormat === 'mkv' ? 'mkv' : 'mp4';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    this.currentRecordPath = path.join(dir, `ElShaddai-${stamp}.${ext}`);

    if (this.proc) {
      await this.restartPipeline();
      return this.getState();
    }
    return this.launchFfmpeg(this.lastTargets, this.lastOptions, false);
  }

  public async stopRecording(): Promise<StreamState> {
    this.wantRecord = false;
    this.currentRecordPath = null;
    if (this.wantStream) {
      await this.restartPipeline();
      return this.getState();
    }
    return this.stopAll();
  }

  private async restartPipeline(): Promise<void> {
    if (this.proc) {
      const old = this.proc;
      this.proc = null;
      try {
        old.stdin.end();
        old.kill('SIGTERM');
      } catch {
        // Ignore
      }
    }
    if (this.audioPipe) {
      try {
        this.audioPipe.end();
      } catch {
        // Ignore
      }
      this.audioPipe = null;
    }
    this.reconnectSeq += 1;
    await this.launchFfmpeg(this.lastTargets, this.lastOptions, true);
  }

  private async launchFfmpeg(
    targets: StreamTarget[],
    options?: StreamStartOptions,
    isReconnect = false
  ): Promise<StreamState> {
    if (this.proc) {
      return this.getState();
    }

    const enabled = this.wantStream
      ? targets.filter((t) => {
          if (t.is_enabled !== 1) return false;
          const key = decryptStreamKey(t.stream_key);
          return Boolean(key && !key.includes('demo-key-configurar'));
        })
      : [];
    if (this.wantStream && enabled.length === 0) {
      this.wantStream = false;
      if (!this.wantRecord) {
        this.state = {
          ...this.state,
          isStreaming: false,
          isRecording: false,
          lastError:
            'No hay destinos RTMP activos con clave real. Configura tu Stream Key en el botón RTMP.',
        };
        this.onStateChanged(this.state);
        return this.state;
      }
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
    const fps = options?.fps ?? 30;
    const audioBitrateKbps = options?.audioBitrateKbps ?? 160;
    const rateControl: EncoderRateControl = options?.rateControl ?? 'cbr';
    const encoderPreset: EncoderSpeedPreset = options?.encoderPreset ?? 'ultrafast';
    const keyintSec = Math.max(1, Math.min(4, options?.keyintSec ?? 2));
    const profile: EncoderProfile = options?.profile ?? 'high';
    const captureEngine: StreamCaptureEngine = options?.captureEngine ?? 'obs-raw';
    const lowLatencyMode = options?.lowLatencyMode !== false;
    const dropThresholdMs = Math.max(200, Math.min(5000, options?.dropThresholdMs ?? 900));
    const [inW, inH] = (options?.inputResolution || '1280x720').split('x').map(Number);
    const inputW = inW || 1280;
    const inputH = inH || 720;

    this.activeCaptureEngine = captureEngine;
    this.maxPipeQueueBytes =
      captureEngine === 'obs-raw'
        ? inputW * inputH * 4 * Math.max(2, Math.round((fps * dropThresholdMs) / 3000))
        : Math.max(512 * 1024, Math.round(((bitrateKbps * 1000) / 8) * (dropThresholdMs / 1000)));

    const [resW, resH] = (options?.resolution || '1280x720').split('x').map(Number);
    const needsScale = Boolean(resW && resH && (captureEngine !== 'obs-raw' || resW !== inputW || resH !== inputH));
    const scaleArgs =
      needsScale && resW && resH ? ['-vf', `scale=${resW}:${resH}:flags=bicubic`] : [];

    const rtmpUrls = enabled.map((t) => {
      const base = t.rtmp_url.replace(/\/+$/, '');
      const key = decryptStreamKey(t.stream_key);
      return `${base}/${key}`;
    });

    const nvencPreset =
      encoderPreset === 'quality' ? 'p5' : encoderPreset === 'balanced' ? 'p3' : 'p1';
    const x264Preset =
      encoderPreset === 'quality' ? 'fast' : encoderPreset === 'balanced' ? 'veryfast' : 'ultrafast';

    const encoderArgs =
      chosenEncoder === 'h264_nvenc'
        ? [
            '-c:v',
            'h264_nvenc',
            '-preset',
            nvencPreset,
            '-tune',
            lowLatencyMode ? 'ull' : 'll',
            ...(lowLatencyMode
              ? ['-zerolatency', '1', '-rc-lookahead', '0', '-no-scenecut', '1']
              : []),
            '-rc',
            rateControl,
            '-profile:v',
            profile,
            '-bf',
            '0',
          ]
        : chosenEncoder === 'h264_qsv'
          ? ['-c:v', 'h264_qsv', '-preset', x264Preset, '-profile:v', profile]
          : chosenEncoder === 'h264_vaapi'
            ? ['-c:v', 'h264_vaapi']
            : [
                '-c:v',
                'libx264',
                '-preset',
                x264Preset,
                '-tune',
                'zerolatency',
                ...(lowLatencyMode
                  ? ['-rc-lookahead', '0', '-bf', '0', '-x264-params', 'scenecut=0:open_gop=0']
                  : []),
                '-profile:v',
                profile,
              ];

    const mapArgs =
      captureEngine === 'obs-raw' ? ['-map', '0:v', '-map', '1:a'] : ['-map', '0:v', '-map', '0:a?'];
    const rtmpFlags = lowLatencyMode ? ['-tcp_nodelay', '1', '-rtmp_live', 'live'] : [];
    const recPath = this.wantRecord ? this.currentRecordPath : null;
    const isMkv = recPath?.endsWith('.mkv') ?? false;
    const teeTargets: string[] = rtmpUrls.map(
      (u) => `[f=flv${lowLatencyMode ? ':tcp_nodelay=1:rtmp_live=live' : ''}]${u}`
    );
    if (recPath) {
      const escapedRec = recPath.replace(/\\/g, '/').replace(/:/g, '\\:');
      teeTargets.push(
        isMkv
          ? `[f=matroska]${escapedRec}`
          : `[f=mp4:movflags=+frag_keyframe+empty_moov+default_base_moof]${escapedRec}`
      );
    }

    const outputArgs =
      teeTargets.length === 1 && !recPath
        ? [...mapArgs, ...rtmpFlags, '-f', 'flv', rtmpUrls[0]!]
        : teeTargets.length === 1 && recPath
          ? [
              ...mapArgs,
              ...(isMkv
                ? ['-f', 'matroska', recPath]
                : ['-f', 'mp4', '-movflags', '+frag_keyframe+empty_moov+default_base_moof', recPath]),
            ]
          : ['-f', 'tee', ...mapArgs, teeTargets.join('|')];

    const useMixerAudio = Boolean(options?.useMixerAudio && captureEngine === 'obs-raw');

    const inputArgs =
      captureEngine === 'obs-raw'
        ? [
            '-fflags',
            '+nobuffer+flush_packets',
            '-use_wallclock_as_timestamps',
            '1',
            '-f',
            'rawvideo',
            '-pix_fmt',
            'rgba',
            '-s',
            `${inputW}x${inputH}`,
            '-r',
            String(fps),
            '-i',
            'pipe:0',
            ...(useMixerAudio
              ? ['-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', 'pipe:3']
              : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']),
          ]
        : [
            '-probesize',
            '32768',
            '-analyzeduration',
            '0',
            '-fflags',
            '+genpts+nobuffer+flush_packets',
            '-flags',
            'low_delay',
            '-f',
            'webm',
            '-i',
            'pipe:0',
          ];

    const args = [
      ...inputArgs,
      ...scaleArgs,
      ...encoderArgs,
      '-fps_mode',
      'cfr',
      '-r',
      String(fps),
      '-b:v',
      `${bitrateKbps}k`,
      '-maxrate',
      `${bitrateKbps}k`,
      '-bufsize',
      `${lowLatencyMode ? bitrateKbps : bitrateKbps * 2}k`,
      '-pix_fmt',
      'yuv420p',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-color_range',
      'tv',
      '-g',
      String(fps * keyintSec),
      '-keyint_min',
      String(fps * keyintSec),
      '-af',
      'aresample=async=1:first_pts=0',
      '-c:a',
      'aac',
      '-ac',
      '2',
      '-b:a',
      `${audioBitrateKbps}k`,
      '-ar',
      '48000',
      '-avoid_negative_ts',
      'make_zero',
      '-max_muxing_queue_size',
      '1024',
      '-flush_packets',
      '1',
      ...outputArgs,
    ];

    const ffmpegBin = getFfmpegBinary();
    appendStreamLog(
      `Spawning FFmpeg (${ffmpegBin}) encoder=${chosenEncoder} res=${options?.resolution || '1280x720'} fps=${fps} bitrate=${bitrateKbps}k targets=${enabled.length} reconnect=${isReconnect}`
    );
    const proc = spawn(ffmpegBin, args, {
      stdio: useMixerAudio ? ['pipe', 'ignore', 'pipe', 'pipe'] : ['pipe', 'ignore', 'pipe'],
      windowsHide: true,
    }) as ChildProcessByStdio<Writable, null, Readable>;
    this.proc = proc;
    this.audioPipe = useMixerAudio
      ? ((proc.stdio as unknown as [Writable, null, Readable, Writable])[3] ?? null)
      : null;
    this.audioPipe?.on('error', () => undefined);
    this.waitingForEbmlHeader = captureEngine === 'webm-compat' && isReconnect;
    this.startTime = Date.now();
    let lastStderrLine = '';

    proc.stdin.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EPIPE' || err.code === 'EOF') {
        return;
      }
      this.state = {
        ...this.state,
        isStreaming: false,
        lastError: err.message,
      };
      this.onStateChanged(this.state);
    });

    this.state = {
      isStreaming: this.wantStream && enabled.length > 0,
      isRecording: Boolean(recPath),
      recordingPath: recPath,
      encoderUsed: chosenEncoder,
      fps,
      droppedFrames: 0,
      bitrateKbps,
      uptimeSec: 0,
      activeTargetsCount: enabled.length,
      lastError: null,
      reconnectSeq: this.reconnectSeq,
    };
    this.onStateChanged(this.state);

    proc.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      console.log('[FFMPEG]', text.trim());
      appendStreamLog(`[FFMPEG] ${text.trim()}`);
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length > 0) {
        lastStderrLine = lines[lines.length - 1]!;
      }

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
      appendStreamLog(`[ERROR] ${err.message}`);
      this.proc = null;
      this.state = {
        ...this.state,
        isStreaming: false,
        lastError: err.message,
      };
      this.onStateChanged(this.state);
    });

    proc.on('close', (code) => {
      appendStreamLog(`[CLOSE] code=${code} lastStderr=${lastStderrLine}`);
      this.proc = null;
      this.audioPipe = null;
      const wasStreaming = this.state.isStreaming;
      const autoReconnect = this.lastOptions?.autoReconnect ?? true;

      if (!this.manualStop && wasStreaming && code !== 0 && code !== null && autoReconnect && this.retryCount < 25) {
        this.retryCount += 1;
        this.waitingForEbmlHeader = true;
        this.state = {
          ...this.state,
          isStreaming: true,
          lastError: `Conexión interrumpida — reconectando en 2s (intento ${this.retryCount}/25)...`,
        };
        this.onStateChanged(this.state);
        this.reconnectTimer = setTimeout(() => {
          this.reconnectTimer = null;
          if (!this.manualStop) {
            this.reconnectSeq += 1;
            this.start(this.lastTargets, this.lastOptions, true).catch(() => undefined);
          }
        }, 2000);
        return;
      }

      this.state = {
        ...this.state,
        isStreaming: false,
        isRecording: false,
        lastError:
          !this.manualStop && wasStreaming && code !== 0 && code !== null
            ? `FFmpeg finalizó (código ${code}): ${lastStderrLine || 'verifica tus claves RTMP'}`
            : this.state.lastError,
      };
      this.onStateChanged(this.state);
    });

    return this.getState();
  }

  public writeChunk(chunk: Uint8Array): void {
    if (!this.proc || this.proc.killed || !this.proc.stdin.writable || this.proc.stdin.destroyed) {
      return;
    }
    if (this.activeCaptureEngine === 'obs-raw' && this.proc.stdin.writableLength > this.maxPipeQueueBytes) {
      this.state = {
        ...this.state,
        droppedFrames: this.state.droppedFrames + 1,
      };
      return;
    }
    if (this.waitingForEbmlHeader) {
      const isEbmlHeader =
        chunk.length >= 4 &&
        chunk[0] === 0x1a &&
        chunk[1] === 0x45 &&
        chunk[2] === 0xdf &&
        chunk[3] === 0xa3;
      if (!isEbmlHeader) {
        return;
      }
      this.waitingForEbmlHeader = false;
    }
    try {
      this.proc.stdin.write(Buffer.from(chunk));
    } catch {
      // Ignore write errors if FFmpeg closed stdin
    }
  }

  public writeAudioChunk(chunk: Uint8Array): void {
    if (!this.audioPipe || this.audioPipe.destroyed || !this.audioPipe.writable) {
      return;
    }
    try {
      this.audioPipe.write(Buffer.from(chunk));
    } catch {
      // Ignore write errors if FFmpeg closed pipe:3
    }
  }

  public stop(): StreamState {
    this.wantStream = false;
    if (this.wantRecord) {
      this.restartPipeline().catch(() => undefined);
      return this.getState();
    }
    return this.stopAll();
  }

  public stopAll(): StreamState {
    this.wantStream = false;
    this.wantRecord = false;
    this.currentRecordPath = null;
    this.manualStop = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.audioPipe) {
      try {
        this.audioPipe.end();
      } catch {
        // Ignore
      }
      this.audioPipe = null;
    }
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
      isRecording: false,
      bitrateKbps: 0,
      fps: 0,
    };
    this.onStateChanged(this.state);
    return this.state;
  }
}
