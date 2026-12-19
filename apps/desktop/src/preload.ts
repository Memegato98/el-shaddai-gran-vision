import { contextBridge, ipcRenderer } from 'electron';
import type {
  BibleVerse,
  Hymn,
  HymnImportItem,
  LowerThird,
  LowerThirdInput,
  Scene,
  SceneInput,
  StreamTarget,
  StreamTargetInput,
  StudioSnapshot,
} from '@el-shaddai/database';
import {
  IPC_CHANNELS,
  type BrowserSessionState,
  type CamServerInfo,
  type CaptureSourceInfo,
  type DependencyProgress,
  type DependencyStatus,
  type DisplayInfo,
  type EncoderInfo,
  type EncoderProfile,
  type EncoderRateControl,
  type EncoderSpeedPreset,
  type HardwareEncoder,
  type MobileCamInfo,
  type NetworkInterfaceInfo,
  type ProjectorPayload,
  type ProjectorState,
  type RemoteCommandEvent,
  type StreamStartOptions,
  type StreamState,
  type SystemOptimizationReport,
  type SystemTelemetry,
  type UpdateStatusInfo,
  type TallyState,
} from './ipc-channels';

export interface ElShaddaiAPI {
  getStudioSnapshot: () => Promise<StudioSnapshot>;
  searchBibleVerses: (query: string, bibleId?: number, limit?: number) => Promise<BibleVerse[]>;
  searchHymns: (query?: string, limit?: number) => Promise<Hymn[]>;
  setSetting: (key: string, value: string) => Promise<void>;
  createLowerThird: (input: LowerThirdInput) => Promise<LowerThird>;
  updateLowerThird: (id: number, input: LowerThirdInput) => Promise<LowerThird>;
  deleteLowerThird: (id: number) => Promise<void>;
  importHymns: (items: HymnImportItem[]) => Promise<number>;
  getDisplays: () => Promise<DisplayInfo[]>;
  onDisplaysChanged: (callback: (displays: DisplayInfo[]) => void) => () => void;
  getSystemTelemetry: () => Promise<SystemTelemetry>;
  openProjector: (displayId?: number) => Promise<ProjectorState>;
  closeProjector: () => Promise<ProjectorState>;
  updateProjector: (payload: ProjectorPayload) => Promise<ProjectorState>;
  getProjectorState: () => Promise<ProjectorState>;
  onProjectorStateChanged: (callback: (state: ProjectorState) => void) => () => void;
  openBrowser: (url?: string) => Promise<BrowserSessionState>;
  closeBrowser: () => Promise<BrowserSessionState>;
  navigateBrowser: (url: string) => Promise<BrowserSessionState>;
  getBrowserState: () => Promise<BrowserSessionState>;
  onBrowserStateChanged: (callback: (state: BrowserSessionState) => void) => () => void;
  startCamServer: () => Promise<CamServerInfo>;
  stopCamServer: () => Promise<CamServerInfo>;
  getCamServerInfo: () => Promise<CamServerInfo>;
  setCamTally: (camId: string, tally: TallyState) => Promise<MobileCamInfo[]>;
  onCamListChanged: (callback: (cams: MobileCamInfo[]) => void) => () => void;
  createStreamTarget: (input: StreamTargetInput) => Promise<StreamTarget>;
  updateStreamTarget: (id: number, input: Partial<StreamTargetInput>) => Promise<StreamTarget>;
  deleteStreamTarget: (id: number) => Promise<void>;
  createScene: (input: SceneInput) => Promise<Scene>;
  updateScene: (id: number, input: Partial<SceneInput>) => Promise<Scene>;
  deleteScene: (id: number) => Promise<void>;
  detectEncoders: () => Promise<EncoderInfo>;
  startStream: (options?: StreamStartOptions) => Promise<StreamState>;
  stopStream: () => Promise<StreamState>;
  startRecording: (options?: StreamStartOptions) => Promise<StreamState>;
  stopRecording: () => Promise<StreamState>;
  selectFolder: () => Promise<string | null>;
  checkForUpdates: () => Promise<UpdateStatusInfo>;
  installUpdate: () => Promise<void>;
  onUpdateStatus: (callback: (info: UpdateStatusInfo) => void) => () => void;
  onRemoteCommand: (callback: (cmd: RemoteCommandEvent) => void) => () => void;
  sendStreamChunk: (chunk: ArrayBuffer) => void;
  sendAudioChunk: (chunk: ArrayBuffer) => void;
  getStreamState: () => Promise<StreamState>;
  onStreamStateChanged: (callback: (state: StreamState) => void) => () => void;
  analyzeSystemOptimal: () => Promise<SystemOptimizationReport>;
  checkDependencies: () => Promise<DependencyStatus[]>;
  installDependency: (id: string) => Promise<DependencyStatus[]>;
  onDependencyProgress: (callback: (progress: DependencyProgress) => void) => () => void;
  getCaptureSources: () => Promise<CaptureSourceInfo[]>;
  getNetworkInterfaces: () => Promise<NetworkInterfaceInfo[]>;
}

