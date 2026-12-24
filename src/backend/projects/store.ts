import nodeFs from "node:fs";
import path from "node:path";
import {
  isValidProjectId,
  migrateProjectForWrite,
  normalizeProjectOnRead,
  ProjectSaveRequestSchema,
  replaceInvalidFileChars,
  sanitizeSafeFileName,
  WINDOWS_RESERVED_NAME_RE,
  type Project,
} from "../../shared/contracts";
import { HttpError } from "../core/errors";
import {
  isPathInsideRoot,
  resolveCanonicalPath,
  resolveContainedPath,
  type BackendPaths,
} from "../core/paths";
import type { SettingsService } from "../core/settings";
import type { DirectLinkRegistry } from "../media/direct-links";
import { parseMediaStreamPath } from "../media/url";

const PROJECT_SUBDIRS = [
  "videos",
  "audio",
  "images",
  "exports",
  "cache",
  "cache/waveforms",
  "cache/filmstrips",
] as const;

export type ProjectConfigRecord = Project & Record<string, unknown>;

export interface ProjectSizeEstimate {
  bytes: number;
  formatted: string;
}

export interface ProjectStoreDeps {
  paths: BackendPaths;
  settings: Pick<SettingsService, "read">;
  directLinks: DirectLinkRegistry;
  fs?: typeof nodeFs;
  platform?: NodeJS.Platform;
  now?: () => number;
}

interface ConfigCacheEntry {
  mtimeMs: number;
  size: number;
  config: ProjectConfigRecord;
  sizeBytes: number;
  sizeFormatted: string;
}

export interface ProjectStore {
  sanitizeFolderName(name: unknown): string;
  resolveProjectDir(projectId: string, preferredName?: string): string;
  findExistingProjectDir(projectId: string, preferredName?: string): string | null;
  ensureProjectDir(projectId: string, name: string): string;
  renameProjectDir(projectId: string, newName: string): string;
  readProjectConfig(projectId: string): ProjectConfigRecord | null;
  listProjects(): ProjectConfigRecord[];
  createProject(requestedName?: string): ProjectConfigRecord;
  saveProject(projectId: string, body: unknown): Promise<ProjectConfigRecord>;
  deleteProject(projectId: string): Promise<void>;
  duplicateProject(projectId: string): Promise<ProjectConfigRecord>;
  auditProjectMedia(
    projectId: string,
    opts?: { isProxyEnabled?: boolean },
  ): Promise<{ hasChanges: boolean; projectConfig: ProjectConfigRecord }>;
  updateConfig<T = ProjectConfigRecord>(
    projectId: string,
    mutator: (config: ProjectConfigRecord) => T | void | Promise<T | void>,
    opts?: { preserveUpdatedAt?: boolean; preferredName?: string },
  ): Promise<T>;
  readMediaTimings(projectDir: string): Record<string, Record<string, unknown>>;
  writeMediaTimings(projectDir: string, keys: string[], timing: Record<string, unknown>): void;
  estimateProjectSize(project: Record<string, unknown>): ProjectSizeEstimate;
  getDirSize(dirPath: string): number;
  getCacheSize(projectDir: string): number;
  clearCacheDir(projectDir: string): number;
  formatCacheBytes(bytes: number): string;
  consolidateDuplicateProjects(): number;
  syncProjectDirectLinks(projectDir: string, mediaAssets: unknown): void;
  removeProjectDirectLinks(projectDir: string): void;
  dispose(): void;
}

function formatZodIssue(issues: Array<{ path: PropertyKey[]; message: string }>): string {
  const first = issues[0];
  if (!first) return "Invalid project payload";
  const field = first.path.length > 0 ? first.path.map(String).join(".") : "payload";
  return `Invalid ${field}: ${first.message}`;
}

function calcBitrateK(resolution = "1080P", bitrateSetting = "Recommended"): number {
  const res = resolution.toUpperCase();
  const mode = bitrateSetting.toLowerCase();
  let recommended = 8_500;
  if (res.includes("8K")) recommended = 60_000;
  else if (res.includes("4K")) recommended = 32_000;
  else if (res.includes("2K")) recommended = 18_000;
  else if (res.includes("720")) recommended = 5_500;
  else if (res.includes("480")) recommended = 2_500;
  if (mode === "lower") return Math.round(recommended * 0.35);
  if (mode === "higher") return Math.round(recommended * 1.6);
  return recommended;
}

export function estimateProjectSize(project: Record<string, unknown>): ProjectSizeEstimate {
  const duration = Number(project.duration) || 0;
  const overlayClips = Array.isArray(project.overlayClips) ? project.overlayClips : [];
  const segments = Array.isArray(project.segments) ? project.segments : [];
  if (duration <= 0 || (overlayClips.length === 0 && segments.length === 0)) {
    return { bytes: 0, formatted: "0.0M" };
  }
  const exportOpts =
    project.exportOptions && typeof project.exportOptions === "object"
      ? (project.exportOptions as Record<string, unknown>)
      : {};
  const resolution = String(exportOpts.resolution ?? project.resolution ?? "1080p");
  const upperRes = resolution.toUpperCase();
  const height = upperRes.includes("8K")
    ? 4320
    : upperRes.includes("4K")
      ? 2160
      : upperRes.includes("2K")
        ? 1440
        : upperRes.includes("1080")
          ? 1080
          : upperRes.includes("720")
            ? 720
            : 480;
  const fps = Number(exportOpts.fps ?? exportOpts.frameRate) || 30;
  const codec = String(exportOpts.codec ?? "H.264").toUpperCase();
  const format = String(exportOpts.format ?? "mp4").toLowerCase();
  const bitrateSetting = String(exportOpts.bitrate ?? "Recommended");
  let mbps = calcBitrateK(resolution, bitrateSetting) / 1_000;

  const orientation = String(exportOpts.orientation ?? project.orientation ?? "horizontal").toLowerCase();
  let ratio = orientation === "vertical" ? 9 / 16 : 16 / 9;
  const ratioMatch =
    String(exportOpts.aspectRatio ?? project.aspectRatio ?? "").match(/^\s*(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)\s*$/) ??
    String(exportOpts.detectedVideoRatio ?? "").match(/^\s*(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)\s*$/);
  if (ratioMatch && Number(ratioMatch[2]) > 0) {
    ratio = Number(ratioMatch[1]) / Number(ratioMatch[2]);
  }
  const safeRatio = Number.isFinite(ratio) && ratio > 0 ? ratio : 16 / 9;
  const targetW = safeRatio < 1 ? height : Math.round(height * safeRatio);
  const targetH = safeRatio < 1 ? Math.round(height / safeRatio) : height;
  const baselinePixels = Math.max(1, height * Math.round(height * (16 / 9)));
  mbps *= Math.max(0.55, Math.min(1.6, (targetW * targetH) / baselinePixels));
  if (fps >= 50) mbps *= 1.25;
  else if (fps <= 25) mbps *= 0.88;
  if (format === "webm") mbps *= 0.72;
  else if (format === "mov") mbps *= 1.05;
  if (codec.includes("HEVC") || codec.includes("265")) mbps *= 0.65;
  else if (codec.includes("AV1")) mbps *= 0.55;
  mbps *= 0.935;

  const mb = duration * ((mbps + (format === "webm" ? 0.128 : 0.192)) / 8);
  const bytes = Math.round(mb * 1024 * 1024);
  if (mb < 0.05) return { bytes, formatted: "0.0M" };
  if (mb >= 1024) return { bytes, formatted: `${(mb / 1024).toFixed(1)}G` };
  return { bytes, formatted: `${mb.toFixed(1)}M` };
}

export function formatCacheBytes(bytes: number): string {
  if (bytes <= 0) return "0.00 MB";
  const units = ["Bytes", "KB", "MB", "GB", "TB"];
  const idx = Math.floor(Math.log(bytes) / Math.log(1024));
  return idx < 2 ? `${(bytes / (1024 * 1024)).toFixed(2)} MB` : `${(bytes / 1024 ** idx).toFixed(2)} ${units[idx]}`;
}

function rewriteProjectUrls(value: unknown, oldId: string, newId: string): unknown {
  const from = `/projects/${oldId}/`;
  const to = `/projects/${newId}/`;
  if (typeof value === "string") return value.includes(from) ? value.split(from).join(to) : value;
  if (Array.isArray(value)) return value.map((item) => rewriteProjectUrls(item, oldId, newId));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = rewriteProjectUrls(v, oldId, newId);
    }
    return out;
  }
  return value;
}

