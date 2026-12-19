import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Columns2,
  Edit2,
  Eye,
  EyeOff,
  Globe,
  Maximize2,
  Mic,
  MicOff,
  Monitor,
  Plus,
  Search,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  Bible,
  BibleVerse,
  Hymn,
  HymnImportItem,
  HymnSlide,
  LowerThird,
  Scene,
  SceneSource,
  StreamTarget,
} from '@el-shaddai/database';
import { SceneCompositor, type TransitionMode } from '@el-shaddai/video-engine';
import {
  AudioMixerEngine,
  type AudioChannelConfig,
  type AudioMonitoringMode,
} from '@el-shaddai/audio-engine';
import type {
  BrowserSessionState,
  CaptureSourceInfo,
  DisplayInfo,
  MobileCamInfo,
  ProjectorPayload,
  StreamState,
  SystemTelemetry,
} from '../types/ipc';
import { BrandIcon } from './BrandIcon';
import { resolveSceneLayersFromJson } from '../utils/sourceCapture';
import { getMobileCamAudioStream, subscribeMobileStreams } from '../utils/mobileCamStreams';

interface TechnicalModeProps {
  scenes: Scene[];
  previewSceneId: number | null;
  programSceneId: number | null;
  onSelectPreview: (scene: Scene) => void;
  onSelectProgramDirect: (scene: Scene) => void;
  onOpenCreateScene: () => void;
  onOpenEditScene: (scene: Scene) => void;
  onUpdateSceneSources: (sceneId: number, sources: SceneSource[]) => Promise<void>;
  onTransitionToProgram: (mode: TransitionMode, durationMs: number) => void;
  lastTransitionMode: TransitionMode;
  lastTransitionMs: number;
  bibles: Bible[];
  selectedBibleId: number | undefined;
  onSelectBibleId: (id: number) => void;
  verses: BibleVerse[];
  hymns: Hymn[];
  onSearchBible: (query: string) => void;
  onSearchHymns: (query: string) => void;
  onImportHymns: (items: HymnImportItem[]) => Promise<number>;
  lowerThirds: LowerThird[];
  activeLowerThirdId: number | null;
  onToggleLowerThird: (lt: LowerThird) => void;
  onOpenCreateLowerThird: () => void;
  onOpenEditLowerThird: (lt: LowerThird) => void;
  projectorPayload: ProjectorPayload;
  onProjectPayload: (payload: ProjectorPayload) => void;
  isProjectorOpen: boolean;
  onToggleProjector: () => void;
  targetDisplayId: number | undefined;
  onSelectTargetDisplay: (id: number) => void;
  streamTargets: StreamTarget[];
  displays: DisplayInfo[];
  telemetry: SystemTelemetry | null;
  streamState: StreamState;
  isStreaming: boolean;
  onToggleStream: () => void;
  isRecording: boolean;
  onToggleRecording: () => void;
  onProgramCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  onAudioMixerReady?: (engine: AudioMixerEngine | null) => void;
  browserState: BrowserSessionState;
  onOpenBrowser: (url?: string) => void;
  onCloseBrowser: () => void;
  mobileCamCount: number;
  mobileCams: MobileCamInfo[];
  onOpenMobileCams: () => void;
}

interface DragState {
  sourceId: string;
  mode: 'move' | 'resize';
  startX: number;
  startY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
}