const api: ElShaddaiAPI = {
  getStudioSnapshot: () => ipcRenderer.invoke(IPC_CHANNELS.DB_GET_SNAPSHOT),
  searchBibleVerses: (query, bibleId, limit) =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_SEARCH_BIBLE, { query, bibleId, limit }),
  searchHymns: (query, limit) =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_SEARCH_HYMNS, { query, limit }),
  setSetting: (key, value) =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_SET_SETTING, { key, value }),
  createLowerThird: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_CREATE_LOWER_THIRD, input),
  updateLowerThird: (id, input) =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_UPDATE_LOWER_THIRD, { id, input }),
  deleteLowerThird: (id) =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_DELETE_LOWER_THIRD, id),
  importHymns: (items) =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_IMPORT_HYMNS, items),
  getDisplays: () => ipcRenderer.invoke(IPC_CHANNELS.DISPLAY_LIST),
  onDisplaysChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, displays: DisplayInfo[]) => {
      callback(displays);
    };
    ipcRenderer.on(IPC_CHANNELS.DISPLAY_CHANGED, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.DISPLAY_CHANGED, listener);
    };
  },
  getSystemTelemetry: () => ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_TELEMETRY),
  openProjector: (displayId) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROJECTOR_OPEN, displayId),
  closeProjector: () => ipcRenderer.invoke(IPC_CHANNELS.PROJECTOR_CLOSE),
  updateProjector: (payload) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROJECTOR_UPDATE, payload),
  getProjectorState: () => ipcRenderer.invoke(IPC_CHANNELS.PROJECTOR_GET_STATE),
  onProjectorStateChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: ProjectorState) => {
      callback(state);
    };
    ipcRenderer.on(IPC_CHANNELS.PROJECTOR_STATE_CHANGED, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.PROJECTOR_STATE_CHANGED, listener);
    };
  },
  openBrowser: (url) => ipcRenderer.invoke(IPC_CHANNELS.BROWSER_OPEN, url),
  closeBrowser: () => ipcRenderer.invoke(IPC_CHANNELS.BROWSER_CLOSE),
  navigateBrowser: (url) => ipcRenderer.invoke(IPC_CHANNELS.BROWSER_NAVIGATE, url),
  getBrowserState: () => ipcRenderer.invoke(IPC_CHANNELS.BROWSER_GET_STATE),
  onBrowserStateChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: BrowserSessionState) => {
      callback(state);
    };
    ipcRenderer.on(IPC_CHANNELS.BROWSER_STATE_CHANGED, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.BROWSER_STATE_CHANGED, listener);
    };
  },
  startCamServer: () => ipcRenderer.invoke(IPC_CHANNELS.CAM_START_SERVER),
  stopCamServer: () => ipcRenderer.invoke(IPC_CHANNELS.CAM_STOP_SERVER),
  getCamServerInfo: () => ipcRenderer.invoke(IPC_CHANNELS.CAM_GET_INFO),
  setCamTally: (camId, tally) =>
    ipcRenderer.invoke(IPC_CHANNELS.CAM_SET_TALLY, { camId, tally }),
  onCamListChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, cams: MobileCamInfo[]) => {
      callback(cams);
    };
    ipcRenderer.on(IPC_CHANNELS.CAM_LIST_CHANGED, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.CAM_LIST_CHANGED, listener);
    };
  },
  createStreamTarget: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_CREATE_STREAM_TARGET, input),
  updateStreamTarget: (id, input) =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_UPDATE_STREAM_TARGET, { id, input }),
  deleteStreamTarget: (id) =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_DELETE_STREAM_TARGET, id),
  createScene: (input) => ipcRenderer.invoke(IPC_CHANNELS.DB_CREATE_SCENE, input),
  updateScene: (id, input) =>
    ipcRenderer.invoke(IPC_CHANNELS.DB_UPDATE_SCENE, { id, input }),
  deleteScene: (id) => ipcRenderer.invoke(IPC_CHANNELS.DB_DELETE_SCENE, id),
  detectEncoders: () => ipcRenderer.invoke(IPC_CHANNELS.STREAM_DETECT_ENCODERS),
  startStream: (options) => ipcRenderer.invoke(IPC_CHANNELS.STREAM_START, options),
  stopStream: () => ipcRenderer.invoke(IPC_CHANNELS.STREAM_STOP),
  startRecording: (options) => ipcRenderer.invoke(IPC_CHANNELS.RECORDING_START, options),
  stopRecording: () => ipcRenderer.invoke(IPC_CHANNELS.RECORDING_STOP),
  selectFolder: () => ipcRenderer.invoke(IPC_CHANNELS.DIALOG_SELECT_FOLDER),
  checkForUpdates: () => ipcRenderer.invoke(IPC_CHANNELS.APP_CHECK_UPDATES),
  installUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.APP_INSTALL_UPDATE),
  onUpdateStatus: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, info: UpdateStatusInfo) => {
      callback(info);
    };
    ipcRenderer.on(IPC_CHANNELS.APP_UPDATE_STATUS, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.APP_UPDATE_STATUS, listener);
    };
  },
  onRemoteCommand: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, cmd: RemoteCommandEvent) => {
      callback(cmd);
    };
    ipcRenderer.on(IPC_CHANNELS.REMOTE_COMMAND, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.REMOTE_COMMAND, listener);
    };
  },
  sendStreamChunk: (chunk) =>
    ipcRenderer.send(IPC_CHANNELS.STREAM_SEND_CHUNK, new Uint8Array(chunk)),
  sendAudioChunk: (chunk) =>
    ipcRenderer.send(IPC_CHANNELS.STREAM_SEND_AUDIO, new Uint8Array(chunk)),
  getStreamState: () => ipcRenderer.invoke(IPC_CHANNELS.STREAM_GET_STATE),
  analyzeSystemOptimal: () => ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_ANALYZE_OPTIMAL),
  checkDependencies: () => ipcRenderer.invoke(IPC_CHANNELS.DEPS_CHECK),
  installDependency: (id) => ipcRenderer.invoke(IPC_CHANNELS.DEPS_INSTALL, id),
  onDependencyProgress: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: DependencyProgress) => {
      callback(progress);
    };
    ipcRenderer.on(IPC_CHANNELS.DEPS_PROGRESS, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.DEPS_PROGRESS, listener);
    };
  },
  onStreamStateChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: StreamState) => {
      callback(state);
    };
    ipcRenderer.on(IPC_CHANNELS.STREAM_STATE_CHANGED, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.STREAM_STATE_CHANGED, listener);
    };
  },
  getCaptureSources: () => ipcRenderer.invoke(IPC_CHANNELS.CAPTURE_LIST_SOURCES),
  getNetworkInterfaces: () => ipcRenderer.invoke(IPC_CHANNELS.NETWORK_LIST_INTERFACES),
};

contextBridge.exposeInMainWorld('elShaddaiAPI', api);
