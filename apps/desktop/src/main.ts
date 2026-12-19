import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app, BrowserWindow, desktopCapturer, dialog, ipcMain, screen, session } from 'electron';
import { autoUpdater } from 'electron-updater';
import {
  createDatabase,
  type ElShaddaiDatabase,
  type HymnImportItem,
  type LowerThirdInput,
  type SceneInput,
  type StreamTargetInput,
} from '@el-shaddai/database';
import {
  IPC_CHANNELS,
  type BrowserSessionState,
  type CamServerInfo,
  type CaptureSourceInfo,
  type DisplayInfo,
  type HardwareEncoder,
  type ProjectorPayload,
  type ProjectorState,
  type StreamStartOptions,
  type SystemTelemetry,
  type TallyState,
} from './ipc-channels';
import { listNetworkInterfaces, MobileCamServer } from './cam-server';
import {
  analyzeSystemForStream,
  detectHardwareEncoders,
  encryptStreamKey,
  FfmpegStreamManager,
} from './stream-manager';
import {
  checkDependencies,
  ensureLocalBinInPath,
  installDependency,
} from './dependency-manager';

let mainWindow: BrowserWindow | null = null;
let projectorWindow: BrowserWindow | null = null;
let browserWindow: BrowserWindow | null = null;
let database: ElShaddaiDatabase | null = null;
let camServerInfo: CamServerInfo = {
  running: false,
  url: '',
  wsUrl: '',
  cams: [],
};

const camServer = new MobileCamServer(
  (cams) => {
    camServerInfo = { ...camServerInfo, cams };
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC_CHANNELS.CAM_LIST_CHANGED, cams);
    }
  },
  (command) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC_CHANNELS.REMOTE_COMMAND, command);
    }
  }
);

const streamManager = new FfmpegStreamManager((state) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC_CHANNELS.STREAM_STATE_CHANGED, state);
  }
});

let browserState: BrowserSessionState = {
  isOpen: false,
  url: 'https://www.youtube.com',
  title: 'YouTube Premium — Sesión Persistente',
};

let projectorState: ProjectorState = {
  isOpen: false,
  displayId: null,
  payload: {
    kind: 'logo',
    title: 'El Shaddai Gran Visión',
    subtitle: 'Bienvenidos a la Casa del Señor',
    lowerThird: null,
  },
};

function getDisplaysList(): DisplayInfo[] {
  const primaryId = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((display, index) => ({
    id: display.id,
    label: display.label || (display.id === primaryId ? 'Pantalla Principal' : `Monitor ${index + 1}`),
    width: display.size.width,
    height: display.size.height,
    scaleFactor: display.scaleFactor,
    isPrimary: display.id === primaryId,
    bounds: display.bounds,
  }));
}

function getSystemTelemetry(): SystemTelemetry {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const loadAvg = os.loadavg()[0] ?? 0;
  const cpuCount = os.cpus().length || 1;

  return {
    cpuLoadPercent: Math.min(100, Math.round((loadAvg / cpuCount) * 100)),
    memoryUsedMb: Math.round(usedMem / (1024 * 1024)),
    memoryTotalMb: Math.round(totalMem / (1024 * 1024)),
    uptimeSec: Math.round(process.uptime()),
    platform: `${os.platform()} ${os.arch()}`,
    electronVersion: process.versions.electron ?? 'unknown',
    nodeVersion: process.versions.node,
  };
}

function broadcastProjectorState(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC_CHANNELS.PROJECTOR_STATE_CHANGED, projectorState);
  }
  if (projectorWindow && !projectorWindow.isDestroyed()) {
    projectorWindow.webContents.send(IPC_CHANNELS.PROJECTOR_STATE_CHANGED, projectorState);
  }
  camServer.broadcastProjector(projectorState);
}

function broadcastBrowserState(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC_CHANNELS.BROWSER_STATE_CHANGED, browserState);
  }
}

