import type { spawn as nodeSpawn } from "node:child_process";
import nodeFs from "node:fs";
import path from "node:path";
import express, { type Router } from "express";
import {
  isValidProjectId,
  replaceInvalidFileChars,
  sanitizeSafeFileName,
} from "../../shared/contracts";
import {
  FootageAddToEditorRequestSchema,
  FootageCutsBatchRequestSchema,
  FootageDownloadCutRequestSchema,
  FootageExportZipRequestSchema,
  FootageOpenExportFolderRequestSchema,
  FootageProjectSaveRequestSchema,
  FootageSearchRequestSchema,
} from "../../shared/contracts/http/schemas";
import { asyncHandler, errorMessage, sendError } from "../core/errors";
import { isPathInsideRoot, isSymlink, resolveContainedPath, type BackendPaths } from "../core/paths";
import type { SettingsService } from "../core/settings";
import type { DirectLinkRegistry } from "../media/direct-links";
import type { MediaProbeService } from "../media/ffprobe";
import { isUnsafeRawPath } from "../media/router";
import type { ShellAdapter } from "../platform/adapters";
import { normalizeFootageDir } from "../projects/static-routes";
import type { ProjectConfigRecord, ProjectStore } from "../projects/store";
import { spawnWithAbort } from "../platform/stt-runner";
import type { RuntimeService } from "../platform/runtime";
import { serveAudioFileWithRange } from "../voice/range-stream";
import { createFootageCutsManager } from "./cuts-manager";
import { createFootageYtDlpRunner } from "./ytdlp-runner";
import { collectSafeCutZipEntries, writeStreamingStoreZip } from "./zip-store";

export interface FootageRouterDeps {
  paths: BackendPaths;
  settings: Pick<SettingsService, "read">;
  projectStore: ProjectStore;
  directLinks: DirectLinkRegistry;
  shellAdapter: ShellAdapter;
  runtime?: Pick<RuntimeService, "getFFmpegBin" | "getSpawnEnv">;
  mediaProbe?: Pick<MediaProbeService, "probeVideo" | "probeVideoSync">;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  cwd?: string;
  fs?: typeof nodeFs;
  fetch?: typeof globalThis.fetch;
  spawnFn?: typeof nodeSpawn;
}

export interface FootageRouterHandle {
  router: Router;
  dispose: () => void;
}

const ALLOWED_STREAM_EXT_RE = /\.(mp4|webm|mov|mkv|avi|wav|mp3|m4a|jpg|jpeg|png|webp)$/i;
const STREAM_MIME_BY_EXT: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".mkv": "video/x-matroska",
  ".avi": "video/x-msvideo",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

function realpathNative(targetPath: string, fsImpl: typeof nodeFs): string | null {
  try {
    const fn = fsImpl.realpathSync?.native ?? fsImpl.realpathSync;
    return fn(targetPath);
  } catch {
    return null;
  }
}

const SAFE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{1,32}$/;
const WINDOWS_RESERVED_NAME_RE = /^(CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|COM[1-9\u00b9\u00b2\u00b3]|LPT[1-9\u00b9\u00b2\u00b3])(\.|$)/i;

function sanitizeFootageFolderName(name: string): string {
  const cleaned = replaceInvalidFileChars(name.trim(), "_").replace(/[. ]+$/g, "");
  if (!cleaned || cleaned === "." || cleaned === ".." || WINDOWS_RESERVED_NAME_RE.test(cleaned)) {
    return "Footage";
  }
  return cleaned;
}

function normalizeFootageExportDir(
  rawDir: unknown,
  paths: Pick<BackendPaths, "appDataDir">,
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
): string {
  const localAppData =
    env.LOCALAPPDATA ||
    (platform === "win32" && env.USERPROFILE ? path.join(env.USERPROFILE, "AppData", "Local") : paths.appDataDir);
  const fallback = path.join(localAppData, "MyCut", "Footage Videos");
  if (typeof rawDir !== "string" || !rawDir.trim()) return fallback;
  const trimmed = rawDir.trim();
  if (/^[a-zA-Z]:[/\\]*$/.test(trimmed)) {
    return path.join(`${trimmed.slice(0, 2)}\\`, "MyCut", "Footage Videos");
  }
  const resolved = path.resolve(trimmed);
  const normalized = resolved.toLowerCase().replace(/\\/g, "/");
  if (
    normalized.endsWith("/mycut/footage videos") ||
    normalized.endsWith("/mycut/footagevideos") ||
    normalized.endsWith("/catcut/footage videos") ||
    normalized.endsWith("/catcut/footagevideos")
  ) {
    return resolved;
  }
  if (normalized.endsWith("/mycut") || normalized.endsWith("/catcut")) {
    return path.join(resolved, "Footage Videos");
  }
  return path.join(resolved, "MyCut", "Footage Videos");
}

function resolveContainedNative(
  targetPath: string,
  allowedRoots: Iterable<string>,
  fsImpl: typeof nodeFs,
): string | null {
  if (!targetPath || isUnsafeRawPath(targetPath)) return null;
  const resolved = path.resolve(targetPath);
  if (isUnsafeRawPath(resolved) || isSymlink(resolved, fsImpl)) return null;
  if (!fsImpl.existsSync(resolved)) return null;
  const realTarget = realpathNative(resolved, fsImpl);
  if (!realTarget || isUnsafeRawPath(realTarget) || isSymlink(realTarget, fsImpl)) return null;

  for (const root of allowedRoots) {
    if (!root || !fsImpl.existsSync(root) || isSymlink(root, fsImpl)) continue;
    const realRoot = realpathNative(path.resolve(root), fsImpl);
    if (realRoot && isPathInsideRoot(realRoot, realTarget)) {
      return realTarget;
    }
  }
  return null;
}

