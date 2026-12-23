import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PRELOAD_GLOBALS } from "../../src/shared/contracts/ipc/channels";
import {
  PRELOAD_BRIDGE_MEMBERS,
  cleanupTempDir,
  closeElectronBounded,
  launchIsolatedElectron,
  waitForLoopbackWindow,
} from "../helpers/electron-test-utils";
import { startLegacyBackend } from "../helpers/legacy-backend-harness";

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
      dependencies?: Record<string, string>;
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

    expect(pkg.dependencies).toBeUndefined();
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
      react: "19.3.1",
      "react-dom": "19.3.1",
      typescript: "6.0.3",
      vite: "8.4.5",
      vitest: "5.1.2",
      zod: "4.6.7",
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

    // Resource directories, FFmpeg binaries, and Python wrappers
    const ffmpegExe = path.join(RUNTIME_DIR, "bin", "ffmpeg.exe");
    const ffprobeExe = path.join(RUNTIME_DIR, "bin", "ffprobe.exe");
    expect(statSync(path.join(RUNTIME_DIR, "bin")).isDirectory()).toBe(true);
    expect(existsSync(ffmpegExe)).toBe(true);
    expect(existsSync(ffprobeExe)).toBe(true);
    expect(execFileSync(ffmpegExe, ["-version"], { encoding: "utf8" })).toContain("ffmpeg version");
    expect(execFileSync(ffprobeExe, ["-version"], { encoding: "utf8" })).toContain("ffprobe version");

    expect(statSync(path.join(RUNTIME_DIR, "server")).isDirectory()).toBe(true);
    expect(statSync(path.join(RUNTIME_DIR, "scripts")).isDirectory()).toBe(true);
    expect(existsSync(path.join(RUNTIME_DIR, "scripts", "render_overlay_clip.py"))).toBe(true);
    for (const py of [
      "batch_audio8_tts.py",
      "batch_edge_tts.py",
      "batch_vieneu_tts.py",
      "batch_zero_tts.py",
      "denoise_audio.py",
    ]) {
      expect(existsSync(path.join(RUNTIME_DIR, "server", "utils", py))).toBe(true);
    }
    expect(statSync(path.join(RUNTIME_DIR, "server", "packages")).isDirectory()).toBe(true);
  });

  it("boots staged backend and resolves voices.dat (3,647 voices), preview_scripts.dat (12 languages), and staged runtime endpoints", async () => {
    const backend = await startLegacyBackend();
    try {
      const voicesRes = await backend.fetchApi("/api/tts/voices");
      expect(voicesRes.status).toBe(200);
      const voicesJson = (await voicesRes.json()) as { voices: unknown[] };
      expect(voicesJson.voices).toHaveLength(3647);

      const poolsRes = await backend.fetchApi("/api/cloned-voices/preview-pools");
      expect(poolsRes.status).toBe(200);
      const poolsJson = (await poolsRes.json()) as { pools: Record<string, unknown> };
      expect(Object.keys(poolsJson.pools)).toHaveLength(12);

      const pathsRes = await backend.fetchApi("/api/system/paths");
      expect(pathsRes.status).toBe(200);

      const enginesRes = await backend.fetchApi("/api/voice-studio/engines");
      expect(enginesRes.status).toBe(200);
      const enginesJson = (await enginesRes.json()) as { engines: unknown[] };
      expect(Array.isArray(enginesJson.engines)).toBe(true);

      const diagRes = await backend.fetchApi("/api/system/diagnostic-info");
      expect(diagRes.status).toBe(200);
      const diagJson = (await diagRes.json()) as { encoder?: { name?: string } };
      expect(diagJson.encoder?.name).toBeTruthy();
    } finally {
      await backend.stop();
    }
  });

  it("boots real Electron app via out/main/index.js, renders Dashboard, completes backend handshake, and exposes 4 preload globals / 21 members", async () => {
    let phase = "electron.launch";
    const { electronApp, tempRoot } = await launchIsolatedElectron(ROOT, {
      prefix: "catcut-electron-test-",
      timeout: 25_000,
    });

    try {
      phase = "waitForMainWindow";
      const mainWindow = await waitForLoopbackWindow(electronApp, 25_000);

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

      const surface = await mainWindow.evaluate(
        async ({ globals, members }) => {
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
        },
        { globals: [...PRELOAD_GLOBALS], members: [...PRELOAD_BRIDGE_MEMBERS] },
      );

      expect(surface.exposedGlobals).toEqual([...PRELOAD_GLOBALS]);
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
      await closeElectronBounded(electronApp, 10_000);
      cleanupTempDir(tempRoot);
    }
  }, 90_000);
});
