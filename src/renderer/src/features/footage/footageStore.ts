import type {
  FootageCutInput,
  FootageCutJob,
  FootageFormat,
  FootageHeatmapPoint,
  FootageProjectDetail,
  FootageProjectSummary,
  FootageSearchResultItem,
} from "../../../../shared/contracts/http/schemas";
import { ApiClientError } from "../../api/client";
import { generateDefaultProjectName } from "../../state/projects";
import { createReducerStore } from "../../state/store";

export type FootageVideoFormat = "all" | "long" | "short";
export type FootageTimeRange = "" | "24h" | "1w" | "1m" | "3m" | "6m" | "1y";
export type FootageDurationRange = "" | "under_1m" | "1_10m" | "10_20m" | "over_20m";
export type FootageLanguageFilter = "" | "vi" | "en";
export type FootageSortMode = "relevance" | "latest" | "most_viewed";
export type FootageSseStatus = "idle" | "connecting" | "open" | "error";

export interface FootageCutItem extends FootageCutInput {
  id: string;
  videoId: string;
  videoTitle: string;
  startTime: number;
  endTime: number;
  duration: number;
  qualityHeight: number;
  cutIndex: number;
}

export interface FootageSearchFilters {
  keywords: string;
  format: FootageVideoFormat;
  timeRange: FootageTimeRange;
  durationRange: FootageDurationRange;
  language: FootageLanguageFilter;
  channelLink: string;
  sort: FootageSortMode;
}

export interface FootageState {
  projects: FootageProjectSummary[];
  projectsLoading: boolean;
  projectsError: string | null;
  projectFilter: string;
  selectedProjectIds: string[];
  activeProjectId: string | null;
  activeProject: FootageProjectDetail | null;
  filters: FootageSearchFilters;
  searchResults: FootageSearchResultItem[];
  selectedVideo: FootageSearchResultItem | null;
  formats: FootageFormat[];
  selectedQualityHeight: number;
  heatmap: FootageHeatmapPoint[];
  cuts: FootageCutItem[];
  jobs: FootageCutJob[];
  sseStatus: FootageSseStatus;
}

export type FootageAction =
  | { type: "set_projects_loading"; loading: boolean }
  | { type: "set_projects_error"; error: string | null }
  | { type: "set_projects"; projects: FootageProjectSummary[] }
  | { type: "upsert_project"; project: FootageProjectSummary }
  | { type: "remove_projects"; ids: string[] }
  | { type: "set_project_filter"; filter: string }
  | { type: "toggle_project_selection"; id: string }
  | { type: "clear_project_selection" }
  | { type: "open_project"; projectId: string; summary?: FootageProjectSummary | null }
  | { type: "set_project_detail"; project: FootageProjectDetail }
  | { type: "close_project" }
  | { type: "update_filters"; patch: Partial<FootageSearchFilters> }
  | { type: "set_search_results"; results: FootageSearchResultItem[] }
  | { type: "select_video"; video: FootageSearchResultItem | null }
  | { type: "set_formats"; formats: FootageFormat[] }
  | { type: "set_quality_height"; height: number }
  | { type: "set_heatmap"; heatmap: FootageHeatmapPoint[] }
  | { type: "set_cuts"; cuts: FootageCutItem[] }
  | { type: "add_cut"; cut: FootageCutItem }
  | { type: "update_cut"; id: string; patch: Partial<FootageCutItem> }
  | { type: "remove_cut"; id: string }
  | { type: "set_jobs"; jobs: FootageCutJob[] }
  | { type: "upsert_job"; job: FootageCutJob }
  | { type: "mark_job_cancelled"; jobId: string }
  | { type: "set_sse_status"; status: FootageSseStatus };

export const DEFAULT_FOOTAGE_FILTERS: FootageSearchFilters = {
  keywords: "",
  format: "all",
  timeRange: "",
  durationRange: "",
  language: "en",
  channelLink: "",
  sort: "relevance",
};

export function createInitialFootageState(): FootageState {
  return {
    projects: [],
    projectsLoading: false,
    projectsError: null,
    projectFilter: "",
    selectedProjectIds: [],
    activeProjectId: null,
    activeProject: null,
    filters: { ...DEFAULT_FOOTAGE_FILTERS },
    searchResults: [],
    selectedVideo: null,
    formats: [],
    selectedQualityHeight: 1080,
    heatmap: [],
    cuts: [],
    jobs: [],
    sseStatus: "idle",
  };
}

