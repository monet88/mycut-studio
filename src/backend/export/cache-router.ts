import crypto from "node:crypto";
import type { spawn as nodeSpawn } from "node:child_process";
import nodeFs from "node:fs";
import path from "node:path";
import express, { type Request, type Response, type Router } from "express";
import { errorMessage, sendError } from "../core/errors";
import { isSymlink, resolveContainedPath, type BackendPaths, type ContainFsLike } from "../core/paths";
import type { DirectLinkRegistry } from "../media/direct-links";
import type { MediaProbeService } from "../media/ffprobe";
import type { RuntimeService } from "../platform/runtime";
import { spawnWithAbort } from "../platform/stt-runner";
import { resolveProjectMediaPath, verifyProjectOrDirectLinkPath } from "../projects/media-path";
import type { ProjectStore } from "../projects/store";
import type { ApprovedExportDirStore } from "./approved-dirs";
import type { ExportJobManager } from "./jobs";
import { buildGlSeamExtractFilter } from "./seam-filter";

export type ExportCacheFsLike = ContainFsLike &
  Pick<
    typeof nodeFs,
    "mkdirSync" | "statSync" | "readdirSync" | "readFileSync" | "writeFileSync" | "renameSync" | "copyFileSync" | "unlinkSync" | "rmSync"
  >;

export interface ExportCacheRouterDeps {
  paths: BackendPaths;
  runtime: Pick<RuntimeService, "getFFmpegBin" | "getSpawnEnv">;
  mediaProbe: Pick<MediaProbeService, "probeVideo">;
  directLinks: Pick<DirectLinkRegistry, "isAllowed">;
  approvedExportDirs: Pick<ApprovedExportDirStore, "getAllowedRoots">;
  projectStore: Pick<ProjectStore, "findExistingProjectDir">;
  exportJobs: Pick<ExportJobManager, "pinDir">;
  fs?: ExportCacheFsLike;
  now?: () => number;
  spawnFn?: typeof nodeSpawn;
}

const HEX_KEY_RE = /^[a-fA-F0-9]+$/;

function validateHexKey(raw: unknown, minLen = 8, maxLen = 128): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) return null;
  return HEX_KEY_RE.test(trimmed) ? trimmed : null;
}

function sanitizeSafeSegment(raw: unknown): string {
  return String(raw ?? "").replace(/[^a-zA-Z0-9_-]/g, "_");
}

function resolveContainedFile(
  rootDir: string,
  fileName: string,
  fsImpl: ExportCacheFsLike,
): string | null {
  if (isSymlink(rootDir, fsImpl)) return null;
  const candidate = path.join(rootDir, fileName);
  if (isSymlink(candidate, fsImpl)) return null;
  return resolveContainedPath(candidate, [rootDir], fsImpl);
}

function ensureSafeSubdir(baseDir: string, subSegments: string[], fsImpl: ExportCacheFsLike): string {
  if (isSymlink(baseDir, fsImpl)) {
    throw new Error("Cache root cannot be a symlink");
  }
  const target = path.join(baseDir, ...subSegments);
  if (!fsImpl.existsSync(target)) {
    fsImpl.mkdirSync(target, { recursive: true });
  }
  if (isSymlink(target, fsImpl)) {
    throw new Error("Cache directory cannot be a symlink");
  }
  const contained = resolveContainedPath(target, [baseDir], fsImpl);
  if (!contained) {
    throw new Error("Cache directory escapes root");
  }
  return contained;
}

function safeEvenDim(raw: unknown, fallback: number, max = 4096): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(max, Math.max(2, Math.round(n / 2) * 2));
}

function atomicWriteBuffer(targetPath: string, data: Buffer, fsImpl: ExportCacheFsLike, tmpSuffix = ""): void {
  const tmpPath = `${targetPath}.tmp_${crypto.randomUUID()}${tmpSuffix}`;
  try {
    fsImpl.writeFileSync(tmpPath, data);
    try {
      fsImpl.renameSync(tmpPath, targetPath);
    } catch {
      fsImpl.copyFileSync(tmpPath, targetPath);
    }
  } finally {
    try {
      if (fsImpl.existsSync(tmpPath)) fsImpl.unlinkSync(tmpPath);
    } catch {
      // Best-effort cleanup of temp file.
    }
  }
}

function atomicPromoteTempFile(tmpPath: string, targetPath: string, fsImpl: ExportCacheFsLike): void {
  try {
    fsImpl.renameSync(tmpPath, targetPath);
  } catch {
    fsImpl.copyFileSync(tmpPath, targetPath);
    try {
      fsImpl.unlinkSync(tmpPath);
    } catch {
      // Best-effort cleanup of temp file after copy fallback.
    }
  }
}

const MAX_BINARY_BATCH_COUNT = 4096;

function unpackLengthPrefixedFrames(buf: Buffer): Buffer[] {
  if (buf.length < 4) return [];
  const count = buf.readUInt32LE(0);
  if (count > MAX_BINARY_BATCH_COUNT) return [];
  let offset = 4;
  const frames: Buffer[] = [];
  for (let i = 0; i < count && offset + 4 <= buf.length; i += 1) {
    const frameLen = buf.readUInt32LE(offset);
    offset += 4;
    if (offset + frameLen > buf.length) break;
    if (frameLen > 0) {
      frames.push(buf.subarray(offset, offset + frameLen));
    }
    offset += frameLen;
  }
  return frames;
}

