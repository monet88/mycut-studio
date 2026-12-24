import nodeChildProcess from "node:child_process";
import nodeFs from "node:fs";
import nodeOs from "node:os";
import path from "node:path";
import express, { type Router } from "express";
import {
  isValidProjectId,
  ProjectCreateRequestSchema,
  ProjectDeleteAssetRequestSchema,
  ProjectLinkMediaRequestSchema,
  ProjectTimelineZoomRequestSchema,
  sanitizeSafeFileName,
  type MediaAsset,
} from "../../shared/contracts";
import { errorMessage, HttpError, sendError } from "../core/errors";
import { isPathInsideRoot, resolveContainedPath, type BackendPaths } from "../core/paths";
import type { SettingsService } from "../core/settings";
import type { ApprovedExportDirStore } from "../export/approved-dirs";
import { ChildProcessRegistry } from "../jobs/registry";
import type { DirectLinkRegistry } from "../media/direct-links";
import type { MediaProbeService } from "../media/ffprobe";
import {
  getProxyPreset,
  isLegacyContainerFormat,
  type ProxyJobQueue,
} from "../media/proxy";
import { authorizeMediaPath, isUnsafeRawPath } from "../media/router";
import { resolveProjectMediaPath } from "./media-path";
import { resolveMediaFilePath, type MediaAssetLike } from "../media/url";
import type { RuntimeService } from "../platform/runtime";
import type { FilmstripTelemetryStore } from "../telemetry/router";
import { handleImportZip, streamRequestToFile } from "./import-zip";
import type { ProjectStore } from "./store";

const AUDIO_EXT_RE = /\.(mp3|wav|ogg|m4a|aac|flac)$/i;
const IMAGE_EXT_RE = /\.(jpg|jpeg|png|gif|webp|svg)$/i;
const PROXY_TAGS = ["proxy360p", "proxy540p", "proxy720p"] as const;
const LINKABLE_MEDIA_EXTS = new Set([
  ".mp4",
  ".mov",
  ".mkv",
  ".webm",
  ".avi",
  ".flv",
  ".wmv",
  ".m4v",
  ".ts",
  ".m2ts",
  ".mts",
  ".mpg",
  ".mpeg",
  ".vob",
  ".3gp",
  ".mp3",
  ".wav",
  ".aac",
  ".flac",
  ".ogg",
  ".m4a",
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".webp",
  ".svg",
]);

export interface ProjectsRouterDeps {
  paths: BackendPaths;
  settings: Pick<SettingsService, "read">;
  projectStore: ProjectStore;
  directLinks?: Pick<DirectLinkRegistry, "isAllowed">;
  approvedExportDirs?: Pick<ApprovedExportDirStore, "getAllowedRoots">;
  proxyQueue?: Pick<ProxyJobQueue, "enqueue" | "cancelTask" | "isTaskPending">;
  mediaProbe?: Pick<MediaProbeService, "probeVideo" | "probeVideoSync" | "probeTiming" | "probeDuration">;
  runtime?: Pick<RuntimeService, "getFFmpegBin" | "getFFprobeBin" | "getSpawnEnv">;
  filmstripTelemetry?: FilmstripTelemetryStore;
  fs?: typeof nodeFs;
  spawn?: typeof nodeChildProcess.spawn;
  execFile?: typeof nodeChildProcess.execFile;
  platform?: NodeJS.Platform;
  tmpdir?: () => string;
  totalMemBytes?: number;
  now?: () => number;
}

export interface ProjectsRouterHandle {
  router: Router;
  getCachedFilmstrip(filePath: string): Buffer | undefined;
  dispose(): void;
}

function safeDecode(raw: unknown): string {
  if (typeof raw !== "string" || !raw) return "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function extractJpegFrames(buffer: Buffer): Buffer[] {
  const frames: Buffer[] = [];
  let start = -1;
  for (let i = 0; i < buffer.length - 1; i += 1) {
    if (buffer[i] === 0xff && buffer[i + 1] === 0xd8) {
      if (start === -1) start = i;
    } else if (buffer[i] === 0xff && buffer[i + 1] === 0xd9 && start !== -1) {
      frames.push(buffer.subarray(start, i + 2));
      start = -1;
      i += 1;
    }
  }
  return frames;
}

function listStemFiles(dir: string, ext: string, fsImpl: typeof nodeFs): string[] {
  if (!fsImpl.existsSync(dir)) return [];
  try {
    return fsImpl
      .readdirSync(dir)
      .filter((name) => name.endsWith(ext))
      .map((name) => name.slice(0, -ext.length));
  } catch {
    return [];
  }
}

function deriveWaveformKey(mediaUrl: string): string {
  let normalized = mediaUrl;
  const match = mediaUrl.match(/[?&]path=([^&]+)/);
  if (match?.[1]) {
    try {
      normalized = decodeURIComponent(match[1]);
    } catch {
      // Keep original URL when query decoding fails.
    }
  }
  const stem = normalized
    .replace(/\\/g, "/")
    .split("?")[0]!
    .replace(/_proxy\w*(?=\.[a-zA-Z0-9]+$)/i, "")
    .replace(/\.[a-zA-Z0-9]+$/, "");
  let hash = 0;
  for (let i = 0; i < stem.length; i += 1) {
    hash = (hash << 5) - hash + stem.charCodeAt(i);
    hash |= 0;
  }
  const tail = (stem.split("/").pop() || "media").replace(/[^a-zA-Z0-9]/g, "_").slice(0, 24);
  return `cc_${tail}_${Math.abs(hash)}`;
}

function safeUnlink(targetPath: string, fsImpl: typeof nodeFs): void {
  try {
    if (fsImpl.existsSync(targetPath) && !fsImpl.lstatSync(targetPath).isSymbolicLink()) {
      fsImpl.unlinkSync(targetPath);
    }
  } catch {
    // Ignore transient unlink errors.
  }
}

function cleanUploadDuplicates(targetDir: string, sanitizedName: string, fsImpl: typeof nodeFs): void {
  if (!fsImpl.existsSync(targetDir)) return;
  try {
    for (const file of fsImpl.readdirSync(targetDir)) {
      if (file === sanitizedName || file.replace(/^\d+_/, "") === sanitizedName) {
        safeUnlink(path.join(targetDir, file), fsImpl);
        const stem = file.replace(/\.[^/.]+$/, "");
        for (const tag of PROXY_TAGS) {
          safeUnlink(path.join(targetDir, `${stem}_${tag}.mp4`), fsImpl);
        }
      }
    }
  } catch {
    // Ignore cleanup failures before saving replacement upload.
  }
}

function cleanAssetDerivedFiles(projectDir: string, assetId: string, fsImpl: typeof nodeFs): void {
  const safeId = sanitizeSafeFileName(assetId);
  if (!safeId) return;
  const proxiesDir = path.join(projectDir, "cache", "proxies");
  for (const tag of PROXY_TAGS) {
    safeUnlink(path.join(proxiesDir, `${safeId}_${tag}.mp4`), fsImpl);
  }
  if (fsImpl.existsSync(proxiesDir)) {
    try {
      for (const file of fsImpl.readdirSync(proxiesDir)) {
        if (file.includes(".tmp_") && file.includes(safeId)) {
          safeUnlink(path.join(proxiesDir, file), fsImpl);
        }
      }
    } catch {
      // Ignore temp proxy cleanup errors.
    }
  }
  const thumbsDir = path.join(projectDir, "thumbnails");
  for (const name of [`${safeId}.webp`, `${safeId}.jpg`, `${safeId}_poster.jpg`, `${safeId}_thumb.jpg`]) {
    safeUnlink(path.join(thumbsDir, name), fsImpl);
  }
}

async function renameWithRetry(src: string, dest: string, fsImpl: typeof nodeFs): Promise<void> {
  const retryable = new Set(["EBUSY", "EPERM", "EACCES"]);
  let lastErr: unknown;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      fsImpl.renameSync(src, dest);
      return;
    } catch (err) {
      lastErr = err;
      const code = (err as NodeJS.ErrnoException)?.code ?? "";
      if (!retryable.has(code) || attempt === 4) throw err;
      await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
    }
  }
  throw lastErr;
}

function findExistingProxy(
  projectDir: string,
  projectId: string,
  stems: string[],
  sourceDir: string | null,
  fsImpl: typeof nodeFs,
): string | null {
  const cacheProxies = path.join(projectDir, "cache", "proxies");
  const candidates: Array<{ dir: string; prefix: string }> = [
    { dir: cacheProxies, prefix: `/projects/${projectId}/cache/proxies/` },
  ];
  if (sourceDir) {
    candidates.push({ dir: sourceDir, prefix: `/projects/${projectId}/videos/` });
  }
  for (const stem of stems) {
    if (!stem) continue;
    for (const tag of ["proxy720p", "proxy540p", "proxy360p"] as const) {
      for (const { dir, prefix } of candidates) {
        const candidate = path.join(dir, `${stem}_${tag}.mp4`);
        try {
          if (fsImpl.existsSync(candidate) && fsImpl.statSync(candidate).size > 100) {
            return candidate;
          }
        } catch {
          // Skip unreadable proxy candidates.
        }
        void prefix;
      }
    }
  }
  return null;
}