function pruneSelectedIds(selectedIds: string[], projects: readonly FootageProjectSummary[]): string[] {
  if (selectedIds.length === 0) return selectedIds;
  const live = new Set(projects.map((p) => p.id));
  const next = selectedIds.filter((id) => live.has(id));
  return next.length === selectedIds.length ? selectedIds : next;
}

export function extractCutsFromProject(project: FootageProjectDetail | null): FootageCutItem[] {
  if (!project || !Array.isArray(project.cuts)) return [];
  const cuts: FootageCutItem[] = [];
  for (let i = 0; i < project.cuts.length; i += 1) {
    const raw = project.cuts[i];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const item = raw as Record<string, unknown>;
    const videoId = String(item.videoId ?? "").replace(/^vid_/, "").trim();
    const startTime = Number(item.startTime);
    const endTime = Number(item.endTime);
    if (!videoId || !Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime <= startTime) {
      continue;
    }
    const id = typeof item.id === "string" && item.id.trim() ? item.id.trim() : `cut_${videoId}_${i + 1}`;
    cuts.push({
      id,
      videoId,
      videoTitle:
        typeof item.videoTitle === "string" && item.videoTitle.trim()
          ? item.videoTitle.trim()
          : typeof item.title === "string" && item.title.trim()
            ? item.title.trim()
            : videoId,
      startTime,
      endTime,
      duration: Number.isFinite(Number(item.duration)) ? Number(item.duration) : Math.max(0.5, endTime - startTime),
      qualityHeight: Number.isFinite(Number(item.qualityHeight)) ? Number(item.qualityHeight) : 1080,
      cutIndex: Number.isFinite(Number(item.cutIndex)) && Number(item.cutIndex) > 0 ? Number(item.cutIndex) : i + 1,
      filePath: typeof item.filePath === "string" && item.filePath.trim() ? item.filePath.trim() : undefined,
      thumbnail: typeof item.thumbnail === "string" && item.thumbnail.trim() ? item.thumbnail.trim() : undefined,
    });
  }
  return cuts;
}

