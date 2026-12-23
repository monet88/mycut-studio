export interface LifecycleAppLike {
  on(event: "window-all-closed" | "before-quit" | "will-quit", listener: () => void): unknown;
  quit(): void;
  exit(code: number): void;
}

export interface LifecycleProcessLike {
  on(event: "exit" | "SIGINT" | "SIGTERM", listener: () => void): unknown;
  on(event: "uncaughtException", listener: (err: unknown) => void): unknown;
}

export interface LifecycleDialogLike {
  showErrorBox(title: string, content: string): void;
}

export interface InstallLifecycleHooksOptions {
  app: LifecycleAppLike;
  processRef: LifecycleProcessLike;
  dialog: LifecycleDialogLike;
  logger: {
    log: (...args: unknown[]) => void;
  };
  getMainWindow: () => unknown;
  shutdown: () => void;
  isQuitting: () => boolean;
  appName: string;
}

export function installLifecycleHooks(options: InstallLifecycleHooksOptions): void {
  const { app, processRef, dialog, logger, getMainWindow, shutdown, isQuitting, appName } = options;

  app.on("window-all-closed", () => {
    shutdown();
    app.quit();
  });
  app.on("before-quit", () => shutdown());
  app.on("will-quit", () => shutdown());
  processRef.on("exit", () => shutdown());

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    processRef.on(signal, () => {
      shutdown();
      app.exit(0);
    });
  }

  processRef.on("uncaughtException", (err) => {
    const detail = err instanceof Error ? err.stack || err.message : String(err);
    logger.log("uncaughtException:", detail);
    if (isQuitting() || getMainWindow()) {
      return;
    }
    dialog.showErrorBox(appName, err instanceof Error ? err.message : String(err));
    shutdown();
    app.exit(1);
  });
}

export interface WakeRecoveryWindowLike {
  isDestroyed(): boolean;
  webContents: {
    executeJavaScript(code: string): Promise<unknown>;
  };
}

export interface WakeRecoverySupervisorLike {
  checkHealth(port: number): Promise<boolean>;
  shutdown(): void;
  start(port: number): Promise<void>;
  waitForReady(port: number, timeoutMs?: number): Promise<void>;
}

export interface InstallPowerMonitorRecoveryOptions {
  powerMonitor: {
    on(event: "resume" | "unlock-screen", listener: () => void): unknown;
  };
  getMainWindow: () => WakeRecoveryWindowLike | null;
  isQuitting: () => boolean;
  hasDevUrl: boolean;
  getBackendPort: () => number;
  supervisor: WakeRecoverySupervisorLike;
  logger: {
    log: (...args: unknown[]) => void;
  };
  debounceMs?: number;
  now?: () => number;
}

export function installPowerMonitorRecovery(options: InstallPowerMonitorRecoveryOptions): void {
  const {
    powerMonitor,
    getMainWindow,
    isQuitting,
    hasDevUrl,
    getBackendPort,
    supervisor,
    logger,
    debounceMs = 5_000,
    now = Date.now,
  } = options;

  let lastRecoveryAt = -Infinity;

  const recover = async (reason: "resume" | "unlock-screen"): Promise<void> => {
    const win = getMainWindow();
    if (isQuitting() || !win || win.isDestroyed()) return;

    const currentTime = now();
    if (currentTime - lastRecoveryAt < debounceMs) return;
    lastRecoveryAt = currentTime;

    logger.log(`System ${reason} detected, verifying backend health (no UI reload)...`);
    try {
      const port = getBackendPort();
      if (!hasDevUrl && port > 0) {
        const healthy = await supervisor.checkHealth(port).catch(() => false);
        if (isQuitting() || win.isDestroyed()) return;
        if (!healthy) {
          logger.log("Backend unreachable after wake, restarting backend silently...");
          supervisor.shutdown();
          await supervisor.start(port);
          await supervisor.waitForReady(port, 8_000);
        }
      }
      if (!isQuitting() && !win.isDestroyed()) {
        await win.webContents
          .executeJavaScript(
            "if (document.getElementById('app-splash') && window.__dismissAppSplash) window.__dismissAppSplash();",
          )
          .catch(() => {});
      }
    } catch (err) {
      logger.log("Wake recovery error:", err);
    }
  };

  powerMonitor.on("resume", () => {
    void recover("resume");
  });
  powerMonitor.on("unlock-screen", () => {
    void recover("unlock-screen");
  });
}
