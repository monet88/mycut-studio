import nodeFs from "node:fs";
import os from "node:os";
import path from "node:path";

export type EarlyProbeKind = "verify-ota" | "verify-install";

export const DEFAULT_OTA_PROBE_TIMEOUT_MS = 12_000;
export const DEFAULT_INSTALL_PROBE_TIMEOUT_MS = 9_000;
export const DEFAULT_INSTALL_POST_LOAD_DELAY_MS = 150;

const WEBGL_PROBE_URL =
  "data:text/html;charset=utf-8," +
  encodeURIComponent(
    '<!doctype html><html><body style="margin:0;background:#0e0f14"><canvas id="c" width="16" height="16"></canvas><script>try{const c=document.getElementById("c");const gl=c.getContext("webgl2")||c.getContext("webgl");if(gl){gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);gl.finish();}}catch(e){}</script></body></html>',
  );

export interface EarlyProbeAppLike {
  setPath(name: "userData", value: string): void;
  whenReady(): Promise<void>;
  exit(code?: number): void;
}

export interface EarlyProbeWindowLike {
  isDestroyed(): boolean;
  destroy(): void;
  loadURL(url: string): Promise<void>;
  webContents: {
    once(event: "did-finish-load" | "did-fail-load", listener: () => void): unknown;
  };
}

export interface RunEarlyProbeDeps {
  app: EarlyProbeAppLike;
  createBrowserWindow?: (options: Record<string, unknown>) => EarlyProbeWindowLike;
  tmpdir?: string;
  pid?: number;
  fs?: Pick<typeof nodeFs, "rmSync">;
  otaTimeoutMs?: number;
  installTimeoutMs?: number;
  installPostLoadDelayMs?: number;
}

export function detectEarlyProbeFlag(argv: readonly string[]): EarlyProbeKind | null {
  if (argv.includes("--catcut-verify-ota")) return "verify-ota";
  if (argv.includes("--catcut-verify-install")) return "verify-install";
  return null;
}

function defaultCreateBrowserWindow(options: Record<string, unknown>): EarlyProbeWindowLike {
  // Lazy load so probe helpers remain importable under plain Node/Vitest.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const electron = require("electron") as typeof import("electron");
  return new electron.BrowserWindow(options as Electron.BrowserWindowConstructorOptions);
}

export function runEarlyProbe(kind: EarlyProbeKind, deps: RunEarlyProbeDeps): Promise<void> {
  const { app } = deps;
  const fs = deps.fs ?? nodeFs;

  return new Promise<void>((resolve) => {
    let finished = false;
    let watchdogTimer: ReturnType<typeof setTimeout> | null = null;
    let postLoadTimer: ReturnType<typeof setTimeout> | null = null;
    let probeWindow: EarlyProbeWindowLike | null = null;

    const finish = (): void => {
      if (finished) return;
      finished = true;
      if (watchdogTimer) {
        clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
      if (postLoadTimer) {
        clearTimeout(postLoadTimer);
        postLoadTimer = null;
      }
      if (probeWindow) {
        try {
          if (!probeWindow.isDestroyed()) {
            probeWindow.destroy();
          }
        } catch {
          // Ignore teardown errors during bounded probe exit.
        }
        probeWindow = null;
      }
      app.exit(0);
      resolve();
    };

    if (kind === "verify-ota") {
      watchdogTimer = setTimeout(finish, deps.otaTimeoutMs ?? DEFAULT_OTA_PROBE_TIMEOUT_MS);
      watchdogTimer.unref?.();
      const probeDir = path.join(
        deps.tmpdir ?? os.tmpdir(),
        `catcut-ota-probe-${deps.pid ?? process.pid}`,
      );
      try {
        app.setPath("userData", probeDir);
      } catch {
        // Proceed with probe even if setting temporary userData fails.
      }
      app
        .whenReady()
        .then(() => {
          try {
            fs.rmSync(probeDir, { recursive: true, force: true });
          } catch {
            // Best-effort temp directory cleanup.
          }
          finish();
        })
        .catch(finish);
      return;
    }

    watchdogTimer = setTimeout(finish, deps.installTimeoutMs ?? DEFAULT_INSTALL_PROBE_TIMEOUT_MS);
    watchdogTimer.unref?.();
    const createWindow = deps.createBrowserWindow ?? defaultCreateBrowserWindow;
    const postLoadDelayMs = deps.installPostLoadDelayMs ?? DEFAULT_INSTALL_POST_LOAD_DELAY_MS;

    app
      .whenReady()
      .then(() => {
        if (finished) return;
        try {
          const win = createWindow({
            width: 160,
            height: 120,
            show: false,
            skipTaskbar: true,
            backgroundColor: "#0e0f14",
            webPreferences: {
              contextIsolation: true,
              nodeIntegration: false,
              sandbox: true,
            },
          });
          probeWindow = win;
          win.webContents.once("did-finish-load", () => {
            if (finished) return;
            postLoadTimer = setTimeout(finish, postLoadDelayMs);
            postLoadTimer.unref?.();
          });
          win.webContents.once("did-fail-load", finish);
          win.loadURL(WEBGL_PROBE_URL).catch(finish);
        } catch {
          finish();
        }
      })
      .catch(finish);
  });
}