export function createFootageRouter(deps: FootageRouterDeps): FootageRouterHandle {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const env = deps.env ?? process.env;
  const platform = deps.platform ?? process.platform;
  const jsonParser = express.json({ limit: "25mb" });

  const defaultFootageDir = path.join(deps.paths.appDataDir, "Footage Projects");
  const projectDirCache = new Map<string, string>();

  const getPrimaryFootageDir = (): string => {
    const cfg = deps.settings.read();
    if (typeof cfg.footageDraftsDir === "string" && cfg.footageDraftsDir.trim()) {
      return normalizeFootageDir(cfg.footageDraftsDir, defaultFootageDir);
    }
    if (typeof cfg.footageDir === "string" && cfg.footageDir.trim()) {
      return normalizeFootageDir(cfg.footageDir, defaultFootageDir);
    }
    return defaultFootageDir;
  };

  const getFootageExportDir = (): string => {
    const cfg = deps.settings.read();
    return normalizeFootageExportDir(cfg.footageExportDir, deps.paths, env, platform);
  };

  const getFootageRoots = (): string[] => {
    const cfg = deps.settings.read();
    const candidates: unknown[] = [getPrimaryFootageDir(), defaultFootageDir];
    if (typeof cfg.footageDraftsDir === "string" && cfg.footageDraftsDir.trim()) {
      candidates.push(normalizeFootageDir(cfg.footageDraftsDir, defaultFootageDir));
    }
    if (typeof cfg.footageDir === "string" && cfg.footageDir.trim()) {
      candidates.push(normalizeFootageDir(cfg.footageDir, defaultFootageDir));
    }
    if (Array.isArray(cfg.knownFootageDirs)) {
      candidates.push(...cfg.knownFootageDirs);
    }
    const out: string[] = [];
    const seen = new Set<string>();
    for (const raw of candidates) {
      if (typeof raw !== "string" || !raw.trim()) continue;
      const resolved = path.resolve(raw.trim());
      const key = platform === "win32" ? resolved.toLowerCase() : resolved;
      if (seen.has(key) || !fsImpl.existsSync(resolved) || isSymlink(resolved, fsImpl)) continue;
      seen.add(key);
      out.push(resolved);
    }
    return out;
  };

  const resolveFootageProjectDir = (idOrName: string): string | null => {
    const trimmed = String(idOrName || "").trim();
    if (!trimmed || !isValidProjectId(trimmed)) return null;

    const cached = projectDirCache.get(trimmed);
    if (cached && fsImpl.existsSync(cached) && !isSymlink(cached, fsImpl)) {
      const cfgPath = path.join(cached, "project_config.json");
      if (fsImpl.existsSync(cfgPath) && !isSymlink(cfgPath, fsImpl)) {
        return cached;
      }
      projectDirCache.delete(trimmed);
    }

    const roots = getFootageRoots();
    const safeName = sanitizeFootageFolderName(trimmed);
    for (const root of roots) {
      const candidate = resolveContainedPath(path.join(root, safeName), [root], fsImpl);
      if (
        candidate &&
        candidate !== path.resolve(root) &&
        !isSymlink(candidate, fsImpl) &&
        fsImpl.existsSync(path.join(candidate, "project_config.json"))
      ) {
        projectDirCache.set(trimmed, candidate);
        return candidate;
      }
    }

    for (const root of roots) {
      let entries: nodeFs.Dirent[];
      try {
        entries = fsImpl.readdirSync(root, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const projDir = resolveContainedPath(path.join(root, entry.name), [root], fsImpl);
        if (!projDir || isSymlink(projDir, fsImpl)) continue;
        const cfgPath = path.join(projDir, "project_config.json");
        if (!fsImpl.existsSync(cfgPath) || isSymlink(cfgPath, fsImpl)) continue;
        try {
          const parsed = JSON.parse(fsImpl.readFileSync(cfgPath, "utf-8").replace(/^\uFEFF/, "")) as {
            id?: unknown;
            name?: unknown;
          };
          if (parsed.id === trimmed || parsed.name === trimmed) {
            if (typeof parsed.id === "string") projectDirCache.set(parsed.id, projDir);
            return projDir;
          }
        } catch {
          // Ignore malformed config.
        }
      }
    }

    return null;
  };

  const ensureFootageProjectDir = (id: string, name: string): string => {
    const baseDir = getPrimaryFootageDir();
    if (!fsImpl.existsSync(baseDir)) {
      fsImpl.mkdirSync(baseDir, { recursive: true });
    }
    const baseFolder = sanitizeFootageFolderName(name || "Footage");
    let folderName = baseFolder;
    let projectDir = path.join(baseDir, folderName);

    if (fsImpl.existsSync(projectDir)) {
      const existingCfg = path.join(projectDir, "project_config.json");
      let sameId = false;
      if (fsImpl.existsSync(existingCfg)) {
        try {
          const parsed = JSON.parse(fsImpl.readFileSync(existingCfg, "utf-8").replace(/^\uFEFF/, "")) as { id?: unknown };
          if (parsed.id === id) sameId = true;
        } catch {
          // Ignore parse error.
        }
      }
      if (!sameId) {
        let idx = 1;
        while (fsImpl.existsSync(path.join(baseDir, `${baseFolder} (${idx})`))) {
          const checkCfg = path.join(baseDir, `${baseFolder} (${idx})`, "project_config.json");
          try {
            if (fsImpl.existsSync(checkCfg)) {
              const parsed = JSON.parse(fsImpl.readFileSync(checkCfg, "utf-8").replace(/^\uFEFF/, "")) as {
                id?: unknown;
              };
              if (parsed.id === id) break;
            }
          } catch {
            // Continue searching.
          }
          idx += 1;
        }
        folderName = `${baseFolder} (${idx})`;
        projectDir = path.join(baseDir, folderName);
      }
    }

    for (const sub of ["cuts", "cache", "cache/thumbnails", "cache/heatmaps"]) {
      const subPath = path.join(projectDir, sub);
      if (!fsImpl.existsSync(subPath)) {
        fsImpl.mkdirSync(subPath, { recursive: true });
      }
    }

    const nowIso = new Date().toISOString();
    const config = {
      id,
      name: folderName !== baseFolder ? folderName : name || folderName,
      type: "footage_project",
      projectDir,
      createdAt: nowIso,
      updatedAt: nowIso,
      clipCount: 0,
      duration: 0,
      thumbnail: "",
      scriptText: "",
    };
    fsImpl.writeFileSync(path.join(projectDir, "project_config.json"), JSON.stringify(config, null, 2), "utf-8");
    projectDirCache.set(id, projectDir);
    return projectDir;
  };

  const deleteFootageProject = async (rawId: string): Promise<boolean> => {
    const id = String(rawId || "").trim();
    if (!isValidProjectId(id)) return false;
    const projectDir = resolveFootageProjectDir(id);
    if (!projectDir || isSymlink(projectDir, fsImpl)) return false;

    const realDir = realpathNative(projectDir, fsImpl);
    if (!realDir) return false;

    const insideRoot = getFootageRoots().some((root) => {
      const realRoot = realpathNative(root, fsImpl);
      return Boolean(realRoot && realDir.toLowerCase() !== realRoot.toLowerCase() && isPathInsideRoot(realRoot, realDir));
    });
    if (!insideRoot) return false;

    const cfgPath = path.join(realDir, "project_config.json");
    if (!fsImpl.existsSync(cfgPath) || isSymlink(cfgPath, fsImpl)) return false;
    try {
      const parsed = JSON.parse(fsImpl.readFileSync(cfgPath, "utf-8").replace(/^\uFEFF/, "")) as { id?: unknown };
      if (typeof parsed.id !== "string" || parsed.id.trim() !== id) return false;
    } catch {
      return false;
    }

    for (const job of cutsManager.listProjectJobs(id)) {
      if (job.status === "queued" || job.status === "downloading" || job.status === "trimming") {
        await cutsManager.cancelJob(job.id);
      }
    }

    try {
      fsImpl.rmSync(realDir, { recursive: true, force: true });
      projectDirCache.delete(id);
      return true;
    } catch {
      return false;
    }
  };

  const listExistingFootageNames = (): Set<string> => {
    const names = new Set<string>();
    for (const root of getFootageRoots()) {
      try {
        for (const entry of fsImpl.readdirSync(root, { withFileTypes: true })) {
          if (!entry.isDirectory()) continue;
          const cfgPath = path.join(root, entry.name, "project_config.json");
          if (!fsImpl.existsSync(cfgPath) || isSymlink(cfgPath, fsImpl)) continue;
          try {
            const parsed = JSON.parse(fsImpl.readFileSync(cfgPath, "utf-8").replace(/^\uFEFF/, "")) as { name?: unknown };
            if (typeof parsed.name === "string" && parsed.name.trim()) {
              names.add(parsed.name.trim());
            }
          } catch {
            // Ignore malformed config.
          }
        }
      } catch {
        // Ignore unreadable root.
      }
    }
    return names;
  };

  const ytdlp = createFootageYtDlpRunner({
    paths: deps.paths,
    env,
    platform,
    cwd: deps.cwd,
    fs: fsImpl,
    fetch: deps.fetch,
    spawnFn: deps.spawnFn,
  });

  const cutsManager = createFootageCutsManager({
    paths: deps.paths,
    resolveProjectDir: (projectId) => resolveFootageProjectDir(projectId) ?? path.join(getPrimaryFootageDir(), sanitizeFootageFolderName(projectId || "Footage")),
    ytdlp,
    runtime: deps.runtime,
    mediaProbe: deps.mediaProbe,
    env,
    platform,
    fs: fsImpl,
    spawnFn: deps.spawnFn,
  });

  // 1. Static project routes MUST come before :id param routes.
  router.post("/api/footage/projects/create", jsonParser, (req, res) => {
    try {
      const rawName = typeof (req.body as { name?: unknown })?.name === "string" ? (req.body as { name: string }).name.trim() : "";
      let name = rawName;
      if (!name) {
        const now = new Date();
        const base = `${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
        const existingNames = listExistingFootageNames();
        if (!existingNames.has(base)) {
          name = base;
        } else {
          let idx = 1;
          while (existingNames.has(`${base} (${idx})`)) idx += 1;
          name = `${base} (${idx})`;
        }
      }
      const id = `fp_${Date.now()}`;
      const projectDir = ensureFootageProjectDir(id, name);
      const project = JSON.parse(fsImpl.readFileSync(path.join(projectDir, "project_config.json"), "utf-8")) as Record<string, unknown>;
      res.json({ success: true, project });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to create footage project"));
    }
  });

  router.post(
    "/api/footage/projects/batch-delete",
    jsonParser,
    asyncHandler(async (req, res) => {
      try {
        const projectIds = (req.body as { projectIds?: unknown })?.projectIds;
        if (!Array.isArray(projectIds)) {
          res.status(400).json({ success: false, error: "projectIds must be an array" });
          return;
        }
        const deletedIds: string[] = [];
        const failedIds: string[] = [];
        for (const rawId of projectIds) {
          const id = String(rawId ?? "").trim();
          if (await deleteFootageProject(id)) deletedIds.push(id);
          else failedIds.push(id);
        }
        if (failedIds.length > 0 && deletedIds.length === 0) {
          res.status(400).json({
            success: false,
            deletedIds,
            failedIds,
            error: "No matching footage projects were deleted",
          });
          return;
        }
        res.json({ success: failedIds.length === 0, deletedIds, failedIds });
      } catch (err) {
        sendError(res, 500, errorMessage(err, "Failed to batch delete footage projects"));
      }
    }),
  );

  // 2. Param project routes (strictly zero outbound network on GET :id).
  router.get("/api/footage/projects/:id", (req, res) => {
    try {
      const id = String(req.params.id ?? "").trim();
      const projectDir = resolveFootageProjectDir(id);
      if (!projectDir) {
        sendError(res, 404, "Footage project not found");
        return;
      }
      const cfgPath = path.join(projectDir, "project_config.json");
      if (!fsImpl.existsSync(cfgPath) || isSymlink(cfgPath, fsImpl)) {
        sendError(res, 404, "Footage project not found");
        return;
      }
      const parsed = JSON.parse(fsImpl.readFileSync(cfgPath, "utf-8").replace(/^\uFEFF/, "")) as Record<string, unknown>;
      parsed.projectDir = projectDir;
      if (!Array.isArray(parsed.searchHistory)) parsed.searchHistory = [];
      if (!Array.isArray(parsed.videos)) parsed.videos = [];
      if (!Array.isArray(parsed.cuts)) parsed.cuts = [];
      if (!Array.isArray(parsed.extractedKeywords)) parsed.extractedKeywords = [];
      res.json({ success: true, project: parsed });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to load footage project"));
    }
  });

  router.post("/api/footage/projects/:id/save", jsonParser, (req, res) => {
    try {
      const id = String(req.params.id ?? "").trim();
      const projectDir = resolveFootageProjectDir(id);
      if (!projectDir) {
        sendError(res, 404, `Project directory not found for ${id}`);
        return;
      }
      const parsedBody = FootageProjectSaveRequestSchema.safeParse(req.body ?? {});
      if (!parsedBody.success) {
        sendError(res, 400, "Invalid footage project save payload");
        return;
      }
      const body = parsedBody.data as Record<string, unknown>;
      const cfgPath = path.join(projectDir, "project_config.json");
      let existing: Record<string, unknown> = {};
      if (fsImpl.existsSync(cfgPath) && !isSymlink(cfgPath, fsImpl)) {
        try {
          existing = JSON.parse(fsImpl.readFileSync(cfgPath, "utf-8").replace(/^\uFEFF/, "")) as Record<string, unknown>;
        } catch {
          existing = {};
        }
      }
      const merged: Record<string, unknown> = {
        ...existing,
        ...body,
        id: typeof existing.id === "string" && existing.id ? existing.id : id,
        name:
          (typeof body.name === "string" && body.name.trim()) ||
          (typeof existing.name === "string" && existing.name) ||
          path.basename(projectDir),
        projectDir,
        updatedAt: new Date().toISOString(),
      };

      const coverPath = path.join(projectDir, "cache", "thumbnails", "cover.jpg");
      if (Array.isArray(body.cuts) && body.cuts.length === 0) {
        const cutsDir = path.join(projectDir, "cuts");
        const hasMp4 =
          fsImpl.existsSync(cutsDir) &&
          fsImpl.readdirSync(cutsDir).some((name) => name.toLowerCase().endsWith(".mp4"));
        if (!hasMp4 && fsImpl.existsSync(coverPath)) {
          try {
            fsImpl.unlinkSync(coverPath);
          } catch {
            // Ignore unlink error.
          }
        }
      }

      const tmpPath = path.join(projectDir, `project_config.json.tmp_${Date.now()}`);
      try {
        fsImpl.writeFileSync(tmpPath, JSON.stringify(merged, null, 2), "utf-8");
        fsImpl.renameSync(tmpPath, cfgPath);
      } catch {
        fsImpl.writeFileSync(cfgPath, JSON.stringify(merged, null, 2), "utf-8");
        if (fsImpl.existsSync(tmpPath)) {
          try {
            fsImpl.unlinkSync(tmpPath);
          } catch {
            // Ignore cleanup error.
          }
        }
      }
      res.json({ success: true, project: merged });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to save footage project"));
    }
  });

  router.post("/api/footage/projects/:id/rename", jsonParser, (req, res) => {
    try {
      const id = String(req.params.id ?? "").trim();
      const rawName = (req.body as { name?: unknown })?.name;
      const newName = typeof rawName === "string" ? rawName.trim() : "";
      if (!newName) {
        sendError(res, 400, "Project name is required");
        return;
      }
      const oldDir = resolveFootageProjectDir(id);
      if (!oldDir) {
        sendError(res, 404, "Footage project not found");
        return;
      }
      if (cutsManager.listProjectJobs(id).some((j) => j.status === "downloading" || j.status === "trimming")) {
        sendError(res, 409, "Cannot rename project while cuts are actively downloading");
        return;
      }
      const parentDir = path.dirname(oldDir);
      const baseSafe = sanitizeFootageFolderName(newName);
      let newDir = oldDir;
      if (path.basename(oldDir) !== baseSafe) {
        newDir = path.join(parentDir, baseSafe);
        if (oldDir.toLowerCase() === newDir.toLowerCase()) {
          const tmpSibling = path.join(parentDir, `.rename_tmp_${Date.now()}_${process.pid}`);
          fsImpl.renameSync(oldDir, tmpSibling);
          fsImpl.renameSync(tmpSibling, newDir);
        } else {
          if (fsImpl.existsSync(newDir)) {
            let idx = 1;
            while (fsImpl.existsSync(path.join(parentDir, `${baseSafe} (${idx})`))) idx += 1;
            newDir = path.join(parentDir, `${baseSafe} (${idx})`);
          }
          fsImpl.renameSync(oldDir, newDir);
        }
        projectDirCache.set(id, newDir);
      }

      const cfgPath = path.join(newDir, "project_config.json");
      let project: Record<string, unknown> = { id, name: newName };
      if (fsImpl.existsSync(cfgPath) && !isSymlink(cfgPath, fsImpl)) {
        const parsed = JSON.parse(fsImpl.readFileSync(cfgPath, "utf-8").replace(/^\uFEFF/, "")) as Record<string, unknown>;
        parsed.name = newName;
        parsed.projectDir = newDir;
        if (Array.isArray(parsed.cuts) && newDir !== oldDir) {
          parsed.cuts = parsed.cuts.map((c) => {
            if (c && typeof c === "object" && !Array.isArray(c)) {
              const rec = c as Record<string, unknown>;
              if (typeof rec.filePath === "string" && rec.filePath.startsWith(oldDir)) {
                return { ...rec, filePath: path.join(newDir, rec.filePath.slice(oldDir.length)) };
              }
            }
            return c;
          });
        }
        parsed.updatedAt = new Date().toISOString();
        fsImpl.writeFileSync(cfgPath, JSON.stringify(parsed, null, 2), "utf-8");
        project = parsed;
      }
      res.json({ success: true, project });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to rename footage project"));
    }
  });

  router.delete(
    "/api/footage/projects/:id",
    asyncHandler(async (req, res) => {
      try {
        const id = String(req.params.id ?? "").trim();
        if (!(await deleteFootageProject(id))) {
          res.status(404).json({ success: false, error: "Footage project not found or ID mismatch" });
          return;
        }
        res.json({ success: true });
      } catch (err) {
        sendError(res, 500, errorMessage(err, "Failed to delete footage project"));
      }
    }),
  );

  router.post("/api/footage/projects/:id/duplicate", (req, res) => {
    try {
      const id = String(req.params.id ?? "").trim();
      const sourceDir = resolveFootageProjectDir(id);
      if (!sourceDir) {
        sendError(res, 404, "Footage project not found");
        return;
      }
      let sourceName = "Footage";
      const srcCfg = path.join(sourceDir, "project_config.json");
      if (fsImpl.existsSync(srcCfg) && !isSymlink(srcCfg, fsImpl)) {
        try {
          const parsed = JSON.parse(fsImpl.readFileSync(srcCfg, "utf-8").replace(/^\uFEFF/, "")) as { name?: unknown };
          if (typeof parsed.name === "string" && parsed.name.trim()) sourceName = parsed.name.trim();
        } catch {
          // Ignore malformed config.
        }
      }
      const newId = `fp_${Date.now()}`;
      const destDir = ensureFootageProjectDir(newId, `${sourceName} (Copy)`);
      const srcCuts = path.join(sourceDir, "cuts");
      const destCuts = path.join(destDir, "cuts");
      if (fsImpl.existsSync(srcCuts) && !isSymlink(srcCuts, fsImpl)) {
        for (const entry of fsImpl.readdirSync(srcCuts)) {
          const srcFile = resolveContainedPath(path.join(srcCuts, entry), [srcCuts], fsImpl);
          if (!srcFile || isSymlink(srcFile, fsImpl)) continue;
          try {
            if (fsImpl.statSync(srcFile).isFile()) {
              fsImpl.copyFileSync(srcFile, path.join(destCuts, entry));
            }
          } catch {
            // Ignore copy error on transient file.
          }
        }
      }
      const project = JSON.parse(fsImpl.readFileSync(path.join(destDir, "project_config.json"), "utf-8")) as Record<string, unknown>;
      res.json({ success: true, project });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to duplicate footage project"));
    }
  });

  // 3. Discovery & metadata routes (user-initiated only).
  router.post(
    "/api/footage/search",
    jsonParser,
    asyncHandler(async (req, res) => {
      try {
        const parsed = FootageSearchRequestSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          sendError(res, 400, "Invalid search request");
          return;
        }
        const results = await ytdlp.search(parsed.data);
        res.json({ success: true, results });
      } catch (err) {
        sendError(res, 500, errorMessage(err, "Footage search failed"));
      }
    }),
  );

  router.get(
    "/api/footage/heatmap/:videoId",
    asyncHandler(async (req, res) => {
      try {
        const videoId = String(req.params.videoId ?? "").replace(/^vid_/, "").trim();
        if (!SAFE_VIDEO_ID_RE.test(videoId)) {
          sendError(res, 400, "Invalid videoId");
          return;
        }
        const refresh = req.query.refresh === "true" || req.query.refresh === "1";
        const heatmap = await ytdlp.getHeatmap(videoId, refresh);
        if (res.writableEnded || res.destroyed) return;
        res.json({ success: true, heatmap });
      } catch (err) {
        if (!res.writableEnded && !res.destroyed) {
          sendError(res, 500, errorMessage(err, "Failed to load heatmap"));
        }
      }
    }),
  );

  router.get(
    "/api/footage/formats/:videoId",
    asyncHandler(async (req, res) => {
      try {
        const videoId = String(req.params.videoId ?? "").replace(/^vid_/, "").trim();
        if (!SAFE_VIDEO_ID_RE.test(videoId)) {
          sendError(res, 400, "Invalid videoId");
          return;
        }
        const formats = await ytdlp.getFormats(videoId);
        if (res.writableEnded || res.destroyed) return;
        res.json({ success: true, formats });
      } catch (err) {
        if (!res.writableEnded && !res.destroyed) {
          sendError(res, 500, errorMessage(err, "Failed to load formats"));
        }
      }
    }),
  );

  router.post(
    "/api/footage/publish-dates",
    jsonParser,
    asyncHandler(async (req, res) => {
      try {
        const rawIds = (req.body as { ids?: unknown })?.ids;
        const ids = Array.isArray(rawIds) ? rawIds.map(String) : [];
        const dates = await ytdlp.getPublishDates(ids);
        res.json({ success: true, dates });
      } catch (err) {
        sendError(res, 500, errorMessage(err, "Failed to load publish dates"));
      }
    }),
  );

  // 4. Cuts SSE, batch, ZIP export, cancel, download (static subpaths before :jobId param).
  router.get("/api/footage/cuts/events", (req, res) => {
    cutsManager.subscribeSse(req, res);
  });

  router.post("/api/footage/cuts/batch", jsonParser, (req, res) => {
    try {
      const parsed = FootageCutsBatchRequestSchema.safeParse(req.body ?? {});
      if (!parsed.success || !parsed.data.projectId.trim() || parsed.data.cuts.length === 0) {
        sendError(res, 400, "Missing projectId or cuts array");
        return;
      }
      const { projectId, cuts, qualityHeight } = parsed.data;
      const jobs = cutsManager.enqueueBatch(projectId.trim(), cuts, Number(qualityHeight) || 1080);
      res.json({ success: true, jobs });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to queue batch cuts"));
    }
  });

  router.post(
    "/api/footage/cuts/export-zip",
    jsonParser,
    asyncHandler(async (req, res) => {
      try {
        const parsed = FootageExportZipRequestSchema.safeParse(req.body ?? {});
        if (!parsed.success || !parsed.data.projectId.trim()) {
          sendError(res, 400, "Missing projectId");
          return;
        }
        const { projectId, projectName } = parsed.data;
        const footageRoots = getFootageRoots();
        const projectDir = resolveFootageProjectDir(projectId);
        if (!projectDir || isSymlink(projectDir, fsImpl)) {
          sendError(res, 400, "No cuts directory found for this project");
          return;
        }
        const cutsDirRaw = path.join(projectDir, "cuts");
        const cutsDir = resolveContainedNative(cutsDirRaw, footageRoots, fsImpl);
        if (!cutsDir || isSymlink(cutsDirRaw, fsImpl)) {
          sendError(res, 400, "No cuts directory found for this project");
          return;
        }
        const entries = collectSafeCutZipEntries(cutsDir, fsImpl, 1001);
        if (entries.length === 0) {
          sendError(res, 400, "No downloaded cut videos found to zip");
          return;
        }
        if (!fsImpl.existsSync(deps.paths.publicDir)) {
          fsImpl.mkdirSync(deps.paths.publicDir, { recursive: true });
        }
        const safeBase = sanitizeSafeFileName(
          `${(projectName || path.basename(projectDir) || "Footage").replace(/[^\w.-]/g, "_")}_Cuts_${Date.now()}.zip`,
        ) ?? `Footage_Cuts_${Date.now()}.zip`;
        const zipPath = path.join(deps.paths.publicDir, safeBase);

        await writeStreamingStoreZip(entries, zipPath, fsImpl);
        res.json({
          success: true,
          downloadUrl: `/public/${safeBase}`,
          zipName: safeBase,
          totalFiles: entries.length,
        });
      } catch (err) {
        sendError(res, 500, errorMessage(err, "Failed to export cuts ZIP"));
      }
    }),
  );

  router.get("/api/footage/cuts/project/:projectId", (req, res) => {
    try {
      const projectId = String(req.params.projectId ?? "");
      res.json({ success: true, jobs: cutsManager.listProjectJobs(projectId) });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to list project cut jobs"));
    }
  });

  router.post(
    "/api/footage/cuts/:jobId/cancel",
    asyncHandler(async (req, res) => {
      try {
        const jobId = String(req.params.jobId ?? "");
        const success = await cutsManager.cancelJob(jobId);
        res.json({ success });
      } catch (err) {
        sendError(res, 500, errorMessage(err, "Failed to cancel cut job"));
      }
    }),
  );

  router.post(
    "/api/footage/download-cut",
    jsonParser,
    asyncHandler(async (req, res) => {
      try {
        const parsed = FootageDownloadCutRequestSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          sendError(res, 400, "Missing cut data");
          return;
        }
        const { projectId, cut, qualityHeight } = parsed.data;
        const job = cutsManager.enqueueBatch(projectId, [cut], Number(qualityHeight) || 1080)[0];
        if (!job) {
          res.status(500).json({ success: false, error: "Failed to queue job" });
          return;
        }
        const result = await cutsManager.waitForJobCompletion(job.id, res, 90_000);
        if (!res.headersSent) {
          res.json(result);
        }
      } catch (err) {
        if (!res.headersSent) {
          sendError(res, 500, errorMessage(err, "Failed to download cut"));
        }
      }
    }),
  );

  router.post("/api/footage/download-all-cuts", jsonParser, (req, res) => {
    try {
      const parsed = FootageCutsBatchRequestSchema.safeParse(req.body ?? {});
      if (!parsed.success || parsed.data.cuts.length === 0) {
        sendError(res, 400, "No cuts provided");
        return;
      }
      const { projectId, cuts, qualityHeight } = parsed.data;
      const jobs = cutsManager.enqueueBatch(projectId.trim(), cuts, Number(qualityHeight) || 1080);
      res.json({ success: true, jobs });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to queue cut downloads"));
    }
  });

  // 5. Folder reveal & range-stream cut.
  router.post(
    "/api/footage/open-export-folder",
    jsonParser,
    asyncHandler(async (req, res) => {
      try {
        const parsed = FootageOpenExportFolderRequestSchema.safeParse(req.body ?? {});
        const folderPathRaw = parsed.success && parsed.data.folderPath ? parsed.data.folderPath.trim() : "";
        const projectId = parsed.success && parsed.data.projectId ? parsed.data.projectId.trim() : "";

        const footageRoots = getFootageRoots();
        const exportDir = getFootageExportDir();
        const primaryDir = getPrimaryFootageDir();
        const projectDir = projectId ? resolveFootageProjectDir(projectId) ?? primaryDir : primaryDir;
        const cutsDir = path.join(projectDir, "cuts");
        const fallbackTarget = fsImpl.existsSync(cutsDir)
          ? cutsDir
          : fsImpl.existsSync(projectDir)
            ? projectDir
            : primaryDir;

        let candidate = folderPathRaw;
        if (candidate && isUnsafeRawPath(candidate)) {
          res.json({ success: false });
          return;
        }
        if (candidate && !fsImpl.existsSync(candidate)) {
          const baseName = sanitizeSafeFileName(path.basename(candidate));
          if (baseName) {
            const inProjectCuts = path.join(cutsDir, baseName);
            if (fsImpl.existsSync(inProjectCuts)) {
              candidate = inProjectCuts;
            } else {
              let found = "";
              for (const root of footageRoots) {
                try {
                  for (const entry of fsImpl.readdirSync(root, { withFileTypes: true })) {
                    if (!entry.isDirectory()) continue;
                    const probe = path.join(root, entry.name, "cuts", baseName);
                    if (fsImpl.existsSync(probe)) {
                      found = probe;
                      break;
                    }
                  }
                } catch {
                  // Ignore unreadable root.
                }
                if (found) break;
              }
              candidate = found || fallbackTarget;
            }
          } else {
            candidate = fallbackTarget;
          }
        }
        if (!candidate) candidate = fallbackTarget;

        const allowedRoots = [...footageRoots, exportDir, defaultFootageDir, primaryDir];
        const contained = folderPathRaw
          ? resolveContainedNative(candidate, allowedRoots, fsImpl)
          : resolveContainedNative(fallbackTarget, allowedRoots, fsImpl);
        if (!contained) {
          res.json({ success: false });
          return;
        }

        const ok = await deps.shellAdapter.showItemInFolder(contained);
        res.json({ success: ok });
      } catch (err) {
        sendError(res, 500, errorMessage(err, "Failed to open export folder"));
      }
    }),
  );

  router.get("/api/footage/stream-cut", (req, res) => {
    try {
      const rawPath = String(req.query.path ?? "").trim();
      if (!rawPath) {
        sendError(res, 400, "Missing path parameter");
        return;
      }
      if (isUnsafeRawPath(rawPath)) {
        sendError(res, 403, "Access denied: path outside allowed media directories");
        return;
      }
      const resolved = path.resolve(rawPath);
      const allowedRoots = [
        ...getFootageRoots(),
        getFootageExportDir(),
        ...deps.paths.knownDraftsDirs(),
        deps.paths.draftsDir,
        deps.paths.cacheDir,
      ];

      if (!ALLOWED_STREAM_EXT_RE.test(resolved) || !allowedRoots.some((root) => isPathInsideRoot(root, resolved))) {
        sendError(res, 403, "Access denied: path outside allowed media directories");
        return;
      }
      if (isSymlink(resolved, fsImpl)) {
        sendError(res, 403, "Access denied: resolved media target outside allowed directories");
        return;
      }
      if (!fsImpl.existsSync(resolved) || !fsImpl.statSync(resolved).isFile()) {
        sendError(res, 404, "File not found");
        return;
      }
      const canonical = resolveContainedNative(resolved, allowedRoots, fsImpl);
      if (!canonical || !ALLOWED_STREAM_EXT_RE.test(canonical)) {
        sendError(res, 403, "Access denied: resolved media target outside allowed directories");
        return;
      }
      const ext = path.extname(canonical).toLowerCase();
      const contentType = STREAM_MIME_BY_EXT[ext] ?? "video/mp4";
      serveAudioFileWithRange(req, res, canonical, contentType, fsImpl);
    } catch (err) {
      if (!res.headersSent) {
        sendError(res, 500, errorMessage(err, "Failed to stream cut"));
      }
    }
  });

  // 6. Add cuts to editor (footage containment + ProjectStore.updateConfig mutex + DirectLinkRegistry).
  router.post(
    "/api/footage/add-to-editor",
    jsonParser,
    asyncHandler(async (req, res) => {
      try {
        const parsed = FootageAddToEditorRequestSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          const modeRaw = (req.body as { mode?: unknown })?.mode;
          if (modeRaw !== "new" && modeRaw !== "existing") {
            sendError(res, 400, "Invalid mode. Must be 'new' or 'existing'");
            return;
          }
          sendError(res, 400, "No cuts provided to add to editor");
          return;
        }

        const { mode, footageProjectId, newProjectName, targetProjectId, placeOnTimeline, cuts } = parsed.data;
        if (cuts.length === 0) {
          sendError(res, 400, "No cuts provided to add to editor");
          return;
        }

        const footageRoots = getFootageRoots();
        const exportDir = getFootageExportDir();
        const footageDir = footageProjectId ? resolveFootageProjectDir(footageProjectId) : null;
        const footageCutsDir = footageDir ? path.join(footageDir, "cuts") : null;
        const allowedCutRoots = [...footageRoots, exportDir];

        let resolvedTargetId = targetProjectId?.trim() ?? "";
        let targetDir = "";
        if (mode === "new") {
          const created = deps.projectStore.createProject(newProjectName?.trim() || undefined);
          resolvedTargetId = created.id;
          targetDir = deps.projectStore.findExistingProjectDir(resolvedTargetId) ?? "";
        } else {
          if (!resolvedTargetId || !isValidProjectId(resolvedTargetId)) {
            sendError(res, 400, "targetProjectId is required for existing project");
            return;
          }
          targetDir = deps.projectStore.findExistingProjectDir(resolvedTargetId) ?? "";
          if (!targetDir || !fsImpl.existsSync(targetDir) || isSymlink(targetDir, fsImpl)) {
            sendError(res, 404, "Target project directory not found");
            return;
          }
        }

        if (!targetDir || isSymlink(targetDir, fsImpl) || !fsImpl.existsSync(path.join(targetDir, "project_config.json"))) {
          sendError(res, 404, "Target project_config.json not found");
          return;
        }

        const videosDir = path.join(targetDir, "videos");
        const thumbsDir = path.join(targetDir, "thumbnails");
        if (!fsImpl.existsSync(videosDir)) fsImpl.mkdirSync(videosDir, { recursive: true });
        if (!fsImpl.existsSync(thumbsDir)) fsImpl.mkdirSync(thumbsDir, { recursive: true });
        if (isSymlink(thumbsDir, fsImpl)) {
          sendError(res, 403, "Unsafe thumbnails directory");
          return;
        }

        let diskCuts: string[] = [];
        if (footageCutsDir && fsImpl.existsSync(footageCutsDir) && !isSymlink(footageCutsDir, fsImpl)) {
          try {
            diskCuts = fsImpl.readdirSync(footageCutsDir).filter((name) => name.toLowerCase().endsWith(".mp4"));
          } catch {
            diskCuts = [];
          }
        }

        const newAssets: Array<
          NonNullable<ProjectConfigRecord["mediaAssets"]>[number] & {
            id: string;
            name: string;
            url: string;
            filePath: string;
            duration: number;
          }
        > = [];
        const ffmpegBin = deps.runtime?.getFFmpegBin();
        const spawnEnv = deps.runtime?.getSpawnEnv() ?? env;

        for (let i = 0; i < cuts.length; i += 1) {
          const cut = cuts[i]!;
          let candidatePath = "";
          if (typeof cut.filePath === "string" && cut.filePath.trim()) {
            const contained = resolveContainedNative(cut.filePath.trim(), allowedCutRoots, fsImpl);
            if (contained && fsImpl.statSync(contained).isFile()) {
              candidatePath = contained;
            }
          } else if (footageCutsDir) {
            const match = diskCuts.find(
              (name) => (cut.id && name.includes(cut.id)) || (cut.videoId && name.includes(cut.videoId)),
            );
            if (match) {
              const contained = resolveContainedNative(path.join(footageCutsDir, match), [footageCutsDir], fsImpl);
              if (contained && fsImpl.statSync(contained).isFile()) {
                candidatePath = contained;
              }
            }
          }

          if (!candidatePath) continue;

          let duration = Number(cut.duration) || 5;
          let width = 1920;
          let height = 1080;
          if (deps.mediaProbe) {
            try {
              const probed = await deps.mediaProbe.probeVideo(candidatePath);
              if (probed) {
                if (probed.displayW > 0) width = probed.displayW;
                if (probed.displayH > 0) height = probed.displayH;
                if (probed.duration > 0) duration = probed.duration;
              }
            } catch {
              // Keep fallback dimensions/duration.
            }
          }

          const assetId = `proj_media_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          const thumbName = `${assetId}.jpg`;
          const thumbPath = path.join(thumbsDir, thumbName);
          if (ffmpegBin && fsImpl.existsSync(ffmpegBin)) {
            for (const seek of ["0.1", "0"]) {
              try {
                await spawnWithAbort(
                  ffmpegBin,
                  ["-v", "error", "-y", "-ss", seek, "-i", candidatePath, "-vframes", "1", "-q:v", "2", thumbPath],
                  { timeoutMs: 10_000, env: spawnEnv, spawnFn: deps.spawnFn },
                );
                if (fsImpl.existsSync(thumbPath)) break;
              } catch {
                // Try fallback seek 0 or skip thumbnail.
              }
            }
          }

          const streamUrl = `/api/media/stream?path=${encodeURIComponent(candidatePath)}`;
          const thumbnailUrl = fsImpl.existsSync(thumbPath)
            ? `/projects/${resolvedTargetId}/thumbnails/${thumbName}`
            : undefined;

          newAssets.push({
            id: assetId,
            name: path.basename(candidatePath),
            type: "video",
            url: streamUrl,
            filePath: candidatePath,
            originalUrl: streamUrl,
            thumbnailUrl,
            canonicalPoster: thumbnailUrl,
            width,
            height,
            duration,
            isDirectLink: true,
            proxyStatus: "ready",
          });
        }

        if (newAssets.length === 0) {
          sendError(
            res,
            400,
            "None of the selected cuts could be found on disk. Please ensure the cuts are downloaded first.",
          );
          return;
        }

        const shouldPlace = mode === "new" || Boolean(placeOnTimeline);
        await deps.projectStore.updateConfig<ProjectConfigRecord>(resolvedTargetId, (cfg) => {
          const existingAssets = Array.isArray(cfg.mediaAssets) ? cfg.mediaAssets : [];
          const nextAssets = [...existingAssets, ...newAssets];

          let nextOverlays = Array.isArray(cfg.overlayClips) ? [...cfg.overlayClips] : [];
          let nextDuration = typeof cfg.duration === "number" ? cfg.duration : 0;

          if (mode === "new") {
            let cursor = 0;
            nextOverlays = newAssets.map((asset) => {
              const dur = Number(asset.duration) || 5;
              const clip = {
                id: `clip_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
                name: asset.name,
                type: "video",
                url: asset.url,
                timelineStart: cursor,
                duration: dur,
                trackIndex: 1,
                assetId: asset.id,
                mediaOffset: 0,
                volume: 1,
                scale: 100,
                positionX: 0,
                positionY: 0,
              };
              cursor += dur;
              return clip;
            });
            nextDuration = cursor;
          } else if (placeOnTimeline) {
            let maxTrack = 1;
            for (const clip of nextOverlays) {
              const ti = (clip as { trackIndex?: unknown })?.trackIndex;
              if (typeof ti === "number" && ti > maxTrack) maxTrack = ti;
            }
            const trackIndex = maxTrack + 1;
            let cursor = 0;
            for (const asset of newAssets) {
              const dur = Number(asset.duration) || 5;
              nextOverlays.push({
                id: `clip_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
                name: asset.name,
                type: "video",
                url: asset.url,
                timelineStart: cursor,
                duration: dur,
                trackIndex,
                assetId: asset.id,
                mediaOffset: 0,
                volume: 1,
                scale: 100,
                positionX: 0,
                positionY: 0,
              });
              cursor += dur;
            }
            if (cursor > nextDuration) nextDuration = cursor;
          }

          return {
            ...cfg,
            mediaAssets: nextAssets,
            overlayClips: nextOverlays,
            duration: nextDuration,
          };
        });

        if (mode === "new" && newAssets[0]?.thumbnailUrl) {
          const coverPath = path.join(targetDir, "cover.jpg");
          const firstThumb = path.join(thumbsDir, `${String(newAssets[0].id)}.jpg`);
          if (!fsImpl.existsSync(coverPath) && fsImpl.existsSync(firstThumb)) {
            try {
              fsImpl.copyFileSync(firstThumb, coverPath);
            } catch {
              // Ignore cover copy error.
            }
          }
        }

        res.json({
          success: true,
          projectId: resolvedTargetId,
          addedAssetsCount: newAssets.length,
          placedOnTimeline: shouldPlace,
        });
      } catch (err) {
        sendError(res, 500, errorMessage(err, "Failed to add cuts to editor"));
      }
    }),
  );

  return {
    router,
    dispose: () => {
      cutsManager.dispose();
      ytdlp.dispose();
      projectDirCache.clear();
    },
  };
}
