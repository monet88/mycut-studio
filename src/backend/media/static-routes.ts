import nodeFs from "node:fs";
import path from "node:path";
import express, { type RequestHandler, type Response, type Router } from "express";
import type { R2CatalogService } from "../catalog/r2";
import { normalizeRequestPath } from "../core/http-auth";
import type { BackendPaths } from "../core/paths";

export interface MediaStaticRouterDeps {
  paths: BackendPaths;
  r2Catalog: R2CatalogService;
  fs?: Pick<typeof nodeFs, "existsSync">;
}

const AUDIO_FILE_RE = /^[a-zA-Z0-9._-]+\.(mp3|wav|ogg|m4a)$/i;
const IMAGE_FILE_RE = /^[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp|gif|svg)$/i;
const FOLDER_RE = /^[a-zA-Z0-9._-]+$/;
const MP3_FILE_RE = /^[a-zA-Z0-9._-]+\.mp3$/i;

const TS_OWNED_STATIC_PREFIXES = [
  "/public/",
  "/uploads/",
  "/test_dialogues/",
  "/voice-previews/",
  "/cloned-voices/",
  "/audio/",
  "/promo/",
  "/notifications/",
  "/support/",
  "/stickers/",
] as const;

function hasTraversalToken(value: string): boolean {
  return (
    value === "." ||
    value === ".." ||
    value.includes("..") ||
    value.includes("/") ||
    value.includes("\\") ||
    value.includes("\0")
  );
}

