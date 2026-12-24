import type { spawn as nodeSpawn } from "node:child_process";
import nodeFs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import express, { type Request, type Response, type Router } from "express";
import { sanitizeSafeFileName } from "../../shared/contracts";
import { errorMessage, HttpError, sendError } from "../core/errors";
import { isSymlink, resolveContainedPath, type BackendPaths, type ContainFsLike } from "../core/paths";
import { writeStreamingStoreZip, type ZipStoreEntryInput } from "../footage/zip-store";
import type { DirectLinkRegistry } from "../media/direct-links";
import type { RuntimeService } from "../platform/runtime";
import { spawnWithAbort } from "../platform/stt-runner";
import { resolveProjectMediaPath, verifyProjectOrDirectLinkPath } from "../projects/media-path";
import type { ProjectStore } from "../projects/store";
import type { ApprovedExportDirStore } from "./approved-dirs";
import type { ExportJobManager } from "./jobs";
import {
  buildAtempoFilters,
  resolveApprovedExportDestination,
  splitCliFlags,
} from "./video-export-helpers";

const ZIP_EXPORT_EXTENSIONS = new Set([".zip"]);

export type TimelineZipFsLike = ContainFsLike &
  Pick<
    typeof nodeFs,
    | "mkdirSync"
    | "statSync"
    | "readdirSync"
    | "readFileSync"
    | "writeFileSync"
    | "copyFileSync"
    | "renameSync"
    | "unlinkSync"
    | "rmdirSync"
    | "rmSync"
    | "createReadStream"
    | "createWriteStream"
  >;

export interface TimelineZipRouterDeps {
  paths: BackendPaths;
  runtime: Pick<RuntimeService, "getFFmpegBin" | "getSpawnEnv" | "getBestFastEncoder">;
  directLinks: Pick<DirectLinkRegistry, "isAllowed">;
  approvedExportDirs: Pick<ApprovedExportDirStore, "getAllowedRoots" | "ensureAllowedDir">;
  projectStore: Pick<ProjectStore, "findExistingProjectDir">;
  exportJobs: Pick<ExportJobManager, "registerJob" | "completeJob" | "pinDir">;
  fs?: TimelineZipFsLike;
  now?: () => number;
  spawnFn?: typeof nodeSpawn;
}

interface BenchmarkVariantResult {
  variant: string;
  wallMs: number;
  fps: number | null;
  speedX: number | null;
  hwNotes: string[];
}

function isCancelledError(err: unknown): boolean {
  return Boolean(err && typeof err === "object" && "isCancelled" in err && (err as { isCancelled?: unknown }).isCancelled);
}

function parseBenchmarkMetrics(stderr: string): { fps: number | null; speedX: number | null; hwNotes: string[] } {
  let fps: number | null = null;
  let speedX: number | null = null;
  const hwNotes: string[] = [];

  for (const match of stderr.matchAll(/speed=\s*([\d.]+)x/g)) {
    speedX = Number.parseFloat(match[1]!);
  }
  for (const match of stderr.matchAll(/fps=\s*([\d.]+)/g)) {
    fps = Number.parseFloat(match[1]!);
  }
  for (const rawLine of stderr.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (
      line &&
      !line.startsWith("configuration:") &&
      !line.startsWith("libav") &&
      /hwaccel|d3d11va|dxva2|cuda|qsv|nvenc|Failed setup|No device|Stream mapping|fallback/i.test(line) &&
      hwNotes.length < 15 &&
      !hwNotes.includes(line)
    ) {
      hwNotes.push(line);
    }
  }
  return { fps, speedX, hwNotes };
}

function findFirstVideoInRoots(roots: readonly string[], fsImpl: TimelineZipFsLike): string | null {
  for (const root of roots) {
    if (!fsImpl.existsSync(root) || isSymlink(root, fsImpl)) continue;
    try {
      const entries = fsImpl.readdirSync(root, { recursive: true });
      for (const entry of entries) {
        if (typeof entry !== "string") continue;
        if (path.basename(entry).startsWith(".tmp_") || !/\.(mp4|mov|mkv|webm)$/i.test(entry)) continue;
        const full = path.join(root, entry);
        if (!isSymlink(full, fsImpl) && resolveContainedPath(full, [root], fsImpl)) {
          try {
            const stat = fsImpl.statSync(full);
            if (stat.isFile() && stat.size > 10_000) return full;
          } catch {
            // Skip unreadable entry.
          }
        }
      }
    } catch {
      // Ignore unreadable directories while scanning fallback roots.
    }
  }
  return null;
}

