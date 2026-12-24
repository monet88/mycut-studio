import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { listPackage } from "@electron/asar";
import { FuseState, FuseV1Options, getCurrentFuseWire } from "@electron/fuses";
import { describe, expect, it } from "vitest";
import { UpdateManifestSchema } from "../../src/shared/contracts";
import { cleanupTempDir } from "../helpers/electron-test-utils";

const ROOT = path.resolve(__dirname, "../..");
const RELEASE_DIR = path.join(ROOT, "release");
const UNPACKED_DIR = path.join(RELEASE_DIR, "win-unpacked");
const PACKAGED_EXE = path.join(UNPACKED_DIR, "MyCut.exe");
const RESOURCES_DIR = path.join(UNPACKED_DIR, "resources");
const ASAR_PATH = path.join(RESOURCES_DIR, "app.asar");
const ELECTRON_DIST_EXE = path.join(ROOT, "node_modules", "electron", "dist", "electron.exe");

const REQUIRED_FFMPEG_FILES = [
  "ffmpeg.exe",
  "ffprobe.exe",
  "avcodec-62.dll",
  "avdevice-62.dll",
  "avfilter-11.dll",
  "avformat-62.dll",
  "avutil-60.dll",
  "swresample-6.dll",
  "swscale-9.dll",
  "FFMPEG-LICENSE.txt",
];

const REQUIRED_PY_WRAPPERS = [
  "batch_audio8_tts.py",
  "batch_edge_tts.py",
  "batch_vieneu_tts.py",
  "batch_zero_tts.py",
  "denoise_audio.py",
];

const REQUIRED_ASAR_ENTRIES = [
  "package.json",
  "out/main/index.js",
  "out/preload/index.js",
  "backend/server.cjs",
  "backend/data/voices.dat",
  "backend/data/preview_scripts.dat",
  "ui/fonts/Montserrat.ttf",
  "ui/fonts/inter-latin.woff2",
  "ui/catcut-logo.png",
  "ui/sfx/success_sfx.mp3",
  "ui-next/index.html",
];

const EXCLUDED_PACKAGED_ASAR_ENTRIES = [
  "backend/legacy-server.cjs",
  "ui/index.html",
];

const MAX_PACKAGED_ASAR_BYTES = 10 * 1024 * 1024;

const REQUIRED_UI_NEXT_JS_PREFIXES = [
  "index-",
  "boot-",
  "SettingsModal-",
  "VoiceStudioWorkspace-",
  "VoiceModelsTab-",
  "FootageFinderWorkspace-",
  "EditorShell-",
  "ExportModalShell-",
  "CatalogShell-",
  "AudioCatalogPanel-",
  "FiltersCatalogPanel-",
  "StickersCatalogPanel-",
  "TextPresetsPanel-",
  "TransitionsCatalogPanel-",
  "VideoEffectsCatalogPanel-",
];

const REQUIRED_UI_NEXT_CSS_PREFIXES = [
  "index-",
  "VoiceStudioWorkspace-",
  "settings-",
  "FootageFinderWorkspace-",
  "EditorShell-",
  "CatalogShell-",
];

const REQUIRED_ANIMATION_PREVIEW_PREFIXES = ["in-", "out-", "combo-"];

function normalizeAsarEntry(entry: string): string {
  return entry.replace(/\\/g, "/").replace(/^\/+/, "");
}

