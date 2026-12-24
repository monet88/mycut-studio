import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, readFileSync, renameSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTempDirManager } from "../helpers/temp-dir";
import { errorMessage, HttpError, sendError, sendOkError } from "../../src/backend/core/errors";
import {
  createPathResolver,
  isPathInsideRoot,
  normalizeAudioDraftsDir,
  normalizeDraftsDir,
  resolveContainedPath,
} from "../../src/backend/core/paths";
import {
  createSettingsService,
  isAllowedServiceUrl,
  isMaskedSecret,
  maskSettings,
  resolveExternalEndpoints,
} from "../../src/backend/core/settings";
import {
  createElectronShellAdapter,
  createSecretStore,
  type SafeStorageLike,
  type SafeStoragePortLike,
} from "../../src/backend/platform/adapters";
import {
  isSafeStorageRequestMessage,
  SAFE_STORAGE_RESPONSE_MESSAGE_TYPE,
} from "../../src/shared/contracts/ipc/backend-messages";
import { createRuntimeService, PORTABLE_PYTHON_MARKER } from "../../src/backend/platform/runtime";

const { makeTempDir, cleanupTempDirs } = createTempDirManager("catcut-core-");

function makeMockRes() {
  let statusCode = 200;
  let body: unknown;
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
  };
  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body,
  };
}

afterEach(() => {
  cleanupTempDirs();
});

describe("core/errors", () => {
  it("constructs HttpError and formats standard JSON error envelopes", () => {
    const err = new HttpError(403, "Access denied", "FORBIDDEN");
    expect(err.status).toBe(403);
    expect(err.message).toBe("Access denied");
    expect(err.code).toBe("FORBIDDEN");

    const r1 = makeMockRes();
    sendError(r1.res, 404, "Not Found");
    expect(r1.getStatus()).toBe(404);
    expect(r1.getBody()).toEqual({ error: "Not Found" });

    const r2 = makeMockRes();
    sendOkError(r2.res, 400, "Description is required.");
    expect(r2.getStatus()).toBe(400);
    expect(r2.getBody()).toEqual({ ok: false, error: "Description is required." });

    expect(errorMessage(new Error("boom"))).toBe("boom");
    expect(errorMessage("raw-fail")).toBe("raw-fail");
    expect(errorMessage(null, "fallback")).toBe("fallback");
  });
});

