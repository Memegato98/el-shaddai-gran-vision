import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import { execFile } from 'node:child_process';
import { app } from 'electron';
import { detectHardwareEncoders } from './stream-manager';
import type { DependencyProgress, DependencyStatus } from './ipc-channels';

const FFMPEG_WIN_URL =
  'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip';

export function getLocalBinDir(): string {
  return path.join(app.getPath('userData'), 'bin');
}

export function ensureLocalBinInPath(): void {
  const binDir = getLocalBinDir();
  if (!fs.existsSync(binDir)) {
    fs.mkdirSync(binDir, { recursive: true });
  }
  const sep = process.platform === 'win32' ? ';' : ':';
  const current = process.env.PATH ?? '';
  if (!current.split(sep).includes(binDir)) {
    process.env.PATH = `${binDir}${sep}${current}`;
  }
}

function getFfmpegVersion(): Promise<{ installed: boolean; version?: string; location?: string }> {
  ensureLocalBinInPath();
  const localExe = path.join(getLocalBinDir(), process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  const bin = fs.existsSync(localExe) ? localExe : 'ffmpeg';
  return new Promise((resolve) => {
    execFile(bin, ['-version'], { timeout: 4000, windowsHide: true }, (err, stdout) => {
      if (err) {
        resolve({ installed: false });
        return;
      }
      const firstLine = stdout.split(/\r?\n/)[0]?.trim() || 'FFmpeg instalado';
      const versionMatch = firstLine.match(/ffmpeg version\s+([^\s]+)/i);
      resolve({
        installed: true,
        version: versionMatch?.[1] ?? firstLine,
        location: fs.existsSync(localExe) ? localExe : 'Sistema (PATH)',
      });
    });
  });
}

export async function checkDependencies(): Promise<DependencyStatus[]> {
  const ffmpeg = await getFfmpegVersion();
  const encoders = ffmpeg.installed
    ? await detectHardwareEncoders()
    : { ffmpegAvailable: false, recommended: 'libx264' as const, available: [] };

  return [
    {
      id: 'ffmpeg',
      name: 'Motor FFmpeg (Transmisión RTMP)',
      description:
        'Requerido para codificar video/audio y transmitir a Twitch, YouTube o Facebook.',
      required: true,
      installed: ffmpeg.installed,
      version: ffmpeg.version,
      location: ffmpeg.location,
      canAutoInstall: process.platform === 'win32',
    },
    {
      id: 'encoders',
      name: 'Codificadores de Video (GPU / CPU)',
      description:
        'Detecta aceleración por hardware (NVENC / QuickSync) o respaldo por software (x264).',
      required: false,
      installed: ffmpeg.installed && encoders.available.length > 0,
      version: ffmpeg.installed ? encoders.available.join(', ') : undefined,
      location: ffmpeg.installed ? `Recomendado: ${encoders.recommended}` : 'Requiere FFmpeg',
      canAutoInstall: false,
    },
  ];
}

function downloadFileWithRedirects(
  url: string,
  destPath: string,
  onProgress: (percent: number, message: string) => void,
  redirectsLeft = 5
): Promise<void> {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https:') ? https : http;
    const req = client.get(
      url,
      { headers: { 'User-Agent': 'El-Shaddai-Gran-Vision-Installer/0.1' } },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location && redirectsLeft > 0) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).toString();
          downloadFileWithRedirects(nextUrl, destPath, onProgress, redirectsLeft - 1)
            .then(resolve)
            .catch(reject);
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`Error HTTP ${status} al descargar complemento`));
          return;
        }

        const total = Number(res.headers['content-length'] || 0);
        let downloaded = 0;
        const file = fs.createWriteStream(destPath);

        res.on('data', (chunk: Buffer) => {
          downloaded += chunk.length;
          if (total > 0) {
            const pct = Math.min(80, Math.round((downloaded / total) * 80));
            const mb = (downloaded / (1024 * 1024)).toFixed(1);
            const totalMb = (total / (1024 * 1024)).toFixed(1);
            onProgress(pct, `Descargando FFmpeg (${mb} / ${totalMb} MB)...`);
          } else {
            const mb = (downloaded / (1024 * 1024)).toFixed(1);
            onProgress(30, `Descargando FFmpeg (${mb} MB)...`);
          }
        });

        res.pipe(file);
        file.on('finish', () => {
          file.close(() => resolve());
        });
        file.on('error', (err) => {
          fs.unlink(destPath, () => undefined);
          reject(err);
        });
      }
    );

    req.on('error', (err) => reject(err));
  });
}

function findFileRecursive(dir: string, targetName: string): string | null {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name.toLowerCase() === targetName.toLowerCase()) {
      return full;
    }
    if (entry.isDirectory()) {
      const found = findFileRecursive(full, targetName);
      if (found) return found;
    }
  }
  return null;
}

export async function installDependency(
  id: string,
  emitProgress: (progress: DependencyProgress) => void
): Promise<DependencyStatus[]> {
  if (id !== 'ffmpeg') {
    throw new Error(`Complemento no instalable automáticamente: ${id}`);
  }
  if (process.platform !== 'win32') {
    throw new Error('La instalación automática de FFmpeg está disponible para Windows.');
  }

  ensureLocalBinInPath();
  const binDir = getLocalBinDir();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elshaddai-ffmpeg-'));
  const zipPath = path.join(tmpDir, 'ffmpeg.zip');
  const extractDir = path.join(tmpDir, 'extract');

  try {
    emitProgress({ id, status: 'downloading', percent: 2, message: 'Conectando al servidor de descarga...' });
    await downloadFileWithRedirects(FFMPEG_WIN_URL, zipPath, (percent, message) => {
      emitProgress({ id, status: 'downloading', percent, message });
    });

    emitProgress({ id, status: 'extracting', percent: 85, message: 'Extrayendo FFmpeg...' });
    fs.mkdirSync(extractDir, { recursive: true });
    await new Promise<void>((resolve, reject) => {
      execFile(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`,
        ],
        { timeout: 120000 },
        (err) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });

    const ffmpegExe = findFileRecursive(extractDir, 'ffmpeg.exe');
    if (!ffmpegExe) {
      throw new Error('No se encontró ffmpeg.exe dentro del archivo descargado.');
    }

    const destFfmpeg = path.join(binDir, 'ffmpeg.exe');
    fs.copyFileSync(ffmpegExe, destFfmpeg);

    const ffprobeExe = findFileRecursive(extractDir, 'ffprobe.exe');
    if (ffprobeExe) {
      fs.copyFileSync(ffprobeExe, path.join(binDir, 'ffprobe.exe'));
    }

    ensureLocalBinInPath();
    emitProgress({ id, status: 'done', percent: 100, message: 'FFmpeg instalado correctamente.' });
    return await checkDependencies();
  } catch (err) {
    emitProgress({
      id,
      status: 'error',
      percent: 0,
      message: (err as Error).message || 'Error al instalar FFmpeg',
    });
    throw err;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