async function openYouTubeBrowser(requestedUrl?: string): Promise<BrowserSessionState> {
  const targetUrl = requestedUrl?.trim() || browserState.url || 'https://www.youtube.com';

  if (browserWindow && !browserWindow.isDestroyed()) {
    browserWindow.focus();
    if (requestedUrl) {
      await browserWindow.loadURL(targetUrl);
    }
    return browserState;
  }

  browserWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    backgroundColor: '#0B132B',
    title: 'El Shaddai — Navegador YouTube Premium (Sesión Persistente)',
    autoHideMenuBar: true,
    webPreferences: {
      partition: 'persist:youtube-premium',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  browserWindow.webContents.on('did-navigate', (_e, url) => {
    browserState = { ...browserState, isOpen: true, url };
    broadcastBrowserState();
  });

  browserWindow.webContents.on('page-title-updated', (_e, title) => {
    browserState = { ...browserState, isOpen: true, title };
    broadcastBrowserState();
  });

  browserWindow.on('closed', () => {
    browserWindow = null;
    browserState = { ...browserState, isOpen: false };
    broadcastBrowserState();
  });

  browserState = { ...browserState, isOpen: true, url: targetUrl };
  broadcastBrowserState();
  await browserWindow.loadURL(targetUrl);
  return browserState;
}

function closeYouTubeBrowser(): BrowserSessionState {
  if (browserWindow && !browserWindow.isDestroyed()) {
    browserWindow.close();
  }
  browserWindow = null;
  browserState = { ...browserState, isOpen: false };
  broadcastBrowserState();
  return browserState;
}

async function openProjectorWindow(requestedDisplayId?: number): Promise<ProjectorState> {
  const allDisplays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const targetDisplay =
    allDisplays.find((d) => d.id === requestedDisplayId) ??
    allDisplays.find((d) => d.id !== primary.id) ??
    primary;

  if (projectorWindow && !projectorWindow.isDestroyed()) {
    projectorWindow.setBounds(targetDisplay.bounds);
    projectorWindow.setFullScreen(true);
    projectorWindow.focus();
    projectorState = {
      ...projectorState,
      isOpen: true,
      displayId: targetDisplay.id,
    };
    broadcastProjectorState();
    return projectorState;
  }

  projectorWindow = new BrowserWindow({
    x: targetDisplay.bounds.x,
    y: targetDisplay.bounds.y,
    width: targetDisplay.bounds.width,
    height: targetDisplay.bounds.height,
    frame: false,
    autoHideMenuBar: true,
    fullscreen: true,
    backgroundColor: '#0B132B',
    title: 'El Shaddai Gran Visión — Proyector',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  projectorWindow.on('closed', () => {
    projectorWindow = null;
    projectorState = {
      ...projectorState,
      isOpen: false,
      displayId: null,
    };
    broadcastProjectorState();
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    await projectorWindow.loadURL(`${devUrl}?view=projector`);
  } else {
    const indexHtml = app.isPackaged
      ? path.join(process.resourcesPath, 'web-studio', 'dist', 'index.html')
      : path.resolve(__dirname, '../../web-studio/dist/index.html');
    await projectorWindow.loadFile(indexHtml, { query: { view: 'projector' } });
  }

  projectorState = {
    ...projectorState,
    isOpen: true,
    displayId: targetDisplay.id,
  };
  broadcastProjectorState();
  return projectorState;
}

function closeProjectorWindow(): ProjectorState {
  if (projectorWindow && !projectorWindow.isDestroyed()) {
    projectorWindow.close();
  }
  projectorWindow = null;
  projectorState = {
    ...projectorState,
    isOpen: false,
    displayId: null,
  };
  broadcastProjectorState();
  return projectorState;
}

function registerIpcHandlers(db: ElShaddaiDatabase): void {
  ipcMain.handle(IPC_CHANNELS.DB_GET_SNAPSHOT, () => db.getStudioSnapshot());

  ipcMain.handle(
    IPC_CHANNELS.DB_SEARCH_BIBLE,
    (_event, payload: { query?: string; bibleId?: number; limit?: number }) =>
      db.searchBibleVerses(payload?.query ?? '', payload?.bibleId, payload?.limit)
  );

  ipcMain.handle(
    IPC_CHANNELS.DB_SEARCH_HYMNS,
    (_event, payload: { query?: string; limit?: number }) =>
      db.searchHymns(payload?.query ?? '', payload?.limit)
  );

  ipcMain.handle(
    IPC_CHANNELS.DB_SET_SETTING,
    (_event, payload: { key: string; value: string }) => {
      db.setSetting(payload.key, payload.value);
    }
  );

  ipcMain.handle(IPC_CHANNELS.DB_CREATE_LOWER_THIRD, (_event, input: LowerThirdInput) =>
    db.createLowerThird(input)
  );

  ipcMain.handle(
    IPC_CHANNELS.DB_UPDATE_LOWER_THIRD,
    (_event, payload: { id: number; input: LowerThirdInput }) =>
      db.updateLowerThird(payload.id, payload.input)
  );

  ipcMain.handle(IPC_CHANNELS.DB_DELETE_LOWER_THIRD, (_event, id: number) => {
    db.deleteLowerThird(id);
  });

  ipcMain.handle(IPC_CHANNELS.DB_IMPORT_HYMNS, (_event, items: HymnImportItem[]) =>
    db.importHymnsBulk(items)
  );

  ipcMain.handle(IPC_CHANNELS.DISPLAY_LIST, () => getDisplaysList());
  ipcMain.handle(IPC_CHANNELS.SYSTEM_TELEMETRY, () => getSystemTelemetry());

  ipcMain.handle(IPC_CHANNELS.PROJECTOR_OPEN, (_event, displayId?: number) =>
    openProjectorWindow(displayId)
  );

  ipcMain.handle(IPC_CHANNELS.PROJECTOR_CLOSE, () => closeProjectorWindow());

  ipcMain.handle(IPC_CHANNELS.PROJECTOR_UPDATE, (_event, payload: ProjectorPayload) => {
    projectorState = {
      ...projectorState,
      payload,
    };
    broadcastProjectorState();
    return projectorState;
  });

  ipcMain.handle(IPC_CHANNELS.PROJECTOR_GET_STATE, () => projectorState);

  ipcMain.handle(IPC_CHANNELS.BROWSER_OPEN, (_event, url?: string) =>
    openYouTubeBrowser(url)
  );
  ipcMain.handle(IPC_CHANNELS.BROWSER_CLOSE, () => closeYouTubeBrowser());
  ipcMain.handle(IPC_CHANNELS.BROWSER_NAVIGATE, (_event, url: string) =>
    openYouTubeBrowser(url)
  );
  ipcMain.handle(IPC_CHANNELS.BROWSER_GET_STATE, () => browserState);

  ipcMain.handle(IPC_CHANNELS.CAM_START_SERVER, async () => {
    const settings = db.getSettings();
    const preferredIp = settings.network_interface_ip || 'auto';
    const port = Number(settings.cam_server_port || 4173);
    const { url, wsUrl } = await camServer.start({ port, preferredIp });
    camServer.broadcastProjector(projectorState);
    camServer.setRemoteScenes(db.getScenes().map((s) => ({ id: s.id, name: s.name })));
    camServerInfo = {
      running: true,
      url,
      wsUrl,
      cams: camServer.getConnectedCams(),
    };
    return camServerInfo;
  });

  ipcMain.handle(IPC_CHANNELS.CAM_STOP_SERVER, () => {
    camServer.stop();
    camServerInfo = { running: false, url: '', wsUrl: '', cams: [] };
    return camServerInfo;
  });

  ipcMain.handle(IPC_CHANNELS.CAM_GET_INFO, () => camServerInfo);

  ipcMain.handle(
    IPC_CHANNELS.CAM_SET_TALLY,
    (_event, payload: { camId: string; tally: TallyState }) => {
      return camServer.setTally(payload.camId, payload.tally);
    }
  );

  ipcMain.handle(IPC_CHANNELS.DB_CREATE_STREAM_TARGET, (_event, input: StreamTargetInput) =>
    db.createStreamTarget({
      ...input,
      stream_key: encryptStreamKey(input.stream_key),
    })
  );

  ipcMain.handle(
    IPC_CHANNELS.DB_UPDATE_STREAM_TARGET,
    (_event, payload: { id: number; input: Partial<StreamTargetInput> }) =>
      db.updateStreamTarget(payload.id, {
        ...payload.input,
        stream_key: payload.input.stream_key
          ? encryptStreamKey(payload.input.stream_key)
          : undefined,
      })
  );

  ipcMain.handle(IPC_CHANNELS.DB_DELETE_STREAM_TARGET, (_event, id: number) => {
    db.deleteStreamTarget(id);
  });

  ipcMain.handle(IPC_CHANNELS.DB_CREATE_SCENE, (_event, input: SceneInput) => {
    const created = db.createScene(input);
    camServer.setRemoteScenes(db.getScenes().map((s) => ({ id: s.id, name: s.name })));
    return created;
  });

  ipcMain.handle(
    IPC_CHANNELS.DB_UPDATE_SCENE,
    (_event, payload: { id: number; input: Partial<SceneInput> }) => {
      const updated = db.updateScene(payload.id, payload.input);
      camServer.setRemoteScenes(db.getScenes().map((s) => ({ id: s.id, name: s.name })));
      return updated;
    }
  );

  ipcMain.handle(IPC_CHANNELS.DB_DELETE_SCENE, (_event, id: number) => {
    db.deleteScene(id);
    camServer.setRemoteScenes(db.getScenes().map((s) => ({ id: s.id, name: s.name })));
  });

  ipcMain.handle(IPC_CHANNELS.STREAM_DETECT_ENCODERS, () => detectHardwareEncoders());
  ipcMain.handle(IPC_CHANNELS.SYSTEM_ANALYZE_OPTIMAL, () => analyzeSystemForStream());

  ipcMain.handle(
    IPC_CHANNELS.STREAM_START,
    (_event, options?: StreamStartOptions) =>
      streamManager.start(db.getStreamTargets(), options)
  );

  ipcMain.handle(IPC_CHANNELS.STREAM_STOP, () => streamManager.stop());

  ipcMain.handle(
    IPC_CHANNELS.RECORDING_START,
    (_event, options?: StreamStartOptions) =>
      streamManager.startRecording(db.getStreamTargets(), options)
  );
  ipcMain.handle(IPC_CHANNELS.RECORDING_STOP, () => streamManager.stopRecording());

  ipcMain.handle(IPC_CHANNELS.DIALOG_SELECT_FOLDER, async () => {
    const res = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory'],
    });
    return res.canceled ? null : (res.filePaths[0] ?? null);
  });

  const sendUpdateStatus = (payload: Record<string, unknown>) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC_CHANNELS.APP_UPDATE_STATUS, payload);
    }
  };
  autoUpdater.autoDownload = true;
  autoUpdater.on('checking-for-update', () => sendUpdateStatus({ status: 'checking' }));
  autoUpdater.on('update-available', (info) =>
    sendUpdateStatus({ status: 'available', version: info.version })
  );
  autoUpdater.on('update-not-available', (info) =>
    sendUpdateStatus({ status: 'not-available', version: info.version })
  );
  autoUpdater.on('download-progress', (prog) =>
    sendUpdateStatus({ status: 'downloading', percent: Math.round(prog.percent) })
  );
  autoUpdater.on('update-downloaded', (info) =>
    sendUpdateStatus({ status: 'downloaded', version: info.version })
  );
  autoUpdater.on('error', (err) =>
    sendUpdateStatus({ status: 'error', message: err.message })
  );

  ipcMain.handle(IPC_CHANNELS.APP_CHECK_UPDATES, async () => {
    if (!app.isPackaged) {
      return { status: 'not-available', version: app.getVersion(), message: 'Modo desarrollo' };
    }
    try {
      const res = await autoUpdater.checkForUpdates();
      return {
        status: res?.updateInfo ? 'available' : 'not-available',
        version: res?.updateInfo?.version ?? app.getVersion(),
      };
    } catch (err) {
      return { status: 'error', message: (err as Error).message };
    }
  });
  ipcMain.handle(IPC_CHANNELS.APP_INSTALL_UPDATE, () => {
    autoUpdater.quitAndInstall();
  });

  ipcMain.on(IPC_CHANNELS.STREAM_SEND_CHUNK, (_event, chunk: Uint8Array) => {
    streamManager.writeChunk(chunk);
  });

  ipcMain.on(IPC_CHANNELS.STREAM_SEND_AUDIO, (_event, chunk: Uint8Array) => {
    streamManager.writeAudioChunk(chunk);
  });

  ipcMain.handle(IPC_CHANNELS.STREAM_GET_STATE, () => streamManager.getState());

  ipcMain.handle(IPC_CHANNELS.CAPTURE_LIST_SOURCES, async (): Promise<CaptureSourceInfo[]> => {
    const sources = await desktopCapturer.getSources({
      types: ['screen', 'window'],
      thumbnailSize: { width: 320, height: 180 },
    });
    return sources.map((src) => ({
      id: src.id,
      name: src.name,
      kind: src.id.startsWith('screen:') ? 'screen' : 'window',
      thumbnailDataUrl: src.thumbnail.toDataURL(),
    }));
  });

  ipcMain.handle(IPC_CHANNELS.NETWORK_LIST_INTERFACES, () => listNetworkInterfaces());

  ensureLocalBinInPath();
  ipcMain.handle(IPC_CHANNELS.DEPS_CHECK, () => checkDependencies());
  ipcMain.handle(IPC_CHANNELS.DEPS_INSTALL, async (_event, id: string) => {
    return installDependency(id, (progress) => {
      mainWindow?.webContents.send(IPC_CHANNELS.DEPS_PROGRESS, progress);
    });
  });
}

