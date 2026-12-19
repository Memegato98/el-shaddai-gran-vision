export const IPC_CHANNELS = {
  DB_GET_SNAPSHOT: 'db:get-snapshot',
  DB_SEARCH_BIBLE: 'db:search-bible',
  DB_SEARCH_HYMNS: 'db:search-hymns',
  DB_SET_SETTING: 'db:set-setting',
  DB_CREATE_LOWER_THIRD: 'db:create-lower-third',
  DB_UPDATE_LOWER_THIRD: 'db:update-lower-third',
  DB_DELETE_LOWER_THIRD: 'db:delete-lower-third',
  DB_IMPORT_HYMNS: 'db:import-hymns',
  DISPLAY_LIST: 'display:list',
  DISPLAY_CHANGED: 'display:changed',
  SYSTEM_TELEMETRY: 'app:get-system-telemetry',
  PROJECTOR_OPEN: 'projector:open',
  PROJECTOR_CLOSE: 'projector:close',
  PROJECTOR_UPDATE: 'projector:update',
  PROJECTOR_GET_STATE: 'projector:get-state',
  PROJECTOR_STATE_CHANGED: 'projector:state-changed',
  BROWSER_OPEN: 'browser:open',
  BROWSER_CLOSE: 'browser:close',
  BROWSER_NAVIGATE: 'browser:navigate',
  BROWSER_GET_STATE: 'browser:get-state',
  BROWSER_STATE_CHANGED: 'browser:state-changed',
  CAM_START_SERVER: 'cam:start-server',
  CAM_STOP_SERVER: 'cam:stop-server',
  CAM_GET_INFO: 'cam:get-info',
  CAM_SET_TALLY: 'cam:set-tally',
  CAM_LIST_CHANGED: 'cam:list-changed',
  DB_CREATE_STREAM_TARGET: 'db:create-stream-target',
  DB_UPDATE_STREAM_TARGET: 'db:update-stream-target',
  DB_DELETE_STREAM_TARGET: 'db:delete-stream-target',
  DB_CREATE_SCENE: 'db:create-scene',
  DB_UPDATE_SCENE: 'db:update-scene',
  DB_DELETE_SCENE: 'db:delete-scene',
  STREAM_DETECT_ENCODERS: 'stream:detect-encoders',
  STREAM_START: 'stream:start',
  STREAM_STOP: 'stream:stop',
  STREAM_SEND_CHUNK: 'stream:send-chunk',
  STREAM_SEND_AUDIO: 'stream:send-audio',
  STREAM_GET_STATE: 'stream:get-state',
  STREAM_STATE_CHANGED: 'stream:state-changed',
  RECORDING_START: 'recording:start',
  RECORDING_STOP: 'recording:stop',
  DIALOG_SELECT_FOLDER: 'dialog:select-folder',
  APP_CHECK_UPDATES: 'app:check-updates',
  APP_INSTALL_UPDATE: 'app:install-update',
  APP_UPDATE_STATUS: 'app:update-status',
  REMOTE_COMMAND: 'remote:command',
  SYSTEM_ANALYZE_OPTIMAL: 'system:analyze-optimal',
  DEPS_CHECK: 'deps:check',
  DEPS_INSTALL: 'deps:install',
  DEPS_PROGRESS: 'deps:progress',
  CAPTURE_LIST_SOURCES: 'capture:list-sources',
  NETWORK_LIST_INTERFACES: 'network:list-interfaces',
} as const;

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
