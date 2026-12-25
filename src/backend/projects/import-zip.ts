import nodeChildProcess from "node:child_process";
import nodeFs from "node:fs";
import nodeOs from "node:os";
import path from "node:path";
import { Transform } from "node:stream";
import type { Request, Response } from "express";
import { isSafeZipEntryPath, sanitizeSafeFileName } from "../../shared/contracts";
import { errorMessage, HttpError, sendError } from "../core/errors";
import { isPathInsideRoot } from "../core/paths";
import type { MediaProbeService } from "../media/ffprobe";
import type { ProjectConfigRecord, ProjectStore } from "./store";

const VIDEO_EXTS = new Set([".mp4", ".mov", ".mkv", ".webm", ".avi", ".ts"]);
const AUDIO_EXTS = new Set([".mp3", ".wav", ".flac", ".aac", ".ogg", ".m4a"]);
const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"]);
const UNTRUSTED_LINK_KEYS = new Set(["filePath", "isDirectLink", "localUrl"]);
const URL_FIELDS = new Set(["url", "originalUrl", "thumbnailUrl", "canonicalPoster"]);
export const DEFAULT_MAX_ZIP_ENTRIES = 10_000;
export const DEFAULT_MAX_ZIP_BYTES = 2 * 1024 * 1024 * 1024;

export interface ImportZipDeps {
  projectStore: ProjectStore;
  mediaProbe?: Pick<MediaProbeService, "probeVideo" | "probeDuration">;
  fs?: typeof nodeFs;
  execFile?: typeof nodeChildProcess.execFile;
  platform?: NodeJS.Platform;
  tmpdir?: () => string;
  now?: () => number;
  maxUploadBytes?: number;
  maxEntries?: number;
  maxUncompressedBytes?: number;
}

function execFileStdout(
  execFileFn: typeof nodeChildProcess.execFile,
  bin: string,
  args: string[],
  timeout: number,
): Promise<string> {
  return new Promise((resolve, reject) => {
    execFileFn(bin, args, { encoding: "utf8", timeout, windowsHide: true, maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        reject(new HttpError(400, String(stderr || err.message || "Invalid ZIP archive").trim()));
        return;
      }
      resolve(String(stdout ?? ""));
    });
  });
}

function getTarBin(platform: NodeJS.Platform): string {
  return platform === "win32" ? "tar.exe" : "tar";
}

export async function inspectZipEntries(
  zipPath: string,
  options: {
    execFile?: typeof nodeChildProcess.execFile;
    platform?: NodeJS.Platform;
    maxEntries?: number;
    maxUncompressedBytes?: number;
  } = {},
): Promise<string[]> {
  const execFileFn = options.execFile ?? nodeChildProcess.execFile;
  const tarBin = getTarBin(options.platform ?? process.platform);
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ZIP_ENTRIES;
  const maxUncompressedBytes = options.maxUncompressedBytes ?? DEFAULT_MAX_ZIP_BYTES;

  const verboseOutput = await execFileStdout(execFileFn, tarBin, ["-tvf", zipPath], 30_000);
  let entryCount = 0;
  let totalBytes = 0;
  for (const rawLine of verboseOutput.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    const mode = parts[0]?.[0];
    if (mode !== "-" && mode !== "d") {
      throw new HttpError(400, "ZIP archive contains disallowed entry type");
    }
    entryCount += 1;
    if (entryCount > maxEntries) {
      throw new HttpError(400, "ZIP archive exceeds maximum entry count");
    }
    const rawSize =
      parts[3] && /^\d{4}-\d{2}-\d{2}$/.test(parts[3]) && parts[2] && /^\d+$/.test(parts[2])
        ? parts[2]
        : parts[4];
    const size = rawSize ? Number.parseInt(rawSize.replace(/,/g, ""), 10) : NaN;
    if (mode === "-" && (!Number.isFinite(size) || size < 0)) {
      throw new HttpError(400, "ZIP archive contains invalid entry size");
    }
    if (Number.isFinite(size) && size > 0) {
      totalBytes += size;
      if (totalBytes > maxUncompressedBytes) {
        throw new HttpError(400, "ZIP archive exceeds maximum uncompressed size");
      }
    }
  }

  const listOutput = await execFileStdout(execFileFn, tarBin, ["-tf", zipPath], 30_000);
  const entries = listOutput
    .split(/\r?\n/)
    .map((line) => line.replace(/\r$/, ""))
    .filter((line) => line.length > 0);
  if (entries.length > maxEntries) {
    throw new HttpError(400, "ZIP archive exceeds maximum entry count");
  }
  for (const entry of entries) {
    if (!isSafeZipEntryPath(entry)) {
      throw new HttpError(400, `ZIP archive contains unsafe entry path: ${entry}`);
    }
  }
  return entries;
}