describe("core/paths", () => {
  it("resolves paths dynamically from injected env without top-level freeze", () => {
    const rootA = makeTempDir("catcut-paths-a-");
    const rootB = makeTempDir("catcut-paths-b-");
    const env: NodeJS.ProcessEnv = { LOCALAPPDATA: rootA };
    const resolver = createPathResolver({ env, resourcesDir: rootA, cwd: rootA, platform: "win32", homedir: rootA });

    expect(resolver.appDataDir).toBe(path.join(rootA, "MyCut", "User Data"));
    expect(resolver.resourcesDir).toBe(path.resolve(rootA));
    expect(resolver.videosDir).toBe(path.join(rootA, "MyCut", "Videos"));
    expect(resolver.audiosDir).toBe(path.join(rootA, "MyCut", "Audios"));
    expect(resolver.uploadsDir).toBe(path.join(resolver.appDataDir, "uploads"));
    expect(resolver.jobsDir).toBe(path.join(resolver.appDataDir, "jobs"));
    expect(resolver.publicDir).toBe(path.join(resolver.appDataDir, "public"));
    expect(resolver.clonedVoicesDir).toBe(path.join(resolver.appDataDir, "voice_studio", "clones"));
    expect(resolver.brollDir).toBe(path.join(resolver.appDataDir, "public", "broll"));

    // Updating server_config.json changes dynamic draftsDir/downloadDir/knownDraftsDirs on next read.
    const customDrafts = path.join(rootB, "CustomProjects");
    const customDownload = path.join(rootB, "Exports");
    mkdirSync(resolver.appDataDir, { recursive: true });
    mkdirSync(customDrafts, { recursive: true });
    writeFileSync(
      resolver.serverConfigPath,
      JSON.stringify({
        draftsDir: customDrafts,
        downloadDir: customDownload,
        knownDraftsDirs: [customDrafts],
      }),
      "utf8",
    );

    expect(resolver.draftsDir).toBe(normalizeDraftsDir(customDrafts, resolver.defaultDraftsDir));
    expect(resolver.downloadDir).toBe(path.resolve(customDownload));
    expect(resolver.knownDraftsDirs()).toContain(path.resolve(customDrafts));

    // Dynamic activeDistDir reflects env updates.
    const distA = path.join(rootA, "dist-a");
    const distB = path.join(rootB, "dist-b");
    mkdirSync(distA, { recursive: true });
    mkdirSync(distB, { recursive: true });
    env.CATCUT_ACTIVE_DIST = distA;
    expect(resolver.activeDistDir()).toBe(path.resolve(distA));
    env.CATCUT_ACTIVE_DIST = distB;
    expect(resolver.activeDistDir()).toBe(path.resolve(distB));

    expect(normalizeAudioDraftsDir("D:\\CatCut\\Audio", resolver.defaultAudiosDir)).toBe(
      path.join("D:\\CatCut", "Audios"),
    );
    expect(normalizeAudioDraftsDir("D:\\MyCut\\Audio", resolver.defaultAudiosDir)).toBe(
      path.join("D:\\MyCut", "Audios"),
    );
    expect(normalizeAudioDraftsDir(resolver.defaultAudiosDir, resolver.defaultAudiosDir)).toBe(
      resolver.defaultAudiosDir,
    );
  });

  it("enforces root containment including symlink escapes on non-existent leaf targets", () => {
    const temp = makeTempDir("catcut-contain-");
    const allowedRoot = path.join(temp, "allowed");
    const outsideRoot = path.join(temp, "outside");
    mkdirSync(allowedRoot, { recursive: true });
    mkdirSync(outsideRoot, { recursive: true });

    expect(isPathInsideRoot(allowedRoot, path.join(allowedRoot, "sub", "file.srt"))).toBe(true);
    expect(isPathInsideRoot(allowedRoot, path.join(temp, "allowed-evil", "file.srt"))).toBe(false);
    expect(isPathInsideRoot(allowedRoot, path.join(outsideRoot, "file.srt"))).toBe(false);

    expect(resolveContainedPath(path.join(allowedRoot, "new", "nested"), [allowedRoot])).toBe(
      path.resolve(allowedRoot, "new", "nested"),
    );
    expect(resolveContainedPath(path.join(outsideRoot, "new"), [allowedRoot])).toBeNull();

    // Symlink inside allowedRoot pointing outside must be rejected even when target leaf does not exist.
    const linkDir = path.join(allowedRoot, "escape-link");
    try {
      symlinkSync(outsideRoot, linkDir, process.platform === "win32" ? "junction" : "dir");
      expect(resolveContainedPath(path.join(linkDir, "future-dir"), [allowedRoot])).toBeNull();
    } catch {
      // Skip symlink creation if environment disallows symlinks/junctions.
    }
  });

  it("includes fresh default export dirs and handles non-existent roots, dangling symlinks, and multi-root junctions", () => {
    const temp = makeTempDir("catcut-roots-");
    const localAppData = path.join(temp, "local");
    const home = path.join(temp, "home");
    mkdirSync(localAppData, { recursive: true });
    mkdirSync(home, { recursive: true });
    const paths = createPathResolver({
      env: { LOCALAPPDATA: localAppData },
      resourcesDir: temp,
      cwd: temp,
      platform: "win32",
      homedir: home,
    });
    const roots = paths.allowedExportRoots();
    expect(roots).toContain(path.resolve(paths.downloadDir));
    expect(roots).toContain(path.resolve(paths.defaultVideosDir));
    expect(roots).toContain(path.resolve(paths.audioDraftsDir));

    // Non-existent allowed root under a real (or symlinked) parent.
    const nonExistentRoot = path.join(temp, "future-root");
    expect(resolveContainedPath(path.join(nonExistentRoot, "out.srt"), [nonExistentRoot])).toBe(
      path.resolve(nonExistentRoot, "out.srt"),
    );

    const rootA = path.join(temp, "root-a");
    const rootB = path.join(temp, "root-b");
    const outside = path.join(temp, "outside");
    mkdirSync(rootA, { recursive: true });
    mkdirSync(rootB, { recursive: true });
    mkdirSync(outside, { recursive: true });

    // Nested junction from rootA into allowed rootB must succeed; junction to outside must fail.
    try {
      const linkToB = path.join(rootA, "to-b");
      symlinkSync(rootB, linkToB, process.platform === "win32" ? "junction" : "dir");
      expect(resolveContainedPath(path.join(linkToB, "sub", "ok.srt"), [rootA, rootB])).toBe(
        path.resolve(linkToB, "sub", "ok.srt"),
      );
      expect(resolveContainedPath(path.join(linkToB, "sub", "ok.srt"), [rootA])).toBeNull();

      // Dangling symlink inside rootA must be rejected instead of resolving to rootA.
      const missingTarget = path.join(outside, "does-not-exist");
      const dangling = path.join(rootA, "dangling");
      symlinkSync(missingTarget, dangling, process.platform === "win32" ? "junction" : "dir");
      expect(resolveContainedPath(dangling, [rootA])).toBeNull();
      expect(resolveContainedPath(path.join(dangling, "child.srt"), [rootA])).toBeNull();
    } catch {
      // Skip symlink/junction assertions if host OS blocks symlink creation.
    }
  });
});

