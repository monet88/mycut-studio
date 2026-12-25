import type { spawn as nodeSpawn } from "node:child_process";
import nodeFs from "node:fs";
import nodeOs from "node:os";
import path from "node:path";
import express, { type Request, type Response, type Router } from "express";
import { resolveUiNextDir } from "../app/ui-serving";
import { errorMessage, HttpError, sendError } from "../core/errors";
import { resolveContainedPath, type BackendPaths } from "../core/paths";
import type { DirectLinkRegistry } from "../media/direct-links";
import type { MediaProbeService } from "../media/ffprobe";
import type { ProxyJobQueue } from "../media/proxy";
import type { MediaAssetLike } from "../media/url";
import type { ShellAdapter } from "../platform/adapters";
import { CPU_FAST_ENCODER, type EncoderSpec, type RuntimeService } from "../platform/runtime";
import { createCancelledError, spawnWithAbort } from "../platform/stt-runner";
import { resolveProjectMediaPath, verifyProjectOrDirectLinkPath } from "../projects/media-path";
import type { ProjectStore } from "../projects/store";
import type { ApprovedExportDirStore } from "./approved-dirs";
import type { ExportJobManager } from "./jobs";
import { ExportProfiler, type ExportReportStore, type ExportWarning } from "./runner";
import { buildGlSeamExtractFilter } from "./seam-filter";
import {
  buildAtempoFilters,
  normalizeBaseVisualTimeline,
  parallelMap,
  promoteTempFileAtomically,
  renderMaskMatte,
  renderOverlayClip,
  resolveApprovedExportDestination,
  resolveExportBitrate,
  resolveExportDimensions,
  splitCliFlags,
  trySmartRemux,
  type ApprovedExportDestination,
  type ExportClipInput,
  type NormalizedVisualClip,
  type VideoExportFsLike,
} from "./video-export-helpers";

export interface ExportVideoRouterDeps {
  paths: BackendPaths;
  runtime: RuntimeService;
  mediaProbe: MediaProbeService;
  directLinks: DirectLinkRegistry;
  approvedExportDirs: ApprovedExportDirStore;
  projectStore: ProjectStore;
  exportJobs: ExportJobManager;
  exportReports: ExportReportStore;
  proxyQueue: ProxyJobQueue;
  shellAdapter: ShellAdapter;
  fs?: VideoExportFsLike;
  now?: () => number;
  totalMemBytes?: number;
  freeMemBytes?: number;
  cpuCount?: number;
  spawnFn?: typeof nodeSpawn;
}

interface OverlayRenderItem {
  kind: "mov" | "video" | "tint" | "text_png";
  path: string;
  start: number;
  end: number;
  trackIndex: number;
  maskMattePath: string | null;
  blendMode?: string;
  mediaOffset?: number;
  sourceDur?: number;
  speed?: number;
  scale?: number;
  positionX?: number;
  positionY?: number;
  opacity?: number;
  posScale?: number;
  isStickerLoop?: boolean;
  loopDuration?: number;
  bandX?: number;
  bandY?: number;
}

function isCancelledError(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === "object" &&
      (("isCancelled" in err && (err as { isCancelled?: unknown }).isCancelled) ||
        (err as { name?: unknown }).name === "AbortError"),
  );
}

function clampSpeed(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.max(0.05, Math.min(100, n)) : 1;
}

function clampNonNegative(raw: unknown, max = 86_400): number {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.min(max, n) : 0;
}

function normalizeTrackFlagSet(raw: unknown): Set<string> {
  const out = new Set<string>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (item !== undefined && item !== null) out.add(String(item));
    }
  } else if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (v) out.add(String(k));
    }
  }
  return out;
}

function buildAudioClipFilterChain(clip: ExportClipInput, isReversedSource: boolean): string {
  const speed = clampSpeed(clip.speed);
  const rawVol = Number(clip.volume);
  const volume = clip.volume !== undefined && Number.isFinite(rawVol) && rawVol >= 0 ? Math.min(10, rawVol) : 1;
  const rawDur = Number(clip.duration);
  const duration = Number.isFinite(rawDur) && rawDur > 0 ? Math.max(0.01, rawDur) : 0.01;
  const filters: string[] = [];
  if (clip.isReversed && !isReversedSource) filters.push("areverse");
  filters.push(...buildAtempoFilters(speed));
  filters.push(`volume=${volume}`);
  const fadeIn = Math.min(duration, clampNonNegative(clip.fadeIn));
  if (fadeIn > 0) filters.push(`afade=t=in:ss=0:d=${fadeIn.toFixed(3)}`);
  // atempo runs before afade, so the stream length is already timeline duration.
  const fadeOut = Math.min(Math.max(0, duration - fadeIn), clampNonNegative(clip.fadeOut));
  if (fadeOut > 0) {
    const startOut = Math.max(0, duration - fadeOut);
    filters.push(`afade=t=out:st=${startOut.toFixed(3)}:d=${fadeOut.toFixed(3)}`);
  }
  filters.push("alimiter=limit=0.95");
  return filters.join(",");
}