export function collectAndVerifyExtractedFiles(
  stagingDir: string,
  fsImpl: typeof nodeFs = nodeFs,
  maxUncompressedBytes = DEFAULT_MAX_ZIP_BYTES,
): string[] {
  const realRoot = fsImpl.realpathSync(stagingDir);
  const files: string[] = [];
  let totalBytes = 0;

  const walk = (dir: string): void => {
    const entries = fsImpl.readdirSync(dir);
    for (const name of entries) {
      const fullPath = path.join(dir, name);
      const lstat = fsImpl.lstatSync(fullPath);
      if (lstat.isSymbolicLink()) {
        throw new HttpError(400, `ZIP archive contains disallowed symlink or junction: ${name}`);
      }
      if (!isPathInsideRoot(realRoot, fullPath)) {
        throw new HttpError(400, "ZIP archive extracted outside staging directory");
      }
      if (lstat.isDirectory()) {
        walk(fullPath);
      } else if (lstat.isFile()) {
        totalBytes += lstat.size;
        if (totalBytes > maxUncompressedBytes) {
          throw new HttpError(400, "ZIP archive exceeds maximum uncompressed size");
        }
        const realFile = fsImpl.realpathSync(fullPath);
        if (!isPathInsideRoot(realRoot, realFile)) {
          throw new HttpError(400, "ZIP archive entry resolves outside staging directory");
        }
        files.push(realFile);
      } else {
        throw new HttpError(400, `ZIP archive contains disallowed special file: ${name}`);
      }
    }
  };

  walk(realRoot);
  return files;
}

function safeDecodeHeader(raw: unknown): string {
  if (typeof raw !== "string" || !raw) return "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function isMediaStreamUrl(value: unknown): boolean {
  return typeof value === "string" && /\/api\/media\/stream(?:[?#]|$)/i.test(value);
}

function extractRefBaseName(raw: string): string {
  const streamMatch = /[?&]path=([^&#]+)/.exec(raw);
  const target = streamMatch?.[1] ? safeDecodeHeader(streamMatch[1]) : safeDecodeHeader(raw.split("?")[0] ?? "");
  return path.basename(target).toLowerCase();
}

function stripUntrustedLocalLinksDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUntrustedLocalLinksDeep(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (UNTRUSTED_LINK_KEYS.has(k)) continue;
      if (URL_FIELDS.has(k) && isMediaStreamUrl(v)) continue;
      out[k] = stripUntrustedLocalLinksDeep(v);
    }
    return out as T;
  }
  return value;
}

const RETRYABLE_UNLINK_CODES = new Set(["EBUSY", "EPERM", "EACCES"]);

async function unlinkPartialWithRetry(destPath: string, fsImpl: typeof nodeFs): Promise<void> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      if (fsImpl.existsSync(destPath)) fsImpl.unlinkSync(destPath);
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code ?? "";
      if (code === "ENOENT") return;
      if (!RETRYABLE_UNLINK_CODES.has(code) || attempt === 5) return;
      await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
    }
  }
}

