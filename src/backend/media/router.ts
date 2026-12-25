import nodeFs from "node:fs";
import path from "node:path";
import express, { type Router } from "express";
import { errorMessage, sendError } from "../core/errors";
import {
  isSymlink,
  resolveCanonicalPath,
  resolveContainedPath,
  type BackendPaths,
  type ContainFsLike,
} from "../core/paths";
import type { SettingsService } from "../core/settings";
import type { ApprovedExportDirStore } from "../export/approved-dirs";
import type { ShellAdapter } from "../platform/adapters";
import type { DirectLinkRegistry } from "./direct-links";
import { getProxyPreset, type ProxyJobQueue } from "./proxy";
import { verifyProjectOrDirectLinkPath } from "../projects/media-path";
import {
  buildMediaStreamUrl,
  parseMediaStreamPath,
  resolveExistingProjectDir,
  resolveMediaFilePath,
  type MediaAssetLike,
} from "./url";

export type MediaRouterFsLike = ContainFsLike &
  Pick<typeof nodeFs, "statSync" | "readFileSync" | "mkdirSync" | "createReadStream">;

export interface MediaRouterDeps {
  paths: BackendPaths;
  settings: Pick<SettingsService, "read">;
  directLinks: DirectLinkRegistry;
  approvedExportDirs?: Pick<ApprovedExportDirStore, "getAllowedRoots">;
  proxyQueue: ProxyJobQueue;
  shellAdapter: ShellAdapter;
  resolveProjectDir?: (projectId: string) => string | null;
  fs?: MediaRouterFsLike;
}

const MIME_BY_EXT: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/mp4",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

const STRICT_RANGE_RE = /^bytes=(\d*)-(\d*)$/;
const UNC_PATH_RE = /^(?:\\\\|\/\/)/;
const WINDOWS_SAFE_COLON_RE = /^(?:[a-zA-Z]:)?[^:]*$/;

export function isUnsafeRawPath(value: string): boolean {
  return value.includes("\0") || UNC_PATH_RE.test(value) || !WINDOWS_SAFE_COLON_RE.test(value);
}

export interface AuthorizeMediaPathDeps {
  paths: BackendPaths;
  directLinks?: Pick<DirectLinkRegistry, "isAllowed">;
  approvedExportDirs?: Pick<ApprovedExportDirStore, "getAllowedRoots">;
}

export function authorizeMediaPath(
  candidate: string,
  deps: AuthorizeMediaPathDeps,
  fsImpl: ContainFsLike = nodeFs,
): string | null {
  if (!candidate || isUnsafeRawPath(candidate)) return null;
  const resolved = path.resolve(candidate);
  if (isUnsafeRawPath(resolved) || isSymlink(resolved, fsImpl)) return null;
  const realFn = fsImpl.realpathSync?.native ?? fsImpl.realpathSync;
  let canonical: string | null = null;
  try {
    canonical = fsImpl.existsSync(resolved) ? realFn(resolved) : resolveCanonicalPath(resolved, fsImpl);
  } catch {
    canonical = null;
  }
  if (!canonical || isUnsafeRawPath(canonical) || isSymlink(canonical, fsImpl)) return null;
  const allowedRoots = [
    ...getMediaAllowedRoots(deps.paths),
    ...(deps.approvedExportDirs?.getAllowedRoots() ?? []),
  ];
  if (resolveContainedPath(canonical, allowedRoots, fsImpl)) {
    return canonical;
  }
  if (deps.directLinks?.isAllowed(canonical)) {
    return canonical;
  }
  return null;
}

export function getMediaAllowedRoots(paths: BackendPaths): string[] {
  return Array.from(
    new Set([
      ...paths.knownDraftsDirs(),
      paths.draftsDir,
      paths.uploadsDir,
      paths.cacheDir,
      paths.publicDir,
      paths.clonedVoicesDir,
    ]),
  );
}