function rewriteManagedFilePaths(value: unknown, sourceDirs: string[], destDir: string): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => rewriteManagedFilePaths(item, sourceDirs, destDir));
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(record)) {
      if (k === "filePath" && typeof v === "string" && v.trim() && path.isAbsolute(v) && record.isDirectLink !== true) {
        const matchedRoot = sourceDirs.find((srcRoot) => isPathInsideRoot(srcRoot, v));
        if (matchedRoot) {
          out[k] = path.join(destDir, path.relative(matchedRoot, path.resolve(v)));
          continue;
        }
      }
      out[k] = rewriteManagedFilePaths(v, sourceDirs, destDir);
    }
    return out;
  }
  return value;
}

function extractDirectLinkPaths(mediaAssets: unknown): string[] {
  if (!Array.isArray(mediaAssets)) return [];
  const filePaths: string[] = [];
  for (const asset of mediaAssets) {
    const filePath = asset && typeof asset === "object" ? (asset as { filePath?: unknown }).filePath : undefined;
    if (typeof filePath === "string" && filePath.trim()) filePaths.push(filePath);
  }
  return filePaths;
}

function hasVisualMedia(project: Record<string, unknown>): boolean {
  const clips = Array.isArray(project.overlayClips) ? project.overlayClips : [];
  if (
    clips.some((clip) => {
      if (!clip || typeof clip !== "object") return false;
      const c = clip as Record<string, unknown>;
      return !c.disabled && (c.type === "video" || c.type === "image" || Boolean(c.isCompound) || !c.type);
    })
  ) {
    return true;
  }
  const segments = Array.isArray(project.segments) ? project.segments : [];
  return segments.some((seg) => {
    if (!seg || typeof seg !== "object") return false;
    const s = seg as Record<string, unknown>;
    return Boolean(s.matched_video_url || s.url);
  });
}

function findFirstVisualTimeline(project: Record<string, unknown>): Record<string, unknown> | null {
  if (!Array.isArray(project.timelines)) return null;
  for (const tl of project.timelines) {
    if (tl && typeof tl === "object" && hasVisualMedia(tl as Record<string, unknown>)) {
      return tl as Record<string, unknown>;
    }
  }
  return null;
}

function parseJsonObject(raw: string): Record<string, unknown> {
  const parsed = JSON.parse(raw.replace(/^\uFEFF/, "")) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Project config must be a JSON object");
  }
  return parsed as Record<string, unknown>;
}

function sortTimestamp(project: Record<string, unknown>): number {
  const toMs = (value: unknown): number => {
    if (typeof value !== "string" || !value) return 0;
    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  };
  return Math.max(toMs(project.lastOpenedAt), toMs(project.updatedAt), toMs(project.createdAt));
}

