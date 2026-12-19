import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  Package,
  RefreshCw,
  Save,
  Sparkles,
  Wifi,
  X,
} from 'lucide-react';
import type {
  DependencyProgress,
  DependencyStatus,
  EncoderInfo,
  EncoderProfile,
  EncoderRateControl,
  EncoderSpeedPreset,
  NetworkInterfaceInfo,
  StreamCaptureEngine,
  SystemOptimizationReport,
  UpdateStatusInfo,
} from '../types/ipc';
import { BrandIcon } from './BrandIcon';

interface StreamPreset {
  id: string;
  name: string;
  badge: string;
  resolution: string;
  fps: string;
  bitrateKbps: string;
  audioBitrateKbps: string;
}

const STREAM_PRESETS: StreamPreset[] = [
  {
    id: 'obs-profile',
    name: 'Perfil OBS Detectado (Recomendado)',
    badge: '720p • 30fps • 6000k • BT.709',
    resolution: '1280x720',
    fps: '30',
    bitrateKbps: '6000',
    audioBitrateKbps: '160',
  },
  {
    id: 'low-480',
    name: 'Red Lenta / Baja Latencia',
    badge: '480p • 30fps • 1500k',
    resolution: '854x480',
    fps: '30',
    bitrateKbps: '1500',
    audioBitrateKbps: '96',
  },
  {
    id: 'hd-30',
    name: 'Estándar Iglesia HD',
    badge: '720p • 30fps • 3000k',
    resolution: '1280x720',
    fps: '30',
    bitrateKbps: '3000',
    audioBitrateKbps: '128',
  },
  {
    id: 'hd-60',
    name: 'HD Fluido',
    badge: '720p • 60fps • 4500k',
    resolution: '1280x720',
    fps: '60',
    bitrateKbps: '4500',
    audioBitrateKbps: '160',
  },
  {
    id: 'fhd-30',
    name: 'Full HD Broadcast',
    badge: '1080p • 30fps • 4500k',
    resolution: '1920x1080',
    fps: '30',
    bitrateKbps: '4500',
    audioBitrateKbps: '160',
  },
  {
    id: 'fhd-60',
    name: 'Full HD Máxima Calidad',
    badge: '1080p • 60fps • 6000k',
    resolution: '1920x1080',
    fps: '60',
    bitrateKbps: '6000',
    audioBitrateKbps: '192',
  },
];

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: Record<string, string>;
  encoderInfo: EncoderInfo | null;
  dependencies?: DependencyStatus[];
  onRefreshDependencies?: () => Promise<void>;
  onInstallDependency?: (id: string) => Promise<void>;
  onOpenDependencies?: () => void;
  updateStatus?: UpdateStatusInfo;
  onCheckUpdates?: () => Promise<void>;
  onInstallUpdate?: () => Promise<void>;
  onSaveSettings: (next: Record<string, string>) => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  encoderInfo,
  dependencies = [],
  onRefreshDependencies,
  onInstallDependency,
  onOpenDependencies,
  updateStatus,
  onCheckUpdates,
  onInstallUpdate,
  onSaveSettings,
}) => {
  const [churchName, setChurchName] = useState('Iglesia El Shaddai Gran Visión');
  const [resolution, setResolution] = useState('1280x720');
  const [fps, setFps] = useState('30');
  const [bitrateKbps, setBitrateKbps] = useState('3000');
  const [audioBitrateKbps, setAudioBitrateKbps] = useState('160');
  const [hardwareEncoder, setHardwareEncoder] = useState('auto');
  const [rateControl, setRateControl] = useState<EncoderRateControl>('cbr');
  const [encoderPreset, setEncoderPreset] = useState<EncoderSpeedPreset>('ultrafast');
  const [keyintSec, setKeyintSec] = useState('2');
  const [encoderProfile, setEncoderProfile] = useState<EncoderProfile>('high');
  const [captureEngine, setCaptureEngine] = useState<StreamCaptureEngine>('obs-raw');
  const [lowLatencyMode, setLowLatencyMode] = useState(true);
  const [dropThresholdMs, setDropThresholdMs] = useState('900');
  const [autoReconnect, setAutoReconnect] = useState(true);
  const [recordingDir, setRecordingDir] = useState('');
  const [recordingFormat, setRecordingFormat] = useState<'mp4' | 'mkv'>('mp4');
  const [sampleRate, setSampleRate] = useState('48000');
  const [networkIp, setNetworkIp] = useState('auto');
  const [serverPort, setServerPort] = useState('4173');
  const [interfaces, setInterfaces] = useState<NetworkInterfaceInfo[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisReport, setAnalysisReport] = useState<SystemOptimizationReport | null>(null);
  const [checkingDeps, setCheckingDeps] = useState(false);
  const [installingDepId, setInstallingDepId] = useState<string | null>(null);
  const [depProgress, setDepProgress] = useState<DependencyProgress | null>(null);
  const [depError, setDepError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !window.elShaddaiAPI?.onDependencyProgress) return;
    return window.elShaddaiAPI.onDependencyProgress((next) => {
      setDepProgress(next);
    });
  }, [isOpen]);

  const refreshInterfaces = () => {
    window.elShaddaiAPI?.getNetworkInterfaces().then(setInterfaces).catch(() => undefined);
  };

  useEffect(() => {
    if (!isOpen) return;
    setChurchName(settings.church_name || 'Iglesia El Shaddai Gran Visión');
    setResolution(settings.video_resolution || '1280x720');
    setFps(settings.video_fps || '30');
    setBitrateKbps(settings.video_bitrate_kbps || '3000');
    setAudioBitrateKbps(settings.audio_bitrate_kbps || '160');
    setHardwareEncoder(settings.hardware_encoder || 'auto');
    setRateControl((settings.encoder_rate_control as EncoderRateControl) || 'cbr');
    setEncoderPreset((settings.encoder_preset as EncoderSpeedPreset) || 'ultrafast');
    setKeyintSec(settings.encoder_keyint_sec || '2');
    setEncoderProfile((settings.encoder_profile as EncoderProfile) || 'high');
    setCaptureEngine((settings.stream_capture_engine as StreamCaptureEngine) || 'obs-raw');
    setLowLatencyMode(settings.stream_low_latency !== 'false');
    setDropThresholdMs(settings.stream_drop_threshold_ms || '900');
    setAutoReconnect(settings.stream_auto_reconnect !== 'false');
    setRecordingDir(settings.recording_dir || '');
    setRecordingFormat((settings.recording_format as 'mp4' | 'mkv') || 'mp4');
    setSampleRate(settings.audio_sample_rate || '48000');
    setNetworkIp(settings.network_interface_ip || 'auto');
    setServerPort(settings.cam_server_port || '4173');

    refreshInterfaces();
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const handleAnalyzePc = async () => {
    if (!window.elShaddaiAPI?.analyzeSystemOptimal) return;
    setAnalyzing(true);
    try {
      const report = await window.elShaddaiAPI.analyzeSystemOptimal();
      setAnalysisReport(report);
      setHardwareEncoder(report.recommended.encoder);
      setResolution(report.recommended.resolution);
      setFps(report.recommended.fps);
      setBitrateKbps(report.recommended.bitrateKbps);
      setAudioBitrateKbps(report.recommended.audioBitrateKbps);
      setRateControl(report.recommended.rateControl);
      setEncoderPreset(report.recommended.encoderPreset);
      setKeyintSec(report.recommended.keyintSec);
      setEncoderProfile(report.recommended.profile);
    } finally {
      setAnalyzing(false);
    }
  };

  const applyPreset = (preset: StreamPreset) => {
    setResolution(preset.resolution);
    setFps(preset.fps);
    setBitrateKbps(preset.bitrateKbps);
    setAudioBitrateKbps(preset.audioBitrateKbps);
    if (preset.id === 'obs-profile') {
      setHardwareEncoder('h264_nvenc');
      setEncoderPreset('quality');
      setRateControl('cbr');
      setKeyintSec('2');
      setEncoderProfile('high');
      setAutoReconnect(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings({
        church_name: churchName.trim() || 'Iglesia El Shaddai Gran Visión',
        video_resolution: resolution,
        video_fps: fps,
        video_bitrate_kbps: bitrateKbps,
        audio_bitrate_kbps: audioBitrateKbps,
        hardware_encoder: hardwareEncoder,
        encoder_rate_control: rateControl,
        encoder_preset: encoderPreset,
        encoder_keyint_sec: keyintSec,
        encoder_profile: encoderProfile,
        stream_capture_engine: captureEngine,
        stream_low_latency: String(lowLatencyMode),
        stream_drop_threshold_ms: dropThresholdMs,
        stream_auto_reconnect: String(autoReconnect),
        recording_dir: recordingDir,
        recording_format: recordingFormat,
        audio_sample_rate: sampleRate,
        network_interface_ip: networkIp,
        cam_server_port: serverPort,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-surface-gray/60 bg-midnight p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-surface-gray/40 pb-3">
          <div className="flex items-center gap-2.5">
            <BrandIcon name="12-ajustes" className="h-6 w-6" />
            <div>
              <h3 className="font-heading text-base font-bold text-text-pure">
                Configuraciones del Estudio
              </h3>
              <p className="text-xs text-slate-400">
                Preferencias generales, video FFmpeg y audio guardadas en SQLite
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

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* General */}
          <div className="rounded-xl border border-surface-gray/40 bg-slate-900/60 p-3.5 space-y-3">
            <div className="font-heading text-xs font-bold uppercase tracking-wider text-accent-gold">
              General e Iglesia
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                Nombre de la Iglesia / Ministerio
              </label>
              <input
                type="text"
                required
                value={churchName}
                onChange={(e) => setChurchName(e.target.value)}
                className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-2 text-xs text-text-pure focus:border-accent-cyan focus:outline-none"
              />
            </div>
          </div>

          {/* Video & FFmpeg */}
          <div className="rounded-xl border border-surface-gray/40 bg-slate-900/60 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-heading text-xs font-bold uppercase tracking-wider text-accent-cyan">
                Salida de Stream y Video (FFmpeg)
              </span>
              <div className="flex items-center gap-2">
                {encoderInfo && (
                  <span className="text-[11px] text-slate-400">
                    Recomendado: <strong className="text-accent-cyan">{encoderInfo.recommended}</strong>
                  </span>
                )}
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={handleAnalyzePc}
                  className="flex items-center gap-1 rounded-lg border border-accent-gold/60 bg-accent-gold/15 px-2.5 py-1 text-[11px] font-bold text-accent-gold hover:bg-accent-gold/25 disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3" />
                  {analyzing ? 'Analizando PC...' : 'Analizar PC (Auto)'}
                </button>
              </div>
            </div>

            {analysisReport && (
              <div className="rounded-lg border border-accent-cyan/40 bg-midnight/90 p-2.5 text-[11px] space-y-1">
                <div className="flex items-center justify-between font-bold text-accent-cyan">
                  <span className="flex items-center gap-1">
                    <Cpu className="h-3.5 w-3.5" />
                    {analysisReport.tierLabel}
                  </span>
                  <span className="text-slate-400">
                    {analysisReport.cpuCores} hilos • {analysisReport.totalRamGb} GB RAM
                  </span>
                </div>
                <div className="text-slate-300">{analysisReport.reason}</div>
                <div className="text-[10px] text-slate-400">
                  CPU: {analysisReport.cpuModel} • Encoders: {analysisReport.availableEncoders.join(', ')}
                </div>
              </div>
            )}

            {/* Stream Output Presets */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-slate-300">
                Plantillas Predefinidas de Salida
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {STREAM_PRESETS.map((preset) => {
                  const active =
                    resolution === preset.resolution &&
                    fps === preset.fps &&
                    bitrateKbps === preset.bitrateKbps &&
                    audioBitrateKbps === preset.audioBitrateKbps;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className={`flex flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition ${
                        active
                          ? 'border-accent-cyan bg-accent-blue/25 text-text-pure'
                          : 'border-surface-gray/40 bg-midnight/80 text-slate-300 hover:border-accent-cyan/60'
                      }`}
                    >
                      <span className="text-[11px] font-bold">{preset.name}</span>
                      <span className="text-[10px] text-accent-gold">{preset.badge}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Resolución de Salida
                </label>
                <select
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                  className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-2 text-xs text-text-pure"
                >
                  <option value="1920x1080">1920×1080 (Full HD)</option>
                  <option value="1280x720">1280×720 (HD)</option>
                  <option value="854x480">854×480 (SD 480p)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  FPS (Cuadros/seg)
                </label>
                <select
                  value={fps}
                  onChange={(e) => setFps(e.target.value)}
                  className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-2 text-xs text-text-pure"
                >
                  <option value="60">60 FPS</option>
                  <option value="30">30 FPS</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Bitrate de Video (kbps)
                </label>
                <input
                  type="number"
                  min={800}
                  max={12000}
                  step={100}
                  value={bitrateKbps}
                  onChange={(e) => setBitrateKbps(e.target.value)}
                  className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-2 text-xs text-text-pure"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Bitrate de Audio (AAC)
                </label>
                <select
                  value={audioBitrateKbps}
                  onChange={(e) => setAudioBitrateKbps(e.target.value)}
                  className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-2 text-xs text-text-pure"
                >
                  <option value="96">96 kbps (Red Lenta)</option>
                  <option value="128">128 kbps (Estándar)</option>
                  <option value="160">160 kbps (Recomendado)</option>
                  <option value="192">192 kbps (Alta Calidad)</option>
                </select>
              </div>
              <div className="col-span-2 border-t border-surface-gray/30 pt-2.5">
                <div className="mb-2 font-heading text-[11px] font-bold uppercase tracking-wider text-accent-gold">
                  Configuración de Encoder
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      Codificador Hardware / Software
                    </label>
                    <select
                      value={hardwareEncoder}
                      onChange={(e) => setHardwareEncoder(e.target.value)}
                      className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-2 text-xs text-text-pure"
                    >
                      <option value="auto">Automático (Hardware preferido)</option>
                      <option value="h264_nvenc">NVIDIA NVENC (h264_nvenc)</option>
                      <option value="h264_qsv">Intel QuickSync (h264_qsv)</option>
                      <option value="h264_vaapi">Linux VAAPI (h264_vaapi)</option>
                      <option value="libx264">CPU Software (libx264)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      Control de Bitrate
                    </label>
                    <select
                      value={rateControl}
                      onChange={(e) => setRateControl(e.target.value as EncoderRateControl)}
                      className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-2 text-xs text-text-pure"
                    >
                      <option value="cbr">CBR (Constante — Recomendado)</option>
                      <option value="vbr">VBR (Variable)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      Preset de Rendimiento
                    </label>
                    <select
                      value={encoderPreset}
                      onChange={(e) => setEncoderPreset(e.target.value as EncoderSpeedPreset)}
                      className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-2 text-xs text-text-pure"
                    >
                      <option value="ultrafast">Baja Latencia / Rápido (p1/ultrafast)</option>
                      <option value="balanced">Balanceado (p3/veryfast)</option>
                      <option value="quality">Alta Calidad (p5/fast)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      Intervalo de Keyframe
                    </label>
                    <select
                      value={keyintSec}
                      onChange={(e) => setKeyintSec(e.target.value)}
                      className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-2 text-xs text-text-pure"
                    >
                      <option value="2">2 segundos (Estándar Twitch/YT)</option>
                      <option value="1">1 segundo (Menor latencia)</option>
                      <option value="4">4 segundos</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      Perfil H.264
                    </label>
                    <select
                      value={encoderProfile}
                      onChange={(e) => setEncoderProfile(e.target.value as EncoderProfile)}
                      className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-2 text-xs text-text-pure"
                    >
                      <option value="high">High (Recomendado)</option>
                      <option value="main">Main</option>
                      <option value="baseline">Baseline (Máxima compatibilidad)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      Motor de Captura (Latencia)
                    </label>
                    <select
                      value={captureEngine}
                      onChange={(e) => setCaptureEngine(e.target.value as StreamCaptureEngine)}
                      className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-2 text-xs text-text-pure"
                    >
                      <option value="obs-raw">Directo OBS (Raw RGBA — Mínima Latencia)</option>
                      <option value="webm-compat">WebM MediaRecorder (Compatibilidad)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      Umbral Descarte Red OBS (ms)
                    </label>
                    <input
                      type="number"
                      min={200}
                      max={5000}
                      step={100}
                      value={dropThresholdMs}
                      onChange={(e) => setDropThresholdMs(e.target.value)}
                      className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-2 text-xs text-text-pure"
                    />
                  </div>
                  <div className="col-span-2 flex items-center justify-between rounded-lg border border-surface-gray/40 bg-midnight/70 px-3 py-2">
                    <div>
                      <div className="text-[11px] font-semibold text-slate-200">
                        Modo Baja Latencia OBS (TCP_NODELAY + Zero-Lookahead)
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Desactiva algoritmo Nagle y lookahead para envío inmediato a Twitch/YT
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={lowLatencyMode}
                      onChange={(e) => setLowLatencyMode(e.target.checked)}
                      className="h-4 w-4 accent-accent-cyan"
                    />
                  </div>
                  <div className="col-span-2 flex items-center justify-between rounded-lg border border-surface-gray/40 bg-midnight/70 px-3 py-2">
                    <div>
                      <div className="text-[11px] font-semibold text-slate-200">
                        Auto-Reconexión OBS (2s / máx. 25 reintentos)
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Reanuda automáticamente si Twitch/YouTube corta el socket RTMP
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoReconnect}
                      onChange={(e) => setAutoReconnect(e.target.checked)}
                      className="h-4 w-4 accent-accent-cyan"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Audio */}
          <div className="rounded-xl border border-surface-gray/40 bg-slate-900/60 p-3.5 space-y-2">
            <div className="font-heading text-xs font-bold uppercase tracking-wider text-accent-blue">
              Audio DSP
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                Frecuencia de Muestreo
              </label>
              <select
                value={sampleRate}
                onChange={(e) => setSampleRate(e.target.value)}
                className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-2 text-xs text-text-pure"
              >
                <option value="48000">48,000 Hz (Estándar Video/Broadcast)</option>
                <option value="44100">44,100 Hz</option>
              </select>
            </div>
          </div>

          {/* Red y Servidores Locales */}
          <div className="rounded-xl border border-surface-gray/40 bg-slate-900/60 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-heading text-xs font-bold uppercase tracking-wider text-accent-cyan">
                <Wifi className="h-3.5 w-3.5" />
                Red y Servidores Locales (Cámaras QR & Proyector en Red)
              </div>
              <button
                type="button"
                onClick={refreshInterfaces}
                className="flex items-center gap-1 rounded-lg border border-surface-gray/50 px-2 py-1 text-[10px] text-slate-300 hover:border-accent-cyan hover:text-text-pure"
              >
                <RefreshCw className="h-3 w-3" />
                Refrescar
              </button>
            </div>
            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-8">
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Interfaz de Red (IP LAN)
                </label>
                <select
                  value={networkIp}
                  onChange={(e) => setNetworkIp(e.target.value)}
                  className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-2 text-xs text-text-pure"
                >
                  <option value="auto">Automático (Priorizar Wi-Fi / Ethernet)</option>
                  {interfaces.map((iface) => (
                    <option key={`${iface.name}-${iface.address}`} value={iface.address}>
                      {iface.name} — {iface.address}
                      {iface.isVirtual ? ' (Virtual/VPN)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-4">
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Puerto Local
                </label>
                <input
                  type="number"
                  min={1024}
                  max={65535}
                  value={serverPort}
                  onChange={(e) => setServerPort(e.target.value)}
                  className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-2 text-xs text-text-pure"
                />
              </div>
            </div>
          </div>

          {/* Complementos del Sistema (FFmpeg / Encoders) */}
          <div className="rounded-xl border border-surface-gray/40 bg-slate-900/60 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-heading text-xs font-bold uppercase tracking-wider text-accent-gold">
                <Package className="h-3.5 w-3.5" />
                Complementos Necesarios
              </div>
              {onRefreshDependencies && (
                <button
                  type="button"
                  disabled={checkingDeps || Boolean(installingDepId)}
                  onClick={async () => {
                    setCheckingDeps(true);
                    setDepError(null);
                    try {
                      await onRefreshDependencies();
                    } finally {
                      setCheckingDeps(false);
                    }
                  }}
                  className="flex items-center gap-1 rounded-lg border border-surface-gray/50 px-2 py-1 text-[10px] text-slate-300 hover:border-accent-cyan hover:text-text-pure disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${checkingDeps ? 'animate-spin' : ''}`} />
                  Comprobar
                </button>
              )}
            </div>

            {dependencies.length === 0 ? (
              <div className="text-[11px] text-slate-400">
                {window.elShaddaiAPI
                  ? 'Pulsa "Comprobar" para verificar FFmpeg y codificadores.'
                  : 'Disponible en la aplicación de escritorio (Electron).'}
              </div>
            ) : (
              <div className="space-y-2">
                {dependencies.map((dep) => {
                  const isInstallingThis = installingDepId === dep.id;
                  return (
                    <div
                      key={dep.id}
                      className="rounded-lg border border-surface-gray/40 bg-midnight/80 px-3 py-2 text-[11px]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-text-pure">{dep.name}</span>
                            {dep.installed ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                                <CheckCircle2 className="h-3 w-3" />
                                Instalado
                              </span>
                            ) : (
                              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                                {dep.required ? 'Falta (Requerido)' : 'Pendiente'}
                              </span>
                            )}
                          </div>
                          {(dep.version || dep.location) && (
                            <div className="mt-0.5 text-[10px] text-slate-400">
                              {dep.version ? `${dep.version}` : ''}
                              {dep.version && dep.location ? ' • ' : ''}
                              {dep.location ?? ''}
                            </div>
                          )}
                        </div>

                        {!dep.installed && dep.canAutoInstall && onInstallDependency && (
                          <button
                            type="button"
                            disabled={Boolean(installingDepId)}
                            onClick={async () => {
                              setInstallingDepId(dep.id);
                              setDepError(null);
                              setDepProgress({
                                id: dep.id,
                                status: 'downloading',
                                percent: 0,
                                message: 'Iniciando descarga...',
                              });
                              try {
                                await onInstallDependency(dep.id);
                              } catch (err) {
                                setDepError(
                                  (err as Error).message || 'Error al instalar complemento'
                                );
                              } finally {
                                setInstallingDepId(null);
                              }
                            }}
                            className="flex items-center gap-1 rounded-lg bg-accent-blue px-2.5 py-1 text-[10px] font-bold text-text-pure hover:bg-accent-blue/90 disabled:opacity-50"
                          >
                            <Download className="h-3 w-3" />
                            {isInstallingThis ? 'Instalando...' : 'Descargar e Instalar'}
                          </button>
                        )}
                      </div>

                      {isInstallingThis && depProgress && (
                        <div className="mt-2 space-y-1">
                          <div className="flex justify-between text-[10px] text-slate-300">
                            <span>{depProgress.message}</span>
                            <span>{depProgress.percent}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full bg-accent-cyan transition-all duration-200"
                              style={{ width: `${depProgress.percent}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {depError && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-[11px] text-red-300">
                {depError}
              </div>
            )}
          </div>

          {/* Grabación Local y Actualizaciones */}
          <div className="rounded-xl border border-surface-gray/40 bg-slate-900/60 p-3.5 space-y-3">
            <div className="font-heading text-xs font-bold uppercase tracking-wider text-accent-cyan">
              Grabación Local (MP4 / MKV) y Actualizaciones
            </div>
            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-8">
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Carpeta de Grabaciones
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={recordingDir}
                    onChange={(e) => setRecordingDir(e.target.value)}
                    placeholder="Videos\\El Shaddai Gran Vision (predeterminada)"
                    className="flex-1 rounded-lg border border-surface-gray/50 bg-midnight px-3 py-1.5 text-xs text-text-pure"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const picked = await window.elShaddaiAPI?.selectFolder();
                      if (picked) setRecordingDir(picked);
                    }}
                    className="rounded-lg border border-surface-gray/60 bg-midnight px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-accent-cyan"
                  >
                    Examinar
                  </button>
                </div>
              </div>
              <div className="col-span-4">
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Formato
                </label>
                <select
                  value={recordingFormat}
                  onChange={(e) => setRecordingFormat(e.target.value as 'mp4' | 'mkv')}
                  className="w-full rounded-lg border border-surface-gray/50 bg-midnight px-3 py-1.5 text-xs text-text-pure"
                >
                  <option value="mp4">MP4 Híbrido (Seguro)</option>
                  <option value="mkv">Matroska (.mkv)</option>
                </select>
              </div>
            </div>

            {onCheckUpdates && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-surface-gray/30 pt-2.5 text-[11px]">
                <span className="text-slate-300">
                  Actualización:{' '}
                  <strong className="text-accent-gold">
                    {updateStatus?.status === 'downloading'
                      ? `Descargando (${updateStatus.percent ?? 0}%)...`
                      : updateStatus?.status === 'downloaded'
                        ? `v${updateStatus.version} lista para instalar`
                        : updateStatus?.status === 'available'
                          ? `Nueva versión v${updateStatus.version} disponible`
                          : updateStatus?.status === 'not-available'
                            ? 'Al día'
                            : updateStatus?.status === 'error'
                              ? updateStatus.message || 'Error al comprobar'
                              : 'Sin comprobar'}
                  </strong>
                </span>
                {updateStatus?.status === 'downloaded' && onInstallUpdate ? (
                  <button
                    type="button"
                    onClick={onInstallUpdate}
                    className="rounded-lg bg-emerald-600 px-3 py-1 font-bold text-text-pure hover:bg-emerald-500"
                  >
                    Reiniciar e Instalar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onCheckUpdates}
                    className="rounded-lg border border-accent-cyan/50 bg-accent-cyan/10 px-3 py-1 font-semibold text-accent-cyan hover:bg-accent-cyan/20"
                  >
                    Buscar Actualizaciones
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {onOpenDependencies ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDependencies();
                }}
                className="flex items-center gap-1.5 rounded-xl border border-accent-cyan/50 bg-accent-cyan/10 px-3 py-2 text-xs font-semibold text-accent-cyan hover:bg-accent-cyan/20"
              >
                <Package className="h-3.5 w-3.5" />
                Complementos (FFmpeg)
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-surface-gray/60 px-4 py-2 text-xs font-semibold text-slate-300 hover:text-text-pure"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-1.5 rounded-xl bg-accent-blue px-4 py-2 font-heading text-xs font-bold text-text-pure shadow-glow-blue hover:bg-accent-blue/90 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Guardando...' : 'Guardar Configuraciones'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
