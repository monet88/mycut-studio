import os from "node:os";
import { CATCUT_IPC_CHANNELS } from "../../shared/contracts";
import {
  BackendSupervisor,
  findAvailablePort,
  generateSessionToken,
  resolveServerMode,
} from "../backend";
import { registerIpcHandlers } from "../ipc";
import { createMainLogger, type MainLogger } from "../logging";
import {
  APP_NAME,
  DEFAULT_BACKEND_PORT,
  ensureCatCutDataDirs,
  resolveAppIconPath,
  resolveFactoryVersion,
  resolveRuntimePaths,
} from "../paths";
import { HotUpdater } from "../updater";
import { createMainWindow } from "../window/create-main-window";
import { installSessionSecurity, installSessionTokenHeader } from "../window/security";
import { SPLASH_DATA_URL } from "../window/splash";
import { schedulePostLoadCleanup, scheduleSessionStorageCleanup } from "./cleanup";
import { installLifecycleHooks, installPowerMonitorRecovery } from "./lifecycle";
import { detectEarlyProbeFlag, runEarlyProbe } from "./probes";
import { applyStartupSwitches } from "./switches";

export async function startCatCutMain(): Promise<void> {
  const bootStartMs = Date.now();
  // Lazy load so bootstrap modules remain importable under plain Node/Vitest.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const electron = require("electron") as typeof import("electron");
  const {
    app,
    BrowserWindow,
    Menu,
    dialog,
    ipcMain,
    nativeTheme,
    powerMonitor,
    screen,
    session,
    shell,
  } = electron;

  const earlyProbe = detectEarlyProbeFlag(process.argv);
  applyStartupSwitches(app, { isPackaged: app.isPackaged, enableRemoteDebugging: !earlyProbe });

  const paths = resolveRuntimePaths({
    isPackaged: app.isPackaged,
    appPath: app.getAppPath(),
    resourcesPath: process.resourcesPath,
    mainDir: __dirname,
    homeDir: app.getPath("home"),
    appDataDir: app.getPath("appData"),
  });

  if (earlyProbe) {
    await runEarlyProbe(earlyProbe, { app });
    return;
  }

  ensureCatCutDataDirs(paths);
  app.setPath("userData", paths.userDataDir);

  let mainWindow: Electron.BrowserWindow | null = null;
  let trustedOrigin: string | null = null;
  let backendPort = 0;
  let isQuitting = false;
  let startupComplete = false;
  let logger: MainLogger | null = null;
  let supervisor: BackendSupervisor | null = null;
  const sessionToken = generateSessionToken();

  const loggerProxy = {
    log: (...args: unknown[]) => {
      if (logger) logger.log(...args);
      else console.log(...args);
    },
    warn: (...args: unknown[]) => {
      if (logger) logger.warn(...args);
      else console.warn(...args);
    },
    error: (...args: unknown[]) => {
      if (logger) logger.error(...args);
      else console.error(...args);
    },
  };

  const factoryVersion = resolveFactoryVersion(paths.packageJsonPath, app.isPackaged);
  const updater = new HotUpdater({
    catcutRootDir: paths.catcutRootDir,
    factoryDistDir: paths.factoryDistDir,
    factoryVersion,
    isPackaged: app.isPackaged,
    sessionToken,
    logger: loggerProxy,
  });

  if (app.isPackaged && !updater.verifyPackagedBootState()) {
    return;
  }

  const activeRelease = app.isPackaged
    ? { distDir: paths.factoryDistDir, currentVersion: factoryVersion }
    : updater.resolveActiveDistDir();

  if (!app.requestSingleInstanceLock()) {
    app.exit(0);
    return;
  }

  const shutdown = (): void => {
    isQuitting = true;
    supervisor?.shutdown();
    logger?.close();
  };

  installLifecycleHooks({
    app,
    processRef: process,
    dialog,
    logger: loggerProxy,
    getMainWindow: () => mainWindow,
    shutdown,
    isQuitting: () => isQuitting,
    appName: APP_NAME,
  });

  app.on("second-instance", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  await app.whenReady();
  const whenReadyMs = Date.now() - bootStartMs;

  nativeTheme.themeSource = "dark";
  logger = createMainLogger({ userDataDir: paths.userDataDir, isPackaged: app.isPackaged });

  const devUrl = app.isPackaged ? "" : (process.env.CATCUT_DEV_URL || "").trim();
  const serverMode = resolveServerMode(app.isPackaged);
  const activeSupervisor = new BackendSupervisor({
    mode: serverMode,
    backendEntry: paths.backendEntry,
    userDataDir: paths.userDataDir,
    resourcesDir: paths.resourcesDir,
    appPath: paths.appPath,
    activeDistDir: activeRelease.distDir,
    activeVersion: activeRelease.currentVersion,
    sessionToken,
    logger,
    onUnexpectedExit: (message) => {
      // During startup, waitForReady rejects into catch so only one Launch Error modal appears.
      if (isQuitting || !startupComplete) return;
      logger?.log(message);
      dialog.showErrorBox(`${APP_NAME} - Server Error`, message);
      shutdown();
      app.quit();
    },
  });
  supervisor = activeSupervisor;

  registerIpcHandlers<Electron.BrowserWindow>({
    ipcMain,
    app,
    BrowserWindow,
    dialog,
    shell,
    getMainWindow: () => mainWindow,
    getTrustedOrigin: () => trustedOrigin,
    getBackendPort: () => backendPort,
    paths,
    isPackaged: app.isPackaged,
    platform: process.platform,
    currentVersion: activeRelease.currentVersion,
    factoryVersion,
    updater,
    logger,
    onFolderApproved:
      serverMode === "inprocess"
        ? (selectedDir) => {
            const g = globalThis as { __catcutApprovedExportDirs?: Set<string> };
            g.__catcutApprovedExportDirs ||= new Set();
            g.__catcutApprovedExportDirs.add(selectedDir);
          }
        : undefined,
  });

  if (app.isPackaged) {
    Menu.setApplicationMenu(null);
  }
  installSessionSecurity(session.defaultSession, () => trustedOrigin);
  logger.logPerf("boot_when_ready", `ms=${whenReadyMs} cpus=${os.cpus().length}`);

  const backendStartup = (async (): Promise<string> => {
    const preferredPort = parseInt(process.env.PORT || "", 10) || DEFAULT_BACKEND_PORT;
    backendPort = await findAvailablePort(preferredPort, undefined, (...args) => logger?.log(...args));
    if (devUrl) {
      return devUrl;
    }
    await activeSupervisor.start(backendPort);
    await activeSupervisor.waitForReady(backendPort);
    return `http://127.0.0.1:${backendPort}`;
  })();

  const createdWindow = createMainWindow({
    BrowserWindow,
    screen,
    shell,
    isPackaged: app.isPackaged,
    preloadPath: paths.preloadPath,
    iconPath: resolveAppIconPath(paths),
    getTrustedOrigin: () => trustedOrigin,
    isQuitting: () => isQuitting,
    logger,
    onClosed: (win) => {
      if (mainWindow === win) mainWindow = null;
    },
  });
  mainWindow = createdWindow;

  createdWindow.once("ready-to-show", () => {
    logger?.logPerf("boot_splash_visible", `ms=${Date.now() - bootStartMs}`);
  });
  if (!devUrl) {
    createdWindow.loadURL(SPLASH_DATA_URL).catch(() => {});
  }

  try {
    const targetUrl = await backendStartup;
    if (isQuitting || createdWindow.isDestroyed()) return;

    const backendReadyMs = Date.now() - bootStartMs;
    trustedOrigin = new URL(targetUrl).origin;
    if (!devUrl) {
      installSessionTokenHeader(session.defaultSession, trustedOrigin, sessionToken);
    }

    logger.log(
      `Open UI: ${targetUrl} [boot whenReady=+${whenReadyMs}ms backendReady=+${backendReadyMs}ms] (Electron ${process.versions.electron}, Chromium ${process.versions.chrome}, Node ${process.versions.node})`,
    );
    logger.logPerf("boot_backend_ready", `ms=${backendReadyMs} port=${backendPort}`);

    try {
      await createdWindow.loadURL(targetUrl);
    } catch (loadErr) {
      const msg = String((loadErr as Error)?.message || loadErr);
      if (msg.includes("-3") || msg.includes("ERR_ABORTED")) {
        logger.log("Initial loadURL got ERR_ABORTED (-3), retrying loadURL once...");
        await createdWindow.loadURL(targetUrl);
      } else {
        throw loadErr;
      }
    }

    if (isQuitting || createdWindow.isDestroyed()) return;

    startupComplete = true;
    logger.logPerf("boot_ui_loaded", `ms=${Date.now() - bootStartMs}`);
    if (!createdWindow.isVisible()) {
      if (!createdWindow.isMaximized()) createdWindow.maximize();
      createdWindow.show();
    }
    try {
      createdWindow.webContents.send(
        CATCUT_IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED,
        createdWindow.isMaximized(),
      );
    } catch {
      // Ignore send failure during concurrent close.
    }

    schedulePostLoadCleanup({ catcutRootDir: paths.catcutRootDir, userDataDir: paths.userDataDir });
    scheduleSessionStorageCleanup(session.defaultSession, 4_000);
    if (!app.isPackaged && process.env.CATCUT_DISABLE_DEVTOOLS !== "1") {
      createdWindow.webContents.openDevTools({ mode: "detach" });
    }

    installPowerMonitorRecovery({
      powerMonitor,
      getMainWindow: () => mainWindow,
      isQuitting: () => isQuitting,
      hasDevUrl: Boolean(devUrl),
      getBackendPort: () => backendPort,
      supervisor: activeSupervisor,
      logger,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.stack || err.message : String(err);
    logger.log("Startup failed:", detail);
    if (!isQuitting) {
      dialog.showErrorBox(`${APP_NAME} - Launch Error`, err instanceof Error ? err.message : String(err));
    }
    shutdown();
    app.exit(1);
  }
}