export const TechnicalMode: React.FC<TechnicalModeProps> = ({
  scenes,
  previewSceneId,
  programSceneId,
  onSelectPreview,
  onSelectProgramDirect,
  onOpenCreateScene,
  onOpenEditScene,
  onUpdateSceneSources,
  onTransitionToProgram,
  lastTransitionMode,
  lastTransitionMs,
  bibles,
  selectedBibleId,
  onSelectBibleId,
  verses,
  hymns,
  onSearchBible,
  onSearchHymns,
  onImportHymns,
  lowerThirds,
  activeLowerThirdId,
  onToggleLowerThird,
  onOpenCreateLowerThird,
  onOpenEditLowerThird,
  projectorPayload,
  onProjectPayload,
  isProjectorOpen,
  onToggleProjector,
  targetDisplayId,
  onSelectTargetDisplay,
  streamTargets,
  displays,
  telemetry,
  streamState,
  isStreaming,
  onToggleStream,
  isRecording,
  onToggleRecording,
  onProgramCanvasReady,
  onAudioMixerReady,
  browserState,
  onOpenBrowser,
  mobileCamCount,
  mobileCams,
  onOpenMobileCams,
}) => {
  const [studioMode, setStudioMode] = useState(false);
  const [selectedTransition, setSelectedTransition] = useState<TransitionMode>('fade');
  const [transitionDurationMs, setTransitionDurationMs] = useState<number>(350);
  const [transitionNonce, setTransitionNonce] = useState<number>(0);
  const [stagedPayload, setStagedPayload] = useState<ProjectorPayload>(projectorPayload);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [inlineSourceMode, setInlineSourceMode] = useState<'none' | 'edit' | 'add'>('none');
  const [newInlineType, setNewInlineType] = useState<SceneSource['type']>('camera');
  const [newInlineLabel, setNewInlineLabel] = useState('');
  const [newInlineValue, setNewInlineValue] = useState('');
  const [webcams, setWebcams] = useState<MediaDeviceInfo[]>([]);
  const [captureSources, setCaptureSources] = useState<CaptureSourceInfo[]>([]);
  const [mobileStreamTick, setMobileStreamTick] = useState(0);

  useEffect(() => subscribeMobileStreams(() => setMobileStreamTick((n) => n + 1)), []);

  const refreshInlineDevices = async () => {
    try {
      if (navigator.mediaDevices?.enumerateDevices) {
        const list = await navigator.mediaDevices.enumerateDevices();
        setWebcams(list.filter((d) => d.kind === 'videoinput'));
      }
    } catch {
      // Ignore permission errors
    }
    try {
      const list = await window.elShaddaiAPI?.getCaptureSources();
      if (list) setCaptureSources(list);
    } catch {
      // Ignore non-Electron mode
    }
  };

  useEffect(() => {
    refreshInlineDevices();
  }, []);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const programCanvasRef = useRef<HTMLCanvasElement>(null);
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const previewCompositorRef = useRef<SceneCompositor | null>(null);
  const programCompositorRef = useRef<SceneCompositor | null>(null);
  const onProgramCanvasReadyRef = useRef(onProgramCanvasReady);
  onProgramCanvasReadyRef.current = onProgramCanvasReady;
  const dragRef = useRef<DragState | null>(null);

  const mixerEngineRef = useRef<AudioMixerEngine | null>(null);
  const [channels, setChannels] = useState<AudioChannelConfig[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<string>('mic-pulpit');
  const [audioStarted, setAudioStarted] = useState(false);
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [meterLevels, setMeterLevels] = useState<Record<string, number>>({});
  const [audioPropsOpen, setAudioPropsOpen] = useState(false);
  const onAudioMixerReadyRef = useRef(onAudioMixerReady);
  onAudioMixerReadyRef.current = onAudioMixerReady;

  const [rightTab, setRightTab] = useState<'bible' | 'hymns' | 'lt'>('bible');
  const [query, setQuery] = useState('');
  const [selectedVerseId, setSelectedVerseId] = useState<number | null>(null);
  const [selectedHymn, setSelectedHymn] = useState<Hymn | null>(null);
  const [selectedSlideIndex, setSelectedSlideIndex] = useState(-1);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const previewScene = useMemo(
    () => scenes.find((s) => s.id === previewSceneId) ?? scenes[0] ?? null,
    [scenes, previewSceneId]
  );

  const programScene = useMemo(
    () => scenes.find((s) => s.id === programSceneId) ?? scenes[0] ?? null,
    [scenes, programSceneId]
  );

  const activeEditScene = studioMode ? previewScene : programScene;

  const activeSources: SceneSource[] = useMemo(() => {
    if (!activeEditScene) return [];
    try {
      return JSON.parse(activeEditScene.sources_json) as SceneSource[];
    } catch {
      return [];
    }
  }, [activeEditScene]);

  const selectedSource = useMemo(
    () => activeSources.find((s) => s.id === selectedSourceId) ?? activeSources[0] ?? null,
    [activeSources, selectedSourceId]
  );

  const parsedSlides: HymnSlide[] = useMemo(() => {
    if (!selectedHymn) return [];
    try {
      return JSON.parse(selectedHymn.slides_json) as HymnSlide[];
    } catch {
      return [];
    }
  }, [selectedHymn]);

  // Initialize Program Compositor (re-binds when studioMode mounts/unmounts its canvas)
  useEffect(() => {
    if (!programCanvasRef.current) return;
    const pgm = new SceneCompositor(programCanvasRef.current);
    programCompositorRef.current = pgm;
    pgm.start();
    onProgramCanvasReadyRef.current?.(programCanvasRef.current);

    return () => {
      onProgramCanvasReadyRef.current?.(null);
      pgm.stop();
      programCompositorRef.current = null;
    };
  }, [studioMode]);

  useEffect(() => {
    if (!studioMode || !previewCanvasRef.current) return;
    const pvw = new SceneCompositor(previewCanvasRef.current);
    previewCompositorRef.current = pvw;
    pvw.start();
    return () => {
      pvw.stop();
      previewCompositorRef.current = null;
    };
  }, [studioMode]);

  useEffect(() => {
    if (!studioMode) {
      setStagedPayload(projectorPayload);
    }
  }, [studioMode, projectorPayload]);

  useEffect(() => {
    if (!studioMode || !previewScene || !previewCompositorRef.current) return;
    let cancelled = false;
    resolveSceneLayersFromJson(previewScene.sources_json).then((layers) => {
      if (cancelled || !previewCompositorRef.current) return;
      previewCompositorRef.current.setScene(
        {
          id: previewScene.id,
          name: previewScene.name,
          sourceLabel: `Preview • ${previewScene.transition_type.toUpperCase()}`,
          layers,
          overlay: stagedPayload.lowerThird ?? null,
          lyricLines: stagedPayload.lines,
          reference: stagedPayload.reference,
        },
        'cut',
        0
      );
    });
    return () => {
      cancelled = true;
    };
  }, [studioMode, previewScene, stagedPayload, mobileStreamTick]);

  const prevProgramKeyRef = useRef<string>('');

  useEffect(() => {
    if (!programScene || !programCompositorRef.current) return;
    let cancelled = false;
    const programKey = `${programScene.id}-${transitionNonce}`;
    const shouldAnimate = prevProgramKeyRef.current !== programKey;
    prevProgramKeyRef.current = programKey;

    resolveSceneLayersFromJson(programScene.sources_json).then((layers) => {
      if (cancelled || !programCompositorRef.current) return;
      programCompositorRef.current.setScene(
        {
          id: programKey,
          name: programScene.name,
          sourceLabel: streamState.isStreaming
            ? `EN VIVO (${streamState.encoderUsed})`
            : 'PROGRAMA LISTO',
          layers,
          overlay: projectorPayload.lowerThird ?? null,
          lyricLines: projectorPayload.lines,
          reference: projectorPayload.reference,
        },
        shouldAnimate ? lastTransitionMode : 'cut',
        shouldAnimate ? lastTransitionMs : 0
      );
    });
    return () => {
      cancelled = true;
    };
  }, [
    studioMode,
    programScene,
    projectorPayload,
    streamState.isStreaming,
    streamState.encoderUsed,
    lastTransitionMode,
    lastTransitionMs,
    transitionNonce,
    mobileStreamTick,
  ]);

  // Interactive drag & resize on stage canvas
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const drag = dragRef.current;
      const box = stageContainerRef.current;
      if (!drag || !box || !activeEditScene) return;
      const rect = box.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const dx = ((e.clientX - drag.startX) / rect.width) * 1920;
      const dy = ((e.clientY - drag.startY) / rect.height) * 1080;

      const next = activeSources.map((s) => {
        if (s.id !== drag.sourceId) return s;
        if (drag.mode === 'move') {
          return {
            ...s,
            x: Math.round(Math.max(0, Math.min(1920 - s.width, drag.origX + dx))),
            y: Math.round(Math.max(0, Math.min(1080 - s.height, drag.origY + dy))),
          };
        }
        return {
          ...s,
          width: Math.round(Math.max(160, Math.min(1920 - s.x, drag.origW + dx))),
          height: Math.round(Math.max(90, Math.min(1080 - s.y, drag.origH + dy))),
        };
      });
      onUpdateSceneSources(activeEditScene.id, next);
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [activeEditScene, activeSources, onUpdateSceneSources]);

  useEffect(() => {
    const engine = new AudioMixerEngine();
    mixerEngineRef.current = engine;
    setChannels(engine.getChannels());
    onAudioMixerReadyRef.current?.(engine);
    return () => {
      onAudioMixerReadyRef.current?.(null);
      engine.dispose();
    };
  }, []);

  useEffect(() => {
    if (!audioStarted) return;
    const timer = window.setInterval(() => {
      const eng = mixerEngineRef.current;
      if (!eng) return;
      const next: Record<string, number> = {};
      for (const ch of eng.getChannels()) {
        next[ch.id] = eng.getMeterLevel(ch.id);
      }
      setMeterLevels(next);
    }, 50);
    return () => window.clearInterval(timer);
  }, [audioStarted]);

  const refreshAudioInputs = async () => {
    try {
      if (navigator.mediaDevices?.enumerateDevices) {
        const list = await navigator.mediaDevices.enumerateDevices();
        setAudioInputs(list.filter((d) => d.kind === 'audioinput'));
      }
    } catch {
      // Ignore permission errors
    }
  };

  useEffect(() => {
    refreshAudioInputs();
  }, []);

  const handleInitAudioEngine = async () => {
    if (!mixerEngineRef.current) return;
    await mixerEngineRef.current.initialize();
    await refreshAudioInputs();
    setAudioStarted(true);
  };

  const handleConnectAudioDevice = async (channelId: string, deviceId?: string) => {
    if (!mixerEngineRef.current) return;
    await mixerEngineRef.current.connectInputDevice(channelId, deviceId);
    await refreshAudioInputs();
    setAudioStarted(true);
    setChannels(mixerEngineRef.current.getChannels());
  };

  const handleConnectDesktopAudio = async (channelId: string) => {
    if (!mixerEngineRef.current || !navigator.mediaDevices?.getDisplayMedia) return;
    await mixerEngineRef.current.initialize();
    const displayStream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: true,
    });
    displayStream.getVideoTracks().forEach((t) => t.stop());
    const audioTracks = displayStream.getAudioTracks();
    if (audioTracks.length > 0) {
      mixerEngineRef.current.connectMediaStream(channelId, new MediaStream(audioTracks));
      setAudioStarted(true);
      setChannels(mixerEngineRef.current.getChannels());
    }
  };

  const handleConnectMobileAudio = async (channelId: string, camId: string) => {
    if (!mixerEngineRef.current) return;
    const audioStream = getMobileCamAudioStream(camId);
    if (!audioStream) return;
    await mixerEngineRef.current.initialize();
    mixerEngineRef.current.connectMediaStream(channelId, audioStream);
    setAudioStarted(true);
    setChannels(mixerEngineRef.current.getChannels());
  };

  // Global Hotkeys (F1-F8 scenes, Space transition, Escape clear, M mute mic)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key >= 'F1' && e.key <= 'F8') {
        e.preventDefault();
        const idx = Number(e.key.slice(1)) - 1;
        const target = scenes[idx];
        if (target) {
          if (studioMode) onSelectPreview(target);
          else onSelectProgramDirect(target);
        }
        return;
      }

      if (e.code === 'Space' && studioMode) {
        e.preventDefault();
        triggerStudioTransition(selectedTransition);
        return;
      }

      if (e.key === 'Escape' && !audioPropsOpen) {
        clearProjectedContent();
        return;
      }

      if (e.key.toLowerCase() === 'm') {
        const mic = channels.find((c) => c.id === 'mic-pulpit') ?? channels[0];
        if (mic) updateChannel(mic.id, { muted: !mic.muted });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleAddAudioChannel = async () => {
    if (!mixerEngineRef.current) return;
    await mixerEngineRef.current.initialize();
    setAudioStarted(true);
    const id = `mic-${Date.now()}`;
    const created = mixerEngineRef.current.addChannel({
      id,
      label: `Mic Aux ${channels.length + 1}`,
      sourceKind: 'microphone',
      gainDb: 0,
      muted: false,
      mono: false,
      pan: 0,
      monitoringMode: 'none',
      eqLowDb: 0,
      eqMidDb: 0,
      eqHighDb: 0,
      compressorEnabled: true,
      noiseGateDb: -52,
      duckingEnabled: false,
      syncOffsetMs: 0,
    });
    setChannels(mixerEngineRef.current.getChannels());
    setSelectedChannelId(created.id);
    setAudioPropsOpen(true);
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

  const handleToggleInlineSource = (sourceId: string) => {
    if (!activeEditScene) return;
    const next = activeSources.map((s) =>
      s.id === sourceId ? { ...s, visible: !s.visible } : s
    );
    onUpdateSceneSources(activeEditScene.id, next);
  };

  const handleMoveInlineSource = (index: number, direction: 'up' | 'down') => {
    if (!activeEditScene) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= activeSources.length) return;
    const copy = [...activeSources];
    const [moved] = copy.splice(index, 1);
    if (moved) copy.splice(targetIdx, 0, moved);
    onUpdateSceneSources(activeEditScene.id, copy);
  };

  const handleDeleteInlineSource = (sourceId: string) => {
    if (!activeEditScene) return;
    const next = activeSources.filter((s) => s.id !== sourceId);
    onUpdateSceneSources(activeEditScene.id, next);
  };

  const updateSelectedGeometry = (
    patch: Partial<Pick<SceneSource, 'x' | 'y' | 'width' | 'height'>>
  ) => {
    if (!activeEditScene || !selectedSource) return;
    const next = activeSources.map((s) =>
      s.id === selectedSource.id ? { ...s, ...patch } : s
    );
    onUpdateSceneSources(activeEditScene.id, next);
  };

  const updateSelectedSource = (patch: Partial<SceneSource>) => {
    if (!activeEditScene || !selectedSource) return;
    const next = activeSources.map((s) =>
      s.id === selectedSource.id ? { ...s, ...patch } : s
    );
    onUpdateSceneSources(activeEditScene.id, next);
  };

  const handleAddInlineSource = () => {
    if (!activeEditScene) return;
    const id = `src-${Date.now()}`;
    const defaultLabels: Record<SceneSource['type'], string> = {
      'mobile-cam': 'Cámara Móvil QR',
      camera: 'Cámara Web',
      screen: 'Captura de Pantalla',
      webview: 'Fuente Web',
      image: 'Imagen',
      overlay: 'Superposición',
      projector: 'Proyector',
    };

    const chosenMobile =
      newInlineValue || mobileCams[0]?.id || '';
    const chosenWebcam =
      newInlineValue || webcams[0]?.deviceId || '';
    const chosenCapture =
      newInlineValue || captureSources[0]?.id || '';

    const source: SceneSource = {
      id,
      type: newInlineType,
      label: newInlineLabel.trim() || defaultLabels[newInlineType],
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
      visible: true,
      ...(newInlineType === 'mobile-cam'
        ? { captureSourceId: chosenMobile, deviceId: chosenMobile }
        : newInlineType === 'camera'
          ? { deviceId: chosenWebcam }
          : newInlineType === 'screen'
            ? { captureSourceId: chosenCapture }
            : newInlineType === 'webview'
              ? { url: newInlineValue.trim() || 'https://elshaddai.tv' }
              : newInlineType === 'image'
                ? { url: newInlineValue.trim() }
                : {}),
    };

    onUpdateSceneSources(activeEditScene.id, [...activeSources, source]);
    setSelectedSourceId(id);
    setNewInlineLabel('');
    setNewInlineValue('');
    setInlineSourceMode('none');
  };

  const handleSearchChange = (value: string) => {
    setQuery(value);
    if (rightTab === 'bible') {
      onSearchBible(value);
    } else if (rightTab === 'hymns') {
      onSearchHymns(value);
    }
  };

  const triggerStudioTransition = (mode: TransitionMode) => {
    const ms = mode === 'cut' ? 0 : transitionDurationMs;
    if (studioMode) {
      onProjectPayload(stagedPayload);
    }
    setTransitionNonce((n) => n + 1);
    onTransitionToProgram(mode, ms);
  };

  const applyPayloadTarget = (next: ProjectorPayload) => {
    if (studioMode) {
      setStagedPayload(next);
    } else {
      onProjectPayload(next);
    }
  };

  const clearProjectedContent = () => {
    setSelectedVerseId(null);
    setSelectedHymn(null);
    setSelectedSlideIndex(-1);
    const cleared: ProjectorPayload = {
      kind: 'logo',
      title: 'El Shaddai Gran Visión',
      subtitle: 'Bienvenidos a la Casa del Señor',
      lowerThird: (studioMode ? stagedPayload : projectorPayload).lowerThird ?? null,
    };
    setStagedPayload(cleared);
    onProjectPayload(cleared);
  };

  const projectVerse = (verse: BibleVerse) => {
    const current = studioMode ? stagedPayload : projectorPayload;
    if (selectedVerseId === verse.id && current.kind === 'verse') {
      setSelectedVerseId(null);
      clearProjectedContent();
      return;
    }
    setSelectedVerseId(verse.id);
    applyPayloadTarget({
      kind: 'verse',
      lines: [verse.text],
      reference: `${verse.book_name} ${verse.chapter}:${verse.verse}`,
      lowerThird: current.lowerThird ?? null,
    });
  };

  const toggleHymn = (hymn: Hymn) => {
    const current = studioMode ? stagedPayload : projectorPayload;
    if (selectedHymn?.id === hymn.id) {
      setSelectedHymn(null);
      setSelectedSlideIndex(-1);
      if (current.kind === 'hymn') {
        clearProjectedContent();
      }
      return;
    }
    projectHymnSlide(hymn, 0);
  };

  const projectHymnSlide = (hymn: Hymn, slideIdx: number) => {
    const current = studioMode ? stagedPayload : projectorPayload;
    if (
      selectedHymn?.id === hymn.id &&
      selectedSlideIndex === slideIdx &&
      current.kind === 'hymn'
    ) {
      setSelectedSlideIndex(-1);
      clearProjectedContent();
      return;
    }
    setSelectedHymn(hymn);
    setSelectedSlideIndex(slideIdx);
    let slides: HymnSlide[] = [];
    try {
      slides = JSON.parse(hymn.slides_json) as HymnSlide[];
    } catch {
      slides = [];
    }
    const slide = slides[slideIdx] ?? slides[0];
    if (!slide) return;
    applyPayloadTarget({
      kind: 'hymn',
      title: hymn.number ? `Himno #${hymn.number} — ${hymn.title}` : hymn.title,
      subtitle: slide.label,
      lines: slide.lines,
      lowerThird: current.lowerThird ?? null,
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as HymnImportItem[];
      if (!Array.isArray(parsed)) {
        setImportStatus('El JSON debe ser un arreglo.');
        return;
      }
      const count = await onImportHymns(parsed);
      setImportStatus(`Importados ${count} himnos.`);
    } catch {
      setImportStatus('Error al leer JSON.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-midnight text-text-pure">
      {/* MAIN OBS WORKSPACE */}
      <div className="flex min-h-0 flex-1 gap-2 overflow-hidden p-2">
        {/* LEFT SIDEBAR: Escenas (Top) + Fuentes (Bottom) */}
        <aside className="flex w-64 shrink-0 flex-col gap-2 min-h-0">
          {/* Escenas Dock */}
          <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-surface-gray/40 bg-slate-900/70">
            <div className="border-b border-surface-gray/30 px-3 py-1.5 font-heading text-[11px] font-bold uppercase tracking-wider text-slate-200">
              Escenas
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto p-1.5">
              {scenes.map((scene) => {
                const isActive = studioMode
                  ? scene.id === previewScene?.id
                  : scene.id === programScene?.id;
                const isProgram = scene.id === programScene?.id;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => {
                      if (studioMode) {
                        onSelectPreview(scene);
                      } else {
                        onSelectProgramDirect(scene);
                      }
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      isActive
                        ? 'bg-accent-blue text-text-pure font-semibold'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <span className="truncate">{scene.name}</span>
                    {studioMode && isProgram && (
                      <span className="ml-1 rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-bold">
                        PGM
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-1 border-t border-surface-gray/30 px-2 py-1">
              <button
                type="button"
                onClick={onOpenCreateScene}
                className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-accent-cyan"
                title="Nueva escena"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              {activeEditScene && (
                <button
                  type="button"
                  onClick={() => onOpenEditScene(activeEditScene)}
                  className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-accent-gold"
                  title="Editar escena"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </section>

          {/* Fuentes Dock */}
          <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-surface-gray/40 bg-slate-900/70">
            <div className="border-b border-surface-gray/30 px-3 py-1.5 font-heading text-[11px] font-bold uppercase tracking-wider text-slate-200">
              Fuentes {activeEditScene ? `• ${activeEditScene.name}` : ''}
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto p-1.5">
              {activeSources.map((src) => {
                const selected = src.id === selectedSource?.id;
                return (
                  <div
                    key={src.id}
                    onClick={() => setSelectedSourceId(src.id)}
                    className={`flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs transition ${
                      selected
                        ? 'bg-accent-blue/30 border border-accent-cyan/60 text-text-pure'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className={`truncate ${
                        !src.visible ? 'text-slate-500 line-through' : ''
                      }`}
                    >
                      {src.label}
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSourceId(src.id);
                          refreshInlineDevices();
                          setInlineSourceMode((m) =>
                            m === 'edit' && selectedSource?.id === src.id ? 'none' : 'edit'
                          );
                        }}
                        className="rounded p-0.5 text-slate-400 hover:text-accent-cyan"
                        title="Modificar propiedades"
                      >
                        <Sliders className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleInlineSource(src.id);
                        }}
                        className="rounded p-0.5 text-slate-300 hover:text-accent-cyan"
                        title={src.visible ? 'Ocultar' : 'Mostrar'}
                      >
                        {src.visible ? (
                          <Eye className="h-3.5 w-3.5 text-accent-cyan" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
              {activeSources.length === 0 && (
                <div className="p-3 text-center text-[11px] text-slate-500">
                  Sin fuentes. Presiona + abajo.
                </div>
              )}
            </div>

            {/* Inline Quick-Add or Source Properties Panel */}
            {inlineSourceMode === 'add' && activeEditScene && (
              <div className="space-y-1.5 border-t border-surface-gray/40 bg-midnight/90 p-2 text-[11px]">
                <div className="flex items-center justify-between font-bold text-accent-cyan">
                  <span>Nueva Fuente</span>
                  <button
                    type="button"
                    onClick={() => setInlineSourceMode('none')}
                    className="text-slate-400 hover:text-text-pure"
                  >
                    ✕
                  </button>
                </div>
                <select
                  value={newInlineType}
                  onChange={(e) => {
                    setNewInlineType(e.target.value as SceneSource['type']);
                    setNewInlineValue('');
                    refreshInlineDevices();
                  }}
                  className="w-full rounded border border-surface-gray/60 bg-slate-900 px-1.5 py-1 text-text-pure"
                >
                  <option value="mobile-cam">Cámara Móvil QR (Wi-Fi)</option>
                  <option value="camera">Cámara Web / Capturadora</option>
                  <option value="screen">Captura de Pantalla / Ventana</option>
                  <option value="webview">Fuente Web (URL)</option>
                  <option value="image">Imagen</option>
                  <option value="projector">Señal Proyector</option>
                  <option value="overlay">Superposición</option>
                </select>
                <input
                  type="text"
                  value={newInlineLabel}
                  onChange={(e) => setNewInlineLabel(e.target.value)}
                  placeholder="Nombre (opcional)"
                  className="w-full rounded border border-surface-gray/60 bg-slate-900 px-1.5 py-1 text-text-pure"
                />
                {newInlineType === 'mobile-cam' && (
                  <select
                    value={newInlineValue}
                    onChange={(e) => setNewInlineValue(e.target.value)}
                    className="w-full rounded border border-surface-gray/60 bg-slate-900 px-1.5 py-1 text-text-pure"
                  >
                    {mobileCams.length === 0 ? (
                      <option value="">Sin cámaras QR conectadas</option>
                    ) : (
                      mobileCams.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.id})
                        </option>
                      ))
                    )}
                  </select>
                )}
                {newInlineType === 'camera' && (
                  <select
                    value={newInlineValue}
                    onChange={(e) => setNewInlineValue(e.target.value)}
                    className="w-full rounded border border-surface-gray/60 bg-slate-900 px-1.5 py-1 text-text-pure"
                  >
                    {webcams.length === 0 ? (
                      <option value="">Cámara predeterminada</option>
                    ) : (
                      webcams.map((d, i) => (
                        <option key={d.deviceId || i} value={d.deviceId}>
                          {d.label || `Cámara ${i + 1}`}
                        </option>
                      ))
                    )}
                  </select>
                )}
                {newInlineType === 'screen' && (
                  <select
                    value={newInlineValue}
                    onChange={(e) => setNewInlineValue(e.target.value)}
                    className="w-full rounded border border-surface-gray/60 bg-slate-900 px-1.5 py-1 text-text-pure"
                  >
                    {captureSources.length === 0 ? (
                      <option value="">Pantalla principal</option>
                    ) : (
                      captureSources.map((cs) => (
                        <option key={cs.id} value={cs.id}>
                          {cs.name}
                        </option>
                      ))
                    )}
                  </select>
                )}
                {(newInlineType === 'webview' || newInlineType === 'image') && (
                  <input
                    type="text"
                    value={newInlineValue}
                    onChange={(e) => setNewInlineValue(e.target.value)}
                    placeholder={newInlineType === 'webview' ? 'https://...' : 'URL o ruta de imagen'}
                    className="w-full rounded border border-surface-gray/60 bg-slate-900 px-1.5 py-1 text-text-pure"
                  />
                )}
                <button
                  type="button"
                  onClick={handleAddInlineSource}
                  className="w-full rounded bg-accent-blue py-1 font-bold text-text-pure hover:bg-accent-blue/90"
                >
                  Agregar Fuente
                </button>
              </div>
            )}

            {inlineSourceMode === 'edit' && selectedSource && activeEditScene && (
              <div className="space-y-1.5 border-t border-surface-gray/40 bg-midnight/90 p-2 text-[11px]">
                <div className="flex items-center justify-between font-bold text-accent-gold">
                  <span>Editar: {selectedSource.label}</span>
                  <button
                    type="button"
                    onClick={() => setInlineSourceMode('none')}
                    className="text-slate-400 hover:text-text-pure"
                  >
                    ✕
                  </button>
                </div>
                <input
                  type="text"
                  value={selectedSource.label}
                  onChange={(e) => updateSelectedSource({ label: e.target.value })}
                  placeholder="Nombre de la fuente"
                  className="w-full rounded border border-surface-gray/60 bg-slate-900 px-1.5 py-1 text-text-pure"
                />
                {selectedSource.type === 'mobile-cam' && (
                  <select
                    value={selectedSource.captureSourceId ?? selectedSource.deviceId ?? ''}
                    onChange={(e) =>
                      updateSelectedSource({
                        captureSourceId: e.target.value,
                        deviceId: e.target.value,
                      })
                    }
                    className="w-full rounded border border-surface-gray/60 bg-slate-900 px-1.5 py-1 text-text-pure"
                  >
                    {mobileCams.length === 0 ? (
                      <option value={selectedSource.captureSourceId ?? ''}>
                        Sin cámaras QR conectadas
                      </option>
                    ) : (
                      mobileCams.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.id})
                        </option>
                      ))
                    )}
                  </select>
                )}
                {selectedSource.type === 'camera' && (
                  <select
                    value={selectedSource.deviceId ?? ''}
                    onChange={(e) => updateSelectedSource({ deviceId: e.target.value })}
                    className="w-full rounded border border-surface-gray/60 bg-slate-900 px-1.5 py-1 text-text-pure"
                  >
                    <option value="">Cámara predeterminada</option>
                    {webcams.map((d, i) => (
                      <option key={d.deviceId || i} value={d.deviceId}>
                        {d.label || `Cámara ${i + 1}`}
                      </option>
                    ))}
                  </select>
                )}
                {selectedSource.type === 'screen' && (
                  <select
                    value={selectedSource.captureSourceId ?? ''}
                    onChange={(e) => updateSelectedSource({ captureSourceId: e.target.value })}
                    className="w-full rounded border border-surface-gray/60 bg-slate-900 px-1.5 py-1 text-text-pure"
                  >
                    <option value="">Pantalla predeterminada</option>
                    {captureSources.map((cs) => (
                      <option key={cs.id} value={cs.id}>
                        {cs.name}
                      </option>
                    ))}
                  </select>
                )}
                {(selectedSource.type === 'webview' || selectedSource.type === 'image') && (
                  <input
                    type="text"
                    value={selectedSource.url ?? ''}
                    onChange={(e) => updateSelectedSource({ url: e.target.value })}
                    placeholder={selectedSource.type === 'webview' ? 'https://...' : 'URL / ruta'}
                    className="w-full rounded border border-surface-gray/60 bg-slate-900 px-1.5 py-1 text-text-pure"
                  />
                )}
                <div className="grid grid-cols-4 gap-1">
                  <label className="flex flex-col text-[9px] text-slate-400">
                    X
                    <input
                      type="number"
                      value={selectedSource.x}
                      onChange={(e) => updateSelectedGeometry({ x: Number(e.target.value) || 0 })}
                      className="rounded border border-surface-gray/60 bg-slate-900 px-1 py-0.5 text-[11px] text-text-pure"
                    />
                  </label>
                  <label className="flex flex-col text-[9px] text-slate-400">
                    Y
                    <input
                      type="number"
                      value={selectedSource.y}
                      onChange={(e) => updateSelectedGeometry({ y: Number(e.target.value) || 0 })}
                      className="rounded border border-surface-gray/60 bg-slate-900 px-1 py-0.5 text-[11px] text-text-pure"
                    />
                  </label>
                  <label className="flex flex-col text-[9px] text-slate-400">
                    Ancho
                    <input
                      type="number"
                      value={selectedSource.width}
                      onChange={(e) =>
                        updateSelectedGeometry({ width: Math.max(80, Number(e.target.value) || 80) })
                      }
                      className="rounded border border-surface-gray/60 bg-slate-900 px-1 py-0.5 text-[11px] text-text-pure"
                    />
                  </label>
                  <label className="flex flex-col text-[9px] text-slate-400">
                    Alto
                    <input
                      type="number"
                      value={selectedSource.height}
                      onChange={(e) =>
                        updateSelectedGeometry({ height: Math.max(60, Number(e.target.value) || 60) })
                      }
                      className="rounded border border-surface-gray/60 bg-slate-900 px-1 py-0.5 text-[11px] text-text-pure"
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-surface-gray/30 px-2 py-1">
              <div className="flex items-center gap-1">
                {activeEditScene && (
                  <button
                    type="button"
                    onClick={() => {
                      refreshInlineDevices();
                      setInlineSourceMode((m) => (m === 'add' ? 'none' : 'add'));
                    }}
                    className={`rounded p-1 hover:bg-slate-800 ${
                      inlineSourceMode === 'add' ? 'text-accent-cyan bg-slate-800' : 'text-slate-300 hover:text-accent-cyan'
                    }`}
                    title="Agregar nueva fuente"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                )}
                {selectedSource && (
                  <button
                    type="button"
                    onClick={() => {
                      refreshInlineDevices();
                      setInlineSourceMode((m) => (m === 'edit' ? 'none' : 'edit'));
                    }}
                    className={`rounded p-1 hover:bg-slate-800 ${
                      inlineSourceMode === 'edit' ? 'text-accent-gold bg-slate-800' : 'text-slate-300 hover:text-accent-gold'
                    }`}
                    title="Editar fuente seleccionada"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                  </button>
                )}
                {selectedSource && (
                  <button
                    type="button"
                    onClick={() => handleDeleteInlineSource(selectedSource.id)}
                    className="rounded p-1 text-slate-300 hover:bg-red-500/20 hover:text-red-300"
                    title="Eliminar fuente seleccionada"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {selectedSource && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      handleMoveInlineSource(
                        activeSources.findIndex((s) => s.id === selectedSource.id),
                        'up'
                      )
                    }
                    className="rounded p-1 text-slate-300 hover:bg-slate-800"
                    title="Subir"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleMoveInlineSource(
                        activeSources.findIndex((s) => s.id === selectedSource.id),
                        'down'
                      )
                    }
                    className="rounded p-1 text-slate-300 hover:bg-slate-800"
                    title="Bajar"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </section>
        </aside>

        {/* CENTER + RIGHT AREA */}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {/* UPPER STAGE: Canvas (Center) + Biblias/Himnario/LowerThirds (Right) */}
          <div className="flex min-h-0 flex-1 gap-2">
            {/* Stage Canvas Area */}
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-surface-gray/40 bg-black/90 p-2">
                {studioMode ? (
                  <div className="flex h-full w-full items-center gap-2">
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="mb-1 text-center font-heading text-[10px] font-bold uppercase text-accent-cyan">
                        Vista Previa ({previewScene?.name ?? '—'})
                      </span>
                      <canvas
                        ref={previewCanvasRef}
                        width={960}
                        height={540}
                        className="aspect-video w-full rounded border border-accent-cyan/40 bg-midnight"
                      />
                    </div>

                    <div className="flex w-28 shrink-0 flex-col items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => triggerStudioTransition(selectedTransition)}
                        className="flex w-full flex-col items-center justify-center gap-1 rounded-xl bg-accent-blue px-2 py-3 font-heading text-[11px] font-bold uppercase text-text-pure shadow-glow-blue transition hover:bg-accent-blue/90"
                        title="Pasar Vista Previa al En Vivo"
                      >
                        <ArrowRight className="h-5 w-5" />
                        <span>Al En Vivo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerStudioTransition('cut')}
                        className="w-full rounded-lg border border-surface-gray/60 bg-midnight py-1.5 font-heading text-[10px] font-bold uppercase text-slate-200 hover:border-accent-cyan"
                      >
                        Cut Rápido
                      </button>
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="mb-1 text-center font-heading text-[10px] font-bold uppercase text-red-400">
                        En Vivo / Programa ({programScene?.name ?? '—'})
                      </span>
                      <canvas
                        ref={programCanvasRef}
                        width={1280}
                        height={720}
                        className="aspect-video w-full rounded border border-red-500/40 bg-midnight"
                      />
                    </div>
                  </div>
                ) : (
                  <div
                    ref={stageContainerRef}
                    className="relative aspect-video h-full max-h-full max-w-full overflow-hidden rounded border border-surface-gray/50 bg-midnight select-none"
                  >
                    <canvas
                      ref={programCanvasRef}
                      width={1280}
                      height={720}
                      className="h-full w-full"
                    />
                    {activeSources
                      .filter((s) => s.visible)
                      .map((src) => {
                        const isSel = src.id === selectedSource?.id;
                        return (
                          <div
                            key={src.id}
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              setSelectedSourceId(src.id);
                              dragRef.current = {
                                sourceId: src.id,
                                mode: 'move',
                                startX: e.clientX,
                                startY: e.clientY,
                                origX: src.x,
                                origY: src.y,
                                origW: src.width,
                                origH: src.height,
                              };
                            }}
                            style={{
                              left: `${(src.x / 1920) * 100}%`,
                              top: `${(src.y / 1080) * 100}%`,
                              width: `${(src.width / 1920) * 100}%`,
                              height: `${(src.height / 1080) * 100}%`,
                            }}
                            className={`absolute cursor-move ${
                              isSel
                                ? 'border-2 border-red-500'
                                : 'border border-transparent hover:border-accent-cyan/50'
                            }`}
                          >
                            {isSel && (
                              <div
                                onMouseDown={(e) => {
                                  e.stopPropagation();
                                  dragRef.current = {
                                    sourceId: src.id,
                                    mode: 'resize',
                                    startX: e.clientX,
                                    startY: e.clientY,
                                    origX: src.x,
                                    origY: src.y,
                                    origW: src.width,
                                    origH: src.height,
                                  };
                                }}
                                className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize border border-white bg-red-500"
                              />
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>

              {/* OBS-style Source Properties Bar below canvas */}
              <div className="flex h-8 shrink-0 items-center justify-between rounded-lg border border-surface-gray/40 bg-slate-900/70 px-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-accent-gold">
                    {selectedSource ? selectedSource.label : 'Sin fuente'}
                  </span>
                  {selectedSource && (
                    <button
                      type="button"
                      onClick={() => {
                        refreshInlineDevices();
                        setInlineSourceMode((m) => (m === 'edit' ? 'none' : 'edit'));
                      }}
                      className="flex items-center gap-1 rounded border border-surface-gray/60 bg-midnight px-2 py-0.5 text-[11px] text-slate-200 hover:border-accent-cyan"
                    >
                      <Sliders className="h-3 w-3 text-accent-cyan" />
                      Propiedades
                    </button>
                  )}
                  {selectedSource && !studioMode && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedGeometry({ x: 0, y: 0, width: 1920, height: 1080 })
                        }
                        className="flex items-center gap-1 rounded border border-surface-gray/60 bg-midnight px-2 py-0.5 text-[11px] text-slate-200 hover:border-accent-cyan"
                      >
                        <Maximize2 className="h-3 w-3" />
                        Pantalla Completa
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedGeometry({ x: 1320, y: 680, width: 540, height: 340 })
                        }
                        className="rounded border border-surface-gray/60 bg-midnight px-2 py-0.5 text-[11px] text-slate-200 hover:border-accent-cyan"
                      >
                        PiP Der.
                      </button>
                    </>
                  )}
                </div>
                {selectedSource && (
                  <span className="font-mono text-[10px] text-slate-400">
                    {selectedSource.width}×{selectedSource.height} ({selectedSource.x},{' '}
                    {selectedSource.y})
                  </span>
                )}
              </div>
            </div>

            {/* ALWAYS VISIBLE RIGHT DOCK: Biblias | Himnario | Lower Thirds */}
            <aside className="flex w-80 shrink-0 flex-col rounded-xl border border-surface-gray/40 bg-slate-900/70 p-2.5 min-h-0">
              <div className="mb-2 grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setRightTab('bible');
                    setQuery('');
                    onSearchBible('');
                  }}
                  className={`flex items-center justify-center gap-1 rounded-lg py-1.5 font-heading text-[11px] font-bold transition ${
                    rightTab === 'bible'
                      ? 'bg-accent-gold text-midnight'
                      : 'bg-midnight/80 text-slate-300 hover:text-text-pure'
                  }`}
                >
                  <BrandIcon name="03-biblia" className="h-3.5 w-3.5" />
                  Biblias
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRightTab('hymns');
                    setQuery('');
                    onSearchHymns('');
                  }}
                  className={`flex items-center justify-center gap-1 rounded-lg py-1.5 font-heading text-[11px] font-bold transition ${
                    rightTab === 'hymns'
                      ? 'bg-accent-gold text-midnight'
                      : 'bg-midnight/80 text-slate-300 hover:text-text-pure'
                  }`}
                >
                  <BrandIcon name="04-himnario" className="h-3.5 w-3.5" />
                  Himnario
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('lt')}
                  className={`flex items-center justify-center gap-1 rounded-lg py-1.5 font-heading text-[11px] font-bold transition ${
                    rightTab === 'lt'
                      ? 'bg-accent-gold text-midnight'
                      : 'bg-midnight/80 text-slate-300 hover:text-text-pure'
                  }`}
                >
                  <BrandIcon name="05-lower-thirds" className="h-3.5 w-3.5" />
                  Títulos
                </button>
              </div>

              {(projectorPayload.kind === 'verse' || projectorPayload.kind === 'hymn') && (
                <button
                  type="button"
                  onClick={clearProjectedContent}
                  className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-500/50 bg-red-500/15 py-1.5 font-heading text-[11px] font-bold uppercase tracking-wider text-red-300 transition hover:bg-red-500/25"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  Quitar texto / himno de pantalla
                </button>
              )}

              {rightTab === 'bible' && (
                <>
                  <div className="mb-2 flex gap-1.5">
                    <select
                      value={selectedBibleId ?? ''}
                      onChange={(e) => onSelectBibleId(Number(e.target.value))}
                      className="rounded-lg border border-surface-gray/50 bg-midnight px-2 py-1.5 text-[11px] font-bold text-accent-gold"
                    >
                      {bibles.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code}
                        </option>
                      ))}
                    </select>
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={query}
                        onChange={(e) => handleSearchChange(e.target.value)}
                        placeholder="Juan 3:16, Salmos 23..."
                        className="w-full rounded-lg border border-surface-gray/50 bg-midnight py-1.5 pl-7 pr-2 text-xs text-text-pure placeholder:text-slate-500 focus:border-accent-cyan focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
                    {verses.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => projectVerse(v)}
                        className={`w-full rounded-lg border p-2 text-left transition ${
                          selectedVerseId === v.id
                            ? 'border-accent-gold bg-accent-gold/15'
                            : 'border-surface-gray/40 bg-midnight/80 hover:border-surface-gray'
                        }`}
                      >
                        <div className="flex justify-between text-[11px] font-bold text-accent-gold">
                          <span>
                            {v.book_name} {v.chapter}:{v.verse}
                          </span>
                          <span className="text-[9px] uppercase text-accent-cyan">Proyectar</span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-200">{v.text}</p>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {rightTab === 'hymns' && (
                <>
                  <div className="mb-2 flex gap-1.5">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={query}
                        onChange={(e) => handleSearchChange(e.target.value)}
                        placeholder="Número o título..."
                        className="w-full rounded-lg border border-surface-gray/50 bg-midnight py-1.5 pl-7 pr-2 text-xs text-text-pure"
                      />
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json"
                      onChange={handleImportFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-1 rounded-lg border border-surface-gray/50 bg-midnight px-2 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-accent-gold"
                    >
                      <Upload className="h-3 w-3 text-accent-gold" />
                      JSON
                    </button>
                  </div>
                  {importStatus && (
                    <div className="mb-1.5 rounded bg-accent-blue/15 px-2 py-0.5 text-[10px] text-accent-cyan">
                      {importStatus}
                    </div>
                  )}
                  <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
                    {hymns.map((h) => {
                      const sel = selectedHymn?.id === h.id;
                      return (
                        <div
                          key={h.id}
                          className={`rounded-lg border p-2 ${
                            sel
                              ? 'border-accent-gold bg-accent-gold/15'
                              : 'border-surface-gray/40 bg-midnight/80'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleHymn(h)}
                            className="w-full text-left text-[11px] font-bold text-accent-gold"
                          >
                            {h.number ? `#${h.number}` : 'Coro'} • {h.title}
                          </button>
                          {sel && parsedSlides.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1 border-t border-surface-gray/30 pt-1.5">
                              {parsedSlides.map((slide, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => projectHymnSlide(h, idx)}
                                  className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                                    selectedSlideIndex === idx
                                      ? 'bg-accent-cyan text-midnight'
                                      : 'bg-midnight text-slate-300'
                                  }`}
                                >
                                  {slide.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {rightTab === 'lt' && (
                <>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-300">
                      Lower Thirds
                    </span>
                    <button
                      type="button"
                      onClick={onOpenCreateLowerThird}
                      className="flex items-center gap-1 rounded-md border border-accent-gold/50 bg-accent-gold/15 px-2 py-0.5 text-[10px] font-bold text-accent-gold"
                    >
                      <Plus className="h-3 w-3" />
                      Nuevo
                    </button>
                  </div>
                  <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
                    {lowerThirds.map((lt) => {
                      const active = lt.id === activeLowerThirdId;
                      return (
                        <div
                          key={lt.id}
                          className={`flex items-center justify-between rounded-lg border px-2.5 py-2 ${
                            active
                              ? 'border-accent-gold bg-accent-gold/15'
                              : 'border-surface-gray/40 bg-midnight/80'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onToggleLowerThird(lt)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="truncate text-xs font-semibold text-text-pure">
                              {lt.title}
                            </div>
                            {lt.subtitle && (
                              <div className="truncate text-[10px] text-slate-400">
                                {lt.subtitle}
                              </div>
                            )}
                          </button>
                          <div className="ml-1 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onOpenEditLowerThird(lt)}
                              className="rounded p-1 text-slate-400 hover:text-text-pure"
                            >
                              <Edit2 className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleLowerThird(lt)}
                              className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                active
                                  ? 'bg-accent-gold text-midnight'
                                  : 'bg-surface-gray/40 text-slate-300'
                              }`}
                            >
                              {active ? 'Al Aire' : 'Ver'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </aside>
          </div>

          {/* BOTTOM OBS DOCKS: Mezclador | Transiciones | Controles */}
          <div className="grid h-44 shrink-0 grid-cols-12 gap-2">
            {/* Mezclador de Audio */}
            <section className="col-span-12 flex flex-col rounded-xl border border-surface-gray/40 bg-slate-900/70 p-2.5 lg:col-span-5">
              <div className="mb-1.5 flex items-center justify-between gap-1.5">
                <span className="font-heading text-[11px] font-bold uppercase tracking-wider text-slate-200">
                  Mezclador de Audio (48 kHz)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleAddAudioChannel}
                    className="rounded border border-surface-gray/60 bg-midnight px-1.5 py-0.5 text-[10px] font-bold text-slate-200 hover:border-accent-cyan"
                    title="Agregar fuente de audio"
                  >
                    + Fuente
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      refreshAudioInputs();
                      setAudioPropsOpen((v) => !v);
                    }}
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                      audioPropsOpen
                        ? 'border-accent-cyan bg-accent-cyan/20 text-accent-cyan'
                        : 'border-surface-gray/60 bg-midnight text-slate-200 hover:border-accent-cyan'
                    }`}
                    title="Propiedades avanzadas de audio (OBS)"
                  >
                    <Sliders className="inline h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={handleInitAudioEngine}
                    className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                      audioStarted
                        ? 'bg-accent-cyan/20 text-accent-cyan'
                        : 'bg-accent-gold text-midnight'
                    }`}
                  >
                    {audioStarted ? 'DSP Activo' : 'Activar DSP'}
                  </button>
                </div>
              </div>
              <div className="flex min-h-0 flex-1 gap-1.5 overflow-x-auto">
                {channels.map((ch) => {
                  const meterPct = Math.round((meterLevels[ch.id] ?? 0) * 100);
                  return (
                    <div
                      key={ch.id}
                      onClick={() => setSelectedChannelId(ch.id)}
                      className={`flex min-w-[92px] flex-1 cursor-pointer flex-col items-center justify-between rounded-lg border p-1.5 ${
                        ch.id === selectedChannel?.id
                          ? 'border-accent-cyan bg-midnight'
                          : 'border-surface-gray/40 bg-midnight/75'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between text-[9px]">
                        <span className="font-semibold text-accent-cyan">{ch.gainDb} dB</span>
                        <div className="flex items-center gap-1">
                          {ch.deviceId && (
                            <span
                              className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                              title="Dispositivo conectado"
                            />
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateChannel(ch.id, { muted: !ch.muted });
                            }}
                            className={ch.muted ? 'text-red-400' : 'text-slate-300'}
                          >
                            {ch.muted ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                          </button>
                        </div>
                      </div>
                      <div className="flex h-16 items-center gap-1.5">
                        {/* OBS-style dBFS VU Meter */}
                        <div className="relative h-full w-2 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="absolute bottom-0 left-0 right-0 transition-all duration-75"
                            style={{
                              height: `${ch.muted ? 0 : meterPct}%`,
                              background:
                                'linear-gradient(to top, #10B981 0%, #10B981 65%, #F59E0B 82%, #EF4444 100%)',
                            }}
                          />
                        </div>
                        <input
                          type="range"
                          min={-60}
                          max={12}
                          value={ch.gainDb}
                          onChange={(e) => updateChannel(ch.id, { gainDb: Number(e.target.value) })}
                          className="h-16 w-2 cursor-pointer accent-accent-cyan"
                          style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                        />
                      </div>
                      <div className="w-full truncate text-center text-[10px] text-text-pure">
                        {ch.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Transiciones de Escena */}
            <section className="col-span-12 flex flex-col justify-between rounded-xl border border-surface-gray/40 bg-slate-900/70 p-2.5 lg:col-span-3">
              <div className="font-heading text-[11px] font-bold uppercase tracking-wider text-slate-200">
                Transiciones de Escena
              </div>
              <div className="space-y-1.5">
                <div className="flex gap-1.5">
                  <select
                    value={selectedTransition}
                    onChange={(e) => setSelectedTransition(e.target.value as TransitionMode)}
                    className="min-w-0 flex-1 rounded-lg border border-surface-gray/50 bg-midnight px-2 py-1.5 text-xs text-text-pure"
                  >
                    <option value="fade">Desvanecimiento</option>
                    <option value="slide-left">Deslizar Izquierda</option>
                    <option value="slide-right">Deslizar Derecha</option>
                    <option value="wipe-left">Barrido Horizontal</option>
                    <option value="zoom">Zoom</option>
                    <option value="stinger">Stinger Gold</option>
                    <option value="cut">Corte Directo</option>
                  </select>
                  <div className="flex items-center gap-1 rounded-lg border border-surface-gray/50 bg-midnight px-2">
                    <input
                      type="number"
                      min={50}
                      max={3000}
                      step={50}
                      disabled={selectedTransition === 'cut'}
                      value={selectedTransition === 'cut' ? 0 : transitionDurationMs}
                      onChange={(e) => setTransitionDurationMs(Number(e.target.value))}
                      className="w-12 bg-transparent py-1 text-right text-xs text-accent-cyan focus:outline-none disabled:opacity-40"
                    />
                    <span className="text-[10px] text-slate-400">ms</span>
                  </div>
                </div>
                {studioMode ? (
                  <button
                    type="button"
                    onClick={() => triggerStudioTransition(selectedTransition)}
                    className="w-full rounded-lg bg-accent-blue py-1.5 font-heading text-xs font-bold uppercase text-text-pure hover:bg-accent-blue/90"
                  >
                    Transicionar al Aire
                  </button>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onProjectPayload({
                          kind: 'logo',
                          title: 'El Shaddai Gran Visión',
                          subtitle: 'Bienvenidos a la Casa del Señor',
                          lowerThird: projectorPayload.lowerThird ?? null,
                        })
                      }
                      className="rounded-lg border border-surface-gray/50 bg-midnight py-1.5 text-[11px] font-semibold text-slate-200 hover:border-accent-gold"
                    >
                      Logo Proyector
                    </button>
                    <button
                      type="button"
                      onClick={() => onProjectPayload({ kind: 'blank', lowerThird: null })}
                      className="rounded-lg border border-surface-gray/50 bg-midnight py-1.5 text-[11px] font-semibold text-slate-200 hover:border-red-400"
                    >
                      Negro
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Controles (estilo OBS) */}
            <section className="col-span-12 flex flex-col justify-between rounded-xl border border-surface-gray/40 bg-slate-900/70 p-2.5 lg:col-span-4">
              <div className="font-heading text-[11px] font-bold uppercase tracking-wider text-slate-200">
                Controles
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onToggleStream}
                  className={`rounded-lg py-1.5 font-heading text-xs font-bold transition ${
                    isStreaming
                      ? 'bg-red-600 text-text-pure'
                      : 'bg-accent-blue text-text-pure hover:bg-accent-blue/90'
                  }`}
                >
                  {isStreaming ? 'Detener Transmisión' : 'Iniciar Transmisión'}
                </button>
                <button
                  type="button"
                  onClick={onToggleRecording}
                  className={`rounded-lg border py-1.5 font-heading text-xs font-bold transition ${
                    isRecording
                      ? 'border-red-500 bg-red-600/25 text-red-300'
                      : 'border-surface-gray/60 bg-midnight text-slate-200 hover:border-red-400'
                  }`}
                >
                  {isRecording ? '● Detener Grabación' : 'Iniciar Grabación'}
                </button>
                <button
                  type="button"
                  onClick={onToggleProjector}
                  className={`rounded-lg border py-1.5 font-heading text-xs font-bold transition ${
                    isProjectorOpen
                      ? 'border-accent-cyan bg-accent-cyan/20 text-accent-cyan'
                      : 'border-surface-gray/60 bg-midnight text-slate-200 hover:border-accent-cyan'
                  }`}
                >
                  {isProjectorOpen ? 'Cerrar Proyector' : 'Abrir Proyector'}
                </button>
                <button
                  type="button"
                  onClick={() => setStudioMode((prev) => !prev)}
                  className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-semibold transition ${
                    studioMode
                      ? 'border-accent-gold bg-accent-gold/20 text-accent-gold'
                      : 'border-surface-gray/60 bg-midnight text-slate-200'
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  Modo Estudio
                </button>
                <button
                  type="button"
                  onClick={() => onOpenBrowser(browserState.url)}
                  className="flex items-center justify-center gap-1 rounded-lg border border-surface-gray/60 bg-midnight py-1.5 text-xs font-semibold text-slate-200 hover:border-accent-cyan"
                >
                  <Globe className="h-3.5 w-3.5 text-accent-cyan" />
                  YouTube Premium
                </button>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span className="flex items-center gap-1">
                  <Monitor className="h-3 w-3 text-accent-cyan" /> Monitor:
                </span>
                <select
                  value={targetDisplayId ?? ''}
                  onChange={(e) => onSelectTargetDisplay(Number(e.target.value))}
                  className="max-w-[160px] truncate rounded bg-midnight px-1.5 py-0.5 text-[10px] text-text-pure"
                >
                  {displays.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* OBS-STYLE AUDIO ADVANCED PROPERTIES MODAL */}
      {audioPropsOpen && selectedChannel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-surface-gray/60 bg-midnight p-4 shadow-2xl space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-surface-gray/40 pb-2">
              <div className="font-heading text-sm font-bold text-text-pure">
                Propiedades de Audio (OBS) • {selectedChannel.label}
              </div>
              <button
                type="button"
                onClick={() => setAudioPropsOpen(false)}
                className="rounded px-2 py-0.5 text-slate-400 hover:bg-slate-800 hover:text-text-pure"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Dispositivo de Entrada (Micrófono / Consola)
                </label>
                <div className="flex gap-1.5">
                  <select
                    value={selectedChannel.deviceId ?? ''}
                    onChange={(e) => handleConnectAudioDevice(selectedChannel.id, e.target.value || undefined)}
                    className="flex-1 rounded-lg border border-surface-gray/50 bg-slate-900 px-2.5 py-1.5 text-xs text-text-pure"
                  >
                    <option value="">Micrófono Predeterminado</option>
                    {audioInputs.map((d, i) => (
                      <option key={d.deviceId || i} value={d.deviceId}>
                        {d.label || `Entrada Audio ${i + 1}`}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      handleConnectAudioDevice(selectedChannel.id, selectedChannel.deviceId)
                    }
                    className="rounded-lg bg-accent-blue px-3 py-1.5 text-[11px] font-bold text-text-pure hover:bg-accent-blue/90"
                  >
                    Conectar
                  </button>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleConnectDesktopAudio(selectedChannel.id)}
                    className="rounded-lg border border-accent-cyan/50 bg-accent-cyan/10 px-2.5 py-1 text-[10px] font-semibold text-accent-cyan hover:bg-accent-cyan/20"
                  >
                    Capturar Audio Escritorio (WASAPI)
                  </button>
                  {mobileCams.map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => handleConnectMobileAudio(selectedChannel.id, cam.id)}
                      className="rounded-lg border border-accent-gold/50 bg-accent-gold/10 px-2.5 py-1 text-[10px] font-semibold text-accent-gold hover:bg-accent-gold/20"
                    >
                      Audio QR: {cam.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Monitorización de Audio
                </label>
                <select
                  value={selectedChannel.monitoringMode}
                  onChange={(e) =>
                    updateChannel(selectedChannel.id, {
                      monitoringMode: e.target.value as AudioMonitoringMode,
                    })
                  }
                  className="w-full rounded-lg border border-surface-gray/50 bg-slate-900 px-2.5 py-1.5 text-xs text-text-pure"
                >
                  <option value="none">Desactivada (Solo Stream)</option>
                  <option value="monitor-only">Solo Monitor (Silenciar salida)</option>
                  <option value="monitor-and-output">Monitor y Salida</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Desfase de Sincronización (ms)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  step={5}
                  value={selectedChannel.syncOffsetMs}
                  onChange={(e) =>
                    updateChannel(selectedChannel.id, { syncOffsetMs: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-lg border border-surface-gray/50 bg-slate-900 px-2.5 py-1.5 text-xs text-text-pure"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Puerta de Ruido ({selectedChannel.noiseGateDb} dB)
                </label>
                <input
                  type="range"
                  min={-80}
                  max={-10}
                  value={selectedChannel.noiseGateDb}
                  onChange={(e) =>
                    updateChannel(selectedChannel.id, { noiseGateDb: Number(e.target.value) })
                  }
                  className="w-full accent-accent-cyan"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Balance Estéreo ({selectedChannel.pan.toFixed(1)})
                </label>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.1}
                  value={selectedChannel.pan}
                  onChange={(e) =>
                    updateChannel(selectedChannel.id, { pan: Number(e.target.value) })
                  }
                  className="w-full accent-accent-cyan"
                />
              </div>

              <div className="col-span-2 grid grid-cols-3 gap-2 rounded-lg border border-surface-gray/40 bg-slate-900/70 p-2">
                <label className="flex flex-col text-[10px] text-slate-300">
                  Graves ({selectedChannel.eqLowDb} dB)
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={selectedChannel.eqLowDb}
                    onChange={(e) =>
                      updateChannel(selectedChannel.id, { eqLowDb: Number(e.target.value) })
                    }
                    className="accent-accent-gold"
                  />
                </label>
                <label className="flex flex-col text-[10px] text-slate-300">
                  Medios ({selectedChannel.eqMidDb} dB)
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={selectedChannel.eqMidDb}
                    onChange={(e) =>
                      updateChannel(selectedChannel.id, { eqMidDb: Number(e.target.value) })
                    }
                    className="accent-accent-gold"
                  />
                </label>
                <label className="flex flex-col text-[10px] text-slate-300">
                  Agudos ({selectedChannel.eqHighDb} dB)
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={selectedChannel.eqHighDb}
                    onChange={(e) =>
                      updateChannel(selectedChannel.id, { eqHighDb: Number(e.target.value) })
                    }
                    className="accent-accent-gold"
                  />
                </label>
              </div>

              <div className="col-span-2 flex flex-wrap items-center gap-4 rounded-lg border border-surface-gray/40 bg-slate-900/70 px-3 py-2">
                <label className="flex items-center gap-1.5 text-[11px] text-slate-200">
                  <input
                    type="checkbox"
                    checked={selectedChannel.mono}
                    onChange={(e) => updateChannel(selectedChannel.id, { mono: e.target.checked })}
                    className="accent-accent-cyan"
                  />
                  Mono
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-200">
                  <input
                    type="checkbox"
                    checked={selectedChannel.compressorEnabled}
                    onChange={(e) =>
                      updateChannel(selectedChannel.id, { compressorEnabled: e.target.checked })
                    }
                    className="accent-accent-cyan"
                  />
                  Compresor
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-200">
                  <input
                    type="checkbox"
                    checked={selectedChannel.duckingEnabled}
                    onChange={(e) =>
                      updateChannel(selectedChannel.id, { duckingEnabled: e.target.checked })
                    }
                    className="accent-accent-cyan"
                  />
                  Auto-Ducking
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* OBS-STYLE BOTTOM STATUS BAR */}
      <footer className="flex h-6 shrink-0 items-center justify-between border-t border-surface-gray/40 bg-slate-950 px-3 text-[11px] text-slate-400">
        <div className="flex items-center gap-4">
          <span className={isStreaming ? 'font-bold text-red-400' : ''}>
            ● {isStreaming ? 'EN VIVO' : 'LISTO'}
          </span>
          {isRecording && <span className="font-bold text-red-400">● REC</span>}
          <button
            type="button"
            onClick={onOpenMobileCams}
            className="hover:text-accent-cyan"
          >
            Cámaras QR: <strong className="text-accent-cyan">{mobileCamCount}</strong>
          </button>
          <span>
            RTMP activos:{' '}
            <strong className="text-accent-blue">
              {streamTargets.filter((t) => t.is_enabled === 1).length}
            </strong>
          </span>
        </div>
        <div className="flex items-center gap-4 font-mono text-[10px]">
          <span>Encoder: {streamState.encoderUsed}</span>
          <span>Drop: {streamState.droppedFrames}</span>
          <span>CPU: {telemetry ? `${telemetry.cpuLoadPercent}%` : '—'}</span>
          <span>
            {streamState.isStreaming ? `${streamState.fps} FPS` : '60.00 FPS'} •{' '}
            {streamState.isStreaming ? `${streamState.bitrateKbps} kbps` : '0 kbps'}
          </span>
        </div>
      </footer>
    </div>
  );
};