function resolveOnDiskStickerPath(
  clip: ExportClipInput,
  paths: BackendPaths,
  fsImpl: VideoExportFsLike,
): string | null {
  const candidates = [clip.localUrl, clip.url, clip.originalUrl, clip.imageUrl];
  for (const raw of candidates) {
    if (typeof raw !== "string") continue;
    const clean = raw.trim().split(/[?#]/, 1)[0] ?? "";
    if (!clean) continue;
    if (clean.startsWith("/v2-assets/")) {
      let rel: string;
      try {
        rel = decodeURIComponent(clean.slice("/v2-assets/".length));
      } catch {
        continue;
      }
      if (!rel || rel.includes("\0") || rel.includes("..") || rel.includes("\\")) continue;
      const distDir = paths.activeDistDir();
      if (!distDir) continue;
      const uiNextDir = resolveUiNextDir(distDir, fsImpl);
      const bases = [
        ...(uiNextDir ? [path.join(uiNextDir, "v2-assets")] : []),
        path.join(distDir, "v2-assets"),
      ];
      for (const base of bases) {
        const assetPath = resolveContainedPath(path.join(base, rel), [base], fsImpl);
        if (!assetPath || !fsImpl.existsSync(assetPath)) continue;
        // Materialize into cacheDir/stickers so FFmpeg can read .asar assets and media containment allows it.
        const stickersCacheDir = path.join(paths.cacheDir, "stickers");
        const cachedPath = resolveContainedPath(path.join(stickersCacheDir, rel), [stickersCacheDir], fsImpl);
        if (!cachedPath) continue;
        if (!fsImpl.existsSync(cachedPath)) {
          try {
            const bytes = fsImpl.readFileSync(assetPath);
            fsImpl.mkdirSync(path.dirname(cachedPath), { recursive: true });
            const tmpPath = `${cachedPath}.tmp_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            fsImpl.writeFileSync(tmpPath, bytes);
            fsImpl.renameSync(tmpPath, cachedPath);
          } catch {
            continue;
          }
        }
        return cachedPath;
      }
    } else if (clean.startsWith("/public/stickers/")) {
      const rel = clean.slice("/public/".length);
      if (!rel || rel.includes("..") || rel.includes("\\")) continue;
      const resolved = resolveContainedPath(path.join(paths.publicDir, rel), [paths.publicDir], fsImpl);
      if (resolved && fsImpl.existsSync(resolved)) {
        return resolved;
      }
    }
  }
  return null;
}

function normalizeStickerClipForExport(
  c: ExportClipInput,
  stickerPath: string,
  isVideo: boolean,
  dims: { width: number; height: number },
): ExportClipInput {
  const aspect = dims.width / Math.max(1, dims.height);
  const ratioFactor =
    aspect >= 1.55
      ? 1
      : aspect <= 0.48
        ? 0.68
        : aspect <= 0.6
          ? 0.68 + ((aspect - 0.48) / 0.12) * 0.04
          : 0.72 + ((aspect - 0.6) / 0.95) * 0.28;
  const normScale = (280 * ratioFactor) / (dims.height > dims.width ? 1920 : 1080);
  const s = Number(c.scale ?? 100);
  const sx = c.uniformScale !== false ? s : Number(c.scaleX ?? s);
  const sy = c.uniformScale !== false ? s : Number(c.scaleY ?? s);
  return {
    ...c,
    type: isVideo ? "video" : "image",
    isStickerClip: true,
    isStickerLoop: isVideo,
    url: stickerPath,
    originalUrl: stickerPath,
    localUrl: stickerPath,
    scale: s * normScale,
    scaleX: sx * normScale,
    scaleY: sy * normScale,
  };
}

function resolveClipMedia(
  clip: ExportClipInput,
  ctx: {
    projectId: string;
    projectDir: string | null;
    mediaAssets: MediaAssetLike[];
    deps: ExportVideoRouterDeps;
    fsImpl: VideoExportFsLike;
  },
): string | null {
  const rawUrl = String(clip.localUrl || clip.url || clip.originalUrl || clip.filePath || "");
  if (ctx.projectDir && rawUrl) {
    try {
      const resolved = resolveProjectMediaPath({
        projectId: ctx.projectId,
        projectDir: ctx.projectDir,
        rawUrl,
        assetId: clip.assetId ? String(clip.assetId) : undefined,
        mediaAssets: ctx.mediaAssets,
        resolveProjectDir: (id) => ctx.deps.projectStore.findExistingProjectDir(id),
        paths: ctx.deps.paths,
        directLinks: ctx.deps.directLinks,
        approvedExportDirs: ctx.deps.approvedExportDirs,
        fs: ctx.fsImpl,
      });
      if (resolved) return resolved;
    } catch (err) {
      if (err instanceof HttpError) throw err;
      // Fall through to direct path verification.
    }
  }
  const directCandidates = [clip.filePath, clip.localUrl, clip.url, clip.originalUrl]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0 && !v.startsWith("http"));
  for (const candidate of directCandidates) {
    const verified = verifyProjectOrDirectLinkPath(
      candidate,
      ctx.projectDir,
      {
        paths: ctx.deps.paths,
        directLinks: ctx.deps.directLinks,
        approvedExportDirs: ctx.deps.approvedExportDirs,
      },
      ctx.fsImpl,
    );
    if (verified) return verified;
  }
  return null;
}

export function createExportVideoRouter(deps: ExportVideoRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const now = deps.now ?? Date.now;
  const jsonParser = express.json({ limit: "50mb" });
  const urlencodedParser = express.urlencoded({ extended: true, limit: "50mb" });

  router.post("/api/export-video", jsonParser, urlencodedParser, async (req: Request, res: Response) => {
    req.setTimeout(0);
    res.setTimeout(0);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const projectId = body.projectId ? String(body.projectId) : "";
    const jobId = body.jobId ? String(body.jobId) : projectId || `export_${now()}`;
    const options = (body.options && typeof body.options === "object" ? body.options : {}) as Record<string, unknown>;

    const format = String(options.format || "mp4").toLowerCase();
    const isAudioOnly =
      (options.exportAudio === true && !options.exportVideo) || format === "mp3" || format === "wav";
    const audioFormat = String(options.audioFormat || format || "mp3").toLowerCase() === "wav" ? "wav" : "mp3";
    const targetFormat = isAudioOnly ? audioFormat : format === "webm" ? "webm" : "mp4";

    let destination: ApprovedExportDestination;
    try {
      const rawName =
        typeof options.name === "string" && options.name.trim()
          ? options.name
          : typeof (options as { fileName?: unknown }).fileName === "string" &&
              (options as { fileName?: string }).fileName?.trim()
            ? (options as { fileName?: string }).fileName
            : undefined;
      destination = resolveApprovedExportDestination(
        options.exportTo,
        rawName,
        targetFormat,
        deps.approvedExportDirs,
        deps.paths.downloadDir,
        fsImpl,
      );
    } catch (err) {
      if (err instanceof HttpError) {
        sendError(res, err.status, err.message);
        return;
      }
      sendError(res, 400, errorMessage(err, "Invalid export destination"));
      return;
    }

    const rawOverlays = Array.isArray(body.overlayClips) ? (body.overlayClips as ExportClipInput[]) : [];
    const rawSegments = Array.isArray(body.segments) ? (body.segments as ExportClipInput[]) : [];
    const preRenderedAnimClips =
      body.preRenderedAnimClips && typeof body.preRenderedAnimClips === "object"
        ? (body.preRenderedAnimClips as Record<string, string>)
        : {};
    const stickerMediaMap =
      body.stickerMediaMap && typeof body.stickerMediaMap === "object"
        ? (body.stickerMediaMap as Record<string, { path?: string; isVideo?: boolean }>)
        : {};

    const dims = resolveExportDimensions(
      String(options.resolution || "1080P"),
      String(options.aspectRatio || (options.orientation === "vertical" ? "9:16" : "16:9")),
      String(options.orientation || "horizontal"),
    );

    const projectDir = projectId ? deps.projectStore.findExistingProjectDir(projectId) : null;
    const allowedArtifactRoots = [
      deps.paths.cacheDir,
      deps.paths.jobsDir,
      ...(projectDir ? [projectDir] : []),
    ];

    let allClips: ExportClipInput[] = [];
    const hasVisualOverlays = rawOverlays.some(
      (c) => !c.disabled && (c.type === "video" || c.type === "image" || c.type === "compound"),
    );
    if (rawOverlays.length > 0) {
      allClips = rawOverlays
        .filter((c) => !c.disabled && (Number(c.duration) || 0) > 0)
        .map((c) => {
          const preAnim = c.id ? preRenderedAnimClips[String(c.id)] : undefined;
          const safePreAnim =
            typeof preAnim === "string" && preAnim.trim()
              ? resolveContainedPath(preAnim, allowedArtifactRoots, fsImpl)
              : null;
          if (safePreAnim && fsImpl.existsSync(safePreAnim)) {
            return {
              ...c,
              type: "video",
              isFreeze: false,
              isPreRenderedAnim: true,
              assetId: undefined,
              url: safePreAnim,
              originalUrl: safePreAnim,
              localUrl: safePreAnim,
              mediaOffset: 0,
              speed: 1,
              scale: 100,
              scaleX: 100,
              scaleY: 100,
              positionX: 0,
              positionY: 0,
              rotate: 0,
              mirror: false,
              isMirrored: false,
              cropEnabled: false,
              canvasEnabled: false,
              adjustEnabled: false,
            };
          }
          const sticker = c.id ? stickerMediaMap[String(c.id)] : undefined;
          if (c.type === "sticker") {
            if (sticker?.path) {
              return normalizeStickerClipForExport(c, sticker.path, Boolean(sticker.isVideo), dims);
            }
            const fallbackPath = resolveOnDiskStickerPath(c, deps.paths, fsImpl);
            if (fallbackPath) {
              return normalizeStickerClipForExport(c, fallbackPath, false, dims);
            }
          }
          return c;
        });
    }
    if (rawSegments.length > 0 && !hasVisualOverlays) {
      let cursor = 0;
      const segClips: ExportClipInput[] = rawSegments.map((seg, idx) => {
        const dur =
          seg.matched_end !== undefined && seg.matched_start !== undefined
            ? Number(seg.matched_end) - Number(seg.matched_start)
            : Number(seg.target_duration) || Number(seg.duration) || 2.5;
        const item: ExportClipInput = {
          ...seg,
          id: `seg_${idx}`,
          name: String(seg.short_title || `Clip ${idx + 1}`),
          type: "video",
          assetId: seg.matched_video_id ? String(seg.matched_video_id) : undefined,
          timelineStart: cursor,
          duration: dur,
          mediaOffset: Number(seg.matched_start) || 0,
          trackIndex: 1,
          volume: seg.volume !== undefined ? Number(seg.volume) : 1,
          fadeIn: Number(seg.fadeIn) || 0,
          fadeOut: Number(seg.fadeOut) || 0,
          speed: Number(seg.speed) || 1,
          url: (seg.matched_video_url || seg.url) as string | undefined,
        };
        cursor += dur;
        return item;
      });
      allClips = [...segClips, ...allClips];
    }

    if (allClips.length === 0) {
      sendError(res, 400, "No active clips to export on timeline");
      return;
    }

    const abortController = new AbortController();
    const warnings: ExportWarning[] = [];
    const jobDir = path.join(deps.paths.jobsDir, `job_${now()}_${Math.random().toString(36).slice(2, 6)}`);
    const sanitizedJobId = jobId.replace(/[^a-zA-Z0-9_-]/g, "_");
    const seamJobDir = sanitizedJobId ? path.join(deps.paths.jobsDir, "gl_seams", sanitizedJobId) : null;

    const releaseJobPin = deps.exportJobs.pinDir(jobDir);
    const releaseSeamPin = seamJobDir ? deps.exportJobs.pinDir(seamJobDir) : null;
    const registeredJob = deps.exportJobs.registerJob(jobId, {
      aliases: projectId && projectId !== jobId ? [projectId] : [],
      onCancel: () => abortController.abort(),
    });
    const profiler = new ExportProfiler(jobId, projectId, { reportStore: deps.exportReports });

    const addWarning = (warning: ExportWarning) => {
      if (!warnings.some((w) => w.code === warning.code && w.message === warning.message)) {
        warnings.push(warning);
      }
      profiler.addWarning(warning);
      deps.exportJobs.addWarning(jobId, warning);
    };

    const onResClose = () => {
      if (!res.writableFinished && !abortController.signal.aborted) {
        deps.exportJobs.cancelJobs({ jobId, projectId: projectId || undefined });
        abortController.abort();
      }
    };
    res.on("close", onResClose);

    const runFfmpegCmd = async (args: string[], timeoutMs: number): Promise<void> => {
      if (abortController.signal.aborted) throw createCancelledError();
      await spawnWithAbort(deps.runtime.getFFmpegBin(), args, {
        env: deps.runtime.getSpawnEnv(),
        timeoutMs,
        signal: abortController.signal,
        spawnFn: deps.spawnFn,
      });
    };

    const cleanupJobDirs = () => {
      try {
        if (fsImpl.existsSync(jobDir)) {
          fsImpl.rmSync(jobDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
        }
      } catch {
        // Best-effort temp cleanup.
      }
    };

    let stagedTempOutput: string | null = null;
    let proxyPaused = false;

    try {
      deps.proxyQueue.pauseForExport();
      proxyPaused = true;
      deps.exportJobs.updateProgress(jobId, 1, "Preparing export...", true);
      fsImpl.mkdirSync(jobDir, { recursive: true });

      const mediaAssets = Array.isArray(body.projectMediaAssets)
        ? (body.projectMediaAssets as MediaAssetLike[])
        : [];
      const mutedTracksSet = normalizeTrackFlagSet(body.mutedTracks);
      const hiddenTracksSet = normalizeTrackFlagSet(body.hiddenTracks);
      const mutedTrackMap = Object.fromEntries(Array.from(mutedTracksSet, (k) => [k, true]));
      const hiddenTrackMap = Object.fromEntries(Array.from(hiddenTracksSet, (k) => [k, true]));

      const resolveMedia = (clip: ExportClipInput) =>
        resolveClipMedia(clip, { projectId, projectDir, mediaAssets, deps, fsImpl });

      const totalMemGb = (deps.totalMemBytes ?? nodeOs.totalmem()) / (1024 * 1024 * 1024);
      const freeMemGb = (deps.freeMemBytes ?? nodeOs.freemem()) / (1024 * 1024 * 1024);
      const isLowRam = totalMemGb <= 6.5 || freeMemGb < 1.8;
      const cpuCores = deps.cpuCount ?? (nodeOs.cpus().length || 4);

      stagedTempOutput = path.join(
        destination.parentDir,
        `.catcut_export_${jobId.replace(/[^a-zA-Z0-9_-]/g, "_")}_${now()}.${targetFormat}`,
      );

      // Audio-only export branch (MP3 320k / WAV pcm_s16le)
      if (isAudioOnly) {
        const audioOnlyClips = allClips.filter(
          (c) =>
            c.type === "audio" &&
            !mutedTracksSet.has(String(c.trackIndex ?? 3)) &&
            !c.disabled &&
            (c.volume === undefined || Number(c.volume) > 1e-4) &&
            (Number(c.duration) || 0) > 0,
        );
        const videoAudioClips = allClips.filter(
          (c) =>
            c.type === "video" &&
            !mutedTracksSet.has(String(c.trackIndex ?? 1)) &&
            !c.disabled &&
            !c.audioExtracted &&
            (c.volume === undefined || Number(c.volume) > 1e-4) &&
            (Number(c.duration) || 0) > 0,
        );
        const audible = [...audioOnlyClips, ...videoAudioClips];
        if (audible.length === 0) {
          sendError(res, 500, "No audible media found to export");
          return;
        }
        const codecArgs = audioFormat === "wav" ? ["-c:a", "pcm_s16le"] : ["-c:a", "libmp3lame", "-b:a", "320k"];

        if (audible.length === 1 && (Number(audible[0]!.timelineStart) || 0) === 0) {
          const clip = audible[0]!;
          const srcPath = resolveMedia(clip);
          if (!srcPath) {
            sendError(res, 500, "No media source found to export");
            return;
          }
          const speed = clampSpeed(clip.speed);
          const dur = Math.max(0.01, Number(clip.duration) || 0.01);
          const af = buildAudioClipFilterChain(clip, srcPath.includes("reversed_"));
          deps.exportJobs.updateProgress(jobId, 50, "Rendering single audio clip...");
          await runFfmpegCmd(
            [
              "-y",
              "-ss",
              clampNonNegative(clip.mediaOffset).toFixed(3),
              "-t",
              (dur * speed).toFixed(3),
              "-i",
              srcPath,
              "-vn",
              "-af",
              af,
              ...codecArgs,
              "-ar",
              "44100",
              "-ac",
              "2",
              stagedTempOutput,
            ],
            Math.max(120_000, Math.round(dur * 4_000)),
          );
        } else {
          deps.exportJobs.updateProgress(jobId, 25, "Extracting audio tracks...");
          const extracted = (
            await parallelMap(
              audible,
              async (clip, idx) => {
                const srcPath = resolveMedia(clip);
                if (!srcPath) {
                  addWarning({
                    code: "AUDIO_CLIP_SKIPPED",
                    message: `Audio clip "${String(clip.name || clip.id || idx)}" skipped: source media not found.`,
                  });
                  return null;
                }
                const wavPath = path.join(jobDir, `audioonly_${idx}.wav`);
                const speed = clampSpeed(clip.speed);
                const dur = Math.max(0.01, Number(clip.duration) || 0.01);
                const af = buildAudioClipFilterChain(clip, srcPath.includes("reversed_"));
                try {
                  await runFfmpegCmd(
                    [
                      "-y",
                      "-ss",
                      clampNonNegative(clip.mediaOffset).toFixed(3),
                      "-t",
                      (dur * speed).toFixed(3),
                      "-i",
                      srcPath,
                      "-vn",
                      "-af",
                      af,
                      "-ar",
                      "44100",
                      "-ac",
                      "2",
                      wavPath,
                    ],
                    Math.max(120_000, Math.round(dur * 4_000)),
                  );
                  if (fsImpl.existsSync(wavPath) && fsImpl.statSync(wavPath).size > 100) {
                    return { path: wavPath, timelineStart: Number(clip.timelineStart) || 0 };
                  }
                } catch (err) {
                  if (isCancelledError(err)) throw err;
                  addWarning({
                    code: "AUDIO_CLIP_FAILED",
                    message: `Audio clip "${String(clip.name || clip.id || idx)}" failed to render: ${errorMessage(err, "unknown error")}`,
                  });
                }
                return null;
              },
              isLowRam ? 1 : Math.min(4, cpuCores),
            )
          ).filter((item): item is { path: string; timelineStart: number } => Boolean(item));

          if (extracted.length === 0) {
            sendError(res, 500, "Failed to render audio clips");
            return;
          }

          deps.exportJobs.updateProgress(jobId, 75, "Mixing master audio tracks...");
          const inputArgs: string[] = [];
          const filterParts: string[] = [];
          const labels: string[] = [];
          extracted.forEach((item, idx) => {
            inputArgs.push("-i", item.path);
            const delayMs = Math.max(0, Math.round(item.timelineStart * 1000));
            filterParts.push(
              `[${idx}:a]adelay=${delayMs}|${delayMs},aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo[a${idx}]`,
            );
            labels.push(`[a${idx}]`);
          });
          const filterGraph =
            extracted.length > 1
              ? `${filterParts.join("; ")}; ${labels.join("")}amix=inputs=${extracted.length}:duration=longest:dropout_transition=0:normalize=0[aout]`
              : `${filterParts.join("; ")}; [a0]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo[aout]`;

          await runFfmpegCmd(
            [
              "-y",
              ...inputArgs,
              "-filter_complex",
              filterGraph,
              "-map",
              "[aout]",
              ...codecArgs,
              "-ar",
              "44100",
              "-ac",
              "2",
              "-map_metadata",
              "-1",
              stagedTempOutput,
            ],
            180_000,
          );
        }

        if (abortController.signal.aborted) throw createCancelledError();
        const savedPath = promoteTempFileAtomically(stagedTempOutput, destination, fsImpl);
        stagedTempOutput = null;
        if (!options.skipOpenFolder) {
          deps.shellAdapter.showItemInFolder(savedPath);
        }
        deps.exportJobs.updateProgress(jobId, 100, "Audio export completed!");
        res.json({
          status: "success",
          downloadUrl: `/public/${encodeURIComponent(destination.fileName)}`,
          savedPath,
          details: { format: audioFormat, type: "audio" },
          ...(warnings.length > 0 ? { warnings } : {}),
        });
        return;
      }

      // Video export pipeline
      const fps = Number(options.fps) || (options.frameRate ? Number.parseInt(String(options.frameRate), 10) : 30) || 30;
      const rawCustomBitrate = options.customBitrateKbps ?? options.bitrateKbps;
      const effectiveBitratePreset =
        options.bitrate !== undefined && String(options.bitrate).trim() !== ""
          ? String(options.bitrate)
          : rawCustomBitrate !== undefined && rawCustomBitrate !== null && String(rawCustomBitrate).trim() !== ""
            ? "custom"
            : "Recommended";
      const { bitrateK, maxrateK, bufsizeK } = resolveExportBitrate(
        String(options.resolution || "1080P"),
        effectiveBitratePreset,
        rawCustomBitrate,
      );

      let encoder: EncoderSpec = await deps.runtime.getBestFastEncoder();
      if (encoder.isGpu && (dims.width > 4096 || dims.height > 4096)) {
        encoder = CPU_FAST_ENCODER;
      }
      const workerCount = isLowRam ? 1 : encoder.isGpu ? 2 : Math.min(6, Math.max(2, cpuCores));

      const visualCandidates = allClips.filter(
        (c) =>
          (c.type === "video" || c.type === "image" || c.type === "compound") &&
          !hiddenTracksSet.has(String(c.trackIndex ?? 1)) &&
          !c.disabled &&
          (Number(c.duration) || 0) > 0,
      );
      const baseTrackCandidates = visualCandidates.filter(
        (c) =>
          !c.isStickerClip &&
          (c.type === "video" || (c.type === "image" && !(Array.isArray(c.keyframes) && c.keyframes.length > 0))),
      );
      const minBaseTrack =
        baseTrackCandidates.length > 0 ? Math.min(...baseTrackCandidates.map((c) => Number(c.trackIndex) || 1)) : 1;

      const isOverlayClip = (c: ExportClipInput): boolean => {
        const track = Number(c.trackIndex) || 1;
        const hasKf = Array.isArray(c.keyframes) && c.keyframes.length > 0;
        return Boolean(c.isStickerClip || (c.type === "image" && hasKf) || track > minBaseTrack);
      };

      const baseRaw = visualCandidates.filter((c) => !isOverlayClip(c));
      const overlayRaw = visualCandidates.filter((c) => isOverlayClip(c));
      const totalDurationSec = Math.max(
        0.1,
        ...allClips.map((c) => (Number(c.timelineStart) || 0) + (Number(c.duration) || 0)),
      );

      const visualClips: NormalizedVisualClip[] = normalizeBaseVisualTimeline(baseRaw, totalDurationSec, fps);
      const textClips = allClips.filter(
        (c) =>
          (c.type === "text" || c.type === "caption" || c.isCaption) && (c.textContent || c.name || c.caption),
      );
      const audioClips = allClips.filter((c) => c.type === "audio");
      const effectClips = rawOverlays.filter(
        (c) =>
          (c.type === "effect" || c.type === "filter") &&
          !hiddenTracksSet.has(String(c.trackIndex ?? 1)) &&
          !c.disabled &&
          c.enabled !== false &&
          (c.filterId || c.effectId),
      );

      profiler.setVideoSpecs({
        durationSec: totalDurationSec,
        fps,
        resolution: `${dims.width}x${dims.height}`,
        bitrate: `${bitrateK}k`,
        encoder: encoder.name,
        isGpu: encoder.isGpu,
      });

      const isWebm = targetFormat === "webm";
      const mp4StagePath = isWebm ? path.join(jobDir, "webm_stage.mp4") : stagedTempOutput;

      // Smart Remux Passthrough Gate (TG)
      const hasTransitions = visualClips.some(
        (c, idx) => idx < visualClips.length - 1 && Boolean(c.outTransition?.transitionId),
      );
      const filterTintOverlays = Array.isArray(body.filterTintOverlays)
        ? (body.filterTintOverlays as Array<Record<string, unknown>>)
        : [];
      const remuxResult = await trySmartRemux({
        visualClips,
        overlayClips: overlayRaw,
        textClips,
        audioClips,
        timelineEffectClips: effectClips,
        mutedTracks: mutedTrackMap,
        hiddenTracks: hiddenTrackMap,
        hasTransitions,
        options: { ...options, bitrate: effectiveBitratePreset },
        targetWidth: dims.width,
        targetHeight: dims.height,
        targetFps: fps,
        targetTotalDuration: totalDurationSec,
        maxrateK,
        outputPath: mp4StagePath,
        resolveMediaSource: resolveMedia,
        mediaProbe: deps.mediaProbe,
        runtime: deps.runtime,
        signal: abortController.signal,
        fsImpl,
        spawnFn: deps.spawnFn,
      });

      if (remuxResult.ok && !isWebm) {
        if (abortController.signal.aborted) throw createCancelledError();
        const report = profiler.generateReport();
        const savedPath = promoteTempFileAtomically(stagedTempOutput, destination, fsImpl);
        stagedTempOutput = null;
        if (!options.skipOpenFolder) {
          deps.shellAdapter.showItemInFolder(savedPath);
        }
        deps.exportJobs.updateProgress(jobId, 100, "Timeline exported instantly via Smart Remux!");
        res.json({
          status: "success",
          message: "Timeline exported instantly via Smart Remux (Zero-Encode Passthrough)!",
          downloadUrl: `/public/${encodeURIComponent(destination.fileName)}`,
          savedPath,
          details: {
            width: dims.width,
            height: dims.height,
            fps,
            format: targetFormat,
            resolution: options.resolution,
            totalClips: 1,
            bitrate: `${bitrateK}kbps`,
            encoder: "Direct Stream Copy (Smart Remux)",
            hardwareAccelerated: false,
            passthrough: true,
            perfReport: report,
          },
          ...(warnings.length > 0 ? { warnings } : {}),
        });
        return;
      }

      // Audio premix (runs alongside or before final assembly)
      profiler.startStage("audio_premix");
      const masterAudioPath = path.join(jobDir, "master_audio.m4a");
      const audibleBaseVideo = [...visualClips, ...overlayRaw].filter(
        (c) =>
          c.type === "video" &&
          !c.isStickerLoop &&
          c.audioExtracted !== true &&
          !mutedTracksSet.has(String(c.trackIndex ?? 1)) &&
          (c.volume === undefined || Number(c.volume) > 1e-4),
      );
      const audibleTrackClips = audioClips.filter(
        (c) => !mutedTracksSet.has(String(c.trackIndex ?? 3)) && (c.volume === undefined || Number(c.volume) > 1e-4),
      );

      const audioItems: Array<{ path: string; timelineStart: number }> = [];
      for (let i = 0; i < audibleBaseVideo.length; i += 1) {
        const c = audibleBaseVideo[i]!;
        const src = resolveMedia(c);
        if (!src) {
          addWarning({
            code: "AUDIO_CLIP_SKIPPED",
            message: `Video audio clip "${String(c.name || c.id || i)}" skipped: source media not found.`,
          });
          continue;
        }
        const hasAudio = await deps.mediaProbe.probeAudio(src).catch(() => null);
        if (!hasAudio) continue;
        const outWav = path.join(jobDir, `vaudio_${i}.wav`);
        const speed = Math.max(0.05, Number(c.speed) || 1);
        const dur = Math.max(0.01, Number(c.duration) || 0.01);
        await runFfmpegCmd(
          [
            "-y",
            "-ss",
            String(Number(c.mediaOffset) || 0),
            "-t",
            (dur * speed).toFixed(3),
            "-i",
            src,
            "-vn",
            "-af",
            buildAudioClipFilterChain(c, src.includes("reversed_")),
            "-ar",
            "44100",
            "-ac",
            "2",
            outWav,
          ],
          Math.max(120_000, Math.round(dur * 4_000)),
        );
        if (fsImpl.existsSync(outWav) && fsImpl.statSync(outWav).size > 100) {
          audioItems.push({ path: outWav, timelineStart: Number(c.timelineStart) || 0 });
        }
      }
      for (let i = 0; i < audibleTrackClips.length; i += 1) {
        const c = audibleTrackClips[i]!;
        const src = resolveMedia(c);
        if (!src) {
          addWarning({
            code: "AUDIO_CLIP_SKIPPED",
            message: `Audio clip "${String(c.name || c.id || i)}" skipped: source media not found.`,
          });
          continue;
        }
        const outWav = path.join(jobDir, `aaudio_${i}.wav`);
        const speed = Math.max(0.05, Number(c.speed) || 1);
        const dur = Math.max(0.01, Number(c.duration) || 0.01);
        await runFfmpegCmd(
          [
            "-y",
            "-ss",
            String(Number(c.mediaOffset) || 0),
            "-t",
            (dur * speed).toFixed(3),
            "-i",
            src,
            "-vn",
            "-af",
            buildAudioClipFilterChain(c, src.includes("reversed_")),
            "-ar",
            "44100",
            "-ac",
            "2",
            outWav,
          ],
          Math.max(120_000, Math.round(dur * 4_000)),
        );
        if (fsImpl.existsSync(outWav) && fsImpl.statSync(outWav).size > 100) {
          audioItems.push({ path: outWav, timelineStart: Number(c.timelineStart) || 0 });
        }
      }

      if (audioItems.length > 0) {
        const aInputs: string[] = [];
        const aFilters: string[] = [];
        const aLabels: string[] = [];
        audioItems.forEach((item, idx) => {
          aInputs.push("-i", item.path);
          const delayMs = Math.max(0, Math.round(item.timelineStart * 1000));
          aFilters.push(
            `[${idx}:a]adelay=${delayMs}|${delayMs},aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo[a${idx}]`,
          );
          aLabels.push(`[a${idx}]`);
        });
        const aGraph =
          audioItems.length > 1
            ? `${aFilters.join(";\n")};\n${aLabels.join("")}amix=inputs=${audioItems.length}:duration=longest:dropout_transition=0:normalize=0[aout]`
            : `${aFilters.join(";\n")};\n[a0]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo[aout]`;
        const aFilterFile = path.join(jobDir, "audio_filter.txt");
        fsImpl.writeFileSync(aFilterFile, aGraph, "utf8");
        await runFfmpegCmd(
          [
            "-y",
            ...aInputs,
            "-filter_complex_script",
            aFilterFile,
            "-map",
            "[aout]",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-ar",
            "44100",
            "-ac",
            "2",
            masterAudioPath,
          ],
          Math.max(180_000, Math.round(totalDurationSec * 4_000)),
        );
      } else {
        await runFfmpegCmd(
          [
            "-y",
            "-f",
            "lavfi",
            "-t",
            totalDurationSec.toFixed(3),
            "-i",
            "anullsrc=channel_layout=stereo:sample_rate=44100",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            masterAudioPath,
          ],
          60_000,
        );
      }
      profiler.endStage("audio_premix");

      // Render base visual clips (with GPU -> CPU fallback & ADR 0008 mask matte fallback)
      profiler.startStage("visual_clips");
      deps.exportJobs.updateProgress(jobId, 15, "Rendering visual clips...");

      const renderedClipPaths = (
        await parallelMap(
          visualClips,
          async (clip, idx) => {
            const outPath = path.join(jobDir, `vclip_${idx}.mp4`);
            const dur = Math.max(0.08, clip.duration);
            const timeoutMs = Math.max(180_000, Math.round(dur * 8_000));

            const encodeWithEncoder = async (enc: EncoderSpec, isCpuFallback: boolean): Promise<void> => {
              const colorFlags = splitCliFlags(enc.clipFlags);
              if (clip.isGap) {
                await runFfmpegCmd(
                  [
                    "-y",
                    "-f",
                    "lavfi",
                    "-t",
                    dur.toFixed(3),
                    "-i",
                    `color=c=black:s=${dims.width}x${dims.height}:r=${fps}`,
                    ...(isCpuFallback && isLowRam ? ["-threads", "2"] : []),
                    ...colorFlags,
                    "-an",
                    outPath,
                  ],
                  timeoutMs,
                );
                return;
              }

              const srcPath = resolveMedia(clip);
              if (!srcPath) {
                addWarning({
                  code: "CLIP_MEDIA_MISSING",
                  message: `Visual clip "${clip.name}" replaced with black gap: source media not found.`,
                });
                await runFfmpegCmd(
                  [
                    "-y",
                    "-f",
                    "lavfi",
                    "-t",
                    dur.toFixed(3),
                    "-i",
                    `color=c=black:s=${dims.width}x${dims.height}:r=${fps}`,
                    ...colorFlags,
                    "-an",
                    outPath,
                  ],
                  timeoutMs,
                );
                return;
              }

              const isImg = clip.type === "image";
              const srcMeta = !isImg ? deps.mediaProbe.probeVideoSync(srcPath) : null;
              const { filterStr } = buildGlSeamExtractFilter({
                srcMeta,
                isImg,
                style: clip,
                safeW: dims.width,
                safeH: dims.height,
                safeFps: fps,
                headPadSec: 0,
                safeDur: dur,
              });

              const mattePath = await renderMaskMatte({
                clip,
                tag: `base_${idx}`,
                jobDir,
                width: dims.width,
                height: dims.height,
                paths: deps.paths,
                runtime: deps.runtime,
                signal: abortController.signal,
                fsImpl,
                spawnFn: deps.spawnFn,
                onWarning: addWarning,
              });

              let fullFilter = filterStr.includes("[vout]") ? filterStr : `[0:v]${filterStr},format=yuv420p[vout]`;
              const extraInputs: string[] = [];
              if (mattePath) {
                extraInputs.push("-framerate", String(fps), "-loop", "1", "-t", dur.toFixed(3), "-i", mattePath);
                fullFilter =
                  `${fullFilter.trim().replace(/\[vout\]\s*$/, "[pre_mask]")};` +
                  `color=c=black:s=${dims.width}x${dims.height}:r=${fps}:d=${dur.toFixed(3)}[mblk];` +
                  `[pre_mask]format=yuva420p[mrgb];[1:v]format=gray[mgray];` +
                  `[mrgb][mgray]alphamerge=shortest=1[mmasked];` +
                  `[mblk][mmasked]overlay=0:0:format=yuv420:shortest=1,setsar=1,format=yuv420p[vout]`;
              }

              const speed = Math.max(0.05, Number(clip.speed) || 1);
              const inputArgs = isImg
                ? ["-loop", "1", "-t", dur.toFixed(3), "-i", srcPath]
                : ["-ss", (Number(clip.mediaOffset) || 0).toFixed(3), "-t", (dur * speed).toFixed(3), "-i", srcPath];

              await runFfmpegCmd(
                [
                  "-y",
                  ...inputArgs,
                  ...extraInputs,
                  "-filter_complex",
                  fullFilter,
                  "-map",
                  "[vout]",
                  ...(isCpuFallback && isLowRam ? ["-threads", "2"] : []),
                  ...colorFlags,
                  "-an",
                  "-t",
                  dur.toFixed(3),
                  "-r",
                  String(fps),
                  outPath,
                ],
                timeoutMs,
              );
            };

            try {
              await encodeWithEncoder(encoder, !encoder.isGpu);
              return outPath;
            } catch (err) {
              if (err instanceof HttpError || isCancelledError(err)) throw err;
              if (encoder.isGpu) {
                deps.runtime.markEncoderFailed(encoder.name);
                console.warn(`[Export Video] GPU encode failed on clip ${idx}, retrying with CPU libx264:`, err);
                try {
                  await encodeWithEncoder(CPU_FAST_ENCODER, true);
                  return outPath;
                } catch (cpuErr) {
                  if (cpuErr instanceof HttpError || isCancelledError(cpuErr)) throw cpuErr;
                  addWarning({
                    code: "CLIP_RENDER_FAILED",
                    message: `Visual clip "${clip.name}" failed to render: ${errorMessage(cpuErr, "unknown error")}`,
                  });
                  return null;
                }
              }
              addWarning({
                code: "CLIP_RENDER_FAILED",
                message: `Visual clip "${clip.name}" failed to render: ${errorMessage(err, "unknown error")}`,
              });
              return null;
            }
          },
          workerCount,
        )
      ).filter((p): p is string => Boolean(p));

      profiler.endStage("visual_clips");
      if (renderedClipPaths.length === 0) {
        sendError(res, 500, "Failed to render visual clips");
        return;
      }

      // Concat base visual clips
      profiler.startStage("transitions_and_concat");
      let combinedVideoPath = renderedClipPaths[0]!;
      if (renderedClipPaths.length > 1) {
        combinedVideoPath = path.join(jobDir, "intermediate_combined.mp4");
        const concatListPath = path.join(jobDir, "vconcat_list.txt");
        fsImpl.writeFileSync(
          concatListPath,
          renderedClipPaths.map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"),
          "utf8",
        );
        await runFfmpegCmd(
          [
            "-y",
            "-protocol_whitelist",
            "file,pipe",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            concatListPath,
            "-c",
            "copy",
            combinedVideoPath,
          ],
          Math.max(120_000, Math.round(totalDurationSec * 2_000)),
        );
      }
      profiler.endStage("transitions_and_concat");

      // Render overlays (if any)
      profiler.startStage("overlays_and_subtitles");
      const posScale = dims.height / (dims.height > dims.width ? 1920 : 1080);
      const sortedOverlays = [...overlayRaw].sort(
        (a, b) => (Number(a.trackIndex) || 0) - (Number(b.trackIndex) || 0) || (Number(a.timelineStart) || 0) - (Number(b.timelineStart) || 0),
      );
      const overlayItems = (
        await parallelMap(
          sortedOverlays,
          async (ov, idx): Promise<OverlayRenderItem | null> => {
            const srcPath = resolveMedia(ov);
            if (!srcPath) {
              addWarning({
                code: "OVERLAY_SKIPPED",
                message: `Overlay clip "${String(ov.name || ov.id || idx)}" skipped: source media not found.`,
              });
              return null;
            }
            const start = Math.max(0, Number(ov.timelineStart) || 0);
            const dur = Math.max(0.04, Number(ov.duration) || 1);
            const mattePath = await renderMaskMatte({
              clip: ov,
              tag: `ov_${idx}`,
              jobDir,
              width: dims.width,
              height: dims.height,
              paths: deps.paths,
              runtime: deps.runtime,
              signal: abortController.signal,
              fsImpl,
              spawnFn: deps.spawnFn,
              onWarning: addWarning,
            });
            if (ov.type === "image") {
              const movPath = path.join(jobDir, `overlay_${idx}.mov`);
              const ok = await renderOverlayClip({
                clip: ov,
                srcPath,
                outPath: movPath,
                index: idx,
                jobDir,
                width: dims.width,
                height: dims.height,
                fps,
                duration: dur,
                posScale,
                paths: deps.paths,
                runtime: deps.runtime,
                signal: abortController.signal,
                fsImpl,
                spawnFn: deps.spawnFn,
              });
              if (!ok) {
                addWarning({
                  code: "OVERLAY_RENDER_FAILED",
                  message: `Overlay clip "${String(ov.name || ov.id || idx)}" could not be rendered.`,
                });
                return null;
              }
              return {
                kind: "mov",
                path: movPath,
                start,
                end: start + dur,
                trackIndex: Number(ov.trackIndex) || 2,
                maskMattePath: mattePath,
              };
            }
            if (ov.type === "video") {
              const speed = Math.max(0.1, Number(ov.speed) || 1);
              return {
                kind: "video",
                path: srcPath,
                start,
                end: start + dur,
                trackIndex: Number(ov.trackIndex) || 2,
                maskMattePath: mattePath,
                mediaOffset: Math.max(0, Number(ov.mediaOffset) || 0),
                sourceDur: Math.max(0.05, dur * speed),
                speed,
                scale: ov.scale !== undefined ? Number(ov.scale) : 100,
                positionX: ov.positionX !== undefined ? Number(ov.positionX) : 0,
                positionY: ov.positionY !== undefined ? Number(ov.positionY) : 0,
                opacity: ov.opacity !== undefined ? Number(ov.opacity) : 100,
                posScale,
                isStickerLoop: Boolean(ov.isStickerLoop),
              };
            }
            return null;
          },
          isLowRam ? 1 : Math.min(4, cpuCores),
        )
      ).filter((item): item is OverlayRenderItem => Boolean(item));

      for (const tint of filterTintOverlays) {
        if (typeof tint.path !== "string" || !tint.path.trim()) continue;
        const safeTintPath = resolveContainedPath(tint.path, allowedArtifactRoots, fsImpl);
        if (!safeTintPath) {
          addWarning({
            code: "OVERLAY_REJECTED",
            message: `Filter tint overlay rejected: path outside allowed directories.`,
          });
          continue;
        }
        if (fsImpl.existsSync(safeTintPath)) {
          const start = Math.max(0, Number(tint.start) || 0);
          const end = Math.max(start + 0.04, Number(tint.end) || start + 0.05);
          overlayItems.push({
            kind: "tint",
            path: safeTintPath,
            start,
            end,
            trackIndex: 0,
            maskMattePath: null,
            blendMode: String(tint.blendMode || "normal").toLowerCase(),
          });
        }
      }
      profiler.endStage("overlays_and_subtitles");

      // Final assembly
      profiler.startStage("final_assembly");
      deps.exportJobs.updateProgress(jobId, 80, "Exporting video...");
      const faststartFlags = totalDurationSec > 600 ? [] : ["-movflags", "+faststart"];

      if (overlayItems.length === 0) {
        await runFfmpegCmd(
          [
            "-y",
            "-protocol_whitelist",
            "file,pipe",
            "-i",
            combinedVideoPath,
            "-i",
            masterAudioPath,
            "-map",
            "0:v",
            "-map",
            "1:a",
            "-c:v",
            "copy",
            "-c:a",
            "copy",
            "-t",
            totalDurationSec.toFixed(3),
            "-map_metadata",
            "-1",
            "-map_chapters",
            "-1",
            ...faststartFlags,
            mp4StagePath,
          ],
          Math.max(120_000, Math.round(totalDurationSec * 1_500)),
        );
      } else {
        const inputs: string[] = ["-i", combinedVideoPath, "-i", masterAudioPath];
        const filterLines: string[] = [];
        let streamIdx = 2;
        let currentBase = "[0:v]";

        overlayItems.forEach((ov, idx) => {
          const vidIdx = streamIdx;
          streamIdx += 1;
          if (ov.kind === "video") {
            if (ov.isStickerLoop) {
              inputs.push("-stream_loop", "-1");
            }
            inputs.push(
              "-ss",
              clampNonNegative(ov.mediaOffset).toFixed(3),
              "-t",
              (ov.sourceDur ?? Math.max(0.05, ov.end - ov.start)).toFixed(3),
              "-i",
              ov.path,
            );
            const ovSpeed = clampSpeed(ov.speed);
            const speedExpr = Math.abs(ovSpeed - 1) > 0.01 ? `,setpts=(PTS-STARTPTS)/${ovSpeed.toFixed(4)}` : "";
            filterLines.push(
              `[${vidIdx}:v]format=yuva420p,scale=${dims.width}:${dims.height}:force_original_aspect_ratio=decrease:flags=fast_bilinear,pad=${dims.width}:${dims.height}:(ow-iw)/2:(oh-ih)/2:color=black@0,fps=${fps}${speedExpr},setsar=1[ov_pre_${idx}]`,
            );
          } else {
            inputs.push("-i", ov.path);
            filterLines.push(
              `[${vidIdx}:v]format=yuva420p,scale=${dims.width}:${dims.height}:flags=fast_bilinear,setsar=1[ov_pre_${idx}]`,
            );
          }
          let ovLabel = `[ov_pre_${idx}]`;
          if (ov.maskMattePath) {
            const maskIdx = streamIdx;
            streamIdx += 1;
            inputs.push("-framerate", String(fps), "-loop", "1", "-t", Math.max(0.04, ov.end - ov.start).toFixed(3), "-i", ov.maskMattePath);
            filterLines.push(`[${maskIdx}:v]format=gray[ov_m_${idx}]`);
            filterLines.push(`${ovLabel}[ov_m_${idx}]alphamerge=shortest=1[ov_msk_${idx}]`);
            ovLabel = `[ov_msk_${idx}]`;
          }
          const outLabel = idx === overlayItems.length - 1 ? "[vout]" : `[v_step_${idx}]`;
          const finalFmt = idx === overlayItems.length - 1 ? ",format=yuv420p" : "";
          filterLines.push(`${ovLabel}setpts=PTS-STARTPTS+${ov.start.toFixed(3)}/TB[ov_${idx}]`);
          filterLines.push(
            `${currentBase}[ov_${idx}]overlay=0:0:format=yuv420:eof_action=pass:enable='between(t,${ov.start.toFixed(3)},${ov.end.toFixed(3)})'${finalFmt}${outLabel}`,
          );
          currentBase = outLabel;
        });

        const finalFilterPath = path.join(jobDir, "final_filter.txt");
        fsImpl.writeFileSync(finalFilterPath, filterLines.join(";\n"), "utf8");

        const runFinalWith = async (enc: EncoderSpec, isCpu: boolean) => {
          const finalFlags = splitCliFlags(enc.finalVideoFlags(bitrateK, maxrateK, bufsizeK));
          await runFfmpegCmd(
            [
              "-y",
              "-protocol_whitelist",
              "file,pipe",
              ...(isCpu && isLowRam ? ["-threads", "2"] : []),
              ...inputs,
              "-filter_complex_script",
              finalFilterPath,
              "-map",
              "[vout]",
              "-map",
              "1:a",
              ...finalFlags,
              "-c:a",
              "copy",
              "-t",
              totalDurationSec.toFixed(3),
              "-map_metadata",
              "-1",
              "-map_chapters",
              "-1",
              ...faststartFlags,
              mp4StagePath,
            ],
            Math.max(300_000, Math.round(totalDurationSec * 8_000)),
          );
        };

        try {
          await runFinalWith(encoder, !encoder.isGpu);
        } catch (err) {
          if (isCancelledError(err)) throw err;
          if (!encoder.isGpu) throw err;
          deps.runtime.markEncoderFailed(encoder.name);
          await runFinalWith(CPU_FAST_ENCODER, true);
        }
      }
      profiler.endStage("final_assembly");

      if (abortController.signal.aborted) throw createCancelledError();

      // WebM VP9 + Opus two-stage transcode
      if (isWebm) {
        deps.exportJobs.updateProgress(jobId, 58, "Encoding WebM (VP9 + Opus)...");
        const isCustom = effectiveBitratePreset.toLowerCase() === "custom";
        const webmBitrateK = Math.max(400, isCustom ? bitrateK : Math.round(bitrateK * 0.72));
        const webmMaxrateK = Math.round(webmBitrateK * 1.15);
        const webmBufsizeK = Math.round(webmBitrateK * 1.5);
        const webmThreads = isLowRam ? 2 : Math.min(16, Math.max(4, cpuCores));
        const tileCols = dims.width >= 1920 ? 2 : 1;

        await runFfmpegCmd(
          [
            "-y",
            "-i",
            mp4StagePath,
            "-c:v",
            "libvpx-vp9",
            "-b:v",
            `${webmBitrateK}k`,
            "-maxrate",
            `${webmMaxrateK}k`,
            "-bufsize",
            `${webmBufsizeK}k`,
            "-deadline",
            "realtime",
            "-cpu-used",
            "8",
            "-row-mt",
            "1",
            "-tile-columns",
            String(tileCols),
            "-frame-parallel",
            "1",
            "-threads",
            String(webmThreads),
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "libopus",
            "-b:a",
            "128k",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-map_metadata",
            "-1",
            "-map_chapters",
            "-1",
            stagedTempOutput,
          ],
          Math.max(300_000, Math.round(totalDurationSec * 12_000)),
        );
        if (!fsImpl.existsSync(stagedTempOutput) || fsImpl.statSync(stagedTempOutput).size < 64) {
          throw new Error("WebM encoding produced an empty or missing output file.");
        }
      }

      if (abortController.signal.aborted) throw createCancelledError();

      const report = profiler.generateReport();
      const savedPath = promoteTempFileAtomically(stagedTempOutput, destination, fsImpl);
      stagedTempOutput = null;
      if (!options.skipOpenFolder) {
        deps.shellAdapter.showItemInFolder(savedPath);
      }
      deps.exportJobs.updateProgress(jobId, 100, "Export completed!");
      res.json({
        status: "success",
        message: `Timeline exported successfully via ${encoder.name}!`,
        downloadUrl: `/public/${encodeURIComponent(destination.fileName)}`,
        savedPath,
        details: {
          width: dims.width,
          height: dims.height,
          fps,
          format: targetFormat,
          resolution: options.resolution,
          totalClips: renderedClipPaths.length,
          bitrate: `${bitrateK}kbps`,
          encoder: encoder.name,
          hardwareAccelerated: encoder.isGpu,
          perfReport: report,
        },
        ...(warnings.length > 0 ? { warnings } : {}),
      });
    } catch (err) {
      if (abortController.signal.aborted || isCancelledError(err)) {
        if (!res.writableEnded) {
          res.status(499).json({ error: "Export cancelled" });
        }
        return;
      }
      if (err instanceof HttpError) {
        deps.exportJobs.updateProgress(jobId, 0, `Export failed: ${err.message}`, true);
        if (!res.writableEnded) {
          sendError(res, err.status, err.message);
        }
        return;
      }
      console.error("[Export Video] Error:", err);
      const message = errorMessage(err, "Export video failed");
      deps.exportJobs.updateProgress(jobId, 0, `Export failed: ${message}`, true);
      if (!res.writableEnded) {
        sendError(res, 500, message);
      }
    } finally {
      res.off("close", onResClose);
      if (proxyPaused) deps.proxyQueue.resumeAfterExport();
      profiler.dispose();
      registeredJob.complete();
      if (stagedTempOutput && fsImpl.existsSync(stagedTempOutput)) {
        try {
          fsImpl.unlinkSync(stagedTempOutput);
        } catch {
          // Ignore temp output cleanup failure.
        }
      }
      releaseJobPin();
      releaseSeamPin?.();
      cleanupJobDirs();
    }
  });

  return router;
}
