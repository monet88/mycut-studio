import type { spawn as nodeSpawn } from "node:child_process";
import nodeFs from "node:fs";
import path from "node:path";
import type {
  FootageFormat,
  FootageHeatmapPoint,
  FootageSearchRequest,
  FootageSearchResultItem,
} from "../../shared/contracts";
import { resolveContainedPath, type BackendPaths } from "../core/paths";
import { spawnWithAbort } from "../platform/stt-runner";

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const SAFE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{1,32}$/;
const DAY_SEC = 86_400;
const HEATMAP_DISK_TTL_MS = 7 * DAY_SEC * 1_000;
const VIDEO_INFO_MEM_TTL_MS = 6 * 3_600 * 1_000;
const INNERTUBE_CACHE_TTL_MS = 20 * 60 * 1_000;
const INNERTUBE_MAX_CACHE = 80;
const YT_DLP_TIMEOUT_MS = 25_000;
const YT_DLP_SEARCH_TIMEOUT_MS = 30_000;

const INNERTUBE_URL = "https://www.youtube.com/youtubei/v1/search?prettyPrint=false";
const INNERTUBE_CLIENT = { clientName: "WEB", clientVersion: "2.20250401.00.00", hl: "en", gl: "US" };
const INNERTUBE_HEADERS = {
  "Content-Type": "application/json",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9",
  Origin: "https://www.youtube.com",
  Referer: "https://www.youtube.com/",
};

const TIME_RANGE_SP: Record<string, string> = {
  "24h": "EgIIAg%3D%3D",
  "1w": "EgIIAw%3D%3D",
  "1m": "EgIIBA%3D%3D",
  "1y": "EgIIBQ%3D%3D",
  "3m": "EgIIBQ%3D%3D",
  "6m": "EgIIBQ%3D%3D",
};
const YOUTUBE_SP_TIME_RANGES = new Set(["24h", "1w", "1m", "1y"]);
const LOCAL_TIME_RANGE_SEC: Record<string, number> = { "3m": 90 * DAY_SEC, "6m": 180 * DAY_SEC };

const DEFAULT_FORMATS: FootageFormat[] = [
  { height: 1080, width: 1920, label: "1080p (FHD) • 1920x1080", qualityBadge: "1080p (FHD)", resolution: "1920x1080" },
  { height: 720, width: 1280, label: "720p (HD) • 1280x720", qualityBadge: "720p (HD)", resolution: "1280x720" },
  { height: 480, width: 854, label: "480p (SD) • 854x480", qualityBadge: "480p (SD)", resolution: "854x480" },
  { height: 360, width: 640, label: "360p (SD) • 640x360", qualityBadge: "360p (SD)", resolution: "640x360" },
];

export interface YtDlpRunnerDeps {
  paths: Pick<BackendPaths, "appDataDir" | "resourcesDir" | "cacheDir">;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  cwd?: string;
  fs?: typeof nodeFs;
  fetch?: typeof globalThis.fetch;
  spawnFn?: typeof nodeSpawn;
}

export interface VideoInfoResult {
  formats: FootageFormat[];
  heatmap: FootageHeatmapPoint[];
  timestamp?: number;
}

interface InnerTubeItem {
  id: string;
  title: string;
  channelTitle: string;
  durationSec: number;
  durationRaw: string;
  thumbnail: string;
  views: number;
  publishedAt: number | null;
  isShortHint: boolean;
}

interface InnerTubeSession {
  key: string;
  query: string;
  params: string;
  items: InnerTubeItem[];
  seenIds: Set<string>;
  continuationToken: string | null;
  consecutiveEmptyPages: number;
  exhausted: boolean;
  createdAt: number;
  updatedAt: number;
  inFlightPage?: Promise<boolean>;
}

function findExecutableOnPath(
  names: readonly string[],
  extraDirs: readonly string[],
  env: NodeJS.ProcessEnv,
  fsImpl: typeof nodeFs,
): string | null {
  const pathDirs = (env.PATH || "")
    .split(path.delimiter)
    .map((part) => part.trim().replace(/^"|"$/g, ""))
    .filter(Boolean);
  for (const dir of [...extraDirs, ...pathDirs]) {
    for (const exe of names) {
      const candidate = path.join(dir, exe);
      try {
        if (fsImpl.existsSync(candidate) && fsImpl.statSync(candidate).isFile()) {
          return candidate;
        }
      } catch {
        // Ignore stat error.
      }
    }
  }
  return null;
}

export function resolveYtDlpBin(
  paths: Pick<BackendPaths, "appDataDir" | "resourcesDir">,
  fsImpl: Pick<typeof nodeFs, "existsSync" | "statSync"> = nodeFs,
  platform: NodeJS.Platform = process.platform,
  cwd = process.cwd(),
): string | null {
  const exeName = platform === "win32" ? "yt-dlp.exe" : "yt-dlp";
  const procResources = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const candidates = [
    path.join(paths.appDataDir, "bin", exeName),
    path.join(paths.resourcesDir, "bin", exeName),
    ...(procResources ? [path.join(procResources, "bin", exeName)] : []),
    path.join(cwd, "bin", exeName),
  ];

  for (const candidate of candidates) {
    try {
      if (fsImpl.existsSync(candidate)) {
        const stat = fsImpl.statSync(candidate);
        if (stat.isFile() && stat.size > 0) return candidate;
      }
    } catch {
      // Try next candidate.
    }
  }
  return null;
}