function broadcastDisplayChanges(): void {
  const notify = () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC_CHANNELS.DISPLAY_CHANGED, getDisplaysList());
    }
  };
  screen.on('display-added', notify);
  screen.on('display-removed', notify);
  screen.on('display-metrics-changed', notify);
}

async function createMainWindow(): Promise<void> {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: '#0B132B',
    title: 'El Shaddai Gran Visión — Estudio',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.on('closed', () => {
    if (projectorWindow && !projectorWindow.isDestroyed()) {
      projectorWindow.close();
    }
    if (browserWindow && !browserWindow.isDestroyed()) {
      browserWindow.close();
    }
    mainWindow = null;
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    const indexHtml = app.isPackaged
      ? path.join(process.resourcesPath, 'web-studio', 'dist', 'index.html')
      : path.resolve(__dirname, '../../web-studio/dist/index.html');
    await mainWindow.loadFile(indexHtml);
  }
}

app.on('certificate-error', (event, _webContents, url, _error, _certificate, callback) => {
  if (url.startsWith('https://127.0.0.1:4173') || url.startsWith('wss://127.0.0.1:4173')) {
    event.preventDefault();
    callback(true);
    return;
  }
  callback(false);
});

app.whenReady().then(async () => {
  session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
    desktopCapturer
      .getSources({ types: ['screen'] })
      .then((sources) => {
        callback({ video: sources[0], audio: 'loopback' });
      })
      .catch(() => callback({}));
  });
  const dbPath = path.join(app.getPath('userData'), 'el-shaddai.db');
  if (!fs.existsSync(dbPath)) {
    const preseededDb = app.isPackaged
      ? path.join(process.resourcesPath, 'database', 'el-shaddai.db')
      : path.resolve(__dirname, '../../../packages/database/data/el-shaddai.db');
    if (fs.existsSync(preseededDb)) {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
      fs.copyFileSync(preseededDb, dbPath);
    }
  }
  database = createDatabase(dbPath, true);

  registerIpcHandlers(database);
  broadcastDisplayChanges();
  await createMainWindow();

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  streamManager.stop();
  camServer.stop();
  database?.close();
  database = null;
});