export function streamRequestToFile(
  req: Request,
  destPath: string,
  fsImpl: typeof nodeFs,
  maxBytes?: number,
): Promise<void> {
  const contentLengthHeader = req.headers["content-length"];
  if (maxBytes !== undefined && contentLengthHeader !== undefined) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return Promise.reject(new HttpError(413, "Uploaded file exceeds maximum allowed size"));
    }
  }
  const alreadyClosed = Boolean((req as { closed?: boolean }).closed);
  if (req.aborted || ((req.destroyed || alreadyClosed) && !req.complete)) {
    return Promise.reject(new HttpError(400, "Upload aborted"));
  }
  return new Promise((resolve, reject) => {
    const out = fsImpl.createWriteStream(destPath);
    let bytes = 0;
    const limiter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        bytes += chunk.length;
        if (maxBytes !== undefined && bytes > maxBytes) {
          callback(new HttpError(413, "Uploaded file exceeds maximum allowed size"));
          return;
        }
        callback(null, chunk);
      },
    });
    let settled = false;

    const onReqError = (err: unknown) => finish(err);
    const onReqAborted = () => finish(new HttpError(400, "Upload aborted"));
    const onReqClose = () => {
      if (!req.complete) finish(new HttpError(400, "Upload aborted"));
    };
    const onLimiterError = (err: unknown) => finish(err);
    const onOutError = (err: unknown) => finish(err);
    const onOutClose = () => finish();

    const cleanupListeners = () => {
      req.removeListener("error", onReqError);
      req.removeListener("aborted", onReqAborted);
      req.removeListener("close", onReqClose);
      limiter.removeListener("error", onLimiterError);
      out.removeListener("error", onOutError);
      out.removeListener("close", onOutClose);
    };

    const finish = (err?: unknown) => {
      if (settled) return;
      settled = true;
      cleanupListeners();
      if (err) {
        req.unpipe(limiter);
        limiter.unpipe(out);
        // Absorb late ERR_STREAM_DESTROYED events emitted while an aborted Windows fs write finishes.
        const swallow = () => {};
        req.on("error", swallow);
        limiter.on("error", swallow);
        out.on("error", swallow);
        if (!limiter.destroyed) limiter.destroy();
        if (!out.destroyed) out.destroy();
        const finalizeReject = () => {
          void unlinkPartialWithRetry(destPath, fsImpl).finally(() => reject(err));
        };
        if (out.closed) finalizeReject();
        else out.once("close", finalizeReject);
        return;
      }
      resolve();
    };

    req.once("error", onReqError);
    req.once("aborted", onReqAborted);
    req.once("close", onReqClose);
    limiter.once("error", onLimiterError);
    out.once("error", onOutError);
    out.once("close", onOutClose);
    req.pipe(limiter).pipe(out);
  });
}