describe("core/settings", () => {
  it("reads fresh config, preserves unknown keys, applies ADR 0009 defaults, masks secrets, and handles favorites", () => {
    const temp = makeTempDir("catcut-settings-");
    const env: NodeJS.ProcessEnv = {};
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, env, cwd: temp, homedir: temp });
    const settings = createSettingsService({ paths, env, totalMemBytes: 4 * 1024 ** 3 });

    // ADR 0009: telemetryEnabled defaults false and external service endpoints default empty/disabled.
    expect(settings.read().telemetryEnabled).toBe(false);
    expect(settings.isTelemetryEnabled()).toBe(false);
    expect(resolveExternalEndpoints({})).toEqual({
      telemetryEnabledEnv: false,
      telemetryUrl: "",
      feedbackUrl: "",
      r2PublicDomain: "",
      voicePreviewsCdnUrl: "",
      supabaseUrl: "",
      supabaseAnonKey: "",
    });
    expect(
      resolveExternalEndpoints({
        CATCUT_TELEMETRY: "1",
        CATCUT_TELEMETRY_URL: "https://telemetry.example.com/",
        CATCUT_FEEDBACK_URL: "off",
        R2_PUBLIC_DOMAIN: "disabled",
        VOICE_PREVIEWS_CDN_URL: "https://cdn.example.com/",
        SUPABASE_URL: "https://auth.example.com/",
        SUPABASE_ANON_KEY: "anon-key",
      }),
    ).toEqual({
      telemetryEnabledEnv: true,
      telemetryUrl: "https://telemetry.example.com",
      feedbackUrl: "",
      r2PublicDomain: "",
      voicePreviewsCdnUrl: "https://cdn.example.com",
      supabaseUrl: "https://auth.example.com",
      supabaseAnonKey: "anon-key",
    });

    // installer_language.txt fallback + boot prefs.
    writeFileSync(paths.installerLanguagePath, "\uFEFFvi-VN\n", "utf8");
    expect(settings.read().language).toBe("vi");
    expect(settings.readBootPrefs()).toEqual({
      language: "vi",
      defaultFrameRate: 30,
      defaultImageDuration: 5,
      totalRamGb: 4,
      isLowRamDevice: true,
    });

    // Write config with secrets + unknown future key.
    const written = settings.write({
      language: "en",
      defaultFrameRate: 60,
      defaultImageDuration: 99,
      futureCustomFlag: "keep-me",
      apiKey: "gemini-raw-secret",
      aiKeys: [{ id: "k1", provider: "gemini", key: "gemini-raw-secret", enabled: true }],
      ttsSettings: {
        providers: [{ id: "elevenlabs", name: "ElevenLabs", enabled: true, apiKey: "el-raw-secret" }],
        history: [{ shouldDrop: true }],
      },
      voiceAiKeys: { elevenlabs: "el-raw-secret", minimax: "mm-raw-secret" },
    });
    expect(written.futureCustomFlag).toBe("keep-me");
    expect(written.defaultImageDuration).toBe(30);
    expect((written.ttsSettings as Record<string, unknown>).history).toBeUndefined();

    // Updating with masked placeholders preserves stored secrets without leaking them in masked output.
    expect(isMaskedSecret("••••••")).toBe(true);
    expect(isMaskedSecret("**")).toBe(true);
    expect(isMaskedSecret("sk-real")).toBe(false);
    expect(isAllowedServiceUrl("http://[::1]:8080")).toBe(true);
    settings.write({
      apiKey: "••••",
      aiKeys: [
        { id: "k1", provider: "gemini", key: "••••", enabled: true },
        { id: "unmatched", provider: "gemini", key: "••••", enabled: true },
      ],
      ttsSettings: {
        providers: [{ id: "elevenlabs", name: "ElevenLabs", enabled: true, apiKey: "****" }],
      },
      voiceAiKeys: { elevenlabs: "••••", minimax: "", customVendor: "custom-raw" },
    });
    expect(settings.read().apiKey).toBe("gemini-raw-secret");
    expect(settings.read().aiKeys.map((item) => item.id)).toEqual(["k1"]);
    expect((settings.read().voiceAiKeys as Record<string, string>).elevenlabs).toBe("el-raw-secret");
    expect((settings.read().voiceAiKeys as Record<string, string>).minimax).toBe("mm-raw-secret");
    expect((settings.read().voiceAiKeys as Record<string, string>).customVendor).toBe("custom-raw");

    // Non-plain-object voiceAiKeys are ignored and masked custom vendor keys are preserved.
    settings.write({ voiceAiKeys: ["bad"] as unknown as Record<string, unknown> });
    settings.write({ voiceAiKeys: null as unknown as Record<string, unknown> });
    settings.write({ voiceAiKeys: { customVendor: "••••", unknownVendor: "**" } });
    expect((settings.read().voiceAiKeys as Record<string, string>).customVendor).toBe("custom-raw");
    expect((settings.read().voiceAiKeys as Record<string, string>).unknownVendor).toBeUndefined();

    const masked = maskSettings(settings.read()) as Record<string, unknown>;
    expect(masked.apiKey).toBeUndefined();
    expect(masked.voiceAiKeys).toBeUndefined();
    expect(masked.hasApiKey).toBe(true);
    expect(masked.aiKeys).toEqual([
      expect.objectContaining({ id: "k1", hasKey: true }),
    ]);
    expect(((masked.aiKeys as Array<Record<string, unknown>>)[0] ?? {}).key).toBeUndefined();
    const maskedProviders = (masked.ttsSettings as { providers: Array<Record<string, unknown>> }).providers;
    expect(maskedProviders[0]).toEqual({
      id: "elevenlabs",
      name: "ElevenLabs",
      enabled: true,
      hasApiKey: true,
    });

    // Reset keeps telemetryEnabled off and preserves secrets/known dirs/unknown top-level keys (ADR 0010).
    const resetResult = settings.reset();
    expect(resetResult.telemetryEnabled).toBe(false);
    expect(resetResult.defaultFrameRate).toBe(30);
    expect(resetResult.apiKey).toBe("gemini-raw-secret");
    expect(resetResult.futureCustomFlag).toBe("keep-me");

    // Telemetry turns on only when both flag and URL are explicitly configured.
    settings.write({ telemetryEnabled: true });
    expect(settings.isTelemetryEnabled()).toBe(false);
    env.CATCUT_TELEMETRY_URL = "https://telemetry.example.com";
    expect(settings.isTelemetryEnabled()).toBe(true);

    // Font and app favorites.
    expect(settings.readFontFavorites().length).toBeGreaterThan(0);
    settings.writeFontFavorites(["Inter", "Roboto"]);
    expect(settings.readFontFavorites()).toEqual(["Inter", "Roboto"]);

    expect(settings.readAppFavorites().effects).toContain("blur");
    const favs = settings.writeAppFavorites({ stickers: ["s1"] });
    expect(favs.stickers).toEqual(["s1"]);
    expect(favs.effects).toContain("blur");

    // cacheDays validates finite positive numbers and falls back to 30 instead of NaN/null.
    expect(settings.write({ cacheDays: "abc" }).cacheDays).toBe(30);
    expect(settings.write({ cacheDays: -5 }).cacheDays).toBe(30);
    expect(settings.write({ cacheDays: 0 }).cacheDays).toBe(30);
    expect(settings.write({ cacheDays: "14" }).cacheDays).toBe(14);
    writeFileSync(paths.serverConfigPath, JSON.stringify({ cacheDays: "bad" }), "utf8");
    expect(settings.read().cacheDays).toBe(30);
  });

  it("keeps GEMINI_API_KEY non-persisted, prevents extras from overriding masked fields, and honors CATCUT_TELEMETRY=0", () => {
    const temp = makeTempDir("catcut-settings-sec-");
    const env: NodeJS.ProcessEnv = {
      GEMINI_API_KEY: "ephemeral-env-key",
      CATCUT_TELEMETRY_URL: "https://telemetry.example.com",
    };
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, env, cwd: temp, homedir: temp });
    const settings = createSettingsService({ paths, env });

    expect(settings.read().apiKey).toBe("ephemeral-env-key");
    settings.write({ language: "vi", telemetryEnabled: true });
    const diskAfterWrite = JSON.parse(readFileSync(paths.serverConfigPath, "utf8")) as { apiKey?: string };
    expect(diskAfterWrite.apiKey).toBe("");
    expect(settings.read().apiKey).toBe("ephemeral-env-key");

    settings.reset();
    const diskAfterReset = JSON.parse(readFileSync(paths.serverConfigPath, "utf8")) as { apiKey?: string };
    expect(diskAfterReset.apiKey).toBe("");

    // Extras cannot clobber masked fields.
    const masked = maskSettings(
      { apiKey: "real", aiKeys: [{ id: "k1", key: "real", enabled: true }], ttsSettings: { providers: [] } },
      { hasApiKey: false, aiKeys: [{ id: "evil", key: "leaked" }], ttsSettings: { providers: [{ apiKey: "leaked" }] } },
    );
    expect(masked.hasApiKey).toBe(true);
    expect(masked.aiKeys).toEqual([expect.objectContaining({ id: "k1", hasKey: true })]);
    expect((masked.ttsSettings as { providers: unknown[] }).providers).toEqual([]);

    // Explicit falsy CATCUT_TELEMETRY overrides telemetryEnabled: true in config.
    settings.write({ telemetryEnabled: true });
    expect(settings.isTelemetryEnabled()).toBe(true);
    for (const offValue of ["0", "false", "off", "no"]) {
      env.CATCUT_TELEMETRY = offValue;
      expect(settings.isTelemetryEnabled()).toBe(false);
    }
  });

  it("resolves r2PublicDomain from server_config.json via isAllowedServiceUrl and enforces R2_PUBLIC_DOMAIN=off precedence", () => {
    const temp = makeTempDir("catcut-settings-r2-");
    const env: NodeJS.ProcessEnv = {};
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, env, cwd: temp, homedir: temp });
    const settings = createSettingsService({ paths, env, totalMemBytes: 8 * 1024 ** 3 });

    // Default clean install: empty r2PublicDomain
    expect(settings.read().r2PublicDomain).toBe("");
    expect(settings.getExternalEndpoints().r2PublicDomain).toBe("");

    // Valid HTTPS URL in server_config.json is accepted and trailing slash normalized
    settings.write({ r2PublicDomain: "https://cdn.example.test/" });
    expect(settings.getExternalEndpoints().r2PublicDomain).toBe("https://cdn.example.test");

    // Invalid / disallowed URL in server_config.json is rejected
    settings.write({ r2PublicDomain: "http://remote-insecure.example.test" });
    expect(settings.getExternalEndpoints().r2PublicDomain).toBe("");

    // Restore valid URL in server_config.json, then test explicit R2_PUBLIC_DOMAIN=off|disabled|false|0 override
    settings.write({ r2PublicDomain: "https://cdn.example.test" });
    for (const flag of ["off", "OFF", "disabled", "false", "0"]) {
      const overridden = createSettingsService({
        paths,
        env: { R2_PUBLIC_DOMAIN: flag },
        totalMemBytes: 8 * 1024 ** 3,
      });
      expect(overridden.getExternalEndpoints().r2PublicDomain).toBe("");
    }

    // Explicit env URL overrides server_config.json
    const envOverride = createSettingsService({
      paths,
      env: { R2_PUBLIC_DOMAIN: "https://env-cdn.example.test/" },
      totalMemBytes: 8 * 1024 ** 3,
    });
    expect(envOverride.getExternalEndpoints().r2PublicDomain).toBe("https://env-cdn.example.test");
  });

  it("writes server_config.json atomically and refuses to overwrite corrupt JSON on write/reset", () => {
    const temp = makeTempDir("catcut-settings-atomic-");
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, env: {}, cwd: temp, homedir: temp });
    const nodeFs = { existsSync, readFileSync, writeFileSync, mkdirSync };
    const renamed: Array<[string, string]> = [];
    const fsMod = {
      ...nodeFs,
      renameSync: (from: string, to: string) => {
        renamed.push([from, to]);
        return renameSync(from, to);
      },
      unlinkSync,
    };
    const settings = createSettingsService({ paths, env: {}, fs: fsMod as never, totalMemBytes: 8 * 1024 ** 3 });

    settings.write({ language: "vi" });
    expect(renamed.length).toBeGreaterThan(0);
    expect(renamed[0]![1]).toBe(paths.serverConfigPath);

    writeFileSync(paths.serverConfigPath, "{corrupt-json", "utf8");
    expect(() => settings.write({ language: "en" })).toThrow(/could not be parsed/i);
    expect(() => settings.reset()).toThrow(/could not be parsed/i);
    expect(readFileSync(paths.serverConfigPath, "utf8")).toBe("{corrupt-json");
  });
});

