import nodeFs from "node:fs";
import path from "node:path";
import express, { type Router } from "express";
import { errorMessage, sendError } from "../core/errors";
import { isPathInsideRoot, type BackendPaths } from "../core/paths";

export const CLEANUP_EXPORT_EXTENSIONS = new Set([
  ".mp4",
  ".mov",
  ".webm",
  ".mkv",
  ".mp3",
  ".wav",
  ".flac",
  ".zip",
]);

export interface ExportCleanupRouterDeps {
  paths: BackendPaths;
  fs?: Pick<
    typeof nodeFs,
    "existsSync" | "readdirSync" | "statSync" | "lstatSync" | "unlinkSync" | "realpathSync"
  >;
}

function unlinkIfContained(
  rootDir: string,
  fileName: string,
  fsImpl: NonNullable<ExportCleanupRouterDeps["fs"]>,
): boolean {
  if (!fsImpl.existsSync(rootDir)) return false;
  const candidate = path.join(rootDir, fileName);
  try {
    const lstat = fsImpl.lstatSync(candidate);
    if (lstat.isSymbolicLink() || !lstat.isFile()) return false;
    const realRoot = fsImpl.realpathSync(rootDir);
    const realCandidate = fsImpl.realpathSync(candidate);
    if (!isPathInsideRoot(realRoot, realCandidate)) return false;
    fsImpl.unlinkSync(realCandidate);
    return true;
  } catch {
    return false;
  }
}

export function createExportCleanupRouter(deps: ExportCleanupRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const jsonParser = express.json({ limit: "1mb" });

  router.post("/api/cleanup-export-file", jsonParser, (req, res) => {
    try {
      const { fileUrl } = (req.body ?? {}) as { fileUrl?: unknown };
      if (!fileUrl || typeof fileUrl !== "string") {
        sendError(res, 400, "Missing fileUrl");
        return;
      }
      const fileName = path.basename(fileUrl);
      const ext = path.extname(fileName).toLowerCase();
      if (!CLEANUP_EXPORT_EXTENSIONS.has(ext)) {
        sendError(res, 400, "Invalid file extension for cleanup");
        return;
      }
      const roots = [
        deps.paths.publicDir,
        deps.paths.uploadsDir,
        path.join(deps.paths.publicDir, "uploads"),
      ];
      let deleted = false;
      for (const root of roots) {
        if (unlinkIfContained(root, fileName, fsImpl)) {
          deleted = true;
          break;
        }
      }
      res.json({ success: true, deleted, file: fileName });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to cleanup file"));
    }
  });

  router.post("/api/cleanup-all-old-exports", jsonParser, (_req, res) => {
    try {
      const publicDir = deps.paths.publicDir;
      if (!fsImpl.existsSync(publicDir)) {
        res.json({ success: true, freedBytes: 0, count: 0 });
        return;
      }
      const realRoot = fsImpl.realpathSync(publicDir);
      let freedBytes = 0;
      let deletedCount = 0;
      for (const entry of fsImpl.readdirSync(publicDir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const ext = path.extname(entry.name).toLowerCase();
        if (!CLEANUP_EXPORT_EXTENSIONS.has(ext)) continue;
        const fullPath = path.join(publicDir, entry.name);
        try {
          const lstat = fsImpl.lstatSync(fullPath);
          if (lstat.isSymbolicLink() || !lstat.isFile()) continue;
          const realCandidate = fsImpl.realpathSync(fullPath);
          if (!isPathInsideRoot(realRoot, realCandidate)) continue;
          const stat = fsImpl.statSync(realCandidate);
          freedBytes += stat.size;
          fsImpl.unlinkSync(realCandidate);
          deletedCount += 1;
        } catch {
          // Ignore locked or disappearing files during bulk cleanup.
        }
      }
      res.json({
        success: true,
        deletedCount,
        freedBytes,
        freedMB: Number.parseFloat((freedBytes / (1024 * 1024)).toFixed(2)),
      });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to clean old exports"));
    }
  });

  return router;
}