function collectStagingZipEntries(
  stagingDir: string,
  fsImpl: TimelineZipFsLike,
): ZipStoreEntryInput[] {
  const entries: ZipStoreEntryInput[] = [];
  const walk = (dir: string, relPrefix: string) => {
    const items = fsImpl.readdirSync(dir, { withFileTypes: true });
    for (const item of items) {
      const fullPath = path.join(dir, item.name);
      if (isSymlink(fullPath, fsImpl)) continue;
      const contained = resolveContainedPath(fullPath, [stagingDir], fsImpl);
      if (!contained) continue;
      const relPath = relPrefix ? `${relPrefix}/${item.name}` : item.name;
      if (item.isDirectory()) {
        walk(contained, relPath);
      } else if (item.isFile()) {
        const stat = fsImpl.statSync(contained);
        entries.push({
          sourcePath: contained,
          entryName: relPath,
          size: stat.size,
          mtime: stat.mtime,
        });
      }
    }
  };
  walk(stagingDir, "");
  return entries;
}

function wireRequestAbort(req: Request, res: Response, ac: AbortController): () => void {
  const onClose = () => {
    if (!res.writableFinished) ac.abort();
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

export function createExportTimelineZipRouter(deps: TimelineZipRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const now = deps.now ?? Date.now;
  const json1mb = express.json({ limit: "1mb" });
  const json50mb = express.json({ limit: "50mb" });

  // 1. POST /api/export-benchmark-10s
  router.post("/api/export-benchmark-10s", json1mb, async (req, res) => {
    const ac = new AbortController();
    const unwire = wireRequestAbort(req, res, ac);

    try {
      const rawMediaPath = (req.body as { mediaPath?: unknown } | undefined)?.mediaPath;
      let mediaPath: string | null = null;
      if (typeof rawMediaPath === "string" && rawMediaPath.trim()) {
        mediaPath = verifyProjectOrDirectLinkPath(
          rawMediaPath.trim(),
          null,
          {
            paths: deps.paths,
            directLinks: deps.directLinks,
            approvedExportDirs: deps.approvedExportDirs,
          },
          fsImpl,
        );
      }
      if (!mediaPath) {
        mediaPath = findFirstVideoInRoots(
          [path.join(deps.paths.appDataDir, "uploads"), deps.paths.cacheDir, deps.paths.draftsDir],
          fsImpl,
        );
      }
      if (!mediaPath || !fsImpl.existsSync(mediaPath)) {
        sendError(res, 400, "No video file found to benchmark. Please supply mediaPath.");
        return;
      }

      const encoder = await deps.runtime.getBestFastEncoder();
      const ffmpegBin = deps.runtime.getFFmpegBin();
      const spawnEnv = deps.runtime.getSpawnEnv();

      const runVariant = async (variant: string, ffmpegArgs: string[]): Promise<BenchmarkVariantResult> => {
        const startMs = performance.now();
        const result = await spawnWithAbort(ffmpegBin, ["-stats", "-loglevel", "info", ...ffmpegArgs], {
          env: spawnEnv,
          timeoutMs: 30_000,
          signal: ac.signal,
          spawnFn: deps.spawnFn,
        });
        const wallMs = Math.round(performance.now() - startMs);
        const metrics = parseBenchmarkMetrics(result.stderr);
        return { variant, wallMs, ...metrics };
      };

      const r1 = await runVariant("1. Raw Decode Only", ["-y", "-i", mediaPath, "-t", "10", "-an", "-f", "null", "-"]);
      const r2 = await runVariant("2. Fast-Path (Single Stream Pad)", [
        "-y",
        "-i",
        mediaPath,
        "-t",
        "10",
        "-vf",
        "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:black",
        "-an",
        "-f",
        "null",
        "-",
      ]);
      const r3 = await runVariant("3. Legacy (CPU drawbox + overlay)", [
        "-y",
        "-i",
        mediaPath,
        "-t",
        "10",
        "-filter_complex",
        "[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,drawbox=t=fill:c=black[bg];[0:v]scale=1920:1080:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2",
        "-an",
        "-f",
        "null",
        "-",
      ]);
      const r4 = await runVariant(`4. GPU Hardware Encode (${encoder.name})`, [
        "-y",
        "-i",
        mediaPath,
        "-t",
        "10",
        "-vf",
        "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:black",
        ...splitCliFlags(encoder.clipFlags),
        "-an",
        "-f",
        "null",
        "-",
      ]);
      const r5 = await runVariant("5. CPU Software Encode (libx264)", [
        "-y",
        "-i",
        mediaPath,
        "-t",
        "10",
        "-vf",
        "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:black",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-an",
        "-f",
        "null",
        "-",
      ]);

      const padSpeedup = r3.wallMs > 0 ? (r3.wallMs / Math.max(1, r2.wallMs)).toFixed(1) : "1.0";
      const gpuSpeedup = r5.wallMs > 0 ? (r5.wallMs / Math.max(1, r4.wallMs)).toFixed(1) : "1.0";

      res.json({
        status: "success",
        sourceFile: path.basename(mediaPath),
        testedDurationSec: 10,
        detectedEncoder: encoder.name,
        results: [r1, r2, r3, r4, r5],
        summary: {
          padSpeedupOverOverlay: `${padSpeedup}x faster`,
          gpuSpeedupOverCpu: `${gpuSpeedup}x faster`,
          recommendation:
            Number.parseFloat(padSpeedup) > 1.5
              ? "Single-stream pad eliminates CPU compositing bottleneck."
              : "Filters are balanced.",
        },
      });
    } catch (err) {
      if (ac.signal.aborted || isCancelledError(err)) {
        if (!res.writableEnded) sendError(res, 499, "Benchmark cancelled");
        return;
      }
      if (!res.writableEnded) {
        sendError(res, 500, errorMessage(err, "Benchmark failed"));
      }
    } finally {
      unwire();
    }
  });

  // 2. POST /api/export-timeline-zip
  router.post("/api/export-timeline-zip", json50mb, async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const jobId = body.jobId ? String(body.jobId) : `zip_${now()}`;
    const projectId = body.projectId ? String(body.projectId) : "";
    const ac = new AbortController();
    const job = deps.exportJobs.registerJob(jobId, {
      aliases: projectId && projectId !== jobId ? [projectId] : undefined,
      onCancel: () => ac.abort(),
    });
    const unwire = wireRequestAbort(req, res, ac);
    let stagingDir: string | null = null;
    let unpinStaging: (() => void) | null = null;
    let destZipPath: string | null = null;

    const isCancelled = () => ac.signal.aborted || job.isCancelled();

    try {
      const {
        projectName,
        overlayClips = [],
        projectMediaAssets = [],
        segments = [],
        videos = [],
        exportOptions: rawExportOptions,
        totalTimelineDuration = 0,
        videoFilter = "none",
        brightness = 100,
        contrast = 100,
        saturation = 100,
        options: rawOptions,
      } = body as {
        projectName?: string;
        overlayClips?: Array<Record<string, unknown>>;
        projectMediaAssets?: Array<Record<string, unknown>>;
        segments?: Array<Record<string, unknown>>;
        videos?: Array<Record<string, unknown>>;
        exportOptions?: unknown;
        totalTimelineDuration?: number;
        videoFilter?: string;
        brightness?: number;
        contrast?: number;
        saturation?: number;
        options?: unknown;
      };
      const exportOptions =
        rawExportOptions && typeof rawExportOptions === "object" && !Array.isArray(rawExportOptions)
          ? (rawExportOptions as Record<string, unknown>)
          : {};
      const options =
        rawOptions && typeof rawOptions === "object" && !Array.isArray(rawOptions)
          ? (rawOptions as Record<string, unknown>)
          : {};
      const includeMedia = body.includeMedia !== false && options.includeMedia !== false;
      const requestedExportTo =
        typeof options.exportTo === "string" && options.exportTo.trim() ? options.exportTo.trim() : undefined;

      const projectDir = projectId ? deps.projectStore.findExistingProjectDir(projectId) : null;
      let diskConfig: Record<string, unknown> | null = null;
      if (projectDir) {
        const cfgPath = path.join(projectDir, "project_config.json");
        if (fsImpl.existsSync(cfgPath)) {
          try {
            diskConfig = JSON.parse(fsImpl.readFileSync(cfgPath, "utf8")) as Record<string, unknown>;
          } catch {
            // Ignore malformed disk config and fall back to request payload.
          }
        }
      }

      let rawClips: Array<Record<string, unknown>> = [];
      if (Array.isArray(overlayClips) && overlayClips.length > 0) {
        rawClips = overlayClips;
      } else if (diskConfig && Array.isArray(diskConfig.overlayClips) && diskConfig.overlayClips.length > 0) {
        rawClips = diskConfig.overlayClips as Array<Record<string, unknown>>;
      } else if (Array.isArray(segments) && segments.length > 0) {
        let cursor = 0;
        rawClips = segments.map((seg, idx) => {
          const dur = Number(seg.matched_end ?? 0) - Number(seg.matched_start ?? 0) || 2.5;
          const clip: Record<string, unknown> = {
            id: `seg_${idx}`,
            name: seg.short_title || `Clip_${idx + 1}`,
            type: "video",
            assetId: seg.matched_video_id,
            timelineStart: cursor,
            duration: dur,
            mediaOffset: Number(seg.matched_start ?? 0),
            trackIndex: 1,
            volume: 1,
            url: seg.matched_video_url || undefined,
          };
          cursor += dur;
          return clip;
        });
      }

      const mediaClips = rawClips.filter(
        (c) =>
          !c.disabled &&
          Number(c.duration ?? 0) > 0 &&
          (c.type === "video" || c.type === "audio" || c.type === "image" || c.type === "compound"),
      );
      if (rawClips.length === 0) {
        sendError(res, 400, "No clips found on timeline to export.");
        return;
      }

      const stagingName = `zip_${now()}_${Math.random().toString(36).slice(2, 6)}`;
      if (!fsImpl.existsSync(deps.paths.jobsDir)) {
        fsImpl.mkdirSync(deps.paths.jobsDir, { recursive: true });
      }
      stagingDir = path.join(deps.paths.jobsDir, stagingName);
      unpinStaging = deps.exportJobs.pinDir(stagingDir);
      const videosDir = path.join(stagingDir, "videos");
      const audioDir = path.join(stagingDir, "audio");
      const imagesDir = path.join(stagingDir, "images");
      const thumbsDir = path.join(stagingDir, "thumbnails");
      fsImpl.mkdirSync(videosDir, { recursive: true });
      fsImpl.mkdirSync(audioDir, { recursive: true });
      fsImpl.mkdirSync(imagesDir, { recursive: true });
      fsImpl.mkdirSync(thumbsDir, { recursive: true });

      const allAssets = [
        ...(Array.isArray(projectMediaAssets) ? projectMediaAssets : []),
        ...(Array.isArray(diskConfig?.mediaAssets) ? (diskConfig.mediaAssets as Array<Record<string, unknown>>) : []),
      ];

      const resolveClipPath = (clip: Record<string, unknown>): string | null => {
        const candidates: string[] = [];
        for (const raw of [clip.originalUrl, clip.url, clip.proxyUrl]) {
          if (typeof raw === "string" && raw.trim()) candidates.push(raw.trim());
        }
        if (clip.assetId && Array.isArray(videos)) {
          const v = videos.find((item) => item?.id === clip.assetId || item?.id === clip.id);
          if (typeof v?.url === "string" && v.url.trim()) candidates.push(v.url.trim());
        }
        if (clip.assetId) {
          const asset = allAssets.find((item) => item?.id === clip.assetId);
          for (const raw of [asset?.filePath, asset?.originalUrl, asset?.url]) {
            if (typeof raw === "string" && raw.trim()) candidates.push(raw.trim());
          }
        }
        const mediaDeps = {
          paths: deps.paths,
          directLinks: deps.directLinks,
          approvedExportDirs: deps.approvedExportDirs,
        };

        for (const rawUrl of candidates) {
          if (/^https?:\/\//i.test(rawUrl)) continue;
          try {
            if (projectDir) {
              const resolved = resolveProjectMediaPath({
                ...mediaDeps,
                projectId,
                projectDir,
                rawUrl,
                assetId: typeof clip.assetId === "string" ? clip.assetId : undefined,
                mediaAssets: allAssets as Array<{ id?: string; url?: string; filePath?: string; originalUrl?: string; proxyUrl?: string }>,
                resolveProjectDir: (id) => deps.projectStore.findExistingProjectDir(id),
                fs: fsImpl,
              });
              if (resolved) return resolved;
            }
            const verified = verifyProjectOrDirectLinkPath(rawUrl, projectDir, mediaDeps, fsImpl);
            if (verified) return verified;
          } catch {
            // Try next candidate if one candidate fails containment.
          }
        }
        return null;
      };

      const exportedFiles: Array<Record<string, unknown> | undefined> = Array.from({ length: mediaClips.length });
      const clipNameById = new Map<unknown, string>();
      const ffmpegBin = deps.runtime.getFFmpegBin();
      const spawnEnv = deps.runtime.getSpawnEnv();

      const workerCount = Math.min(4, Math.max(1, mediaClips.length));
      let nextIdx = 0;
      const runClipWorker = async () => {
        for (;;) {
          if (isCancelled()) return;
          const idx = nextIdx++;
          if (idx >= mediaClips.length) return;
          const clip = mediaClips[idx]!;
          const srcPath = resolveClipPath(clip);
          if (isCancelled() || !srcPath || !fsImpl.existsSync(srcPath)) continue;

          const padIdx = String(idx + 1).padStart(2, "0");
          const safeBase = sanitizeSafeFileName(String(clip.name || `clip_${padIdx}`)) || `clip_${padIdx}`;
          const rawOffset = Number(clip.mediaOffset ?? 0);
          const offsetSec = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
          const rawDur = Number(clip.duration ?? 0);
          const durationSec = Number.isFinite(rawDur) && rawDur > 0 ? rawDur : 1;
          const rawSpeed = Number(clip.speed ?? 1);
          const speed = Number.isFinite(rawSpeed) && rawSpeed > 0 ? Math.max(0.1, Math.min(16, rawSpeed)) : 1;
          const sourceReadDur = (durationSec * speed).toFixed(3);

          if (clip.type === "video" || clip.type === "compound") {
            const fileName = `${padIdx}_${safeBase}.mp4`;
            const outPath = path.join(videosDir, fileName);
            const args = ["-y", "-ss", String(offsetSec), "-t", sourceReadDur, "-i", srcPath];
            if (Math.abs(speed - 1) > 0.01) {
              args.push("-vf", `setpts=(1/${speed.toFixed(4)})*PTS`);
              const atempoChain = buildAtempoFilters(speed);
              if (atempoChain.length > 0) args.push("-af", atempoChain.join(","));
            }
            args.push(
              "-c:v",
              "libx264",
              "-preset",
              "ultrafast",
              "-tune",
              "fastdecode",
              "-crf",
              "22",
              "-c:a",
              "aac",
              "-b:a",
              "192k",
              "-movflags",
              "+faststart",
              outPath,
            );
            try {
              await spawnWithAbort(ffmpegBin, args, { env: spawnEnv, signal: ac.signal, spawnFn: deps.spawnFn });
              if (!isCancelled() && fsImpl.existsSync(outPath)) {
                exportedFiles[idx] = { type: "video", name: fileName, duration: durationSec, offset: offsetSec, speed };
                clipNameById.set(clip.id, fileName);
              }
            } catch (err) {
              if (isCancelled() || isCancelledError(err)) return;
              if (path.extname(srcPath).toLowerCase() === ".mp4") {
                try {
                  fsImpl.copyFileSync(srcPath, outPath);
                  exportedFiles[idx] = { type: "video", name: fileName, duration: durationSec, raw: true };
                  clipNameById.set(clip.id, fileName);
                } catch {
                  // Skip unreadable clip.
                }
              }
            }
          } else if (clip.type === "audio") {
            const fileName = `${padIdx}_${safeBase}.mp3`;
            const outPath = path.join(audioDir, fileName);
            const rawVol = Number(clip.volume);
            const vol = Number.isFinite(rawVol) && rawVol >= 0 ? Math.min(10, rawVol) : 1;
            const atempoChain = Math.abs(speed - 1) > 0.01 ? buildAtempoFilters(speed) : [];
            const audioFilter = [...atempoChain, `volume=${vol}`].join(",");
            try {
              await spawnWithAbort(
                ffmpegBin,
                ["-y", "-ss", String(offsetSec), "-t", sourceReadDur, "-i", srcPath, "-af", audioFilter, "-c:a", "libmp3lame", "-b:a", "192k", outPath],
                { env: spawnEnv, signal: ac.signal, spawnFn: deps.spawnFn },
              );
              if (!isCancelled() && fsImpl.existsSync(outPath)) {
                exportedFiles[idx] = { type: "audio", name: fileName, duration: durationSec, offset: offsetSec, speed };
                clipNameById.set(clip.id, fileName);
              }
            } catch (err) {
              if (isCancelled() || isCancelledError(err)) return;
              if (path.extname(srcPath).toLowerCase() === ".mp3") {
                try {
                  fsImpl.copyFileSync(srcPath, outPath);
                  exportedFiles[idx] = { type: "audio", name: fileName, duration: durationSec, raw: true };
                  clipNameById.set(clip.id, fileName);
                } catch {
                  // Skip unreadable clip.
                }
              }
            }
          } else if (clip.type === "image") {
            const ext = path.extname(srcPath) || ".png";
            const fileName = `${padIdx}_${safeBase}${ext}`;
            const outPath = path.join(imagesDir, fileName);
            try {
              fsImpl.copyFileSync(srcPath, outPath);
              exportedFiles[idx] = { type: "image", name: fileName, duration: durationSec };
              clipNameById.set(clip.id, fileName);
            } catch {
              // Skip unreadable image.
            }
          }
        }
      };
      if (includeMedia) {
        await Promise.all(Array.from({ length: workerCount }, () => runClipWorker()));
      }

      if (isCancelled()) {
        sendError(res, 499, "Export ZIP cancelled");
        return;
      }

      if (includeMedia && projectDir) {
        const srcThumbs = path.join(projectDir, "thumbnails");
        if (fsImpl.existsSync(srcThumbs) && !isSymlink(srcThumbs, fsImpl)) {
          try {
            for (const thumb of fsImpl.readdirSync(srcThumbs)) {
              const srcThumb = resolveContainedPath(path.join(srcThumbs, thumb), [srcThumbs], fsImpl);
              if (srcThumb && !isSymlink(srcThumb, fsImpl)) {
                fsImpl.copyFileSync(srcThumb, path.join(thumbsDir, path.basename(srcThumb)));
              }
            }
          } catch {
            // Ignore thumbnail copy errors.
          }
        }
      }

      const orientation =
        String(exportOptions.orientation || diskConfig?.orientation || (exportOptions.aspectRatio === "9:16" ? "vertical" : "horizontal"));
      const aspectRatio =
        String(exportOptions.aspectRatio || diskConfig?.aspectRatio || (orientation === "vertical" ? "9:16" : "16:9"));
      const resolution = String(exportOptions.resolution || diskConfig?.resolution || "1080p");
      const finalName = String(options.name || projectName || diskConfig?.name || "CatCut_Project");

      const exportedClips = rawClips.map((clip) => {
        const mappedName = clipNameById.get(clip.id);
        const encodedName = mappedName ? encodeURIComponent(mappedName) : "";
        if (clip.type === "video" || clip.type === "compound") {
          return {
            ...clip,
            url: encodedName ? `/videos/${encodedName}` : clip.url,
            originalUrl: encodedName ? `/videos/${encodedName}` : clip.originalUrl,
            mediaOffset: 0,
            originalDuration: clip.duration,
          };
        }
        if (clip.type === "audio") {
          return {
            ...clip,
            url: encodedName ? `/audio/${encodedName}` : clip.url,
            originalUrl: encodedName ? `/audio/${encodedName}` : clip.originalUrl,
            mediaOffset: 0,
            originalDuration: clip.duration,
          };
        }
        if (clip.type === "image") {
          return {
            ...clip,
            url: encodedName ? `/images/${encodedName}` : clip.url,
            originalUrl: encodedName ? `/images/${encodedName}` : clip.originalUrl,
          };
        }
        return { ...clip };
      });

      const exportedConfig = {
        id: projectId || `cc_${now()}`,
        name: finalName,
        createdAt: diskConfig?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        duration: totalTimelineDuration || diskConfig?.duration || 60,
        orientation,
        aspectRatio,
        resolution,
        exportOptions: {
          resolution,
          orientation,
          aspectRatio,
          fps: exportOptions.fps || (diskConfig?.exportOptions as Record<string, unknown> | undefined)?.fps || 30,
          format: exportOptions.format || (diskConfig?.exportOptions as Record<string, unknown> | undefined)?.format || "mp4",
        },
        overlayClips: exportedClips,
        segments: segments || diskConfig?.segments || [],
        mediaAssets:
          Array.isArray(projectMediaAssets) && projectMediaAssets.length > 0
            ? projectMediaAssets
            : diskConfig?.mediaAssets || [],
        videoFilter: videoFilter || diskConfig?.videoFilter || "none",
        brightness: brightness || diskConfig?.brightness || 100,
        contrast: contrast || diskConfig?.contrast || 100,
        saturation: saturation || diskConfig?.saturation || 100,
        isMagnetic: true,
        isSnapping: true,
        isLinkage: true,
        isProxyEnabled: true,
        importedMediaMode: diskConfig?.importedMediaMode || "stay",
      };

      fsImpl.writeFileSync(path.join(stagingDir, "project_config.json"), JSON.stringify(exportedConfig, null, 2), "utf8");
      const validFiles = exportedFiles.filter((f): f is Record<string, unknown> => Boolean(f));
      fsImpl.writeFileSync(
        path.join(stagingDir, "timeline_summary.json"),
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            totalMediaClips: validFiles.length,
            files: validFiles,
            orientation,
            aspectRatio,
          },
          null,
          2,
        ),
        "utf8",
      );

      for (const sub of ["videos", "audio", "images", "thumbnails"]) {
        const subDir = path.join(stagingDir, sub);
        if (fsImpl.existsSync(subDir) && fsImpl.readdirSync(subDir).length === 0) {
          fsImpl.rmdirSync(subDir);
        }
      }

      if (isCancelled()) {
        sendError(res, 499, "Export ZIP cancelled");
        return;
      }

      const safeZipPrefix = sanitizeSafeFileName(finalName) || "CatCut_Project";
      let zipName = `${safeZipPrefix}_timeline_${now()}.zip`;
      let inPublicDir = true;
      if (requestedExportTo) {
        const destination = resolveApprovedExportDestination(
          requestedExportTo,
          `${safeZipPrefix}_timeline_${now()}`,
          ".zip",
          deps.approvedExportDirs,
          deps.paths.publicDir,
          fsImpl,
          ZIP_EXPORT_EXTENSIONS,
        );
        zipName = destination.fileName;
        destZipPath = destination.finalPath;
        inPublicDir = Boolean(resolveContainedPath(destZipPath, [deps.paths.publicDir], fsImpl));
      } else {
        if (!fsImpl.existsSync(deps.paths.publicDir)) {
          fsImpl.mkdirSync(deps.paths.publicDir, { recursive: true });
        }
        destZipPath = resolveContainedPath(path.join(deps.paths.publicDir, zipName), [deps.paths.publicDir], fsImpl);
        if (!destZipPath) {
          throw new Error("Invalid ZIP destination path");
        }
      }

      const entries = collectStagingZipEntries(stagingDir, fsImpl);
      await writeStreamingStoreZip(entries, destZipPath, fsImpl);

      if (isCancelled()) {
        if (fsImpl.existsSync(destZipPath)) fsImpl.unlinkSync(destZipPath);
        sendError(res, 499, "Export ZIP cancelled");
        return;
      }

      res.json({
        status: "success",
        message: "Project ZIP archive exported successfully!",
        downloadUrl: inPublicDir ? `/public/${encodeURIComponent(zipName)}` : "",
        zipName,
        zipPath: destZipPath,
        savedPath: destZipPath,
        totalFiles: validFiles.length,
      });
    } catch (err) {
      if (isCancelled() || isCancelledError(err)) {
        if (destZipPath && fsImpl.existsSync(destZipPath)) {
          try {
            fsImpl.unlinkSync(destZipPath);
          } catch {
            // Best-effort cleanup of cancelled ZIP.
          }
        }
        if (!res.writableEnded) sendError(res, 499, "Export ZIP cancelled");
        return;
      }
      if (err instanceof HttpError) {
        if (!res.writableEnded) sendError(res, err.status, err.message);
        return;
      }
      if (!res.writableEnded) {
        sendError(res, 500, errorMessage(err, "Failed to export timeline ZIP"));
      }
    } finally {
      unwire();
      unpinStaging?.();
      job.complete();
      if (stagingDir && fsImpl.existsSync(stagingDir)) {
        try {
          fsImpl.rmSync(stagingDir, { recursive: true, force: true });
        } catch {
          // Best-effort staging cleanup.
        }
      }
    }
  });

  return router;
}
