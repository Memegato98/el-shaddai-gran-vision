import { contextBridge, ipcRenderer } from 'electron';
import type {
  BibleVerse,
  Hymn,
  HymnImportItem,
  LowerThird,
  LowerThirdInput,
  StreamTarget,
  StreamTargetInput,
  StudioSnapshot,
} from '@el-shaddai/database';
import {
  IPC_CHANNELS,
  type BrowserSessionState,
  type CamServerInfo,
  type DisplayInfo,
  type EncoderInfo,
  type HardwareEncoder,
  type MobileCamInfo,
  type ProjectorPayload,
  type ProjectorState,
  type StreamState,
  type SystemTelemetry,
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
  detectEncoders: () => Promise<EncoderInfo>;
  startStream: (options?: {
    bitrateKbps?: number;
    fps?: number;
    encoder?: HardwareEncoder | 'auto';
  }) => Promise<StreamState>;
  stopStream: () => Promise<StreamState>;
  sendStreamChunk: (chunk: ArrayBuffer) => void;
  getStreamState: () => Promise<StreamState>;
  onStreamStateChanged: (callback: (state: StreamState) => void) => () => void;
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
  detectEncoders: () => ipcRenderer.invoke(IPC_CHANNELS.STREAM_DETECT_ENCODERS),
  startStream: (options) => ipcRenderer.invoke(IPC_CHANNELS.STREAM_START, options),
  stopStream: () => ipcRenderer.invoke(IPC_CHANNELS.STREAM_STOP),
  sendStreamChunk: (chunk) =>
    ipcRenderer.send(IPC_CHANNELS.STREAM_SEND_CHUNK, new Uint8Array(chunk)),
  getStreamState: () => ipcRenderer.invoke(IPC_CHANNELS.STREAM_GET_STATE),
  onStreamStateChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: StreamState) => {
      callback(state);
    };
    ipcRenderer.on(IPC_CHANNELS.STREAM_STATE_CHANGED, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.STREAM_STATE_CHANGED, listener);
    };
  },
};

contextBridge.exposeInMainWorld('elShaddaiAPI', api);