export function detectJsRuntimeArgs(
  paths: Pick<BackendPaths, "appDataDir" | "resourcesDir">,
  env: NodeJS.ProcessEnv = process.env,
  fsImpl: typeof nodeFs = nodeFs,
  platform: NodeJS.Platform = process.platform,
): string[] {
  const isWin = platform === "win32";
  const appBin = path.join(paths.appDataDir, "bin");
  const resBin = path.join(paths.resourcesDir, "bin");
  const programFiles = env.ProgramFiles || "C:\\Program Files";
  const localAppData = env.LOCALAPPDATA || "";
  const userProfile = env.USERPROFILE || "";

  const candidates = [
    {
      runtime: "deno",
      exes: isWin ? ["deno.exe"] : ["deno"],
      extraDirs: [appBin, resBin, ...(userProfile ? [path.join(userProfile, ".deno", "bin")] : [])],
    },
    {
      runtime: "node",
      exes: isWin ? ["node.exe"] : ["node"],
      extraDirs: isWin
        ? [path.join(programFiles, "nodejs"), ...(localAppData ? [path.join(localAppData, "Programs", "nodejs")] : [])]
        : ["/usr/local/bin", "/usr/bin"],
    },
    {
      runtime: "bun",
      exes: isWin ? ["bun.exe"] : ["bun"],
      extraDirs: [appBin, ...(userProfile ? [path.join(userProfile, ".bun", "bin")] : [])],
    },
    {
      runtime: "quickjs",
      exes: isWin ? ["qjs.exe", "quickjs.exe"] : ["qjs", "quickjs"],
      extraDirs: [appBin, resBin],
    },
  ];

  for (const item of candidates) {
    const found = findExecutableOnPath(item.exes, item.extraDirs, env, fsImpl);
    if (found) return ["--js-runtimes", `${item.runtime}:${found}`];
  }
  return [];
}

function readYtText(node: unknown): string {
  if (!node) return "";
  if (typeof node === "string") return node;
  if (typeof node !== "object") return "";
  const obj = node as Record<string, unknown>;
  if (typeof obj.simpleText === "string") return obj.simpleText;
  if (Array.isArray(obj.runs)) {
    return obj.runs.map((r) => (r && typeof (r as { text?: unknown }).text === "string" ? (r as { text: string }).text : "")).join("");
  }
  if (typeof obj.content === "string") return obj.content;
  return "";
}

function parseClockDuration(raw: unknown): number {
  const s = String(raw || "").trim();
  if (!s || !/^\d{1,2}(:\d{2}){1,2}$/.test(s)) return 0;
  const parts = s.split(":").map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 2) return parts[0]! * 60 + parts[1]!;
  if (parts.length === 3) return parts[0]! * 3600 + parts[1]! * 60 + parts[2]!;
  return 0;
}

function parseViewsCount(raw: unknown): number {
  const s = String(raw || "")
    .toLowerCase()
    .replace(/views?|watching|lượt xem/g, "")
    .replace(/,/g, "")
    .trim();
  if (!s) return 0;
  const m = /^([\d.]+)\s*([kmb])?$/i.exec(s);
  if (!m) {
    const digits = s.replace(/[^\d]/g, "");
    return digits ? Number.parseInt(digits, 10) || 0 : 0;
  }
  const num = Number.parseFloat(m[1]!);
  if (!Number.isFinite(num)) return 0;
  const unit = (m[2] || "").toLowerCase();
  return Math.round(unit === "b" ? num * 1e9 : unit === "m" ? num * 1e6 : unit === "k" ? num * 1e3 : num);
}

function parseRelativeTime(raw: unknown, nowSec: number): number | null {
  const s = String(raw || "").toLowerCase().trim();
  if (!s) return null;
  const m = /(\d+)\s*(second|sec|minute|min|hour|hr|day|week|month|year)s?\s+ago/i.exec(s);
  if (!m) return null;
  const count = Number.parseInt(m[1]!, 10);
  if (!Number.isFinite(count) || count < 0) return null;
  const unit = m[2]!.toLowerCase();
  let offset = 0;
  if (unit.startsWith("sec")) offset = count;
  else if (unit.startsWith("min")) offset = count * 60;
  else if (unit.startsWith("h")) offset = count * 3600;
  else if (unit.startsWith("d")) offset = count * DAY_SEC;
  else if (unit.startsWith("w")) offset = count * 7 * DAY_SEC;
  else if (unit.startsWith("mo")) offset = count * 30 * DAY_SEC;
  else if (unit.startsWith("y")) offset = count * 365 * DAY_SEC;
  return offset > 0 ? Math.floor(nowSec - offset) : null;
}

function pickThumbnail(thumbs: unknown, videoId: string): string {
  if (Array.isArray(thumbs) && thumbs.length > 0) {
    const last = thumbs[thumbs.length - 1] as { url?: unknown } | undefined;
    if (typeof last?.url === "string" && last.url.startsWith("http")) return last.url;
  }
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

function formatDuration(sec: number, fallback?: string): string {
  if (sec > 0) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    return h > 0
      ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
      : `${m}:${String(s).padStart(2, "0")}`;
  }
  return fallback || "";
}

function formatViews(views: number): string {
  if (views >= 1e6) return `${(views / 1e6).toFixed(1)}M`;
  if (views >= 1e3) return `${(views / 1e3).toFixed(1)}K`;
  return String(views);
}

