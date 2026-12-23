import nodeChildProcess from "node:child_process";
import nodeFs from "node:fs";
import path from "node:path";
import { STANDARD_BT709_COLOR_FLAGS, type RuntimeService } from "../platform/runtime";

export interface VideoProbeMetadata {
  codedW: number;
  codedH: number;
  displayW: number;
  displayH: number;
  rotation: number;
  sar: string;
  codec: string;
  profile: string;
  pixFmt: string;
  colorSpace?: string;
  colorPrimaries?: string;
  colorTransfer?: string;
  colorRange?: string;
  fps: number;
  avgFps: number;
  fpsNum: number;
  fpsDen: number;
  nbFrames: number;
  isVfr: boolean;
  fieldOrder: string;
  bitrate: number;
  startTime: number;
  duration: number;
  formatName: string;
}

export interface VideoTimingMetadata {
  fps: number;
  fpsNum: number;
  fpsDen: number;
  nbFrames: number;
  startTime: number;
  duration: number;
  isVfr: boolean;
}

export interface AudioProbeMetadata {
  codec: string;
  profile: string;
  channels: number;
  sampleRate: number;
}

export type MediaProbeFsLike = Pick<typeof nodeFs, "existsSync" | "statSync"> & {
  promises?: Pick<typeof nodeFs.promises, "stat">;
};

export interface MediaProbeServiceOptions {
  runtime: Pick<RuntimeService, "getFFprobeBin" | "getSpawnEnv">;
  fs?: MediaProbeFsLike;
  execFile?: typeof nodeChildProcess.execFile;
  execFileSync?: (
    file: string,
    args: readonly string[],
    options: nodeChildProcess.ExecFileSyncOptionsWithStringEncoding,
  ) => string;
  maxCacheEntries?: number;
}

export interface MediaProbeService {
  probeVideo(filePath: string): Promise<VideoProbeMetadata | null>;
  probeVideoSync(filePath: string): VideoProbeMetadata | null;
  probeTiming(filePath: string): Promise<VideoTimingMetadata | null>;
  probeTimingSync(filePath: string): VideoTimingMetadata | null;
  probeDimensions(filePath: string): Promise<{ width: number; height: number }>;
  probeAudio(filePath: string): Promise<AudioProbeMetadata | null>;
  probeDuration(filePath: string): Promise<number | null>;
  clearCache(): void;
  getCacheSize(): number;
}

interface RawFfprobeStream {
  width?: unknown;
  height?: unknown;
  tags?: { rotate?: unknown; rotation?: unknown };
  side_data_list?: Array<{ side_data_type?: unknown; rotation?: unknown }>;
  r_frame_rate?: unknown;
  avg_frame_rate?: unknown;
  duration?: unknown;
  nb_frames?: unknown;
  sample_aspect_ratio?: unknown;
  codec_name?: unknown;
  profile?: unknown;
  pix_fmt?: unknown;
  color_space?: unknown;
  color_primaries?: unknown;
  color_transfer?: unknown;
  color_range?: unknown;
  field_order?: unknown;
  bit_rate?: unknown;
  start_time?: unknown;
  channels?: unknown;
  sample_rate?: unknown;
}

interface RawFfprobePayload {
  streams?: RawFfprobeStream[];
  format?: {
    duration?: unknown;
    nb_frames?: unknown;
    bit_rate?: unknown;
    start_time?: unknown;
    format_name?: unknown;
  };
}

const DEFAULT_MAX_CACHE_ENTRIES = 1_000;

function parseRate(raw: unknown): { num: number; den: number; fps: number } | null {
  if (typeof raw !== "string" || !raw.includes("/")) return null;
  const parts = raw.split("/");
  if (parts.length !== 2) return null;
  const numInt = Number.parseInt(parts[0] || "", 10);
  const denInt = Number.parseInt(parts[1] || "", 10);
  if (!Number.isFinite(numInt) || numInt <= 0 || !Number.isFinite(denInt) || denInt <= 0) return null;
  return { num: numInt, den: denInt, fps: numInt / denInt };
}

