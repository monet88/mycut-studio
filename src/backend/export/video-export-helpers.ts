import { spawn as nodeSpawn } from "node:child_process";
import nodeFs from "node:fs";
import path from "node:path";
import { WINDOWS_RESERVED_NAME_RE } from "../../shared/contracts";
import { HttpError } from "../core/errors";
import { isPathInsideRoot, isSymlink, resolveCanonicalPath, type BackendPaths, type ContainFsLike } from "../core/paths";
import type { MediaProbeService, VideoProbeMetadata } from "../media/ffprobe";
import type { RuntimeService } from "../platform/runtime";
import { resolveUnpackedScript, spawnWithAbort } from "../platform/stt-runner";
import type { ApprovedExportDirStore } from "./approved-dirs";
import type { ExportWarning } from "./runner";

export type VideoExportFsLike = ContainFsLike &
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
    | "rmSync"
  >;

export const ALLOWED_EXPORT_EXTENSIONS = new Set([".mp4", ".webm", ".mp3", ".wav"]);
export const MASK_MATTE_UNAVAILABLE_CODE = "MASK_MATTE_UNAVAILABLE";

export interface ExportClipInput extends Record<string, unknown> {
  id?: string;
  name?: string;
  type?: string;
  url?: string;
  originalUrl?: string;
  localUrl?: string;
  filePath?: string;
  assetId?: string;
  trackIndex?: number;
  timelineStart?: number;
  duration?: number;
  mediaOffset?: number;
  speed?: number;
  volume?: number;
  fadeIn?: number;
  fadeOut?: number;
  disabled?: boolean;
  enabled?: boolean;
  audioExtracted?: boolean;
  isGap?: boolean;
  isFreeze?: boolean;
  isReversed?: boolean;
  isPreRenderedAnim?: boolean;
  isStickerClip?: boolean;
  isStickerLoop?: boolean;
  keyframes?: Array<Record<string, unknown>>;
  masks?: Array<Record<string, unknown>>;
  maskEnabled?: boolean;
  outTransition?: { transitionId?: string; duration?: number };
  textContent?: string;
  caption?: string;
  isCaption?: boolean;
}

export interface NormalizedVisualClip extends ExportClipInput {
  id: string;
  name: string;
  type: string;
  duration: number;
  timelineStart: number;
  timelineEnd: number;
  mediaOffset: number;
  speed: number;
  isGap: boolean;
  clip: ExportClipInput | null;
}

export interface ExportDimensions {
  width: number;
  height: number;
}

export interface ExportBitrateConfig {
  bitrateK: number;
  maxrateK: number;
  bufsizeK: number;
}

export interface ApprovedExportDestination {
  parentDir: string;
  fileName: string;
  finalPath: string;
}

export function splitCliFlags(flags: string): string[] {
  return flags
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function buildAtempoFilters(speed: number): string[] {
  if (!Number.isFinite(speed) || speed <= 0) return [];
  const filters: string[] = [];
  let rem = Math.max(0.05, Math.min(100, speed));
  while (rem < 0.5) {
    filters.push("atempo=0.5");
    rem /= 0.5;
  }
  while (rem > 2.0) {
    filters.push("atempo=2.0");
    rem /= 2.0;
  }
  if (Math.abs(rem - 1) > 0.01) {
    filters.push(`atempo=${rem.toFixed(4)}`);
  }
  return filters;
}

export function parseFfmpegTimeSec(stderrChunk: string): number | null {
  let latest: number | null = null;
  const regex = /time=(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(stderrChunk)) !== null) {
    latest = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number.parseFloat(match[3]!);
  }
  return latest;
}

export async function parallelMap<T, R>(
  items: readonly T[],
  worker: (item: T, index: number) => Promise<R>,
  concurrency: number,
): Promise<R[]> {
  const results = Array.from({ length: items.length }) as R[];
  const limit = Math.max(1, Math.min(concurrency, items.length || 1));
  let cursor = 0;

  const runWorker = async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx]!, idx);
    }
  };

  await Promise.all(Array.from({ length: limit }, () => runWorker()));
  return results;
}

