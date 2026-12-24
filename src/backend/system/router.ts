import nodeFs from "node:fs";
import nodeOs from "node:os";
import path from "node:path";
import express, { type Router } from "express";
import { z } from "zod";
import { isValidProjectId } from "../../shared/contracts";
import { errorMessage, scrubSecret, sendError } from "../core/errors";
import { isSymlink, resolveContainedPath, type BackendPaths } from "../core/paths";
import {
  DEFAULT_GEMINI_MODELS,
  isAllowedServiceUrl,
  isMaskedSecret,
  maskSettings,
  type SettingsService,
} from "../core/settings";
import type { RuntimeService } from "../platform/runtime";
import { formatCacheBytes } from "../projects/store";

export interface SystemRouterDeps {
  paths: BackendPaths;
  settings: SettingsService;
  runtime: Pick<
    RuntimeService,
    "getResolvedAutoTtsDevice" | "setConfiguredTtsDevice" | "getBestFastEncoder"
  >;
  env?: NodeJS.ProcessEnv;
  fs?: typeof nodeFs;
  fetch?: typeof globalThis.fetch;
  homedir?: () => string;
  tmpdir?: () => string;
  now?: () => number;
  verifyTimeoutMs?: number;
}

interface GeminiModelEntry {
  id: string;
  name: string;
}

const APP_CACHE_SUBDIRS = [
  "Cache",
  "Code Cache",
  "DawnGraphiteCache",
  "DawnWebGPUCache",
  "GPUCache",
  "Session Storage",
  "VideoDecodeStats",
] as const;

const AUDIO_FILE_RE = /\.(mp3|wav|m4a|aac|ogg|flac)$/i;
const DEFAULT_GEMINI_BASE_URL = "https://generativelanguage.googleapis.com";
const DEFAULT_VERIFY_TIMEOUT_MS = 8_000;
const DAY_MS = 24 * 60 * 60 * 1_000;

function normalizeFootageDir(rawDir: unknown, fallbackDir: string, folderName: "Footage Projects" | "Footage Videos"): string {
  if (typeof rawDir !== "string" || !rawDir.trim()) return fallbackDir;
  const trimmed = rawDir.trim();
  if (/^[a-zA-Z]:[/\\]*$/.test(trimmed)) {
    return path.join(`${trimmed.slice(0, 2)}\\`, "CatCut", folderName);
  }
  const resolved = path.resolve(trimmed);
  const normalized = resolved.toLowerCase().replace(/\\/g, "/");
  const suffix = `/catcut/${folderName.toLowerCase()}`;
  if (
    normalized.endsWith(suffix) ||
    (folderName === "Footage Projects" &&
      (normalized.endsWith("/user data/footage projects") || normalized.endsWith("/catcut/footagefinder"))) ||
    (folderName === "Footage Videos" && normalized.endsWith("/catcut/footagevideos"))
  ) {
    return resolved;
  }
  if (normalized.endsWith("/catcut")) {
    return path.join(resolved, folderName);
  }
  return path.join(resolved, "CatCut", folderName);
}

export function sortGeminiModels(models: GeminiModelEntry[]): GeminiModelEntry[] {
  if (!Array.isArray(models)) return [];
  const seen = new Set<string>();
  const unique: GeminiModelEntry[] = [];
  for (const model of models) {
    if (!model?.id) continue;
    const key = model.id.toLowerCase().trim();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(model);
  }

  const score = (entry: GeminiModelEntry): number => {
    const id = entry.id.toLowerCase().trim();
    const combined = `${entry.id} ${entry.name}`.toLowerCase();
    if (id === "gemini-flash-latest" || combined.includes("gemini-flash-latest")) return 99_999;
    let base = 0;
    const versionMatch =
      combined.match(/(?:gemini|banana)[\s\-_]*(\d+(?:\.\d+)?)/i) ?? combined.match(/(\d+\.\d+)/);
    if (versionMatch?.[1]) {
      const parsed = Number.parseFloat(versionMatch[1]);
      if (Number.isFinite(parsed)) base = Math.round(parsed * 1_000);
    } else if (combined.includes("gemini-3") || combined.includes("gemini 3")) {
      base = 3_000;
    } else if (combined.includes("gemini-2") || combined.includes("gemini 2")) {
      base = 2_000;
    } else if (combined.includes("gemini-1") || combined.includes("gemini 1")) {
      base = 1_000;
    } else if (combined.includes("latest")) {
      base = 3_200;
    }

    let bonus = 0;
    if (combined.includes("pro")) bonus = 40;
    else if (combined.includes("flash-lite") || combined.includes("flash lite") || combined.includes("lite")) bonus = 15;
    else if (combined.includes("flash")) bonus = 30;
    else if (combined.includes("omni")) bonus = 35;
    else if (combined.includes("nano")) bonus = 10;
    if (combined.includes("latest")) bonus += 5;
    if (combined.includes("preview")) bonus += 2;
    return base + bonus;
  };

  return unique.sort((a, b) => score(b) - score(a));
}

function isAllowedGeminiBaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return false;
    if (parsed.port && parsed.port !== "443") return false;
    if (parsed.pathname !== "/" && parsed.pathname !== "") return false;
    return parsed.hostname.toLowerCase() === "generativelanguage.googleapis.com";
  } catch {
    return false;
  }
}

const AppFavoritesPatchSchema = z.object({
  effects: z.array(z.string()).optional(),
  transitions: z.array(z.string()).optional(),
  stickers: z.array(z.string()).optional(),
  videoAnimations: z.array(z.string()).optional(),
  textAnimations: z.array(z.string()).optional(),
  textEffects: z.array(z.string()).optional(),
  textTemplates: z.array(z.string()).optional(),
  voices: z.array(z.string()).nullable().optional(),
});

function dirSizeNoSymlinks(dirPath: string, rootDir: string, fsImpl: typeof nodeFs): number {
  const contained = resolveContainedPath(dirPath, [rootDir], fsImpl);
  if (!contained || !fsImpl.existsSync(contained) || isSymlink(contained, fsImpl)) return 0;
  let total = 0;
  try {
    for (const entry of fsImpl.readdirSync(contained, { withFileTypes: true })) {
      const full = path.join(contained, entry.name);
      if (isSymlink(full, fsImpl)) continue;
      if (entry.isDirectory()) {
        total += dirSizeNoSymlinks(full, rootDir, fsImpl);
      } else if (entry.isFile()) {
        try {
          total += fsImpl.statSync(full).size;
        } catch {
          // Ignore transient stat errors.
        }
      }
    }
  } catch {
    // Ignore unreadable cache dirs.
  }
  return total;
}

function getProjectCacheSizeSafe(projectDir: string, draftsRoot: string, fsImpl: typeof nodeFs): number {
  const cacheDir = path.join(projectDir, "cache");
  if (!fsImpl.existsSync(cacheDir) || isSymlink(cacheDir, fsImpl)) return 0;
  const contained = resolveContainedPath(cacheDir, [draftsRoot], fsImpl);
  if (!contained) return 0;
  let total = 0;
  try {
    for (const entry of fsImpl.readdirSync(contained, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name.toLowerCase() === "proxies") continue;
      const full = path.join(contained, entry.name);
      if (isSymlink(full, fsImpl)) continue;
      if (entry.isDirectory()) total += dirSizeNoSymlinks(full, contained, fsImpl);
      else if (entry.isFile()) {
        try {
          total += fsImpl.statSync(full).size;
        } catch {
          // Ignore transient stat errors.
        }
      }
    }
  } catch {
    // Ignore unreadable cache dirs.
  }
  return total;
}