function parsePositiveFloat(...candidates: unknown[]): number {
  for (const raw of candidates) {
    const value = Number.parseFloat(String(raw ?? ""));
    if (Number.isFinite(value) && value > 0) return value;
  }
  return 0;
}

function parseFiniteFloat(...candidates: unknown[]): number {
  for (const raw of candidates) {
    const value = Number.parseFloat(String(raw ?? ""));
    if (Number.isFinite(value)) return value;
  }
  return 0;
}

function parsePositiveInt(...candidates: unknown[]): number {
  for (const raw of candidates) {
    const value = Number.parseInt(String(raw ?? ""), 10);
    if (Number.isFinite(value) && value > 0) return value;
  }
  return 0;
}

export function parseFfprobeVideoJson(rawJson: string, filePath: string): VideoProbeMetadata | null {
  try {
    const parsed = JSON.parse(rawJson) as RawFfprobePayload;
    const stream = parsed.streams?.[0];
    const format = parsed.format;
    if (!stream) return null;

    const codedW = Number.parseInt(String(stream.width ?? ""), 10) || 0;
    const codedH = Number.parseInt(String(stream.height ?? ""), 10) || 0;
    if (codedW <= 0 || codedH <= 0) return null;

    let rotation = 0;
    if (stream.tags?.rotate !== undefined && stream.tags.rotate !== "") {
      rotation = Number.parseInt(String(stream.tags.rotate), 10) || 0;
    } else if (stream.tags?.rotation !== undefined && stream.tags.rotation !== "") {
      rotation = Number.parseInt(String(stream.tags.rotation), 10) || 0;
    }
    if (!rotation && Array.isArray(stream.side_data_list)) {
      const displayMatrix = stream.side_data_list.find(
        (item) => item?.side_data_type === "Display Matrix" || item?.rotation !== undefined,
      );
      if (displayMatrix?.rotation !== undefined) {
        rotation = Number.parseInt(String(displayMatrix.rotation), 10) || 0;
      }
    }

    const quarterTurn = Math.abs(rotation) % 360 === 90 || Math.abs(rotation) % 360 === 270;
    const displayW = quarterTurn ? codedH : codedW;
    const displayH = quarterTurn ? codedW : codedH;

    const rRate = parseRate(stream.r_frame_rate);
    const fpsNum = rRate?.num ?? 30;
    const fpsDen = rRate?.den ?? 1;
    const fps = rRate && Number.isFinite(rRate.fps) ? rRate.fps : 30;

    const avgRate = parseRate(stream.avg_frame_rate);
    const avgFps = avgRate && Number.isFinite(avgRate.fps) ? avgRate.fps : fps;

    const duration = parsePositiveFloat(stream.duration, format?.duration);
    let nbFrames = parsePositiveInt(stream.nb_frames, format?.nb_frames);
    if (!nbFrames && duration > 0 && fps > 0) {
      nbFrames = Math.round(duration * fps);
    }

    return {
      codedW,
      codedH,
      displayW,
      displayH,
      rotation,
      sar: typeof stream.sample_aspect_ratio === "string" && stream.sample_aspect_ratio ? stream.sample_aspect_ratio : "1:1",
      codec: typeof stream.codec_name === "string" ? stream.codec_name.toLowerCase() : "",
      profile: typeof stream.profile === "string" ? stream.profile : "",
      pixFmt: typeof stream.pix_fmt === "string" && stream.pix_fmt ? stream.pix_fmt : "yuv420p",
      colorSpace: typeof stream.color_space === "string" ? stream.color_space : undefined,
      colorPrimaries: typeof stream.color_primaries === "string" ? stream.color_primaries : undefined,
      colorTransfer: typeof stream.color_transfer === "string" ? stream.color_transfer : undefined,
      colorRange: typeof stream.color_range === "string" ? stream.color_range : undefined,
      fps,
      avgFps,
      fpsNum,
      fpsDen,
      nbFrames,
      isVfr: Math.abs(fps - avgFps) > 0.05,
      fieldOrder: typeof stream.field_order === "string" && stream.field_order ? stream.field_order : "progressive",
      bitrate: parsePositiveInt(stream.bit_rate, format?.bit_rate),
      startTime: parseFiniteFloat(stream.start_time, format?.start_time),
      duration,
      formatName: typeof format?.format_name === "string" ? format.format_name.toLowerCase() : "",
    };
  } catch (err) {
    console.warn(`[FFprobe] Failed to parse metadata for "${filePath}":`, err instanceof Error ? err.message : err);
    return null;
  }
}