function parseByteRange(
  header: string,
  size: number,
): { ok: true; start: number; end: number } | { ok: false } {
  if (size <= 0) return { ok: false };
  const match = STRICT_RANGE_RE.exec(header.trim());
  if (!match) return { ok: false };
  const rawStart = match[1] ?? "";
  const rawEnd = match[2] ?? "";
  if (rawStart === "" && rawEnd === "") return { ok: false };

  let start: number;
  let end: number;
  if (rawStart === "") {
    const suffix = Number.parseInt(rawEnd, 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return { ok: false };
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number.parseInt(rawStart, 10);
    if (!Number.isFinite(start) || start < 0 || start >= size) return { ok: false };
    end = rawEnd === "" ? size - 1 : Math.min(Number.parseInt(rawEnd, 10), size - 1);
  }
  if (!Number.isFinite(end) || start > end) return { ok: false };
  return { ok: true, start, end };
}

type BodyTargetResult =
  | { kind: "ok"; target: string }
  | { kind: "denied" }
  | { kind: "missing" };

function resolveBodyTargetPath(
  body: { filePath?: unknown; url?: unknown; projectId?: unknown },
  paths: BackendPaths,
  fsImpl: MediaRouterFsLike,
  fallbackToProjectDir: boolean,
): BodyTargetResult {
  const rawFilePath = typeof body.filePath === "string" ? body.filePath.trim() : "";
  const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
  const rawProjectId = typeof body.projectId === "string" ? body.projectId.trim() : "";

  if (rawFilePath) {
    if (isUnsafeRawPath(rawFilePath)) return { kind: "denied" };
    return { kind: "ok", target: path.resolve(rawFilePath) };
  }
  if (rawUrl && rawUrl.includes("/api/media/stream")) {
    const parsed = parseMediaStreamPath(rawUrl);
    if (!parsed) {
      return rawUrl.includes("\0") || /%00/i.test(rawUrl) ? { kind: "denied" } : { kind: "missing" };
    }
    if (isUnsafeRawPath(parsed)) return { kind: "denied" };
    return { kind: "ok", target: parsed };
  }
  if (rawUrl && rawProjectId) {
    const projectDir = resolveExistingProjectDir(paths, rawProjectId, fsImpl);
    if (projectDir) {
      const strippedRaw = rawUrl
        .split(/[?#]/, 1)[0]!
        .replace(/^https?:\/\/[^/]+/, "")
        .replace(/^\/+/, "")
        .replace(new RegExp(`^projects/${rawProjectId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/`, "i"), "")
        .replace(/^projects\/[^/]+\//i, "");
      let stripped: string;
      try {
        stripped = strippedRaw
          .split("/")
          .map((seg) => decodeURIComponent(seg))
          .join("/");
      } catch {
        return { kind: "denied" };
      }
      if (isUnsafeRawPath(stripped)) return { kind: "denied" };
      const candidate = path.join(projectDir, stripped);
      const contained = resolveContainedPath(candidate, [projectDir], fsImpl);
      if (!contained) return { kind: "denied" };
      if (fsImpl.existsSync(contained)) {
        return { kind: "ok", target: contained };
      }
    }
  }
  if (fallbackToProjectDir && rawProjectId) {
    const projectDir = resolveExistingProjectDir(paths, rawProjectId, fsImpl);
    if (projectDir) return { kind: "ok", target: projectDir };
  }
  return { kind: "missing" };
}

export function createMediaRouter(deps: MediaRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const jsonParser = express.json({ limit: "10mb" });

  router.get("/api/media/stream", (req, res) => {
    try {
      const rawPath = String(req.query.path ?? "").trim();
      if (!rawPath) {
        res.status(400).send("Missing path parameter");
        return;
      }
      if (isUnsafeRawPath(rawPath)) {
        res.status(400).send("Invalid path parameter");
        return;
      }

      const canonical = authorizeMediaPath(rawPath, deps, fsImpl);
      if (!canonical) {
        res.status(403).send("Forbidden: Access to requested path is not authorized");
        return;
      }

      if (!fsImpl.existsSync(canonical)) {
        res.status(404).send("File not found on disk");
        return;
      }
      const stat = fsImpl.statSync(canonical);
      if (!stat.isFile()) {
        res.status(400).send("Target is not a valid file");
        return;
      }

      const size = stat.size;
      const ext = path.extname(canonical).toLowerCase();
      const contentType = MIME_BY_EXT[ext] ?? "application/octet-stream";
      const rangeHeader = typeof req.headers.range === "string" ? req.headers.range : "";

      if (rangeHeader) {
        const range = parseByteRange(rangeHeader, size);
        if (!range.ok) {
          res.setHeader("Content-Range", `bytes */${size}`);
          res.status(416).send("Requested range not satisfiable");
          return;
        }
        const stream = fsImpl.createReadStream(canonical, { start: range.start, end: range.end });
        req.once("close", () => {
          stream.destroy();
        });
        stream.on("error", (err) => {
          if (!res.headersSent) res.status(500).end();
          else res.destroy(err);
        });
        res.writeHead(206, {
          "Content-Range": `bytes ${range.start}-${range.end}/${size}`,
          "Accept-Ranges": "bytes",
          "Content-Length": range.end - range.start + 1,
          "Content-Type": contentType,
        });
        stream.pipe(res);
        return;
      }

      const stream = fsImpl.createReadStream(canonical);
      req.once("close", () => {
        stream.destroy();
      });
      stream.on("error", (err) => {
        if (!res.headersSent) res.status(500).end();
        else res.destroy(err);
      });
      res.writeHead(200, {
        "Content-Length": size,
        "Content-Type": contentType,
        "Accept-Ranges": "bytes",
      });
      stream.pipe(res);
    } catch (err) {
      if (!res.headersSent) {
        res.status(500).send(errorMessage(err, "Internal Server Error"));
      }
    }
  });

  router.post("/api/media/check-file-exists", jsonParser, (req, res) => {
    try {
      const body = (req.body ?? {}) as { filePath?: unknown; url?: unknown; projectId?: unknown };
      const target = resolveBodyTargetPath(body, deps.paths, fsImpl, false);
      if (target.kind !== "ok") {
        res.json({ exists: false, path: null });
        return;
      }
      const canonical = authorizeMediaPath(target.target, deps, fsImpl);
      if (!canonical) {
        res.json({ exists: false, path: null });
        return;
      }
      res.json({ exists: fsImpl.existsSync(canonical), path: canonical });
    } catch (err) {
      res.json({ exists: false, error: errorMessage(err, String(err)) });
    }
  });

  router.post("/api/media/reveal-in-folder", jsonParser, async (req, res) => {
    try {
      const body = (req.body ?? {}) as { filePath?: unknown; url?: unknown; projectId?: unknown };
      const target = resolveBodyTargetPath(body, deps.paths, fsImpl, true);
      if (target.kind === "denied") {
        sendError(res, 403, "Access denied");
        return;
      }
      if (target.kind === "missing") {
        sendError(res, 404, "File not found on disk");
        return;
      }
      const canonical = authorizeMediaPath(target.target, deps, fsImpl);
      if (!canonical) {
        sendError(res, 403, "Access denied");
        return;
      }
      if (!fsImpl.existsSync(canonical)) {
        sendError(res, 404, "File not found on disk");
        return;
      }
      const ok = await deps.shellAdapter.showItemInFolder(canonical);
      if (!ok) {
        sendError(res, 500, "Failed to reveal file in folder");
        return;
      }
      res.json({ success: true, path: canonical });
    } catch (err) {
      sendError(res, 500, errorMessage(err, String(err)));
    }
  });

  router.post("/api/generate-proxy", jsonParser, (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        projectId?: unknown;
        assetId?: unknown;
        url?: unknown;
        filePath?: unknown;
        resolution?: unknown;
      };
      const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
      const assetId = typeof body.assetId === "string" ? body.assetId.trim() : undefined;
      const url = typeof body.url === "string" ? body.url.trim() : undefined;
      const filePath = typeof body.filePath === "string" ? body.filePath.trim() : undefined;

      if (!url && !filePath) {
        sendError(res, 400, "Missing video URL or filePath");
        return;
      }
      if ((filePath && isUnsafeRawPath(filePath)) || (url && url.includes("\0"))) {
        sendError(res, 400, "Invalid media path");
        return;
      }

      const lookupProjectDir = (id: string) =>
        deps.resolveProjectDir?.(id) ?? resolveExistingProjectDir(deps.paths, id, fsImpl);
      const projectDir = projectId ? lookupProjectDir(projectId) : null;
      if (projectId && !projectDir) {
        sendError(res, 404, "Target project not found");
        return;
      }
      const configPath = projectDir ? path.join(projectDir, "project_config.json") : null;
      let mediaAssets: MediaAssetLike[] = [];
      if (configPath && fsImpl.existsSync(configPath)) {
        try {
          const parsed = JSON.parse(fsImpl.readFileSync(configPath, "utf8").replace(/^\uFEFF/, "")) as {
            mediaAssets?: unknown;
          };
          if (Array.isArray(parsed.mediaAssets)) {
            mediaAssets = parsed.mediaAssets as MediaAssetLike[];
          }
        } catch {
          // Ignore malformed project config during proxy resolution.
        }
      }

      const sourcePath = resolveMediaFilePath({ url, assetId, filePath }, mediaAssets, {
        projectId: projectId || undefined,
        resolveProjectDir: lookupProjectDir,
        fs: fsImpl,
      });
      if (!sourcePath) {
        sendError(res, 404, "Original video file not found on disk");
        return;
      }
      if (isUnsafeRawPath(sourcePath)) {
        sendError(res, 400, "Invalid media path");
        return;
      }
      const canonicalSource = projectDir
        ? verifyProjectOrDirectLinkPath(sourcePath, projectDir, deps, fsImpl)
        : authorizeMediaPath(sourcePath, deps, fsImpl);
      if (!canonicalSource) {
        sendError(res, 403, "Forbidden: Access to requested path is not authorized");
        return;
      }
      if (!fsImpl.existsSync(canonicalSource)) {
        sendError(res, 404, "Original video file not found on disk");
        return;
      }

      const ext = path.extname(canonicalSource);
      const baseName = path.basename(canonicalSource, ext).replace(/_proxy(360|540|720)p$/, "");
      const resolution =
        (typeof body.resolution === "string" && body.resolution.trim()) ||
        deps.settings.read().proxyResolution ||
        "720P";
      const preset = getProxyPreset(resolution);

      const hasProjectConfig = Boolean(projectId && projectDir && configPath);
      const proxyDir = hasProjectConfig
        ? path.join(projectDir!, "cache", "proxies")
        : path.join(deps.paths.cacheDir, "proxies");
      const urlPrefix = hasProjectConfig ? `/projects/${encodeURIComponent(projectId)}/cache/proxies/` : "";

      for (const tag of ["proxy360p", "proxy540p", "proxy720p"] as const) {
        const existingFileName = `${baseName}_${tag}.mp4`;
        const existingPath = path.join(proxyDir, existingFileName);
        if (fsImpl.existsSync(existingPath) && fsImpl.statSync(existingPath).size > 100) {
          const existingUrl = hasProjectConfig
            ? `${urlPrefix}${encodeURIComponent(existingFileName)}`
            : buildMediaStreamUrl(existingPath);
          res.json({ success: true, proxyUrl: existingUrl, assetId, cached: true });
          return;
        }
      }

      if (!hasProjectConfig) {
        res.json({ success: true, proxyUrl: null, assetId, proxyStatus: "none" });
        return;
      }

      if (!fsImpl.existsSync(proxyDir)) fsImpl.mkdirSync(proxyDir, { recursive: true });
      const proxyFileName = `${baseName}_${preset.tag}.mp4`;
      const proxyPath = path.join(proxyDir, proxyFileName);
      const proxyUrl = `${urlPrefix}${encodeURIComponent(proxyFileName)}`;

      const enqueued = deps.proxyQueue.enqueue({
        projectId,
        assetId,
        inputPath: canonicalSource,
        proxyPath,
        proxyPublicUrl: proxyUrl,
        configPath: configPath!,
        resolution,
      });
      if (!enqueued && !deps.proxyQueue.isTaskPending(proxyPath)) {
        res.json({ success: true, proxyUrl: null, assetId, proxyStatus: "none" });
        return;
      }

      res.json({ success: true, proxyUrl, assetId, proxyStatus: "generating" });
    } catch (err) {
      sendError(res, 500, errorMessage(err, String(err)));
    }
  });

  return router;
}