describe("platform/runtime", () => {
  it("resolves env overrides dynamically, validates portable Python marker, and caches GPU/encoder probes", async () => {
    const temp = makeTempDir("catcut-runtime-");
    const binDir = path.join(temp, "custom-bin");
    const pyDir = path.join(temp, "User Data", "runtime", "python");
    const sttDir = path.join(temp, "User Data", "bin", "stt");
    mkdirSync(binDir, { recursive: true });
    mkdirSync(pyDir, { recursive: true });
    mkdirSync(sttDir, { recursive: true });

    const ffmpegExe = path.join(binDir, process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
    const ffprobeExe = path.join(binDir, process.platform === "win32" ? "ffprobe.exe" : "ffprobe");
    const customPy = path.join(binDir, process.platform === "win32" ? "python.exe" : "python");
    const portablePy = path.join(pyDir, process.platform === "win32" ? "python.exe" : "bin/python");
    const sttExe = path.join(sttDir, process.platform === "win32" ? "catcut-stt.exe" : "catcut-stt");
    mkdirSync(path.dirname(portablePy), { recursive: true });
    writeFileSync(ffmpegExe, "");
    writeFileSync(ffprobeExe, "");
    writeFileSync(customPy, "");
    writeFileSync(portablePy, "");
    writeFileSync(path.join(pyDir, PORTABLE_PYTHON_MARKER), "ok");
    writeFileSync(sttExe, "");
    writeFileSync(path.join(sttDir, "stt-runtime.verified.json"), "{}");

    const env: NodeJS.ProcessEnv = {
      FFMPEG_PATH: `"${ffmpegExe}"`,
      FFPROBE_PATH: ffprobeExe,
      TTS_DEVICE: "gpu",
    };
    const paths = createPathResolver({
      appDataDir: path.join(temp, "User Data"),
      resourcesDir: temp,
      env,
      cwd: temp,
      homedir: temp,
    });
    const execFileSync = vi.fn(() => "NVIDIA GeForce RTX 4070, 12288\n");
    const runProbeCmd = vi.fn(async (cmd: string) => cmd.includes("h264_nvenc"));

    const runtime = createRuntimeService({
      paths,
      env,
      execFileSync,
      runEncoderProbe: runProbeCmd,
    });

    expect(runtime.getFFmpegBin()).toBe(path.resolve(ffmpegExe));
    expect(runtime.getFFmpegPath()).toBe(`"${path.resolve(ffmpegExe)}"`);
    expect(runtime.getFFprobeBin()).toBe(path.resolve(ffprobeExe));
    expect(runtime.isPortablePythonInstalled()).toBe(true);
    expect(runtime.getPythonBin()).toBe(path.resolve(portablePy));
    expect(runtime.getSttBin()).toBe(path.resolve(sttExe));
    expect(runtime.getConfiguredTtsDevice()).toBe("gpu");

    // Reject portable python when broken tokenizers-1.0.0.dist-info exists.
    const badDist = path.join(pyDir, "Lib", "site-packages", "tokenizers-1.0.0.dist-info");
    mkdirSync(badDist, { recursive: true });
    expect(runtime.isPortablePythonInstalled()).toBe(false);
    env.PYTHON_PATH = customPy;
    expect(runtime.getPythonBin()).toBe(path.resolve(customPy));

    // Spawn env injects resolved paths and prepends unique dirs to PATH.
    const spawnEnv = runtime.getSpawnEnv();
    expect(spawnEnv.FFMPEG_PATH).toBe(path.resolve(ffmpegExe));
    expect(spawnEnv.FFPROBE_PATH).toBe(path.resolve(ffprobeExe));
    expect(spawnEnv.PYTHON_PATH).toBe(path.resolve(customPy));
    expect(spawnEnv.TTS_DEVICE).toBe("gpu");
    expect(spawnEnv.PATH).toContain(path.resolve(binDir));

    // GPU probe is cached across calls.
    expect(runtime.getResolvedAutoTtsDevice()).toBe("gpu");
    expect(runtime.getResolvedAutoTtsDevice()).toBe("gpu");
    expect(execFileSync).toHaveBeenCalledTimes(1);

    // Encoder probing caches results and respects blacklist + CPU-only override.
    const best = await runtime.getBestFastEncoder();
    expect(best.isGpu).toBe(true);
    expect(best.name).toContain("NVENC");
    const callsAfterFirst = runProbeCmd.mock.calls.length;
    await runtime.getBestFastEncoder();
    expect(runProbeCmd.mock.calls.length).toBe(callsAfterFirst);

    runtime.markEncoderFailed(best.name);
    const chain = await runtime.getProxyEncoderChain();
    expect(chain).toHaveLength(1);
    expect(chain[0]?.isGpu).toBe(false);

    env.CATCUT_PROXY_CPU_ONLY = "1";
    expect((await runtime.getProxyEncoderChain()).map((e) => e.isGpu)).toEqual([false]);
  });

  it("filters failed encoders from getBestFastEncoder, clears rejected probes, invalidates on FFMPEG_PATH change, and checks PATH segments", async () => {
    const temp = makeTempDir("catcut-runtime-fix-");
    const binA = path.join(temp, "bin");
    const binB = path.join(temp, "bin2");
    mkdirSync(binA, { recursive: true });
    mkdirSync(binB, { recursive: true });
    const exeName = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
    const ffmpegA = path.join(binA, exeName);
    const ffmpegB = path.join(binB, exeName);
    writeFileSync(ffmpegA, "");
    writeFileSync(ffmpegB, "");

    const env: NodeJS.ProcessEnv = { FFMPEG_PATH: ffmpegA, PATH: binB, TTS_DEVICE: "cpu" };
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, env, cwd: temp, homedir: temp });

    let shouldThrow = true;
    const probe = vi.fn(async (cmd: string) => {
      if (shouldThrow) throw new Error("transient probe error");
      return cmd.includes("h264_nvenc") || cmd.includes("h264_amf");
    });

    const runtime = createRuntimeService({ paths, env, runEncoderProbe: probe });

    // PATH segment check: bin2 must not suppress prepending bin.
    const spawnEnv = runtime.getSpawnEnv();
    const pathSegs = (spawnEnv.PATH || "").split(path.delimiter);
    expect(pathSegs[0]).toBe(path.resolve(binA));

    // setConfiguredTtsDevice must not mutate caller env.
    expect(runtime.getConfiguredTtsDevice()).toBe("cpu");
    runtime.setConfiguredTtsDevice("gpu");
    expect(runtime.getConfiguredTtsDevice()).toBe("gpu");
    expect(env.TTS_DEVICE).toBe("cpu");

    // Rejected probe must clear cached promise so next attempt succeeds.
    await expect(runtime.probeAllFastEncoders()).rejects.toThrow("transient probe error");
    shouldThrow = false;
    const best1 = await runtime.getBestFastEncoder();
    expect(best1.name).toContain("NVENC");

    // getBestFastEncoder skips failedEncoders.
    runtime.markEncoderFailed(best1.name);
    const best2 = await runtime.getBestFastEncoder();
    expect(best2.name).toContain("AMF");

    // Changing FFMPEG_PATH invalidates encoder cache and clears failed encoders.
    const callsBeforeSwitch = probe.mock.calls.length;
    env.FFMPEG_PATH = ffmpegB;
    const bestAfterSwitch = await runtime.getBestFastEncoder();
    expect(probe.mock.calls.length).toBeGreaterThan(callsBeforeSwitch);
    expect(bestAfterSwitch.name).toContain("NVENC");
  });
});

