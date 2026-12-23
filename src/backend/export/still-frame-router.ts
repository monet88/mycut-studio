import nodeFs from "node:fs";
import nodeOs from "node:os";
import path from "node:path";
import express, { type Router } from "express";
import {
  ExportStillFrameRequestSchema,
  isValidProjectId,
  replaceInvalidFileChars,
  sanitizeSafeFileName,
} from "../../shared/contracts";
import { errorMessage, HttpError, sendError } from "../core/errors";
import { isPathInsideRoot, resolveContainedPath, type BackendPaths } from "../core/paths";
import type { ApprovedExportDirStore } from "./approved-dirs";
import type { ProjectStore } from "../projects/store";

const ALLOWED_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const ALLOWED_DATA_URL_RE = /^data:image\/(png|jpe?g|webp);base64,/i;
const DATA_URL_PREFIX_RE = /^data:([^;,]+);base64,/i;
const WINDOWS_RESERVED_NAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9]) *(?:\..*)?$/i;

export interface ExportStillFrameRouterDeps {
  paths: BackendPaths;
  approvedExportDirs: ApprovedExportDirStore;
  projectStore: ProjectStore;
  fs?: typeof nodeFs;
  homedir?: () => string;
  now?: () => number;
}

function buildUniqueImagePath(
  targetDir: string,
  rawFileName: string,
  fsImpl: typeof nodeFs,
): { uniqueName: string; fullPath: string } {
  const rawBase = rawFileName.split(/[\\/]/).pop() ?? "";
  const trimmedBase = rawBase.replace(/[\r\n]/g, "").trim().replace(/[. ]+$/, "");
  const rawStem = path.parse(trimmedBase).name;
  if (WINDOWS_RESERVED_NAME_RE.test(trimmedBase) || WINDOWS_RESERVED_NAME_RE.test(rawStem)) {
    throw new HttpError(400, "Invalid or reserved still frame file name");
  }
  const safeBase = sanitizeSafeFileName(rawFileName);
  if (!safeBase) {
    throw new HttpError(400, "Invalid or reserved still frame file name");
  }
  const parsed = path.parse(safeBase);
  const cleanStem =
    replaceInvalidFileChars(parsed.name || "still_frame", "_")
      .replace(/\.+/g, "_")
      .trim() || "still_frame";
  const rawExt = (parsed.ext || ".png").toLowerCase();
  const ext = ALLOWED_IMAGE_EXTS.has(rawExt) ? rawExt : ".png";
  if (WINDOWS_RESERVED_NAME_RE.test(cleanStem)) {
    throw new HttpError(400, "Invalid or reserved still frame file name");
  }

  const resolvedRoot = path.resolve(targetDir);
  let candidateName = `${cleanStem}${ext}`;
  let candidatePath = path.resolve(resolvedRoot, candidateName);
  let idx = 1;
  while (fsImpl.existsSync(candidatePath) && idx < 10_000) {
    candidateName = `${cleanStem} (${idx})${ext}`;
    candidatePath = path.resolve(resolvedRoot, candidateName);
    idx += 1;
  }
  if (!isPathInsideRoot(resolvedRoot, candidatePath)) {
    throw new HttpError(403, "Invalid still frame destination path");
  }
  return { uniqueName: candidateName, fullPath: candidatePath };
}

function assertNotSymlink(filePath: string, fsImpl: typeof nodeFs): void {
  if (typeof fsImpl.lstatSync !== "function") return;
  try {
    if (fsImpl.lstatSync(filePath).isSymbolicLink()) {
      throw new HttpError(403, "Access denied: refusing to overwrite a symbolic link");
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== "ENOENT" && code !== "ENOTDIR") {
      throw new HttpError(403, "Access denied: unable to verify destination path");
    }
  }
}