export function createProjectStore(deps: ProjectStoreDeps): ProjectStore {
  const fsImpl = deps.fs ?? nodeFs;
  const isWin = (deps.platform ?? process.platform) === "win32";
  const now = deps.now ?? Date.now;

  const dirCache = new Map<string, string>();
  const configCache = new Map<string, ConfigCacheEntry>();
  const writeQueues = new Map<string, Promise<unknown>>();
  let tmpSeq = 0;
  let lastProjectIdMs = 0;
  const nextProjectId = (): string => {
    const ts = Math.max(now(), lastProjectIdMs + 1);
    lastProjectIdMs = ts;
    return `cc_${ts}`;
  };

  const normalizeKey = (target: string): string => (isWin ? target.toLowerCase() : target);

  const canonicalOwnerKey = (projectDir: string): string => {
    const real = resolveCanonicalPath(projectDir, fsImpl) ?? path.resolve(projectDir);
    return normalizeKey(real);
  };

  const syncProjectDirectLinks = (projectDir: string, mediaAssets: unknown): void => {
    deps.directLinks.syncProject(canonicalOwnerKey(projectDir), extractDirectLinkPaths(mediaAssets));
  };

  const removeProjectDirectLinks = (projectDir: string): void => {
    deps.directLinks.removeProject(canonicalOwnerKey(projectDir));
  };

  const sanitizeFolderName = (rawName: unknown): string => {
    if (!rawName || typeof rawName !== "string") return "Project";
    const cleaned = replaceInvalidFileChars(rawName, "").trim().replace(/[. ]+$/, "");
    if (!cleaned || cleaned === "." || cleaned === ".." || WINDOWS_RESERVED_NAME_RE.test(cleaned)) {
      return "Project";
    }
    return cleaned;
  };

  const knownRoots = (): string[] =>
    Array.from(new Set([...deps.paths.knownDraftsDirs(), path.resolve(deps.paths.draftsDir)]));

  const isInsideAnyKnownRoot = (candidate: string): boolean => {
    const resolved = path.resolve(candidate);
    return knownRoots().some((root) => isPathInsideRoot(root, resolved) && normalizeKey(root) !== normalizeKey(resolved));
  };

  const getDirSize = (dirPath: string): number => {
    if (!fsImpl.existsSync(dirPath)) return 0;
    let total = 0;
    try {
      for (const entry of fsImpl.readdirSync(dirPath, { withFileTypes: true })) {
        const full = path.join(dirPath, entry.name);
        if (entry.isDirectory()) total += getDirSize(full);
        else {
          try {
            total += fsImpl.statSync(full).size;
          } catch {
            // Ignore transient stat failures.
          }
        }
      }
    } catch {
      // Ignore unreadable directories.
    }
    return total;
  };

  const getCacheSize = (projectDir: string): number => {
    if (!fsImpl.existsSync(projectDir)) return 0;
    const cacheDir = fsImpl.existsSync(path.join(projectDir, "cache"))
      ? path.join(projectDir, "cache")
      : projectDir;
    if (!fsImpl.existsSync(cacheDir)) return 0;
    let total = 0;
    try {
      for (const entry of fsImpl.readdirSync(cacheDir, { withFileTypes: true })) {
        if (entry.isDirectory() && entry.name.toLowerCase() === "proxies") continue;
        const full = path.join(cacheDir, entry.name);
        if (entry.isDirectory()) total += getDirSize(full);
        else {
          try {
            total += fsImpl.statSync(full).size;
          } catch {
            // Ignore transient stat failures.
          }
        }
      }
    } catch {
      // Ignore unreadable cache dirs.
    }
    return total;
  };

  const clearCacheDir = (projectDir: string): number => {
    if (!fsImpl.existsSync(projectDir)) return 0;
    const cacheDir = fsImpl.existsSync(path.join(projectDir, "cache"))
      ? path.join(projectDir, "cache")
      : projectDir;
    if (!fsImpl.existsSync(cacheDir)) return 0;
    let freed = 0;
    try {
      for (const entry of fsImpl.readdirSync(cacheDir, { withFileTypes: true })) {
        if (entry.isDirectory() && entry.name.toLowerCase() === "proxies") continue;
        const full = path.join(cacheDir, entry.name);
        if (entry.isDirectory()) {
          freed += getDirSize(full);
          try {
            fsImpl.rmSync(full, { recursive: true, force: true });
          } catch {
            // Ignore locked cache files.
          }
        } else {
          try {
            freed += fsImpl.statSync(full).size;
            fsImpl.unlinkSync(full);
          } catch {
            // Ignore locked cache files.
          }
        }
      }
      for (const sub of ["filmstrips", "waveforms"]) {
        const subDir = path.join(cacheDir, sub);
        if (!fsImpl.existsSync(subDir)) fsImpl.mkdirSync(subDir, { recursive: true });
      }
    } catch {
      // Ignore unreadable cache dirs.
    }
    return freed;
  };

  const findExistingProjectDir = (projectId: string, preferredName?: string): string | null => {
    if (!isValidProjectId(projectId)) return null;
    const roots = knownRoots();
    let nameFallback: string | null = null;

    if (preferredName) {
      const safeName = sanitizeFolderName(preferredName);
      for (const root of roots) {
        const dir = path.join(root, safeName);
        const cfgPath = path.join(dir, "project_config.json");
        if (fsImpl.existsSync(cfgPath) && isPathInsideRoot(root, dir)) {
          try {
            const parsed = parseJsonObject(fsImpl.readFileSync(cfgPath, "utf8"));
            if (typeof parsed.id === "string" && parsed.id) dirCache.set(parsed.id, dir);
            if (parsed.id === projectId) return dir;
            if (!nameFallback && parsed.name === projectId) nameFallback = dir;
          } catch {
            // Continue scanning remaining roots.
          }
        }
      }
    }

    const cached = dirCache.get(projectId);
    if (cached) {
      const cfgPath = path.join(cached, "project_config.json");
      if (fsImpl.existsSync(cached) && fsImpl.existsSync(cfgPath) && isInsideAnyKnownRoot(cached)) {
        try {
          const parsed = parseJsonObject(fsImpl.readFileSync(cfgPath, "utf8"));
          if (parsed.id === projectId) return cached;
        } catch {
          // Evict stale entry below.
        }
      }
      dirCache.delete(projectId);
    }

    const safeId = sanitizeFolderName(projectId);
    for (const root of roots) {
      const dir = path.resolve(root, safeId);
      if (!isPathInsideRoot(root, dir) || normalizeKey(dir) === normalizeKey(root)) continue;
      const cfgPath = path.join(dir, "project_config.json");
      if (fsImpl.existsSync(cfgPath)) {
        try {
          const parsed = parseJsonObject(fsImpl.readFileSync(cfgPath, "utf8"));
          if (typeof parsed.id === "string" && parsed.id) dirCache.set(parsed.id, dir);
          if (parsed.id === projectId) return dir;
          if (!nameFallback) nameFallback = dir;
        } catch {
          if (!nameFallback) nameFallback = dir;
        }
      }
    }

    for (const root of roots) {
      if (!fsImpl.existsSync(root)) continue;
      let entries: nodeFs.Dirent[];
      try {
        entries = fsImpl.readdirSync(root, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const dir = path.join(root, entry.name);
        const cfgPath = path.join(dir, "project_config.json");
        if (!fsImpl.existsSync(cfgPath)) continue;
        try {
          const parsed = parseJsonObject(fsImpl.readFileSync(cfgPath, "utf8"));
          if (typeof parsed.id === "string" && parsed.id) dirCache.set(parsed.id, dir);
          if (parsed.id === projectId) return dir;
          if (!nameFallback && parsed.name === projectId) nameFallback = dir;
        } catch {
          // Skip malformed configs while scanning.
        }
      }
    }

    if (nameFallback) return nameFallback;

    for (const root of roots) {
      const dir = path.resolve(root, safeId);
      if (isPathInsideRoot(root, dir) && normalizeKey(dir) !== normalizeKey(root) && fsImpl.existsSync(dir)) {
        return dir;
      }
    }
    return null;
  };

  const resolveProjectDir = (projectId: string, preferredName?: string): string => {
    if (!isValidProjectId(projectId)) {
      throw new HttpError(400, "Invalid project ID");
    }
    const existing = findExistingProjectDir(projectId, preferredName);
    if (existing) return existing;
    return path.resolve(deps.paths.draftsDir, sanitizeFolderName(projectId));
  };

  const writeConfigAtomic = (configPath: string, data: ProjectConfigRecord): ProjectConfigRecord => {
    const validated = migrateProjectForWrite(data) as ProjectConfigRecord;
    const serialized = JSON.stringify(validated, null, 2);
    const tmpPath = `${configPath}.tmp_${process.pid}_${now()}_${++tmpSeq}`;
    try {
      fsImpl.writeFileSync(tmpPath, serialized, "utf8");
      fsImpl.renameSync(tmpPath, configPath);
    } catch {
      try {
        if (fsImpl.existsSync(tmpPath)) fsImpl.unlinkSync(tmpPath);
      } catch {
        // Ignore temp cleanup failures.
      }
      fsImpl.writeFileSync(configPath, serialized, "utf8");
    }
    try {
      const stat = fsImpl.statSync(configPath);
      const size = estimateProjectSize(validated);
      configCache.set(configPath, {
        mtimeMs: stat.mtimeMs,
        size: stat.size,
        config: validated,
        sizeBytes: size.bytes,
        sizeFormatted: size.formatted,
      });
    } catch {
      configCache.delete(configPath);
    }
    return validated;
  };

  const readConfigEntry = (configPath: string): ConfigCacheEntry | null => {
    let stat: nodeFs.Stats;
    try {
      stat = fsImpl.statSync(configPath);
    } catch {
      configCache.delete(configPath);
      return null;
    }
    const cached = configCache.get(configPath);
    if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
      return cached;
    }
    const raw = parseJsonObject(fsImpl.readFileSync(configPath, "utf8"));
    const normalized = normalizeProjectOnRead(raw) as ProjectConfigRecord;
    const size = estimateProjectSize(normalized);
    const entry: ConfigCacheEntry = {
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      config: normalized,
      sizeBytes: size.bytes,
      sizeFormatted: size.formatted,
    };
    configCache.set(configPath, entry);
    return entry;
  };

  const ensureProjectDir = (projectId: string, name: string): string => {
    if (!isValidProjectId(projectId)) {
      throw new HttpError(400, "Invalid project ID");
    }
    const draftsDir = deps.paths.draftsDir;
    if (!fsImpl.existsSync(draftsDir)) {
      fsImpl.mkdirSync(draftsDir, { recursive: true });
    }
    const existing = findExistingProjectDir(projectId, name);
    if (existing) {
      const cfgPath = path.join(existing, "project_config.json");
      if (fsImpl.existsSync(cfgPath)) {
        try {
          if (parseJsonObject(fsImpl.readFileSync(cfgPath, "utf8")).id === projectId) {
            dirCache.set(projectId, existing);
            return existing;
          }
        } catch {
          // Proceed to allocate unique folder.
        }
      }
    }

    const baseFolder = sanitizeFolderName(name || "Project");
    let folderName = baseFolder;
    let projectDir = path.join(draftsDir, folderName);
    if (fsImpl.existsSync(projectDir)) {
      const cfgPath = path.join(projectDir, "project_config.json");
      let sameId = false;
      if (fsImpl.existsSync(cfgPath)) {
        try {
          sameId = parseJsonObject(fsImpl.readFileSync(cfgPath, "utf8")).id === projectId;
        } catch {
          sameId = false;
        }
      }
      if (!sameId) {
        let idx = 1;
        while (fsImpl.existsSync(path.join(draftsDir, `${baseFolder} (${idx})`))) {
          const candidateCfg = path.join(draftsDir, `${baseFolder} (${idx})`, "project_config.json");
          try {
            if (fsImpl.existsSync(candidateCfg) && parseJsonObject(fsImpl.readFileSync(candidateCfg, "utf8")).id === projectId) {
              break;
            }
          } catch {
            // Keep searching for a free suffix.
          }
          idx += 1;
        }
        folderName = `${baseFolder} (${idx})`;
        projectDir = path.join(draftsDir, folderName);
      }
    }

    if (!fsImpl.existsSync(projectDir)) fsImpl.mkdirSync(projectDir, { recursive: true });
    for (const sub of PROJECT_SUBDIRS) {
      const subDir = path.join(projectDir, sub);
      if (!fsImpl.existsSync(subDir)) fsImpl.mkdirSync(subDir, { recursive: true });
    }

    const configPath = path.join(projectDir, "project_config.json");
    if (!fsImpl.existsSync(configPath)) {
      const tsIso = new Date(now()).toISOString();
      const fps = Number(deps.settings.read().defaultFrameRate) === 60 ? 60 : 30;
      const defaultConfig: ProjectConfigRecord = {
        id: projectId,
        name: folderName !== baseFolder ? folderName : name || baseFolder,
        projectDir,
        draftsDir: path.dirname(projectDir),
        createdAt: tsIso,
        updatedAt: tsIso,
        duration: 0,
        orientation: "horizontal",
        resolution: "1080p",
        exportOptions: {
          resolution: "1080p",
          orientation: "horizontal",
          format: "mp4",
          fps,
          aspectRatio: "Original",
        },
        segments: [],
        overlayClips: [],
        audioName: "",
        audioDuration: 0,
        customApiKey: "",
      };
      writeConfigAtomic(configPath, defaultConfig);
    }

    dirCache.set(projectId, projectDir);
    return projectDir;
  };

  const evictDirCacheForPath = (targetDir: string): void => {
    const key = normalizeKey(path.resolve(targetDir));
    for (const [entryKey, entryDir] of Array.from(dirCache.entries())) {
      if (normalizeKey(path.resolve(entryDir)) === key) {
        dirCache.delete(entryKey);
      }
    }
    configCache.delete(path.join(targetDir, "project_config.json"));
  };

  const enqueue = <T>(projectId: string, task: () => Promise<T> | T): Promise<T> => {
    const previous = writeQueues.get(projectId) ?? Promise.resolve();
    let currentPromise!: Promise<T>;
    currentPromise = previous
      .catch(() => {})
      .then(task)
      .finally(() => {
        if (writeQueues.get(projectId) === currentPromise) {
          writeQueues.delete(projectId);
        }
      });
    writeQueues.set(projectId, currentPromise);
    return currentPromise;
  };

  const renameProjectDirUnlocked = (projectId: string, newName: string): string => {
    const safeName = sanitizeFolderName(newName);
    const currentDir = resolveProjectDir(projectId);
    if (!fsImpl.existsSync(currentDir)) return currentDir;
    const currentBase = path.basename(currentDir);
    if (currentBase === safeName) return currentDir;

    const parentDir = path.dirname(currentDir);
    let targetDir = path.join(parentDir, safeName);
    if (fsImpl.existsSync(targetDir) && normalizeKey(targetDir) !== normalizeKey(currentDir)) {
      let idx = 1;
      while (fsImpl.existsSync(path.join(parentDir, `${safeName} (${idx})`))) idx += 1;
      targetDir = path.join(parentDir, `${safeName} (${idx})`);
    }
    if (!isPathInsideRoot(parentDir, targetDir)) return currentDir;

    const oldOwner = canonicalOwnerKey(currentDir);
    const sourceRoots = Array.from(
      new Set([path.resolve(currentDir), resolveCanonicalPath(currentDir, fsImpl) ?? path.resolve(currentDir)]),
    );
    fsImpl.renameSync(currentDir, targetDir);
    try {
      evictDirCacheForPath(currentDir);
      dirCache.set(projectId, targetDir);

      const cfgPath = path.join(targetDir, "project_config.json");
      if (fsImpl.existsSync(cfgPath)) {
        const parsed = parseJsonObject(fsImpl.readFileSync(cfgPath, "utf8")) as ProjectConfigRecord;
        const current = rewriteManagedFilePaths(parsed, sourceRoots, targetDir) as ProjectConfigRecord;
        current.name = newName;
        current.projectDir = targetDir;
        current.draftsDir = parentDir;
        current.updatedAt = new Date(now()).toISOString();
        const saved = writeConfigAtomic(cfgPath, current);
        deps.directLinks.removeProject(oldOwner);
        syncProjectDirectLinks(targetDir, saved.mediaAssets);
      }
      return targetDir;
    } catch (err) {
      try {
        if (fsImpl.existsSync(targetDir) && !fsImpl.existsSync(currentDir)) {
          fsImpl.renameSync(targetDir, currentDir);
        }
      } catch {
        // Best-effort rollback if post-rename config write fails.
      }
      evictDirCacheForPath(targetDir);
      dirCache.set(projectId, currentDir);
      throw err;
    }
  };

  const renameProjectDir = (projectId: string, newName: string): string =>
    renameProjectDirUnlocked(projectId, newName);

  const offloadDataUrlThumbnail = (
    projectId: string,
    projectDir: string,
    thumbId: string,
    suffix: "poster" | "thumb",
    value: unknown,
  ): unknown => {
    if (typeof value !== "string" || !value.startsWith("data:image/")) return value;
    try {
      const thumbsDir = path.join(projectDir, "thumbnails");
      if (!fsImpl.existsSync(thumbsDir)) fsImpl.mkdirSync(thumbsDir, { recursive: true });
      const safeId = sanitizeSafeFileName(thumbId) ?? `thumb_${now()}`;
      const fileName = `${safeId}_${suffix}.jpg`;
      const targetPath = path.join(thumbsDir, fileName);
      if (!isPathInsideRoot(thumbsDir, targetPath)) return value;
      try {
        if (fsImpl.lstatSync(targetPath).isSymbolicLink()) return value;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code !== "ENOENT" && code !== "ENOTDIR") return value;
      }
      const bytes = Buffer.from(value.replace(/^data:[^;]+;base64,/, ""), "base64");
      fsImpl.writeFileSync(targetPath, bytes);
      return `/projects/${encodeURIComponent(projectId)}/thumbnails/${encodeURIComponent(fileName)}`;
    } catch {
      return value;
    }
  };

  const writeProjectCoverDataUrl = (projectId: string, projectDir: string, dataUrl: string): string | null => {
    try {
      const thumbsDir = path.join(projectDir, "thumbnails");
      if (!fsImpl.existsSync(thumbsDir)) fsImpl.mkdirSync(thumbsDir, { recursive: true });
      const coverPath = path.join(thumbsDir, "project_cover.jpg");
      const bytes = Buffer.from(dataUrl.replace(/^data:[^;]+;base64,/, ""), "base64");
      fsImpl.writeFileSync(coverPath, bytes);
      const stat = fsImpl.statSync(coverPath);
      return `/projects/${encodeURIComponent(projectId)}/thumbnails/project_cover.jpg?t=${Math.round(stat.mtimeMs)}`;
    } catch {
      return null;
    }
  };

  const updateConfigUnlocked = async <T = ProjectConfigRecord>(
    projectId: string,
    mutator: (config: ProjectConfigRecord, projectDir: string) => T | void | Promise<T | void>,
    opts: { preserveUpdatedAt?: boolean; preferredName?: string } = {},
  ): Promise<T> => {
    const existingDir = resolveProjectDir(projectId, opts.preferredName);
    const existingCfg = path.join(existingDir, "project_config.json");
    if (!fsImpl.existsSync(existingCfg)) {
      ensureProjectDir(projectId, opts.preferredName || "Project");
    }
    const projectDir = resolveProjectDir(projectId, opts.preferredName);
    const configPath = path.join(projectDir, "project_config.json");
    let loaded: ProjectConfigRecord = {
      id: projectId,
      name: opts.preferredName || projectId,
      duration: 0,
      orientation: "horizontal",
      resolution: "1080p",
      exportOptions: { resolution: "1080p", orientation: "horizontal", format: "mp4", fps: 30, aspectRatio: "Original" },
      segments: [],
      overlayClips: [],
      audioName: "",
      audioDuration: 0,
      customApiKey: "",
    };
    if (fsImpl.existsSync(configPath)) {
      try {
        loaded = normalizeProjectOnRead(parseJsonObject(fsImpl.readFileSync(configPath, "utf8"))) as ProjectConfigRecord;
      } catch (readErr) {
        const bakPath = `${configPath}.bak`;
        if (fsImpl.existsSync(bakPath)) {
          try {
            loaded = normalizeProjectOnRead(parseJsonObject(fsImpl.readFileSync(bakPath, "utf8"))) as ProjectConfigRecord;
          } catch {
            throw readErr;
          }
        } else {
          throw readErr;
        }
      }
    }

    const result = await mutator(loaded, projectDir);
    const nextConfig: ProjectConfigRecord =
      result && typeof result === "object" && !Array.isArray(result)
        ? (result as unknown as ProjectConfigRecord)
        : loaded;

    if (fsImpl.existsSync(configPath) && Array.isArray(loaded.overlayClips) && loaded.overlayClips.length > 0) {
      try {
        fsImpl.copyFileSync(configPath, `${configPath}.bak`);
      } catch {
        // Backup failure must not block saving user edits.
      }
    }

    if (!opts.preserveUpdatedAt) {
      nextConfig.updatedAt = new Date(now()).toISOString();
    }
    const persisted = writeConfigAtomic(configPath, nextConfig);
    syncProjectDirectLinks(projectDir, persisted.mediaAssets);
    return (result === undefined || (result && typeof result === "object" && !Array.isArray(result))
      ? persisted
      : result) as T;
  };

  const updateConfig = <T = ProjectConfigRecord>(
    projectId: string,
    mutator: (config: ProjectConfigRecord) => T | void | Promise<T | void>,
    opts: { preserveUpdatedAt?: boolean; preferredName?: string } = {},
  ): Promise<T> => {
    if (!isValidProjectId(projectId)) {
      return Promise.reject(new HttpError(400, "Invalid project ID"));
    }
    return enqueue(projectId, () => updateConfigUnlocked(projectId, mutator, opts));
  };

  const readProjectConfig = (projectId: string): ProjectConfigRecord | null => {
    if (!isValidProjectId(projectId)) return null;
    const projectDir = findExistingProjectDir(projectId);
    if (!projectDir) return null;
    const configPath = path.join(projectDir, "project_config.json");
    const entry = readConfigEntry(configPath);
    if (!entry) return null;
    return {
      ...entry.config,
      projectDir,
      draftsDir: path.dirname(projectDir),
    };
  };

  const listProjects = (): ProjectConfigRecord[] => {
    const roots = knownRoots().filter((root) => fsImpl.existsSync(root));
    const byId = new Map<string, ProjectConfigRecord>();
    const seenConfigPaths = new Set<string>();

    for (const root of roots) {
      let entries: nodeFs.Dirent[];
      try {
        entries = fsImpl.readdirSync(root, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const projectDir = path.join(root, entry.name);
        const configPath = path.join(projectDir, "project_config.json");
        if (!fsImpl.existsSync(configPath)) continue;
        seenConfigPaths.add(configPath);
        try {
          const cached = readConfigEntry(configPath);
          if (!cached || !cached.config.id || byId.has(cached.config.id)) continue;
          const coverPath = path.join(projectDir, "thumbnails", "project_cover.jpg");
          let thumbnailUrl = cached.config.thumbnailUrl;
          try {
            const coverStat = fsImpl.statSync(coverPath);
            thumbnailUrl = `/projects/${cached.config.id}/thumbnails/project_cover.jpg?t=${Math.round(coverStat.mtimeMs)}`;
          } catch {
            // Keep stored thumbnailUrl when cover file does not exist.
          }
          byId.set(cached.config.id, {
            ...cached.config,
            projectDir,
            draftsDir: root,
            thumbnailUrl,
            sizeBytes: cached.sizeBytes,
            sizeFormatted: cached.sizeFormatted,
          });
        } catch {
          // Skip malformed project configs while listing.
        }
      }
    }

    for (const cachedPath of Array.from(configCache.keys())) {
      if (!seenConfigPaths.has(cachedPath)) {
        configCache.delete(cachedPath);
      }
    }

    return Array.from(byId.values()).sort((a, b) => sortTimestamp(b) - sortTimestamp(a));
  };

  const createProject = (requestedName?: string): ProjectConfigRecord => {
    let finalName = typeof requestedName === "string" ? requestedName.trim() : "";
    if (!finalName) {
      const date = new Date(now());
      const base = `${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
      const existingNames = new Set<string>();
      const draftsDir = deps.paths.draftsDir;
      try {
        if (fsImpl.existsSync(draftsDir)) {
          for (const entry of fsImpl.readdirSync(draftsDir, { withFileTypes: true })) {
            if (!entry.isDirectory()) continue;
            const cfgPath = path.join(draftsDir, entry.name, "project_config.json");
            if (!fsImpl.existsSync(cfgPath)) continue;
            try {
              const cfg = parseJsonObject(fsImpl.readFileSync(cfgPath, "utf8"));
              if (typeof cfg.name === "string" && cfg.name.trim()) existingNames.add(cfg.name.trim());
            } catch {
              // Skip unreadable project configs during auto-naming.
            }
          }
        }
      } catch {
        // Proceed with base MMDD name.
      }
      if (!existingNames.has(base)) {
        finalName = base;
      } else {
        let idx = 1;
        while (existingNames.has(`${base} (${idx})`)) idx += 1;
        finalName = `${base} (${idx})`;
      }
    }

    const projectId = nextProjectId();
    const projectDir = ensureProjectDir(projectId, finalName);
    const configPath = path.join(projectDir, "project_config.json");
    return readConfigEntry(configPath)!.config;
  };

  const saveProject = async (projectId: string, rawBody: unknown): Promise<ProjectConfigRecord> => {
    if (!isValidProjectId(projectId)) {
      throw new HttpError(400, "Invalid project ID");
    }
    const parsedBody = ProjectSaveRequestSchema.safeParse(rawBody ?? {});
    if (!parsedBody.success) {
      throw new HttpError(400, formatZodIssue(parsedBody.error.issues));
    }
    const body = parsedBody.data as Record<string, unknown>;
    const requestedName = typeof body.name === "string" ? body.name.trim() : undefined;
    const { name: _name, mediaAssets: clientMediaAssets, allowEmptyTimeline, ...restPayload } = body;

    return enqueue(projectId, async () => {
      const saved = await updateConfigUnlocked<ProjectConfigRecord>(
        projectId,
        (disk, projectDir) => {
          const diskAssets = Array.isArray(disk.mediaAssets) ? (disk.mediaAssets as Array<Record<string, unknown>>) : [];
          let mergedAssets = diskAssets;
          if (Array.isArray(clientMediaAssets)) {
            const clientMap = new Map<string, Record<string, unknown>>();
            for (const item of clientMediaAssets) {
              if (!item || typeof item !== "object") continue;
              const entry = item as Record<string, unknown>;
              if (entry.id !== undefined) clientMap.set(String(entry.id), entry);
              if (typeof entry.url === "string" && entry.url) clientMap.set(`url_${entry.url}`, entry);
              if (typeof entry.originalUrl === "string" && entry.originalUrl) {
                clientMap.set(`url_${entry.originalUrl}`, entry);
              }
            }
            mergedAssets = diskAssets.map((diskAsset) => {
              const match =
                clientMap.get(String(diskAsset.id)) ??
                (typeof diskAsset.url === "string" ? clientMap.get(`url_${diskAsset.url}`) : undefined) ??
                (typeof diskAsset.originalUrl === "string"
                  ? clientMap.get(`url_${diskAsset.originalUrl}`)
                  : undefined);
              if (!match) return diskAsset;
              const positiveNum = (a: unknown, b: unknown): number | undefined => {
                if (typeof a === "number" && a > 0) return a;
                if (typeof b === "number" && b > 0) return b;
                return undefined;
              };
              // Disk owns filePath/isDirectLink/proxyUrl/proxyStatus to block client path spoofing.
              return {
                ...diskAsset,
                id: diskAsset.id,
                type: diskAsset.type || match.type,
                url: diskAsset.url || match.url,
                originalUrl: diskAsset.originalUrl || match.originalUrl,
                proxyUrl: diskAsset.proxyUrl,
                proxyStatus: diskAsset.proxyStatus || "none",
                canonicalPoster: offloadDataUrlThumbnail(
                  projectId,
                  projectDir,
                  String(diskAsset.id ?? "thumb"),
                  "poster",
                  diskAsset.canonicalPoster || match.canonicalPoster,
                ),
                thumbnailUrl: offloadDataUrlThumbnail(
                  projectId,
                  projectDir,
                  String(diskAsset.id ?? "thumb"),
                  "thumb",
                  match.thumbnailUrl || diskAsset.thumbnailUrl,
                ),
                geminiAnalysis: diskAsset.geminiAnalysis ?? match.geminiAnalysis,
                segments: diskAsset.segments ?? match.segments,
                width: positiveNum(match.width, diskAsset.width),
                height: positiveNum(match.height, diskAsset.height),
              };
            });
          }

          const diskClips = Array.isArray(disk.overlayClips) ? disk.overlayClips : [];
          const diskSegments = Array.isArray(disk.segments) ? disk.segments : [];
          let nextClips = restPayload.overlayClips;
          let nextSegments = restPayload.segments;
          let nextDuration = restPayload.duration;
          const timelines = Array.isArray(restPayload.timelines)
            ? (restPayload.timelines as Array<Record<string, unknown>>)
            : null;
          const hasTimelineContent = Boolean(
            timelines?.some(
              (tl) =>
                (Array.isArray(tl?.overlayClips) && tl.overlayClips.length > 0) ||
                (Array.isArray(tl?.segments) && tl.segments.length > 0),
            ),
          );
          const diskHasContent = diskClips.length > 0 || diskSegments.length > 0;
          const incomingClipsCleared = nextClips === undefined || (Array.isArray(nextClips) && nextClips.length === 0);
          const incomingSegmentsCleared =
            nextSegments === undefined || (Array.isArray(nextSegments) && nextSegments.length === 0);
          const incomingExplicitlyClears =
            (Array.isArray(nextClips) && nextClips.length === 0) ||
            (Array.isArray(nextSegments) && nextSegments.length === 0);

          if (
            diskHasContent &&
            incomingExplicitlyClears &&
            incomingClipsCleared &&
            incomingSegmentsCleared &&
            !allowEmptyTimeline &&
            !hasTimelineContent
          ) {
            nextClips = diskClips;
            nextSegments = diskSegments;
            nextDuration =
              typeof nextDuration === "number" && nextDuration > 0 ? nextDuration : Number(disk.duration) || 0;
          }

          const merged: ProjectConfigRecord = {
            ...disk,
            ...restPayload,
            overlayClips: (nextClips !== undefined ? nextClips : disk.overlayClips) as ProjectConfigRecord["overlayClips"],
            segments: (nextSegments !== undefined ? nextSegments : disk.segments) as ProjectConfigRecord["segments"],
            duration: (nextDuration !== undefined ? nextDuration : disk.duration) as number,
            mediaAssets: mergedAssets as ProjectConfigRecord["mediaAssets"],
            id: projectId,
            name: requestedName || disk.name || projectId,
            projectDir,
            draftsDir: path.dirname(projectDir),
          };
          delete merged.allowEmptyTimeline;

          if (Array.isArray(restPayload.importedSubtitles)) {
            const subtitlesDir = path.join(projectDir, "subtitles");
            const assertSafeSubtitlesDir = (create: boolean): string | null => {
              const realProjectDir = fsImpl.realpathSync(projectDir);
              if (fsImpl.existsSync(subtitlesDir) || create) {
                try {
                  if (fsImpl.lstatSync(subtitlesDir).isSymbolicLink()) {
                    throw new HttpError(403, "Access denied: subtitles directory cannot be a symbolic link");
                  }
                } catch (err) {
                  if (err instanceof HttpError) throw err;
                  const code = (err as NodeJS.ErrnoException)?.code;
                  if (code !== "ENOENT" && code !== "ENOTDIR") {
                    throw new HttpError(403, "Access denied: unable to inspect subtitles directory");
                  }
                  if (!create) return null;
                }
                if (!fsImpl.existsSync(subtitlesDir) && create) {
                  fsImpl.mkdirSync(subtitlesDir, { recursive: true });
                }
                if (!fsImpl.existsSync(subtitlesDir)) return null;
                const realSubtitlesDir = fsImpl.realpathSync(subtitlesDir);
                if (!isPathInsideRoot(realProjectDir, realSubtitlesDir)) {
                  throw new HttpError(403, "Access denied: subtitles directory escapes project root");
                }
                return realSubtitlesDir;
              }
              return null;
            };

            if (restPayload.importedSubtitles.length > 0) {
              const realSubtitlesDir = assertSafeSubtitlesDir(true)!;
              const keptNames = new Set<string>();
              for (const sub of restPayload.importedSubtitles) {
                if (!sub || typeof sub !== "object") continue;
                const entry = sub as Record<string, unknown>;
                const safeName = sanitizeSafeFileName(entry.fileName);
                if (!safeName) continue;
                keptNames.add(safeName);
                if (typeof entry.rawContent === "string" && entry.rawContent.length > 0) {
                  const subPath = path.join(realSubtitlesDir, safeName);
                  if (!isPathInsideRoot(realSubtitlesDir, subPath)) {
                    throw new HttpError(403, "Access denied: subtitle path escapes subtitles directory");
                  }
                  let subExists = false;
                  try {
                    const lstat = fsImpl.lstatSync(subPath);
                    if (lstat.isSymbolicLink()) {
                      throw new HttpError(403, "Access denied: refusing to write subtitle through symbolic link");
                    }
                    subExists = true;
                  } catch (err) {
                    if (err instanceof HttpError) throw err;
                    const code = (err as NodeJS.ErrnoException)?.code;
                    if (code !== "ENOENT" && code !== "ENOTDIR") {
                      throw new HttpError(403, "Access denied: unable to inspect subtitle target");
                    }
                  }
                  if (!subExists) {
                    try {
                      fsImpl.writeFileSync(subPath, entry.rawContent, { encoding: "utf8", flag: "wx" });
                    } catch (err) {
                      if ((err as NodeJS.ErrnoException)?.code !== "EEXIST") throw err;
                    }
                  }
                }
              }
              for (const existingName of fsImpl.readdirSync(realSubtitlesDir)) {
                if (!keptNames.has(existingName)) {
                  try {
                    const candidate = path.join(realSubtitlesDir, existingName);
                    if (isPathInsideRoot(realSubtitlesDir, candidate) && !fsImpl.lstatSync(candidate).isSymbolicLink()) {
                      fsImpl.unlinkSync(candidate);
                    }
                  } catch {
                    // Ignore transient unlink errors.
                  }
                }
              }
              merged.importedSubtitles = restPayload.importedSubtitles.map((sub) => {
                if (!sub || typeof sub !== "object") return sub;
                const { rawContent: _raw, ...meta } = sub as Record<string, unknown>;
                return meta;
              });
            } else {
              const realSubtitlesDir = assertSafeSubtitlesDir(false);
              if (realSubtitlesDir) {
                for (const existingName of fsImpl.readdirSync(realSubtitlesDir)) {
                  try {
                    const candidate = path.join(realSubtitlesDir, existingName);
                    if (isPathInsideRoot(realSubtitlesDir, candidate) && !fsImpl.lstatSync(candidate).isSymbolicLink()) {
                      fsImpl.unlinkSync(candidate);
                    }
                  } catch {
                    // Ignore transient unlink errors.
                  }
                }
              }
              merged.importedSubtitles = [];
            }
          }

          const coverPath = path.join(projectDir, "thumbnails", "project_cover.jpg");
          const uploadedCover =
            typeof restPayload.thumbnailUrl === "string" && restPayload.thumbnailUrl.startsWith("data:image/")
              ? writeProjectCoverDataUrl(projectId, projectDir, restPayload.thumbnailUrl)
              : null;
          const mainHasVisual = hasVisualMedia(merged);
          const fallbackTimeline = mainHasVisual ? null : findFirstVisualTimeline(merged);
          let thumbnailUrl: string | undefined;
          let coverComposited = Boolean(merged.coverComposited);

          if (mainHasVisual || fallbackTimeline) {
            if (uploadedCover) {
              thumbnailUrl = uploadedCover;
              coverComposited = true;
            } else if (fsImpl.existsSync(coverPath)) {
              const coverStat = fsImpl.statSync(coverPath);
              thumbnailUrl = `/projects/${encodeURIComponent(projectId)}/thumbnails/project_cover.jpg?t=${Math.round(coverStat.mtimeMs)}`;
            } else if (typeof disk.thumbnailUrl === "string") {
              thumbnailUrl = disk.thumbnailUrl;
            }
          } else {
            coverComposited = false;
            delete merged.coverSourceUrl;
            if (fsImpl.existsSync(coverPath)) {
              try {
                fsImpl.unlinkSync(coverPath);
              } catch {
                // Ignore cover unlink error.
              }
            }
          }

          const sizingTarget =
            (Array.isArray(merged.overlayClips) && merged.overlayClips.length > 0) ||
            (Array.isArray(merged.segments) && merged.segments.length > 0)
              ? merged
              : fallbackTimeline
                ? {
                    ...merged,
                    overlayClips: fallbackTimeline.overlayClips ?? [],
                    segments: fallbackTimeline.segments ?? [],
                    exportOptions: fallbackTimeline.exportOptions ?? merged.exportOptions,
                  }
                : merged;
          const size = estimateProjectSize(sizingTarget);
          const next: ProjectConfigRecord = {
            ...merged,
            coverComposited,
            coverUpdatedAt: uploadedCover ? now() : merged.coverUpdatedAt,
            sizeBytes: size.bytes,
            sizeFormatted: size.formatted,
          };
          if (thumbnailUrl) next.thumbnailUrl = thumbnailUrl;
          else delete next.thumbnailUrl;
          return next;
        },
        { preferredName: requestedName },
      );

      let finalDir = saved.projectDir ?? resolveProjectDir(projectId, requestedName);
      if (requestedName) {
        finalDir = renameProjectDirUnlocked(projectId, requestedName);
      }

      return {
        ...saved,
        name: requestedName || saved.name,
        projectDir: finalDir,
        draftsDir: path.dirname(finalDir),
      };
    });
  };

  const deleteProject = (projectId: string): Promise<void> => {
    if (!isValidProjectId(projectId)) {
      return Promise.reject(new HttpError(400, "Invalid project ID"));
    }
    return enqueue(projectId, () => {
      const resolved = path.resolve(resolveProjectDir(projectId));
      const cfgPath = path.join(resolved, "project_config.json");
      if (!fsImpl.existsSync(resolved) || !fsImpl.existsSync(cfgPath)) {
        throw new HttpError(404, "Project not found");
      }
      let realProjectDir: string;
      try {
        realProjectDir = fsImpl.realpathSync(resolved);
      } catch {
        throw new HttpError(404, "Project not found");
      }
      const contained = deps.paths.knownDraftsDirs().some((root) => {
        try {
          const realRoot = fsImpl.realpathSync(root);
          return normalizeKey(realProjectDir) !== normalizeKey(realRoot) && isPathInsideRoot(realRoot, realProjectDir);
        } catch {
          return false;
        }
      });
      if (!contained) {
        throw new HttpError(403, "Access denied: project outside known drafts directories");
      }
      let parsed: Record<string, unknown>;
      try {
        parsed = parseJsonObject(fsImpl.readFileSync(path.join(realProjectDir, "project_config.json"), "utf8"));
      } catch {
        throw new HttpError(400, "Invalid project configuration");
      }
      if (typeof parsed.id !== "string" || parsed.id.trim() !== projectId) {
        throw new HttpError(403, "Project ID mismatch");
      }

      deps.directLinks.removeProject(canonicalOwnerKey(realProjectDir));
      fsImpl.rmSync(realProjectDir, { recursive: true, force: true });
      evictDirCacheForPath(resolved);
      evictDirCacheForPath(realProjectDir);
      dirCache.delete(projectId);
    });
  };

  const copyProjectTree = async (srcDir: string, destDir: string): Promise<void> => {
    const srcRoot = path.resolve(srcDir);
    const walk = async (curSrc: string, curDest: string): Promise<void> => {
      let entries: nodeFs.Dirent[];
      try {
        entries = await fsImpl.promises.readdir(curSrc, { withFileTypes: true });
      } catch {
        return;
      }
      await fsImpl.promises.mkdir(curDest, { recursive: true });
      for (const entry of entries) {
        const fullSrc = path.join(curSrc, entry.name);
        const fullDest = path.join(curDest, entry.name);
        const rel = path.relative(srcRoot, fullSrc).replace(/\\/g, "/");
        if (
          rel === "project_config.json" ||
          rel === "exports" ||
          rel.startsWith("exports/") ||
          rel === "cache/filmstrips" ||
          rel.startsWith("cache/filmstrips/") ||
          rel === "cache/waveforms" ||
          rel.startsWith("cache/waveforms/") ||
          rel === "cache/bootstrap" ||
          rel.startsWith("cache/bootstrap/")
        ) {
          continue;
        }
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          await walk(fullSrc, fullDest);
        } else if (entry.isFile()) {
          try {
            if (!(rel.startsWith("thumbnails/") || rel.endsWith(".json"))) {
              try {
                if (fsImpl.existsSync(fullDest)) await fsImpl.promises.unlink(fullDest).catch(() => {});
                await fsImpl.promises.link(fullSrc, fullDest);
                continue;
              } catch {
                // Fall back to copyFile when hardlink is unsupported.
              }
            }
            await fsImpl.promises.copyFile(fullSrc, fullDest);
          } catch {
            // Skip locked or transient files during duplication.
          }
        }
      }
    };
    await walk(srcDir, destDir);
  };

  const duplicateProject = async (projectId: string): Promise<ProjectConfigRecord> => {
    if (!isValidProjectId(projectId)) {
      throw new HttpError(400, "Invalid project ID");
    }
    const sourceDir = resolveProjectDir(projectId);
    if (!fsImpl.existsSync(sourceDir)) {
      throw new HttpError(404, "Source project not found");
    }
    const srcCfgPath = path.join(sourceDir, "project_config.json");
    let sourceCfg: Record<string, unknown> | null = null;
    let sourceName = path.basename(sourceDir) || "Project";
    if (fsImpl.existsSync(srcCfgPath)) {
      try {
        sourceCfg = parseJsonObject(fsImpl.readFileSync(srcCfgPath, "utf8"));
        if (typeof sourceCfg.name === "string" && sourceCfg.name.trim()) sourceName = sourceCfg.name;
      } catch {
        sourceCfg = null;
      }
    }

    const newId = nextProjectId();
    const newName = `${sourceName} (Copy)`;
    const destDir = ensureProjectDir(newId, newName);
    const actualName = path.basename(destDir) || newName;
    dirCache.set(newId, destDir);
    await copyProjectTree(sourceDir, destDir);

    const tsIso = new Date(now()).toISOString();
    const sourceRoots = Array.from(
      new Set([path.resolve(sourceDir), resolveCanonicalPath(sourceDir, fsImpl) ?? path.resolve(sourceDir)]),
    );
    const clonedBase = sourceCfg
      ? (rewriteManagedFilePaths(
          rewriteProjectUrls(sourceCfg, projectId, newId),
          sourceRoots,
          destDir,
        ) as Record<string, unknown>)
      : {};
    const nextConfig = normalizeProjectOnRead({
      ...clonedBase,
      id: newId,
      name: actualName,
      projectDir: destDir,
      draftsDir: path.dirname(destDir),
      createdAt: tsIso,
      updatedAt: tsIso,
      lastOpenedAt: tsIso,
    }) as ProjectConfigRecord;

    const coverPath = path.join(destDir, "thumbnails", "project_cover.jpg");
    try {
      if (fsImpl.existsSync(coverPath) && fsImpl.statSync(coverPath).size > 200) {
        nextConfig.thumbnailUrl = `/projects/${newId}/thumbnails/project_cover.jpg?t=${Math.round(fsImpl.statSync(coverPath).mtimeMs)}`;
      }
    } catch {
      // Ignore missing cover.
    }

    const persisted = writeConfigAtomic(path.join(destDir, "project_config.json"), nextConfig);
    syncProjectDirectLinks(destDir, persisted.mediaAssets);
    const size = estimateProjectSize(persisted);
    return {
      ...persisted,
      sizeBytes: size.bytes,
      sizeFormatted: size.formatted,
      diskBytes: getDirSize(destDir),
    };
  };

  const mediaUrlExists = (url: unknown, filePath: unknown, projectDir: string): boolean => {
    if (typeof filePath === "string" && filePath && fsImpl.existsSync(filePath)) return true;
    if (typeof url !== "string" || !url) return false;
    if (url.startsWith("data:") || url.startsWith("blob:")) return true;
    if (url.includes("/api/media/stream")) {
      const parsed = parseMediaStreamPath(url);
      if (parsed && fsImpl.existsSync(parsed)) return true;
    }
    if (url.startsWith("/projects/")) {
      const rel = url.replace(/^\/projects\//, "");
      const slash = rel.indexOf("/");
      if (slash > 0) {
        try {
          const targetId = decodeURIComponent(rel.slice(0, slash));
          const subPath = decodeURIComponent(rel.slice(slash + 1));
          const targetDir = isValidProjectId(targetId) ? findExistingProjectDir(targetId) ?? projectDir : projectDir;
          const contained = resolveContainedPath(path.join(targetDir, subPath), [targetDir], fsImpl);
          if (contained && fsImpl.existsSync(contained)) return true;
        } catch {
          return false;
        }
      }
      const containedRoot = resolveContainedPath(path.join(deps.paths.draftsDir, rel), knownRoots(), fsImpl);
      return Boolean(containedRoot && fsImpl.existsSync(containedRoot));
    }
    if (url.startsWith("/uploads/")) {
      const fileName = sanitizeSafeFileName(url);
      return Boolean(fileName && fsImpl.existsSync(path.join(deps.paths.uploadsDir, fileName)));
    }
    return !url.startsWith("/") && path.isAbsolute(url) ? fsImpl.existsSync(url) : true;
  };

  const auditProjectMedia = (
    projectId: string,
    _opts: { isProxyEnabled?: boolean } = {},
  ): Promise<{ hasChanges: boolean; projectConfig: ProjectConfigRecord }> => {
    if (!isValidProjectId(projectId)) {
      return Promise.reject(new HttpError(400, "Invalid project ID"));
    }
    return enqueue(projectId, () => {
      const projectDir = resolveProjectDir(projectId);
      const configPath = path.join(projectDir, "project_config.json");
      if (!fsImpl.existsSync(configPath)) {
        throw new HttpError(404, "Project not found");
      }
      const config = normalizeProjectOnRead(parseJsonObject(fsImpl.readFileSync(configPath, "utf8"))) as ProjectConfigRecord;
      let hasChanges = false;
      const missingIds = new Set<string>();

      if (Array.isArray(config.mediaAssets)) {
        config.mediaAssets = config.mediaAssets.map((rawAsset) => {
          const asset = rawAsset as Record<string, unknown>;
          const exists = mediaUrlExists(asset.url, asset.filePath, projectDir);
          const wasMissing = Boolean(asset.isMissing || asset.mediaLost);
          if (exists) {
            if (wasMissing) {
              hasChanges = true;
              return { ...asset, isMissing: false, mediaLost: false };
            }
            return asset;
          }
          if (typeof asset.id === "string") missingIds.add(asset.id);
          if (!wasMissing || asset.proxyUrl || (asset.proxyStatus && asset.proxyStatus !== "none")) {
            hasChanges = true;
          }
          return { ...asset, isMissing: true, mediaLost: true, proxyUrl: undefined, proxyStatus: "none" };
        }) as ProjectConfigRecord["mediaAssets"];
      }

      if (Array.isArray(config.overlayClips)) {
        config.overlayClips = config.overlayClips.map((rawClip) => {
          const clip = rawClip as Record<string, unknown>;
          if (clip.type === "text" || clip.type === "effect" || clip.type === "filter" || clip.type === "sticker") {
            if (clip.isMissing || clip.mediaLost) {
              hasChanges = true;
              return { ...clip, isMissing: false, mediaLost: false };
            }
            return clip;
          }
          const assetId = typeof clip.assetId === "string" ? clip.assetId : "";
          const exists = assetId && missingIds.has(assetId) ? false : mediaUrlExists(clip.url, clip.filePath, projectDir);
          const wasMissing = Boolean(clip.isMissing || clip.mediaLost);
          if (exists) {
            if (wasMissing) hasChanges = true;
            const linked = (config.mediaAssets ?? []).find((a) => a.id === assetId);
            return {
              ...clip,
              isMissing: false,
              mediaLost: false,
              proxyStatus: linked?.proxyStatus || clip.proxyStatus || "none",
              proxyUrl: linked?.proxyUrl || clip.proxyUrl,
            };
          }
          if (!wasMissing || clip.proxyUrl || (clip.proxyStatus && clip.proxyStatus !== "none")) {
            hasChanges = true;
          }
          return { ...clip, isMissing: true, mediaLost: true, proxyUrl: undefined, proxyStatus: "none" };
        }) as ProjectConfigRecord["overlayClips"];
      }

      if (Array.isArray(config.segments)) {
        config.segments = config.segments.map((rawSeg) => {
          const seg = rawSeg as Record<string, unknown>;
          const matchedId = typeof seg.matched_video_id === "string" ? seg.matched_video_id : "";
          const exists =
            matchedId && missingIds.has(matchedId) ? false : mediaUrlExists(seg.matched_video_url, undefined, projectDir);
          const wasMissing = Boolean(seg.isMissing || seg.mediaLost);
          if (!exists && seg.matched_video_url) {
            if (!wasMissing) hasChanges = true;
            return { ...seg, isMissing: true, mediaLost: true };
          }
          if (wasMissing) hasChanges = true;
          return { ...seg, isMissing: false, mediaLost: false };
        }) as ProjectConfigRecord["segments"];
      }

      const coverPath = path.join(projectDir, "thumbnails", "project_cover.jpg");
      const hasVisual =
        (config.mediaAssets ?? []).some(
          (a) => (a.type === "video" || a.type === "image") && !a.isMissing && !a.mediaLost,
        ) ||
        (config.overlayClips ?? []).some(
          (c) => (c.type === "video" || c.type === "image") && !c.isMissing && !c.mediaLost,
        ) ||
        (config.segments ?? []).some((s) => Boolean(s.matched_video_url) && !s.isMissing && !s.mediaLost);
      const hasAnyItems =
        (config.mediaAssets?.length ?? 0) > 0 ||
        (config.overlayClips?.length ?? 0) > 0 ||
        (config.segments?.length ?? 0) > 0;
      if (hasAnyItems && !hasVisual && (fsImpl.existsSync(coverPath) || config.thumbnailUrl)) {
        try {
          if (fsImpl.existsSync(coverPath)) fsImpl.unlinkSync(coverPath);
        } catch {
          // Ignore cover unlink error.
        }
        delete config.thumbnailUrl;
        delete config.coverSourceUrl;
        hasChanges = true;
      }

      if (hasChanges) {
        const persisted = writeConfigAtomic(configPath, config);
        syncProjectDirectLinks(projectDir, persisted.mediaAssets);
        return { hasChanges, projectConfig: { ...persisted, projectDir, draftsDir: path.dirname(projectDir) } };
      }
      return { hasChanges, projectConfig: { ...config, projectDir, draftsDir: path.dirname(projectDir) } };
    });
  };

  const readMediaTimings = (projectDir: string): Record<string, Record<string, unknown>> => {
    try {
      const timingsPath = path.join(projectDir, "cache", "media_timings.json");
      if (fsImpl.existsSync(timingsPath)) {
        const parsed = parseJsonObject(fsImpl.readFileSync(timingsPath, "utf8"));
        return parsed as Record<string, Record<string, unknown>>;
      }
    } catch {
      // Return empty timing cache on read/parse error.
    }
    return {};
  };

  const writeMediaTimings = (projectDir: string, keys: string[], timing: Record<string, unknown>): void => {
    if (keys.length === 0) return;
    try {
      const cacheDir = path.join(projectDir, "cache");
      if (!fsImpl.existsSync(cacheDir)) fsImpl.mkdirSync(cacheDir, { recursive: true });
      const timingsPath = path.join(cacheDir, "media_timings.json");
      const current = readMediaTimings(projectDir);
      let changed = false;
      for (const key of keys) {
        if (!key) continue;
        const prev = current[key];
        if (!prev || prev.fpsNum !== timing.fpsNum || prev.fpsDen !== timing.fpsDen || prev.nbFrames !== timing.nbFrames) {
          current[key] = timing;
          changed = true;
        }
      }
      if (changed) fsImpl.writeFileSync(timingsPath, JSON.stringify(current), "utf8");
    } catch {
      // Ignore timing cache write failures.
    }
  };

  const mergeMissingFiles = (srcDir: string, destDir: string): boolean => {
    if (!fsImpl.existsSync(srcDir)) return true;
    try {
      if (!fsImpl.existsSync(destDir)) fsImpl.mkdirSync(destDir, { recursive: true });
      let ok = true;
      for (const entry of fsImpl.readdirSync(srcDir, { withFileTypes: true })) {
        if (entry.isSymbolicLink()) continue;
        const src = path.join(srcDir, entry.name);
        const dest = path.join(destDir, entry.name);
        if (entry.isDirectory()) {
          if (!mergeMissingFiles(src, dest)) ok = false;
        } else if (entry.isFile() && !fsImpl.existsSync(dest)) {
          try {
            fsImpl.copyFileSync(src, dest);
          } catch {
            ok = false;
          }
        }
      }
      return ok;
    } catch {
      return false;
    }
  };

  const scoreProject = (cfg: Record<string, unknown>): number => {
    const timelines = Array.isArray(cfg.timelines) ? (cfg.timelines as Array<Record<string, unknown>>) : [];
    const timelineItems = timelines.reduce(
      (sum, tl) =>
        sum +
        (Array.isArray(tl?.overlayClips) ? tl.overlayClips.length : 0) +
        (Array.isArray(tl?.segments) ? tl.segments.length : 0),
      0,
    );
    return (
      (Array.isArray(cfg.overlayClips) ? cfg.overlayClips.length : 0) +
      (Array.isArray(cfg.segments) ? cfg.segments.length : 0) +
      (Array.isArray(cfg.mediaAssets) ? cfg.mediaAssets.length : 0) +
      timelineItems +
      timelines.length
    );
  };

  const consolidateDuplicateProjects = (): number => {
    let removed = 0;
    for (const root of deps.paths.knownDraftsDirs()) {
      if (!fsImpl.existsSync(root)) continue;
      try {
        const realRoot = fsImpl.realpathSync(root);
        const entries = fsImpl.readdirSync(root, { withFileTypes: true });
        const masters = new Map<string, string>();

        for (const entry of entries) {
          if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
          const dir = path.join(root, entry.name);
          const cfgPath = path.join(dir, "project_config.json");
          if (!fsImpl.existsSync(cfgPath)) continue;
          try {
            const cfg = parseJsonObject(fsImpl.readFileSync(cfgPath, "utf8"));
            if (typeof cfg.id !== "string" || !cfg.id) continue;
            if (writeQueues.has(cfg.id)) continue;
            const existingMaster = masters.get(cfg.id);
            if (!existingMaster) {
              masters.set(cfg.id, dir);
              continue;
            }
            let existingCfg: Record<string, unknown> = {};
            try {
              existingCfg = parseJsonObject(fsImpl.readFileSync(path.join(existingMaster, "project_config.json"), "utf8"));
            } catch {
              existingCfg = {};
            }
            const existingScore = scoreProject(existingCfg);
            const currentScore = scoreProject(cfg);
            const pickExisting =
              existingScore > currentScore ||
              (existingScore === currentScore && sortTimestamp(existingCfg) >= sortTimestamp(cfg));
            const winner = pickExisting ? existingMaster : dir;
            const winnerCfg = pickExisting ? existingCfg : cfg;
            const loser = pickExisting ? dir : existingMaster;
            const realLoser = fsImpl.realpathSync(loser);
            if (!isPathInsideRoot(realRoot, realLoser) || normalizeKey(realLoser) === normalizeKey(realRoot)) {
              continue;
            }
            if (!mergeMissingFiles(loser, winner)) continue;
            removeProjectDirectLinks(loser);
            fsImpl.rmSync(realLoser, { recursive: true, force: true });
            evictDirCacheForPath(loser);
            syncProjectDirectLinks(winner, winnerCfg.mediaAssets);
            masters.set(cfg.id, winner);
            removed += 1;
          } catch {
            // Skip unreadable duplicate candidate.
          }
        }

        for (const entry of entries) {
          if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
          if (writeQueues.has(entry.name)) continue;
          const dir = path.join(root, entry.name);
          if (fsImpl.existsSync(path.join(dir, "project_config.json"))) continue;
          const master = masters.get(entry.name);
          if (!master || normalizeKey(master) === normalizeKey(dir)) continue;
          try {
            const realOrphan = fsImpl.realpathSync(dir);
            if (!isPathInsideRoot(realRoot, realOrphan) || normalizeKey(realOrphan) === normalizeKey(realRoot)) {
              continue;
            }
            if (!mergeMissingFiles(dir, master)) continue;
            fsImpl.rmSync(realOrphan, { recursive: true, force: true });
            evictDirCacheForPath(dir);
            removed += 1;
          } catch {
            // Ignore locked orphan folder.
          }
        }
      } catch {
        // Ignore inaccessible drafts roots during startup sweep.
      }
    }
    return removed;
  };

  return {
    sanitizeFolderName,
    resolveProjectDir,
    findExistingProjectDir,
    ensureProjectDir,
    renameProjectDir,
    readProjectConfig,
    listProjects,
    createProject,
    saveProject,
    deleteProject,
    duplicateProject,
    auditProjectMedia,
    updateConfig,
    readMediaTimings,
    writeMediaTimings,
    estimateProjectSize,
    getDirSize,
    getCacheSize,
    clearCacheDir,
    formatCacheBytes,
    consolidateDuplicateProjects,
    syncProjectDirectLinks,
    removeProjectDirectLinks,
    dispose(): void {
      dirCache.clear();
      configCache.clear();
    },
  };
}