function getRawPathname(rawUrl: string): string {
  return String(rawUrl || "/").split(/[?#]/, 1)[0] || "/";
}

function rawPathnameHasEncodedTraversal(rawPathname: string): boolean {
  return (
    rawPathname.includes("\\") ||
    /%(?:25)*(?:2e|2f|5c|00)/i.test(rawPathname) ||
    /(?:^|\/)\.\.(?:\/|$)/.test(rawPathname)
  );
}

function asyncHandler(fn: RequestHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function isTsOwnedStaticPath(rawPath: string): boolean {
  const normalized = normalizeRequestPath(rawPath);
  return TS_OWNED_STATIC_PREFIXES.some((prefix) => {
    const bare = prefix.slice(0, -1);
    return normalized === bare || normalized.startsWith(prefix);
  });
}

function sendAssetFile(res: Response, filePath: string, cacheControl: string, contentType?: string): void {
  if (contentType) res.setHeader("Content-Type", contentType);
  res.setHeader("Cache-Control", cacheControl);
  res.sendFile(filePath);
}

export function createMediaStaticRouter(deps: MediaStaticRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const staticHandlers = new Map<string, RequestHandler>();

  const serveDir = (dir: string): RequestHandler => {
    let handler = staticHandlers.get(dir);
    if (!handler) {
      handler = express.static(dir, { index: false, redirect: false });
      staticHandlers.set(dir, handler);
    }
    return handler;
  };

  const resolveSecondaryPublicDir = (): string | null => {
    if (deps.paths.resourcesDir === deps.paths.appDataDir) return null;
    const resPublic = path.join(deps.paths.resourcesDir, "public");
    if (fsImpl.existsSync(resPublic)) return resPublic;
    const activeDist = deps.paths.activeDistDir();
    if (activeDist && fsImpl.existsSync(activeDist)) return activeDist;
    const resDist = path.join(deps.paths.resourcesDir, "dist");
    return fsImpl.existsSync(resDist) ? resDist : null;
  };

  const rejectEncodedTraversal: RequestHandler = (req, res, next) => {
    const rawPathname = getRawPathname(req.originalUrl);
    if (isTsOwnedStaticPath(rawPathname) && rawPathnameHasEncodedTraversal(rawPathname)) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    next();
  };
  router.use(rejectEncodedTraversal);

  // Mount local static directories first so cached/bundled files serve synchronously without R2 lookup.
  router.use("/public/uploads", (req, res, next) => serveDir(deps.paths.uploadsDir)(req, res, next));
  router.use("/uploads", (req, res, next) => serveDir(deps.paths.uploadsDir)(req, res, next));
  router.use("/public", (req, res, next) => serveDir(deps.paths.publicDir)(req, res, next));
  router.use("/public", (req, res, next) => {
    const secondary = resolveSecondaryPublicDir();
    if (!secondary) {
      next();
      return;
    }
    serveDir(secondary)(req, res, next);
  });
  router.use("/test_dialogues", (req, res, next) =>
    serveDir(path.join(deps.paths.publicDir, "test_dialogues"))(req, res, next),
  );
  router.use("/voice-previews", (req, res, next) => {
    const secondary = resolveSecondaryPublicDir();
    if (!secondary) {
      next();
      return;
    }
    serveDir(path.join(secondary, "voice-previews"))(req, res, next);
  });
  router.use("/voice-previews", (req, res, next) =>
    serveDir(path.join(deps.paths.publicDir, "voice-previews"))(req, res, next),
  );
  router.use("/cloned-voices", (req, res, next) => serveDir(deps.paths.clonedVoicesDir)(req, res, next));

  const audioHandler: RequestHandler = async (req, res, next) => {
    const folder = String(req.params.folder ?? "").trim().toLowerCase();
    const filename = String(req.params.filename ?? "").trim();
    if (hasTraversalToken(folder) || hasTraversalToken(filename)) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if ((folder !== "music" && folder !== "sfx") || !AUDIO_FILE_RE.test(filename)) {
      next();
      return;
    }
    const { filePath } = await deps.r2Catalog.prefetchAsset(`audio/${folder}/${filename}`);
    if (filePath) {
      sendAssetFile(res, filePath, "public, max-age=31536000, immutable");
      return;
    }
    next();
  };
  const wrappedAudioHandler = asyncHandler(audioHandler);
  router.get("/public/audio/:folder/:filename", wrappedAudioHandler);
  router.get("/audio/:folder/:filename", wrappedAudioHandler);

  router.get(
    "/promo/:filename",
    asyncHandler(async (req, res, next) => {
      const filename = String(req.params.filename ?? "").trim();
      if (hasTraversalToken(filename)) {
        res.status(403).json({ error: "Forbidden" });
        return;
      }
      if (!IMAGE_FILE_RE.test(filename)) {
        next();
        return;
      }
      const { filePath } = await deps.r2Catalog.prefetchAsset(`promo/${filename}`);
      if (filePath) {
        sendAssetFile(res, filePath, "public, max-age=86400");
        return;
      }
      next();
    }),
  );

  const notificationsHandler: RequestHandler = async (req, res, next) => {
    const filename = String(req.params.filename ?? "").trim();
    if (hasTraversalToken(filename)) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (!IMAGE_FILE_RE.test(filename)) {
      next();
      return;
    }
    const { filePath } = await deps.r2Catalog.prefetchAsset(`notifications/${filename}`);
    if (filePath) {
      sendAssetFile(res, filePath, "public, max-age=31536000, immutable");
      return;
    }
    next();
  };
  const wrappedNotificationsHandler = asyncHandler(notificationsHandler);
  router.get("/public/notifications/:filename", wrappedNotificationsHandler);
  router.get("/notifications/:filename", wrappedNotificationsHandler);

  const supportHandler: RequestHandler = async (req, res, next) => {
    const filename = String(req.params.filename ?? "").trim();
    if (hasTraversalToken(filename)) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (!IMAGE_FILE_RE.test(filename)) {
      next();
      return;
    }
    const { filePath } = await deps.r2Catalog.prefetchAsset(`support/${filename}`);
    if (filePath) {
      sendAssetFile(res, filePath, "public, max-age=86400");
      return;
    }
    next();
  };
  const wrappedSupportHandler = asyncHandler(supportHandler);
  router.get("/public/support/:filename", wrappedSupportHandler);
  router.get("/support/:filename", wrappedSupportHandler);

  const stickersHandler: RequestHandler = async (req, res, next) => {
    const folder = String(req.params.folder ?? "").trim();
    const filename = String(req.params.filename ?? "").trim();
    if ((folder && hasTraversalToken(folder)) || hasTraversalToken(filename)) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if ((folder && !FOLDER_RE.test(folder)) || !IMAGE_FILE_RE.test(filename)) {
      next();
      return;
    }
    const relPath = folder ? `stickers/${folder}/${filename}` : `stickers/${filename}`;
    const { filePath } = await deps.r2Catalog.prefetchAsset(relPath);
    if (filePath) {
      sendAssetFile(res, filePath, "public, max-age=31536000, immutable");
      return;
    }
    next();
  };
  const wrappedStickersHandler = asyncHandler(stickersHandler);
  router.get("/public/stickers/:filename", wrappedStickersHandler);
  router.get("/stickers/:filename", wrappedStickersHandler);
  router.get("/public/stickers/:folder/:filename", wrappedStickersHandler);
  router.get("/stickers/:folder/:filename", wrappedStickersHandler);

  router.get(
    "/voice-previews/:filename",
    asyncHandler(async (req, res, next) => {
      const filename = String(req.params.filename ?? "").trim();
      if (hasTraversalToken(filename)) {
        res.status(403).json({ error: "Forbidden" });
        return;
      }
      if (!MP3_FILE_RE.test(filename)) {
        next();
        return;
      }
      const { filePath } = await deps.r2Catalog.prefetchAsset(`voice-previews/${filename}`);
      if (filePath) {
        sendAssetFile(res, filePath, "public, max-age=31536000, immutable", "audio/mpeg");
        return;
      }
      res.status(404).json({ error: "Voice preview not found locally and R2 CDN URL is not configured." });
    }),
  );

  // Never let missing media/catalog static requests wake legacy-server.cjs or return SPA index.html.
  router.use((req, res, next) => {
    if (isTsOwnedStaticPath(getRawPathname(req.originalUrl))) {
      res.status(404).json({ error: "Not Found" });
      return;
    }
    next();
  });

  return router;
}
