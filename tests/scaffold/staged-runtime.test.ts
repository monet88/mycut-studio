import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { startLegacyBackend } from "../helpers/legacy-backend-harness";
// @ts-expect-error TS7016: untyped .mjs script
import { cleanDirResilient as cleanDirResilientUntyped } from "../../scripts/stage-runtime.mjs";

const cleanDirResilient = cleanDirResilientUntyped as (
  dirPath: string,
  options?: {
    fsDeps?: {
      existsSync: (p: string) => boolean;
      readdirSync: (p: string) => string[];
      renameSync: (oldPath: string, newPath: string) => void;
      rmSync: (p: string, opts?: Record<string, unknown>) => void;
    };
    sleepMs?: (ms: number) => void;
    maxRenameAttempts?: number;
    baseDelayMs?: number;
    pid?: number;
    now?: () => number;
  },
) => { renamedTo: string | null };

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
      build: "node scripts/verify-electron.mjs && electron-vite build && node scripts/build-backend.mjs && node scripts/stage-runtime.mjs",
      package: "pnpm build && node scripts/package-win.mjs",
      typecheck: "tsc -p tsconfig.json --noEmit && tsc -p tsconfig.node.json --noEmit && tsc -p tsconfig.renderer-tests.json --noEmit",
      lint: "oxlint --deny-warnings src tests scripts && node scripts/check-invariants.mjs",
      test: "vitest run",
      "test:packaged": "vitest run --config vitest.packaged.config.mts",
      "test:e2e": "playwright test --project=unpackaged",
      "test:e2e:packaged": "playwright test --project=packaged",
      verify: "pnpm lint && pnpm typecheck && pnpm build && pnpm test && pnpm test:e2e",
      "verify:packaged": "pnpm run package && pnpm run test:packaged && pnpm run test:e2e:packaged",
    });

    expect(pkg.dependencies).toBeUndefined();
    expect(pkg.devDependencies).toEqual({
      "@electron/asar": "3.4.1",
      "@electron/fuses": "2.1.3",
      "@playwright/test": "1.66.1",
      "@types/express": "4.17.25",
      "@types/node": "24.19.5",
      "@types/react": "19.3.4",
      "@types/react-dom": "19.3.0",
      "@vitejs/plugin-react": "6.4.0",
      electron: "45.5.0",
      "electron-builder": "26.18.0",
      "electron-vite": "6.0.0",
      esbuild: "0.28.2",
      express: "4.22.3",
      jsdom: "31.3.0",
      oxlint: "1.99.0",
      react: "19.3.1",
      "react-dom": "19.3.1",
      typescript: "6.0.3",
      vite: "8.4.5",
      vitest: "5.1.2",
      zod: "4.6.7",
    });
  });

  it("builds TS main/preload bundles and stages out/runtime backend, UI, data, and resource dirs", () => {
    const mainBundlePath = path.join(ROOT, "out", "main", "index.js");
    const preloadBundlePath = path.join(ROOT, "out", "preload", "index.js");
    expect(existsSync(mainBundlePath)).toBe(true);
    expect(existsSync(preloadBundlePath)).toBe(true);

    const mainBundle = readFileSync(mainBundlePath, "utf8");
    expect(mainBundle).not.toContain("main.cjs");
    expect(mainBundle).not.toContain("preload.cjs");
    expect(mainBundle).not.toContain("process.chdir");

    const runtimePkg = JSON.parse(readFileSync(path.join(RUNTIME_DIR, "package.json"), "utf8")) as {
      name: string;
      version: string;
      private: boolean;
      type?: string;
      main?: string;
    };
    expect(runtimePkg).toEqual({
      name: "catcut",
      version: "1.0.3",
      private: true,
    });
    expect(runtimePkg.type).toBeUndefined();
    expect(runtimePkg.main).toBeUndefined();

    // Verbatim legacy UI index.html, staged v2 ui-next/index.html (without duplicated public assets), and backend bundle.
    expect(readFileSync(path.join(RUNTIME_DIR, "dist", "index.html"))).toEqual(
      readFileSync(path.join(ROOT, "catcut-clone", "dist", "index.html")),
    );
    const uiNextDir = path.join(RUNTIME_DIR, "ui-next");
    expect(readFileSync(path.join(uiNextDir, "index.html"))).toEqual(
      readFileSync(path.join(ROOT, "out", "renderer", "index.html")),
    );
    const v2AssetsDir = path.join(uiNextDir, "v2-assets");
    expect(statSync(v2AssetsDir).isDirectory()).toBe(true);
    const v2AssetFiles = readdirSync(v2AssetsDir);
    expect(v2AssetFiles.some((name) => /^boot-[a-f0-9]+\.js$/i.test(name))).toBe(true);
    for (const sharedAsset of [
      "fonts/inter-latin.woff2",
      "fonts/inter-vi.woff2",
      "catcut-logo.png",
      "catcut-white.svg",
      "favicon.ico",
      "favicon.png",
    ]) {
      expect(existsSync(path.join(uiNextDir, sharedAsset)), `Unexpected duplicate in ui-next: ${sharedAsset}`).toBe(
        false,
      );
    }
    expect(existsSync(path.join(RUNTIME_DIR, "dist-electron"))).toBe(false);
    expect(readFileSync(path.join(RUNTIME_DIR, "dist-server", "server.cjs"))).toEqual(
      readFileSync(path.join(ROOT, "out", "backend", "server.cjs")),
    );
    expect(readFileSync(path.join(RUNTIME_DIR, "dist-server", "legacy-server.cjs"))).toEqual(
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

  it("cleans runtime dir via rename-aside fallback when Windows throws transient EPERM on rmSync", () => {
    const parent = path.join(ROOT, "out");
    const target = path.join(parent, "runtime");
    const staleLeftover = ".runtime-stale-old-1";
    const expectedStale = path.join(parent, ".runtime-stale-999-123456-1");
    let targetPresent = true;
    const removed: string[] = [];
    const renamed: Array<[string, string]> = [];
    const slept: number[] = [];

    const fsDeps = {
      existsSync: (p: string) => (p === parent ? true : p === target ? targetPresent : false),
      readdirSync: (p: string) => (p === parent ? ["runtime", staleLeftover, "main"] : []),
      renameSync: (oldPath: string, newPath: string) => {
        renamed.push([oldPath, newPath]);
        if (oldPath === target) targetPresent = false;
      },
      rmSync: (p: string) => {
        removed.push(p);
        if (p === target || p === expectedStale) {
          const err = new Error(`EPERM: ${p}`) as NodeJS.ErrnoException;
          err.code = "EPERM";
          throw err;
        }
      },
    };

    const result = cleanDirResilient(target, {
      fsDeps,
      sleepMs: (ms) => slept.push(ms),
      pid: 999,
      now: () => 123456,
    });

    expect(result.renamedTo).toBe(expectedStale);
    expect(targetPresent).toBe(false);
    expect(renamed).toEqual([[target, expectedStale]]);
    expect(removed).toContain(path.join(parent, staleLeftover));
    expect(removed).toContain(target);
    expect(removed).toContain(expectedStale);
    expect(slept).toEqual([]);
  });

  it("rethrows non-transient errors from cleanDirResilient without renaming", () => {
    const renameSync = vi.fn();
    const target = path.join(ROOT, "out", "runtime");
    const fsDeps = {
      existsSync: () => true,
      readdirSync: () => [],
      renameSync,
      rmSync: () => {
        const err = new Error("EACCES") as NodeJS.ErrnoException;
        err.code = "EACCES";
        throw err;
      },
    };

    expect(() => cleanDirResilient(target, { fsDeps })).toThrow("EACCES");
    expect(renameSync).not.toHaveBeenCalled();
  });
});
