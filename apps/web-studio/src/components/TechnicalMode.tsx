import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cpu,
  Globe,
  HardDrive,
  Mic,
  MicOff,
  Monitor,
  Radio,
  Wifi,
} from 'lucide-react';
import type { Scene, StreamTarget } from '@el-shaddai/database';
import { SceneCompositor, type TransitionMode } from '@el-shaddai/video-engine';
import {
  AudioMixerEngine,
  type AudioChannelConfig,
} from '@el-shaddai/audio-engine';
import type {
  BrowserSessionState,
  DisplayInfo,
  ProjectorLowerThirdOverlay,
  StreamState,
  SystemTelemetry,
} from '../types/ipc';
import { BrandIcon } from './BrandIcon';

interface TechnicalModeProps {
  scenes: Scene[];
  previewSceneId: number | null;
  programSceneId: number | null;
  onSelectPreview: (scene: Scene) => void;
  onTransitionToProgram: (mode: TransitionMode) => void;
  lastTransitionMode: TransitionMode;
  activeLowerThird: ProjectorLowerThirdOverlay | null;
  streamTargets: StreamTarget[];
  displays: DisplayInfo[];
  telemetry: SystemTelemetry | null;
  streamState: StreamState;
  onProgramCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  browserState: BrowserSessionState;
  onOpenBrowser: (url?: string) => void;
  onCloseBrowser: () => void;
  mobileCamCount: number;
  onOpenMobileCams: () => void;
}