export function parseFfprobeAudioJson(rawJson: string): AudioProbeMetadata | null {
  try {
    const parsed = JSON.parse(rawJson) as RawFfprobePayload;
    const stream = parsed.streams?.[0];
    if (!stream) return null;
    return {
      codec: typeof stream.codec_name === "string" ? stream.codec_name.toLowerCase() : "",
      profile: typeof stream.profile === "string" ? stream.profile : "",
      channels: Number.parseInt(String(stream.channels ?? "2"), 10) || 2,
      sampleRate: Number.parseInt(String(stream.sample_rate ?? "44100"), 10) || 44_100,
    };
  } catch {
    return null;
  }
}

export function getColorFlags(
  meta?: Pick<VideoProbeMetadata, "colorSpace" | "colorPrimaries" | "colorTransfer"> | null,
): string {
  if (!meta) return STANDARD_BT709_COLOR_FLAGS;
  const colorSpace = (meta.colorSpace || "").toLowerCase();
  const colorPrimaries = (meta.colorPrimaries || "").toLowerCase();
  const colorTransfer = (meta.colorTransfer || "").toLowerCase();
  if (
    colorSpace.includes("2020") ||
    colorPrimaries.includes("2020") ||
    colorTransfer.includes("2084") ||
    colorTransfer.includes("arib")
  ) {
    return "";
  }
  return STANDARD_BT709_COLOR_FLAGS;
}

function toTiming(meta: VideoProbeMetadata | null): VideoTimingMetadata | null {
  if (!meta) return null;
  return {
    fps: meta.fps,
    fpsNum: meta.fpsNum || Math.round(meta.fps),
    fpsDen: meta.fpsDen || 1,
    nbFrames: meta.nbFrames || 0,
    startTime: meta.startTime,
    duration: meta.duration,
    isVfr: meta.isVfr,
  };
}