export function resolveExportDimensions(
  resolution = "1080P",
  aspectRatio = "16:9",
  orientation = "horizontal",
): ExportDimensions {
  let ratioStr = String(aspectRatio || "16:9").trim();
  let orient = String(orientation || "horizontal").trim();
  if (ratioStr === "vertical" || ratioStr === "horizontal") {
    const tmp = ratioStr;
    ratioStr = orient;
    orient = tmp;
  }
  const upperRes = String(resolution || "1080P").toUpperCase();
  const baseH = upperRes.includes("8K")
    ? 4320
    : upperRes.includes("4K")
      ? 2160
      : upperRes.includes("2K")
        ? 1440
        : upperRes.includes("1080")
          ? 1080
          : upperRes.includes("720")
            ? 720
            : 480;

  let ratio = 16 / 9;
  if (ratioStr === "16:9") ratio = 16 / 9;
  else if (ratioStr === "9:16") ratio = 9 / 16;
  else if (ratioStr === "4:3") ratio = 4 / 3;
  else if (ratioStr === "3:4") ratio = 3 / 4;
  else if (ratioStr === "1:1") ratio = 1;
  else if (ratioStr === "2.35:1") ratio = 2.35;
  else if (ratioStr === "2:1") ratio = 2;
  else if (ratioStr === "1.85:1") ratio = 1.85;
  else if (ratioStr === "5.8-inch") ratio = 9 / 19.5;
  else if (ratioStr.includes(":")) {
    const [a, b] = ratioStr.split(":").map(Number);
    if (a && b && a > 0 && b > 0) ratio = a / b;
  } else if (ratioStr.includes("/")) {
    const [a, b] = ratioStr.split("/").map(Number);
    if (a && b && a > 0 && b > 0) ratio = a / b;
  } else {
    ratio = orient === "vertical" ? 9 / 16 : 16 / 9;
  }

  if (Math.abs(ratio - 9 / 16) / (9 / 16) < 0.02) ratio = 9 / 16;
  else if (Math.abs(ratio - 16 / 9) / (16 / 9) < 0.02) ratio = 16 / 9;
  else if (Math.abs(ratio - 4 / 3) / (4 / 3) < 0.02) ratio = 4 / 3;
  else if (Math.abs(ratio - 3 / 4) / (3 / 4) < 0.02) ratio = 3 / 4;
  else if (Math.abs(ratio - 1) < 0.02) ratio = 1;
  else if (Math.abs(ratio - 2.35) / 2.35 < 0.02) ratio = 2.35;
  else if (Math.abs(ratio - 2) / 2 < 0.02) ratio = 2;

  const map16x9 = (h: number) =>
    h === 1080 ? 1920 : h === 720 ? 1280 : h === 1440 ? 2560 : h === 2160 ? 3840 : h === 4320 ? 7680 : Math.round(h * (16 / 9));

  if (ratio === 9 / 16) {
    const h = map16x9(baseH);
    return { width: baseH, height: h % 2 === 0 ? h : h + 1 };
  }
  if (ratio === 16 / 9) {
    const w = map16x9(baseH);
    return { width: w % 2 === 0 ? w : w + 1, height: baseH };
  }

  let width = ratio >= 1 ? Math.round(baseH * ratio) : baseH;
  let height = ratio >= 1 ? baseH : Math.round(baseH / ratio);
  if (width % 2 !== 0) width += 1;
  if (height % 2 !== 0) height += 1;
  return { width, height };
}

export function resolveExportBitrate(
  resolution = "1080P",
  preset = "Recommended",
  customBitrateKbps?: unknown,
): ExportBitrateConfig {
  const upperRes = String(resolution || "1080P").toUpperCase();
  const mode = String(preset || "Recommended").toLowerCase();
  let recommended = 8500;
  if (upperRes.includes("8K")) recommended = 60_000;
  else if (upperRes.includes("4K")) recommended = 32_000;
  else if (upperRes.includes("2K")) recommended = 18_000;
  else if (upperRes.includes("720")) recommended = 5500;
  else if (upperRes.includes("480")) recommended = 2500;

  let bitrateK = recommended;
  if (mode === "custom") {
    const parsed = Number(customBitrateKbps);
    if (Number.isFinite(parsed) && parsed > 0) {
      bitrateK = Math.max(500, Math.min(150_000, Math.round(parsed)));
    }
  } else if (mode === "lower") {
    bitrateK = Math.round(recommended * 0.35);
  } else if (mode === "higher") {
    bitrateK = Math.round(recommended * 1.6);
  }

  return {
    bitrateK,
    maxrateK: Math.round(bitrateK * 1.18),
    bufsizeK: Math.round(bitrateK * 1.88),
  };
}