export function footageReducer(state: FootageState, action: FootageAction): FootageState {
  switch (action.type) {
    case "set_projects_loading":
      return state.projectsLoading === action.loading ? state : { ...state, projectsLoading: action.loading };
    case "set_projects_error":
      return state.projectsError === action.error ? state : { ...state, projectsError: action.error };
    case "set_projects":
      return {
        ...state,
        projects: action.projects,
        selectedProjectIds: pruneSelectedIds(state.selectedProjectIds, action.projects),
      };
    case "upsert_project": {
      const next = [action.project, ...state.projects.filter((p) => p.id !== action.project.id)];
      return { ...state, projects: next };
    }
    case "remove_projects": {
      const removed = new Set(action.ids);
      return {
        ...state,
        projects: state.projects.filter((p) => !removed.has(p.id)),
        selectedProjectIds: state.selectedProjectIds.filter((id) => !removed.has(id)),
        activeProjectId:
          state.activeProjectId && removed.has(state.activeProjectId) ? null : state.activeProjectId,
        activeProject:
          state.activeProject && removed.has(state.activeProject.id) ? null : state.activeProject,
      };
    }
    case "set_project_filter":
      return state.projectFilter === action.filter ? state : { ...state, projectFilter: action.filter };
    case "toggle_project_selection": {
      const exists = state.selectedProjectIds.includes(action.id);
      return {
        ...state,
        selectedProjectIds: exists
          ? state.selectedProjectIds.filter((id) => id !== action.id)
          : [...state.selectedProjectIds, action.id],
      };
    }
    case "clear_project_selection":
      return state.selectedProjectIds.length === 0 ? state : { ...state, selectedProjectIds: [] };
    case "open_project":
      return {
        ...state,
        activeProjectId: action.projectId,
        activeProject: action.summary
          ? { id: action.summary.id, name: action.summary.name, projectDir: action.summary.projectDir }
          : { id: action.projectId },
        searchResults: [],
        selectedVideo: null,
        formats: [],
        heatmap: [],
        cuts: [],
        jobs: [],
        sseStatus: "idle",
      };
    case "set_project_detail":
      return {
        ...state,
        activeProjectId: action.project.id,
        activeProject: action.project,
        cuts: extractCutsFromProject(action.project),
      };
    case "close_project":
      if (
        state.activeProjectId === null &&
        state.activeProject === null &&
        state.searchResults.length === 0 &&
        state.selectedVideo === null &&
        state.formats.length === 0 &&
        state.heatmap.length === 0 &&
        state.cuts.length === 0 &&
        state.jobs.length === 0 &&
        state.sseStatus === "idle"
      ) {
        return state;
      }
      return {
        ...state,
        activeProjectId: null,
        activeProject: null,
        searchResults: [],
        selectedVideo: null,
        formats: [],
        heatmap: [],
        cuts: [],
        jobs: [],
        sseStatus: "idle",
      };
    case "update_filters":
      return { ...state, filters: { ...state.filters, ...action.patch } };
    case "set_search_results":
      return { ...state, searchResults: action.results };
    case "select_video":
      return {
        ...state,
        selectedVideo: action.video,
        formats: [],
        heatmap: [],
      };
    case "set_formats": {
      const firstHeight = action.formats[0]?.height;
      return {
        ...state,
        formats: action.formats,
        selectedQualityHeight: firstHeight && firstHeight > 0 ? firstHeight : state.selectedQualityHeight,
      };
    }
    case "set_quality_height":
      return state.selectedQualityHeight === action.height
        ? state
        : { ...state, selectedQualityHeight: action.height };
    case "set_heatmap":
      return { ...state, heatmap: action.heatmap };
    case "set_cuts":
      return { ...state, cuts: action.cuts };
    case "add_cut":
      return { ...state, cuts: [...state.cuts, action.cut] };
    case "update_cut":
      return {
        ...state,
        cuts: state.cuts.map((c) => (c.id === action.id ? { ...c, ...action.patch } : c)),
      };
    case "remove_cut":
      return { ...state, cuts: state.cuts.filter((c) => c.id !== action.id) };
    case "set_jobs":
      return { ...state, jobs: action.jobs };
    case "upsert_job": {
      const exists = state.jobs.some((j) => j.id === action.job.id);
      const nextJobs = exists
        ? state.jobs.map((j) => (j.id === action.job.id ? action.job : j))
        : [...state.jobs, action.job];
      const nextCuts =
        action.job.status === "completed" && action.job.filePath
          ? state.cuts.map((c) =>
              doesJobMatchCut(action.job, c) ? { ...c, filePath: action.job.filePath } : c,
            )
          : state.cuts;
      return { ...state, jobs: nextJobs, cuts: nextCuts };
    }
    case "mark_job_cancelled":
      return {
        ...state,
        jobs: state.jobs.map((j) =>
          j.id === action.jobId ? { ...j, status: "cancelled" } : j,
        ),
      };
    case "set_sse_status":
      return state.sseStatus === action.status ? state : { ...state, sseStatus: action.status };
  }
}

export function createFootageStore() {
  return createReducerStore(createInitialFootageState(), footageReducer);
}

export type FootageStore = ReturnType<typeof createFootageStore>;

// In-memory only: main clears localStorage shortly after boot.
export const footageStore = createFootageStore();

