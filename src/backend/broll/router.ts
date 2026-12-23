import nodeFs from "node:fs";
import path from "node:path";
import express, { type Router } from "express";
import { errorMessage, sendError } from "../core/errors";
import { resolveContainedPath, type BackendPaths } from "../core/paths";

export interface BrollRouterDeps {
  paths: BackendPaths;
  fs?: typeof nodeFs;
  now?: () => number;
}

const BROLL_LIST_RE = /\.(mp4|webm|mov|mkv|avi|jpg|jpeg|png|gif|webp|svg)$/i;
const BROLL_UPLOAD_RE = /\.(mp4|webm|mov|mkv|avi|jpg|jpeg|png|gif|webp)$/i;
const IMAGE_LIST_RE = /\.(jpg|jpeg|png|gif|webp|svg)$/i;
const IMAGE_UPLOAD_RE = /\.(jpg|jpeg|png|gif|webp)$/i;
const WINDOWS_RESERVED_NAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9]) *(?:\..*)?$/i;
const PLACEHOLDER_VIDEO_URL =
  "https://assets.mixkit.co/videos/preview/mixkit-forest-stream-in-the-sunlight-529-large.mp4";

function isUnsafeName(raw: string): boolean {
  return !raw || raw === "." || raw === ".." || raw.includes("/") || raw.includes("\\") || raw.includes("\0");
}

function isReservedName(name: string): boolean {
  const trimmed = name.trim().replace(/[. ]+$/, "");
  const stem = path.parse(trimmed).name;
  return WINDOWS_RESERVED_NAME_RE.test(trimmed) || WINDOWS_RESERVED_NAME_RE.test(stem);
}

function isSymlink(targetPath: string, fsImpl: typeof nodeFs): boolean {
  try {
    return fsImpl.lstatSync(targetPath).isSymbolicLink();
  } catch {
    return false;
  }
}

export function createBrollRouter(deps: BrollRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const now = deps.now ?? Date.now;
  const uploadJson = express.json({ limit: "100mb" });

  router.get("/api/broll-files", (_req, res) => {
    try {
      const uploadsDir = deps.paths.uploadsDir;
      if (!fsImpl.existsSync(uploadsDir) || isSymlink(uploadsDir, fsImpl)) {
        res.json({ files: [] });
        return;
      }
      const files = fsImpl
        .readdirSync(uploadsDir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && !entry.isSymbolicLink() && BROLL_LIST_RE.test(entry.name))
        .map((entry) => ({
          id: `uploaded_${entry.name}`,
          name: entry.name,
          url: `/public/uploads/${encodeURIComponent(entry.name)}`,
          duration: IMAGE_LIST_RE.test(entry.name) ? 5 : 10,
        }));
      res.json({ files });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to list B-roll files"));
    }
  });

  router.post("/api/upload-broll", uploadJson, (req, res) => {
    try {
      const { name, base64 } = (req.body ?? {}) as { name?: unknown; base64?: unknown };
      if (!name || typeof name !== "string" || !base64 || typeof base64 !== "string") {
        sendError(res, 400, "Name and base64 string are required");
        return;
      }
      if (isUnsafeName(name) || name.includes("..")) {
        sendError(res, 400, "Invalid B-roll file name.");
        return;
      }
      const safeName = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, "_");
      if (!safeName || safeName.startsWith(".") || isReservedName(name) || isReservedName(safeName) || !BROLL_UPLOAD_RE.test(safeName)) {
        sendError(res, 400, "Unsupported B-roll file type.");
        return;
      }

      const uploadsDir = deps.paths.uploadsDir;
      if (isSymlink(uploadsDir, fsImpl) || !resolveContainedPath(uploadsDir, [deps.paths.appDataDir], fsImpl)) {
        sendError(res, 403, "Invalid upload destination.");
        return;
      }
      const fileName = `broll_${now()}_${safeName}`;
      const destPath = path.resolve(uploadsDir, fileName);
      const contained = resolveContainedPath(destPath, [uploadsDir], fsImpl);
      if (!contained || isSymlink(contained, fsImpl)) {
        sendError(res, 403, "Invalid upload destination.");
        return;
      }
      fsImpl.mkdirSync(uploadsDir, { recursive: true });
      fsImpl.writeFileSync(contained, Buffer.from(base64, "base64"));
      res.json({
        success: true,
        file: {
          id: `uploaded_${fileName}`,
          name: fileName,
          url: `/public/uploads/${encodeURIComponent(fileName)}`,
          duration: IMAGE_UPLOAD_RE.test(fileName) ? 5 : 10,
        },
      });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to upload B-roll file"));
    }
  });

  router.delete("/api/delete-broll/:name", (req, res) => {
    try {
      const rawName = String(req.params.name ?? "");
      if (isUnsafeName(rawName) || rawName.includes("..") || isReservedName(rawName) || !BROLL_LIST_RE.test(rawName)) {
        sendError(res, 400, "Invalid file name");
        return;
      }
      const uploadsDir = deps.paths.uploadsDir;
      if (isSymlink(uploadsDir, fsImpl) || !resolveContainedPath(uploadsDir, [deps.paths.appDataDir], fsImpl)) {
        sendError(res, 403, "Invalid file path");
        return;
      }
      const targetPath = path.resolve(uploadsDir, rawName);
      let lstat: nodeFs.Stats;
      try {
        lstat = fsImpl.lstatSync(targetPath);
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code === "ENOENT" || code === "ENOTDIR") {
          sendError(res, 404, "File not found");
          return;
        }
        throw err;
      }
      if (lstat.isSymbolicLink()) {
        sendError(res, 403, "Invalid file path");
        return;
      }
      const contained = resolveContainedPath(targetPath, [uploadsDir], fsImpl);
      if (!contained) {
        sendError(res, 403, "Invalid file path");
        return;
      }
      if (!lstat.isFile()) {
        sendError(res, 400, "Invalid file path");
        return;
      }
      fsImpl.unlinkSync(contained);
      res.json({ success: true, message: "File deleted successfully" });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to delete B-roll file"));
    }
  });

  router.get("/api/download-placeholder", (_req, res) => {
    res.redirect(PLACEHOLDER_VIDEO_URL);
  });

  return router;
}