function unpackTextOverlayBatch(buf: Buffer): Array<{ key: string; png: Buffer }> {
  if (buf.length < 4) return [];
  const count = buf.readUInt32LE(0);
  if (count > MAX_BINARY_BATCH_COUNT) return [];
  let offset = 4;
  const items: Array<{ key: string; png: Buffer }> = [];
  for (let i = 0; i < count && offset + 2 <= buf.length; i += 1) {
    const keyLen = buf.readUInt16LE(offset);
    offset += 2;
    if (offset + keyLen + 4 > buf.length) break;
    const rawKey = buf.subarray(offset, offset + keyLen).toString("utf8");
    offset += keyLen;
    const pngLen = buf.readUInt32LE(offset);
    offset += 4;
    if (offset + pngLen > buf.length) break;
    const png = buf.subarray(offset, offset + pngLen);
    offset += pngLen;
    const key = validateHexKey(rawKey, 16, 64);
    if (!key || png.length < 16) continue;
    items.push({ key, png });
  }
  return items;
}

function wireRequestAbort(req: Request, res: Response, ac: AbortController): () => void {
  const onClose = () => {
    if (!res.writableFinished) {
      ac.abort();
    }
  };
  const onAborted = () => {
    ac.abort();
  };
  res.on("close", onClose);
  req.on("aborted", onAborted);
  return () => {
    res.off("close", onClose);
    req.off("aborted", onAborted);
  };
}

function computeStickerCacheKey(body: Record<string, unknown>): string {
  const payload = JSON.stringify({
    v: 2,
    stickerId: String(body.stickerId || ""),
    animated: Boolean(body.animated),
    loopDur: Number(body.loopDuration || 1.5).toFixed(2),
    loopId: String(body.animationLoop || "none"),
    loopSpeed: Number(body.animationLoopSpeed || 1.2).toFixed(2),
    fps: Number(body.fps || 30),
    size: Number(body.size || 320),
  });
  return crypto.createHash("sha1").update(payload).digest("hex");
}

function isCancelledError(err: unknown): boolean {
  return Boolean(err && typeof err === "object" && "isCancelled" in err && (err as { isCancelled?: unknown }).isCancelled);
}