export function getDefaultFootageProjectName(
  projects: readonly FootageProjectSummary[],
  nowDate: Date = new Date(),
): string {
  return generateDefaultProjectName(
    projects.map((p) => p.name),
    nowDate,
  );
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

const FOOTAGE_HUB_PREFIX = "/projects/footage_hub/";
const STREAM_CUT_PATH = "/api/footage/stream-cut";
const PUBLIC_ZIP_PREFIX = "/public/";
const ENCODED_UNSAFE_RE = /%(?:25)*(?:2e|2f|5c|0[0-9a-f]|1[0-9a-f]|7f)/i;
const REMAINING_PERCENT_ENCODED_RE = /%[0-9a-f]{2}/i;
const SEGMENT_TRAVERSAL_RE = /(?:^|[\\/])\.\.(?:[\\/]|$)/;
const ALLOWED_STREAM_MEDIA_EXT_RE = /\.(mp4|webm|mov|mkv|avi|wav|mp3|m4a|jpg|jpeg|png|webp)$/i;
const TRAILING_CACHE_BUST_RE = /^([^?#]+)\?t=\d+$/;
const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{6,32}$/;

function hasSafePathSegments(relPath: string): boolean {
  if (!relPath) return false;
  return relPath.split("/").every((seg) => seg.length > 0 && seg !== "." && seg !== "..");
}

export function doesJobMatchCut(job: FootageCutJob, cut: FootageCutItem): boolean {
  // Never fall back to timestamp matching when cutId explicitly names another cut.
  if (job.cutId) return job.cutId === cut.id;
  if (!job.videoId || job.videoId !== cut.videoId) return false;
  if (
    job.qualityHeight !== undefined &&
    cut.qualityHeight !== undefined &&
    job.qualityHeight !== cut.qualityHeight
  ) {
    return false;
  }
  return (
    job.startTime !== undefined &&
    job.endTime !== undefined &&
    Math.abs(job.startTime - cut.startTime) < 0.01 &&
    Math.abs(job.endTime - cut.endTime) < 0.01
  );
}

/**
 * Strictly allows same-origin `/projects/footage_hub/<safe-rel-path>` with zero
 * leading/trailing whitespace, control chars, traversal, backslashes, encoded
 * control/traversal/double-encoded tokens, malformed `%`, dot/empty segments,
 * trailing slash, query strings, or hash fragments.
 */
export function isSafeLocalImageUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || !raw || raw !== raw.trim() || hasControlChars(raw)) return false;
  if (!raw.startsWith(FOOTAGE_HUB_PREFIX)) return false;
  if (raw.includes("?") || raw.includes("#") || raw.includes("\\")) return false;
  if (raw.endsWith("/") || SEGMENT_TRAVERSAL_RE.test(raw)) return false;
  if (!hasSafePathSegments(raw.slice(FOOTAGE_HUB_PREFIX.length))) return false;
  if (ENCODED_UNSAFE_RE.test(raw)) return false;
  try {
    const rawDecoded = decodeURIComponent(raw);
    if (REMAINING_PERCENT_ENCODED_RE.test(rawDecoded)) return false;
    const parsed = new URL(raw, "http://localhost");
    if (parsed.origin !== "http://localhost" || parsed.search || parsed.hash) return false;
    const decodedPath = decodeURIComponent(parsed.pathname);
    if (
      hasControlChars(decodedPath) ||
      REMAINING_PERCENT_ENCODED_RE.test(decodedPath) ||
      !decodedPath.startsWith(FOOTAGE_HUB_PREFIX) ||
      SEGMENT_TRAVERSAL_RE.test(decodedPath) ||
      decodedPath.includes("\\") ||
      decodedPath.endsWith("/")
    ) {
      return false;
    }
    return hasSafePathSegments(decodedPath.slice(FOOTAGE_HUB_PREFIX.length));
  } catch {
    return false;
  }
}

/**
 * Backend `resolveFootageThumbnail` appends `?t=<mtimeMs>` to footage cover URLs
 * served with `Cache-Control: immutable`. Validate the base path strictly, then
 * return the trimmed URL with its numeric cache-buster intact.
 */
export function resolveSafeFootageCoverUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const match = TRAILING_CACHE_BUST_RE.exec(trimmed);
  const candidate = match ? match[1]! : trimmed;
  return isSafeLocalImageUrl(candidate) ? trimmed : null;
}

/**
 * Strictly validates same-origin `/api/footage/stream-cut?path=<allowed-media-file>`
 * matching `src/backend/server.cjs` allowlist without traversal, UNC paths,
 * control chars, double-encoding, or cross-origin schemes.
 */