function handleRouteError(res: express.Response, err: unknown): void {
  if (err instanceof HttpError) {
    sendError(res, err.status, err.message);
    return;
  }
  sendError(res, 500, errorMessage(err, "Internal Server Error"));
}

export function createProjectsRouter(deps: ProjectsRouterDeps): ProjectsRouterHandle {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const spawnFn = deps.spawn ?? nodeChildProcess.spawn;
  const execFileFn = deps.execFile ?? nodeChildProcess.execFile;
  const now = deps.now ?? Date.now;
  const maxFilmstripEntries = (deps.totalMemBytes ?? nodeOs.totalmem()) / (1024 * 1024 * 1024) <= 6.5 ? 600 : 2_500;
  const filmstripCache = new Map<string, Buffer>();
  const activeChildren = new ChildProcessRegistry();

  const smallJson = express.json({ limit: "10mb" });
  const largeJson = express.json({ limit: "200mb" });

  const setFilmstripCache = (key: string, data: Buffer): void => {
    if (filmstripCache.size >= maxFilmstripEntries && !filmstripCache.has(key)) {
      const oldest = filmstripCache.keys().next().value;
      if (oldest !== undefined) filmstripCache.delete(oldest);
    }
    filmstripCache.set(key, data);
  };

  const ensureHdFilmstripMarker = (dir: string): void => {
    const marker = path.join(dir, ".hd_108x76_v1");
    if (!fsImpl.existsSync(dir)) {
      fsImpl.mkdirSync(dir, { recursive: true });
      try {
        fsImpl.writeFileSync(marker, "1", "utf8");
      } catch {
        // Ignore marker write error.
      }
      return;
    }
    if (fsImpl.existsSync(marker)) return;
    try {
      for (const file of fsImpl.readdirSync(dir)) {
        if (file.endsWith(".jpg")) {
          const full = path.join(dir, file);
          safeUnlink(full, fsImpl);
          filmstripCache.delete(full);
        }
      }
      fsImpl.writeFileSync(marker, "1", "utf8");
    } catch {
      // Ignore cache migration error.
    }
  };

  // Prevent stale error caching on filmstrip endpoints (parity with legacy middleware).
  router.use((req, res, next) => {
    const origSend = res.send.bind(res);
    res.send = function patchedSend(body?: unknown) {
      if (res.statusCode >= 400 && req.path.includes("filmstrip")) {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
      }
      return origSend(body);
    } as typeof res.send;
    next();
  });

  const normalizeCachePath = (p: string): string =>
    (deps.platform ?? process.platform) === "win32" ? path.resolve(p).toLowerCase() : path.resolve(p);

  const evictFilmstripCacheForDir = (projectDir: string): void => {
    const prefixes = [
      normalizeCachePath(path.join(projectDir, "cache", "filmstrips")),
      normalizeCachePath(projectDir),
    ];
    for (const key of Array.from(filmstripCache.keys())) {
      const normKey = normalizeCachePath(key);
      if (prefixes.some((prefix) => normKey === prefix || normKey.startsWith(prefix + path.sep))) {
        filmstripCache.delete(key);
      }
    }
  };

  const requireExistingProjectDir = (projectId: string): string => {
    if (!isValidProjectId(projectId)) {
      throw new HttpError(400, "Invalid project ID");
    }
    const projectDir = deps.projectStore.findExistingProjectDir(projectId);
    if (!projectDir || !fsImpl.existsSync(path.join(projectDir, "project_config.json"))) {
      throw new HttpError(404, "Project not found");
    }
    return projectDir;
  };

  const findProjectMediaFile = (
    projectId: string,
    projectDir: string,
    rawUrl: string,
    assetId?: string,
    mediaAssets: MediaAssetLike[] = [],
  ): string | null =>
    resolveProjectMediaPath({
      projectId,
      projectDir,
      rawUrl,
      assetId,
      mediaAssets,
      paths: deps.paths,
      directLinks: deps.directLinks,
      approvedExportDirs: deps.approvedExportDirs,
      resolveProjectDir: (id) => deps.projectStore.findExistingProjectDir(id),
      fs: fsImpl,
    });

  let posterRevCounter = 0;
  const extractPosterThumbnail = async (opts: {
    projectId: string;
    projectDir: string;
    assetId: string;
    inputPath: string;
    isVideo: boolean;
    isImage: boolean;
    duration?: number;
  }): Promise<string | undefined> => {
    if (!opts.isVideo && !opts.isImage) return undefined;
    if (!deps.runtime && !deps.execFile) return undefined;
    const safeId = sanitizeSafeFileName(opts.assetId);
    if (!safeId) return undefined;
    const thumbsDir = path.join(opts.projectDir, "thumbnails");
    if (!fsImpl.existsSync(thumbsDir)) fsImpl.mkdirSync(thumbsDir, { recursive: true });
    const posterName = `${safeId}_poster.jpg`;
    const posterPath = path.join(thumbsDir, posterName);
    const ffmpegBin = deps.runtime?.getFFmpegBin() ?? "ffmpeg";
    const seekArgs = opts.isVideo ? ["-ss", opts.duration && opts.duration > 0.2 ? "0.1" : "0"] : [];
    const args = [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      ...seekArgs,
      "-i",
      opts.inputPath,
      "-frames:v",
      "1",
      "-vf",
      "scale='min(480,iw)':-2",
      "-q:v",
      "5",
      posterPath,
    ];
    try {
      await new Promise<void>((resolve, reject) => {
        execFileFn(
          ffmpegBin,
          args,
          { timeout: 10_000, windowsHide: true, env: deps.runtime?.getSpawnEnv() ?? process.env },
          (err) => (err ? reject(err) : resolve()),
        );
      });
      if (!fsImpl.existsSync(posterPath)) return undefined;
      const stat = fsImpl.statSync(posterPath);
      if (stat.size <= 0) return undefined;
      posterRevCounter += 1;
      return `/projects/${encodeURIComponent(opts.projectId)}/thumbnails/${encodeURIComponent(posterName)}?t=${Math.round(stat.mtimeMs)}_${posterRevCounter}`;
    } catch {
      return undefined;
    }
  };

  const probeMediaMetadata = async (
    filePath: string,
    kind: { isAudio: boolean; isImage: boolean; isVideo: boolean },
    hints?: { duration?: number; width?: number; height?: number },
  ): Promise<{ duration: number; width: number; height: number; fps: number }> => {
    let duration = hints?.duration && hints.duration > 0 ? hints.duration : 0;
    let width = hints?.width && hints.width > 0 ? hints.width : 0;
    let height = hints?.height && hints.height > 0 ? hints.height : 0;
    let fps = 0;
    if (!deps.mediaProbe) return { duration, width, height, fps };
    if (kind.isAudio) {
      if (duration <= 0) {
        const probed = await deps.mediaProbe.probeDuration(filePath).catch(() => null);
        if (probed && probed > 0) duration = probed;
      }
      return { duration, width, height, fps };
    }
    if (duration <= 0 || width <= 0 || height <= 0 || (kind.isVideo && fps <= 0)) {
      const meta = await deps.mediaProbe.probeVideo(filePath).catch(() => null);
      if (meta) {
        if (!kind.isImage && duration <= 0 && meta.duration > 0) duration = meta.duration;
        if (width <= 0 && meta.displayW > 0) width = meta.displayW;
        if (height <= 0 && meta.displayH > 0) height = meta.displayH;
        if (kind.isVideo && fps <= 0 && meta.fps > 0) fps = meta.fps;
      }
    }
    return { duration, width, height, fps };
  };

  const registerUploadedAsset = async (opts: {
    projectId: string;
    projectDir: string;
    origName: string;
    safeName: string;
    storedName: string;
    storedPath: string;
    subdir: "videos" | "audio" | "images";
    source: string;
    duration?: number;
    resolution?: string;
    isProxyEnabled?: boolean;
  }): Promise<{ asset: Record<string, unknown>; mediaAssets: unknown[] }> => {
    const isAudio = opts.subdir === "audio";
    const isImage = opts.subdir === "images";
    const isVideo = !isAudio && !isImage;
    const encodedProjectId = encodeURIComponent(opts.projectId);
    const url = `/projects/${encodedProjectId}/${opts.subdir}/${encodeURIComponent(opts.storedName)}`;
    const settings = deps.settings.read();
    const proxyRes = opts.resolution || settings.proxyResolution || "720P";
    const preset = getProxyPreset(proxyRes);
    const proxyEnabled = opts.isProxyEnabled !== undefined ? opts.isProxyEnabled : settings.isProxyEnabled;
    const isLegacy = isVideo && isLegacyContainerFormat(opts.storedPath);
    const {
      duration: effectiveDuration,
      width: probedWidth,
      height: probedHeight,
      fps: probedFps,
    } = await probeMediaMetadata(
      opts.storedPath,
      { isAudio, isImage, isVideo },
      { duration: opts.duration },
    );
    const sourceHeight = isVideo ? probedHeight : 0;
    const shouldQueue = isVideo && (isLegacy || (proxyEnabled && (!sourceHeight || sourceHeight >= preset.height)));
    const proxyFileName = `${opts.storedName.replace(/\.[^/.]+$/, "")}_${preset.tag}.mp4`;
    const proxyPath = path.join(opts.projectDir, opts.subdir, proxyFileName);
    const proxyUrl = `/projects/${encodedProjectId}/${opts.subdir}/${encodeURIComponent(proxyFileName)}`;
    const existingCfg = opts.source !== "audio_tab" ? deps.projectStore.readProjectConfig(opts.projectId) : null;
    const existingMedia = existingCfg?.mediaAssets?.find(
      (item) => item.name === opts.origName || item.name === opts.safeName,
    );
    const targetAssetId =
      existingMedia?.id || `proj_media_${now()}_${Math.random().toString(36).slice(2, 6)}`;
    const posterUrl =
      opts.source !== "audio_tab"
        ? await extractPosterThumbnail({
            projectId: opts.projectId,
            projectDir: opts.projectDir,
            assetId: targetAssetId,
            inputPath: opts.storedPath,
            isVideo,
            isImage,
            duration: effectiveDuration,
          })
        : undefined;

    let savedAsset: Record<string, unknown> = {};
    let mediaAssets: unknown[] = [];

    await deps.projectStore.updateConfig(opts.projectId, (cfg) => {
      if (opts.source === "audio_tab") {
        const list = Array.isArray(cfg.importedAudio) ? [...cfg.importedAudio] : [];
        const existingIdx = list.findIndex(
          (item) => item.name === opts.origName || item.name === opts.safeName,
        );
        if (existingIdx !== -1) {
          const prev = list[existingIdx]!;
          savedAsset = {
            ...prev,
            name: opts.safeName,
            url,
            filePath: opts.storedPath,
            duration: effectiveDuration || Number(prev.duration) || 3,
            category: "Imported",
          };
          list[existingIdx] = savedAsset;
        } else {
          savedAsset = {
            id: `audio_imp_${now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: opts.safeName,
            url,
            filePath: opts.storedPath,
            duration: effectiveDuration || 3,
            category: "Imported",
          };
          list.push(savedAsset);
        }
        cfg.importedAudio = list;
        if (Array.isArray(cfg.mediaAssets)) {
          cfg.mediaAssets = cfg.mediaAssets.filter(
            (item) =>
              item.name !== opts.origName &&
              item.name !== opts.safeName &&
              item.filePath !== opts.storedPath,
          );
        }
        mediaAssets = cfg.mediaAssets ?? [];
        return;
      }

      const list: MediaAsset[] = Array.isArray(cfg.mediaAssets) ? [...cfg.mediaAssets] : [];
      const existingIdx = list.findIndex(
        (item) => item.name === opts.origName || item.name === opts.safeName,
      );
      const mediaType = isAudio ? "audio" : isImage ? "image" : "video";
      let nextAsset: MediaAsset;
      if (existingIdx !== -1) {
        const prev = list[existingIdx]!;
        nextAsset = {
          ...prev,
          name: opts.origName,
          type: mediaType,
          source: opts.source || prev.source || "media_tab",
          url,
          filePath: opts.storedPath,
          originalUrl: url,
          proxyUrl: undefined,
          proxyStatus: shouldQueue ? "generating" : "none",
          duration: effectiveDuration || prev.duration,
          width: probedWidth || prev.width,
          height: probedHeight || prev.height,
          fps: probedFps || (typeof prev.fps === "number" ? prev.fps : undefined),
          ...(posterUrl ? { thumbnailUrl: posterUrl } : {}),
        };
        list[existingIdx] = nextAsset;
      } else {
        nextAsset = {
          id: targetAssetId,
          name: opts.origName,
          type: mediaType,
          source: opts.source || "media_tab",
          url,
          filePath: opts.storedPath,
          originalUrl: url,
          proxyUrl: undefined,
          proxyStatus: shouldQueue ? "generating" : "none",
          duration: effectiveDuration || (isAudio ? 20 : 10),
          width: probedWidth || undefined,
          height: probedHeight || undefined,
          fps: probedFps || undefined,
          ...(posterUrl ? { thumbnailUrl: posterUrl } : {}),
        };
        list.push(nextAsset);
      }
      savedAsset = nextAsset;
      cfg.mediaAssets = list;
      mediaAssets = list;
    });

    if (shouldQueue && deps.proxyQueue && opts.source !== "audio_tab") {
      deps.proxyQueue.enqueue({
        projectId: opts.projectId,
        assetId: String(savedAsset.id ?? ""),
        inputPath: opts.storedPath,
        proxyPath,
        proxyPublicUrl: proxyUrl,
        configPath: path.join(opts.projectDir, "project_config.json"),
        resolution: proxyRes,
        silent: isLegacy ? false : !proxyEnabled,
      });
    }

    return { asset: savedAsset, mediaAssets };
  };

  router.get("/api/projects", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    try {
      res.json({ projects: deps.projectStore.listProjects() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post("/api/projects/create", smallJson, (req, res) => {
    try {
      const parsed = ProjectCreateRequestSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        sendError(res, 400, "Invalid project create payload");
        return;
      }
      const project = deps.projectStore.createProject(parsed.data.name);
      res.json({ success: true, project });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post("/api/projects/import-zip", (req, res) => {
    void handleImportZip(req, res, {
      projectStore: deps.projectStore,
      mediaProbe: deps.mediaProbe,
      fs: fsImpl,
      execFile: execFileFn,
      platform: deps.platform,
      tmpdir: deps.tmpdir,
      now,
    });
  });

  router.get("/api/projects/:id/audit-media", async (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const isProxyEnabled =
        req.query.isProxyEnabled !== undefined ? req.query.isProxyEnabled === "true" : undefined;
      const { hasChanges, projectConfig } = await deps.projectStore.auditProjectMedia(projectId, { isProxyEnabled });
      res.json({
        success: true,
        hasChanges,
        mediaAssets: projectConfig.mediaAssets ?? [],
        overlayClips: projectConfig.overlayClips ?? [],
        segments: projectConfig.segments ?? [],
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get("/api/projects/:id", (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const projectDir = deps.projectStore.findExistingProjectDir(projectId);
      if (!projectDir || !fsImpl.existsSync(path.join(projectDir, "project_config.json"))) {
        sendError(res, 404, "Project not found");
        return;
      }
      const project = deps.projectStore.readProjectConfig(projectId);
      if (!project) {
        sendError(res, 404, "Project not found");
        return;
      }
      const listDir = (dir: string): string[] => {
        if (!fsImpl.existsSync(dir)) return [];
        try {
          return fsImpl.readdirSync(dir);
        } catch {
          return [];
        }
      };
      const filmstripsDir = path.join(projectDir, "cache", "filmstrips");
      if (fsImpl.existsSync(filmstripsDir)) ensureHdFilmstripMarker(filmstripsDir);
      res.json({
        project,
        files: {
          videos: listDir(path.join(projectDir, "videos")),
          audio: listDir(path.join(projectDir, "audio")),
          images: listDir(path.join(projectDir, "images")),
        },
        cache: {
          filmstrips: listStemFiles(filmstripsDir, ".jpg", fsImpl),
          waveforms: listStemFiles(path.join(projectDir, "cache", "waveforms"), ".json", fsImpl),
          bootstraps: listStemFiles(path.join(projectDir, "cache", "bootstrap"), ".jpg", fsImpl),
          timings: deps.projectStore.readMediaTimings(projectDir),
        },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get("/api/projects/:id/proxy-status", (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const projectDir = deps.projectStore.findExistingProjectDir(projectId);
      if (!projectDir || !fsImpl.existsSync(path.join(projectDir, "project_config.json"))) {
        sendError(res, 404, "Project not found");
        return;
      }
      const cfg = deps.projectStore.readProjectConfig(projectId);
      if (!cfg) {
        sendError(res, 404, "Project not found");
        return;
      }
      const videosDir = path.join(projectDir, "videos");
      const cacheProxiesDir = path.join(projectDir, "cache", "proxies");
      const preset = getProxyPreset(deps.settings.read().proxyResolution);
      const mediaAssets = (cfg.mediaAssets ?? []).map((asset) => {
        if (asset.type !== "video") return asset;
        const safeId = sanitizeSafeFileName(asset.id) ?? "";
        const rawUrlPath = String(asset.url ?? "").split(/[?#]/, 1)[0]!.replace(/^\//, "");
        let decodedUrlPath = rawUrlPath;
        try {
          decodedUrlPath = decodeURIComponent(rawUrlPath);
        } catch {
          decodedUrlPath = rawUrlPath;
        }
        const rawBase = path.basename(decodedUrlPath).replace(/\.[^/.]+$/, "");
        if (typeof asset.proxyUrl === "string" && asset.proxyUrl) {
          const resolvedProxy = resolveMediaFilePath({ url: asset.proxyUrl, assetId: asset.id }, cfg.mediaAssets as MediaAssetLike[], {
            projectId,
            resolveProjectDir: (id) => deps.projectStore.findExistingProjectDir(id),
            fs: fsImpl,
          });
          if (resolvedProxy && fsImpl.existsSync(resolvedProxy) && fsImpl.statSync(resolvedProxy).size > 1_000) {
            return { ...asset, proxyStatus: "ready" };
          }
        }
        let foundUrl: string | null = null;
        for (const stem of [rawBase, safeId]) {
          if (!stem) continue;
          for (const tag of PROXY_TAGS) {
            for (const [dir, prefix] of [
              [videosDir, `/projects/${encodeURIComponent(projectId)}/videos/`],
              [cacheProxiesDir, `/projects/${encodeURIComponent(projectId)}/cache/proxies/`],
            ] as const) {
              const candidate = path.join(dir, `${stem}_${tag}.mp4`);
              try {
                if (fsImpl.existsSync(candidate) && fsImpl.statSync(candidate).size > 1_000) {
                  foundUrl = `${prefix}${encodeURIComponent(`${stem}_${tag}.mp4`)}`;
                  break;
                }
              } catch {
                // Skip unreadable candidate.
              }
            }
            if (foundUrl) break;
          }
          if (foundUrl) break;
        }
        if (foundUrl) return { ...asset, proxyUrl: foundUrl, proxyStatus: "ready" };
        const expectedProxyPath = asset.isDirectLink
          ? path.join(cacheProxiesDir, `${safeId}_${preset.tag}.mp4`)
          : path.join(videosDir, `${rawBase}_${preset.tag}.mp4`);
        return {
          ...asset,
          proxyStatus: deps.proxyQueue?.isTaskPending(expectedProxyPath) ? "generating" : "none",
        };
      });
      res.json({ success: true, mediaAssets });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post("/api/projects/:id/save", largeJson, async (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const project = await deps.projectStore.saveProject(projectId, req.body);
      res.json({ success: true, project });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.delete("/api/projects/:id", async (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const existingDir = deps.projectStore.findExistingProjectDir(projectId);
      await deps.projectStore.deleteProject(projectId);
      if (existingDir) evictFilmstripCacheForDir(existingDir);
      res.json({ success: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post("/api/projects/:id/duplicate", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    try {
      const projectId = String(req.params.id ?? "");
      const project = await deps.projectStore.duplicateProject(projectId);
      res.json({ success: true, project });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post("/api/projects/:id/touch-open", smallJson, async (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const projectDir = deps.projectStore.findExistingProjectDir(projectId);
      if (!projectDir || !fsImpl.existsSync(path.join(projectDir, "project_config.json"))) {
        sendError(res, 404, "Project not found");
        return;
      }
      const lastOpenedAt = new Date(now()).toISOString();
      await deps.projectStore.updateConfig(
        projectId,
        (cfg) => {
          cfg.lastOpenedAt = lastOpenedAt;
        },
        { preserveUpdatedAt: true },
      );
      res.json({ success: true, lastOpenedAt });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post("/api/projects/:id/timeline-zoom", smallJson, async (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const parsed = ProjectTimelineZoomRequestSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        sendError(res, 400, "Invalid timelineZoom");
        return;
      }
      const clamped = Math.max(0.05, Math.min(25_920, parsed.data.timelineZoom));
      const projectDir = deps.projectStore.findExistingProjectDir(projectId);
      if (!projectDir || !fsImpl.existsSync(path.join(projectDir, "project_config.json"))) {
        sendError(res, 404, "Project not found");
        return;
      }
      await deps.projectStore.updateConfig(
        projectId,
        (cfg) => {
          cfg.timelineZoom = clamped;
        },
        { preserveUpdatedAt: true },
      );
      res.json({ success: true, timelineZoom: clamped });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post("/api/projects/:id/upload-stream", async (req, res) => {
    let tmpPath: string | null = null;
    try {
      const projectId = String(req.params.id ?? "");
      if (!isValidProjectId(projectId)) {
        sendError(res, 400, "Invalid project ID");
        return;
      }
      const origName = safeDecode(req.query.name ?? req.headers["x-file-name"] ?? "file");
      const safeName = sanitizeSafeFileName(origName);
      if (!safeName) {
        sendError(res, 400, "Invalid file name");
        return;
      }
      const type = String(req.query.type ?? req.headers["x-file-type"] ?? "video");
      const source = String(req.query.source ?? req.headers["x-file-source"] ?? "media_tab");
      const duration = Number.parseFloat(String(req.query.duration ?? req.headers["x-file-duration"] ?? "0")) || 0;
      const projectName = String(req.query.projectName ?? req.headers["x-project-name"] ?? "").trim() || undefined;
      const resolution = String(req.query.resolution ?? req.headers["x-proxy-resolution"] ?? "").trim() || undefined;
      const isProxyEnabled =
        req.query.isProxyEnabled !== undefined ? req.query.isProxyEnabled === "true" : undefined;

      const projectDir =
        deps.projectStore.findExistingProjectDir(projectId, projectName) ??
        deps.projectStore.ensureProjectDir(projectId, projectName || "1013");
      const isAudio = type === "audio" || AUDIO_EXT_RE.test(origName);
      const isImage = type === "image" || IMAGE_EXT_RE.test(origName);
      const subdir: "audio" | "images" | "videos" = isAudio ? "audio" : isImage ? "images" : "videos";
      const targetDir = path.join(projectDir, subdir);
      if (!fsImpl.existsSync(targetDir)) fsImpl.mkdirSync(targetDir, { recursive: true });

      const storedName = `${now()}_${safeName}`;
      const storedPath = path.join(targetDir, storedName);
      const candidateTmp = path.join(targetDir, `.tmp_${now()}_${Math.random().toString(36).slice(2)}_${safeName}`);
      if (!isPathInsideRoot(targetDir, storedPath) || !isPathInsideRoot(targetDir, candidateTmp)) {
        sendError(res, 400, "Invalid upload destination");
        return;
      }
      tmpPath = candidateTmp;

      await streamRequestToFile(req, tmpPath, fsImpl);
      cleanUploadDuplicates(targetDir, safeName, fsImpl);
      await renameWithRetry(tmpPath, storedPath, fsImpl);
      tmpPath = null;

      const { asset, mediaAssets } = await registerUploadedAsset({
        projectId,
        projectDir,
        origName,
        safeName,
        storedName,
        storedPath,
        subdir,
        source,
        duration,
        resolution,
        isProxyEnabled,
      });
      if (!res.headersSent) res.json({ success: true, asset, mediaAssets });
    } catch (err) {
      if (tmpPath) safeUnlink(tmpPath, fsImpl);
      if (!res.headersSent) handleRouteError(res, err);
    }
  });

  router.post("/api/projects/:id/upload", largeJson, async (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      if (!isValidProjectId(projectId)) {
        sendError(res, 400, "Invalid project ID");
        return;
      }
      const body = (req.body ?? {}) as { name?: unknown; base64?: unknown; type?: unknown; source?: unknown; duration?: unknown };
      if (typeof body.name !== "string" || !body.name || typeof body.base64 !== "string" || !body.base64) {
        sendError(res, 400, "Missing file parameters");
        return;
      }
      const origName = body.name;
      const safeName = sanitizeSafeFileName(origName);
      if (!safeName) {
        sendError(res, 400, "Invalid file name");
        return;
      }
      const projectDir =
        deps.projectStore.findExistingProjectDir(projectId) ??
        deps.projectStore.ensureProjectDir(projectId, "Project");
      const type = typeof body.type === "string" ? body.type : "video";
      const source = typeof body.source === "string" ? body.source : "media_tab";
      const isAudio = type === "audio" || AUDIO_EXT_RE.test(origName);
      const isImage = type === "image" || IMAGE_EXT_RE.test(origName);
      const subdir: "audio" | "images" | "videos" = isAudio ? "audio" : isImage ? "images" : "videos";
      const targetDir = path.join(projectDir, subdir);
      if (!fsImpl.existsSync(targetDir)) fsImpl.mkdirSync(targetDir, { recursive: true });
      cleanUploadDuplicates(targetDir, safeName, fsImpl);

      const storedName = `${now()}_${safeName}`;
      const storedPath = path.join(targetDir, storedName);
      if (!isPathInsideRoot(targetDir, storedPath)) {
        sendError(res, 400, "Invalid upload destination");
        return;
      }
      const bytes = Buffer.from(body.base64.replace(/^data:[^;]+;base64,/, ""), "base64");
      fsImpl.writeFileSync(storedPath, bytes);
      const duration = Number.parseFloat(String(body.duration ?? "0")) || 0;
      const { asset, mediaAssets } = await registerUploadedAsset({
        projectId,
        projectDir,
        origName,
        safeName,
        storedName,
        storedPath,
        subdir,
        source,
        duration,
      });
      res.json({ success: true, asset, mediaAssets });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.delete("/api/projects/:id/delete-asset", smallJson, async (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const projectDir = requireExistingProjectDir(projectId);
      const parsed = ProjectDeleteAssetRequestSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        sendError(res, 400, "Invalid delete-asset payload");
        return;
      }
      const { assetId, url } = parsed.data;
      const cfg = deps.projectStore.readProjectConfig(projectId);
      const matchEntry = (item: Record<string, unknown>): boolean => {
        if (assetId && item.id === assetId) return true;
        if (url && (item.url === url || item.originalUrl === url)) return true;
        return false;
      };
      const mediaAsset = (cfg?.mediaAssets ?? []).find((item) =>
        matchEntry(item as Record<string, unknown>),
      );
      const importedAudio = (cfg?.importedAudio ?? []).find((item) =>
        item && typeof item === "object" ? matchEntry(item as Record<string, unknown>) : false,
      ) as Record<string, unknown> | undefined;
      const targetAsset = (mediaAsset ?? importedAudio) as Record<string, unknown> | undefined;

      if (targetAsset) {
        const matchedId = typeof targetAsset.id === "string" ? targetAsset.id : assetId;
        const rawFilePath = typeof targetAsset.filePath === "string" ? targetAsset.filePath : null;
        const resolvedFilePath =
          rawFilePath && !isUnsafeRawPath(rawFilePath) ? path.resolve(rawFilePath) : null;
        const managedSubdirs = ["videos", "audio", "images", "thumbnails"].map((sub) =>
          path.join(projectDir, sub),
        );
        const managedRoots = [...managedSubdirs, deps.paths.uploadsDir];
        const isDirectLink =
          targetAsset.isDirectLink === true ||
          Boolean(
            resolvedFilePath &&
              !managedRoots.some((root) => isPathInsideRoot(root, resolvedFilePath)),
          );

        if (!isDirectLink) {
          const candidates: Array<{ candidate: string; roots: string[] }> = [];
          if (resolvedFilePath) {
            candidates.push({ candidate: resolvedFilePath, roots: managedRoots });
          }
          const assetUrl =
            (typeof targetAsset.url === "string" && targetAsset.url) ||
            (typeof targetAsset.originalUrl === "string" && targetAsset.originalUrl) ||
            url;
          if (assetUrl) {
            const stripped = safeDecode(
              assetUrl
                .split(/[?#]/, 1)[0]!
                .replace(/^https?:\/\/[^/]+/, "")
                .replace(/^\/+/, ""),
            );
            if (stripped.startsWith("projects/")) {
              const rel = stripped.replace(/^projects\/[^/]+\//, "");
              candidates.push({ candidate: path.join(projectDir, rel), roots: managedSubdirs });
            } else if (stripped.startsWith("uploads/")) {
              const base = sanitizeSafeFileName(stripped);
              if (base) {
                candidates.push({
                  candidate: path.join(deps.paths.uploadsDir, base),
                  roots: [deps.paths.uploadsDir],
                });
              }
            }
          }
          for (const { candidate, roots } of candidates) {
            const contained = resolveContainedPath(candidate, roots, fsImpl);
            if (!contained) continue;
            try {
              const lstat = fsImpl.lstatSync(contained);
              if (lstat.isSymbolicLink() || !lstat.isFile()) continue;
            } catch {
              continue;
            }
            safeUnlink(contained, fsImpl);
            const stem = path.basename(contained, path.extname(contained));
            for (const tag of PROXY_TAGS) {
              safeUnlink(path.join(path.dirname(contained), `${stem}_${tag}.mp4`), fsImpl);
            }
            break;
          }
        }

        if (matchedId) {
          deps.proxyQueue?.cancelTask(sanitizeSafeFileName(matchedId) ?? matchedId, projectId);
          cleanAssetDerivedFiles(projectDir, matchedId, fsImpl);
        }
        if (resolvedFilePath) deps.proxyQueue?.cancelTask(resolvedFilePath, projectId);
        if (url) deps.proxyQueue?.cancelTask(url, projectId);

        await deps.projectStore.updateConfig(projectId, (disk) => {
          const matchesTarget = (item: Record<string, unknown>): boolean =>
            (matchedId !== undefined && item.id === matchedId) || matchEntry(item);
          if (Array.isArray(disk.mediaAssets)) {
            disk.mediaAssets = disk.mediaAssets.filter(
              (item) => !matchesTarget(item as Record<string, unknown>),
            );
          }
          if (Array.isArray(disk.importedAudio)) {
            disk.importedAudio = disk.importedAudio.filter(
              (item) => !(item && typeof item === "object" && matchesTarget(item as Record<string, unknown>)),
            );
          }
        });
      }

      res.json({ success: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get("/api/projects/:id/cache-info", (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const projectDir = requireExistingProjectDir(projectId);
      let bytes = deps.projectStore.getCacheSize(projectDir);
      const defaultCache = path.join(deps.paths.draftsDir, projectId, "cache");
      const activeCache = path.join(projectDir, "cache");
      if (defaultCache.toLowerCase() !== activeCache.toLowerCase() && fsImpl.existsSync(defaultCache)) {
        bytes += deps.projectStore.getCacheSize(defaultCache);
      }
      res.json({ bytes, formattedSize: deps.projectStore.formatCacheBytes(bytes) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post("/api/projects/:id/clear-cache", (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const projectDir = requireExistingProjectDir(projectId);
      let freed = deps.projectStore.clearCacheDir(projectDir);
      evictFilmstripCacheForDir(projectDir);
      const defaultProjectDir = path.join(deps.paths.draftsDir, projectId);
      const defaultCache = path.join(defaultProjectDir, "cache");
      const activeCache = path.join(projectDir, "cache");
      if (defaultCache.toLowerCase() !== activeCache.toLowerCase() && fsImpl.existsSync(defaultCache)) {
        freed += deps.projectStore.clearCacheDir(defaultCache);
        evictFilmstripCacheForDir(defaultProjectDir);
      }
      res.json({ success: true, freedBytes: freed, freedFormatted: deps.projectStore.formatCacheBytes(freed) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post("/api/projects/:id/cache/waveform", largeJson, (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const projectDir = requireExistingProjectDir(projectId);
      const { key, peaks, duration } = (req.body ?? {}) as { key?: unknown; peaks?: unknown; duration?: unknown };
      if (typeof key !== "string" || !key || !Array.isArray(peaks)) {
        sendError(res, 400, "Missing key or peaks");
        return;
      }
      const safeKey = sanitizeSafeFileName(key);
      if (!safeKey) {
        sendError(res, 400, "Invalid waveform key");
        return;
      }
      const waveformsDir = path.join(projectDir, "cache", "waveforms");
      if (!fsImpl.existsSync(waveformsDir)) fsImpl.mkdirSync(waveformsDir, { recursive: true });
      const targetPath = path.join(waveformsDir, `${safeKey}.json`);
      if (!isPathInsideRoot(waveformsDir, targetPath)) {
        sendError(res, 400, "Invalid waveform destination");
        return;
      }
      const durNum = Number(duration) > 0 ? Number(duration) : 10;
      const maxPoints = Math.min(36_000, Math.max(800, Math.round(durNum * 300)));
      let outPeaks: number[] = [];
      if (peaks.length > maxPoints * 1.25) {
        const bucket = peaks.length / maxPoints;
        for (let i = 0; i < maxPoints; i += 1) {
          let peak = 0;
          const start = Math.floor(i * bucket);
          const end = Math.min(peaks.length, Math.floor((i + 1) * bucket));
          for (let j = start; j < end; j += 1) {
            const val = Number(peaks[j]) || 0;
            if (val > peak) peak = val;
          }
          outPeaks.push(Math.round(peak * 100) / 100);
        }
      } else {
        outPeaks = peaks.map((p) => Math.round((Number(p) || 0) * 100) / 100);
      }
      fsImpl.writeFileSync(
        targetPath,
        JSON.stringify({ peaks: outPeaks, duration: Number(duration) || 0, cachedAt: now() }),
        "utf8",
      );
      res.json({
        success: true,
        url: `/projects/${encodeURIComponent(projectId)}/cache/waveforms/${encodeURIComponent(`${safeKey}.json`)}`,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post("/api/projects/:id/cache/generate-waveform", smallJson, async (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const projectDir = requireExistingProjectDir(projectId);
      const { mediaUrl, key, assetId } = (req.body ?? {}) as { mediaUrl?: unknown; key?: unknown; assetId?: unknown };
      if (typeof mediaUrl !== "string" || !mediaUrl) {
        sendError(res, 400, "Missing mediaUrl");
        return;
      }
      const waveformsDir = path.join(projectDir, "cache", "waveforms");
      if (!fsImpl.existsSync(waveformsDir)) fsImpl.mkdirSync(waveformsDir, { recursive: true });
      const safeKey =
        (typeof key === "string" && key ? sanitizeSafeFileName(key) : null) ?? deriveWaveformKey(mediaUrl);
      const targetPath = path.join(waveformsDir, `${safeKey}.json`);
      if (!isPathInsideRoot(waveformsDir, targetPath)) {
        sendError(res, 400, "Invalid waveform destination");
        return;
      }
      const waveformPublicUrl = `/projects/${encodeURIComponent(projectId)}/cache/waveforms/${encodeURIComponent(`${safeKey}.json`)}`;
      if (fsImpl.existsSync(targetPath) && fsImpl.statSync(targetPath).size > 20) {
        res.json({ success: true, key: safeKey, url: waveformPublicUrl });
        return;
      }
      const cfg = deps.projectStore.readProjectConfig(projectId);
      const assets = (cfg?.mediaAssets ?? []) as MediaAssetLike[];
      const sourcePath = findProjectMediaFile(
        projectId,
        projectDir,
        mediaUrl,
        typeof assetId === "string" ? assetId : undefined,
        assets,
      );
      if (!sourcePath) {
        sendError(res, 404, "Media file not found on disk");
        return;
      }
      const matched = assets.find(
        (a) =>
          (typeof assetId === "string" && a.id === assetId) ||
          a.url === mediaUrl ||
          a.originalUrl === mediaUrl ||
          a.proxyUrl === mediaUrl,
      );
      const stem = path.basename(sourcePath, path.extname(sourcePath)).replace(/_proxy(360|540|720)p$/i, "");
      const candidateProxy = findExistingProxy(
        projectDir,
        projectId,
        [stem, typeof matched?.id === "string" ? matched.id : ""],
        path.dirname(sourcePath),
        fsImpl,
      );
      const authorizedProxy = candidateProxy ? authorizeMediaPath(candidateProxy, deps, fsImpl) : null;
      const inputPath = authorizedProxy ?? sourcePath;
      const ffmpegBin = deps.runtime?.getFFmpegBin() ?? "ffmpeg";
      const tmpRaw = path.join(waveformsDir, `tmp_${now()}_${Math.random().toString(36).slice(2)}.raw`);
      let aborted = false;
      let child: nodeChildProcess.ChildProcess | null = null;
      const onClose = () => {
        if (!res.writableEnded) {
          aborted = true;
          try {
            child?.kill("SIGTERM");
          } catch {
            // Child already exited.
          }
        }
      };
      res.once("close", onClose);
      try {
        const isSilent = await new Promise<boolean>((resolve, reject) => {
          if (aborted) {
            reject(new Error("Client aborted waveform extraction"));
            return;
          }
          const stderrChunks: Buffer[] = [];
          child = spawnFn(
            ffmpegBin,
            ["-hide_banner", "-loglevel", "error", "-y", "-threads", "1", "-i", inputPath, "-vn", "-ac", "1", "-filter:a", "aresample=1000", "-f", "s16le", tmpRaw],
            { windowsHide: true, env: deps.runtime?.getSpawnEnv() ?? process.env },
          );
          activeChildren.add(child);
          child.stderr?.on("data", (chunk: Buffer) => stderrChunks.push(chunk));
          const timer = setTimeout(() => {
            try {
              child?.kill("SIGTERM");
            } catch {
              // Child already exited.
            }
            reject(new Error("FFmpeg audio extraction timed out"));
          }, 45_000);
          timer.unref?.();
          child.once("close", (code) => {
            clearTimeout(timer);
            if (child) activeChildren.delete(child);
            if (code === 0 && fsImpl.existsSync(tmpRaw)) {
              resolve(false);
              return;
            }
            const stderrText = Buffer.concat(stderrChunks).toString("utf8");
            if (/does not contain any stream|matches no streams|no audio/i.test(stderrText)) {
              resolve(true);
              return;
            }
            reject(new Error("FFmpeg audio extraction failed"));
          });
          child.once("error", (err) => {
            clearTimeout(timer);
            if (child) activeChildren.delete(child);
            reject(err);
          });
        });
        if (isSilent) {
          fsImpl.writeFileSync(
            targetPath,
            JSON.stringify({ key: safeKey, peaks: [], duration: 0, isReal: true, hasAudio: false }),
            "utf8",
          );
          res.json({
            success: true,
            key: safeKey,
            peaks: [],
            duration: 0,
            url: waveformPublicUrl,
          });
          return;
        }
        const raw = fsImpl.readFileSync(tmpRaw);
        const samples = Math.floor(raw.length / 2);
        const duration = samples / 1_000;
        const step = 10;
        const peaksCount = Math.ceil(samples / step);
        const peaks: number[] = [];
        for (let i = 0; i < peaksCount; i += 1) {
          let maxAbs = 0;
          const start = i * step;
          const end = Math.min(samples, start + step);
          for (let j = start; j < end; j += 1) {
            const val = Math.abs(raw.readInt16LE(j * 2));
            if (val > maxAbs) maxAbs = val;
          }
          peaks.push(Math.round((maxAbs / 32_768) * 100) / 100);
        }
        fsImpl.writeFileSync(targetPath, JSON.stringify({ key: safeKey, peaks, duration, isReal: true }), "utf8");
        res.json({
          success: true,
          key: safeKey,
          duration,
          url: waveformPublicUrl,
        });
      } finally {
        res.removeListener("close", onClose);
        safeUnlink(tmpRaw, fsImpl);
      }
    } catch (err) {
      if (!res.headersSent) handleRouteError(res, err);
    }
  });

  router.get("/api/projects/:id/media-timing", async (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const projectDir = requireExistingProjectDir(projectId);
      const videoUrl = String(req.query.videoUrl ?? "");
      const assetId = typeof req.query.assetId === "string" ? req.query.assetId : undefined;
      if (!videoUrl) {
        sendError(res, 400, "Missing videoUrl query parameter");
        return;
      }
      const timings = deps.projectStore.readMediaTimings(projectDir);
      const safeAssetId = assetId ? sanitizeSafeFileName(assetId) ?? "" : "";
      const cached = (safeAssetId && timings[safeAssetId]) || timings[videoUrl];
      if (cached && cached.fpsNum && cached.fpsDen) {
        res.json({ success: true, timing: cached, cached: true });
        return;
      }
      const cfg = deps.projectStore.readProjectConfig(projectId);
      const assets = (cfg?.mediaAssets ?? []) as MediaAssetLike[];
      const sourcePath = findProjectMediaFile(projectId, projectDir, videoUrl, assetId, assets);
      if (!sourcePath) {
        sendError(res, 404, `Video file not found on disk: ${videoUrl}`);
        return;
      }
      const meta = (await deps.mediaProbe?.probeTiming(sourcePath)) ?? null;
      const timing = meta
        ? {
            fps: meta.fps,
            fpsNum: meta.fpsNum,
            fpsDen: meta.fpsDen,
            nbFrames: meta.nbFrames,
            isVfr: meta.isVfr,
            startTime: meta.startTime,
            duration: meta.duration,
          }
        : null;
      if (timing) {
        const keys = [videoUrl];
        if (safeAssetId) keys.push(safeAssetId);
        deps.projectStore.writeMediaTimings(projectDir, keys, timing);
      }
      res.json({ success: true, timing });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post("/api/projects/:id/filmstrip-extract", smallJson, async (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const projectDir = requireExistingProjectDir(projectId);
      const { videoUrl, items, assetId, fpsNum, fpsDen, fps, inlineData } = (req.body ?? {}) as {
        videoUrl?: unknown;
        items?: unknown;
        assetId?: unknown;
        fpsNum?: unknown;
        fpsDen?: unknown;
        fps?: unknown;
        inlineData?: unknown;
      };
      if (typeof videoUrl !== "string" || !videoUrl || !Array.isArray(items) || items.length === 0) {
        sendError(res, 400, "Missing videoUrl or items array");
        return;
      }
      const filmstripsDir = path.join(projectDir, "cache", "filmstrips");
      ensureHdFilmstripMarker(filmstripsDir);
      const cfg = deps.projectStore.readProjectConfig(projectId);
      const assets = (cfg?.mediaAssets ?? []) as MediaAssetLike[];
      const sourcePath = findProjectMediaFile(
        projectId,
        projectDir,
        videoUrl,
        typeof assetId === "string" ? assetId : undefined,
        assets,
      );
      if (!sourcePath) {
        sendError(res, 404, `Video file not found on disk: ${videoUrl}`);
        return;
      }
      const startMs = now();
      deps.filmstripTelemetry?.recordRequest();
      let aborted = false;
      let activeChild: nodeChildProcess.ChildProcess | null = null;
      const onClose = () => {
        if (!res.writableEnded) {
          aborted = true;
          deps.filmstripTelemetry?.recordAbort();
          try {
            activeChild?.kill("SIGTERM");
          } catch {
            // Child already exited.
          }
        }
      };
      res.once("close", onClose);
      try {
        const timing = (await deps.mediaProbe?.probeTiming(sourcePath)) ?? null;
        if (aborted || res.writableEnded || res.destroyed) return;
        const effectiveFps =
          timing && timing.fps > 0
            ? timing.fps
            : Number(fpsNum) > 0 && Number(fpsDen) > 0
              ? Number(fpsNum) / Number(fpsDen)
              : Number(fps) || 30;
        const generatedKeys: string[] = [];
        const results: Array<{ safeKey: string; publicUrl: string; b64?: string }> = [];
        const missing: Array<{ timestamp: number; safeKey: string; targetPath: string; publicUrl: string }> = [];

        for (const rawItem of items) {
          if (!rawItem || typeof rawItem !== "object") continue;
          const item = rawItem as { safeKey?: unknown; diskKey?: unknown; key?: unknown; frameIndex?: unknown; timestamp?: unknown };
          const safeKey = sanitizeSafeFileName(String(item.safeKey ?? item.diskKey ?? item.key ?? ""));
          if (!safeKey) continue;
          const targetPath = path.join(filmstripsDir, `${safeKey}.jpg`);
          if (!isPathInsideRoot(filmstripsDir, targetPath)) continue;
          const publicUrl = `/projects/${encodeURIComponent(projectId)}/cache/filmstrips/${encodeURIComponent(`${safeKey}.jpg`)}`;
          const memHit = filmstripCache.get(targetPath);
          if (memHit && memHit.length > 50) {
            generatedKeys.push(safeKey);
            results.push({ safeKey, publicUrl, b64: inlineData ? memHit.toString("base64") : undefined });
            continue;
          }
          if (fsImpl.existsSync(targetPath) && fsImpl.statSync(targetPath).size > 50) {
            generatedKeys.push(safeKey);
            const data = fsImpl.readFileSync(targetPath);
            setFilmstripCache(targetPath, data);
            results.push({ safeKey, publicUrl, b64: inlineData ? data.toString("base64") : undefined });
            continue;
          }
          const timestamp =
            typeof item.frameIndex === "number" && Number.isFinite(item.frameIndex)
              ? Math.max(0, (Math.max(0, Math.floor(item.frameIndex)) - 0.5) / effectiveFps)
              : Math.max(0, Number(item.timestamp) || 0);
          missing.push({ timestamp, safeKey, targetPath, publicUrl });
        }

        if (missing.length > 0 && deps.runtime) {
          const ffmpegBin = deps.runtime.getFFmpegBin();
          for (let i = 0; i < missing.length; i += 4) {
            if (aborted || res.writableEnded || res.destroyed) break;
            const batch = missing.slice(i, i + 4);
            const args = ["-hide_banner", "-loglevel", "error"];
            const filterParts: string[] = [];
            const mapInputs: string[] = [];
            batch.forEach((entry, idx) => {
              args.push("-ss", entry.timestamp.toFixed(6), "-i", sourcePath);
              filterParts.push(`[${idx}:v]trim=start_frame=0:end_frame=1,setpts=PTS-STARTPTS[v${idx}]`);
              mapInputs.push(`[v${idx}]`);
            });
            filterParts.push(
              `${mapInputs.join("")}concat=n=${batch.length}:v=1:a=0,setpts=N/30/TB,scale=108:76:force_original_aspect_ratio=increase:flags=lanczos,crop=108:76,format=yuv420p[out]`,
            );
            args.push("-filter_complex", filterParts.join(";"), "-map", "[out]", "-fps_mode", "passthrough", "-q:v", "2", "-f", "image2pipe", "-vcodec", "mjpeg", "pipe:1");

            const chunks: Buffer[] = [];
            await new Promise<void>((resolve) => {
              if (aborted) {
                resolve();
                return;
              }
              const child = spawnFn(ffmpegBin, args, {
                windowsHide: true,
                env: deps.runtime?.getSpawnEnv() ?? process.env,
              });
              deps.filmstripTelemetry?.recordSpawn();
              activeChild = child;
              activeChildren.add(child);
              let finished = false;
              const markFinished = () => {
                if (finished) return;
                finished = true;
                deps.filmstripTelemetry?.recordFinish();
              };
              const timer = setTimeout(() => {
                try {
                  child.kill("SIGTERM");
                } catch {
                  // Child already exited.
                }
              }, 30_000);
              timer.unref?.();
              child.stdout?.on("data", (chunk: Buffer) => chunks.push(chunk));
              child.once("close", () => {
                clearTimeout(timer);
                markFinished();
                activeChildren.delete(child);
                if (activeChild === child) activeChild = null;
                resolve();
              });
              child.once("error", () => {
                clearTimeout(timer);
                markFinished();
                activeChildren.delete(child);
                if (activeChild === child) activeChild = null;
                resolve();
              });
            });

            if (aborted) break;
            const frames = extractJpegFrames(Buffer.concat(chunks));
            batch.forEach((entry, idx) => {
              const frame = frames[idx];
              if (frame && frame.length > 50) {
                setFilmstripCache(entry.targetPath, frame);
                fsImpl.writeFileSync(entry.targetPath, frame);
                generatedKeys.push(entry.safeKey);
                results.push({
                  safeKey: entry.safeKey,
                  publicUrl: entry.publicUrl,
                  b64: inlineData ? frame.toString("base64") : undefined,
                });
              }
            });
          }
        }

        if (aborted || res.headersSent || res.writableEnded || res.destroyed) return;
        deps.filmstripTelemetry?.recordCompleted();
        res.json({
          success: true,
          generatedKeys,
          results,
          extractedCount: results.length,
          elapsedMs: now() - startMs,
          timing: timing
            ? {
                fps: timing.fps,
                fpsNum: timing.fpsNum,
                fpsDen: timing.fpsDen,
                nbFrames: timing.nbFrames,
                isVfr: timing.isVfr,
                startTime: timing.startTime,
                duration: timing.duration,
              }
            : null,
        });
      } finally {
        res.removeListener("close", onClose);
      }
    } catch (err) {
      if (!res.headersSent) handleRouteError(res, err);
    }
  });

  router.post("/api/projects/:id/cache/filmstrip", largeJson, (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const projectDir = requireExistingProjectDir(projectId);
      const { key, dataUrl } = (req.body ?? {}) as { key?: unknown; dataUrl?: unknown };
      if (typeof key !== "string" || !key || typeof dataUrl !== "string" || !dataUrl) {
        sendError(res, 400, "Missing key or dataUrl");
        return;
      }
      const safeKey = sanitizeSafeFileName(key);
      if (!safeKey) {
        sendError(res, 400, "Invalid filmstrip key");
        return;
      }
      const filmstripsDir = path.join(projectDir, "cache", "filmstrips");
      ensureHdFilmstripMarker(filmstripsDir);
      const targetPath = path.join(filmstripsDir, `${safeKey}.jpg`);
      if (!isPathInsideRoot(filmstripsDir, targetPath)) {
        sendError(res, 400, "Invalid filmstrip destination");
        return;
      }
      const bytes = Buffer.from(dataUrl.replace(/^data:image\/\w+;base64,/, ""), "base64");
      fsImpl.writeFileSync(targetPath, bytes);
      setFilmstripCache(targetPath, bytes);
      res.json({
        success: true,
        url: `/projects/${encodeURIComponent(projectId)}/cache/filmstrips/${encodeURIComponent(`${safeKey}.jpg`)}`,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post("/api/projects/:id/cache/bootstrap", largeJson, (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const projectDir = requireExistingProjectDir(projectId);
      const { key, dataUrl } = (req.body ?? {}) as { key?: unknown; dataUrl?: unknown };
      if (typeof key !== "string" || !key || typeof dataUrl !== "string" || !dataUrl) {
        sendError(res, 400, "Missing key or dataUrl");
        return;
      }
      const safeKey = sanitizeSafeFileName(key);
      if (!safeKey) {
        sendError(res, 400, "Invalid bootstrap key");
        return;
      }
      const bootstrapDir = path.join(projectDir, "cache", "bootstrap");
      if (!fsImpl.existsSync(bootstrapDir)) fsImpl.mkdirSync(bootstrapDir, { recursive: true });
      const targetPath = path.join(bootstrapDir, `${safeKey}.jpg`);
      if (!isPathInsideRoot(bootstrapDir, targetPath)) {
        sendError(res, 400, "Invalid bootstrap destination");
        return;
      }
      const bytes = Buffer.from(dataUrl.replace(/^data:image\/\w+;base64,/, ""), "base64");
      fsImpl.writeFileSync(targetPath, bytes);
      res.json({
        success: true,
        url: `/projects/${encodeURIComponent(projectId)}/cache/bootstrap/${encodeURIComponent(`${safeKey}.jpg`)}`,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get("/api/projects/:id/cache/manifest", (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const projectDir = requireExistingProjectDir(projectId);
      res.setHeader("Cache-Control", "no-store");
      res.json({
        filmstrips: listStemFiles(path.join(projectDir, "cache", "filmstrips"), ".jpg", fsImpl),
        waveforms: listStemFiles(path.join(projectDir, "cache", "waveforms"), ".json", fsImpl),
        bootstraps: listStemFiles(path.join(projectDir, "cache", "bootstrap"), ".jpg", fsImpl),
        timings: deps.projectStore.readMediaTimings(projectDir),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post("/api/projects/:id/link-media", smallJson, async (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      if (!isValidProjectId(projectId)) {
        sendError(res, 400, "Invalid project ID");
        return;
      }
      const parsed = ProjectLinkMediaRequestSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        sendError(res, 400, "Invalid filePath");
        return;
      }
      const data = parsed.data;
      if (isUnsafeRawPath(data.filePath)) {
        sendError(res, 400, "Invalid filePath");
        return;
      }
      const resolvedFile = path.resolve(data.filePath);
      if (isUnsafeRawPath(resolvedFile)) {
        sendError(res, 400, "Invalid filePath");
        return;
      }
      let lstat: nodeFs.Stats;
      try {
        lstat = fsImpl.lstatSync(resolvedFile);
      } catch {
        sendError(res, 400, `File not found on disk: ${data.filePath}`);
        return;
      }
      if (lstat.isSymbolicLink()) {
        sendError(res, 400, `Symbolic links are not allowed: ${data.filePath}`);
        return;
      }
      let canonicalFile: string;
      let stat: nodeFs.Stats;
      try {
        canonicalFile = fsImpl.realpathSync(resolvedFile);
        if (isUnsafeRawPath(canonicalFile)) {
          sendError(res, 400, "Invalid filePath");
          return;
        }
        stat = fsImpl.statSync(canonicalFile);
      } catch {
        sendError(res, 400, `Cannot read file metadata: ${data.filePath}`);
        return;
      }
      if (!stat.isFile()) {
        sendError(res, 400, `Path is not a regular file: ${data.filePath}`);
        return;
      }
      const ext = path.extname(canonicalFile).toLowerCase();
      if (!LINKABLE_MEDIA_EXTS.has(ext)) {
        sendError(res, 400, `Unsupported media file extension (${ext}): ${data.filePath}`);
        return;
      }
      if (ext === ".ts" && deps.mediaProbe) {
        const meta = await deps.mediaProbe.probeVideo(canonicalFile);
        if (!meta || !meta.formatName.includes("mpegts")) {
          sendError(res, 400, "Rejected .ts file: not a valid MPEG-TS media container.");
          return;
        }
      }

      const projectDir =
        deps.projectStore.findExistingProjectDir(projectId, data.projectName) ??
        deps.projectStore.ensureProjectDir(projectId, data.projectName || "1013");
      const assetName = data.name || path.basename(canonicalFile);
      const isAudio = data.type === "audio" || AUDIO_EXT_RE.test(assetName);
      const isImage = data.type === "image" || IMAGE_EXT_RE.test(assetName);
      const isVideo = !isAudio && !isImage;
      const mediaType = isAudio ? "audio" : isImage ? "image" : "video";

      const { duration, width, height, fps } = await probeMediaMetadata(
        canonicalFile,
        { isAudio, isImage, isVideo },
        {
          duration: Number(data.duration) || 0,
          width: Number(data.width) || 0,
          height: Number(data.height) || 0,
        },
      );

      const assetId =
        data.relinkAssetId || `proj_media_${now()}_${Math.random().toString(36).slice(2, 6)}`;
      const safeId = sanitizeSafeFileName(assetId) ?? `asset_${now()}`;
      const streamUrl = `/api/media/stream?path=${encodeURIComponent(canonicalFile)}`;
      let proxyUrl: string | undefined;
      let proxyQueued = false;

      if (isVideo) {
        const settings = deps.settings.read();
        const resolution = data.resolution || settings.proxyResolution || "720P";
        const preset = getProxyPreset(resolution);
        const proxyEnabled = data.isProxyEnabled !== undefined ? data.isProxyEnabled : settings.isProxyEnabled;
        const isLegacy = isLegacyContainerFormat(canonicalFile);
        const needsProxy = isLegacy || (proxyEnabled && (!height || height >= preset.height));
        if (needsProxy) {
          const proxiesDir = path.join(projectDir, "cache", "proxies");
          if (!fsImpl.existsSync(proxiesDir)) fsImpl.mkdirSync(proxiesDir, { recursive: true });
          const proxyPath = path.join(proxiesDir, `${safeId}_${preset.tag}.mp4`);
          const publicUrl = `/projects/${encodeURIComponent(projectId)}/cache/proxies/${encodeURIComponent(`${safeId}_${preset.tag}.mp4`)}`;
          if (fsImpl.existsSync(proxyPath) && fsImpl.statSync(proxyPath).size > 1_000) {
            proxyUrl = publicUrl;
          } else if (deps.proxyQueue) {
            proxyQueued = true;
            deps.proxyQueue.enqueue({
              projectId,
              assetId,
              inputPath: canonicalFile,
              proxyPath,
              proxyPublicUrl: publicUrl,
              configPath: path.join(projectDir, "project_config.json"),
              resolution,
              sourceHeight: height || undefined,
            });
          }
        }
      }

      const posterUrl = await extractPosterThumbnail({
        projectId,
        projectDir,
        assetId,
        inputPath: canonicalFile,
        isVideo,
        isImage,
        duration,
      });

      const asset: MediaAsset = {
        id: assetId,
        name: assetName,
        type: mediaType,
        url: streamUrl,
        filePath: canonicalFile,
        originalUrl: streamUrl,
        proxyUrl,
        proxyStatus: proxyUrl ? "ready" : proxyQueued ? "generating" : "none",
        duration: duration || (isImage ? 5 : isAudio ? 20 : 10),
        width: width || undefined,
        height: height || undefined,
        fps: fps || undefined,
        ...(posterUrl ? { thumbnailUrl: posterUrl } : {}),
        isDirectLink: true,
      };

      let mediaAssets: MediaAsset[] = [];
      await deps.projectStore.updateConfig(projectId, (cfg) => {
        const list: MediaAsset[] = Array.isArray(cfg.mediaAssets) ? [...cfg.mediaAssets] : [];
        if (data.relinkAssetId) {
          const nextList = list.map((item) => (item.id === data.relinkAssetId ? { ...asset, id: data.relinkAssetId } : item));
          cfg.mediaAssets = nextList;
          mediaAssets = nextList;
          if (Array.isArray(cfg.overlayClips)) {
            cfg.overlayClips = cfg.overlayClips.map((clip) =>
              clip.assetId === data.relinkAssetId
                ? {
                    ...clip,
                    url: streamUrl,
                    originalUrl: streamUrl,
                    proxyUrl: asset.proxyUrl || clip.proxyUrl,
                    proxyStatus: asset.proxyStatus || clip.proxyStatus,
                    name: assetName,
                    isMissing: false,
                    mediaLost: false,
                  }
                : clip,
            );
          }
        } else {
          list.push(asset);
          cfg.mediaAssets = list;
          mediaAssets = list;
        }
      });

      res.json({ success: true, asset, mediaAssets });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return {
    router,
    getCachedFilmstrip: (filePath: string) => filmstripCache.get(filePath),
    dispose(): void {
      filmstripCache.clear();
      activeChildren.dispose();
    },
  };
}