function clearDirSafe(
  targetDir: string,
  allowedRoot: string,
  fsImpl: typeof nodeFs,
  opts: { skipProxies?: boolean; olderThanMs?: number; nowMs?: number } = {},
): number {
  const contained = resolveContainedPath(targetDir, [allowedRoot], fsImpl);
  if (!contained || !fsImpl.existsSync(contained) || isSymlink(contained, fsImpl)) return 0;
  let freed = 0;
  const cutoffMs = opts.olderThanMs ?? 0;
  const nowMs = opts.nowMs ?? Date.now();
  try {
    for (const entry of fsImpl.readdirSync(contained, { withFileTypes: true })) {
      if (opts.skipProxies && entry.isDirectory() && entry.name.toLowerCase() === "proxies") continue;
      const full = path.join(contained, entry.name);
      if (isSymlink(full, fsImpl)) continue;
      if (!resolveContainedPath(full, [allowedRoot], fsImpl)) continue;
      if (entry.isDirectory()) {
        freed += clearDirSafe(full, allowedRoot, fsImpl, { olderThanMs: cutoffMs, nowMs });
        if (!cutoffMs) {
          try {
            fsImpl.rmdirSync(full);
          } catch {
            // Directory may be non-empty or locked.
          }
        }
      } else if (entry.isFile()) {
        try {
          const stat = fsImpl.lstatSync(full);
          if (stat.isSymbolicLink() || !stat.isFile()) continue;
          if (cutoffMs > 0 && nowMs - stat.mtimeMs <= cutoffMs) continue;
          freed += stat.size;
          fsImpl.unlinkSync(full);
        } catch {
          // Ignore locked or disappearing cache files.
        }
      }
    }
  } catch {
    // Ignore unreadable cache directories.
  }
  return freed;
}

function collectUniqueDirs(candidates: Array<string | undefined | null>, fsImpl: typeof nodeFs): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of candidates) {
    if (!raw) continue;
    const resolved = path.resolve(raw);
    const key = process.platform === "win32" ? resolved.toLowerCase() : resolved;
    if (seen.has(key) || !fsImpl.existsSync(resolved)) continue;
    seen.add(key);
    out.push(resolved);
  }
  return out;
}

