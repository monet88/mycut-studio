import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "@playwright/test";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);

const ROOT = path.resolve(__dirname, "../..");
const RUNTIME_DIR = path.join(ROOT, "out", "runtime");

describe("Phase 0.1 scaffold & staged runtime", () => {
  it("pins root package.json toolchain, CJS mode, and canonical scripts", () => {
    const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")) as {
      name: string;
      version: string;
      private: boolean;
      type?: string;
      main: string;
      packageManager: string;
      scripts: Record<string, string>;
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };

    expect(pkg.name).toBe("catcut");
    expect(pkg.version).toBe("1.0.3");
    expect(pkg.private).toBe(true);
    expect(pkg.type).toBeUndefined();
    expect(pkg.main).toBe("out/main/index.js");
    expect(pkg.packageManager).toBe("pnpm@12.30.1");

    expect(pkg.scripts).toMatchObject({
      postinstall: "install-electron",
      "verify:electron": "node scripts/verify-electron.mjs",
      "native:fetch": "node scripts/native-fetch.mjs",
      dev: "node scripts/dev-launch.mjs",
      build: "node scripts/verify-electron.mjs && electron-vite build && node scripts/stage-runtime.mjs",
      typecheck: "tsc -p tsconfig.json --noEmit && tsc -p tsconfig.node.json --noEmit",
      test: "vitest run",
      "test:e2e": "playwright test",
    });

    expect(pkg.dependencies).toEqual({
      react: "19.3.1",
      "react-dom": "19.3.1",
      zod: "4.6.7",
    });
    expect(pkg.devDependencies).toEqual({
      "@playwright/test": "1.66.1",
      "@types/node": "24.19.5",
      "@types/react": "19.3.4",
      "@types/react-dom": "19.3.0",
      "@vitejs/plugin-react": "6.4.0",
      electron: "45.5.0",
      "electron-vite": "6.0.0",
      esbuild: "0.28.2",
      jsdom: "31.3.0",
      typescript: "6.0.3",
      vite: "8.4.5",
      vitest: "5.1.2",
    });
  });

  it("stages out/runtime with verbatim legacy UI, main, preload, backend, data, and resource dirs", () => {
    const runtimePkg = JSON.parse(readFileSync(path.join(RUNTIME_DIR, "package.json"), "utf8")) as {
      name: string;
      version: string;
      private: boolean;
      type?: string;
      main: string;
    };
    expect(runtimePkg).toEqual({
      name: "catcut",
      version: "1.0.3",
      private: true,
      main: "dist-electron/main.cjs",
    });
    expect(runtimePkg.type).toBeUndefined();

    // Verbatim UI index.html and legacy bundles
    expect(readFileSync(path.join(RUNTIME_DIR, "dist", "index.html"))).toEqual(
      readFileSync(path.join(ROOT, "catcut-clone", "dist", "index.html")),
    );
    expect(readFileSync(path.join(RUNTIME_DIR, "dist-electron", "main.cjs"))).toEqual(
      readFileSync(path.join(ROOT, "src", "main", "main.cjs")),
    );
    expect(readFileSync(path.join(RUNTIME_DIR, "dist-electron", "preload.cjs"))).toEqual(
      readFileSync(path.join(ROOT, "src", "preload", "preload.cjs")),
    );
    expect(readFileSync(path.join(RUNTIME_DIR, "dist-server", "server.cjs"))).toEqual(
      readFileSync(path.join(ROOT, "src", "backend", "server.cjs")),
    );

    // Sealed .dat catalogs staged in both locations expected by server.cjs
    for (const file of ["voices.dat", "preview_scripts.dat"]) {
      const src = readFileSync(path.join(ROOT, "extracted", "backend", "data", file));
      expect(readFileSync(path.join(RUNTIME_DIR, "dist-server", "data", file))).toEqual(src);
      expect(readFileSync(path.join(RUNTIME_DIR, "server", "data", file))).toEqual(src);
    }

    // Resource directories and Python wrappers
    expect(statSync(path.join(RUNTIME_DIR, "bin")).isDirectory()).toBe(true);
    expect(statSync(path.join(RUNTIME_DIR, "server")).isDirectory()).toBe(true);
    expect(statSync(path.join(RUNTIME_DIR, "scripts")).isDirectory()).toBe(true);
    expect(existsSync(path.join(RUNTIME_DIR, "scripts", "render_overlay_clip.py"))).toBe(true);
    expect(statSync(path.join(RUNTIME_DIR, "server", "packages")).isDirectory()).toBe(true);
  });

  it("boots staged backend and resolves voices.dat (3,647 voices) and preview_scripts.dat (12 languages)", async () => {
    const appDataDir = mkdtempSync(path.join(os.tmpdir(), "catcut-backend-test-"));
    writeFileSync(path.join(appDataDir, "server_config.json"), JSON.stringify({ telemetryEnabled: false }), "utf8");

    const port = await new Promise<number>((resolve, reject) => {
      const srv = net.createServer();
      srv.listen(0, "127.0.0.1", () => {
        const addr = srv.address();
        srv.close((err) => (err ? reject(err) : resolve(typeof addr === "object" && addr ? addr.port : 6590)));
      });
    });

    const token = "phase0-test-token";
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: "production",
      CATCUT_EMBEDDED: "1",
      APP_DATA_DIR: appDataDir,
      PORT: String(port),
      CATCUT_SESSION_TOKEN: token,
      R2_PUBLIC_DOMAIN: "off",
      VOICE_PREVIEWS_CDN_URL: "off",
    };
    delete env.TEST_RUNNER;

    const child = spawn(process.execPath, [path.join(RUNTIME_DIR, "dist-server", "server.cjs")], {
      cwd: RUNTIME_DIR,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Timed out waiting for staged backend")), 20_000);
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
          reject(new Error(`Staged backend exited early (${code}): ${logs}`));
        });
      });

      const headers = { "x-catcut-session": token };
      const voicesRes = await fetch(`http://127.0.0.1:${port}/api/tts/voices`, { headers });
      expect(voicesRes.status).toBe(200);
      const voicesJson = (await voicesRes.json()) as { voices: unknown[] };
      expect(voicesJson.voices).toHaveLength(3647);

      const poolsRes = await fetch(`http://127.0.0.1:${port}/api/cloned-voices/preview-pools`, { headers });
      expect(poolsRes.status).toBe(200);
      const poolsJson = (await poolsRes.json()) as { pools: Record<string, unknown> };
      expect(Object.keys(poolsJson.pools)).toHaveLength(12);
    } finally {
      child.kill();
      await new Promise<void>((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.once("exit", () => resolve());
        setTimeout(() => resolve(), 3000);
      });
      rmSync(appDataDir, { recursive: true, force: true });
    }
  });

  it("boots real Electron app via out/main/index.js, renders Dashboard, completes backend handshake, and exposes 4 preload globals / 21 members", async () => {
    const tempRoot = mkdtempSync(path.join(os.tmpdir(), "catcut-electron-test-"));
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
    let phase = "electron.launch";
    const electronApp = await electron.launch({
      executablePath: electronExecutable,
      args: [ROOT, "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-gpu-sandbox"],
      cwd: ROOT,
      env,
      timeout: 25_000,
    });

    try {
      phase = "waitForMainWindow";
      const deadline = Date.now() + 25_000;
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

      phase = "waitForLoadState";
      await mainWindow.waitForLoadState("domcontentloaded", { timeout: 15_000 });
      phase = "waitForRootMount";
      await mainWindow.waitForFunction(
        () => {
          const doc = (globalThis as unknown as { document?: { getElementById: (id: string) => { childElementCount: number } | null } }).document;
          const root = doc?.getElementById("root");
          return Boolean(root && root.childElementCount > 0);
        },
        undefined,
        { timeout: 15_000 },
      );
      phase = "evaluateSurface";

      const expectedMembers = [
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
      ];

      const surface = await mainWindow.evaluate(async (members) => {
        const globals = ["catcut", "catcutStudio", "foxStudio", "electronAPI"] as const;
        const win = globalThis as unknown as Record<string, Record<string, unknown> | undefined>;
        const exposedGlobals = globals.filter((g) => Boolean(win[g]));
        const missingByGlobal: Record<string, string[]> = {};
        for (const g of globals) {
          const obj = win[g] || {};
          missingByGlobal[g] = members.filter((m) => !(m in obj));
        }
        const appInfo = await (win.catcut as { getAppInfo: () => Promise<{ version: string; port: number }> }).getAppInfo();
        const appVersion = await (
          win.catcut as { getAppVersion: () => Promise<{ currentVersion: string; factoryVersion: string }> }
        ).getAppVersion();
        const projectsRes = await fetch("/api/projects");
        return {
          exposedGlobals,
          missingByGlobal,
          appInfo,
          appVersion,
          projectsStatus: projectsRes.status,
        };
      }, expectedMembers);

      expect(surface.exposedGlobals).toEqual(["catcut", "catcutStudio", "foxStudio", "electronAPI"]);
      for (const missing of Object.values(surface.missingByGlobal)) {
        expect(missing).toEqual([]);
      }
      expect(surface.appInfo.version).toBe("1.0.3");
      expect(surface.appVersion.currentVersion).toBe("1.0.3");
      expect(surface.appVersion.factoryVersion).toBe("1.0.3");
      expect(surface.appInfo.port).toBeGreaterThanOrEqual(6500);
      expect(surface.appInfo.port).toBeLessThanOrEqual(6599);
      expect(surface.projectsStatus).toBe(200);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`[phase=${phase}] ${msg}`);
    } finally {
      const proc = electronApp.process();
      const pid = proc?.pid;
      await Promise.race([electronApp.close().catch(() => {}), new Promise((r) => setTimeout(r, 10_000))]);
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
      try {
        rmSync(tempRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch {
        // best-effort temp cleanup on Windows
      }
    }
  }, 90_000);
});
