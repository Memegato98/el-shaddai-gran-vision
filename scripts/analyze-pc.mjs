#!/usr/bin/env node
import os from 'node:os';
import { execFile } from 'node:child_process';

function testEncoder(encoder) {
  if (encoder === 'libx264') return Promise.resolve(true);
  return new Promise((resolve) => {
    execFile(
      'ffmpeg',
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
      { timeout: 3000 },
      (err) => resolve(!err)
    );
  });
}

function detectEncoders() {
  return new Promise((resolve) => {
    execFile('ffmpeg', ['-hide_banner', '-encoders'], { timeout: 4000 }, async (err, stdout) => {
      if (err) {
        resolve({ ffmpegAvailable: false, recommended: 'libx264', available: ['libx264'] });
        return;
      }
      const candidates = ['h264_nvenc', 'h264_qsv', 'h264_vaapi', 'libx264'];
      const listed = candidates.filter((enc) => stdout.includes(enc));
      const available = [];
      for (const enc of listed) {
        if (await testEncoder(enc)) available.push(enc);
      }
      if (!available.includes('libx264')) available.push('libx264');
      resolve({ ffmpegAvailable: true, recommended: available[0] ?? 'libx264', available });
    });
  });
}

function getPreferredNetwork() {
  const virtualRe = /tailscale|zerotier|vethernet|wsl|hyper-v|virtualbox|vmware|docker|loopback|tun|tap/i;
  const ifaces = os.networkInterfaces();
  const candidates = [];
  for (const [name, entries] of Object.entries(ifaces)) {
    if (!entries) continue;
    const isVirtual = virtualRe.test(name);
    for (const entry of entries) {
      if (entry.family !== 'IPv4' || entry.internal || entry.address.startsWith('169.254.')) continue;
      let score = isVirtual ? 0 : 100;
      if (/wi-?fi|wlan|wireless/i.test(name)) score += 30;
      else if (/ethernet|eth\d|en\d/i.test(name)) score += 20;
      if (entry.address.startsWith('192.168.')) score += 15;
      candidates.push({ name, address: entry.address, isVirtual, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] ?? null;
}

async function main() {
  const cpus = os.cpus();
  const cpuModel = cpus[0]?.model?.trim() || 'Desconocido';
  const cpuCores = cpus.length;
  const totalRamGb = Number((os.totalmem() / 1024 ** 3).toFixed(1));
  const freeRamGb = Number((os.freemem() / 1024 ** 3).toFixed(1));
  const enc = await detectEncoders();
  const net = getPreferredNetwork();

  const hasHw = enc.recommended !== 'libx264';
  let tier = 'Estándar HD';
  let optimal;

  if (hasHw && cpuCores >= 8 && totalRamGb >= 12) {
    tier = 'Alto Rendimiento (Hardware GPU)';
    optimal = {
      resolution: '1920x1080',
      fps: 60,
      bitrateKbps: 6000,
      audioBitrateKbps: 160,
      encoder: enc.recommended,
      rateControl: 'cbr',
      encoderPreset: 'balanced',
      keyintSec: 2,
      profile: 'high',
    };
  } else if (hasHw && totalRamGb >= 8) {
    tier = 'Broadcast Optimizado (Hardware GPU)';
    optimal = {
      resolution: '1920x1080',
      fps: 30,
      bitrateKbps: 4500,
      audioBitrateKbps: 160,
      encoder: enc.recommended,
      rateControl: 'cbr',
      encoderPreset: 'ultrafast',
      keyintSec: 2,
      profile: 'high',
    };
  } else if (cpuCores >= 6 && totalRamGb >= 8) {
    tier = 'CPU Medio (720p)';
    optimal = {
      resolution: '1280x720',
      fps: 30,
      bitrateKbps: 3000,
      audioBitrateKbps: 128,
      encoder: 'libx264',
      rateControl: 'cbr',
      encoderPreset: 'ultrafast',
      keyintSec: 2,
      profile: 'main',
    };
  } else {
    tier = 'Baja Carga (480p)';
    optimal = {
      resolution: '854x480',
      fps: 30,
      bitrateKbps: 1500,
      audioBitrateKbps: 96,
      encoder: 'libx264',
      rateControl: 'cbr',
      encoderPreset: 'ultrafast',
      keyintSec: 2,
      profile: 'main',
    };
  }

  console.log('=== Análisis de PC — El Shaddai Gran Visión ===');
  console.log(`CPU: ${cpuModel} (${cpuCores} hilos)`);
  console.log(`RAM: ${totalRamGb} GB total (${freeRamGb} GB libre)`);
  console.log(`FFmpeg disponible: ${enc.ffmpegAvailable ? 'Sí' : 'No'}`);
  console.log(`Encoders disponibles: ${enc.available.join(', ')}`);
  console.log(`Red LAN recomendada: ${net ? `${net.name} (${net.address})` : 'No detectada'}`);
  console.log(`\nPerfil recomendado: ${tier}`);
  console.log(JSON.stringify(optimal, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