describe("Packaged Windows artifacts (ADR 0004)", () => {
  it("produces win-unpacked/MyCut.exe, NSIS per-user setup, x64 zip, SHA256SUMS.txt, and version.json", () => {
    expect(existsSync(PACKAGED_EXE)).toBe(true);
    expect(statSync(PACKAGED_EXE).isFile()).toBe(true);
    expect(existsSync(ASAR_PATH)).toBe(true);

    const setupName = "MyCut-Setup-1.0.3.exe";
    const setupPath = path.join(RELEASE_DIR, setupName);
    expect(existsSync(setupPath), `Missing NSIS installer: ${setupPath}`).toBe(true);
    expect(statSync(setupPath).size).toBeGreaterThan(1_000_000);

    const zipName = "MyCut-1.0.3-win.zip";
    const zipPath = path.join(RELEASE_DIR, zipName);
    expect(existsSync(zipPath), `Missing x64 zip: ${zipPath}`).toBe(true);
    expect(statSync(zipPath).size).toBeGreaterThan(1_000_000);

    const sha256File = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");
    const setupSha = sha256File(setupPath);
    const zipSha = sha256File(zipPath);

    const sumsPath = path.join(RELEASE_DIR, "SHA256SUMS.txt");
    expect(existsSync(sumsPath)).toBe(true);
    const sumsLines = readFileSync(sumsPath, "utf8").trim().split(/\r?\n/);
    expect(sumsLines).toContain(`${setupSha}  ${setupName}`);
    expect(sumsLines).toContain(`${zipSha}  ${zipName}`);

    const versionJsonPath = path.join(RELEASE_DIR, "version.json");
    expect(existsSync(versionJsonPath)).toBe(true);
    const manifest = UpdateManifestSchema.parse(JSON.parse(readFileSync(versionJsonPath, "utf8")));
    expect(manifest.version).toBe("1.0.3");
    expect(manifest.sha256).toBe(zipSha);
    expect(manifest.bundleSize).toBe(statSync(zipPath).size);
    expect(manifest.installerSha256).toBe(setupSha);
    expect(manifest.installerSize).toBe(statSync(setupPath).size);
  });

  it("flips all 7 ADR 0004 fuses on MyCut.exe without mutating node_modules/electron/dist", async () => {
    const wire = await getCurrentFuseWire(PACKAGED_EXE);
    expect(wire[FuseV1Options.RunAsNode]).toBe(FuseState.DISABLE);
    expect(wire[FuseV1Options.EnableCookieEncryption]).toBe(FuseState.DISABLE);
    expect(wire[FuseV1Options.EnableNodeOptionsEnvironmentVariable]).toBe(FuseState.DISABLE);
    expect(wire[FuseV1Options.EnableNodeCliInspectArguments]).toBe(FuseState.ENABLE);
    expect(wire[FuseV1Options.EnableEmbeddedAsarIntegrityValidation]).toBe(FuseState.ENABLE);
    expect(wire[FuseV1Options.OnlyLoadAppFromAsar]).toBe(FuseState.ENABLE);
    expect(wire[FuseV1Options.GrantFileProtocolExtraPrivileges]).toBe(FuseState.DISABLE);

    const distWire = await getCurrentFuseWire(ELECTRON_DIST_EXE);
    expect(distWire[FuseV1Options.RunAsNode]).toBe(FuseState.ENABLE);
  });

  it("packs lean app.asar with zero node_modules, zero legacy bundles, and all required runtime/V2 files", () => {
    expect(statSync(ASAR_PATH).size).toBeLessThanOrEqual(MAX_PACKAGED_ASAR_BYTES);
    const entries = listPackage(ASAR_PATH, { isPack: false }).map(normalizeAsarEntry);
    const nodeModulesEntries = entries.filter((entry) => /(^|\/)node_modules(\/|$)/.test(entry));
    expect(nodeModulesEntries).toEqual([]);
    const legacyUiBundleEntries = entries.filter(
      (entry) => /^ui\/assets\/[^/]+\.(?:js|css)$/i.test(entry) || entry.endsWith(".map"),
    );
    expect(legacyUiBundleEntries).toEqual([]);

    const entrySet = new Set(entries);
    for (const forbidden of EXCLUDED_PACKAGED_ASAR_ENTRIES) {
      expect(entrySet.has(forbidden), `Unexpected legacy ASAR entry: ${forbidden}`).toBe(false);
    }
    for (const required of REQUIRED_ASAR_ENTRIES) {
      expect(entrySet.has(required), `Missing ASAR entry: ${required}`).toBe(true);
    }
    for (const sharedAsset of [
      "ui-next/fonts/inter-latin.woff2",
      "ui-next/fonts/inter-vi.woff2",
      "ui-next/catcut-logo.png",
      "ui-next/catcut-white.svg",
      "ui-next/favicon.ico",
      "ui-next/favicon.png",
    ]) {
      expect(entrySet.has(sharedAsset), `Unexpected duplicate ASAR entry: ${sharedAsset}`).toBe(false);
    }

    const stagedAssetsDir = path.join(ROOT, "out", "runtime", "ui-next", "v2-assets");
    expect(existsSync(stagedAssetsDir), `Missing staged directory: ${stagedAssetsDir}`).toBe(true);
    const stagedFiles = readdirSync(stagedAssetsDir);
    const asarV2Files = entries
      .filter((entry) => /^ui-next\/v2-assets\/[^/]+$/.test(entry))
      .map((entry) => entry.slice("ui-next/v2-assets/".length));

    expect([...asarV2Files].sort()).toEqual([...stagedFiles].sort());

    for (const prefix of REQUIRED_UI_NEXT_JS_PREFIXES) {
      expect(
        stagedFiles.filter((file) => file.startsWith(prefix) && file.endsWith(".js")).length,
        `Expected exactly one staged JS chunk matching ${prefix}*.js in out/runtime/ui-next/v2-assets`,
      ).toBe(1);
      expect(
        asarV2Files.filter((file) => file.startsWith(prefix) && file.endsWith(".js")).length,
        `Expected exactly one packed JS chunk matching ${prefix}*.js in app.asar/ui-next/v2-assets`,
      ).toBe(1);
    }
    for (const prefix of REQUIRED_UI_NEXT_CSS_PREFIXES) {
      expect(
        stagedFiles.filter((file) => file.startsWith(prefix) && file.endsWith(".css")).length,
        `Expected exactly one staged CSS chunk matching ${prefix}*.css in out/runtime/ui-next/v2-assets`,
      ).toBe(1);
      expect(
        asarV2Files.filter((file) => file.startsWith(prefix) && file.endsWith(".css")).length,
        `Expected exactly one packed CSS chunk matching ${prefix}*.css in app.asar/ui-next/v2-assets`,
      ).toBe(1);
    }

    const stagedWebps = stagedFiles.filter((file) => file.endsWith(".webp"));
    const asarWebps = asarV2Files.filter((file) => file.endsWith(".webp"));
    expect(stagedWebps.length).toBeGreaterThanOrEqual(40);
    expect(asarWebps.length).toBe(stagedWebps.length);

    for (const prefix of REQUIRED_ANIMATION_PREVIEW_PREFIXES) {
      expect(
        stagedFiles.filter((file) => file.startsWith(prefix) && file.endsWith(".jpg")).length,
        `Expected animation preview ${prefix}*.jpg in out/runtime/ui-next/v2-assets`,
      ).toBe(1);
      expect(
        asarV2Files.filter((file) => file.startsWith(prefix) && file.endsWith(".jpg")).length,
        `Expected animation preview ${prefix}*.jpg in app.asar/ui-next/v2-assets`,
      ).toBe(1);
    }
  });

  it("stages complete extraResources under resources/{bin,server,scripts}", () => {
    for (const file of REQUIRED_FFMPEG_FILES) {
      expect(existsSync(path.join(RESOURCES_DIR, "bin", file)), `Missing bin/${file}`).toBe(true);
    }
    for (const wrapper of REQUIRED_PY_WRAPPERS) {
      expect(existsSync(path.join(RESOURCES_DIR, "server", "utils", wrapper)), `Missing server/utils/${wrapper}`).toBe(
        true,
      );
    }
    expect(statSync(path.join(RESOURCES_DIR, "server", "packages")).isDirectory()).toBe(true);
    for (const dat of ["voices.dat", "preview_scripts.dat"]) {
      const src = readFileSync(path.join(ROOT, "extracted", "backend", "data", dat));
      expect(readFileSync(path.join(RESOURCES_DIR, "server", "data", dat))).toEqual(src);
    }
    expect(existsSync(path.join(ROOT, "out", "runtime", "scripts", "render_overlay_clip.py"))).toBe(true);
    expect(existsSync(path.join(ROOT, "out", "runtime", "scripts", "_render_overlay_clip_core.pyd"))).toBe(true);
    expect(existsSync(path.join(RESOURCES_DIR, "scripts", "render_overlay_clip.py"))).toBe(true);
    expect(existsSync(path.join(RESOURCES_DIR, "scripts", "_render_overlay_clip_core.pyd"))).toBe(true);

    const findPyCache = (dir: string, out: string[] = []): string[] => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.name === "__pycache__" || entry.name.endsWith(".pyc")) out.push(full);
        else if (entry.isDirectory()) findPyCache(full, out);
      }
      return out;
    };
    expect(findPyCache(path.join(RESOURCES_DIR, "server"))).toEqual([]);
    expect(findPyCache(path.join(RESOURCES_DIR, "scripts"))).toEqual([]);
  });

  it("blocks ELECTRON_RUN_AS_NODE=1 and runs --catcut-verify-ota cleanly", async () => {
    const tempRoot = mkdtempSync(path.join(os.tmpdir(), "catcut-pkg-runasnode-"));
    const localAppData = path.join(tempRoot, "LocalAppData");
    const appData = path.join(tempRoot, "Roaming");
    mkdirSync(localAppData, { recursive: true });
    mkdirSync(appData, { recursive: true });

    const env: NodeJS.ProcessEnv = { ...process.env };
    env.ELECTRON_RUN_AS_NODE = "1";
    env.LOCALAPPDATA = localAppData;
    env.APPDATA = appData;
    delete env.TEST_RUNNER;
    delete env.CATCUT_UPDATE_URL;

    let childPid: number | undefined;
    try {
      const result = await new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
        const child = spawn(
          PACKAGED_EXE,
          ["-e", "process.stdout.write('RAN_AS_NODE')", "--catcut-verify-ota"],
          { cwd: UNPACKED_DIR, env, stdio: ["ignore", "pipe", "pipe"] },
        );
        childPid = child.pid;
        let stdout = "";
        let stderr = "";
        child.stdout?.on("data", (chunk: Buffer) => {
          stdout += chunk.toString();
        });
        child.stderr?.on("data", (chunk: Buffer) => {
          stderr += chunk.toString();
        });
        const timer = setTimeout(() => {
          child.kill("SIGKILL");
          reject(new Error(`Packaged probe timed out after 15s: ${stderr}`));
        }, 15_000);
        child.once("error", (err) => {
          clearTimeout(timer);
          reject(err);
        });
        child.once("exit", (code) => {
          clearTimeout(timer);
          resolve({ code, stdout, stderr });
        });
      });

      expect(result.code).toBe(0);
      expect(result.stdout).not.toContain("RAN_AS_NODE");
    } finally {
      if (childPid) {
        cleanupTempDir(path.join(os.tmpdir(), `catcut-ota-probe-${childPid}`));
      }
      cleanupTempDir(tempRoot);
    }
  });
});