export const TechnicalMode: React.FC<TechnicalModeProps> = ({
  scenes,
  previewSceneId,
  programSceneId,
  onSelectPreview,
  onTransitionToProgram,
  lastTransitionMode,
  activeLowerThird,
  streamTargets,
  displays,
  telemetry,
  streamState,
  onProgramCanvasReady,
  browserState,
  onOpenBrowser,
  onCloseBrowser,
  mobileCamCount,
  onOpenMobileCams,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const programCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewCompositorRef = useRef<SceneCompositor | null>(null);
  const programCompositorRef = useRef<SceneCompositor | null>(null);

  const mixerEngineRef = useRef<AudioMixerEngine | null>(null);
  const [channels, setChannels] = useState<AudioChannelConfig[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<string>('mic-pulpit');
  const [audioStarted, setAudioStarted] = useState(false);
  const [browserUrl, setBrowserUrl] = useState(browserState.url);

  const previewScene = useMemo(
    () => scenes.find((s) => s.id === previewSceneId) ?? scenes[0] ?? null,
    [scenes, previewSceneId]
  );

  const programScene = useMemo(
    () => scenes.find((s) => s.id === programSceneId) ?? scenes[0] ?? null,
    [scenes, programSceneId]
  );

  useEffect(() => {
    setBrowserUrl(browserState.url);
  }, [browserState.url]);

  // Initialize Preview & Program Canvas Compositors
  useEffect(() => {
    if (!previewCanvasRef.current || !programCanvasRef.current) return;
    const pvw = new SceneCompositor(previewCanvasRef.current);
    const pgm = new SceneCompositor(programCanvasRef.current);
    previewCompositorRef.current = pvw;
    programCompositorRef.current = pgm;
    pvw.start();
    pgm.start();
    onProgramCanvasReady?.(programCanvasRef.current);

    return () => {
      onProgramCanvasReady?.(null);
      pvw.stop();
      pgm.stop();
    };
  }, [onProgramCanvasReady]);

  useEffect(() => {
    if (!previewScene || !previewCompositorRef.current) return;
    previewCompositorRef.current.setScene(
      {
        id: previewScene.id,
        name: previewScene.name,
        sourceLabel: `Preview • ${previewScene.transition_type.toUpperCase()} (${previewScene.transition_ms}ms)`,
        overlay: activeLowerThird,
      },
      'cut',
      0
    );
  }, [previewScene, activeLowerThird]);

  useEffect(() => {
    if (!programScene || !programCompositorRef.current) return;
    programCompositorRef.current.setScene(
      {
        id: programScene.id,
        name: programScene.name,
        sourceLabel: streamState.isStreaming
          ? `EN VIVO (${streamState.encoderUsed}) • ${streamState.bitrateKbps} kbps`
          : 'PROGRAMA LISTO',
        overlay: activeLowerThird,
      },
      lastTransitionMode,
      lastTransitionMode === 'stinger' ? 450 : 300
    );
  }, [programScene, activeLowerThird, streamState.isStreaming, streamState.encoderUsed, streamState.bitrateKbps, lastTransitionMode]);

  // Initialize AudioMixerEngine
  useEffect(() => {
    const engine = new AudioMixerEngine();
    mixerEngineRef.current = engine;
    setChannels(engine.getChannels());
    return () => {
      engine.dispose();
    };
  }, []);

  const handleInitAudioEngine = async () => {
    if (!mixerEngineRef.current) return;
    await mixerEngineRef.current.initialize();
    setAudioStarted(true);
  };

  const updateChannel = (id: string, patch: Partial<AudioChannelConfig>) => {
    if (!mixerEngineRef.current) return;
    const updated = mixerEngineRef.current.updateChannel(id, patch);
    if (updated) {
      setChannels(mixerEngineRef.current.getChannels());
    }
  };

  const selectedChannel = useMemo(
    () => channels.find((c) => c.id === selectedChannelId) ?? channels[0] ?? null,
    [channels, selectedChannelId]
  );

  return (
    <div className="flex h-full flex-col gap-4 p-4">
      {/* Top Row: Preview / Transitions / Program */}
      <div className="grid grid-cols-12 gap-4">
        {/* Preview Monitor */}
        <div className="col-span-12 rounded-2xl border border-accent-cyan/40 bg-slate-900/70 p-3 lg:col-span-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-heading text-xs font-bold uppercase tracking-widest text-accent-cyan">
              Preview (Vista Previa)
            </span>
            <span className="text-xs text-slate-300">{previewScene?.name ?? '—'}</span>
          </div>
          <canvas
            ref={previewCanvasRef}
            width={640}
            height={360}
            className="aspect-video w-full rounded-xl border border-surface-gray/50 bg-midnight"
          />
        </div>

        {/* Transition Controls */}
        <div className="col-span-12 flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-surface-gray/40 bg-slate-900/60 p-3 lg:col-span-2">
          <BrandIcon name="08-transiciones" className="h-6 w-6" />
          <button
            type="button"
            onClick={() => onTransitionToProgram('fade')}
            className="w-full rounded-xl bg-accent-blue py-2 font-heading text-xs font-bold uppercase tracking-wider text-text-pure shadow-glow-blue transition hover:bg-accent-blue/90"
          >
            Fade (300ms)
          </button>
          <button
            type="button"
            onClick={() => onTransitionToProgram('stinger')}
            className="w-full rounded-xl border border-accent-gold/60 bg-accent-gold/15 py-2 font-heading text-xs font-bold uppercase tracking-wider text-accent-gold transition hover:bg-accent-gold/25"
          >
            Stinger Gold
          </button>
          <button
            type="button"
            onClick={() => onTransitionToProgram('cut')}
            className="w-full rounded-xl border border-surface-gray bg-midnight py-2 font-heading text-xs font-bold uppercase tracking-wider text-text-pure transition hover:border-accent-cyan"
          >
            Cut Directo
          </button>
        </div>

        {/* Program Monitor */}
        <div className="col-span-12 rounded-2xl border border-red-500/50 bg-slate-900/70 p-3 lg:col-span-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-heading text-xs font-bold uppercase tracking-widest text-red-400">
              <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
              Program (Al Aire)
            </span>
            <span className="text-xs text-slate-300">{programScene?.name ?? '—'}</span>
          </div>
          <canvas
            ref={programCanvasRef}
            width={640}
            height={360}
            className="aspect-video w-full rounded-xl border border-red-500/30 bg-midnight"
          />
        </div>
      </div>

      {/* Bottom Row: Scenes, AudioWorklet Mixer, Telemetry & YouTube Browser */}
      <div className="grid flex-1 grid-cols-12 gap-4 overflow-hidden">
        {/* Scenes + YouTube Premium Browser */}
        <div className="col-span-12 flex flex-col gap-3 lg:col-span-3">
          <div className="flex flex-1 flex-col rounded-2xl border border-surface-gray/40 bg-slate-900/60 p-3.5 overflow-hidden">
            <h3 className="mb-2 flex items-center gap-2 font-heading text-xs font-bold uppercase tracking-wider text-text-pure">
              <BrandIcon name="10-escenas" className="h-4 w-4" />
              Escenas
            </h3>
            <div className="flex-1 space-y-1.5 overflow-y-auto">
              {scenes.map((scene) => {
                const isPreview = scene.id === previewScene?.id;
                const isProgram = scene.id === programScene?.id;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => onSelectPreview(scene)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                      isProgram
                        ? 'border-red-500/60 bg-red-500/10'
                        : isPreview
                          ? 'border-accent-cyan bg-accent-cyan/10'
                          : 'border-surface-gray/40 bg-midnight/80 hover:border-surface-gray'
                    }`}
                  >
                    <span className="font-semibold text-text-pure">{scene.name}</span>
                    <div className="flex gap-1">
                      {isPreview && (
                        <span className="rounded bg-accent-cyan/20 px-1.5 py-0.5 text-[10px] font-bold text-accent-cyan">
                          PVW
                        </span>
                      )}
                      {isProgram && (
                        <span className="rounded bg-red-500/25 px-1.5 py-0.5 text-[10px] font-bold text-red-300">
                          PGM
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* YouTube Premium Browser Card */}
          <div className="rounded-2xl border border-surface-gray/40 bg-slate-900/60 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-heading text-xs font-bold uppercase tracking-wider text-text-pure">
                <Globe className="h-3.5 w-3.5 text-accent-cyan" />
                YouTube Premium
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  browserState.isOpen
                    ? 'bg-accent-cyan/20 text-accent-cyan'
                    : 'bg-surface-gray/40 text-slate-400'
                }`}
              >
                {browserState.isOpen ? 'Abierto' : 'Persistente'}
              </span>
            </div>
            <input
              type="text"
              value={browserUrl}
              onChange={(e) => setBrowserUrl(e.target.value)}
              className="mb-2 w-full rounded-lg border border-surface-gray/50 bg-midnight px-2.5 py-1.5 text-[11px] text-slate-200 focus:border-accent-cyan focus:outline-none"
            />
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => onOpenBrowser(browserUrl)}
                className="flex-1 rounded-lg bg-accent-blue py-1.5 text-[11px] font-bold text-text-pure hover:bg-accent-blue/90"
              >
                {browserState.isOpen ? 'Ir / Enfocar' : 'Abrir Navegador'}
              </button>
              {browserState.isOpen && (
                <button
                  type="button"
                  onClick={onCloseBrowser}
                  className="rounded-lg border border-surface-gray/60 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:text-text-pure"
                >
                  Cerrar
                </button>
              )}
            </div>
          </div>
        </div>

        {/* AudioWorklet Mixer */}
        <div className="col-span-12 flex flex-col rounded-2xl border border-surface-gray/40 bg-slate-900/60 p-3.5 lg:col-span-5">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-heading text-xs font-bold uppercase tracking-wider text-text-pure">
              <BrandIcon name="06-mezclador" className="h-4 w-4" />
              Motor AudioWorklet (48 kHz)
            </h3>
            <button
              type="button"
              onClick={handleInitAudioEngine}
              className={`rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase transition ${
                audioStarted
                  ? 'bg-accent-cyan/20 text-accent-cyan'
                  : 'bg-accent-gold text-midnight'
              }`}
            >
              {audioStarted ? 'DSP Activo' : 'Activar DSP'}
            </button>
          </div>

          <div className="grid flex-1 grid-cols-4 gap-2">
            {channels.map((ch) => {
              const isSelected = ch.id === selectedChannel?.id;
              return (
                <div
                  key={ch.id}
                  onClick={() => setSelectedChannelId(ch.id)}
                  className={`flex cursor-pointer flex-col items-center justify-between rounded-xl border p-2 transition ${
                    isSelected
                      ? 'border-accent-cyan bg-midnight'
                      : 'border-surface-gray/40 bg-midnight/75 hover:border-surface-gray'
                  }`}
                >
                  <div className="flex w-full items-center justify-between text-[10px]">
                    <span className="font-semibold text-accent-cyan">
                      {ch.gainDb > 0 ? `+${ch.gainDb}` : ch.gainDb} dB
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateChannel(ch.id, { muted: !ch.muted });
                      }}
                      className={`rounded p-1 ${
                        ch.muted ? 'bg-red-500/30 text-red-300' : 'text-slate-300 hover:text-text-pure'
                      }`}
                    >
                      {ch.muted ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                    </button>
                  </div>

                  <input
                    type="range"
                    min={-36}
                    max={12}
                    step={1}
                    value={ch.gainDb}
                    onChange={(e) => updateChannel(ch.id, { gainDb: Number(e.target.value) })}
                    className="h-20 w-2 cursor-pointer accent-accent-cyan"
                    style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                  />

                  <div className="w-full text-center">
                    <div className="truncate text-[11px] font-medium text-text-pure">
                      {ch.label}
                    </div>
                    <div className="mt-0.5 flex justify-center gap-1">
                      {ch.duckingEnabled && (
                        <span className="rounded bg-accent-gold/20 px-1 text-[9px] font-bold text-accent-gold">
                          DUCK
                        </span>
                      )}
                      {ch.syncOffsetMs > 0 && (
                        <span className="rounded bg-accent-blue/20 px-1 text-[9px] text-accent-blue">
                          {ch.syncOffsetMs}ms
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {selectedChannel && (
            <div className="mt-2.5 grid grid-cols-4 gap-2 rounded-xl border border-surface-gray/40 bg-midnight/85 p-2 text-[10px]">
              <label className="flex flex-col text-slate-300">
                EQ Low ({selectedChannel.eqLowDb}dB)
                <input
                  type="range"
                  min={-12}
                  max={12}
                  value={selectedChannel.eqLowDb}
                  onChange={(e) =>
                    updateChannel(selectedChannel.id, { eqLowDb: Number(e.target.value) })
                  }
                  className="accent-accent-blue"
                />
              </label>
              <label className="flex flex-col text-slate-300">
                EQ Mid ({selectedChannel.eqMidDb}dB)
                <input
                  type="range"
                  min={-12}
                  max={12}
                  value={selectedChannel.eqMidDb}
                  onChange={(e) =>
                    updateChannel(selectedChannel.id, { eqMidDb: Number(e.target.value) })
                  }
                  className="accent-accent-blue"
                />
              </label>
              <label className="flex flex-col text-slate-300">
                Gate ({selectedChannel.noiseGateDb}dB)
                <input
                  type="range"
                  min={-80}
                  max={-20}
                  value={selectedChannel.noiseGateDb}
                  onChange={(e) =>
                    updateChannel(selectedChannel.id, { noiseGateDb: Number(e.target.value) })
                  }
                  className="accent-accent-gold"
                />
              </label>
              <label className="flex flex-col text-slate-300">
                Sync ({selectedChannel.syncOffsetMs}ms)
                <input
                  type="range"
                  min={0}
                  max={250}
                  step={5}
                  value={selectedChannel.syncOffsetMs}
                  onChange={(e) =>
                    updateChannel(selectedChannel.id, { syncOffsetMs: Number(e.target.value) })
                  }
                  className="accent-accent-cyan"
                />
              </label>
            </div>
          )}
        </div>

        {/* Telemetry & Multistream Targets */}
        <div className="col-span-12 flex flex-col gap-3 rounded-2xl border border-surface-gray/40 bg-slate-900/60 p-3.5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-heading text-xs font-bold uppercase tracking-wider text-text-pure">
              <BrandIcon name="09-red-fps" className="h-4 w-4" />
              Telemetría & Red
            </h3>
            <span className="text-[11px] text-slate-400">
              {telemetry ? telemetry.platform : 'Modo Navegador'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-surface-gray/40 bg-midnight/85 p-2">
              <div className="flex items-center gap-1 text-[10px] uppercase text-slate-400">
                <Wifi className="h-3 w-3 text-accent-cyan" /> FPS / Drop
              </div>
              <div className="mt-1 font-heading text-sm font-bold text-text-pure">
                {streamState.isStreaming ? streamState.fps : 60}{' '}
                <span className="text-[11px] font-normal text-accent-cyan">
                  ({streamState.droppedFrames})
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-surface-gray/40 bg-midnight/85 p-2">
              <div className="flex items-center gap-1 text-[10px] uppercase text-slate-400">
                <Radio className="h-3 w-3 text-accent-blue" /> Bitrate
              </div>
              <div className="mt-1 font-heading text-sm font-bold text-text-pure">
                {streamState.isStreaming ? `${streamState.bitrateKbps}k` : '0k'}
              </div>
            </div>
            <div className="rounded-xl border border-surface-gray/40 bg-midnight/85 p-2">
              <div className="flex items-center gap-1 text-[10px] uppercase text-slate-400">
                <Cpu className="h-3 w-3 text-accent-gold" /> CPU / RAM
              </div>
              <div className="mt-1 font-heading text-xs font-bold text-text-pure">
                {telemetry
                  ? `${telemetry.cpuLoadPercent}% • ${Math.round(telemetry.memoryUsedMb / 1024)}G`
                  : '—'}
              </div>
            </div>
            <div className="rounded-xl border border-surface-gray/40 bg-midnight/85 p-2">
              <div className="text-[10px] uppercase text-slate-400">Encoder</div>
              <div className="mt-0.5 truncate font-heading text-xs font-bold text-accent-cyan">
                {streamState.encoderUsed}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenMobileCams}
              className="col-span-2 flex items-center justify-between rounded-xl border border-accent-cyan/40 bg-midnight/85 p-2 text-left transition hover:border-accent-cyan"
            >
              <div>
                <div className="text-[10px] uppercase text-slate-400">Cámaras QR</div>
                <div className="mt-0.5 font-heading text-xs font-bold text-text-pure">
                  {mobileCamCount} conectadas
                </div>
              </div>
              <BrandIcon name="07-camara-ip" className="h-5 w-5" />
            </button>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-2.5 overflow-hidden">
            <div className="overflow-y-auto rounded-xl border border-surface-gray/40 bg-midnight/75 p-2.5">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Destinos RTMP
              </div>
              <div className="space-y-1.5">
                {streamTargets.map((target) => (
                  <div key={target.id} className="flex items-center justify-between text-xs">
                    <span className="truncate text-slate-200">{target.name}</span>
                    <span
                      className={`ml-1.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        target.is_enabled
                          ? 'bg-accent-blue/20 text-accent-blue'
                          : 'bg-surface-gray/40 text-slate-400'
                      }`}
                    >
                      {target.is_enabled ? 'ON' : 'OFF'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-y-auto rounded-xl border border-surface-gray/40 bg-midnight/75 p-2.5">
              <div className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Monitor className="h-3 w-3 text-accent-cyan" /> Pantallas
              </div>
              <div className="space-y-1.5">
                {displays.map((d) => (
                  <div key={d.id} className="flex items-center justify-between text-xs">
                    <span className="truncate text-slate-200">{d.label}</span>
                    <span className="ml-1.5 shrink-0 text-[10px] text-accent-cyan">
                      {d.width}×{d.height}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