export function createExportStillFrameRouter(deps: ExportStillFrameRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const getHome = deps.homedir ?? nodeOs.homedir;
  const now = deps.now ?? Date.now;
  const jsonParser = express.json({ limit: "100mb" });

  router.post("/api/export-still-frame", jsonParser, async (req, res) => {
    try {
      const parsed = ExportStillFrameRequestSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        sendError(res, 400, "Missing base64 or fileName");
        return;
      }
      const { base64, targetPath, fileName, projectId, importProject, width, height } = parsed.data;
      const trimmedBase64 = base64.trim();
      let rawPayload = trimmedBase64;
      if (trimmedBase64.startsWith("data:")) {
        if (!ALLOWED_DATA_URL_RE.test(trimmedBase64)) {
          const mimeMatch = DATA_URL_PREFIX_RE.exec(trimmedBase64);
          throw new HttpError(400, `Unsupported image MIME type: ${mimeMatch?.[1] ?? "unknown"}`);
        }
        rawPayload = trimmedBase64.replace(ALLOWED_DATA_URL_RE, "");
      }
      const bytes = Buffer.from(rawPayload, "base64");
      if (bytes.length === 0) {
        throw new HttpError(400, "Decoded image data is empty");
      }

      const defaultDownloads = path.join(getHome(), "Downloads");
      const rawDir = targetPath && targetPath.trim() ? targetPath.trim() : defaultDownloads;
      const resolvedDir = deps.approvedExportDirs.ensureAllowedDir(rawDir);
      const allowedRoots = deps.approvedExportDirs.getAllowedRoots();

      const primary = buildUniqueImagePath(resolvedDir, fileName, fsImpl);
      if (!resolveContainedPath(primary.fullPath, allowedRoots, fsImpl)) {
        throw new HttpError(403, "Access denied: export path outside approved roots");
      }
      assertNotSymlink(primary.fullPath, fsImpl);

      let validatedProject: { cleanId: string; realProjectDir: string; imagesDir: string } | null = null;
      if (importProject && projectId) {
        const cleanId = projectId.trim();
        if (!isValidProjectId(cleanId)) {
          throw new HttpError(400, "Invalid project ID");
        }
        const projectDir = deps.projectStore.findExistingProjectDir(cleanId);
        if (!projectDir || !fsImpl.existsSync(path.join(projectDir, "project_config.json"))) {
          throw new HttpError(404, "Project not found");
        }
        const realProjectDir = fsImpl.realpathSync(projectDir);
        const insideKnownRoot = deps.paths.knownDraftsDirs().some((root) => {
          try {
            const realRoot = fsImpl.realpathSync(root);
            return realProjectDir.toLowerCase() !== realRoot.toLowerCase() && isPathInsideRoot(realRoot, realProjectDir);
          } catch {
            return false;
          }
        });
        if (!insideKnownRoot) {
          throw new HttpError(403, "Access denied: project directory outside allowed drafts roots");
        }
        const imagesDir = path.resolve(realProjectDir, "images");
        if (!isPathInsideRoot(realProjectDir, imagesDir)) {
          throw new HttpError(403, "Access denied: invalid project images directory");
        }
        assertNotSymlink(imagesDir, fsImpl);
        if (fsImpl.existsSync(imagesDir)) {
          const existingRealImagesDir = fsImpl.realpathSync(imagesDir);
          if (!isPathInsideRoot(realProjectDir, existingRealImagesDir)) {
            throw new HttpError(403, "Access denied: resolved project images directory escapes project root");
          }
        }
        validatedProject = { cleanId, realProjectDir, imagesDir };
      }

      fsImpl.writeFileSync(primary.fullPath, bytes);

      let projectUrl: string | null = null;
      let asset: Record<string, unknown> | null = null;

      if (validatedProject) {
        const { cleanId, realProjectDir, imagesDir } = validatedProject;
        if (!fsImpl.existsSync(imagesDir)) fsImpl.mkdirSync(imagesDir, { recursive: true });
        const realImagesDir = fsImpl.realpathSync(imagesDir);
        if (!isPathInsideRoot(realProjectDir, realImagesDir)) {
          throw new HttpError(403, "Access denied: resolved project images directory escapes project root");
        }

        const ts = now();
        const imported = buildUniqueImagePath(realImagesDir, `${ts}_${primary.uniqueName}`, fsImpl);
        if (!isPathInsideRoot(realImagesDir, imported.fullPath)) {
          throw new HttpError(403, "Access denied: project image path escapes images directory");
        }
        assertNotSymlink(imported.fullPath, fsImpl);
        fsImpl.writeFileSync(imported.fullPath, bytes);

        projectUrl = `/projects/${cleanId}/images/${encodeURIComponent(imported.uniqueName)}`;
        asset = {
          id: `still_${ts}_${Math.random().toString(36).slice(2, 6)}`,
          name: primary.uniqueName,
          type: "image",
          url: projectUrl,
          originalUrl: projectUrl,
          thumbnailUrl: projectUrl,
          canonicalPoster: projectUrl,
          filePath: imported.fullPath,
          width: Number(width) || undefined,
          height: Number(height) || undefined,
          duration: 5,
          createdAt: ts,
          importedAt: ts,
        };

        await deps.projectStore.updateConfig(cleanId, (cfg) => {
          const list = Array.isArray(cfg.mediaAssets) ? [...cfg.mediaAssets] : [];
          list.unshift(asset as never);
          cfg.mediaAssets = list;
        });
      }

      res.json({
        success: true,
        filePath: primary.fullPath,
        fileName: primary.uniqueName,
        projectUrl,
        asset,
      });
    } catch (err) {
      if (err instanceof HttpError) {
        sendError(res, err.status, err.message);
        return;
      }
      sendError(res, 500, errorMessage(err, String(err)));
    }
  });

  return router;
}
