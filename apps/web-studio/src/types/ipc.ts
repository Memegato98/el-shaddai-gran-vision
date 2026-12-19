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

export interface DisplayInfo {
  id: number;
  label: string;
  width: number;
  height: number;
  scaleFactor: number;
  isPrimary: boolean;
  bounds: { x: number; y: number; width: number; height: number };
}

export interface SystemTelemetry {
  cpuLoadPercent: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  uptimeSec: number;
  platform: string;
  electronVersion: string;
  nodeVersion: string;
}

export interface ProjectorLowerThirdOverlay {
  title: string;
  subtitle: string | null;
  theme: string;
}

export interface ProjectorPayload {
  kind: 'verse' | 'hymn' | 'logo' | 'blank';
  title?: string;
  subtitle?: string;
  lines?: string[];
  reference?: string;
  lowerThird?: ProjectorLowerThirdOverlay | null;
}

export interface ProjectorState {
  isOpen: boolean;
  displayId: number | null;
  payload: ProjectorPayload;
}

export interface BrowserSessionState {
  isOpen: boolean;
  url: string;
  title: string;
}

export type TallyState = 'off' | 'preview' | 'program';

export interface MobileCamInfo {
  id: string;
  name: string;
  tally: TallyState;
  connectedAt: string;
}

export interface CamServerInfo {
  running: boolean;
  url: string;
  wsUrl: string;
  cams: MobileCamInfo[];
}

export type HardwareEncoder = 'h264_nvenc' | 'h264_qsv' | 'h264_vaapi' | 'libx264';

export interface EncoderInfo {
  ffmpegAvailable: boolean;
  recommended: HardwareEncoder;
  available: HardwareEncoder[];
}

export interface StreamState {
  isStreaming: boolean;
  isRecording?: boolean;
  recordingPath?: string | null;
  encoderUsed: HardwareEncoder;
  fps: number;
  droppedFrames: number;
  bitrateKbps: number;
  uptimeSec: number;
  activeTargetsCount: number;
  lastError: string | null;
  reconnectSeq?: number;
}

export interface UpdateStatusInfo {
  status: 'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error';
  version?: string;
  percent?: number;
  message?: string;
}

export interface RemoteCommandEvent {
  action: 'set-preview' | 'set-program' | 'transition' | 'clear-screen' | 'toggle-mute';
  sceneId?: number;
  channelId?: string;
  mode?: string;
}

export interface CaptureSourceInfo {
  id: string;
  name: string;
  kind: 'screen' | 'window';
  thumbnailDataUrl: string;
}

export interface NetworkInterfaceInfo {
  name: string;
  address: string;
  isVirtual: boolean;
}

export type EncoderRateControl = 'cbr' | 'vbr';
export type EncoderSpeedPreset = 'ultrafast' | 'balanced' | 'quality';
export type EncoderProfile = 'high' | 'main' | 'baseline';
export type StreamCaptureEngine = 'obs-raw' | 'webm-compat';

export interface StreamStartOptions {
  bitrateKbps?: number;
  fps?: number;
  encoder?: HardwareEncoder | 'auto';
  resolution?: string;
  audioBitrateKbps?: number;
  rateControl?: EncoderRateControl;
  encoderPreset?: EncoderSpeedPreset;
  keyintSec?: number;
  profile?: EncoderProfile;
  autoReconnect?: boolean;
  captureEngine?: StreamCaptureEngine;
  inputResolution?: string;
  lowLatencyMode?: boolean;
  dropThresholdMs?: number;
  useMixerAudio?: boolean;
  recordingDir?: string;
  recordingFormat?: 'mp4' | 'mkv';
}

export interface DependencyStatus {
  id: string;
  name: string;
  description: string;
  required: boolean;
  installed: boolean;
  version?: string;
  location?: string;
  canAutoInstall: boolean;
}

export interface DependencyProgress {
  id: string;
  status: 'downloading' | 'extracting' | 'done' | 'error';
  percent: number;
  message: string;
}

export interface SystemOptimizationReport {
  cpuModel: string;
  cpuCores: number;
  totalRamGb: number;
  freeRamGb: number;
  tierLabel: string;
  reason: string;
  availableEncoders: HardwareEncoder[];
  recommended: {
    encoder: HardwareEncoder;
    resolution: string;
    fps: string;
    bitrateKbps: string;
    audioBitrateKbps: string;
    rateControl: EncoderRateControl;
    encoderPreset: EncoderSpeedPreset;
    keyintSec: string;
    profile: EncoderProfile;
  };
}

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

declare global {
  interface Window {
    elShaddaiAPI?: ElShaddaiAPI;
  }
}

export type StudioMode = 'simplified' | 'technical';