function formatCompactViewsText(raw: string): string {
  if (!raw) return "0";
  const cleaned = raw.replace(/views?|lượt xem/gi, "").trim();
  const mMatch = /([\d.,]+)\s*(?:million|triệu|tr)/i.exec(cleaned);
  if (mMatch) return `${mMatch[1]}M`;
  const kMatch = /([\d.,]+)\s*(?:thousand|nghìn|ngàn|k)/i.exec(cleaned);
  if (kMatch) return `${kMatch[1]}K`;
  const num = Number(cleaned.replace(/[,\s]/g, ""));
  if (!Number.isNaN(num) && num > 0) {
    if (num >= 1e6) return `${(num / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
    if (num >= 1e3) return `${(num / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
    return String(num);
  }
  return cleaned || "Viral";
}

function computeDurationBounds(params: FootageSearchRequest): { min: number; max: number } {
  let min = 0;
  let max = Number.POSITIVE_INFINITY;
  if (params.videoType === "long") min = Math.max(min, 61);
  if (params.videoType === "short") max = Math.min(max, 60);

  if (params.filterDurationActive && params.durationRange) {
    switch (params.durationRange) {
      case "under_1m":
        max = Math.min(max, 60);
        break;
      case "1_10m":
        min = Math.max(min, 61);
        max = Math.min(max, 600);
        break;
      case "10_20m":
        min = Math.max(min, 601);
        max = Math.min(max, 1200);
        break;
      case "over_20m":
        min = Math.max(min, 1201);
        break;
      case "custom": {
        const minSec = Number(params.durationMin) * 60;
        const maxSec = Number(params.durationMax) * 60;
        if (minSec > 0) min = Math.max(min, minSec);
        if (maxSec > 0) max = Math.min(max, maxSec);
        break;
      }
    }
  } else if (params.filterLongVideo) {
    min = Math.max(min, 1201);
  }
  return { min, max };
}

function computeDateWindow(
  params: FootageSearchRequest,
  timeRange: string | undefined,
  nowSec: number,
): { from?: number; to?: number } | null {
  const hasChannel = Boolean(params.channelLink?.trim());
  if (timeRange && YOUTUBE_SP_TIME_RANGES.has(timeRange)) {
    if (!hasChannel) return null;
    const offsets: Record<string, number> = {
      "24h": DAY_SEC,
      "1w": 7 * DAY_SEC,
      "1m": 30 * DAY_SEC,
      "1y": 365 * DAY_SEC,
    };
    return { from: nowSec - (offsets[timeRange] ?? 0), to: undefined };
  }
  if (timeRange && LOCAL_TIME_RANGE_SEC[timeRange] !== undefined) {
    return { from: nowSec - LOCAL_TIME_RANGE_SEC[timeRange]!, to: undefined };
  }
  if (timeRange === "custom") {
    const yf = Number(params.yearFrom);
    const yt = Number(params.yearTo);
    const from = yf ? Date.UTC(yf, 0, 1) / 1000 : undefined;
    const to = yt ? Date.UTC(yt + 1, 0, 1) / 1000 - 1 : undefined;
    return from !== undefined || to !== undefined ? { from, to } : null;
  }
  return null;
}

function qualityBadgeForHeight(height: number): string {
  if (height >= 2160) return "4K (2160p)";
  if (height >= 1440) return "2K (1440p)";
  if (height >= 1080) return "1080p (FHD)";
  if (height >= 720) return "720p (HD)";
  return `${height}p (SD)`;
}

function parseYtDlpInfoJson(rawJson: string): VideoInfoResult {
  const parsed = JSON.parse(rawJson) as {
    formats?: Array<Record<string, unknown>>;
    heatmap?: unknown;
    timestamp?: unknown;
  };
  const byHeight = new Map<number, { tbr: number; fmt: FootageFormat }>();
  for (const fmt of Array.isArray(parsed.formats) ? parsed.formats : []) {
    const height = Number(fmt.height);
    if (!fmt.vcodec || fmt.vcodec === "none" || !(height > 0)) continue;
    const tbr = Number(fmt.tbr) || 0;
    const existing = byHeight.get(height);
    if (existing && existing.tbr >= tbr) continue;
    const width = Number(fmt.width || Math.round((height * 16) / 9));
    const badge = qualityBadgeForHeight(height);
    const fpsNum = typeof fmt.fps === "number" ? fmt.fps : undefined;
    const fpsLabel = fpsNum && fpsNum > 30 ? ` ${fpsNum}fps` : "";
    byHeight.set(height, {
      tbr,
      fmt: {
        height,
        width,
        qualityBadge: badge,
        label: `${badge} • ${width}x${height}${fpsLabel}`,
        resolution: `${width}x${height}`,
        formatId: typeof fmt.format_id === "string" ? fmt.format_id : undefined,
        fps: fpsNum,
      },
    });
  }
  const formats = [...byHeight.values()].map((item) => item.fmt).sort((a, b) => b.height - a.height);
  const heatmap = Array.isArray(parsed.heatmap) ? (parsed.heatmap as FootageHeatmapPoint[]) : [];
  const timestamp = typeof parsed.timestamp === "number" ? parsed.timestamp : undefined;
  return { formats, heatmap, timestamp };
}

function extractContinuationToken(data: Record<string, unknown>): string | null {
  const scanItems = (items: unknown): string | null => {
    if (!Array.isArray(items)) return null;
    for (let i = items.length - 1; i >= 0; i -= 1) {
      const renderer = (items[i] as Record<string, unknown> | undefined)?.continuationItemRenderer as
        | Record<string, unknown>
        | undefined;
      const endpoint = renderer?.continuationEndpoint as Record<string, unknown> | undefined;
      const button = renderer?.button as Record<string, unknown> | undefined;
      const buttonRenderer = button?.buttonRenderer as Record<string, unknown> | undefined;
      const cmd = (endpoint?.continuationCommand ??
        (buttonRenderer?.command as Record<string, unknown> | undefined)?.continuationCommand) as
        | Record<string, unknown>
        | undefined;
      if (typeof cmd?.token === "string" && cmd.token.length > 10) return cmd.token;
    }
    return null;
  };

  const primary = (
    ((data.contents as Record<string, unknown> | undefined)?.twoColumnSearchResultsRenderer as
      | Record<string, unknown>
      | undefined)?.primaryContents as Record<string, unknown> | undefined
  )?.sectionListRenderer as Record<string, unknown> | undefined;
  const fromPrimary = scanItems(primary?.contents);
  if (fromPrimary) return fromPrimary;

  if (Array.isArray(data.onResponseReceivedCommands)) {
    for (const cmd of data.onResponseReceivedCommands) {
      const action = (cmd as Record<string, unknown> | undefined)?.appendContinuationItemsAction as
        | Record<string, unknown>
        | undefined;
      const token = scanItems(action?.continuationItems);
      if (token) return token;
    }
  }
  return null;
}

function parseInnerTubeResponse(data: Record<string, unknown>): {
  items: InnerTubeItem[];
  continuationToken: string | null;
} {
  const items: InnerTubeItem[] = [];
  const seen = new Set<string>();
  const primaryToken = extractContinuationToken(data);
  let fallbackToken: string | null = null;
  const nowSec = Math.floor(Date.now() / 1000);

  const walk = (node: unknown, depth = 0): void => {
    if (!node || typeof node !== "object" || depth > 22) return;
    if (Array.isArray(node)) {
      for (const child of node) walk(child, depth + 1);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (obj.gridShelfViewModel || obj.reelShelfRenderer || obj.reelItemRenderer || obj.shortsLockupViewModel) {
      return;
    }
    if (obj.videoRenderer && typeof obj.videoRenderer === "object") {
      const v = obj.videoRenderer as Record<string, unknown>;
      const videoId = String(v.videoId || "").trim();
      if (VIDEO_ID_RE.test(videoId) && !seen.has(videoId)) {
        const overlays = Array.isArray(v.thumbnailOverlays) ? v.thumbnailOverlays : [];
        const timeOverlay = overlays.find(
          (o) => o && typeof o === "object" && "thumbnailOverlayTimeStatusRenderer" in o,
        ) as Record<string, unknown> | undefined;
        const durationRaw =
          readYtText(v.lengthText) ||
          readYtText((timeOverlay?.thumbnailOverlayTimeStatusRenderer as Record<string, unknown> | undefined)?.text);
        const durationSec = parseClockDuration(durationRaw);
        if (durationSec <= 0) return;

        const nav = v.navigationEndpoint as Record<string, unknown> | undefined;
        const navUrl = String(
          ((nav?.commandMetadata as Record<string, unknown> | undefined)?.webCommandMetadata as
            | Record<string, unknown>
            | undefined)?.url || "",
        );
        const isShortHint = Boolean(nav?.reelWatchEndpoint) || navUrl.includes("/shorts/");
        const viewText = readYtText(v.viewCountText) || readYtText(v.shortViewCountText);
        const pubText = readYtText(v.publishedTimeText);
        seen.add(videoId);
        items.push({
          id: videoId,
          title: readYtText(v.title) || "Untitled Video",
          channelTitle: readYtText(v.ownerText) || readYtText(v.longBylineText) || readYtText(v.shortBylineText),
          durationSec,
          durationRaw,
          thumbnail: pickThumbnail((v.thumbnail as Record<string, unknown> | undefined)?.thumbnails, videoId),
          views: parseViewsCount(viewText),
          publishedAt: parseRelativeTime(pubText, nowSec),
          isShortHint: isShortHint || (durationSec > 0 && durationSec <= 60),
        });
      }
      return;
    }
    if (obj.continuationItemRenderer && typeof obj.continuationItemRenderer === "object") {
      const token = extractContinuationToken({
        onResponseReceivedCommands: [{ appendContinuationItemsAction: { continuationItems: [obj] } }],
      });
      if (token) fallbackToken = token;
      return;
    }
    for (const key of Object.keys(obj)) {
      walk(obj[key], depth + 1);
    }
  };

  walk(data, 0);
  return { items, continuationToken: primaryToken || fallbackToken };
}

export interface FootageYtDlpRunner {
  search(params: FootageSearchRequest): Promise<FootageSearchResultItem[]>;
  getHeatmap(videoId: string, refresh?: boolean): Promise<FootageHeatmapPoint[]>;
  getFormats(videoId: string): Promise<FootageFormat[]>;
  getPublishDates(ids: readonly string[]): Promise<Record<string, number>>;
  resolveBinary(): string | null;
  getJsRuntimeArgs(): string[];
  dispose(): void;
}

export function createFootageYtDlpRunner(deps: YtDlpRunnerDeps): FootageYtDlpRunner {
  const fsImpl = deps.fs ?? nodeFs;
  const fetchImpl = deps.fetch ?? globalThis.fetch;
  const env = deps.env ?? process.env;
  const platform = deps.platform ?? process.platform;
  const cwd = deps.cwd ?? process.cwd();

  const heatmapCacheDir = path.join(deps.paths.cacheDir, "heatmap_cache");
  const publishCacheDir = path.join(deps.paths.cacheDir, "publish_cache");
  const heatmapMem = new Map<string, FootageHeatmapPoint[]>();
  const publishMem = new Map<string, number>();
  const videoInfoMem = new Map<string, { info: VideoInfoResult; expiresAt: number }>();
  const inFlightInfo = new Map<string, Promise<VideoInfoResult | null>>();
  const innerTubeCache = new Map<string, InnerTubeSession>();
  const activeControllers = new Set<AbortController>();
  const infoQueue: Array<() => void> = [];
  let activeInfoCount = 0;
  let cachedJsRuntimeArgs: string[] | null = null;
  let disposed = false;

  const getJsRuntimeArgs = (): string[] => {
    if (cachedJsRuntimeArgs !== null) return cachedJsRuntimeArgs;
    cachedJsRuntimeArgs = detectJsRuntimeArgs(deps.paths, env, fsImpl, platform);
    return cachedJsRuntimeArgs;
  };

  const getCachedPublishAt = (videoId: string): number | null => {
    if (!VIDEO_ID_RE.test(videoId)) return null;
    const memHit = publishMem.get(videoId);
    if (memHit !== undefined) return memHit;
    const diskPath = resolveContainedPath(path.join(publishCacheDir, `${videoId}.json`), [publishCacheDir], fsImpl);
    if (!diskPath || !fsImpl.existsSync(diskPath)) return null;
    try {
      const parsed = JSON.parse(fsImpl.readFileSync(diskPath, "utf-8")) as { publishedAt?: unknown };
      if (typeof parsed.publishedAt === "number") {
        publishMem.set(videoId, parsed.publishedAt);
        return parsed.publishedAt;
      }
    } catch {
      // Ignore corrupt publish cache.
    }
    return null;
  };

  const writePublishCache = (videoId: string, publishedAt: number): void => {
    if (!VIDEO_ID_RE.test(videoId) || !Number.isFinite(publishedAt)) return;
    publishMem.set(videoId, publishedAt);
    try {
      if (!fsImpl.existsSync(publishCacheDir)) fsImpl.mkdirSync(publishCacheDir, { recursive: true });
      const target = resolveContainedPath(path.join(publishCacheDir, `${videoId}.json`), [publishCacheDir], fsImpl);
      if (!target) return;
      fsImpl.writeFileSync(
        target,
        JSON.stringify({ videoId, publishedAt, savedAt: Date.now() }),
        "utf-8",
      );
    } catch {
      // Best-effort cache write.
    }
  };

  const acquireInfoSlot = async (): Promise<void> => {
    if (activeInfoCount < 2) {
      activeInfoCount += 1;
      return;
    }
    await new Promise<void>((resolve) => infoQueue.push(resolve));
  };

  const releaseInfoSlot = (): void => {
    const next = infoQueue.shift();
    if (next) next();
    else activeInfoCount = Math.max(0, activeInfoCount - 1);
  };

  const fetchVideoInfoFromYtDlp = async (videoId: string): Promise<VideoInfoResult | null> => {
    if (disposed || !SAFE_VIDEO_ID_RE.test(videoId)) return null;
    const bin = resolveYtDlpBin(deps.paths, fsImpl, platform, cwd);
    if (!bin) return null;

    await acquireInfoSlot();
    if (disposed) {
      releaseInfoSlot();
      return null;
    }
    const controller = new AbortController();
    activeControllers.add(controller);
    try {
      const result = await spawnWithAbort(
        bin,
        [
          ...getJsRuntimeArgs(),
          "--skip-download",
          "--dump-single-json",
          "--no-playlist",
          "--",
          `https://www.youtube.com/watch?v=${videoId}`,
        ],
        {
          timeoutMs: YT_DLP_TIMEOUT_MS,
          signal: controller.signal,
          spawnFn: deps.spawnFn,
          env,
        },
      );
      if (!result.stdout.trim()) return null;
      return parseYtDlpInfoJson(result.stdout);
    } catch {
      return null;
    } finally {
      activeControllers.delete(controller);
      releaseInfoSlot();
    }
  };

  const getVideoInfo = (rawVideoId: string, refresh = false): Promise<VideoInfoResult | null> => {
    const videoId = rawVideoId.replace(/^vid_/, "").trim();
    if (!videoId || !SAFE_VIDEO_ID_RE.test(videoId)) return Promise.resolve(null);
    if (!refresh) {
      const mem = videoInfoMem.get(videoId);
      if (mem && mem.expiresAt > Date.now()) return Promise.resolve(mem.info);
    }
    const existing = inFlightInfo.get(videoId);
    if (existing) return existing;

    const promise = fetchVideoInfoFromYtDlp(videoId)
      .then((info) => {
        if (info) {
          videoInfoMem.set(videoId, { info, expiresAt: Date.now() + VIDEO_INFO_MEM_TTL_MS });
        }
        return info;
      })
      .finally(() => {
        inFlightInfo.delete(videoId);
      });
    inFlightInfo.set(videoId, promise);
    return promise;
  };

  const pruneInnerTubeCache = (): void => {
    const now = Date.now();
    for (const [k, v] of innerTubeCache.entries()) {
      if (now - v.updatedAt > INNERTUBE_CACHE_TTL_MS) innerTubeCache.delete(k);
    }
    while (innerTubeCache.size > INNERTUBE_MAX_CACHE) {
      const oldest = innerTubeCache.keys().next().value;
      if (!oldest) break;
      innerTubeCache.delete(oldest);
    }
  };

  const fetchInnerTubePage = async (query: string, params: string, continuation: string | null) => {
    const controller = new AbortController();
    activeControllers.add(controller);
    const timer = setTimeout(() => controller.abort(), 8_000);
    timer.unref?.();
    try {
      const payload: Record<string, unknown> = { context: { client: INNERTUBE_CLIENT } };
      if (continuation) payload.continuation = continuation;
      else {
        payload.query = query;
        if (params) payload.params = params;
      }
      const res = await fetchImpl(INNERTUBE_URL, {
        method: "POST",
        headers: INNERTUBE_HEADERS,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const json = (await res.json()) as Record<string, unknown>;
      return parseInnerTubeResponse(json);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      activeControllers.delete(controller);
    }
  };

  const advanceInnerTubeSession = async (session: InnerTubeSession): Promise<boolean> => {
    if (session.exhausted) return false;
    if (session.inFlightPage) return session.inFlightPage;
    const isInitial = session.items.length === 0 && !session.continuationToken;
    if (!isInitial && !session.continuationToken) {
      session.exhausted = true;
      return false;
    }
    const promise = (async () => {
      const page = await fetchInnerTubePage(session.query, session.params, isInitial ? null : session.continuationToken);
      if (!page) return false;
      let added = 0;
      for (const item of page.items) {
        if (!session.seenIds.has(item.id)) {
          session.seenIds.add(item.id);
          session.items.push(item);
          added += 1;
        }
      }
      session.continuationToken = page.continuationToken;
      session.consecutiveEmptyPages = added === 0 ? session.consecutiveEmptyPages + 1 : 0;
      if (!page.continuationToken || session.consecutiveEmptyPages >= 5) {
        session.exhausted = true;
      }
      session.updatedAt = Date.now();
      return true;
    })().finally(() => {
      session.inFlightPage = undefined;
    });
    session.inFlightPage = promise;
    return promise;
  };

  const searchShortsHtml = async (keyword: string, limit: number): Promise<FootageSearchResultItem[]> => {
    const controller = new AbortController();
    activeControllers.add(controller);
    const timer = setTimeout(() => controller.abort(), 6_000);
    timer.unref?.();
    try {
      const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${keyword} #shorts`)}`;
      const res = await fetchImpl(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9",
        },
        signal: controller.signal,
      });
      if (!res.ok) return [];
      const html = await res.text();
      const regex =
        /"shortsLockupViewModel":\{"entityId":"shorts-shelf-item-([a-zA-Z0-9_-]{11})","accessibilityText":"([^"]+)"[\s\S]*?"sources":\[\{"url":"([^"]+)"/g;
      const results: FootageSearchResultItem[] = [];
      const seen = new Set<string>();
      let match: RegExpExecArray | null;
      while ((match = regex.exec(html)) !== null && results.length < limit) {
        const videoId = match[1]!;
        if (seen.has(videoId)) continue;
        seen.add(videoId);
        const accessText = match[2] || "";
        const thumb = (match[3] || "").replace(/\\u0026/g, "&");
        const parts = accessText.split(/,\s*|\s*–\s*|\s*-\s*/);
        const title = parts[0] || "YouTube Short";
        const viewsPart = parts.find((p) => /views?|lượt xem/i.test(p)) || "";
        results.push({
          id: `vid_${videoId}`,
          videoId,
          title,
          channelTitle: "YouTube Creator",
          duration: "0:59",
          durationSec: 59,
          thumbnail: thumb,
          viewCount: formatCompactViewsText(viewsPart),
          publishedAt: null,
          resolutionBadge: "9:16",
          isShort: true,
          viralScore: 95,
          selected: false,
          cutScenes: [],
        });
      }
      return results;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
      activeControllers.delete(controller);
    }
  };

  const searchViaInnerTube = async (params: FootageSearchRequest): Promise<FootageSearchResultItem[] | null> => {
    const keyword = params.keyword.trim();
    if (!keyword || params.channelLink?.trim()) return null;
    pruneInnerTubeCache();

    const timeRange = params.timeRange || (params.filterLatest ? "1m" : undefined);
    const spEncoded = timeRange ? TIME_RANGE_SP[timeRange] : undefined;
    const sp = spEncoded ? decodeURIComponent(spEncoded) : "EgIQAQ==";
    const cacheKey = `${keyword.toLowerCase()}||${sp}`;
    const limit = Math.max(1, Number(params.limit) || 10);
    const offset = Math.max(0, Number(params.offset) || 0);
    const existingSet = new Set((params.existingIds ?? []).map((id) => String(id).replace(/^vid_/, "").trim()));
    const bounds = computeDurationBounds(params);
    const durationActive = bounds.min > 0 || bounds.max < Number.POSITIVE_INFINITY;
    const dateWindow = computeDateWindow(params, timeRange, Math.floor(Date.now() / 1000));

    let session = innerTubeCache.get(cacheKey);
    const isFreshReset = offset === 0 && existingSet.size === 0;
    if (!session || (isFreshReset && Date.now() - session.createdAt > 120_000)) {
      session = {
        key: cacheKey,
        query: keyword,
        params: sp,
        items: [],
        seenIds: new Set(),
        continuationToken: null,
        consecutiveEmptyPages: 0,
        exhausted: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      innerTubeCache.set(cacheKey, session);
    } else {
      session.updatedAt = Date.now();
    }

    const collectFiltered = (): Array<FootageSearchResultItem & { viewsRaw: number }> => {
      const out: Array<FootageSearchResultItem & { viewsRaw: number }> = [];
      for (const item of session!.items) {
        if (existingSet.has(item.id)) continue;
        if (durationActive && (!item.durationSec || item.durationSec < bounds.min || item.durationSec > bounds.max)) {
          continue;
        }
        const pubAt = getCachedPublishAt(item.id) ?? item.publishedAt;
        if (
          dateWindow &&
          (pubAt === null ||
            (dateWindow.from !== undefined && pubAt < dateWindow.from) ||
            (dateWindow.to !== undefined && pubAt > dateWindow.to))
        ) {
          continue;
        }
        const isShort = item.isShortHint || (item.durationSec > 0 && item.durationSec <= 60);
        out.push({
          id: `vid_${item.id}`,
          videoId: item.id,
          title: item.title,
          channelTitle: item.channelTitle,
          duration: formatDuration(item.durationSec, item.durationRaw),
          durationSec: item.durationSec,
          thumbnail: item.thumbnail,
          viewCount: formatViews(item.views),
          publishedAt: pubAt,
          resolutionBadge: isShort ? "9:16" : "16:9",
          isShort,
          viralScore: Math.min(100, Math.round(item.views / 10_000)),
          viewsRaw: item.views,
          selected: false,
          cutScenes: [],
        });
      }
      return out;
    };

    const maxPages =
      existingSet.size > 0 && session.items.length === 0
        ? Math.min(12, Math.ceil(existingSet.size / 10) + 3)
        : durationActive || dateWindow || params.filterMostViewed
          ? 6
          : 4;
    const targetCount = params.filterMostViewed ? Math.max(limit * 2, 25) : limit;
    let pagesFetched = 0;
    let filtered = collectFiltered();

    while (filtered.length < targetCount && !session.exhausted && pagesFetched < maxPages) {
      const ok = await advanceInnerTubeSession(session);
      pagesFetched += 1;
      if (!ok) {
        if (session.items.length === 0) {
          innerTubeCache.delete(cacheKey);
          return null;
        }
        break;
      }
      filtered = collectFiltered();
    }

    if (session.items.length === 0) {
      innerTubeCache.delete(cacheKey);
      return null;
    }
    if (params.filterMostViewed) {
      filtered.sort((a, b) => b.viewsRaw - a.viewsRaw);
    }
    const sliced = filtered.slice(0, limit);
    if (!session.exhausted && session.continuationToken && filtered.length - sliced.length < 15) {
      void advanceInnerTubeSession(session).catch(() => undefined);
    }
    return sliced;
  };

  const searchViaYtDlp = async (params: FootageSearchRequest): Promise<FootageSearchResultItem[]> => {
    const keyword = params.keyword.trim();
    if (!keyword || disposed) return [];
    const bin = resolveYtDlpBin(deps.paths, fsImpl, platform, cwd);
    if (!bin) return [];

    const limit = Math.max(1, Number(params.limit) || 10);
    const offset = Math.max(0, Number(params.offset) || 0);
    const bounds = computeDurationBounds(params);
    const durationActive = bounds.min > 0 || bounds.max < Number.POSITIVE_INFINITY;
    const timeRange = params.timeRange || (params.filterLatest ? "1m" : undefined);
    const dateWindow = computeDateWindow(params, timeRange, Math.floor(Date.now() / 1000));
    const strict = durationActive || Boolean(dateWindow);
    const fetchCount = Math.min(200, Math.max(25, Math.ceil((offset + limit) * (strict ? 4 : 1.5)) + 10));

    const rawChannelLink = params.channelLink?.trim();
    const channelLink =
      rawChannelLink && /^https:\/\/(?:www\.|m\.)?youtube\.com\/[A-Za-z0-9@._~:/?#[\]@!$&'()*+,;=%-]+$/i.test(rawChannelLink)
        ? rawChannelLink
        : undefined;
    const sp = timeRange ? TIME_RANGE_SP[timeRange] : undefined;
    const targetUrl = channelLink
      ? `${channelLink.replace(/\/+$/, "")}/search?query=${encodeURIComponent(keyword)}`
      : sp
        ? `https://www.youtube.com/results?search_query=${encodeURIComponent(keyword)}&sp=${sp}`
        : `ytsearch${fetchCount}:${keyword}`;

    const args = [
      "--flat-playlist",
      "--dump-json",
      "--no-warnings",
      "--skip-download",
      "--no-playlist",
      "--extractor-args",
      "youtubetab:approximate_date",
      "--extractor-args",
      "youtube:lang=en",
    ];
    if (!targetUrl.startsWith("ytsearch")) {
      args.push("--playlist-items", `1:${fetchCount}`);
    }
    args.push("--", targetUrl);

    const controller = new AbortController();
    activeControllers.add(controller);
    try {
      const { stdout } = await spawnWithAbort(bin, args, {
        timeoutMs: YT_DLP_SEARCH_TIMEOUT_MS,
        signal: controller.signal,
        spawnFn: deps.spawnFn,
        env,
      });
      const existingSet = new Set((params.existingIds ?? []).map((id) => String(id).replace(/^vid_/, "").trim()));
      const items: Array<FootageSearchResultItem & { viewsRaw: number }> = [];

      for (const line of stdout.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        let entry: Record<string, unknown>;
        try {
          entry = JSON.parse(trimmed) as Record<string, unknown>;
        } catch {
          continue;
        }
        const entryId = typeof entry.id === "string" ? entry.id : "";
        if (!entryId || existingSet.has(entryId)) continue;
        const durationSec = Number(entry.duration) || 0;
        if (durationActive && (!durationSec || durationSec < bounds.min || durationSec > bounds.max)) continue;

        let publishedAt = getCachedPublishAt(entryId);
        if (publishedAt === null) {
          if (typeof entry.timestamp === "number") publishedAt = Math.floor(entry.timestamp);
          else if (typeof entry.upload_date === "string" && /^\d{8}$/.test(entry.upload_date)) {
            const d = entry.upload_date;
            publishedAt = Math.floor(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)) / 1000);
          }
        }
        if (
          dateWindow &&
          (publishedAt === null ||
            (dateWindow.from !== undefined && publishedAt < dateWindow.from) ||
            (dateWindow.to !== undefined && publishedAt > dateWindow.to))
        ) {
          continue;
        }

        const views = Number(entry.view_count) || 0;
        const isShort = durationSec > 0 && durationSec <= 60;
        items.push({
          id: `vid_${entryId}`,
          videoId: entryId,
          title: typeof entry.title === "string" && entry.title ? entry.title : "Untitled Video",
          channelTitle: String(entry.channel || entry.uploader || ""),
          duration: formatDuration(durationSec, typeof entry.duration_string === "string" ? entry.duration_string : ""),
          durationSec,
          thumbnail: pickThumbnail(entry.thumbnails, entryId),
          viewCount: formatViews(views),
          publishedAt,
          resolutionBadge: isShort ? "9:16" : "16:9",
          isShort,
          viralScore: Math.min(100, Math.round(views / 10_000)),
          viewsRaw: views,
          selected: false,
          cutScenes: [],
        });
        if (!params.filterMostViewed && items.length >= limit) break;
      }

      if (params.filterMostViewed) {
        items.sort((a, b) => b.viewsRaw - a.viewsRaw);
        items.splice(limit);
      }
      return items;
    } catch {
      return [];
    } finally {
      activeControllers.delete(controller);
    }
  };

  return {
    async search(params: FootageSearchRequest): Promise<FootageSearchResultItem[]> {
      const keyword = String(params.keyword || "").trim();
      if (!keyword) return [];
      const limit = Number(params.limit) || Number(params.videoCount) || 10;
      if (params.videoType === "short") {
        const shorts = await searchShortsHtml(keyword, limit);
        if (shorts.length > 0) return shorts;
      }
      const innerTube = await searchViaInnerTube(params);
      if (innerTube !== null) return innerTube;
      return searchViaYtDlp(params);
    },

    async getHeatmap(rawVideoId: string, refresh = false): Promise<FootageHeatmapPoint[]> {
      const videoId = rawVideoId.replace(/^vid_/, "").trim();
      if (!videoId || !SAFE_VIDEO_ID_RE.test(videoId)) return [];

      const diskPath = resolveContainedPath(path.join(heatmapCacheDir, `${videoId}.json`), [heatmapCacheDir], fsImpl);
      if (!refresh) {
        const mem = heatmapMem.get(videoId);
        if (mem) return mem;
        if (diskPath && fsImpl.existsSync(diskPath)) {
          try {
            const stat = fsImpl.statSync(diskPath);
            const parsed = JSON.parse(fsImpl.readFileSync(diskPath, "utf-8")) as
              | FootageHeatmapPoint[]
              | { heatmap?: unknown; fetchedAt?: unknown };
            const points = Array.isArray(parsed)
              ? parsed
              : Array.isArray(parsed?.heatmap)
                ? (parsed.heatmap as FootageHeatmapPoint[])
                : null;
            const fetchedAt = !Array.isArray(parsed) && typeof parsed?.fetchedAt === "number" ? parsed.fetchedAt : stat.mtimeMs;
            if (points !== null && Date.now() - fetchedAt < HEATMAP_DISK_TTL_MS) {
              heatmapMem.set(videoId, points);
              return points;
            }
          } catch {
            // Fall through to fresh fetch.
          }
        }
      }

      const info = await getVideoInfo(videoId, refresh);
      if (!info) return [];
      const heatmap = info.heatmap ?? [];
      if (info.timestamp) writePublishCache(videoId, info.timestamp);
      heatmapMem.set(videoId, heatmap);
      try {
        if (!fsImpl.existsSync(heatmapCacheDir)) fsImpl.mkdirSync(heatmapCacheDir, { recursive: true });
        if (diskPath) {
          fsImpl.writeFileSync(diskPath, JSON.stringify({ videoId, fetchedAt: Date.now(), heatmap }, null, 2), "utf-8");
        }
      } catch {
        // Best-effort cache write.
      }
      return heatmap;
    },

    async getFormats(rawVideoId: string): Promise<FootageFormat[]> {
      const videoId = rawVideoId.replace(/^vid_/, "").trim();
      if (!videoId || !SAFE_VIDEO_ID_RE.test(videoId)) return DEFAULT_FORMATS;
      const info = await getVideoInfo(videoId);
      return info && info.formats.length > 0 ? info.formats : DEFAULT_FORMATS;
    },

    async getPublishDates(ids: readonly string[]): Promise<Record<string, number>> {
      const uniqueIds = [...new Set(ids.map((id) => String(id).trim()))]
        .filter((id) => VIDEO_ID_RE.test(id))
        .slice(0, 30);
      const result: Record<string, number> = {};
      for (const id of uniqueIds) {
        const ts = getCachedPublishAt(id);
        if (ts !== null) result[id] = ts;
      }
      return result;
    },

    resolveBinary: () => resolveYtDlpBin(deps.paths, fsImpl, platform, cwd),
    getJsRuntimeArgs,

    dispose(): void {
      disposed = true;
      for (const controller of activeControllers) {
        controller.abort();
      }
      activeControllers.clear();
      heatmapMem.clear();
      publishMem.clear();
      videoInfoMem.clear();
      inFlightInfo.clear();
      innerTubeCache.clear();
      while (infoQueue.length > 0) {
        const resolve = infoQueue.shift();
        resolve?.();
      }
    },
  };
}
