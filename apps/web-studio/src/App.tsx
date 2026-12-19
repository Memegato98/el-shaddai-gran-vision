import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Bible,
  BibleVerse,
  Hymn,
  HymnImportItem,
  LowerThird,
  LowerThirdInput,
  Scene,
  StreamTarget,
  StreamTargetInput,
} from '@el-shaddai/database';
import { TopBar } from './components/TopBar';
import { SimplifiedMode } from './components/SimplifiedMode';
import { TechnicalMode } from './components/TechnicalMode';
import { ProjectorView } from './components/ProjectorView';
import { LowerThirdEditorModal } from './components/LowerThirdEditorModal';
import { MobileCamModal } from './components/MobileCamModal';
import { StreamTargetsModal } from './components/StreamTargetsModal';
import type { TransitionMode } from '@el-shaddai/video-engine';
import type {
  BrowserSessionState,
  CamServerInfo,
  DisplayInfo,
  EncoderInfo,
  ProjectorPayload,
  ProjectorState,
  StreamState,
  StudioMode,
  SystemTelemetry,
  TallyState,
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
  const [mode, setMode] = useState<StudioMode>('simplified');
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
  const [camModalOpen, setCamModalOpen] = useState(false);
  const [targetsModalOpen, setTargetsModalOpen] = useState(false);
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
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const [camServerInfo, setCamServerInfo] = useState<CamServerInfo>({
    running: false,
    url: '',
    wsUrl: '',
    cams: [],
  });

  useEffect(() => {
    let active = true;

    async function loadInitialData() {
      if (!api) return;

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
      if (snapshot.settings.studio_mode === 'technical') {
        setMode('technical');
      }

      const firstScene = snapshot.scenes[0];
      if (firstScene) {
        setPreviewSceneId(firstScene.id);
        setProgramSceneId(firstScene.id);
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
      clearInterval(interval);
    };
  }, [api]);

  const handleModeChange = useCallback(
    (nextMode: StudioMode) => {
      setMode(nextMode);
      api?.setSetting('studio_mode', nextMode);
    },
    [api]
  );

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
      const results = await api.searchHymns(query, 50);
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
      if (!api) return;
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
      if (!api) return;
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
      const updated = await api.searchHymns('', 50);
      setHymns(updated);
      return count;
    },
    [api]
  );

  const handleToggleStream = useCallback(async () => {
    if (!api) {
      setIsStreaming((prev) => !prev);
      return;
    }

    if (streamState.isStreaming) {
      mediaRecorderRef.current?.stop();
      mediaRecorderRef.current = null;
      await api.stopStream();
      return;
    }

    const next = await api.startStream({ bitrateKbps: 4500, fps: 60, encoder: 'auto' });
    setStreamState(next);
    setIsStreaming(next.isStreaming);

    if (next.isStreaming && programCanvasRef.current) {
      const stream = programCanvasRef.current.captureStream(60);
      const recorder = new MediaRecorder(stream, {
        mimeType: 'video/webm;codecs=vp8',
        videoBitsPerSecond: 4_500_000,
      });
      recorder.ondataavailable = async (e) => {
        if (e.data.size > 0) {
          const buf = await e.data.arrayBuffer();
          api.sendStreamChunk(buf);
        }
      };
      recorder.start(250);
      mediaRecorderRef.current = recorder;
    }
  }, [api, streamState.isStreaming]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-midnight text-text-pure">
      <TopBar
        mode={mode}
        onModeChange={handleModeChange}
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
      />

      {streamState.lastError && (
        <div className="flex items-center justify-between bg-amber-500/15 px-5 py-1.5 text-xs text-amber-300 border-b border-amber-500/30">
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

      <main className="flex-1 overflow-y-auto">
        {mode === 'simplified' ? (
          <SimplifiedMode
            scenes={scenes}
            activeSceneId={programSceneId}
            onSelectScene={(scene) => {
              setPreviewSceneId(scene.id);
              setProgramSceneId(scene.id);
            }}
            bibles={bibles}
            selectedBibleId={selectedBibleId}
            onSelectBibleId={handleSelectBibleId}
            verses={verses}
            hymns={hymns}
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
            displays={displays}
            targetDisplayId={targetDisplayId}
            onSelectTargetDisplay={setTargetDisplayId}
            isProjectorOpen={projectorState.isOpen}
            onToggleProjector={handleToggleProjector}
            projectorPayload={projectorState.payload}
            onProjectPayload={handleProjectPayload}
            onSearchBible={(q) => handleSearchBible(q)}
            onSearchHymns={handleSearchHymns}
            onImportHymns={handleImportHymns}
          />
        ) : (
          <TechnicalMode
            scenes={scenes}
            previewSceneId={previewSceneId}
            programSceneId={programSceneId}
            onSelectPreview={(scene) => setPreviewSceneId(scene.id)}
            onTransitionToProgram={(transitionMode) => {
              if (previewSceneId !== null) {
                setLastTransitionMode(transitionMode);
                setProgramSceneId(previewSceneId);
              }
            }}
            lastTransitionMode={lastTransitionMode}
            activeLowerThird={projectorState.payload.lowerThird ?? null}
            streamTargets={streamTargets}
            displays={displays}
            telemetry={telemetry}
            streamState={streamState}
            onProgramCanvasReady={(canvas) => {
              programCanvasRef.current = canvas;
            }}
            browserState={browserState}
            onOpenBrowser={(url) => api?.openBrowser(url)}
            onCloseBrowser={() => api?.closeBrowser()}
            mobileCamCount={camServerInfo.cams.length}
            onOpenMobileCams={() => setCamModalOpen(true)}
          />
        )}
      </main>

      <LowerThirdEditorModal
        isOpen={ltModalOpen}
        editingItem={editingLt}
        onClose={() => setLtModalOpen(false)}
        onSave={handleSaveLowerThird}
        onDelete={handleDeleteLowerThird}
      />

      <MobileCamModal
        isOpen={camModalOpen}
        onClose={() => setCamModalOpen(false)}
        serverInfo={camServerInfo}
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
    </div>
  );
};

export default App;