export function createExportCacheRouter(deps: ExportCacheRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;

  const json256kb = express.json({ limit: "256kb" });
  const json1mb = express.json({ limit: "1mb" });
  const json2mb = express.json({ limit: "2mb" });
  const json120mb = express.json({ limit: "120mb" });
  const raw20mb = express.raw({ type: () => true, limit: "20mb" });
  const raw60mb = express.raw({ type: () => true, limit: "60mb" });
  const raw80mb = express.raw({ type: () => true, limit: "80mb" });
  const raw120mb = express.raw({ type: () => true, limit: "120mb" });

  const resolveSeamSourcePath = (rawUrl: unknown, bodyProjectId?: unknown): string | null => {
    if (typeof rawUrl !== "string" || !rawUrl.trim()) return null;
    const url = rawUrl.trim();
    const projectMatch = /\/projects\/([^/]+)\//i.exec(url);
    const projectId =
      typeof bodyProjectId === "string" && bodyProjectId.trim()
        ? bodyProjectId.trim()
        : (projectMatch?.[1] ?? "");
    const projectDir = projectId ? deps.projectStore.findExistingProjectDir(projectId) : null;
    const mediaDeps = {
      paths: deps.paths,
      directLinks: deps.directLinks,
      approvedExportDirs: deps.approvedExportDirs,
    };

    try {
      if (projectDir) {
        const resolved = resolveProjectMediaPath({
          ...mediaDeps,
          projectId,
          projectDir,
          rawUrl: url,
          resolveProjectDir: (id) => deps.projectStore.findExistingProjectDir(id),
          fs: fsImpl,
        });
        if (resolved) return resolved;
      }
      return verifyProjectOrDirectLinkPath(url, projectDir, mediaDeps, fsImpl);
    } catch {
      return null;
    }
  };

  // 1. POST /api/export/gl-seam-extract
  router.post("/api/export/gl-seam-extract", json2mb, async (req, res) => {
    const ac = new AbortController();
    const unwire = wireRequestAbort(req, res, ac);
    let tmpDir: string | null = null;
    let unpin: (() => void) | null = null;

    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const {
        jobId,
        seamKey,
        urlA,
        startA = 0,
        isImgA = false,
        styleA = null,
        urlB,
        startB = 0,
        headPadB = 0,
        isImgB = false,
        styleB = null,
        duration = 0.7,
        fps = 30,
        width = 1920,
        height = 1080,
        shaderId = "",
        params = {},
        projectId,
      } = body;

      if (!jobId || !seamKey || !urlA || !urlB) {
        sendError(res, 400, "Missing required seam extract params");
        return;
      }

      const srcA = resolveSeamSourcePath(urlA, projectId);
      const srcB = resolveSeamSourcePath(urlB, projectId);
      if (!srcA || !srcB || !fsImpl.existsSync(srcA) || !fsImpl.existsSync(srcB)) {
        sendError(res, 404, "Could not resolve local source files for GL seam");
        return;
      }

      const safeW = safeEvenDim(width, 1920);
      const safeH = safeEvenDim(height, 1080);
      const safeFps = Math.max(1, Math.min(120, Number(fps) || 30));
      const safeDur = Math.max(0.05, Math.min(5, Number(duration) || 0.7));
      const totalFrames = Math.max(2, Math.round(safeDur * safeFps));

      let cacheKey = "";
      if (shaderId) {
        try {
          const statA = fsImpl.statSync(srcA);
          const statB = fsImpl.statSync(srcB);
          const keyPayload = JSON.stringify({
            v: 6,
            srcA,
            mA: Math.round(statA.mtimeMs),
            sA: Number(startA).toFixed(3),
            iA: Boolean(isImgA),
            stA: styleA || null,
            srcB,
            mB: Math.round(statB.mtimeMs),
            sB: Number(startB).toFixed(3),
            hpB: Number(headPadB || 0).toFixed(3),
            iB: Boolean(isImgB),
            stB: styleB || null,
            d: safeDur.toFixed(3),
            fps: safeFps,
            w: safeW,
            h: safeH,
            shaderId,
            params,
          });
          cacheKey = crypto.createHash("sha1").update(keyPayload).digest("hex");
          const glSeamsCache = path.join(deps.paths.cacheDir, "gl_seams");
          const cachedFile = resolveContainedFile(glSeamsCache, `${cacheKey}.mp4`, fsImpl);
          if (cachedFile && fsImpl.existsSync(cachedFile) && fsImpl.statSync(cachedFile).size > 1000) {
            res.json({ cachedSeamPath: cachedFile, cacheKey, totalFrames });
            return;
          }
        } catch {
          cacheKey = "";
        }
      }

      const safeJobId = sanitizeSafeSegment(jobId) || "job";
      const safeSeamKey = sanitizeSafeSegment(seamKey) || "seam";
      const glSeamsJobsRoot = ensureSafeSubdir(deps.paths.jobsDir, ["gl_seams", safeJobId], fsImpl);
      tmpDir = ensureSafeSubdir(glSeamsJobsRoot, [`${safeSeamKey}_src`], fsImpl);
      unpin = deps.exportJobs.pinDir(tmpDir);

      const extractSide = async (
        srcPath: string,
        startSec: unknown,
        isImg: boolean,
        prefix: string,
        headPadSec: number,
        style: unknown,
      ): Promise<Buffer[]> => {
        const srcMeta = isImg ? null : await deps.mediaProbe.probeVideo(srcPath);
        const { useFilterComplex, filterStr, speed } = buildGlSeamExtractFilter({
          srcMeta,
          isImg,
          style: style && typeof style === "object" ? (style as Record<string, unknown>) : null,
          safeW,
          safeH,
          safeFps,
          headPadSec,
          safeDur,
        });
        const filterArgs = useFilterComplex ? ["-filter_complex", filterStr, "-map", "[vout]"] : ["-vf", filterStr];
        const neededDur = Math.max(0.05, safeDur - Math.max(0, headPadSec));
        const readDur = Math.max(0.15, neededDur * speed + 0.35);
        const outPattern = path.join(tmpDir!, `${prefix}_%04d.jpg`);
        const singleOut = path.join(tmpDir!, `${prefix}_0001.jpg`);
        const args = isImg
          ? ["-y", "-i", srcPath, ...filterArgs, "-frames:v", "1", "-q:v", "5", singleOut]
          : [
              "-y",
              "-ss",
              Math.max(0, Number(startSec) || 0).toFixed(3),
              "-t",
              readDur.toFixed(3),
              "-i",
              srcPath,
              ...filterArgs,
              "-frames:v",
              String(totalFrames),
              "-q:v",
              "5",
              outPattern,
            ];

        await spawnWithAbort(deps.runtime.getFFmpegBin(), args, {
          env: deps.runtime.getSpawnEnv(),
          timeoutMs: 30_000,
          signal: ac.signal,
          spawnFn: deps.spawnFn,
        });

        return fsImpl
          .readdirSync(tmpDir!)
          .filter((name) => name.startsWith(`${prefix}_`) && name.endsWith(".jpg"))
          .sort()
          .map((name) => fsImpl.readFileSync(path.join(tmpDir!, name)));
      };

      const safeHeadPad = Math.max(0, Math.min(safeDur, Number(headPadB) || 0));
      const [framesA, framesB] = await Promise.all([
        extractSide(srcA, startA, Boolean(isImgA), "a", 0, styleA),
        extractSide(srcB, startB, Boolean(isImgB), "b", safeHeadPad, styleB),
      ]);

      if (ac.signal.aborted) return;

      if (String(req.headers.accept || "").includes("application/octet-stream")) {
        let totalBytes = 12;
        for (const buf of framesA) totalBytes += 4 + buf.length;
        for (const buf of framesB) totalBytes += 4 + buf.length;
        const outBuf = Buffer.allocUnsafe(totalBytes);
        let offset = 0;
        outBuf.writeUInt32LE(totalFrames, offset);
        offset += 4;
        outBuf.writeUInt32LE(framesA.length, offset);
        offset += 4;
        for (const buf of framesA) {
          outBuf.writeUInt32LE(buf.length, offset);
          offset += 4;
          buf.copy(outBuf, offset);
          offset += buf.length;
        }
        outBuf.writeUInt32LE(framesB.length, offset);
        offset += 4;
        for (const buf of framesB) {
          outBuf.writeUInt32LE(buf.length, offset);
          offset += 4;
          buf.copy(outBuf, offset);
          offset += buf.length;
        }
        res.setHeader("Content-Type", "application/octet-stream");
        if (cacheKey) res.setHeader("X-Cache-Key", cacheKey);
        res.send(outBuf);
        return;
      }

      res.json({
        framesA: framesA.map((b) => b.toString("base64")),
        framesB: framesB.map((b) => b.toString("base64")),
        totalFrames,
        cacheKey,
      });
    } catch (err) {
      if (ac.signal.aborted || isCancelledError(err)) {
        if (!res.writableEnded) sendError(res, 499, "GL seam extract cancelled");
        return;
      }
      if (!res.writableEnded) {
        sendError(res, 500, errorMessage(err, "Failed to extract seam frames"));
      }
    } finally {
      unwire();
      unpin?.();
      if (tmpDir) {
        try {
          fsImpl.rmSync(tmpDir, { recursive: true, force: true });
        } catch {
          // Ignore temp cleanup errors.
        }
      }
    }
  });

  // 2. POST /api/export/gl-seam-cache-check-batch
  router.post("/api/export/gl-seam-cache-check-batch", json1mb, (req, res) => {
    try {
      const cacheKeys = Array.isArray((req.body as { cacheKeys?: unknown })?.cacheKeys)
        ? ((req.body as { cacheKeys: unknown[] }).cacheKeys)
        : [];
      const glSeamsDir = path.join(deps.paths.cacheDir, "gl_seams");
      const hits: Record<string, string> = {};
      if (!fsImpl.existsSync(glSeamsDir) || isSymlink(glSeamsDir, fsImpl)) {
        res.json({ hits });
        return;
      }
      for (const raw of cacheKeys) {
        const key = validateHexKey(raw, 8, 128);
        if (!key) continue;
        const filePath = resolveContainedFile(glSeamsDir, `${key}.mp4`, fsImpl);
        if (filePath && fsImpl.existsSync(filePath) && fsImpl.statSync(filePath).size > 1000) {
          hits[String(raw)] = filePath;
        }
      }
      res.json({ hits });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to check GL seam cache"));
    }
  });

  // 3. POST /api/export/gl-seam-bin
  router.post("/api/export/gl-seam-bin", raw120mb, async (req, res) => {
    const ac = new AbortController();
    const unwire = wireRequestAbort(req, res, ac);
    let tmpPath = "";
    let unpin: (() => void) | null = null;

    try {
      const jobId = String(req.headers["x-job-id"] || "");
      const seamKey = String(req.headers["x-seam-key"] || "");
      const rawCacheKey = req.headers["x-cache-key"];
      const codec = String(req.headers["x-codec"] || "mjpeg").toLowerCase();
      const fps = Math.max(1, Math.min(120, Number(req.headers["x-fps"] || 30) || 30));
      const safeW = safeEvenDim(req.headers["x-width"], 1920);
      const safeH = safeEvenDim(req.headers["x-height"], 1080);
      const body = req.body;

      if (!jobId || !seamKey || !Buffer.isBuffer(body) || body.length < 8) {
        sendError(res, 400, "Invalid binary GL seam payload");
        return;
      }

      let cacheKey: string | null = null;
      if (rawCacheKey !== undefined && String(rawCacheKey).trim() !== "") {
        cacheKey = validateHexKey(rawCacheKey, 8, 128);
        if (!cacheKey) {
          sendError(res, 400, "Invalid x-cache-key");
          return;
        }
      }

      let targetDir: string;
      let seamPath: string;
      if (cacheKey) {
        targetDir = ensureSafeSubdir(deps.paths.cacheDir, ["gl_seams"], fsImpl);
        const resolved = resolveContainedFile(targetDir, `${cacheKey}.mp4`, fsImpl);
        if (!resolved) {
          sendError(res, 403, "Invalid cache target path");
          return;
        }
        seamPath = resolved;
      } else {
        const safeJob = sanitizeSafeSegment(jobId) || "job";
        const safeSeam = sanitizeSafeSegment(seamKey) || "seam";
        targetDir = ensureSafeSubdir(deps.paths.jobsDir, ["gl_seams", safeJob, safeSeam], fsImpl);
        const resolved = resolveContainedFile(targetDir, "seam.mp4", fsImpl);
        if (!resolved) {
          sendError(res, 403, "Invalid seam target path");
          return;
        }
        seamPath = resolved;
      }

      unpin = deps.exportJobs.pinDir(targetDir);
      tmpPath = `${seamPath}.tmp_${crypto.randomUUID()}.mp4`;

      if (codec === "h264-annexb") {
        const args = [
          "-y",
          "-f",
          "h264",
          "-r",
          String(fps),
          "-i",
          "pipe:0",
          "-c:v",
          "copy",
          "-bsf:v",
          "h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0",
          "-color_primaries",
          "bt709",
          "-color_trc",
          "bt709",
          "-colorspace",
          "bt709",
          "-color_range",
          "tv",
          "-movflags",
          "+faststart",
          tmpPath,
        ];
        await spawnWithAbort(deps.runtime.getFFmpegBin(), args, {
          env: deps.runtime.getSpawnEnv(),
          signal: ac.signal,
          stdinData: body,
          spawnFn: deps.spawnFn,
        });
        if (!fsImpl.existsSync(tmpPath) || fsImpl.statSync(tmpPath).size <= 500) {
          throw new Error("gl-seam-bin H.264 remux produced empty output");
        }
      } else {
        const frames = unpackLengthPrefixedFrames(body);
        if (frames.length === 0) {
          sendError(res, 400, "No frames decoded from binary payload");
          return;
        }
        const args = [
          "-y",
          "-f",
          "image2pipe",
          "-vcodec",
          "mjpeg",
          "-framerate",
          String(fps),
          "-i",
          "pipe:0",
          "-vf",
          `scale=${safeW}:${safeH}:flags=lanczos:in_color_matrix=bt601:out_color_matrix=bt709:in_range=full:out_range=tv,setsar=1,format=yuv420p`,
          "-c:v",
          "libx264",
          "-preset",
          "ultrafast",
          "-crf",
          "14",
          "-colorspace",
          "bt709",
          "-color_primaries",
          "bt709",
          "-color_trc",
          "bt709",
          "-color_range",
          "tv",
          "-pix_fmt",
          "yuv420p",
          tmpPath,
        ];
        await spawnWithAbort(deps.runtime.getFFmpegBin(), args, {
          env: deps.runtime.getSpawnEnv(),
          signal: ac.signal,
          stdinData: frames,
          spawnFn: deps.spawnFn,
        });
      }

      if (ac.signal.aborted) return;
      atomicPromoteTempFile(tmpPath, seamPath, fsImpl);
      res.json({ seamPath });
    } catch (err) {
      if (ac.signal.aborted || isCancelledError(err)) {
        if (!res.writableEnded) sendError(res, 499, "GL seam encode cancelled");
        return;
      }
      if (!res.writableEnded) {
        sendError(res, 500, errorMessage(err, "Failed to encode binary GL seam"));
      }
    } finally {
      unwire();
      unpin?.();
      if (tmpPath && fsImpl.existsSync(tmpPath)) {
        try {
          fsImpl.unlinkSync(tmpPath);
        } catch {
          // Ignore temp cleanup failure.
        }
      }
    }
  });

  // 4. POST /api/export/gl-seam
  router.post("/api/export/gl-seam", json120mb, async (req, res) => {
    const ac = new AbortController();
    const unwire = wireRequestAbort(req, res, ac);
    const writtenFrames: string[] = [];
    let unpin: (() => void) | null = null;

    try {
      const body = (req.body ?? {}) as {
        jobId?: unknown;
        seamKey?: unknown;
        fps?: unknown;
        width?: unknown;
        height?: unknown;
        frames?: unknown;
      };
      if (!body.jobId || !body.seamKey || !Array.isArray(body.frames) || body.frames.length === 0) {
        sendError(res, 400, "Missing jobId, seamKey, or frames");
        return;
      }

      const safeJob = sanitizeSafeSegment(body.jobId) || "job";
      const safeSeam = sanitizeSafeSegment(body.seamKey) || "seam";
      const seamDir = ensureSafeSubdir(deps.paths.jobsDir, ["gl_seams", safeJob, safeSeam], fsImpl);
      unpin = deps.exportJobs.pinDir(seamDir);

      for (let i = 0; i < body.frames.length; i += 1) {
        const raw = String(body.frames[i] ?? "");
        const commaIdx = raw.indexOf(",");
        const b64 = commaIdx >= 0 ? raw.slice(commaIdx + 1) : raw;
        const framePath = path.join(seamDir, `f_${String(i).padStart(4, "0")}.jpg`);
        fsImpl.writeFileSync(framePath, Buffer.from(b64, "base64"));
        writtenFrames.push(framePath);
      }

      const seamPath = resolveContainedFile(seamDir, "seam.mp4", fsImpl);
      if (!seamPath) {
        sendError(res, 403, "Invalid seam target path");
        return;
      }

      const safeW = safeEvenDim(body.width, 1920);
      const safeH = safeEvenDim(body.height, 1080);
      const safeFps = Math.max(1, Math.min(120, Number(body.fps ?? 30) || 30));
      const inputPattern = path.join(seamDir, "f_%04d.jpg");

      await spawnWithAbort(
        deps.runtime.getFFmpegBin(),
        [
          "-y",
          "-framerate",
          String(safeFps),
          "-i",
          inputPattern,
          "-vf",
          `scale=${safeW}:${safeH}:flags=lanczos:in_color_matrix=bt601:out_color_matrix=bt709:in_range=full:out_range=tv,setsar=1,format=yuv420p`,
          "-c:v",
          "libx264",
          "-preset",
          "ultrafast",
          "-crf",
          "14",
          "-colorspace",
          "bt709",
          "-color_primaries",
          "bt709",
          "-color_trc",
          "bt709",
          "-color_range",
          "tv",
          "-pix_fmt",
          "yuv420p",
          seamPath,
        ],
        {
          env: deps.runtime.getSpawnEnv(),
          timeoutMs: 60_000,
          signal: ac.signal,
          spawnFn: deps.spawnFn,
        },
      );

      if (ac.signal.aborted) return;
      res.json({ seamPath });
    } catch (err) {
      if (ac.signal.aborted || isCancelledError(err)) {
        if (!res.writableEnded) sendError(res, 499, "GL seam cancelled");
        return;
      }
      if (!res.writableEnded) {
        sendError(res, 500, errorMessage(err, "Failed to encode GL seam"));
      }
    } finally {
      unwire();
      unpin?.();
      for (const framePath of writtenFrames) {
        try {
          if (fsImpl.existsSync(framePath)) fsImpl.unlinkSync(framePath);
        } catch {
          // Ignore frame cleanup failure.
        }
      }
    }
  });

  // 5. POST /api/export/sticker-cache-check
  router.post("/api/export/sticker-cache-check", json1mb, (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const cacheKey = computeStickerCacheKey(body);
      const isVideo = Boolean(body.animated) || (Boolean(body.animationLoop) && body.animationLoop !== "none");
      const ext = isVideo ? "mov" : "png";
      const stickersDir = path.join(deps.paths.cacheDir, "stickers");
      const filePath = resolveContainedFile(stickersDir, `${cacheKey}.${ext}`, fsImpl);
      if (filePath && fsImpl.existsSync(filePath) && fsImpl.statSync(filePath).size > 200) {
        res.json({ hit: true, cacheKey, path: filePath, isVideo });
        return;
      }
      res.json({ hit: false, cacheKey, isVideo });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Sticker cache check failed"));
    }
  });

  // 6. POST /api/export/sticker-upload
  router.post("/api/export/sticker-upload", raw60mb, async (req, res) => {
    const ac = new AbortController();
    const unwire = wireRequestAbort(req, res, ac);
    let tmpPath = "";
    let unpin: (() => void) | null = null;

    try {
      const cacheKey = validateHexKey(req.headers["x-cache-key"], 8, 128);
      const isAnimated = String(req.headers["x-animated"] || "0") === "1";
      const fps = Math.max(1, Math.min(60, Number(req.headers["x-fps"] || 30) || 30));
      const body = req.body;

      if (!cacheKey || !Buffer.isBuffer(body) || body.length < 8) {
        sendError(res, 400, "Invalid sticker upload payload");
        return;
      }

      const stickersDir = ensureSafeSubdir(deps.paths.cacheDir, ["stickers"], fsImpl);
      unpin = deps.exportJobs.pinDir(stickersDir);

      if (!isAnimated) {
        const pngPath = resolveContainedFile(stickersDir, `${cacheKey}.png`, fsImpl);
        if (!pngPath) {
          sendError(res, 403, "Invalid sticker target path");
          return;
        }
        atomicWriteBuffer(pngPath, body, fsImpl, ".png");
        res.json({ path: pngPath, isVideo: false });
        return;
      }

      const frames = unpackLengthPrefixedFrames(body);
      if (frames.length === 0) {
        sendError(res, 400, "No PNG frames decoded for animated sticker");
        return;
      }

      const movPath = resolveContainedFile(stickersDir, `${cacheKey}.mov`, fsImpl);
      if (!movPath) {
        sendError(res, 403, "Invalid sticker target path");
        return;
      }
      tmpPath = `${movPath}.tmp_${crypto.randomUUID()}.mov`;

      await spawnWithAbort(
        deps.runtime.getFFmpegBin(),
        [
          "-y",
          "-f",
          "image2pipe",
          "-vcodec",
          "png",
          "-framerate",
          String(fps),
          "-i",
          "pipe:0",
          "-c:v",
          "qtrle",
          "-pix_fmt",
          "argb",
          tmpPath,
        ],
        {
          env: deps.runtime.getSpawnEnv(),
          signal: ac.signal,
          stdinData: frames,
          spawnFn: deps.spawnFn,
        },
      );

      if (!fsImpl.existsSync(tmpPath) || fsImpl.statSync(tmpPath).size <= 200) {
        throw new Error("sticker-upload FFmpeg produced empty output");
      }
      if (ac.signal.aborted) return;

      atomicPromoteTempFile(tmpPath, movPath, fsImpl);
      res.json({ path: movPath, isVideo: true });
    } catch (err) {
      if (ac.signal.aborted || isCancelledError(err)) {
        if (!res.writableEnded) sendError(res, 499, "Sticker encode cancelled");
        return;
      }
      if (!res.writableEnded) {
        sendError(res, 500, errorMessage(err, "Failed to encode sticker"));
      }
    } finally {
      unwire();
      unpin?.();
      if (tmpPath && fsImpl.existsSync(tmpPath)) {
        try {
          fsImpl.unlinkSync(tmpPath);
        } catch {
          // Ignore temp cleanup failure.
        }
      }
    }
  });

  // 7. POST /api/export/filter-overlay-cache-check
  router.post("/api/export/filter-overlay-cache-check", json256kb, (req, res) => {
    try {
      const rawKey = (req.body as { cacheKey?: unknown })?.cacheKey;
      if (rawKey === undefined || rawKey === null || String(rawKey).trim() === "") {
        res.json({ hit: false });
        return;
      }
      const cacheKey = validateHexKey(rawKey, 8, 128);
      if (!cacheKey) {
        sendError(res, 400, "Invalid cacheKey");
        return;
      }
      const overlaysDir = path.join(deps.paths.cacheDir, "filter-overlays");
      const filePath = resolveContainedFile(overlaysDir, `${cacheKey}.png`, fsImpl);
      if (filePath && fsImpl.existsSync(filePath) && fsImpl.statSync(filePath).size > 64) {
        res.json({ hit: true, path: filePath });
        return;
      }
      res.json({ hit: false });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Filter overlay cache check failed"));
    }
  });

  // 8. POST /api/export/filter-overlay-upload
  router.post("/api/export/filter-overlay-upload", raw20mb, (req, res) => {
    let unpin: (() => void) | null = null;
    try {
      const cacheKey = validateHexKey(req.headers["x-cache-key"], 8, 128);
      const body = req.body;
      if (!cacheKey || !Buffer.isBuffer(body) || body.length < 16) {
        sendError(res, 400, "Invalid filter overlay PNG payload");
        return;
      }
      const overlaysDir = ensureSafeSubdir(deps.paths.cacheDir, ["filter-overlays"], fsImpl);
      unpin = deps.exportJobs.pinDir(overlaysDir);
      const filePath = resolveContainedFile(overlaysDir, `${cacheKey}.png`, fsImpl);
      if (!filePath) {
        sendError(res, 403, "Invalid filter overlay target path");
        return;
      }
      atomicWriteBuffer(filePath, body, fsImpl, ".png");
      res.json({ path: filePath });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Filter overlay upload failed"));
    } finally {
      unpin?.();
    }
  });

  // 9. POST /api/export/text-overlay-cache-check-batch
  router.post("/api/export/text-overlay-cache-check-batch", json2mb, (req, res) => {
    try {
      const keys = Array.isArray((req.body as { keys?: unknown })?.keys)
        ? ((req.body as { keys: unknown[] }).keys)
        : [];
      const textDir = path.join(deps.paths.cacheDir, "text-overlays");
      const hits: Record<string, string> = {};
      if (!fsImpl.existsSync(textDir) || isSymlink(textDir, fsImpl)) {
        res.json({ hits });
        return;
      }
      for (const raw of keys) {
        const key = validateHexKey(raw, 16, 64);
        if (!key) continue;
        const filePath = resolveContainedFile(textDir, `${key}.png`, fsImpl);
        if (filePath && fsImpl.existsSync(filePath) && fsImpl.statSync(filePath).size > 64) {
          hits[key] = filePath;
        }
      }
      res.json({ hits });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Text overlay cache check failed"));
    }
  });

  // 10. POST /api/export/text-overlay-upload-batch
  router.post("/api/export/text-overlay-upload-batch", raw80mb, (req, res) => {
    let unpin: (() => void) | null = null;
    try {
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length < 4) {
        sendError(res, 400, "Invalid text overlay batch payload");
        return;
      }
      const textDir = ensureSafeSubdir(deps.paths.cacheDir, ["text-overlays"], fsImpl);
      unpin = deps.exportJobs.pinDir(textDir);
      const items = unpackTextOverlayBatch(body);
      const paths: Record<string, string> = {};
      for (let i = 0; i < items.length; i += 1) {
        const { key, png } = items[i]!;
        const filePath = resolveContainedFile(textDir, `${key}.png`, fsImpl);
        if (!filePath) continue;
        atomicWriteBuffer(filePath, png, fsImpl, `_${i}.png`);
        paths[key] = filePath;
      }
      res.json({ paths });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Text overlay batch upload failed"));
    } finally {
      unpin?.();
    }
  });

  // 11. POST /api/export/text-anim-cache-check
  router.post("/api/export/text-anim-cache-check", json1mb, (req, res) => {
    try {
      const body = (req.body ?? {}) as { keys?: unknown; cacheKey?: unknown };
      const textDir = path.join(deps.paths.cacheDir, "text-overlays");
      if (Array.isArray(body.keys)) {
        const hits: Record<string, string> = {};
        if (fsImpl.existsSync(textDir) && !isSymlink(textDir, fsImpl)) {
          for (const raw of body.keys) {
            const key = validateHexKey(raw, 16, 64);
            if (!key) continue;
            const filePath = resolveContainedFile(textDir, `anim_${key}.mov`, fsImpl);
            if (filePath && fsImpl.existsSync(filePath) && fsImpl.statSync(filePath).size > 200) {
              hits[key] = filePath;
            }
          }
        }
        res.json({ hits });
        return;
      }

      if (body.cacheKey === undefined || body.cacheKey === null || String(body.cacheKey).trim() === "") {
        res.json({ hit: false });
        return;
      }
      const cacheKey = validateHexKey(body.cacheKey, 16, 64);
      if (!cacheKey) {
        sendError(res, 400, "Invalid cacheKey");
        return;
      }
      const filePath = resolveContainedFile(textDir, `anim_${cacheKey}.mov`, fsImpl);
      if (filePath && fsImpl.existsSync(filePath) && fsImpl.statSync(filePath).size > 200) {
        res.json({ hit: true, path: filePath });
        return;
      }
      res.json({ hit: false });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Animated text cache check failed"));
    }
  });

  // 12. POST /api/export/text-anim-upload
  router.post("/api/export/text-anim-upload", raw120mb, async (req, res) => {
    const ac = new AbortController();
    const unwire = wireRequestAbort(req, res, ac);
    let tmpPath = "";
    let unpin: (() => void) | null = null;

    try {
      const cacheKey = validateHexKey(req.headers["x-cache-key"], 16, 64);
      const fps = Math.max(1, Math.min(60, Number(req.headers["x-fps"] || 30) || 30));
      const format = String(req.headers["x-format"] || "png").toLowerCase();
      const rawWidth = Number(req.headers["x-width"] ?? 0);
      const rawHeight = Number(req.headers["x-height"] ?? 0);
      const width = Number.isFinite(rawWidth) && rawWidth >= 2 ? safeEvenDim(rawWidth, 0) : 0;
      const height = Number.isFinite(rawHeight) && rawHeight >= 2 ? safeEvenDim(rawHeight, 0) : 0;
      const body = req.body;

      if (!cacheKey || !Buffer.isBuffer(body) || body.length < 8) {
        sendError(res, 400, "Invalid animated text upload payload");
        return;
      }

      const isRawRgba = format === "raw-rgba" && width >= 2 && height >= 2;
      let stdinData: Buffer | Buffer[];
      if (isRawRgba) {
        const frameBytes = width * height * 4;
        if (body.length < frameBytes || body.length % frameBytes !== 0) {
          sendError(res, 400, "Invalid raw-rgba animated text frame buffer size");
          return;
        }
        stdinData = body;
      } else {
        const frames = unpackLengthPrefixedFrames(body);
        if (frames.length === 0) {
          sendError(res, 400, "No PNG frames decoded for animated text overlay");
          return;
        }
        stdinData = frames;
      }

      const textDir = ensureSafeSubdir(deps.paths.cacheDir, ["text-overlays"], fsImpl);
      unpin = deps.exportJobs.pinDir(textDir);
      const movPath = resolveContainedFile(textDir, `anim_${cacheKey}.mov`, fsImpl);
      if (!movPath) {
        sendError(res, 403, "Invalid animated text target path");
        return;
      }
      tmpPath = `${movPath}.tmp_${crypto.randomUUID()}.mov`;

      const args = isRawRgba
        ? [
            "-y",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgba",
            "-s",
            `${width}x${height}`,
            "-framerate",
            String(fps),
            "-i",
            "pipe:0",
            "-c:v",
            "qtrle",
            "-pix_fmt",
            "argb",
            tmpPath,
          ]
        : [
            "-y",
            "-f",
            "image2pipe",
            "-vcodec",
            "png",
            "-framerate",
            String(fps),
            "-i",
            "pipe:0",
            "-c:v",
            "qtrle",
            "-pix_fmt",
            "argb",
            tmpPath,
          ];

      await spawnWithAbort(deps.runtime.getFFmpegBin(), args, {
        env: deps.runtime.getSpawnEnv(),
        signal: ac.signal,
        stdinData,
        spawnFn: deps.spawnFn,
      });

      if (!fsImpl.existsSync(tmpPath) || fsImpl.statSync(tmpPath).size <= 200) {
        throw new Error("text-anim-upload FFmpeg produced empty output");
      }
      if (ac.signal.aborted) return;

      atomicPromoteTempFile(tmpPath, movPath, fsImpl);
      res.json({ path: movPath });
    } catch (err) {
      if (ac.signal.aborted || isCancelledError(err)) {
        if (!res.writableEnded) sendError(res, 499, "Animated text encode cancelled");
        return;
      }
      if (!res.writableEnded) {
        sendError(res, 500, errorMessage(err, "Failed to encode animated text"));
      }
    } finally {
      unwire();
      unpin?.();
      if (tmpPath && fsImpl.existsSync(tmpPath)) {
        try {
          fsImpl.unlinkSync(tmpPath);
        } catch {
          // Ignore temp cleanup failure.
        }
      }
    }
  });

  return router;
}
