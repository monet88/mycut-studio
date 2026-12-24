import nodeFs from "node:fs";
import path from "node:path";
import express, { type RequestHandler, type Response, type Router } from "express";
import { isSafeFileName, isValidProjectId } from "../../shared/contracts";
import { normalizeRequestPath } from "../core/http-auth";
import { resolveContainedPath, type BackendPaths } from "../core/paths";
import type { ProjectStore } from "./store";

export interface ProjectsStaticRouterDeps {
  paths: BackendPaths;
  projectStore: ProjectStore;
  getCachedFilmstrip?: (filePath: string) => Buffer | undefined;
  fs?: typeof nodeFs;
  platform?: NodeJS.Platform;
}

const STATIC_OPTIONS = {
  index: false,
  redirect: false,
  setHeaders: (res: Response, filePath: string) => {
    if (filePath.includes("filmstrip") || filePath.includes("waveform") || filePath.includes("thumbnails")) {
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    } else if (filePath.includes("cache")) {
      res.setHeader("Cache-Control", "no-cache, must-revalidate");
    }
  },
};

function getRawPathname(rawUrl: string): string {
  return String(rawUrl || "/").split(/[?#]/, 1)[0] || "/";
}

export function hasEncodedTraversal(rawPathname: string): boolean {
  return (
    rawPathname.includes("\\") ||
    /%(?:25)*(?:2e|2f|5c|00)/i.test(rawPathname) ||
    /(?:^|\/)\.\.(?:\/|$)/.test(rawPathname)
  );
}

function isProjectsPath(rawPath: string): boolean {
  const normalized = normalizeRequestPath(rawPath);
  return normalized === "/projects" || normalized.startsWith("/projects/");
}

export function normalizeFootageDir(
  rawDir: unknown,
  fallbackDir: string,
  folderName: "Footage Projects" | "Footage Videos" = "Footage Projects",
): string {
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
  if (normalized.endsWith("/catcut")) return path.join(resolved, folderName);
  return path.join(resolved, "CatCut", folderName);
}

function resolveKnownFootageDirs(paths: BackendPaths, fsImpl: typeof nodeFs, platform: NodeJS.Platform): string[] {
  const dirs = new Set<string>();
  const addIfExists = (dir: unknown) => {
    if (typeof dir !== "string" || !dir.trim()) return;
    const resolved = path.resolve(dir.trim());
    if (fsImpl.existsSync(resolved)) dirs.add(resolved);
  };
  const defaultFootageDir = path.join(paths.appDataDir, "Footage Projects");
  addIfExists(defaultFootageDir);
  if (fsImpl.existsSync(paths.serverConfigPath)) {
    try {
      const cfg = JSON.parse(fsImpl.readFileSync(paths.serverConfigPath, "utf8").replace(/^\uFEFF/, "")) as Record<
        string,
        unknown
      >;
      if (typeof cfg.footageDraftsDir === "string" && cfg.footageDraftsDir.trim()) {
        addIfExists(normalizeFootageDir(cfg.footageDraftsDir, defaultFootageDir));
      }
      if (typeof cfg.footageDir === "string" && cfg.footageDir.trim()) {
        addIfExists(normalizeFootageDir(cfg.footageDir, defaultFootageDir));
      }
      if (Array.isArray(cfg.knownFootageDirs)) {
        for (const item of cfg.knownFootageDirs) addIfExists(item);
      }
    } catch {
      // Ignore unreadable server config during footage lookup.
    }
  }
  if (platform === "win32") {
    for (const drive of ["C", "D", "E", "F", "G"]) {
      addIfExists(`${drive}:\\CatCut\\Footage Projects`);
      addIfExists(`${drive}:\\Catcut\\Footage Projects`);
    }
  }
  return Array.from(dirs);
}

function isSafeStaticTarget(rootDir: string, reqPath: string, fsImpl: typeof nodeFs): boolean {
  let decoded: string;
  try {
    decoded = decodeURIComponent(reqPath);
  } catch {
    return false;
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return false;
  const rel = decoded.replace(/^\/+/, "");
  if (!rel) return true;
  const candidate = path.join(rootDir, rel);
  if (!resolveContainedPath(candidate, [rootDir], fsImpl)) return false;
  try {
    if (fsImpl.lstatSync(candidate).isSymbolicLink()) return false;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== "ENOENT" && code !== "ENOTDIR") return false;
  }
  return true;
}

export function createProjectsStaticRouter(deps: ProjectsStaticRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const platform = deps.platform ?? process.platform;
  const staticHandlers = new Map<string, RequestHandler>();

  const serveDir = (dir: string): RequestHandler => {
    let handler = staticHandlers.get(dir);
    if (!handler) {
      handler = express.static(dir, STATIC_OPTIONS);
      staticHandlers.set(dir, handler);
    }
    return handler;
  };

  router.use((req, res, next) => {
    const rawPathname = getRawPathname(req.originalUrl);
    if (isProjectsPath(rawPathname) && hasEncodedTraversal(rawPathname)) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    next();
  });

  router.use("/projects/:projectIdentifier/cache/filmstrips/:filename", (req, res, next) => {
    const projectIdentifier = String(req.params.projectIdentifier ?? "");
    const filename = String(req.params.filename ?? "");
    if (!isValidProjectId(projectIdentifier) || !isSafeFileName(filename)) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    const projectDir = deps.projectStore.findExistingProjectDir(projectIdentifier);
    if (projectDir) {
      const containedProject = resolveContainedPath(projectDir, deps.paths.knownDraftsDirs(), fsImpl);
      if (!containedProject) {
        res.status(403).json({ error: "Forbidden" });
        return;
      }
      const filmstripsDir = path.join(containedProject, "cache", "filmstrips");
      const framePath = path.join(filmstripsDir, filename);
      const containedFrame = resolveContainedPath(framePath, [filmstripsDir], fsImpl);
      if (!containedFrame) {
        res.status(403).json({ error: "Forbidden" });
        return;
      }
      try {
        if (fsImpl.lstatSync(containedFrame).isSymbolicLink()) {
          res.status(403).json({ error: "Forbidden" });
          return;
        }
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code !== "ENOENT" && code !== "ENOTDIR") {
          res.status(403).json({ error: "Forbidden" });
          return;
        }
      }
      if (deps.getCachedFilmstrip) {
        const cached = deps.getCachedFilmstrip(containedFrame);
        if (cached) {
          res.setHeader("Content-Type", "image/jpeg");
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          res.send(cached);
          return;
        }
      }
    }
    next();
  });

  router.use("/projects/footage_hub/:projectIdentifier", (req, res, next) => {
    const projectIdentifier = String(req.params.projectIdentifier ?? "");
    if (!isValidProjectId(projectIdentifier)) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    const roots = resolveKnownFootageDirs(deps.paths, fsImpl, platform);
    for (const root of roots) {
      const candidate = resolveContainedPath(path.join(root, projectIdentifier), [root], fsImpl);
      if (candidate && fsImpl.existsSync(candidate)) {
        if (!isSafeStaticTarget(candidate, req.path, fsImpl)) {
          res.status(403).json({ error: "Forbidden" });
          return;
        }
        serveDir(candidate)(req, res, next);
        return;
      }
    }
    next();
  });

  router.use("/projects/:projectIdentifier", (req, res, next) => {
    const projectIdentifier = String(req.params.projectIdentifier ?? "");
    if (!isValidProjectId(projectIdentifier)) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    const projectDir = deps.projectStore.findExistingProjectDir(projectIdentifier);
    if (projectDir) {
      const contained = resolveContainedPath(projectDir, deps.paths.knownDraftsDirs(), fsImpl);
      if (!contained) {
        res.status(403).json({ error: "Forbidden" });
        return;
      }
      if (fsImpl.existsSync(contained)) {
        if (!isSafeStaticTarget(contained, req.path, fsImpl)) {
          res.status(403).json({ error: "Forbidden" });
          return;
        }
        serveDir(contained)(req, res, next);
        return;
      }
    }
    next();
  });

  router.use("/projects", (req, res, next) => {
    serveDir(deps.paths.draftsDir)(req, res, next);
  });

  router.use((req, res, next) => {
    if (isProjectsPath(getRawPathname(req.originalUrl))) {
      res.status(404).json({ error: "Not Found" });
      return;
    }
    next();
  });

  return router;
}