export async function handleImportZip(req: Request, res: Response, deps: ImportZipDeps): Promise<void> {
  const fsImpl = deps.fs ?? nodeFs;
  const execFileFn = deps.execFile ?? nodeChildProcess.execFile;
  const platform = deps.platform ?? process.platform;
  const tmpRoot = (deps.tmpdir ?? nodeOs.tmpdir)();
  const now = deps.now ?? Date.now;
  const maxUploadBytes = deps.maxUploadBytes ?? DEFAULT_MAX_ZIP_BYTES;
  const maxEntries = deps.maxEntries ?? DEFAULT_MAX_ZIP_ENTRIES;
  const maxUncompressedBytes = deps.maxUncompressedBytes ?? DEFAULT_MAX_ZIP_BYTES;

  const workDir = fsImpl.mkdtempSync(path.join(tmpRoot, "catcut-import-"));
  const zipPath = path.join(workDir, "upload.zip");
  const stagingDir = path.join(workDir, "extracted");

  try {
    await streamRequestToFile(req, zipPath, fsImpl, maxUploadBytes);
    if (!fsImpl.existsSync(zipPath) || fsImpl.statSync(zipPath).size < 10) {
      sendError(res, 400, "Uploaded ZIP file is empty");
      return;
    }

    await inspectZipEntries(zipPath, { execFile: execFileFn, platform, maxEntries, maxUncompressedBytes });
    fsImpl.mkdirSync(stagingDir, { recursive: true });
    await execFileStdout(execFileFn, getTarBin(platform), ["-xf", zipPath, "-C", stagingDir], 60_000);
    const extractedFiles = collectAndVerifyExtractedFiles(stagingDir, fsImpl, maxUncompressedBytes);

    const headerName = safeDecodeHeader(req.headers["x-project-name"]).trim();
    const headerFileName = safeDecodeHeader(req.headers["x-file-name"]).trim();
    let projectName = headerName;
    if (!projectName && headerFileName) {
      projectName = path
        .basename(headerFileName, path.extname(headerFileName))
        .replace(/_timeline_\d+$/, "")
        .replace(/_media$/, "")
        .replace(/[_-]/g, " ")
        .trim();
    }
    if (!projectName) projectName = "Imported Project";

    const configEntryPath = extractedFiles.find(
      (filePath) => path.basename(filePath).toLowerCase() === "project_config.json",
    );

    if (configEntryPath) {
      let importedRaw: Record<string, unknown> | null = null;
      try {
        const parsed = JSON.parse(fsImpl.readFileSync(configEntryPath, "utf8").replace(/^\uFEFF/, "")) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          importedRaw = parsed as Record<string, unknown>;
        }
      } catch {
        importedRaw = null;
      }

      if (importedRaw) {
        const finalName =
          projectName !== "Imported Project"
            ? projectName
            : typeof importedRaw.name === "string" && importedRaw.name.trim()
              ? importedRaw.name.trim()
              : "Imported Project";
        const created = deps.projectStore.createProject(finalName);
        const newId = created.id;
        const projectDir = created.projectDir!;
        const videosDir = path.join(projectDir, "videos");
        const audioDir = path.join(projectDir, "audio");
        const imagesDir = path.join(projectDir, "images");
        const thumbsDir = path.join(projectDir, "thumbnails");
        try {
          for (const dir of [videosDir, audioDir, imagesDir, thumbsDir]) {
            fsImpl.mkdirSync(dir, { recursive: true });
          }

          const mediaMap = new Map<string, { url: string; type: string; baseName: string }>();
          for (const srcPath of extractedFiles) {
            const origName = path.basename(srcPath);
            const lowerName = origName.toLowerCase();
            if (lowerName === "project_config.json" || lowerName === "timeline_summary.json") continue;
            const ext = path.extname(origName).toLowerCase();
            const isVideo = VIDEO_EXTS.has(ext);
            const isAudio = AUDIO_EXTS.has(ext);
            const isImage = IMAGE_EXTS.has(ext);
            if (!isVideo && !isAudio && !isImage) continue;

            const safeName = sanitizeSafeFileName(origName);
            if (!safeName) continue;
            const parentFolder = path.basename(path.dirname(srcPath)).toLowerCase();
            let destDir = videosDir;
            let folderName = "videos";
            let mediaType = "video";
            if (parentFolder === "thumbnails") {
              destDir = thumbsDir;
              folderName = "thumbnails";
              mediaType = "thumbnail";
            } else if (isAudio || parentFolder === "audio" || parentFolder === "audios") {
              destDir = audioDir;
              folderName = "audio";
              mediaType = "audio";
            } else if (isImage || parentFolder === "images") {
              destDir = imagesDir;
              folderName = "images";
              mediaType = "image";
            }

            const destPath = path.join(destDir, safeName);
            if (!isPathInsideRoot(destDir, destPath)) continue;
            fsImpl.copyFileSync(srcPath, destPath);
            const url = `/projects/${encodeURIComponent(newId)}/${folderName}/${encodeURIComponent(safeName)}`;
            mediaMap.set(lowerName, { url, type: mediaType, baseName: safeName });
            mediaMap.set(lowerName.replace(/^\d+_/, ""), { url, type: mediaType, baseName: safeName });
          }

          const mapClip = (clip: Record<string, unknown>): Record<string, unknown> => {
            if (
              clip.type === "video" ||
              clip.type === "compound" ||
              clip.type === "image" ||
              clip.type === "audio"
            ) {
              const ref = extractRefBaseName(String(clip.url ?? clip.originalUrl ?? clip.name ?? ""));
              const match = mediaMap.get(ref) ?? mediaMap.get(ref.replace(/^\d+_/, ""));
              if (match) return { ...clip, url: match.url, originalUrl: match.url };
            }
            return { ...clip };
          };

          const rawClips = Array.isArray(importedRaw.overlayClips)
            ? importedRaw.overlayClips.filter(
                (item): item is Record<string, unknown> => Boolean(item) && typeof item === "object",
              )
            : [];
          const rawAssets = Array.isArray(importedRaw.mediaAssets)
            ? importedRaw.mediaAssets.filter(
                (item): item is Record<string, unknown> => Boolean(item) && typeof item === "object",
              )
            : [];

          const overlayClips = stripUntrustedLocalLinksDeep(rawClips.map(mapClip));
          const mediaAssets = stripUntrustedLocalLinksDeep(
            rawAssets.map((asset, idx) => {
              const id = typeof asset.id === "string" && asset.id.trim() ? asset.id : `imported_asset_${idx}`;
              const ref = extractRefBaseName(String(asset.url ?? asset.originalUrl ?? asset.name ?? ""));
              const match = mediaMap.get(ref) ?? mediaMap.get(ref.replace(/^\d+_/, ""));
              if (!match) return { ...asset, id };
              const thumbRef =
                typeof asset.thumbnailUrl === "string"
                  ? mediaMap.get(extractRefBaseName(asset.thumbnailUrl))?.url
                  : undefined;
              const posterRef =
                typeof asset.canonicalPoster === "string"
                  ? mediaMap.get(extractRefBaseName(asset.canonicalPoster))?.url
                  : undefined;
              return {
                ...asset,
                id,
                url: match.url,
                originalUrl: match.url,
                thumbnailUrl: thumbRef ?? match.url,
                canonicalPoster: posterRef ?? match.url,
              };
            }),
          );

          const sanitizedImported = stripUntrustedLocalLinksDeep(importedRaw);
          const tsIso = new Date(now()).toISOString();
          let saved: ProjectConfigRecord;
          try {
            saved = await deps.projectStore.updateConfig<ProjectConfigRecord>(newId, (cfg) => ({
              ...cfg,
              ...sanitizedImported,
              id: newId,
              name: finalName,
              projectDir,
              draftsDir: path.dirname(projectDir),
              createdAt: tsIso,
              updatedAt: tsIso,
              overlayClips,
              mediaAssets,
            }));
          } catch (err) {
            if (err instanceof HttpError) throw err;
            throw new HttpError(400, errorMessage(err, "Malformed project_config.json"));
          }

          res.json({
            success: true,
            projectId: newId,
            projectName: saved.name,
            project: saved,
            totalClips: saved.overlayClips.length,
            importedMediaCount: saved.mediaAssets?.length ?? 0,
            orientation: saved.orientation,
            aspectRatio: saved.aspectRatio,
          });
          return;
        } catch (err) {
          try {
            deps.projectStore.deleteProject(newId);
          } catch {
            // Best-effort cleanup of newly created project directory.
          }
          throw err;
        }
      }
    }

    // Media-only ZIP fallback.
    const created = deps.projectStore.createProject(projectName);
    const newId = created.id;
    const projectDir = created.projectDir!;
    const videosDir = path.join(projectDir, "videos");
    const audioDir = path.join(projectDir, "audio");
    const imagesDir = path.join(projectDir, "images");
    const thumbsDir = path.join(projectDir, "thumbnails");
    try {
      for (const dir of [videosDir, audioDir, imagesDir, thumbsDir]) {
        fsImpl.mkdirSync(dir, { recursive: true });
      }

      extractedFiles.sort((a, b) =>
        path.basename(a).localeCompare(path.basename(b), undefined, { numeric: true, sensitivity: "base" }),
      );
      const mediaAssets: Array<Record<string, unknown>> = [];
      let orientation = "horizontal";
      let aspectRatio = "16:9";

      for (const srcPath of extractedFiles) {
        const origName = path.basename(srcPath);
        const lowerName = origName.toLowerCase();
        if (lowerName === "project_config.json" || lowerName === "timeline_summary.json") continue;
        const ext = path.extname(origName).toLowerCase();
        const isVideo = VIDEO_EXTS.has(ext);
        const isAudio = AUDIO_EXTS.has(ext);
        const isImage = IMAGE_EXTS.has(ext);
        if (!isVideo && !isAudio && !isImage) continue;

        const safeName = sanitizeSafeFileName(origName);
        if (!safeName) continue;
        const stamped = `${now()}_${safeName}`;
        const assetId = `proj_media_${now()}_${Math.random().toString(36).slice(2, 6)}`;
        if (isVideo) {
          const destPath = path.join(videosDir, stamped);
          fsImpl.copyFileSync(srcPath, destPath);
          let duration = 5;
          let width = 1280;
          let height = 720;
          const meta = await deps.mediaProbe?.probeVideo(destPath);
          if (meta) {
            if (meta.duration > 0) duration = meta.duration;
            if (meta.displayW > 0) width = meta.displayW;
            if (meta.displayH > 0) height = meta.displayH;
          }
          if (height > width) {
            orientation = "vertical";
            aspectRatio = "9:16";
          }
          const url = `/projects/${encodeURIComponent(newId)}/videos/${encodeURIComponent(stamped)}`;
          mediaAssets.push({
            id: assetId,
            name: origName,
            type: "video",
            url,
            originalUrl: url,
            width,
            height,
            duration,
            proxyStatus: "ready",
          });
        } else if (isAudio) {
          const destPath = path.join(audioDir, stamped);
          fsImpl.copyFileSync(srcPath, destPath);
          const probed = await deps.mediaProbe?.probeDuration(destPath);
          const duration = probed && probed > 0 ? probed : 10;
          const url = `/projects/${encodeURIComponent(newId)}/audio/${encodeURIComponent(stamped)}`;
          mediaAssets.push({
            id: assetId,
            name: origName,
            type: "audio",
            url,
            originalUrl: url,
            duration,
            proxyStatus: "none",
          });
        } else {
          const destPath = path.join(imagesDir, stamped);
          fsImpl.copyFileSync(srcPath, destPath);
          const url = `/projects/${encodeURIComponent(newId)}/images/${encodeURIComponent(stamped)}`;
          mediaAssets.push({
            id: assetId,
            name: origName,
            type: "image",
            url,
            originalUrl: url,
            thumbnailUrl: url,
            canonicalPoster: url,
            duration: 5,
          });
        }
      }

      const overlayClips: Array<Record<string, unknown>> = [];
      let visualCursor = 0;
      let audioCursor = 0;
      mediaAssets.forEach((asset, idx) => {
        const dur = Number(asset.duration) || 5;
        if (asset.type === "audio") {
          overlayClips.push({
            id: `imported_audio_${now()}_${idx}`,
            name: asset.name,
            type: "audio",
            url: asset.url,
            originalUrl: asset.originalUrl,
            assetId: asset.id,
            timelineStart: audioCursor,
            duration: dur,
            trackIndex: 0,
            volume: 1,
          });
          audioCursor += dur;
        } else {
          overlayClips.push({
            id: `imported_clip_${now()}_${idx}`,
            name: asset.name,
            type: asset.type,
            url: asset.url,
            originalUrl: asset.originalUrl,
            assetId: asset.id,
            timelineStart: visualCursor,
            duration: dur,
            originalDuration: dur,
            mediaOffset: 0,
            trackIndex: 1,
            speed: 1,
            scale: 100,
          });
          visualCursor += dur;
        }
      });

      const tsIso = new Date(now()).toISOString();
      const totalDuration = Math.max(visualCursor, audioCursor);
      const saved = await deps.projectStore.updateConfig<ProjectConfigRecord>(newId, (cfg) => ({
        ...cfg,
        id: newId,
        name: projectName,
        projectDir,
        draftsDir: path.dirname(projectDir),
        createdAt: tsIso,
        updatedAt: tsIso,
        duration: totalDuration,
        orientation,
        aspectRatio,
        exportOptions: {
          ...cfg.exportOptions,
          orientation,
          aspectRatio,
        },
        overlayClips,
        mediaAssets: mediaAssets as ProjectConfigRecord["mediaAssets"],
      }));

      res.json({
        success: true,
        projectId: newId,
        projectName,
        project: saved,
        totalClips: overlayClips.length,
        importedMediaCount: mediaAssets.length,
        orientation,
        aspectRatio,
      });
    } catch (err) {
      try {
        deps.projectStore.deleteProject(newId);
      } catch {
        // Best-effort cleanup of newly created project directory.
      }
      throw err;
    }
  } catch (err) {
    if (err instanceof HttpError) {
      sendError(res, err.status, err.message);
      return;
    }
    sendError(res, 500, errorMessage(err, "Failed to process imported ZIP archive"));
  } finally {
    try {
      fsImpl.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // Best-effort cleanup of temp import workspace.
    }
  }
}
