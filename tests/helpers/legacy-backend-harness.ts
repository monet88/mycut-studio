import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../..");
const RUNTIME_DIR = path.join(ROOT, "out", "runtime");
const GUARD_PATH = path.join(ROOT, "tests", "helpers", "network-guard.cjs");

export interface OutboundAttempt {
  timestamp: string;
  kind: string;
  method: string;
  url: string;
  hostname: string;
}

export interface LegacyBackendHandle {
  port: number;
  baseUrl: string;
  token: string;
  appDataDir: string;
  tempRoot: string;
  fetchApi: (reqPath: string, init?: RequestInit) => Promise<Response>;
  fetchRaw: (reqPath: string, init?: RequestInit) => Promise<Response>;
  getOutboundAttempts: () => OutboundAttempt[];
  stop: () => Promise<void>;
}

async function getFreeLoopbackPort(): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close((err) => {
        if (err) return reject(err);
        if (typeof addr === "object" && addr) return resolve(addr.port);
        reject(new Error("Failed to allocate ephemeral loopback port"));
      });
    });
  });
}

async function waitForPortReleased(port: number, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const free = await new Promise<boolean>((resolve) => {
      const srv = net.createServer();
      srv.once("error", () => resolve(false));
      srv.listen(port, "127.0.0.1", () => {
        srv.close(() => resolve(true));
      });
    });
    if (free) return;
    await new Promise((r) => setTimeout(r, 50));
  }
}

async function killProcessTree(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return;
  if (process.platform === "win32" && child.pid) {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill("SIGKILL");
  }
  await new Promise<void>((resolve) => {
    if (child.exitCode !== null) return resolve();
    const timer = setTimeout(resolve, 3000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

export async function startLegacyBackend(): Promise<LegacyBackendHandle> {
  const tempRoot = mkdtempSync(path.join(os.tmpdir(), "catcut-legacy-harness-"));
  const localAppData = path.join(tempRoot, "LocalAppData");
  const appData = path.join(tempRoot, "Roaming");
  const appDataDir = path.join(tempRoot, "AppData");
  const electronUserData = path.join(tempRoot, "ElectronUserData");
  const guardLogPath = path.join(tempRoot, "outbound-network.jsonl");

  mkdirSync(localAppData, { recursive: true });
  mkdirSync(appData, { recursive: true });
  mkdirSync(appDataDir, { recursive: true });
  mkdirSync(electronUserData, { recursive: true });

  writeFileSync(path.join(appDataDir, "server_config.json"), JSON.stringify({ telemetryEnabled: false }), "utf8");

  const port = await getFreeLoopbackPort();
  const token = randomBytes(32).toString("hex");
  const baseUrl = `http://127.0.0.1:${port}`;

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    LOCALAPPDATA: localAppData,
    APPDATA: appData,
    APP_DATA_DIR: appDataDir,
    ELECTRON_USER_DATA: electronUserData,
    NODE_ENV: "production",
    CATCUT_EMBEDDED: "1",
    R2_PUBLIC_DOMAIN: "off",
    VOICE_PREVIEWS_CDN_URL: "off",
    CATCUT_UPDATE_URL: "http://127.0.0.1:0/disabled",
    RESOURCES_DIR: RUNTIME_DIR,
    CATCUT_ACTIVE_DIST: path.join(RUNTIME_DIR, "dist"),
    CATCUT_SESSION_TOKEN: token,
    PORT: String(port),
    CATCUT_NETWORK_GUARD_LOG: guardLogPath,
    NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require "${GUARD_PATH.replace(/\\/g, "/")}"`].filter(Boolean).join(" "),
  };
  delete env.TEST_RUNNER;
  delete env.ELECTRON_RUN_AS_NODE;

  const child = spawn(process.execPath, [path.join(ROOT, "src", "backend", "server.cjs")], {
    cwd: RUNTIME_DIR,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for legacy backend on ${baseUrl}`)), 20_000);
      let logs = "";
      const onData = (chunk: Buffer) => {
        logs += chunk.toString();
        if (logs.includes("CatCut Server running directly on")) {
          clearTimeout(timer);
          resolve();
        }
      };
      child.stdout.on("data", onData);
      child.stderr.on("data", onData);
      child.once("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`Legacy backend exited early (${code}): ${logs}`));
      });
    });
  } catch (err) {
    await killProcessTree(child);
    rmSync(tempRoot, { recursive: true, force: true });
    throw err;
  }

  return {
    port,
    baseUrl,
    token,
    appDataDir,
    tempRoot,
    fetchApi(reqPath: string, init?: RequestInit) {
      const headers = new Headers(init?.headers);
      headers.set("x-catcut-session", token);
      return fetch(`${baseUrl}${reqPath}`, { ...init, headers });
    },
    fetchRaw(reqPath: string, init?: RequestInit) {
      return fetch(`${baseUrl}${reqPath}`, init);
    },
    getOutboundAttempts(): OutboundAttempt[] {
      if (!existsSync(guardLogPath)) return [];
      return readFileSync(guardLogPath, "utf8")
        .split(/\r?\n/)
        .filter((line) => line.trim().length > 0)
        .map((line) => JSON.parse(line) as OutboundAttempt);
    },
    async stop() {
      await killProcessTree(child);
      await waitForPortReleased(port);
      rmSync(tempRoot, { recursive: true, force: true });
    },
  };
}
