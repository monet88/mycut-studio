import { type ChildProcess, execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { _electron as electron, type ElectronApplication, type Page } from "@playwright/test";

const require = createRequire(path.resolve("package.json"));

export const PRELOAD_BRIDGE_MEMBERS = [
  "isElectron",
  "getPathForFile",
  "getAppInfo",
  "openFileDialog",
  "openFolderDialog",
  "showItemInFolder",
  "openExternal",
  "clearAppCache",
  "getAppCacheInfo",
  "getAppVersion",
  "checkForUpdates",
  "startHotUpdate",
  "relaunchApp",
  "markBootVerified",
  "notifyUiReady",
  "onUpdateProgress",
  "minimize",
  "maximize",
  "close",
  "isMaximized",
  "onMaximizedChange",
] as const;

export function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  return (
    normalized === "127.0.0.1" ||
    normalized === "localhost" ||
    normalized === "::1" ||
    normalized === "::ffff:127.0.0.1"
  );
}

export async function isPortFree(port: number): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.listen(port, "127.0.0.1", () => {
      srv.close(() => resolve(true));
    });
  });
}

export async function waitForPortReleased(port: number, timeoutMs = 5_000, pollMs = 50): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isPortFree(port)) return true;
    await new Promise((r) => setTimeout(r, pollMs));
  }
  return false;
}

export async function killProcessTree(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return;
  if (process.platform === "win32" && child.pid) {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill("SIGKILL");
  }
  await new Promise<void>((resolve) => {
    if (child.exitCode !== null) return resolve();
    const timer = setTimeout(resolve, 3_000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

export interface IsolatedElectronHandle {
  electronApp: ElectronApplication;
  tempRoot: string;
  userDataDir: string;
  getStdioLogs: () => string;
}

export async function launchIsolatedElectron(
  entryDir: string,
  options: { prefix?: string; timeout?: number } = {},
): Promise<IsolatedElectronHandle> {
  const tempRoot = mkdtempSync(path.join(os.tmpdir(), options.prefix ?? "catcut-electron-test-"));
  const localAppData = path.join(tempRoot, "LocalAppData");
  const appData = path.join(tempRoot, "Roaming");
  const userDataDir = path.join(localAppData, "CatCut", "User Data");
  mkdirSync(userDataDir, { recursive: true });
  mkdirSync(appData, { recursive: true });
  writeFileSync(path.join(userDataDir, "server_config.json"), JSON.stringify({ telemetryEnabled: false }), "utf8");

  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined) env[k] = v;
  }
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.TEST_RUNNER;
  env.LOCALAPPDATA = localAppData;
  env.APPDATA = appData;
  env.R2_PUBLIC_DOMAIN = "off";
  env.VOICE_PREVIEWS_CDN_URL = "off";
  env.CATCUT_UPDATE_URL = "http://127.0.0.1:0/disabled";
  env.NODE_ENV = "production";

  const electronExecutable = require("electron") as string;
  const electronApp = await electron.launch({
    executablePath: electronExecutable,
    args: [entryDir, "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-gpu-sandbox"],
    cwd: entryDir,
    env,
    ...(options.timeout ? { timeout: options.timeout } : {}),
  });

  const stdioChunks: string[] = [];
  const appendLog = (label: string, chunk: Buffer) => {
    stdioChunks.push(`[${label}] ${chunk.toString()}`);
    if (stdioChunks.length > 200) stdioChunks.shift();
  };
  const proc = electronApp.process();
  proc?.stdout?.on("data", (chunk: Buffer) => appendLog("stdout", chunk));
  proc?.stderr?.on("data", (chunk: Buffer) => appendLog("stderr", chunk));

  return {
    electronApp,
    tempRoot,
    userDataDir,
    getStdioLogs: () => stdioChunks.join(""),
  };
}

export async function waitForLoopbackWindow(electronApp: ElectronApplication, timeoutMs = 25_000): Promise<Page> {
  const deadline = Date.now() + timeoutMs;
  let mainWindow = electronApp.windows().find((w) => /^http:\/\/127\.0\.0\.1:\d+\//.test(w.url()));
  while (!mainWindow && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 200));
    mainWindow = electronApp.windows().find((w) => /^http:\/\/127\.0\.0\.1:\d+\//.test(w.url()));
  }
  if (!mainWindow) {
    throw new Error(
      `Timed out waiting for loopback window. Open windows: ${electronApp
        .windows()
        .map((w) => w.url())
        .join(", ")}`,
    );
  }
  return mainWindow;
}

export async function closeElectronBounded(
  electronApp: ElectronApplication,
  timeoutMs = 10_000,
  options: { strict?: boolean } = {},
): Promise<void> {
  const strict = options.strict ?? true;
  const proc = electronApp.process();
  const pid = proc?.pid;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closeError: Error | undefined;

  try {
    const outcome = await Promise.race([
      electronApp.close().then(
        () => ({ kind: "closed" as const }),
        (err: unknown) => ({
          kind: "error" as const,
          err: err instanceof Error ? err : new Error(String(err)),
        }),
      ),
      new Promise<{ kind: "timeout" }>((resolve) => {
        timer = setTimeout(() => resolve({ kind: "timeout" }), timeoutMs);
      }),
    ]);

    if (outcome.kind === "timeout") {
      closeError = new Error(`electronApp.close() timed out after ${timeoutMs}ms`);
    } else if (outcome.kind === "error") {
      closeError = outcome.err;
    }
  } finally {
    if (timer) clearTimeout(timer);
    if (pid && proc?.exitCode === null) {
      try {
        if (process.platform === "win32") {
          execFileSync("taskkill", ["/F", "/T", "/PID", String(pid)], { stdio: "ignore" });
        } else {
          process.kill(pid, "SIGKILL");
        }
      } catch {
        // already exited
      }
    }
  }

  if (strict && closeError) {
    throw closeError;
  }
}

export function cleanupTempDir(tempRoot: string): void {
  try {
    rmSync(tempRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    // best-effort temp cleanup on Windows
  }
}