function assertSafeExportFileName(fileName: string): void {
  if (
    !fileName ||
    fileName.includes("\0") ||
    /[\\/]/.test(fileName) ||
    fileName.includes("..") ||
    fileName === "." ||
    fileName !== fileName.replace(/[. ]+$/, "") ||
    Array.from(fileName).some((ch) => ch.charCodeAt(0) < 0x20 || /[<>:"|?*]/.test(ch))
  ) {
    throw new HttpError(400, "Invalid export file name");
  }
  const stem = path.parse(fileName).name.replace(/[. ]+$/, "");
  if (!stem || WINDOWS_RESERVED_NAME_RE.test(fileName) || WINDOWS_RESERVED_NAME_RE.test(stem)) {
    throw new HttpError(400, "Invalid or reserved Windows export file name");
  }
}

export function resolveApprovedExportDestination(
  rawExportTo: unknown,
  rawName: unknown,
  targetExt: string,
  approvedExportDirs: Pick<ApprovedExportDirStore, "ensureAllowedDir" | "getAllowedRoots">,
  defaultDir: string,
  fsImpl: VideoExportFsLike = nodeFs,
  allowedExtensions: ReadonlySet<string> = ALLOWED_EXPORT_EXTENSIONS,
): ApprovedExportDestination {
  const normalizedExt = targetExt.startsWith(".") ? targetExt.toLowerCase() : `.${targetExt.toLowerCase()}`;
  if (!allowedExtensions.has(normalizedExt)) {
    throw new HttpError(400, `Unsupported export extension: ${normalizedExt}`);
  }

  const safeStem =
    String(rawName || "catcut_export")
      .trim()
      .replace(/[^\w.-]/g, "_")
      .replace(/[. ]+$/, "") || "catcut_export";

  let rawTargetDir: string;
  let fileName: string;

  if (typeof rawExportTo === "string" && rawExportTo.trim()) {
    const trimmed = rawExportTo.trim();
    if (trimmed.includes("\0")) {
      throw new HttpError(400, "Invalid export destination path");
    }
    const resolvedInput = path.resolve(trimmed);
    const inputExt = path.extname(resolvedInput).toLowerCase();
    const isExistingDir = fsImpl.existsSync(resolvedInput) && fsImpl.statSync(resolvedInput).isDirectory();
    if (isExistingDir || !inputExt) {
      rawTargetDir = resolvedInput;
      fileName = `${safeStem}${normalizedExt}`;
    } else {
      if (!allowedExtensions.has(inputExt)) {
        throw new HttpError(400, `Unsupported export file extension: ${inputExt}`);
      }
      rawTargetDir = path.dirname(resolvedInput);
      const rawBase = path.basename(resolvedInput);
      assertSafeExportFileName(rawBase);
      fileName = inputExt !== normalizedExt ? `${path.parse(rawBase).name}${normalizedExt}` : rawBase;
    }
  } else {
    rawTargetDir = defaultDir;
    fileName = `${safeStem}${normalizedExt}`;
  }

  assertSafeExportFileName(fileName);
  const verifiedParent = approvedExportDirs.ensureAllowedDir(rawTargetDir);
  const realpathFn = fsImpl.realpathSync?.native ?? fsImpl.realpathSync;
  const canonicalParent = realpathFn(verifiedParent);
  const allowedRoots = approvedExportDirs.getAllowedRoots();
  const isParentContained = allowedRoots.some((root) => {
    const realRoot = resolveCanonicalPath(root, fsImpl);
    return realRoot !== null && isPathInsideRoot(realRoot, canonicalParent);
  });
  if (!isParentContained) {
    throw new HttpError(403, "Access denied: export parent directory outside approved roots");
  }

  const finalPath = path.join(canonicalParent, fileName);
  if (!isPathInsideRoot(canonicalParent, finalPath)) {
    throw new HttpError(403, "Access denied: export path escapes approved directory");
  }

  if (typeof fsImpl.lstatSync === "function") {
    try {
      const stat = fsImpl.lstatSync(finalPath);
      if (stat.isSymbolicLink() || stat.isDirectory()) {
        throw new HttpError(403, "Access denied: refusing to overwrite a symbolic link or directory");
      }
    } catch (err) {
      if (err instanceof HttpError) throw err;
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== "ENOENT" && code !== "ENOTDIR") {
        throw new HttpError(403, "Access denied: unable to verify export destination");
      }
    }
  }

  return { parentDir: canonicalParent, fileName, finalPath };
}

export function promoteTempFileAtomically(
  sourceFile: string,
  destination: ApprovedExportDestination,
  fsImpl: VideoExportFsLike = nodeFs,
): string {
  const realpathFn = fsImpl.realpathSync?.native ?? fsImpl.realpathSync;
  if (isSymlink(destination.parentDir, fsImpl)) {
    throw new HttpError(403, "Access denied: export parent directory became a symbolic link");
  }
  try {
    if (realpathFn(destination.parentDir) !== destination.parentDir) {
      throw new HttpError(403, "Access denied: export parent directory escaped canonical root");
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(403, "Access denied: unable to verify export parent directory");
  }

  const tempSibling = path.join(
    destination.parentDir,
    `.catcut_tmp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${path.extname(destination.fileName)}`,
  );
  try {
    if (typeof fsImpl.lstatSync === "function") {
      try {
        const stat = fsImpl.lstatSync(destination.finalPath);
        if (stat.isSymbolicLink() || stat.isDirectory()) {
          throw new HttpError(403, "Access denied: refusing to overwrite a symbolic link or directory");
        }
      } catch (err) {
        if (err instanceof HttpError) throw err;
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code !== "ENOENT" && code !== "ENOTDIR") {
          throw new HttpError(403, "Access denied: unable to verify export destination");
        }
      }
    } else if (isSymlink(destination.finalPath, fsImpl)) {
      throw new HttpError(403, "Access denied: refusing to overwrite a symbolic link");
    }
    try {
      fsImpl.renameSync(sourceFile, tempSibling);
    } catch {
      fsImpl.copyFileSync(sourceFile, tempSibling);
      try {
        fsImpl.unlinkSync(sourceFile);
      } catch {
        // Ignore source cleanup failure after copy.
      }
    }
    fsImpl.renameSync(tempSibling, destination.finalPath);
    return destination.finalPath;
  } catch (err) {
    try {
      if (fsImpl.existsSync(tempSibling)) fsImpl.unlinkSync(tempSibling);
    } catch {
      // Ignore temp sibling cleanup error.
    }
    throw err;
  }
}

function resolveUsablePythonBin(
  runtime: Pick<RuntimeService, "getPythonBin">,
  fsImpl: VideoExportFsLike,
): string | null {
  const pythonBin = runtime.getPythonBin();
  if (!pythonBin || pythonBin === "python" || pythonBin === "python3") return null;
  if (/[\\/]WindowsApps[\\/]/i.test(pythonBin)) return null;
  if (!fsImpl.existsSync(pythonBin) || isSymlink(pythonBin, fsImpl)) return null;
  if (typeof fsImpl.lstatSync === "function") {
    try {
      if (fsImpl.lstatSync(pythonBin).size <= 0) return null;
    } catch {
      return null;
    }
  }
  return pythonBin;
}

export function hasActiveMasks(clip: ExportClipInput | null | undefined): boolean {
  if (!clip || clip.maskEnabled === false || !Array.isArray(clip.masks) || clip.masks.length === 0) {
    return false;
  }
  return clip.masks.some((mask) => {
    if (!mask || mask.enabled === false) return false;
    if (mask.type === "pen") {
      return Array.isArray(mask.points) && mask.points.length >= 3 && Boolean(mask.closed);
    }
    if (mask.type === "brush") {
      return Array.isArray(mask.strokes) && mask.strokes.length > 0;
    }
    return true;
  });
}

export async function renderMaskMatte(opts: {
  clip: ExportClipInput;
  tag: string;
  jobDir: string;
  width: number;
  height: number;
  paths: BackendPaths;
  runtime: Pick<RuntimeService, "getPythonBin" | "getSpawnEnv">;
  signal?: AbortSignal;
  fsImpl?: VideoExportFsLike;
  spawnFn?: typeof nodeSpawn;
  onWarning: (warning: ExportWarning) => void;
}): Promise<string | null> {
  const { clip, tag, jobDir, width, height, paths, runtime, signal, onWarning } = opts;
  const fsImpl = opts.fsImpl ?? nodeFs;
  if (!hasActiveMasks(clip)) return null;

  const scriptPath = resolveUnpackedScript(paths, ["scripts", "render_mask_matte.py"], fsImpl);
  const pythonBin = resolveUsablePythonBin(runtime, fsImpl);

  if (!scriptPath || !pythonBin) {
    const reason = !scriptPath
      ? "scripts/render_mask_matte.py is not installed"
      : "portable Python runtime is not installed";
    const warning: ExportWarning = {
      code: MASK_MATTE_UNAVAILABLE_CODE,
      message: `Mask matte skipped for clip (${tag}): ${reason}; exporting clip without mask per ADR 0008.`,
    };
    console.warn(`[Export Video] ${warning.message}`);
    onWarning(warning);
    return null;
  }

  const mattePath = path.join(jobDir, `mask_matte_${tag}.png`);
  const cfgPath = path.join(jobDir, `mask_cfg_${tag}.json`);
  const payload = JSON.stringify({
    output_path: mattePath,
    width,
    height,
    masks: clip.masks,
    fonts_dirs: [path.join(paths.publicDir, "fonts")],
  });
  fsImpl.writeFileSync(cfgPath, payload, "utf8");

  try {
    await spawnWithAbort(pythonBin, [scriptPath, cfgPath], {
      env: runtime.getSpawnEnv(),
      timeoutMs: 30_000,
      signal,
      spawnFn: opts.spawnFn,
      stdinData: Buffer.from(payload, "utf8"),
    });
    if (fsImpl.existsSync(mattePath) && fsImpl.statSync(mattePath).size > 0) {
      return mattePath;
    }
    const warning: ExportWarning = {
      code: MASK_MATTE_UNAVAILABLE_CODE,
      message: `Mask matte output missing for clip (${tag}); exporting clip without mask per ADR 0008.`,
    };
    console.warn(`[Export Video] ${warning.message}`);
    onWarning(warning);
    return null;
  } catch (err) {
    if (signal?.aborted) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    const warning: ExportWarning = {
      code: MASK_MATTE_UNAVAILABLE_CODE,
      message: `Mask matte generation failed for clip (${tag}): ${msg}; exporting clip without mask per ADR 0008.`,
    };
    console.warn(`[Export Video] ${warning.message}`);
    onWarning(warning);
    return null;
  } finally {
    try {
      if (fsImpl.existsSync(cfgPath)) fsImpl.unlinkSync(cfgPath);
    } catch {
      // Ignore cfg temp cleanup error.
    }
  }
}

export async function renderOverlayClip(opts: {
  clip: ExportClipInput;
  srcPath: string;
  outPath: string;
  index: number;
  jobDir: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  posScale: number;
  paths: BackendPaths;
  runtime: Pick<RuntimeService, "getPythonBin" | "getFFmpegBin" | "getSpawnEnv">;
  signal?: AbortSignal;
  fsImpl?: VideoExportFsLike;
  spawnFn?: typeof nodeSpawn;
}): Promise<boolean> {
  const { clip, srcPath, outPath, index, jobDir, width, height, fps, duration, posScale, paths, runtime, signal } =
    opts;
  const fsImpl = opts.fsImpl ?? nodeFs;
  const scriptPath = resolveUnpackedScript(paths, ["scripts", "render_overlay_clip.py"], fsImpl);
  const pythonBin = resolveUsablePythonBin(runtime, fsImpl);
  if (!scriptPath || !pythonBin) {
    console.warn(
      `[Export Video] Skipping image overlay #${index}: ${!scriptPath ? "render_overlay_clip.py missing" : "Python runtime unavailable"}`,
    );
    return false;
  }

  const cfgPath = path.join(jobDir, `overlay_cfg_${index}.json`);
  const scaleX =
    clip.scaleX !== undefined
      ? Number(clip.scaleX)
      : clip.mirror || clip.isMirrored || clip.flipH
        ? -100
        : 100;
  const payload = JSON.stringify({
    image_path: srcPath,
    output_path: outPath,
    width,
    height,
    fps,
    duration,
    pos_scale: posScale,
    ffmpeg_path: runtime.getFFmpegBin(),
    keyframes: clip.keyframes || [],
    base_props: {
      scale: clip.scale ?? 100,
      scaleX,
      scaleY: clip.scaleY ?? 100,
      positionX: clip.positionX ?? 0,
      positionY: clip.positionY ?? 0,
      rotate: clip.rotate ?? 0,
      opacity: clip.opacity ?? 100,
      mirror: Boolean(clip.mirror || clip.isMirrored || clip.flipH || (clip.scaleX !== undefined && Number(clip.scaleX) < 0)),
      cropRect: clip.cropRect,
      cropEnabled: clip.cropEnabled,
      cropRotation: clip.cropRotation ?? 0,
    },
  });
  fsImpl.writeFileSync(cfgPath, payload, "utf8");

  try {
    await spawnWithAbort(pythonBin, [scriptPath, cfgPath], {
      env: runtime.getSpawnEnv(),
      timeoutMs: Math.max(60_000, Math.round(duration * 5_000)),
      signal,
      spawnFn: opts.spawnFn,
    });
    return fsImpl.existsSync(outPath) && fsImpl.statSync(outPath).size > 500;
  } catch (err) {
    if (signal?.aborted) throw err;
    console.warn(`[Export Video] Failed rendering image overlay #${index}:`, err instanceof Error ? err.message : err);
    return false;
  } finally {
    try {
      if (fsImpl.existsSync(cfgPath)) fsImpl.unlinkSync(cfgPath);
    } catch {
      // Ignore cfg temp cleanup error.
    }
  }
}

export function normalizeBaseVisualTimeline(
  baseCandidates: readonly ExportClipInput[],
  totalDurationSec: number,
  targetFps: number,
): NormalizedVisualClip[] {
  const safeTotal = Number.parseFloat(Math.max(0.1, totalDurationSec).toFixed(3));
  const boundaries = new Set<number>([0, safeTotal]);
  for (const clip of baseCandidates) {
    const start = Math.max(0, Math.min(safeTotal, Number(clip.timelineStart) || 0));
    const end = Math.max(0, Math.min(safeTotal, start + (Number(clip.duration) || 0)));
    boundaries.add(Number.parseFloat(start.toFixed(3)));
    boundaries.add(Number.parseFloat(end.toFixed(3)));
  }

  const sorted = Array.from(boundaries).sort((a, b) => a - b);
  const frameStep = Math.max(0.04, 1 / Math.max(1, targetFps));
  const slices: Array<{
    clip: ExportClipInput | null;
    timelineStart: number;
    timelineEnd: number;
    duration: number;
    mediaOffset: number;
    speed: number;
    isGap: boolean;
  }> = [];

  for (let i = 0; i < sorted.length - 1; i += 1) {
    const start = sorted[i]!;
    const end = sorted[i + 1]!;
    const dur = Number.parseFloat((end - start).toFixed(3));
    if (dur <= 0.001) continue;
    if (dur < frameStep * 0.8 && slices.length > 0) {
      const prev = slices[slices.length - 1]!;
      prev.timelineEnd = end;
      prev.duration = Number.parseFloat((prev.duration + dur).toFixed(3));
      continue;
    }
    const mid = (start + end) / 2;
    const active = baseCandidates.filter(
      (c) => mid >= (Number(c.timelineStart) || 0) && mid < (Number(c.timelineStart) || 0) + (Number(c.duration) || 0),
    );
    if (active.length > 0) {
      active.sort((a, b) => (Number(b.trackIndex) || 1) - (Number(a.trackIndex) || 1));
      const top = active[0]!;
      const speed = Number(top.speed) || 1;
      const mediaOffset = Math.max(0, (Number(top.mediaOffset) || 0) + (start - (Number(top.timelineStart) || 0)) * speed);
      slices.push({ clip: top, timelineStart: start, timelineEnd: end, duration: dur, mediaOffset, speed, isGap: false });
    } else if (slices.length > 0 && dur < 0.1) {
      const prev = slices[slices.length - 1]!;
      prev.timelineEnd = end;
      prev.duration = Number.parseFloat((prev.duration + dur).toFixed(3));
    } else {
      slices.push({ clip: null, timelineStart: start, timelineEnd: end, duration: dur, mediaOffset: 0, speed: 1, isGap: true });
    }
  }

  const merged: NormalizedVisualClip[] = [];
  for (const slice of slices) {
    const prev = merged[merged.length - 1];
    const sameClip = prev && !prev.isGap && !slice.isGap && prev.clip?.id === slice.clip?.id;
    const bothGaps = prev && prev.isGap && slice.isGap;
    if ((sameClip || bothGaps) && Math.abs(prev.timelineEnd - slice.timelineStart) < 0.01) {
      prev.timelineEnd = slice.timelineEnd;
      prev.duration = Number.parseFloat((prev.duration + slice.duration).toFixed(3));
      continue;
    }
    const rawClip = slice.clip ?? {};
    merged.push({
      ...rawClip,
      clip: slice.clip,
      id: slice.isGap ? `gap_${merged.length}` : String(rawClip.id || `vclip_${merged.length}`),
      name: slice.isGap ? "Gap" : String(rawClip.name || "Clip"),
      type: slice.isGap ? "gap" : String(rawClip.type || "video"),
      duration: slice.duration,
      timelineStart: slice.timelineStart,
      timelineEnd: slice.timelineEnd,
      mediaOffset: slice.mediaOffset,
      speed: slice.speed,
      isGap: slice.isGap,
      outTransition:
        slice.clip &&
        Math.abs(slice.timelineEnd - ((Number(slice.clip.timelineStart) || 0) + (Number(slice.clip.duration) || 0))) < 0.05
          ? (slice.clip.outTransition as { transitionId?: string; duration?: number } | undefined)
          : undefined,
    });
  }
  return merged;
}

export async function trySmartRemux(opts: {
  visualClips: readonly NormalizedVisualClip[];
  overlayClips: readonly ExportClipInput[];
  textClips: readonly ExportClipInput[];
  audioClips: readonly ExportClipInput[];
  timelineEffectClips: readonly ExportClipInput[];
  mutedTracks: Record<string, boolean>;
  hiddenTracks: Record<string, boolean>;
  hasTransitions: boolean;
  options: Record<string, unknown>;
  targetWidth: number;
  targetHeight: number;
  targetFps: number;
  targetTotalDuration: number;
  maxrateK: number;
  outputPath: string;
  resolveMediaSource: (clip: ExportClipInput) => string | null;
  mediaProbe: Pick<MediaProbeService, "probeVideoSync" | "probeAudio">;
  runtime: Pick<RuntimeService, "getFFmpegBin" | "getFFprobeBin" | "getSpawnEnv">;
  signal?: AbortSignal;
  fsImpl?: VideoExportFsLike;
  spawnFn?: typeof nodeSpawn;
}): Promise<{ ok: true; fileSize: number } | { ok: false; reason: string }> {
  const fsImpl = opts.fsImpl ?? nodeFs;
  const format = String(opts.options.format || "mp4").toLowerCase();
  if (format !== "mp4") return { ok: false, reason: `Target format .${format} requires transcoding` };
  if (String(opts.options.bitrate || "").toLowerCase() === "custom") {
    return { ok: false, reason: "Custom bitrate requested" };
  }
  if (opts.visualClips.length !== 1) return { ok: false, reason: "Timeline does not have exactly 1 visual clip" };
  if (opts.overlayClips.length > 0 || opts.textClips.length > 0 || opts.audioClips.length > 0 || opts.timelineEffectClips.length > 0) {
    return { ok: false, reason: "Timeline contains overlays, text, audio, or effects" };
  }
  if (opts.hasTransitions) return { ok: false, reason: "Timeline contains transitions" };

  const clip = opts.visualClips[0]!;
  if (clip.type !== "video" || clip.isGap) return { ok: false, reason: "Clip is not a standard video" };
  const trackIdx = String(clip.trackIndex ?? 1);
  if (opts.mutedTracks[trackIdx] || opts.hiddenTracks[trackIdx]) {
    return { ok: false, reason: `Track ${trackIdx} is muted or hidden` };
  }
  if (clip.audioExtracted === true || clip.isFreeze || clip.disabled || clip.enabled === false) {
    return { ok: false, reason: "Clip state requires transcoding" };
  }
  if ((Number(clip.fadeIn) || 0) > 0 || (Number(clip.fadeOut) || 0) > 0) {
    return { ok: false, reason: "Clip has fade transition" };
  }
  if (
    (clip.animationIn && clip.animationIn !== "none") ||
    (clip.animationOut && clip.animationOut !== "none") ||
    (clip.animationCombo && clip.animationCombo !== "none") ||
    (Array.isArray(clip.keyframes) && clip.keyframes.length > 0)
  ) {
    return { ok: false, reason: "Clip has animations or keyframes" };
  }
  if (
    Math.abs(Number(clip.timelineStart) || 0) > 0.05 ||
    Math.abs(Number(clip.mediaOffset) || 0) > 0.05 ||
    Math.abs((Number(clip.speed) || 1) - 1) > 0.01 ||
    clip.isReversed ||
    clip.mirror ||
    clip.isMirrored ||
    clip.flipH ||
    (clip.scaleX !== undefined && Number(clip.scaleX) < 0) ||
    (clip.cropEnabled && clip.cropRect) ||
    (clip.canvasEnabled && clip.canvasType && clip.canvasType !== "None" && clip.canvasBlurLevel) ||
    (Number(clip.positionX) || 0) !== 0 ||
    (Number(clip.positionY) || 0) !== 0 ||
    (Number(clip.rotate) || 0) !== 0 ||
    (clip.scale !== undefined && Number(clip.scale) !== 100) ||
    (clip.scaleX !== undefined && Number(clip.scaleX) !== 100) ||
    (clip.scaleY !== undefined && Number(clip.scaleY) !== 100) ||
    (clip.volume !== undefined && Math.abs(Number(clip.volume) - 1) > 0.01) ||
    hasActiveMasks(clip)
  ) {
    return { ok: false, reason: "Clip has transforms, color, or mask applied" };
  }

  const srcPath = opts.resolveMediaSource(clip);
  if (!srcPath || !fsImpl.existsSync(srcPath)) return { ok: false, reason: "Source file not found" };
  if (srcPath.includes("reversed_") || srcPath.includes("freeze_") || srcPath.includes("_proxy")) {
    return { ok: false, reason: "Source is intermediate artifact" };
  }
  const ext = path.extname(srcPath).toLowerCase();
  if (ext !== ".mp4" && ext !== ".mov") return { ok: false, reason: `Container ${ext} cannot stream-copy to MP4` };

  const meta: VideoProbeMetadata | null = opts.mediaProbe.probeVideoSync(srcPath);
  if (!meta) return { ok: false, reason: "Failed to probe source video" };
  if (meta.fieldOrder && meta.fieldOrder !== "progressive") return { ok: false, reason: "Interlaced video" };
  if (meta.avgFps && meta.fps && Math.abs(meta.avgFps - meta.fps) / meta.fps > 0.01) {
    return { ok: false, reason: "Variable frame rate" };
  }
  if (meta.displayW !== opts.targetWidth || meta.displayH !== opts.targetHeight) {
    return { ok: false, reason: "Resolution mismatch" };
  }
  if (meta.sar && meta.sar !== "1:1" && meta.sar !== "0:1") return { ok: false, reason: "Non-square SAR" };
  if (meta.pixFmt !== "yuv420p") return { ok: false, reason: `Pixel format ${meta.pixFmt} mismatch` };
  const targetDur = opts.targetTotalDuration > 0 ? opts.targetTotalDuration : meta.duration;
  if (Math.abs(meta.duration - targetDur) > 1 / opts.targetFps + 0.1) return { ok: false, reason: "Duration mismatch" };
  if (Math.abs(meta.fps - opts.targetFps) > 0.5) return { ok: false, reason: "Framerate mismatch" };
  if (meta.bitrate && opts.maxrateK > 0 && meta.bitrate > opts.maxrateK * 1000 * 1.3) {
    return { ok: false, reason: "Source bitrate exceeds target maxrate" };
  }

  const targetCodec = String(opts.options.codec || "H.264").toUpperCase();
  const isH264 = meta.codec === "h264" || meta.codec === "avc1";
  const isHevc = meta.codec === "hevc" || meta.codec === "hvc1";
  if ((isH264 && targetCodec === "HEVC") || (isHevc && targetCodec !== "HEVC") || (!isH264 && !isHevc)) {
    return { ok: false, reason: `Codec ${meta.codec} mismatch` };
  }

  let hasAudio = false;
  let isAac = false;
  try {
    const audioMeta = await opts.mediaProbe.probeAudio(srcPath);
    if (audioMeta) {
      hasAudio = true;
      isAac = audioMeta.codec.toLowerCase().includes("aac");
    }
  } catch {
    return { ok: false, reason: "Failed to probe audio stream" };
  }

  const args: string[] = ["-y", "-i", srcPath, "-map", "0:v:0"];
  if (hasAudio) args.push("-map", "0:a:0?");
  args.push("-c:v", "copy");
  if (isHevc) args.push("-tag:v", "hvc1");
  if (hasAudio) {
    args.push(...(isAac ? ["-c:a", "copy"] : ["-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-ac", "2"]));
  }
  args.push("-map_metadata", "-1", "-map_chapters", "-1");
  if (meta.startTime !== 0) args.push("-avoid_negative_ts", "make_zero");
  if (opts.targetTotalDuration > 0) args.push("-t", opts.targetTotalDuration.toFixed(3));
  args.push("-movflags", "+faststart", opts.outputPath);

  try {
    await spawnWithAbort(opts.runtime.getFFmpegBin(), args, {
      env: opts.runtime.getSpawnEnv(),
      timeoutMs: 60_000,
      signal: opts.signal,
      spawnFn: opts.spawnFn,
    });
    if (!fsImpl.existsSync(opts.outputPath)) return { ok: false, reason: "Remux produced no output" };
    const stat = fsImpl.statSync(opts.outputPath);
    if (stat.size < 1000) {
      fsImpl.unlinkSync(opts.outputPath);
      return { ok: false, reason: "Remux output too small" };
    }
    const verify = await spawnWithAbort(
      opts.runtime.getFFprobeBin(),
      ["-v", "error", "-show_entries", "format=duration:stream=codec_type", "-of", "json", opts.outputPath],
      { env: opts.runtime.getSpawnEnv(), timeoutMs: 5_000, signal: opts.signal, spawnFn: opts.spawnFn },
    );
    const parsed = JSON.parse(verify.stdout) as {
      streams?: Array<{ codec_type?: string }>;
      format?: { duration?: string };
    };
    const hasOutVideo = Boolean(parsed.streams?.some((s) => s.codec_type === "video"));
    const hasOutAudio = Boolean(parsed.streams?.some((s) => s.codec_type === "audio"));
    const outDur = Number.parseFloat(parsed.format?.duration || "0");
    if (!hasOutVideo || (hasAudio && !hasOutAudio) || Math.abs(outDur - targetDur) > 0.3) {
      if (fsImpl.existsSync(opts.outputPath)) fsImpl.unlinkSync(opts.outputPath);
      return { ok: false, reason: "Remux verification mismatch" };
    }
    return { ok: true, fileSize: stat.size };
  } catch (err) {
    if (opts.signal?.aborted) throw err;
    if (fsImpl.existsSync(opts.outputPath)) {
      try {
        fsImpl.unlinkSync(opts.outputPath);
      } catch {
        // Ignore cleanup failure.
      }
    }
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