export function isSafeStreamCutUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || !raw || raw !== raw.trim() || hasControlChars(raw)) return false;
  if (!raw.startsWith(`${STREAM_CUT_PATH}?`) || raw.includes("#")) return false;
  if (raw.slice(0, STREAM_CUT_PATH.length).includes("\\")) return false;
  if (/%(?:25)*(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(raw)) return false;
  if (/%(?:25)+(?:2e|2f|5c)/i.test(raw)) return false;
  try {
    // Reject malformed percent escapes and double-encoding anywhere in the raw URL.
    const rawDecoded = decodeURIComponent(raw);
    if (REMAINING_PERCENT_ENCODED_RE.test(rawDecoded)) return false;
    const parsed = new URL(raw, "http://localhost");
    if (parsed.origin !== "http://localhost" || parsed.pathname !== STREAM_CUT_PATH || parsed.hash) {
      return false;
    }
    const keys = [...parsed.searchParams.keys()];
    if (keys.length !== 1 || keys[0] !== "path") return false;
    const filePath = parsed.searchParams.get("path") ?? "";
    if (!filePath || hasControlChars(filePath) || REMAINING_PERCENT_ENCODED_RE.test(filePath)) {
      return false;
    }
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(filePath) || /^(?:javascript|data|vbscript|file):/i.test(filePath)) {
      return false;
    }
    if (/^[\\/]{2}/.test(filePath) || SEGMENT_TRAVERSAL_RE.test(filePath)) return false;
    const parts = filePath.split(/[\\/]/);
    const innerParts = filePath.startsWith("/") ? parts.slice(1) : parts;
    if (innerParts.some((seg) => !seg || seg === "." || seg === "..")) return false;
    if (!ALLOWED_STREAM_MEDIA_EXT_RE.test(filePath)) return false;
    return true;
  } catch {
    return false;
  }
}

export function buildStreamCutUrl(filePath: string): string | null {
  const trimmed = filePath.trim();
  if (!trimmed) return null;
  const url = `${STREAM_CUT_PATH}?path=${encodeURIComponent(trimmed)}`;
  return isSafeStreamCutUrl(url) ? url : null;
}

export function isSafeZipDownloadUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || !raw || raw !== raw.trim() || hasControlChars(raw)) return false;
  if (!raw.startsWith(PUBLIC_ZIP_PREFIX)) return false;
  if (raw.includes("?") || raw.includes("#") || raw.includes("\\")) return false;
  if (raw.endsWith("/") || SEGMENT_TRAVERSAL_RE.test(raw)) return false;
  const rawFilename = raw.slice(PUBLIC_ZIP_PREFIX.length);
  if (!hasSafePathSegments(rawFilename) || rawFilename.includes("/")) return false;
  if (ENCODED_UNSAFE_RE.test(raw)) return false;
  try {
    const rawDecoded = decodeURIComponent(raw);
    if (REMAINING_PERCENT_ENCODED_RE.test(rawDecoded)) return false;
    const parsed = new URL(raw, "http://localhost");
    if (parsed.origin !== "http://localhost" || parsed.search || parsed.hash) return false;
    const decoded = decodeURIComponent(parsed.pathname);
    if (
      hasControlChars(decoded) ||
      REMAINING_PERCENT_ENCODED_RE.test(decoded) ||
      !decoded.startsWith(PUBLIC_ZIP_PREFIX) ||
      SEGMENT_TRAVERSAL_RE.test(decoded) ||
      decoded.includes("\\")
    ) {
      return false;
    }
    const filename = decoded.slice(PUBLIC_ZIP_PREFIX.length);
    return (
      filename.length > 0 &&
      filename !== "." &&
      filename !== ".." &&
      !filename.includes("/") &&
      !filename.includes("\\") &&
      /\.zip$/i.test(filename)
    );
  } catch {
    return false;
  }
}

export function isFootageServiceUnavailable(err: unknown): boolean {
  return err instanceof ApiClientError && (err.status === 503 || err.code === "SERVICE_UNAVAILABLE");
}

export function releaseVideoElement(video: HTMLVideoElement | null): void {
  if (!video) return;
  try {
    video.pause();
  } catch {
    // Ignore pause errors on detached media elements.
  }
  video.removeAttribute("src");
  try {
    video.load();
  } catch {
    // Media load() can be unsupported in headless DOM environments.
  }
}

export function parseSearchKeywords(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export function buildYoutubeWatchUrl(videoId: string): string | null {
  const clean = videoId.replace(/^vid_/, "").trim();
  if (!YOUTUBE_ID_RE.test(clean)) return null;
  return `https://www.youtube.com/watch?v=${encodeURIComponent(clean)}`;
}

export function formatTimecode(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function hasActiveCutJobs(jobs: readonly FootageCutJob[]): boolean {
  return jobs.some((job) => job.status === "queued" || job.status === "downloading" || job.status === "trimming");
}
