import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Bible,
  BibleVerse,
  Hymn,
  HymnImportItem,
  LowerThird,
  LowerThirdInput,
  Scene,
  SceneInput,
  SceneSource,
  StreamTarget,
  StreamTargetInput,
} from '@el-shaddai/database';
import { TopBar } from './components/TopBar';
import { TechnicalMode } from './components/TechnicalMode';
import { ProjectorView } from './components/ProjectorView';
import { LowerThirdEditorModal } from './components/LowerThirdEditorModal';
import { MobileCamModal } from './components/MobileCamModal';
import { StreamTargetsModal } from './components/StreamTargetsModal';
import { SettingsModal } from './components/SettingsModal';
import { SceneEditorModal } from './components/SceneEditorModal';
import { DependenciesModal } from './components/DependenciesModal';
import { connectStudioWebRtcSignaling } from './utils/mobileCamStreams';
import type { TransitionMode } from '@el-shaddai/video-engine';
import type { AudioMixerEngine } from '@el-shaddai/audio-engine';
import type {
  BrowserSessionState,
  CamServerInfo,
  DependencyStatus,
  DisplayInfo,
  EncoderInfo,
  HardwareEncoder,
  ProjectorPayload,
  ProjectorState,
  StreamCaptureEngine,
  StreamState,
  SystemTelemetry,
  TallyState,
  UpdateStatusInfo,
} from './types/ipc';

const FALLBACK_DISPLAYS: DisplayInfo[] = [
  {
    id: 1,
    label: 'Pantalla Principal (Navegador)',
    width: 1920,
    height: 1080,
    scaleFactor: 1,
    isPrimary: true,
    bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  },
];

const DEFAULT_PROJECTOR_PAYLOAD: ProjectorPayload = {
  kind: 'logo',
  title: 'El Shaddai Gran Visión',
  subtitle: 'Bienvenidos a la Casa del Señor',
  lowerThird: null,
};