describe("platform/adapters", () => {
  it("encrypts secrets via safeStorage and refuses plaintext downgrade in production", () => {
    const temp = makeTempDir("catcut-secrets-");
    const sessionPath = path.join(temp, "nested", "auth_session.json");
    const fakeStorage: SafeStorageLike = {
      isEncryptionAvailable: () => true,
      encryptString: (v) => Buffer.from(`enc:${v}`, "utf8"),
      decryptString: (b) => b.toString("utf8").replace(/^enc:/, ""),
    };

    const encryptedStore = createSecretStore({ safeStorage: fakeStorage, isProduction: true });
    expect(encryptedStore.writeJson(sessionPath, { token: "top-secret" })).toBe(true);
    const rawOnDisk = JSON.parse(readFileSync(sessionPath, "utf8")) as { v: number; dpapi: string };
    expect(rawOnDisk.v).toBe(2);
    expect(rawOnDisk.dpapi).toBeTypeOf("string");
    expect(JSON.stringify(rawOnDisk)).not.toContain("top-secret");
    expect(encryptedStore.readJson<{ token: string }>(sessionPath)).toEqual({ token: "top-secret" });

    // Without encryption in production: strictly refuses plaintext write and cannot decrypt v2.
    const prodBlockedPath = path.join(temp, "prod-blocked.json");
    const warn = vi.fn();
    const prodNoEnc = createSecretStore({ safeStorage: null, isProduction: true, logger: { warn } });
    expect(prodNoEnc.writeJson(prodBlockedPath, { token: "must-not-write" })).toBe(false);
    expect(() => readFileSync(prodBlockedPath, "utf8")).toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(prodNoEnc.readJson(sessionPath)).toBeNull();

    // Non-production allows plaintext for local dev/test.
    const devPath = path.join(temp, "dev.json");
    const devStore = createSecretStore({ safeStorage: null, isProduction: false });
    expect(devStore.writeJson(devPath, { token: "dev-ok" })).toBe(true);
    expect(devStore.readJson<{ token: string }>(devPath)).toEqual({ token: "dev-ok" });

    // Legacy plaintext is upgraded transparently when encryption becomes available.
    expect(encryptedStore.readJson<{ token: string }>(devPath)).toEqual({ token: "dev-ok" });
    expect((JSON.parse(readFileSync(devPath, "utf8")) as { v: number }).v).toBe(2);

    // Throwing isEncryptionAvailable() fails closed instead of crashing or downgrading.
    const throwingStore = createSecretStore({
      safeStorage: {
        isEncryptionAvailable: () => {
          throw new Error("keychain locked");
        },
        encryptString: (v) => Buffer.from(v),
        decryptString: (b) => b.toString("utf8"),
      },
      isProduction: true,
      logger: { warn: vi.fn() },
    });
    expect(throwingStore.isEncryptionAvailable()).toBe(false);
    const throwPath = path.join(temp, "throw-blocked.json");
    expect(throwingStore.writeJson(throwPath, { token: "nope" })).toBe(false);
    expect(existsSync(throwPath)).toBe(false);
  });

  it("proxies SecretStore encryption over parentPort RPC when local safeStorage is unavailable", async () => {
    const temp = makeTempDir("catcut-secret-rpc-");
    const secretFile = path.join(temp, "rpc-session.json");
    const emitter = new EventEmitter();
    const port: SafeStoragePortLike = {
      on: (event, listener) => emitter.on(event, listener),
      off: (event, listener) => emitter.off(event, listener),
      postMessage(msg: unknown) {
        if (!isSafeStorageRequestMessage(msg)) return;
        if (msg.op === "isEncryptionAvailable") {
          emitter.emit("message", {
            data: { type: SAFE_STORAGE_RESPONSE_MESSAGE_TYPE, id: msg.id, ok: true, result: true },
          });
        } else if (msg.op === "encryptString") {
          emitter.emit("message", {
            type: SAFE_STORAGE_RESPONSE_MESSAGE_TYPE,
            id: msg.id,
            ok: true,
            result: Buffer.from(`rpc:${msg.payload}`, "utf8").toString("base64"),
          });
        } else if (msg.op === "decryptString") {
          const decoded = Buffer.from(msg.payload ?? "", "base64").toString("utf8").replace(/^rpc:/, "");
          emitter.emit("message", {
            type: SAFE_STORAGE_RESPONSE_MESSAGE_TYPE,
            id: msg.id,
            ok: true,
            result: decoded,
          });
        }
      },
    };

    const store = createSecretStore({ safeStorage: null, parentPort: port, isProduction: true });
    expect(await store.isEncryptionAvailableAsync()).toBe(true);
    expect(await store.writeJsonAsync(secretFile, { token: "rpc-secret" })).toBe(true);
    const raw = JSON.parse(readFileSync(secretFile, "utf8")) as { v: number; dpapi: string };
    expect(raw.v).toBe(2);
    expect(JSON.stringify(raw)).not.toContain("rpc-secret");
    expect(await store.readJsonAsync<{ token: string }>(secretFile)).toEqual({ token: "rpc-secret" });
    expect(emitter.listenerCount("message")).toBe(1);
    store.dispose();
    expect(emitter.listenerCount("message")).toBe(0);

    // Timeout refuses plaintext downgrade in production.
    const silentEmitter = new EventEmitter();
    const silentPort: SafeStoragePortLike = {
      on: (event, listener) => silentEmitter.on(event, listener),
      off: (event, listener) => silentEmitter.off(event, listener),
      postMessage: vi.fn(),
    };
    const warn = vi.fn();
    const timeoutStore = createSecretStore({
      safeStorage: null,
      parentPort: silentPort,
      rpcTimeoutMs: 25,
      isProduction: true,
      logger: { warn },
    });
    const blocked = path.join(temp, "timeout-blocked.json");
    expect(await timeoutStore.writeJsonAsync(blocked, { token: "must-not-write" })).toBe(false);
    expect(existsSync(blocked)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    timeoutStore.dispose();
  });

  it("delegates ShellAdapter to Electron shell or safe spawn/execFile fallback", async () => {
    const temp = makeTempDir("catcut-shell-");
    const file = path.join(temp, "clip.mp4");
    writeFileSync(file, "x");

    const showItemInFolder = vi.fn();
    const openPath = vi.fn(async () => "");
    const electronAdapter = createElectronShellAdapter({
      shell: { showItemInFolder, openPath },
    });
    expect(await electronAdapter.showItemInFolder(file)).toBe(true);
    expect(showItemInFolder).toHaveBeenCalledWith(file);
    expect(await electronAdapter.openPath(temp)).toBe("");
    expect(openPath).toHaveBeenCalledWith(temp);

    const spawnMock = vi.fn(() => ({ unref: vi.fn() }));
    const execFileMock = vi.fn((_cmd: string, _args: string[], cb?: (err: Error | null) => void) => cb?.(null));
    const winAdapter = createElectronShellAdapter({
      shell: null,
      platform: "win32",
      spawn: spawnMock as unknown as typeof import("node:child_process").spawn,
      execFile: execFileMock as unknown as typeof import("node:child_process").execFile,
    });
    expect(await winAdapter.showItemInFolder(file)).toBe(true);
    expect(spawnMock).toHaveBeenCalledWith(
      "explorer.exe",
      [`/select,"${file.replace(/\//g, "\\")}"`],
      expect.objectContaining({ windowsVerbatimArguments: true, detached: true, stdio: "ignore" }),
    );
  });
});