export function createMediaProbeService(options: MediaProbeServiceOptions): MediaProbeService {
  const { runtime } = options;
  const fsImpl = options.fs ?? nodeFs;
  const execFileFn = options.execFile ?? nodeChildProcess.execFile;
  const execFileSyncFn =
    options.execFileSync ??
    ((file, args, opts) => nodeChildProcess.execFileSync(file, args, opts));
  const maxCacheEntries = options.maxCacheEntries ?? DEFAULT_MAX_CACHE_ENTRIES;

  const videoCache = new Map<string, VideoProbeMetadata>();
  const inflightVideo = new Map<string, Promise<VideoProbeMetadata | null>>();
  let cacheEpoch = 0;

  const buildCacheKey = (filePath: string, mtimeMs: number, size: number): string =>
    `${path.resolve(filePath)}:${mtimeMs}:${size}`;

  const setCache = (key: string, value: VideoProbeMetadata, epoch = cacheEpoch): void => {
    if (epoch !== cacheEpoch) return;
    if (videoCache.size >= maxCacheEntries && !videoCache.has(key)) {
      const oldest = videoCache.keys().next().value;
      if (oldest !== undefined) videoCache.delete(oldest);
    }
    videoCache.set(key, value);
  };

  const runExecFile = (args: string[], timeout: number): Promise<string | null> =>
    new Promise((resolve) => {
      execFileFn(
        runtime.getFFprobeBin(),
        args,
        { encoding: "utf8", timeout, windowsHide: true, env: runtime.getSpawnEnv() },
        (err, stdout) => {
          if (err) {
            resolve(null);
            return;
          }
          resolve(String(stdout || "").trim());
        },
      );
    });

  const probeVideo = async (filePath: string): Promise<VideoProbeMetadata | null> => {
    if (!filePath || filePath.includes("\0")) return null;
    const resolved = path.resolve(filePath);
    if (!fsImpl.existsSync(resolved)) return null;

    let stat: nodeFs.Stats;
    try {
      stat = fsImpl.promises?.stat ? await fsImpl.promises.stat(resolved) : fsImpl.statSync(resolved);
    } catch {
      return null;
    }

    const cacheKey = buildCacheKey(resolved, stat.mtimeMs, stat.size);
    const cached = videoCache.get(cacheKey);
    if (cached) return cached;

    const inflight = inflightVideo.get(cacheKey);
    if (inflight) return inflight;

    const epoch = cacheEpoch;
    const pending = (async () => {
      try {
        const stdout = await runExecFile(
          ["-v", "error", "-select_streams", "v:0", "-show_streams", "-show_format", "-of", "json", resolved],
          6_000,
        );
        if (!stdout) return null;
        const parsed = parseFfprobeVideoJson(stdout, resolved);
        if (parsed) setCache(cacheKey, parsed, epoch);
        return parsed;
      } finally {
        inflightVideo.delete(cacheKey);
      }
    })();

    inflightVideo.set(cacheKey, pending);
    return pending;
  };

  const probeVideoSync = (filePath: string): VideoProbeMetadata | null => {
    if (!filePath || filePath.includes("\0")) return null;
    const resolved = path.resolve(filePath);
    if (!fsImpl.existsSync(resolved)) return null;

    let stat: nodeFs.Stats;
    try {
      stat = fsImpl.statSync(resolved);
    } catch {
      return null;
    }

    const cacheKey = buildCacheKey(resolved, stat.mtimeMs, stat.size);
    const cached = videoCache.get(cacheKey);
    if (cached) return cached;

    try {
      const stdout = String(
        execFileSyncFn(
          runtime.getFFprobeBin(),
          ["-v", "error", "-select_streams", "v:0", "-show_streams", "-show_format", "-of", "json", resolved],
          { encoding: "utf8", timeout: 5_000, windowsHide: true, env: runtime.getSpawnEnv() },
        ) || "",
      ).trim();
      const parsed = stdout ? parseFfprobeVideoJson(stdout, resolved) : null;
      if (parsed) setCache(cacheKey, parsed);
      return parsed;
    } catch {
      return null;
    }
  };

  return {
    probeVideo,
    probeVideoSync,
    probeTiming: async (filePath) => toTiming(await probeVideo(filePath)),
    probeTimingSync: (filePath) => toTiming(probeVideoSync(filePath)),
    async probeDimensions(filePath: string): Promise<{ width: number; height: number }> {
      const meta = await probeVideo(filePath);
      return meta ? { width: meta.displayW, height: meta.displayH } : { width: 0, height: 0 };
    },
    async probeAudio(filePath: string): Promise<AudioProbeMetadata | null> {
      if (!filePath || filePath.includes("\0")) return null;
      const resolved = path.resolve(filePath);
      if (!fsImpl.existsSync(resolved)) return null;
      const stdout = await runExecFile(
        [
          "-v",
          "error",
          "-select_streams",
          "a:0",
          "-show_entries",
          "stream=codec_name,profile,channels,sample_rate",
          "-of",
          "json",
          resolved,
        ],
        5_000,
      );
      return stdout ? parseFfprobeAudioJson(stdout) : null;
    },
    async probeDuration(filePath: string): Promise<number | null> {
      if (!filePath || filePath.includes("\0")) return null;
      const resolved = path.resolve(filePath);
      if (!fsImpl.existsSync(resolved)) return null;
      const stdout = await runExecFile(
        ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", resolved],
        5_000,
      );
      if (!stdout) return null;
      const parsed = Number.parseFloat(stdout);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    },
    clearCache(): void {
      cacheEpoch += 1;
      videoCache.clear();
      inflightVideo.clear();
    },
    getCacheSize: () => videoCache.size,
  };
}