export const App: React.FC = () => {
  const isProjectorRoute = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('view') === 'projector';
  }, []);

  if (isProjectorRoute) {
    return <ProjectorView />;
  }

  const api = window.elShaddaiAPI;
  const [isStreaming, setIsStreaming] = useState(false);
  const [churchName, setChurchName] = useState('Iglesia El Shaddai Gran Visión');

  const [bibles, setBibles] = useState<Bible[]>([]);
  const [selectedBibleId, setSelectedBibleId] = useState<number | undefined>(undefined);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [verses, setVerses] = useState<BibleVerse[]>([]);
  const [hymns, setHymns] = useState<Hymn[]>([]);
  const [lowerThirds, setLowerThirds] = useState<LowerThird[]>([]);
  const [streamTargets, setStreamTargets] = useState<StreamTarget[]>([]);
  const [displays, setDisplays] = useState<DisplayInfo[]>(FALLBACK_DISPLAYS);
  const [targetDisplayId, setTargetDisplayId] = useState<number | undefined>(undefined);
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);

  const [previewSceneId, setPreviewSceneId] = useState<number | null>(null);
  const [programSceneId, setProgramSceneId] = useState<number | null>(null);
  const [lastTransitionMode, setLastTransitionMode] = useState<TransitionMode>('fade');
  const [lastTransitionMs, setLastTransitionMs] = useState<number>(350);
  const [activeLowerThirdId, setActiveLowerThirdId] = useState<number | null>(null);

  const [projectorState, setProjectorState] = useState<ProjectorState>({
    isOpen: false,
    displayId: null,
    payload: DEFAULT_PROJECTOR_PAYLOAD,
  });

  const [browserState, setBrowserState] = useState<BrowserSessionState>({
    isOpen: false,
    url: 'https://www.youtube.com',
    title: 'YouTube Premium',
  });

  const [ltModalOpen, setLtModalOpen] = useState(false);
  const [editingLt, setEditingLt] = useState<LowerThird | null>(null);
  const [sceneModalOpen, setSceneModalOpen] = useState(false);
  const [editingScene, setEditingScene] = useState<Scene | null>(null);
  const [camModalOpen, setCamModalOpen] = useState(false);
  const [targetsModalOpen, setTargetsModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [depsModalOpen, setDepsModalOpen] = useState(false);
  const [dependencies, setDependencies] = useState<DependencyStatus[]>([]);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatusInfo>({ status: 'idle' });
  const [settingsMap, setSettingsMap] = useState<Record<string, string>>({});
  const [encoderInfo, setEncoderInfo] = useState<EncoderInfo | null>(null);
  const [streamState, setStreamState] = useState<StreamState>({
    isStreaming: false,
    encoderUsed: 'libx264',
    fps: 0,
    droppedFrames: 0,
    bitrateKbps: 0,
    uptimeSec: 0,
    activeTargetsCount: 0,
    lastError: null,
  });

  const programCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioMixerRef = useRef<AudioMixerEngine | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const rawTimerRef = useRef<number | null>(null);
  const streamAudioCtxRef = useRef<AudioContext | null>(null);
  const lastReconnectSeqRef = useRef<number>(0);
  const startMediaRecorderRef = useRef<(() => Promise<void>) | null>(null);

  const [camServerInfo, setCamServerInfo] = useState<CamServerInfo>({
    running: false,
    url: '',
    wsUrl: '',
    cams: [],
  });

  useEffect(() => {
    let active = true;

    async function loadInitialData() {
      if (!api) {
        setBibles([
          {
            id: 1,
            code: 'RVR1960',
            name: 'Reina-Valera 1960',
            language: 'es',
            is_default: 1,
          },
        ]);
        setSelectedBibleId(1);
        setVerses([
          {
            id: 1,
            bible_id: 1,
            book_number: 43,
            book_name: 'Juan',
            chapter: 3,
            verse: 16,
            text: 'Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.',
          },
          {
            id: 2,
            bible_id: 1,
            book_number: 19,
            book_name: 'Salmos',
            chapter: 23,
            verse: 1,
            text: 'Jehová es mi pastor; nada me faltará.',
          },
        ]);
        setHymns([
          {
            id: 1,
            number: 1,
            title: 'Santo, Santo, Santo',
            author: 'Himnario Inspirado',
            category: 'Adoración',
            musical_key: 'G',
            slides_json: JSON.stringify([
              { type: 'verse', label: 'Estrofa 1', lines: ['¡Santo! ¡Santo! ¡Santo! Señor Omnipotente,', 'siempre el labio mío loores te dará.'] },
              { type: 'chorus', label: 'Coro', lines: ['¡Santo! ¡Santo! ¡Santo! Te adoro reverente,', 'Dios en tres personas, bendita Trinidad.'] },
            ]),
            created_at: new Date().toISOString(),
          },
        ]);
        setLowerThirds([
          {
            id: 1,
            title: 'Bienvenidos',
            subtitle: 'Iglesia El Shaddai Gran Visión',
            theme: 'royal',
            config_json: '{}',
            is_favorite: 1,
          },
        ]);
        setScenes([
          {
            id: 1,
            name: 'Inicio Culto',
            sort_order: 1,
            transition_type: 'fade',
            transition_ms: 350,
            sources_json: JSON.stringify([]),
          },
        ]);
        setPreviewSceneId(1);
        setProgramSceneId(1);
        return;
      }

      const [
        snapshot,
        initialVerses,
        detectedDisplays,
        sysTelemetry,
        projState,
        brState,
        camInfo,
        encInfo,
        stState,
      ] = await Promise.all([
        api.getStudioSnapshot(),
        api.searchBibleVerses('', undefined, 25),
        api.getDisplays(),
        api.getSystemTelemetry(),
        api.getProjectorState(),
        api.getBrowserState(),
        api.getCamServerInfo(),
        api.detectEncoders(),
        api.getStreamState(),
      ]);

      if (!active) return;

      setBibles(snapshot.bibles);
      const defaultBible = snapshot.bibles.find((b) => b.is_default === 1) ?? snapshot.bibles[0];
      if (defaultBible) setSelectedBibleId(defaultBible.id);

      setScenes(snapshot.scenes);
      setHymns(snapshot.hymns);
      setLowerThirds(snapshot.lowerThirds);
      setStreamTargets(snapshot.streamTargets);
      setVerses(initialVerses);
      setDisplays(detectedDisplays);
      setTelemetry(sysTelemetry);
      setProjectorState(projState);
      setBrowserState(brState);
      setCamServerInfo(camInfo);
      setEncoderInfo(encInfo);
      setStreamState(stState);
      setIsStreaming(stState.isStreaming);

      const secondary = detectedDisplays.find((d) => !d.isPrimary) ?? detectedDisplays[0];
      if (secondary) setTargetDisplayId(secondary.id);

      if (snapshot.settings.church_name) {
        setChurchName(snapshot.settings.church_name);
      }
      setSettingsMap(snapshot.settings);

      const firstScene = snapshot.scenes[0];
      if (firstScene) {
        setPreviewSceneId(firstScene.id);
        setProgramSceneId(firstScene.id);
      }

      if (api.checkDependencies) {
        const deps = await api.checkDependencies();
        if (active) {
          setDependencies(deps);
          if (deps.some((d) => d.required && !d.installed)) {
            setDepsModalOpen(true);
          }
        }
      }
    }

    loadInitialData();

    const unsubDisplays = api?.onDisplaysChanged((updated) => {
      setDisplays(updated);
    });
    const unsubProjector = api?.onProjectorStateChanged((next) => {
      setProjectorState(next);
    });
    const unsubBrowser = api?.onBrowserStateChanged((next) => {
      setBrowserState(next);
    });
    const unsubCams = api?.onCamListChanged((cams) => {
      setCamServerInfo((prev) => ({ ...prev, cams }));
    });
    const unsubStream = api?.onStreamStateChanged((next) => {
      setStreamState(next);
      setIsStreaming(next.isStreaming);
      if (
        (next.isStreaming || next.isRecording) &&
        typeof next.reconnectSeq === 'number' &&
        next.reconnectSeq > lastReconnectSeqRef.current
      ) {
        lastReconnectSeqRef.current = next.reconnectSeq;
        startMediaRecorderRef.current?.().catch(() => undefined);
      }
      if (!next.isStreaming && !next.isRecording) {
        audioMixerRef.current?.stopPcmTap();
        if (rawTimerRef.current !== null) {
          window.clearInterval(rawTimerRef.current);
          rawTimerRef.current = null;
        }
        if (mediaRecorderRef.current) {
          if (mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
          }
          mediaRecorderRef.current = null;
        }
        streamAudioCtxRef.current?.close().catch(() => undefined);
        streamAudioCtxRef.current = null;
      }
    });

    const unsubUpdate = api?.onUpdateStatus?.((info) => {
      setUpdateStatus(info);
    });
    api?.checkForUpdates?.().then(setUpdateStatus).catch(() => undefined);

    const unsubRemote = api?.onRemoteCommand?.((cmd) => {
      if (cmd.action === 'set-program' && cmd.sceneId != null) {
        setPreviewSceneId(cmd.sceneId);
        setProgramSceneId(cmd.sceneId);
      } else if (cmd.action === 'set-preview' && cmd.sceneId != null) {
        setPreviewSceneId(cmd.sceneId);
      } else if (cmd.action === 'transition') {
        if (cmd.mode === 'cut') setLastTransitionMode('cut');
        setPreviewSceneId((pvw) => {
          if (pvw !== null) setProgramSceneId(pvw);
          return pvw;
        });
      } else if (cmd.action === 'clear-screen') {
        const cleared: ProjectorPayload = {
          kind: 'logo',
          title: 'El Shaddai Gran Visión',
          subtitle: 'Bienvenidos a la Casa del Señor',
          lowerThird: null,
        };
        setProjectorState((prev) => ({ ...prev, payload: cleared }));
        api.updateProjector(cleared).catch(() => undefined);
      } else if (cmd.action === 'toggle-mute' && audioMixerRef.current) {
        const chId = cmd.channelId || 'mic-pulpit';
        const ch = audioMixerRef.current.getChannels().find((c) => c.id === chId);
        if (ch) {
          audioMixerRef.current.updateChannel(chId, { muted: !ch.muted });
        }
      }
    });

    const interval = setInterval(async () => {
      if (api) {
        const nextTelemetry = await api.getSystemTelemetry();
        if (active) setTelemetry(nextTelemetry);
      }
    }, 3000);

    return () => {
      active = false;
      unsubDisplays?.();
      unsubProjector?.();
      unsubBrowser?.();
      unsubCams?.();
      unsubStream?.();
      unsubUpdate?.();
      unsubRemote?.();
      clearInterval(interval);
    };
  }, [api]);

  // Persistent WebRTC signaling for QR mobile cameras while server is running
  useEffect(() => {
    if (!camServerInfo.running || !camServerInfo.wsUrl) return;
    return connectStudioWebRtcSignaling(camServerInfo.wsUrl);
  }, [camServerInfo.running, camServerInfo.wsUrl]);

  // Auto-sync Tally state (STANDBY / PREVIEW / AL AIRE) to connected mobile cameras
  useEffect(() => {
    if (!api || !camServerInfo.running || camServerInfo.cams.length === 0) return;

    const extractMobileCamIds = (sceneId: number | null): Set<string> => {
      const ids = new Set<string>();
      if (sceneId == null) return ids;
      const scene = scenes.find((s) => s.id === sceneId);
      if (!scene?.sources_json) return ids;
      try {
        const parsed = JSON.parse(scene.sources_json);
        if (Array.isArray(parsed)) {
          for (const src of parsed as SceneSource[]) {
            if (src.type === 'mobile-cam' && src.visible !== false) {
              const targetId = src.captureSourceId || src.deviceId;
              if (targetId) ids.add(targetId);
            }
          }
        }
      } catch {
        // Ignore malformed JSON
      }
      return ids;
    };

    const programCamIds = extractMobileCamIds(programSceneId);
    const previewCamIds = extractMobileCamIds(previewSceneId);

    for (const cam of camServerInfo.cams) {
      const nextTally: TallyState = programCamIds.has(cam.id)
        ? 'program'
        : previewCamIds.has(cam.id)
          ? 'preview'
          : 'off';
      if (cam.tally !== nextTally) {
        api.setCamTally(cam.id, nextTally).catch(() => undefined);
      }
    }
  }, [api, camServerInfo.running, camServerInfo.cams, scenes, previewSceneId, programSceneId]);

  const handleSearchBible = useCallback(
    async (query: string, bibleIdOverride?: number) => {
      if (!api) return;
      const results = await api.searchBibleVerses(
        query,
        bibleIdOverride ?? selectedBibleId,
        25
      );
      setVerses(results);
    },
    [api, selectedBibleId]
  );

  const handleSelectBibleId = useCallback(
    (id: number) => {
      setSelectedBibleId(id);
      handleSearchBible('', id);
    },
    [handleSearchBible]
  );

  const handleSearchHymns = useCallback(
    async (query: string) => {
      if (!api) return;
      const results = await api.searchHymns(query, 500);
      setHymns(results);
    },
    [api]
  );

  const handleProjectPayload = useCallback(
    async (payload: ProjectorPayload) => {
      setProjectorState((prev) => ({ ...prev, payload }));
      if (api) {
        await api.updateProjector(payload);
      }
    },
    [api]
  );

  const handleToggleProjector = useCallback(async () => {
    if (!api) return;
    if (projectorState.isOpen) {
      await api.closeProjector();
    } else {
      await api.openProjector(targetDisplayId);
    }
  }, [api, projectorState.isOpen, targetDisplayId]);

  const handleToggleLowerThird = useCallback(
    (lt: LowerThird) => {
      const nextId = activeLowerThirdId === lt.id ? null : lt.id;
      setActiveLowerThirdId(nextId);
      const nextLtOverlay =
        nextId !== null
          ? { title: lt.title, subtitle: lt.subtitle, theme: lt.theme }
          : null;
      handleProjectPayload({
        ...projectorState.payload,
        lowerThird: nextLtOverlay,
      });
    },
    [activeLowerThirdId, handleProjectPayload, projectorState.payload]
  );

  const handleSaveLowerThird = useCallback(
    async (input: LowerThirdInput, id?: number) => {
      if (!api) {
        if (id !== undefined) {
          setLowerThirds((prev) =>
            prev.map((item) => (item.id === id ? { ...item, ...input } : item))
          );
        } else {
          setLowerThirds((prev) => [
            {
              id: Date.now(),
              title: input.title,
              subtitle: input.subtitle ?? '',
              theme: input.theme ?? 'royal',
              config_json: input.config_json ?? '{}',
              is_favorite: input.is_favorite ?? 0,
            },
            ...prev,
          ]);
        }
        return;
      }
      if (id !== undefined) {
        const updated = await api.updateLowerThird(id, input);
        setLowerThirds((prev) => prev.map((item) => (item.id === id ? updated : item)));
      } else {
        const created = await api.createLowerThird(input);
        setLowerThirds((prev) => [created, ...prev]);
      }
    },
    [api]
  );

  const handleDeleteLowerThird = useCallback(
    async (id: number) => {
      if (!api) {
        setLowerThirds((prev) => prev.filter((item) => item.id !== id));
        if (activeLowerThirdId === id) setActiveLowerThirdId(null);
        return;
      }
      await api.deleteLowerThird(id);
      setLowerThirds((prev) => prev.filter((item) => item.id !== id));
      if (activeLowerThirdId === id) {
        setActiveLowerThirdId(null);
      }
    },
    [api, activeLowerThirdId]
  );

  const handleImportHymns = useCallback(
    async (items: HymnImportItem[]) => {
      if (!api) return 0;
      const count = await api.importHymns(items);
      const updated = await api.searchHymns('', 500);
      setHymns(updated);
      return count;
    },
    [api]
  );

  const handleSaveScene = useCallback(
    async (input: SceneInput, id?: number) => {
      if (!api) {
        if (id !== undefined) {
          setScenes((prev) =>
            prev
              .map((s) => (s.id === id ? { ...s, ...input } : s))
              .sort((a, b) => a.sort_order - b.sort_order)
          );
        } else {
          const created: Scene = {
            id: Date.now(),
            name: input.name,
            sort_order: input.sort_order ?? 1,
            transition_type: input.transition_type ?? 'fade',
            transition_ms: input.transition_ms ?? 350,
            sources_json: input.sources_json ?? '[]',
          };
          setScenes((prev) =>
            [...prev, created].sort((a, b) => a.sort_order - b.sort_order)
          );
          setPreviewSceneId((prev) => prev ?? created.id);
          setProgramSceneId((prev) => prev ?? created.id);
        }
        return;
      }
      if (id !== undefined) {
        const updated = await api.updateScene(id, input);
        setScenes((prev) =>
          prev
            .map((s) => (s.id === id ? updated : s))
            .sort((a, b) => a.sort_order - b.sort_order)
        );
      } else {
        const created = await api.createScene(input);
        setScenes((prev) =>
          [...prev, created].sort((a, b) => a.sort_order - b.sort_order)
        );
      }
    },
    [api]
  );

  const handleDeleteScene = useCallback(
    async (id: number) => {
      if (!api) {
        setScenes((prev) => prev.filter((s) => s.id !== id));
        return;
      }
      await api.deleteScene(id);
      setScenes((prev) => prev.filter((s) => s.id !== id));
      if (previewSceneId === id) setPreviewSceneId(null);
      if (programSceneId === id) setProgramSceneId(null);
    },
    [api, previewSceneId, programSceneId]
  );

  const handleUpdateSceneSources = useCallback(
    async (sceneId: number, sources: SceneSource[]) => {
      const sources_json = JSON.stringify(sources);
      setScenes((prev) =>
        prev.map((s) => (s.id === sceneId ? { ...s, sources_json } : s))
      );
      if (api) {
        await api.updateScene(sceneId, { sources_json });
      }
    },
    [api]
  );

  const handleToggleStream = useCallback(async () => {
    if (!api) {
      setIsStreaming((prev) => !prev);
      return;
    }

    if (streamState.isStreaming) {
      audioMixerRef.current?.stopPcmTap();
      if (rawTimerRef.current !== null) {
        window.clearInterval(rawTimerRef.current);
        rawTimerRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      mediaRecorderRef.current = null;
      streamAudioCtxRef.current?.close().catch(() => undefined);
      streamAudioCtxRef.current = null;
      await api.stopStream();
      return;
    }

    const bitrateKbps = Number(settingsMap.video_bitrate_kbps || 3000);
    const fps = Math.min(60, Math.max(15, Number(settingsMap.video_fps || 30)));
    const encoder = (settingsMap.hardware_encoder || 'auto') as HardwareEncoder | 'auto';
    const resolution = settingsMap.video_resolution || '1280x720';
    const audioBitrateKbps = Number(settingsMap.audio_bitrate_kbps || 160);
    const rateControl = (settingsMap.encoder_rate_control || 'cbr') as 'cbr' | 'vbr';
    const encoderPreset = (settingsMap.encoder_preset || 'ultrafast') as
      | 'ultrafast'
      | 'balanced'
      | 'quality';
    const keyintSec = Number(settingsMap.encoder_keyint_sec || 2);
    const profile = (settingsMap.encoder_profile || 'high') as 'high' | 'main' | 'baseline';
    const autoReconnect = settingsMap.stream_auto_reconnect !== 'false';
    const captureEngine = (settingsMap.stream_capture_engine || 'obs-raw') as StreamCaptureEngine;
    const lowLatencyMode = settingsMap.stream_low_latency !== 'false';
    const dropThresholdMs = Number(settingsMap.stream_drop_threshold_ms || 900);
    const inputResolution = programCanvasRef.current
      ? `${programCanvasRef.current.width}x${programCanvasRef.current.height}`
      : '1280x720';

    const startMediaRecorder = async () => {
      if (!programCanvasRef.current || !api) return;
      if (rawTimerRef.current !== null) {
        window.clearInterval(rawTimerRef.current);
        rawTimerRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      await streamAudioCtxRef.current?.close().catch(() => undefined);

      if (captureEngine === 'obs-raw') {
        const canvas = programCanvasRef.current;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        if (audioMixerRef.current) {
          await audioMixerRef.current.initialize();
          audioMixerRef.current.startPcmTap((pcm) => api.sendAudioChunk(pcm));
        }
        const intervalMs = Math.max(16, Math.round(1000 / fps));
        const sendRawFrame = () => {
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          api.sendStreamChunk(img.data.buffer);
        };
        sendRawFrame();
        rawTimerRef.current = window.setInterval(sendRawFrame, intervalMs);
        return;
      }

      const videoStream = programCanvasRef.current.captureStream(fps);
      let audioTracks: MediaStreamTrack[] = [];
      if (audioMixerRef.current) {
        await audioMixerRef.current.initialize();
        const mixedStream = audioMixerRef.current.getOutputStream();
        if (mixedStream) {
          audioTracks = mixedStream.getAudioTracks();
        }
      }
      if (audioTracks.length === 0) {
        const audioCtx = new AudioContext({ sampleRate: 48000 });
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume();
        }
        const dest = audioCtx.createMediaStreamDestination();
        const osc = audioCtx.createOscillator();
        const silentGain = audioCtx.createGain();
        silentGain.gain.value = 0;
        osc.connect(silentGain);
        silentGain.connect(dest);
        osc.start();
        streamAudioCtxRef.current = audioCtx;
        audioTracks = dest.stream.getAudioTracks();
      }

      const combinedStream = new MediaStream([
        ...videoStream.getVideoTracks(),
        ...audioTracks,
      ]);

      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
          ? 'video/webm;codecs=vp8'
          : MediaRecorder.isTypeSupported('video/webm;codecs=h264,opus')
            ? 'video/webm;codecs=h264,opus'
            : 'video/webm';

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: bitrateKbps * 1000,
      });
      let chunkQueue = Promise.resolve();
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          const blob = e.data;
          chunkQueue = chunkQueue
            .then(async () => {
              const buf = await blob.arrayBuffer();
              api.sendStreamChunk(buf);
            })
            .catch(() => undefined);
        }
      };
      recorder.start(33);
      mediaRecorderRef.current = recorder;
    };

    startMediaRecorderRef.current = startMediaRecorder;

    const useMixerAudio = Boolean(audioMixerRef.current && captureEngine === 'obs-raw');
    if (useMixerAudio && audioMixerRef.current) {
      await audioMixerRef.current.initialize();
    }

    const next = await api.startStream({
      bitrateKbps,
      fps,
      encoder,
      resolution,
      audioBitrateKbps,
      rateControl,
      encoderPreset,
      keyintSec,
      profile,
      autoReconnect,
      captureEngine,
      inputResolution,
      lowLatencyMode,
      dropThresholdMs,
      useMixerAudio,
    });
    lastReconnectSeqRef.current = next.reconnectSeq ?? 0;
    setStreamState(next);
    setIsStreaming(next.isStreaming);

    if (next.isStreaming && programCanvasRef.current && !streamState.isRecording) {
      await startMediaRecorder();
    }
  }, [api, streamState.isStreaming, streamState.isRecording, settingsMap]);

  const handleToggleRecording = useCallback(async () => {
    if (!api) return;
    if (streamState.isRecording) {
      const next = await api.stopRecording();
      setStreamState(next);
      return;
    }

    const bitrateKbps = Number(settingsMap.video_bitrate_kbps || 3000);
    const fps = Math.min(60, Math.max(15, Number(settingsMap.video_fps || 30)));
    const encoder = (settingsMap.hardware_encoder || 'auto') as HardwareEncoder | 'auto';
    const resolution = settingsMap.video_resolution || '1280x720';
    const audioBitrateKbps = Number(settingsMap.audio_bitrate_kbps || 160);
    const rateControl = (settingsMap.encoder_rate_control || 'cbr') as 'cbr' | 'vbr';
    const encoderPreset = (settingsMap.encoder_preset || 'ultrafast') as
      | 'ultrafast'
      | 'balanced'
      | 'quality';
    const keyintSec = Number(settingsMap.encoder_keyint_sec || 2);
    const profile = (settingsMap.encoder_profile || 'high') as 'high' | 'main' | 'baseline';
    const captureEngine = (settingsMap.stream_capture_engine || 'obs-raw') as StreamCaptureEngine;
    const lowLatencyMode = settingsMap.stream_low_latency !== 'false';
    const dropThresholdMs = Number(settingsMap.stream_drop_threshold_ms || 900);
    const inputResolution = programCanvasRef.current
      ? `${programCanvasRef.current.width}x${programCanvasRef.current.height}`
      : '1280x720';
    const useMixerAudio = Boolean(audioMixerRef.current && captureEngine === 'obs-raw');
    if (useMixerAudio && audioMixerRef.current) {
      await audioMixerRef.current.initialize();
    }

    const next = await api.startRecording({
      bitrateKbps,
      fps,
      encoder,
      resolution,
      audioBitrateKbps,
      rateControl,
      encoderPreset,
      keyintSec,
      profile,
      captureEngine,
      inputResolution,
      lowLatencyMode,
      dropThresholdMs,
      useMixerAudio,
      recordingDir: settingsMap.recording_dir || undefined,
      recordingFormat: (settingsMap.recording_format as 'mp4' | 'mkv') || 'mp4',
    });
    lastReconnectSeqRef.current = next.reconnectSeq ?? 0;
    setStreamState(next);

    if (next.isRecording && programCanvasRef.current && !streamState.isStreaming) {
      if (captureEngine === 'obs-raw') {
        const canvas = programCanvasRef.current;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          if (audioMixerRef.current) {
            await audioMixerRef.current.initialize();
            audioMixerRef.current.startPcmTap((pcm) => api.sendAudioChunk(pcm));
          }
          const intervalMs = Math.max(16, Math.round(1000 / fps));
          const sendRawFrame = () => {
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            api.sendStreamChunk(img.data.buffer);
          };
          sendRawFrame();
          rawTimerRef.current = window.setInterval(sendRawFrame, intervalMs);
        }
      } else {
        await startMediaRecorderRef.current?.();
      }
    }
  }, [api, streamState.isRecording, streamState.isStreaming, settingsMap]);

  const handleProgramCanvasReady = useCallback((canvas: HTMLCanvasElement | null) => {
    programCanvasRef.current = canvas;
  }, []);

  const handleAudioMixerReady = useCallback((engine: AudioMixerEngine | null) => {
    audioMixerRef.current = engine;
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-midnight text-text-pure">
      <TopBar
        isStreaming={isStreaming}
        onToggleStream={handleToggleStream}
        displays={displays}
        churchName={churchName}
        isElectron={Boolean(api)}
        isProjectorOpen={projectorState.isOpen}
        onToggleProjector={handleToggleProjector}
        mobileCamCount={camServerInfo.cams.length}
        onOpenMobileCams={() => setCamModalOpen(true)}
        onOpenStreamTargets={() => setTargetsModalOpen(true)}
        onOpenSettings={() => setSettingsModalOpen(true)}
      />

      {streamState.lastError && (
        <div className="flex items-center justify-between border-b border-amber-500/30 bg-amber-500/15 px-5 py-1.5 text-xs text-amber-300">
          <span>Multistream: {streamState.lastError}</span>
          <button
            type="button"
            onClick={() => setStreamState((prev) => ({ ...prev, lastError: null }))}
            className="underline"
          >
            Ocultar
          </button>
        </div>
      )}

      <main className="min-h-0 flex-1 overflow-hidden">
        <TechnicalMode
          scenes={scenes}
          previewSceneId={previewSceneId}
          programSceneId={programSceneId}
          onSelectPreview={(scene) => setPreviewSceneId(scene.id)}
          onSelectProgramDirect={(scene) => {
            setPreviewSceneId(scene.id);
            setProgramSceneId(scene.id);
          }}
          onOpenCreateScene={() => {
            setEditingScene(null);
            setSceneModalOpen(true);
          }}
          onOpenEditScene={(scene) => {
            setEditingScene(scene);
            setSceneModalOpen(true);
          }}
          onUpdateSceneSources={handleUpdateSceneSources}
          onTransitionToProgram={(transitionMode, durationMs) => {
            if (previewSceneId !== null) {
              setLastTransitionMode(transitionMode);
              setLastTransitionMs(durationMs);
              setProgramSceneId(previewSceneId);
            }
          }}
          lastTransitionMode={lastTransitionMode}
          lastTransitionMs={lastTransitionMs}
          bibles={bibles}
          selectedBibleId={selectedBibleId}
          onSelectBibleId={handleSelectBibleId}
          verses={verses}
          hymns={hymns}
          onSearchBible={(q) => handleSearchBible(q)}
          onSearchHymns={handleSearchHymns}
          onImportHymns={handleImportHymns}
          lowerThirds={lowerThirds}
          activeLowerThirdId={activeLowerThirdId}
          onToggleLowerThird={handleToggleLowerThird}
          onOpenCreateLowerThird={() => {
            setEditingLt(null);
            setLtModalOpen(true);
          }}
          onOpenEditLowerThird={(lt) => {
            setEditingLt(lt);
            setLtModalOpen(true);
          }}
          projectorPayload={projectorState.payload}
          onProjectPayload={handleProjectPayload}
          isProjectorOpen={projectorState.isOpen}
          onToggleProjector={handleToggleProjector}
          targetDisplayId={targetDisplayId}
          onSelectTargetDisplay={setTargetDisplayId}
          streamTargets={streamTargets}
          displays={displays}
          telemetry={telemetry}
          streamState={streamState}
          isStreaming={isStreaming}
          onToggleStream={handleToggleStream}
          isRecording={Boolean(streamState.isRecording)}
          onToggleRecording={handleToggleRecording}
          onProgramCanvasReady={handleProgramCanvasReady}
          onAudioMixerReady={handleAudioMixerReady}
          browserState={browserState}
          onOpenBrowser={(url) => api?.openBrowser(url)}
          onCloseBrowser={() => api?.closeBrowser()}
          mobileCamCount={camServerInfo.cams.length}
          mobileCams={camServerInfo.cams}
          onOpenMobileCams={() => setCamModalOpen(true)}
        />
      </main>

      <LowerThirdEditorModal
        isOpen={ltModalOpen}
        editingItem={editingLt}
        onClose={() => setLtModalOpen(false)}
        onSave={handleSaveLowerThird}
        onDelete={handleDeleteLowerThird}
      />

      <SceneEditorModal
        isOpen={sceneModalOpen}
        editingScene={editingScene}
        mobileCams={camServerInfo.cams}
        onClose={() => setSceneModalOpen(false)}
        onSave={handleSaveScene}
        onDelete={handleDeleteScene}
      />

      <MobileCamModal
        isOpen={camModalOpen}
        onClose={() => setCamModalOpen(false)}
        serverInfo={camServerInfo}
        scenes={scenes}
        defaultSceneId={previewSceneId ?? programSceneId ?? scenes[0]?.id ?? null}
        onStartServer={async () => {
          if (!api) return;
          const info = await api.startCamServer();
          setCamServerInfo(info);
        }}
        onStopServer={async () => {
          if (!api) return;
          const info = await api.stopCamServer();
          setCamServerInfo(info);
        }}
        onSetTally={async (camId: string, tally: TallyState) => {
          if (!api) return;
          const cams = await api.setCamTally(camId, tally);
          setCamServerInfo((prev) => ({ ...prev, cams }));
        }}
        onAddToScene={async (sceneId, cam) => {
          const targetScene = scenes.find((s) => s.id === sceneId);
          let currentSources: SceneSource[] = [];
          if (targetScene?.sources_json) {
            try {
              const parsed = JSON.parse(targetScene.sources_json);
              if (Array.isArray(parsed)) currentSources = parsed;
            } catch {
              currentSources = [];
            }
          }
          const exists = currentSources.some(
            (src) =>
              src.type === 'mobile-cam' &&
              (src.captureSourceId === cam.id || src.deviceId === cam.id)
          );
          if (exists) return;
          const nextSource: SceneSource = {
            id: `src-mobile-${Date.now()}`,
            type: 'mobile-cam',
            label: cam.name,
            captureSourceId: cam.id,
            deviceId: cam.id,
            x: 0,
            y: 0,
            width: 1920,
            height: 1080,
            visible: true,
          };
          await handleUpdateSceneSources(sceneId, [...currentSources, nextSource]);
        }}
      />

      <StreamTargetsModal
        isOpen={targetsModalOpen}
        onClose={() => setTargetsModalOpen(false)}
        targets={streamTargets}
        encoderInfo={encoderInfo}
        onCreate={async (input: StreamTargetInput) => {
          if (!api) return;
          const created = await api.createStreamTarget(input);
          setStreamTargets((prev) => [...prev, created]);
        }}
        onUpdate={async (id, input) => {
          if (!api) return;
          const updated = await api.updateStreamTarget(id, input);
          setStreamTargets((prev) => prev.map((t) => (t.id === id ? updated : t)));
        }}
        onToggleEnabled={async (target) => {
          if (!api) return;
          const updated = await api.updateStreamTarget(target.id, {
            is_enabled: target.is_enabled === 1 ? 0 : 1,
          });
          setStreamTargets((prev) => prev.map((t) => (t.id === target.id ? updated : t)));
        }}
        onDelete={async (id) => {
          if (!api) return;
          await api.deleteStreamTarget(id);
          setStreamTargets((prev) => prev.filter((t) => t.id !== id));
        }}
      />

      <SettingsModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        settings={settingsMap}
        encoderInfo={encoderInfo}
        dependencies={dependencies}
        updateStatus={updateStatus}
        onCheckUpdates={async () => {
          if (!api?.checkForUpdates) return;
          const res = await api.checkForUpdates();
          setUpdateStatus(res);
        }}
        onInstallUpdate={async () => {
          await api?.installUpdate?.();
        }}
        onRefreshDependencies={async () => {
          if (!api?.checkDependencies) return;
          const deps = await api.checkDependencies();
          setDependencies(deps);
          const enc = await api.detectEncoders();
          setEncoderInfo(enc);
        }}
        onInstallDependency={async (id) => {
          if (!api?.installDependency) return;
          const deps = await api.installDependency(id);
          setDependencies(deps);
          const enc = await api.detectEncoders();
          setEncoderInfo(enc);
        }}
        onOpenDependencies={async () => {
          if (api?.checkDependencies) {
            const deps = await api.checkDependencies();
            setDependencies(deps);
          }
          setDepsModalOpen(true);
        }}
        onSaveSettings={async (next) => {
          const networkChanged =
            next.network_interface_ip !== settingsMap.network_interface_ip ||
            next.cam_server_port !== settingsMap.cam_server_port;
          setSettingsMap((prev) => ({ ...prev, ...next }));
          if (next.church_name) setChurchName(next.church_name);
          if (api) {
            await Promise.all(
              Object.entries(next).map(([k, v]) => api.setSetting(k, v))
            );
            if (networkChanged && camServerInfo.running) {
              await api.stopCamServer();
              const restarted = await api.startCamServer();
              setCamServerInfo(restarted);
            }
          }
        }}
      />

      <DependenciesModal
        isOpen={depsModalOpen}
        onClose={() => setDepsModalOpen(false)}
        dependencies={dependencies}
        onRefresh={async () => {
          if (!api?.checkDependencies) return;
          const deps = await api.checkDependencies();
          setDependencies(deps);
          const enc = await api.detectEncoders();
          setEncoderInfo(enc);
        }}
        onInstall={async (id) => {
          if (!api?.installDependency) return;
          const deps = await api.installDependency(id);
          setDependencies(deps);
          const enc = await api.detectEncoders();
          setEncoderInfo(enc);
        }}
      />
    </div>
  );
};

export default App;