export function createSystemRouter(deps: SystemRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const fetchFn = deps.fetch ?? globalThis.fetch;
  const getHomedir = deps.homedir ?? nodeOs.homedir;
  const now = deps.now ?? Date.now;
  const verifyTimeoutMs = deps.verifyTimeoutMs ?? DEFAULT_VERIFY_TIMEOUT_MS;
  const smallJson = express.json({ limit: "1mb" });
  const settingsJson = express.json({ limit: "10mb" });

  const getAppCacheEntries = (): Array<{ root: string; dir: string }> => {
    const roots = collectUniqueDirs([deps.paths.appDataDir], fsImpl);
    const entries: Array<{ root: string; dir: string }> = [];
    const seen = new Set<string>();
    for (const root of roots) {
      if (isSymlink(root, fsImpl)) continue;
      for (const subdir of APP_CACHE_SUBDIRS) {
        const candidate = path.join(root, subdir);
        const key = process.platform === "win32" ? candidate.toLowerCase() : candidate;
        if (seen.has(key) || !fsImpl.existsSync(candidate) || isSymlink(candidate, fsImpl)) continue;
        seen.add(key);
        entries.push({ root, dir: candidate });
      }
    }
    return entries;
  };

  // Only inspect an explicitly injected tmpdir so isolated instances never touch shared os.tmpdir().
  const getOtaDemoZipPath = (): string | null =>
    deps.tmpdir ? path.join(deps.tmpdir(), "catcut-demo-ota.zip") : null;

  const getAppCacheSize = (): number => {
    let total = 0;
    for (const { root, dir } of getAppCacheEntries()) {
      total += dirSizeNoSymlinks(dir, root, fsImpl);
    }
    try {
      const zipPath = getOtaDemoZipPath();
      if (zipPath && fsImpl.existsSync(zipPath) && !isSymlink(zipPath, fsImpl)) {
        const stat = fsImpl.lstatSync(zipPath);
        if (stat.isFile()) total += stat.size;
      }
    } catch {
      // Ignore transient temp zip errors.
    }
    return total;
  };

  const clearAppCache = (): number => {
    let freed = 0;
    for (const { root, dir } of getAppCacheEntries()) {
      freed += clearDirSafe(dir, root, fsImpl);
    }
    try {
      const zipPath = getOtaDemoZipPath();
      if (zipPath && fsImpl.existsSync(zipPath) && !isSymlink(zipPath, fsImpl)) {
        const stat = fsImpl.lstatSync(zipPath);
        if (stat.isFile()) {
          freed += stat.size;
          fsImpl.unlinkSync(zipPath);
        }
      }
    } catch {
      // Ignore locked temp zip.
    }
    return freed;
  };

  const getSettingsExtras = (): Record<string, unknown> => {
    const current = deps.settings.read();
    const defaultFootageDrafts = path.join(deps.paths.appDataDir, "Footage Projects");
    const defaultFootageExport = path.join(path.dirname(deps.paths.appDataDir), "Footage Videos");
    const footageDraftsDir = normalizeFootageDir(
      current.footageDraftsDir || current.footageDir,
      defaultFootageDrafts,
      "Footage Projects",
    );
    const footageExportDir = normalizeFootageDir(
      current.footageExportDir,
      defaultFootageExport,
      "Footage Videos",
    );

    let audioCount = 0;
    try {
      const audioDir = deps.paths.audioDraftsDir;
      if (fsImpl.existsSync(audioDir)) {
        audioCount = fsImpl.readdirSync(audioDir).filter((name) => AUDIO_FILE_RE.test(name)).length;
      }
    } catch {
      audioCount = 0;
    }

    let footageProjectCount = 0;
    const knownFootage = Array.isArray(current.knownFootageDirs) ? current.knownFootageDirs : [];
    const footageRoots = collectUniqueDirs([footageDraftsDir, defaultFootageDrafts, ...knownFootage], fsImpl);
    const seenProjects = new Set<string>();
    for (const root of footageRoots) {
      try {
        for (const entry of fsImpl.readdirSync(root, { withFileTypes: true })) {
          if (!entry.isDirectory() || isSymlink(path.join(root, entry.name), fsImpl)) continue;
          const cfgPath = path.join(root, entry.name, "project_config.json");
          if (!fsImpl.existsSync(cfgPath)) continue;
          const key = process.platform === "win32" ? cfgPath.toLowerCase() : cfgPath;
          if (seenProjects.has(key)) continue;
          seenProjects.add(key);
          footageProjectCount += 1;
        }
      } catch {
        // Ignore unreadable footage root.
      }
    }

    return {
      audioCount,
      footageDraftsDir,
      footageExportDir,
      footageProjectCount,
      resolvedAutoDevice: deps.runtime.getResolvedAutoTtsDevice(),
    };
  };

  router.get("/api/system/paths", (_req, res) => {
    const home = getHomedir().replace(/\\/g, "/");
    const downloads = path.join(getHomedir(), "Downloads").replace(/\\/g, "/");
    res.json({ home, downloads });
  });

  router.get("/api/font-favorites", (_req, res) => {
    res.json({ favorites: deps.settings.readFontFavorites() });
  });

  router.post("/api/font-favorites", smallJson, (req, res) => {
    try {
      const { favorites } = (req.body ?? {}) as { favorites?: unknown };
      if (!Array.isArray(favorites)) {
        sendError(res, 400, "favorites must be an array of font IDs");
        return;
      }
      const saved = deps.settings.writeFontFavorites(favorites.map((item) => String(item)));
      res.json({ success: true, favorites: saved });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to save font favorites"));
    }
  });

  router.get("/api/favorites", (_req, res) => {
    res.json(deps.settings.readAppFavorites());
  });

  router.post("/api/favorites", smallJson, (req, res) => {
    try {
      const parsed = AppFavoritesPatchSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        sendError(res, 400, "Invalid favorites payload");
        return;
      }
      const saved = deps.settings.writeAppFavorites(parsed.data);
      res.json({ success: true, favorites: saved });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to save favorites"));
    }
  });

  router.get("/api/settings", (_req, res) => {
    res.json(deps.settings.readMasked(getSettingsExtras()));
  });

  router.post("/api/settings", settingsJson, (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const patch: Record<string, unknown> = {};
      if (body.draftsDir !== undefined) patch.draftsDir = String(body.draftsDir);
      if (body.downloadDir !== undefined) patch.downloadDir = String(body.downloadDir);
      if (body.audioDraftsDir !== undefined) patch.audioDraftsDir = String(body.audioDraftsDir);
      if (body.footageDraftsDir !== undefined) {
        patch.footageDir = String(body.footageDraftsDir);
        patch.footageDraftsDir = String(body.footageDraftsDir);
      }
      if (body.footageExportDir !== undefined) patch.footageExportDir = String(body.footageExportDir);
      if (body.materialsDir !== undefined) patch.materialsDir = String(body.materialsDir);
      if (body.videoRecordDir !== undefined) patch.videoRecordDir = String(body.videoRecordDir);
      if (body.apiKey !== undefined) patch.apiKey = body.apiKey;
      if (body.model !== undefined) patch.selectedModel = body.model;
      if (body.captionModel !== undefined) patch.selectedCaptionModel = body.captionModel;
      if (body.selectedCaptionModel !== undefined) patch.selectedCaptionModel = body.selectedCaptionModel;
      if (body.models !== undefined) patch.models = body.models;
      if (body.isProxyEnabled !== undefined) patch.isProxyEnabled = Boolean(body.isProxyEnabled);
      if (body.proxyResolution !== undefined) patch.proxyResolution = String(body.proxyResolution);
      if (body.cachePolicy !== undefined) patch.cachePolicy = String(body.cachePolicy);
      if (body.cacheDays !== undefined) patch.cacheDays = Number(body.cacheDays);
      if (body.isAutoRotationEnabled !== undefined) patch.isAutoRotationEnabled = Boolean(body.isAutoRotationEnabled);
      if (body.rotationStrategy !== undefined) patch.rotationStrategy = String(body.rotationStrategy);
      if (body.aiKeys !== undefined) patch.aiKeys = body.aiKeys;
      if (body.isDeleteAction !== undefined) patch.isDeleteAction = Boolean(body.isDeleteAction);
      if (
        body.voiceAiKeys !== undefined &&
        body.voiceAiKeys !== null &&
        typeof body.voiceAiKeys === "object" &&
        !Array.isArray(body.voiceAiKeys)
      ) {
        patch.voiceAiKeys = body.voiceAiKeys;
      }
      if (body.ttsSettings !== undefined) patch.ttsSettings = body.ttsSettings;
      if (body.importedAudio !== undefined) patch.importedAudio = body.importedAudio;
      if (body.language !== undefined) patch.language = body.language === "vi" ? "vi" : "en";
      if (body.defaultFrameRate !== undefined) {
        patch.defaultFrameRate = Number(body.defaultFrameRate) === 60 ? 60 : 30;
      }
      if (body.defaultImageDuration !== undefined && Number.isFinite(Number(body.defaultImageDuration))) {
        patch.defaultImageDuration = Math.max(
          0.5,
          Math.min(30, Number.parseFloat(Number(body.defaultImageDuration).toFixed(1))),
        );
      }
      if (body.telemetryEnabled !== undefined) patch.telemetryEnabled = Boolean(body.telemetryEnabled);
      if (body.r2PublicDomain !== undefined) {
        const trimmed = String(body.r2PublicDomain ?? "").trim().replace(/\/+$/, "");
        if (!trimmed) {
          patch.r2PublicDomain = "";
        } else if (!isAllowedServiceUrl(trimmed)) {
          sendError(res, 400, "Invalid R2 public domain URL");
          return;
        } else {
          patch.r2PublicDomain = trimmed;
        }
      }
      if (body.shortcutsConfig !== undefined && body.shortcutsConfig && typeof body.shortcutsConfig === "object") {
        patch.shortcutsConfig = body.shortcutsConfig;
      }

      const saved = deps.settings.write(patch);
      const ttsSettings = body.ttsSettings as { processingDevice?: unknown } | undefined;
      if (ttsSettings?.processingDevice !== undefined) {
        deps.runtime.setConfiguredTtsDevice(ttsSettings.processingDevice);
      }
      res.json({ success: true, settings: maskSettings(saved, getSettingsExtras()) });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to update settings"));
    }
  });

  router.post("/api/verify-and-list-models", smallJson, async (req, res) => {
    const body = (req.body ?? {}) as { apiKey?: unknown; provider?: unknown; baseUrl?: unknown };
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    if (!apiKey || isMaskedSecret(apiKey)) {
      sendError(res, 400, "API Key is required");
      return;
    }

    const provider = typeof body.provider === "string" && body.provider.trim()
      ? body.provider.trim().toLowerCase()
      : "gemini";
    if (provider !== "gemini") {
      sendError(res, 400, `Unsupported provider: ${provider}`);
      return;
    }

    if (body.baseUrl !== undefined) {
      const rawBaseUrl = typeof body.baseUrl === "string" ? body.baseUrl.trim() : "";
      if (rawBaseUrl && !isAllowedGeminiBaseUrl(rawBaseUrl)) {
        sendError(res, 400, "Invalid provider endpoint URL");
        return;
      }
    }
    const baseUrl = DEFAULT_GEMINI_BASE_URL;

    try {
      const response = await fetchFn(`${baseUrl}/v1beta/models`, {
        method: "GET",
        headers: { "x-goog-api-key": apiKey },
        signal: AbortSignal.timeout(verifyTimeoutMs),
        redirect: "error",
      });
      if (!response.ok) {
        let message = `HTTP ${response.status}`;
        try {
          const errPayload = (await response.json()) as { error?: { message?: unknown } | string };
          const apiMsg =
            typeof errPayload?.error === "string"
              ? errPayload.error
              : typeof errPayload?.error?.message === "string"
                ? errPayload.error.message
                : "";
          if (apiMsg.trim()) message = apiMsg.trim();
        } catch {
          // Do not echo raw non-JSON upstream response bodies.
        }
        const safeErr = scrubSecret(message, apiKey).slice(0, 300);
        res.status(400).json({ success: false, error: safeErr || "Invalid API Key or connection error" });
        return;
      }

      const payload = (await response.json()) as {
        models?: Array<{ name?: string; id?: string; displayName?: string }>;
      };
      const rawModels = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.models)
          ? payload.models
          : [];

      let models: GeminiModelEntry[] = rawModels
        .filter((entry) => {
          const id = String(entry?.name || entry?.id || "").toLowerCase();
          const display = String(entry?.displayName || "").toLowerCase();
          const combined = `${id} ${display}`;
          if (
            combined.includes("embedding") ||
            combined.includes("aqa") ||
            combined.includes("bison") ||
            combined.includes("imagen") ||
            combined.includes("tts")
          ) {
            return false;
          }
          return combined.includes("gemini") || combined.includes("banana");
        })
        .map((entry) => {
          const id = String(entry?.name || entry?.id || "").replace(/^models\//, "");
          return { id, name: entry?.displayName || id };
        });

      models = sortGeminiModels(models);
      if (models.length === 0) {
        models = [...DEFAULT_GEMINI_MODELS];
      }

      const current = deps.settings.read();
      deps.settings.write({
        apiKey,
        models,
        selectedModel: current.selectedModel || "gemini-flash-latest",
      });
      res.json({ success: true, models });
    } catch (err) {
      const safeErr = scrubSecret(errorMessage(err, "Invalid API Key or connection error"), apiKey);
      res.status(400).json({ success: false, error: safeErr });
    }
  });

  router.get("/api/system/cache-info", (_req, res) => {
    try {
      const projects = new Map<
        string,
        { id: string; name: string; folderName: string; bytes: number; formattedSize: string }
      >();
      let projectsTotal = 0;
      const roots = collectUniqueDirs([...deps.paths.knownDraftsDirs(), deps.paths.draftsDir], fsImpl);

      for (const root of roots) {
        if (isSymlink(root, fsImpl)) continue;
        let entries: nodeFs.Dirent[];
        try {
          entries = fsImpl.readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory());
        } catch {
          continue;
        }
        for (const entry of entries) {
          if (entry.name.toLowerCase() === "footage_hub") continue;
          const projectDir = path.join(root, entry.name);
          if (isSymlink(projectDir, fsImpl)) continue;
          const cfgPath = path.join(projectDir, "project_config.json");
          if (!fsImpl.existsSync(cfgPath) || isSymlink(cfgPath, fsImpl)) continue;
          try {
            const parsed = JSON.parse(fsImpl.readFileSync(cfgPath, "utf-8")) as { id?: unknown; name?: unknown };
            const validParsedId = typeof parsed.id === "string" && isValidProjectId(parsed.id) ? parsed.id : null;
            const id = validParsedId ?? (isValidProjectId(entry.name) ? entry.name : null);
            if (!id || projects.has(id)) continue;
            const name = typeof parsed.name === "string" && parsed.name ? parsed.name : entry.name;
            let bytes = getProjectCacheSizeSafe(projectDir, projectDir, fsImpl);
            if (validParsedId && !isSymlink(deps.paths.draftsDir, fsImpl)) {
              const altDir = path.join(deps.paths.draftsDir, validParsedId);
              if (
                path.resolve(altDir).toLowerCase() !== path.resolve(deps.paths.draftsDir).toLowerCase() &&
                !isSymlink(altDir, fsImpl) &&
                resolveContainedPath(altDir, [deps.paths.draftsDir], fsImpl) &&
                path.join(altDir, "cache").toLowerCase() !== path.join(projectDir, "cache").toLowerCase() &&
                fsImpl.existsSync(path.join(altDir, "cache"))
              ) {
                bytes += getProjectCacheSizeSafe(altDir, altDir, fsImpl);
              }
            }
            projectsTotal += bytes;
            projects.set(id, {
              id,
              name,
              folderName: path.basename(projectDir),
              bytes,
              formattedSize: formatCacheBytes(bytes),
            });
          } catch {
            // Skip unreadable project configs.
          }
        }
      }

      const sorted = Array.from(projects.values()).sort((a, b) => b.bytes - a.bytes);
      const appBytes = getAppCacheSize();
      const totalBytes = projectsTotal + appBytes;
      res.json({
        totalBytes,
        formattedSize: formatCacheBytes(totalBytes),
        projectCount: sorted.length,
        projects: sorted,
        appCache: { bytes: appBytes, formattedSize: formatCacheBytes(appBytes) },
      });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to read cache info"));
    }
  });

  router.post("/api/settings/reset", smallJson, (_req, res) => {
    try {
      deps.runtime.setConfiguredTtsDevice("auto");
      const reset = deps.settings.reset();
      res.json({
        success: true,
        config: maskSettings(reset, getSettingsExtras()),
      });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to reset settings"));
    }
  });

  router.post("/api/system/clear-app-cache", smallJson, (_req, res) => {
    try {
      const freedBytes = clearAppCache();
      res.json({ success: true, freedBytes, freedFormatted: formatCacheBytes(freedBytes) });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to clear app cache"));
    }
  });

  router.post("/api/system/clear-cache", smallJson, (req, res) => {
    try {
      const body = (req.body ?? {}) as { olderThanDays?: unknown; scope?: unknown };
      const scope = typeof body.scope === "string" ? body.scope : undefined;
      let olderThanDays = 0;
      if (body.olderThanDays !== undefined && body.olderThanDays !== null && body.olderThanDays !== "") {
        const parsedDays = Number(body.olderThanDays);
        if (!Number.isFinite(parsedDays) || parsedDays < 0) {
          sendError(res, 400, "Invalid olderThanDays");
          return;
        }
        olderThanDays = parsedDays;
      }

      let freedBytes = 0;
      if (scope !== "app") {
        const roots = collectUniqueDirs([...deps.paths.knownDraftsDirs(), deps.paths.draftsDir], fsImpl);
        const nowMs = now();
        const olderThanMs = olderThanDays > 0 ? olderThanDays * DAY_MS : 0;
        const visited = new Set<string>();

        for (const root of roots) {
          if (isSymlink(root, fsImpl)) continue;
          let entries: nodeFs.Dirent[];
          try {
            entries = fsImpl.readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory());
          } catch {
            continue;
          }
          for (const entry of entries) {
            if (entry.name.toLowerCase() === "footage_hub") continue;
            const projectDir = path.join(root, entry.name);
            if (isSymlink(projectDir, fsImpl)) continue;
            const cfgPath = path.join(projectDir, "project_config.json");
            if (!fsImpl.existsSync(cfgPath) || isSymlink(cfgPath, fsImpl)) continue;
            let validProjectId: string | null = null;
            try {
              const parsed = JSON.parse(fsImpl.readFileSync(cfgPath, "utf-8")) as { id?: unknown };
              if (typeof parsed.id === "string" && isValidProjectId(parsed.id)) {
                validProjectId = parsed.id;
              }
            } catch {
              // Ignore malformed project config; clear only this folder's cache.
            }
            const cacheDir = path.join(projectDir, "cache");
            const cacheKey = process.platform === "win32" ? cacheDir.toLowerCase() : cacheDir;
            if (visited.has(cacheKey)) continue;
            visited.add(cacheKey);

            freedBytes += clearDirSafe(cacheDir, projectDir, fsImpl, { skipProxies: true, olderThanMs, nowMs });
            if (!olderThanMs) {
              if (validProjectId && !isSymlink(deps.paths.draftsDir, fsImpl)) {
                const altDir = path.join(deps.paths.draftsDir, validProjectId);
                const altCacheDir = path.join(altDir, "cache");
                const altCacheKey = process.platform === "win32" ? altCacheDir.toLowerCase() : altCacheDir;
                if (
                  path.resolve(altDir).toLowerCase() !== path.resolve(deps.paths.draftsDir).toLowerCase() &&
                  !isSymlink(altDir, fsImpl) &&
                  resolveContainedPath(altDir, [deps.paths.draftsDir], fsImpl) &&
                  altCacheKey !== cacheKey &&
                  fsImpl.existsSync(altCacheDir)
                ) {
                  freedBytes += clearDirSafe(altCacheDir, altDir, fsImpl, { skipProxies: true });
                }
              }
              const containedCache = resolveContainedPath(cacheDir, [projectDir], fsImpl);
              if (containedCache && !isSymlink(containedCache, fsImpl)) {
                for (const sub of ["filmstrips", "waveforms"]) {
                  const subDir = path.join(containedCache, sub);
                  if (!fsImpl.existsSync(subDir)) {
                    fsImpl.mkdirSync(subDir, { recursive: true });
                  }
                }
              }
            }
          }
        }
      }

      if (!olderThanDays || scope === "all" || scope === "app") {
        freedBytes += clearAppCache();
      }
      res.json({ success: true, freedBytes, freedFormatted: formatCacheBytes(freedBytes) });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to clear cache"));
    }
  });

  router.get("/api/system/diagnostic-info", async (_req, res) => {
    try {
      const cpus = nodeOs.cpus();
      const totalMem = nodeOs.totalmem();
      const freeMem = nodeOs.freemem();
      const totalMb = Math.round(totalMem / (1024 * 1024));
      const freeMb = Math.round(freeMem / (1024 * 1024));
      const memUsage = process.memoryUsage();
      let encoder = { name: "Detecting...", isGpu: false };
      try {
        const best = await deps.runtime.getBestFastEncoder();
        if (best) encoder = { name: best.name, isGpu: Boolean(best.isGpu) };
      } catch {
        // Keep fallback encoder descriptor.
      }
      res.json({
        cpu: {
          model: cpus[0]?.model || "Generic CPU",
          cores: cpus.length || 1,
          speedMhz: cpus[0]?.speed ?? 0,
        },
        ram: {
          totalMb,
          freeMb,
          usedPercent: totalMb > 0 ? Math.round(((totalMb - freeMb) / totalMb) * 100) : 0,
        },
        process: {
          rssMb: Math.round(memUsage.rss / (1024 * 1024)),
          heapUsedMb: Math.round(memUsage.heapUsed / (1024 * 1024)),
          heapTotalMb: Math.round(memUsage.heapTotal / (1024 * 1024)),
          externalMb: Math.round(memUsage.external / (1024 * 1024)),
          nodeVersion: process.version,
          platform: nodeOs.platform(),
          arch: nodeOs.arch(),
        },
        encoder,
      });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to collect diagnostic info"));
    }
  });

  router.post("/api/benchmark/save-report", settingsJson, (req, res) => {
    try {
      const benchmarksDir = path.join(deps.paths.appDataDir, "benchmarks");
      if (!resolveContainedPath(benchmarksDir, [deps.paths.appDataDir], fsImpl)) {
        sendError(res, 403, "Invalid benchmark directory");
        return;
      }
      fsImpl.mkdirSync(benchmarksDir, { recursive: true });
      const ts = new Date(now()).toISOString().replace(/[:.]/g, "-");
      const fileName = `benchmark_report_${ts}.json`;
      const reportPath = resolveContainedPath(path.join(benchmarksDir, fileName), [benchmarksDir], fsImpl);
      const latestPath = resolveContainedPath(
        path.join(benchmarksDir, "benchmark_report_latest.json"),
        [benchmarksDir],
        fsImpl,
      );
      if (!reportPath || !latestPath || isSymlink(reportPath, fsImpl) || isSymlink(latestPath, fsImpl)) {
        sendError(res, 403, "Invalid benchmark report destination");
        return;
      }
      const serialized = JSON.stringify(req.body ?? {}, null, 2);
      fsImpl.writeFileSync(reportPath, serialized, "utf-8");
      fsImpl.writeFileSync(latestPath, serialized, "utf-8");
      res.json({ success: true, file: fileName, path: latestPath });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to save benchmark report"));
    }
  });

  return router;
}
