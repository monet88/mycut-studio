import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Project } from "../../../../shared/contracts/domain/project";
import {
  FootageCutJobEventSchema,
  type FootageCutJob,
  type FootageHeatmapPoint,
  type FootageSearchResultItem,
} from "../../../../shared/contracts/http/schemas";
import type { ApiClient } from "../../api/client";
import {
  CloseIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FilmIcon,
  FolderOpenIcon,
  PlusIcon,
  SearchFilmIcon,
  TrashIcon,
} from "../../components/icons";
import { ModalDialog } from "../../components/ModalDialog";
import { t, type Locale } from "../../i18n";
import { isSafeHttpsUrl, openSafeExternal } from "../../platform/bridge";
import {
  buildStreamCutUrl,
  buildYoutubeWatchUrl,
  doesJobMatchCut,
  formatTimecode,
  hasActiveCutJobs,
  isFootageServiceUnavailable,
  isSafeStreamCutUrl,
  isSafeZipDownloadUrl,
  parseSearchKeywords,
  releaseVideoElement,
  type FootageCutItem,
  type FootageDurationRange,
  type FootageSortMode,
  type FootageStore,
  type FootageTimeRange,
  type FootageVideoFormat,
} from "./footageStore";

const FALLBACK_HEIGHTS = [1080, 720, 480, 360] as const;
const MAX_HEATMAP_BARS = 40;

function formatActionError(err: unknown, locale: Locale): string {
  if (isFootageServiceUnavailable(err)) {
    return t("footage.serviceUnavailable", undefined, locale);
  }
  const message =
    err instanceof Error && err.message ? err.message : t("footage.loadError", undefined, locale);
  return t("footage.actionError", { message }, locale);
}

function getResultVideoId(item: FootageSearchResultItem): string {
  return String(item.videoId ?? item.id ?? "").replace(/^vid_/, "").trim();
}

function downsampleHeatmap(points: readonly FootageHeatmapPoint[]): FootageHeatmapPoint[] {
  if (points.length <= MAX_HEATMAP_BARS) return [...points];
  const step = points.length / MAX_HEATMAP_BARS;
  const out: FootageHeatmapPoint[] = [];
  for (let i = 0; i < MAX_HEATMAP_BARS; i += 1) {
    const startIdx = Math.floor(i * step);
    const endIdx = Math.min(points.length, Math.max(startIdx + 1, Math.floor((i + 1) * step)));
    let maxPoint = points[startIdx]!;
    for (let j = startIdx + 1; j < endIdx; j += 1) {
      if ((points[j]!.value ?? 0) > (maxPoint.value ?? 0)) maxPoint = points[j]!;
    }
    out.push(maxPoint);
  }
  return out;
}

function findJobForCut(jobs: readonly FootageCutJob[], cut: FootageCutItem): FootageCutJob | null {
  for (let i = jobs.length - 1; i >= 0; i -= 1) {
    const job = jobs[i]!;
    if (doesJobMatchCut(job, cut)) return job;
  }
  return null;
}

function isJobActive(job: FootageCutJob | null): boolean {
  return Boolean(
    job && (job.status === "queued" || job.status === "downloading" || job.status === "trimming"),
  );
}

function getSseStatusLabel(
  status: "idle" | "connecting" | "open" | "error",
  locale: Locale,
): string {
  switch (status) {
    case "connecting":
      return t("footage.sseConnecting", undefined, locale);
    case "open":
      return t("footage.sseOpen", undefined, locale);
    case "error":
      return t("footage.sseError", undefined, locale);
    default:
      return t("footage.sseIdle", undefined, locale);
  }
}

export interface FootageEditorViewProps {
  api: ApiClient;
  locale: Locale;
  store: FootageStore;
  projectId: string;
  onBack: () => void;
  onBeforeAddToEditor?: (projectId: string) => Promise<void>;
}

export function FootageEditorView({
  api,
  locale,
  store,
  projectId,
  onBack,
  onBeforeAddToEditor,
}: FootageEditorViewProps) {
  const activeProject = store.useStore((s) => s.activeProject);
  const filters = store.useStore((s) => s.filters);
  const searchResults = store.useStore((s) => s.searchResults);
  const selectedVideo = store.useStore((s) => s.selectedVideo);
  const formats = store.useStore((s) => s.formats);
  const selectedQualityHeight = store.useStore((s) => s.selectedQualityHeight);
  const heatmap = store.useStore((s) => s.heatmap);
  const cuts = store.useStore((s) => s.cuts);
  const jobs = store.useStore((s) => s.jobs);
  const sseStatus = store.useStore((s) => s.sseStatus);

  const [inTime, setInTime] = useState("0");
  const [outTime, setOutTime] = useState("10");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [downloadingCutIds, setDownloadingCutIds] = useState<ReadonlySet<string>>(() => new Set());
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [zipReady, setZipReady] = useState<{ url: string; name: string; totalFiles: number } | null>(null);
  const [failedResultThumbs, setFailedResultThumbs] = useState<ReadonlySet<string>>(() => new Set());

  const [showAddToEditor, setShowAddToEditor] = useState(false);
  const [editorMode, setEditorMode] = useState<"new" | "existing">("new");
  const [newProjectName, setNewProjectName] = useState("");
  const [targetProjectId, setTargetProjectId] = useState("");
  const [placeOnTimeline, setPlaceOnTimeline] = useState(true);
  const [editorProjects, setEditorProjects] = useState<Project[]>([]);
  const [addToEditorError, setAddToEditorError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const actionLockRef = useRef(false);
  const downloadingCutIdsRef = useRef<Set<string>>(new Set());
  const searchControllerRef = useRef<AbortController | null>(null);
  const detailsControllerRef = useRef<AbortController | null>(null);
  const editorProjectsControllerRef = useRef<AbortController | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playTokenRef = useRef(0);

  const isCurrentProject = useCallback(
    () => mountedRef.current && store.getState().activeProjectId === projectId,
    [projectId, store],
  );

  const closeCutEvents = useCallback(() => {
    const es = eventSourceRef.current;
    if (es) {
      eventSourceRef.current = null;
      es.onmessage = null;
      es.onopen = null;
      es.onerror = null;
      try {
        es.close();
      } catch {
        // Ignore close errors in headless DOM environments.
      }
    }
  }, []);

  const clearPreview = useCallback(() => {
    playTokenRef.current += 1;
    releaseVideoElement(videoRef.current);
    setPreviewUrl(null);
  }, []);

  const openCutEvents = useCallback(() => {
    if (eventSourceRef.current || typeof EventSource !== "function") return;
    store.dispatch({ type: "set_sse_status", status: "connecting" });
    const es = new EventSource("/api/footage/cuts/events");
    eventSourceRef.current = es;

    es.onopen = () => {
      if (eventSourceRef.current !== es) return;
      store.dispatch({ type: "set_sse_status", status: "open" });
    };

    es.onmessage = (event: MessageEvent<string>) => {
      if (eventSourceRef.current !== es) return;
      try {
        const raw = JSON.parse(event.data) as unknown;
        const parsed = FootageCutJobEventSchema.safeParse(raw);
        if (!parsed.success) return;
        if (parsed.data.type === "initial") {
          const matching = parsed.data.jobs.filter(
            (j) => !j.projectId || j.projectId === projectId,
          );
          store.dispatch({ type: "set_jobs", jobs: matching });
          if (
            !hasActiveCutJobs(matching) &&
            !actionLockRef.current &&
            downloadingCutIdsRef.current.size === 0
          ) {
            closeCutEvents();
            store.dispatch({ type: "set_sse_status", status: "idle" });
          }
        } else {
          const job = parsed.data.job;
          if (!job.projectId || job.projectId === projectId) {
            store.dispatch({ type: "upsert_job", job });
            if (
              !hasActiveCutJobs(store.getState().jobs) &&
              downloadingCutIdsRef.current.size === 0
            ) {
              closeCutEvents();
              store.dispatch({ type: "set_sse_status", status: "idle" });
            }
          }
        }
      } catch {
        // Ignore malformed SSE frames.
      }
    };

    es.onerror = () => {
      // Close immediately so the browser never auto-reconnects endlessly on 503 or disconnect.
      closeCutEvents();
      if (mountedRef.current) {
        store.dispatch({ type: "set_sse_status", status: "error" });
      }
    };
  }, [closeCutEvents, projectId, store]);

  useEffect(() => {
    mountedRef.current = true;
    const controller = new AbortController();
    Promise.allSettled([
      api.getFootageProject(projectId, controller.signal),
      api.getFootageProjectCutJobs(projectId, controller.signal),
    ]).then(([detailRes, jobsRes]) => {
      if (controller.signal.aborted || !isCurrentProject()) return;
      if (detailRes.status === "fulfilled") {
        store.dispatch({ type: "set_project_detail", project: detailRes.value.project });
      } else {
        setError(formatActionError(detailRes.reason, localeRef.current));
      }
      if (jobsRes.status === "fulfilled") {
        store.dispatch({ type: "set_jobs", jobs: jobsRes.value.jobs });
      }
    });

    return () => {
      mountedRef.current = false;
      controller.abort();
      searchControllerRef.current?.abort();
      detailsControllerRef.current?.abort();
      editorProjectsControllerRef.current?.abort();
      closeCutEvents();
    };
  }, [api, closeCutEvents, isCurrentProject, projectId, store]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !previewUrl || !isSafeStreamCutUrl(previewUrl)) return;
    const token = ++playTokenRef.current;
    video.src = previewUrl;
    try {
      video.load?.();
    } catch {
      // Media load() can be unsupported in headless DOM environments.
    }
    const maybePromise = video.play?.();
    if (maybePromise && typeof maybePromise.catch === "function") {
      maybePromise.catch((err: unknown) => {
        if (playTokenRef.current !== token || !mountedRef.current) return;
        const name = (err as { name?: unknown } | null)?.name;
        if (name === "AbortError") return;
        setError(t("footage.previewPlayError", undefined, localeRef.current));
      });
    }
    return () => {
      playTokenRef.current += 1;
      releaseVideoElement(video);
    };
  }, [previewUrl]);

  const loadVideoDetails = useCallback(
    async (videoId: string, refreshHeatmap = false) => {
      if (!videoId) return;
      detailsControllerRef.current?.abort();
      const controller = new AbortController();
      detailsControllerRef.current = controller;
      setLoadingDetails(true);
      setError(null);
      try {
        const [fmtRes, hmRes] = await Promise.allSettled([
          api.getFootageFormats(videoId, controller.signal),
          api.getFootageHeatmap(videoId, refreshHeatmap, controller.signal),
        ]);
        if (controller.signal.aborted || !isCurrentProject()) return;
        if (fmtRes.status === "fulfilled") {
          store.dispatch({ type: "set_formats", formats: fmtRes.value.formats });
        } else {
          setError(formatActionError(fmtRes.reason, localeRef.current));
        }
        if (hmRes.status === "fulfilled") {
          store.dispatch({ type: "set_heatmap", heatmap: hmRes.value.heatmap });
        } else if (fmtRes.status === "fulfilled") {
          setError(formatActionError(hmRes.reason, localeRef.current));
        }
      } finally {
        if (detailsControllerRef.current === controller) {
          detailsControllerRef.current = null;
          if (mountedRef.current) setLoadingDetails(false);
        }
      }
    },
    [api, isCurrentProject, store],
  );

  const handleSelectVideo = (item: FootageSearchResultItem) => {
    const vid = getResultVideoId(item);
    store.dispatch({ type: "select_video", video: item });
    if (vid) void loadVideoDetails(vid, false);
  };

  const handleSearch = async () => {
    const keywords = parseSearchKeywords(filters.keywords);
    if (keywords.length === 0) {
      setError(t("footage.searchKeywordRequired", undefined, localeRef.current));
      return;
    }
    searchControllerRef.current?.abort();
    const controller = new AbortController();
    searchControllerRef.current = controller;
    setSearching(true);
    setError(null);
    setNotice(null);
    setZipReady(null);
    try {
      const seen = new Set<string>();
      const aggregated: FootageSearchResultItem[] = [];
      let firstError: unknown = null;
      for (const keyword of keywords) {
        try {
          const res = await api.searchFootage(
            {
              keyword,
              videoType: filters.format,
              filterLatest: filters.sort === "latest",
              filterMostViewed: filters.sort === "most_viewed",
              filterDurationActive: Boolean(filters.durationRange),
              ...(filters.durationRange ? { durationRange: filters.durationRange } : {}),
              ...(filters.timeRange ? { timeRange: filters.timeRange } : {}),
              ...(filters.channelLink.trim() ? { channelLink: filters.channelLink.trim() } : {}),
            },
            controller.signal,
          );
          if (controller.signal.aborted || !isCurrentProject()) return;
          for (const item of res.results) {
            const vid = getResultVideoId(item);
            if (vid && seen.has(vid)) continue;
            if (vid) seen.add(vid);
            aggregated.push(item);
          }
        } catch (err) {
          if (controller.signal.aborted || !isCurrentProject()) return;
          firstError = firstError ?? err;
          if (isFootageServiceUnavailable(err)) break;
        }
      }
      if (controller.signal.aborted || !isCurrentProject()) return;
      if (aggregated.length > 0 || !firstError) {
        store.dispatch({ type: "set_search_results", results: aggregated });
      }
      if (firstError) {
        setError(formatActionError(firstError, localeRef.current));
      }
    } finally {
      if (searchControllerRef.current === controller) {
        searchControllerRef.current = null;
        if (mountedRef.current) setSearching(false);
      }
    }
  };

  const handleOpenExternal = async (videoId: string) => {
    const url = buildYoutubeWatchUrl(videoId);
    if (!url || !isSafeHttpsUrl(url)) {
      setError(t("footage.externalBlocked", undefined, localeRef.current));
      return;
    }
    const opened = await openSafeExternal(url);
    if (!opened && mountedRef.current) {
      setError(t("footage.externalBlocked", undefined, localeRef.current));
    }
  };

  const handleAddCut = () => {
    if (!selectedVideo) return;
    const vid = getResultVideoId(selectedVideo);
    const start = Number(inTime);
    const end = Number(outTime);
    if (!vid || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end - start < 0.5) {
      setError(t("footage.invalidCutRange", undefined, localeRef.current));
      return;
    }
    setError(null);
    const nextCutIndex = Math.max(0, ...cuts.map((c) => c.cutIndex)) + 1;
    const cut: FootageCutItem = {
      id: `cut_${Date.now()}_${nextCutIndex}`,
      videoId: vid,
      videoTitle: selectedVideo.title || vid,
      startTime: start,
      endTime: end,
      duration: Math.round((end - start) * 100) / 100,
      qualityHeight: selectedQualityHeight,
      cutIndex: nextCutIndex,
      thumbnail:
        selectedVideo.thumbnail && isSafeHttpsUrl(selectedVideo.thumbnail)
          ? selectedVideo.thumbnail
          : undefined,
    };
    store.dispatch({ type: "add_cut", cut });
  };

  const handleSaveCuts = async () => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    setBusyAction(true);
    setError(null);
    setNotice(null);
    setZipReady(null);
    try {
      const res = await api.saveFootageProject(projectId, {
        name: activeProject?.name,
        cuts: store.getState().cuts,
      });
      if (!isCurrentProject()) return;
      store.dispatch({ type: "set_project_detail", project: res.project });
      setNotice(t("footage.saveProjectSuccess", undefined, localeRef.current));
    } catch (err) {
      if (isCurrentProject()) setError(formatActionError(err, localeRef.current));
    } finally {
      actionLockRef.current = false;
      if (mountedRef.current) setBusyAction(false);
    }
  };

  const handleStartCut = async (cut: FootageCutItem) => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    setBusyAction(true);
    setError(null);
    setNotice(null);
    setZipReady(null);
    try {
      const res = await api.startFootageCutsBatch({
        projectId,
        cuts: [cut],
        qualityHeight: cut.qualityHeight || selectedQualityHeight,
      });
      if (!isCurrentProject()) return;
      for (const job of res.jobs) {
        store.dispatch({ type: "upsert_job", job });
      }
      if (hasActiveCutJobs(store.getState().jobs)) {
        openCutEvents();
      }
    } catch (err) {
      if (isCurrentProject()) setError(formatActionError(err, localeRef.current));
    } finally {
      actionLockRef.current = false;
      if (mountedRef.current) setBusyAction(false);
    }
  };

  const handleDownloadCut = async (cut: FootageCutItem) => {
    if (downloadingCutIdsRef.current.has(cut.id)) return;
    downloadingCutIdsRef.current.add(cut.id);
    setDownloadingCutIds(new Set(downloadingCutIdsRef.current));
    setError(null);
    setNotice(null);
    setZipReady(null);
    openCutEvents();
    let failed = false;
    try {
      const res = await api.downloadFootageCut({
        projectId,
        cut,
        qualityHeight: cut.qualityHeight || selectedQualityHeight,
      });
      if (!isCurrentProject()) return;
      if (res.success && res.filePath) {
        store.dispatch({ type: "update_cut", id: cut.id, patch: { filePath: res.filePath } });
      } else if (!res.success) {
        setError(
          res.error
            ? t("footage.actionError", { message: res.error }, localeRef.current)
            : t("footage.downloadCutFailed", undefined, localeRef.current),
        );
      }
    } catch (err) {
      failed = true;
      if (isCurrentProject()) {
        setError(formatActionError(err, localeRef.current));
      }
    } finally {
      downloadingCutIdsRef.current.delete(cut.id);
      if (mountedRef.current) {
        setDownloadingCutIds(new Set(downloadingCutIdsRef.current));
      }
      if (
        isCurrentProject() &&
        !hasActiveCutJobs(store.getState().jobs) &&
        downloadingCutIdsRef.current.size === 0
      ) {
        closeCutEvents();
        store.dispatch({ type: "set_sse_status", status: failed ? "error" : "idle" });
      }
    }
  };

  const handleDownloadAll = async () => {
    const currentCuts = store.getState().cuts;
    if (actionLockRef.current || currentCuts.length === 0) return;
    actionLockRef.current = true;
    setBusyAction(true);
    setError(null);
    setNotice(null);
    setZipReady(null);
    try {
      const res = await api.downloadAllFootageCuts({
        projectId,
        cuts: currentCuts,
        qualityHeight: selectedQualityHeight,
      });
      if (!isCurrentProject()) return;
      for (const job of res.jobs) {
        store.dispatch({ type: "upsert_job", job });
      }
      if (hasActiveCutJobs(store.getState().jobs)) {
        openCutEvents();
      }
    } catch (err) {
      if (isCurrentProject()) setError(formatActionError(err, localeRef.current));
    } finally {
      actionLockRef.current = false;
      if (mountedRef.current) setBusyAction(false);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    setBusyAction(true);
    setError(null);
    try {
      await api.cancelFootageCutJob(jobId);
      if (!isCurrentProject()) return;
      store.dispatch({ type: "mark_job_cancelled", jobId });
      if (
        !hasActiveCutJobs(store.getState().jobs) &&
        downloadingCutIdsRef.current.size === 0
      ) {
        closeCutEvents();
        store.dispatch({ type: "set_sse_status", status: "idle" });
      }
    } catch (err) {
      if (isCurrentProject()) setError(formatActionError(err, localeRef.current));
    } finally {
      actionLockRef.current = false;
      if (mountedRef.current) setBusyAction(false);
    }
  };

  const handleExportZip = async () => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    setBusyAction(true);
    setIsExportingZip(true);
    setError(null);
    setNotice(null);
    setZipReady(null);
    try {
      const res = await api.exportFootageCutsZip({
        projectId,
        projectName: activeProject?.name,
      });
      if (!isCurrentProject()) return;
      if (isSafeZipDownloadUrl(res.downloadUrl)) {
        setZipReady({ url: res.downloadUrl, name: res.zipName, totalFiles: res.totalFiles });
        setNotice(
          t(
            "footage.exportZipReady",
            { count: res.totalFiles, name: res.zipName },
            localeRef.current,
          ),
        );
      } else {
        setError(t("footage.zipBlocked", undefined, localeRef.current));
      }
    } catch (err) {
      if (isCurrentProject()) setError(formatActionError(err, localeRef.current));
    } finally {
      actionLockRef.current = false;
      if (mountedRef.current) {
        setBusyAction(false);
        setIsExportingZip(false);
      }
    }
  };

  const handleOpenFolder = async () => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    setBusyAction(true);
    setError(null);
    setNotice(null);
    setZipReady(null);
    try {
      const res = await api.openFootageExportFolder({ projectId });
      if (isCurrentProject()) {
        if (res.success) {
          setNotice(t("footage.openFolderSuccess", undefined, localeRef.current));
        } else {
          setError(t("footage.openFolderFailed", undefined, localeRef.current));
        }
      }
    } catch (err) {
      if (isCurrentProject()) setError(formatActionError(err, localeRef.current));
    } finally {
      actionLockRef.current = false;
      if (mountedRef.current) setBusyAction(false);
    }
  };

  const handlePreviewCut = (cut: FootageCutItem) => {
    if (!cut.filePath) return;
    const url = buildStreamCutUrl(cut.filePath);
    if (!url) {
      setError(t("footage.previewPlayError", undefined, localeRef.current));
      return;
    }
    setError(null);
    if (url === previewUrl) return;
    releaseVideoElement(videoRef.current);
    setPreviewUrl(url);
  };

  const closeAddToEditorModal = () => {
    if (actionLockRef.current) return;
    editorProjectsControllerRef.current?.abort();
    editorProjectsControllerRef.current = null;
    setShowAddToEditor(false);
  };

  const openAddToEditorModal = () => {
    if (cuts.length === 0) {
      setError(t("footage.addToEditorNoCuts", undefined, localeRef.current));
      return;
    }
    editorProjectsControllerRef.current?.abort();
    const controller = new AbortController();
    editorProjectsControllerRef.current = controller;
    setAddToEditorError(null);
    setEditorMode("new");
    setNewProjectName(activeProject?.name ?? "");
    setShowAddToEditor(true);
    void api
      .listProjects(controller.signal)
      .then((res) => {
        if (controller.signal.aborted || !isCurrentProject()) return;
        setEditorProjects(res.projects);
        setTargetProjectId((prev) =>
          res.projects.some((p) => p.id === prev) ? prev : (res.projects[0]?.id ?? ""),
        );
      })
      .catch(() => {
        // Keep modal usable in "new" mode if editor projects fail to load.
      })
      .finally(() => {
        if (editorProjectsControllerRef.current === controller) {
          editorProjectsControllerRef.current = null;
        }
      });
  };

  const handleAddToEditorSubmit = async () => {
    if (actionLockRef.current) return;
    if (editorMode === "existing" && !targetProjectId) {
      setAddToEditorError(t("footage.addToEditorSelectTarget", undefined, localeRef.current));
      return;
    }
    actionLockRef.current = true;
    setBusyAction(true);
    setAddToEditorError(null);
    setError(null);
    setNotice(null);
    setZipReady(null);
    try {
      if (editorMode === "existing" && targetProjectId && onBeforeAddToEditor) {
        await onBeforeAddToEditor(targetProjectId);
      }
      const res = await api.addFootageToEditor({
        mode: editorMode,
        footageProjectId: projectId,
        ...(editorMode === "new" && newProjectName.trim()
          ? { newProjectName: newProjectName.trim() }
          : {}),
        ...(editorMode === "existing" ? { targetProjectId, placeOnTimeline } : {}),
        cuts: store.getState().cuts,
      });
      if (isCurrentProject()) {
        setShowAddToEditor(false);
        setNotice(
          t(
            "footage.addToEditorSuccess",
            { count: res.addedAssetsCount, projectId: res.projectId },
            localeRef.current,
          ),
        );
      }
    } catch (err) {
      if (isCurrentProject()) {
        const msg = formatActionError(err, localeRef.current);
        setAddToEditorError(msg);
        if (isFootageServiceUnavailable(err)) setError(msg);
      }
    } finally {
      actionLockRef.current = false;
      if (mountedRef.current) setBusyAction(false);
    }
  };

  const heatmapBars = useMemo(() => downsampleHeatmap(heatmap), [heatmap]);
  const heatmapPeak = useMemo(() => {
    let best: FootageHeatmapPoint | null = null;
    for (const point of heatmap) {
      if (!best || (point.value ?? 0) > (best.value ?? 0)) best = point;
    }
    return best;
  }, [heatmap]);

  const markResultThumbFailed = (url: string) => {
    setFailedResultThumbs((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  };

  const selectedVideoId = selectedVideo ? getResultVideoId(selectedVideo) : "";

  return (
    <div className="footage-workspace" data-testid="footage-editor-view">
      <div className="footage-header">
        <div className="footage-header-actions">
          <button
            type="button"
            className="btn-secondary"
            data-testid="footage-back-btn"
            onClick={() => {
              closeCutEvents();
              clearPreview();
              onBack();
            }}
          >
            {t("footage.backToProjects", undefined, locale)}
          </button>
          <h1 className="footage-title">
            {activeProject?.name || t("footage.untitledProject", undefined, locale)}
          </h1>
        </div>
        <div className="footage-header-actions">
          <button
            type="button"
            className="footage-placeholder-btn"
            disabled
            title={t("footage.placeholderTooltip", undefined, locale)}
            data-testid="footage-ai-suggest-btn"
          >
            <span>{t("footage.aiSuggest", undefined, locale)}</span>
            <span className="footage-badge">{t("footage.placeholderBadge", undefined, locale)}</span>
          </button>
          <button
            type="button"
            className="footage-placeholder-btn"
            disabled
            title={t("footage.placeholderTooltip", undefined, locale)}
            data-testid="footage-ai-script-btn"
          >
            <span>{t("footage.aiScript", undefined, locale)}</span>
            <span className="footage-badge">{t("footage.placeholderBadge", undefined, locale)}</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="notice-box notice-error" role="alert" data-testid="footage-editor-error">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="notice-box notice-success footage-notice-row" role="status" data-testid="footage-editor-notice">
          <span>{notice}</span>
          {zipReady ? (
            <a
              href={zipReady.url}
              download={zipReady.name}
              className="btn-link"
              data-testid="footage-zip-download-link"
            >
              {t("footage.exportZipDownload", undefined, locale)}
            </a>
          ) : null}
        </div>
      ) : null}

      <div className="footage-editor-grid">
        <div className="footage-workspace">
          <section className="footage-card">
            <h2 className="footage-card-title">
              {t("footage.searchSectionTitle", undefined, locale)}
            </h2>
            <label className="form-field">
              <span className="form-label">{t("footage.keywordsLabel", undefined, locale)}</span>
              <textarea
                className="form-textarea footage-keywords-input"
                value={filters.keywords}
                placeholder={t("footage.keywordsPlaceholder", undefined, locale)}
                data-testid="footage-keywords-input"
                onChange={(e) =>
                  store.dispatch({ type: "update_filters", patch: { keywords: e.target.value } })
                }
              />
            </label>

            <div className="footage-filter-grid">
              <label className="form-field">
                <span className="form-label">{t("footage.formatLabel", undefined, locale)}</span>
                <select
                  className="form-select"
                  value={filters.format}
                  data-testid="footage-filter-format"
                  onChange={(e) =>
                    store.dispatch({
                      type: "update_filters",
                      patch: { format: e.target.value as FootageVideoFormat },
                    })
                  }
                >
                  <option value="all">{t("footage.formatAll", undefined, locale)}</option>
                  <option value="long">{t("footage.formatLong", undefined, locale)}</option>
                  <option value="short">{t("footage.formatShort", undefined, locale)}</option>
                </select>
              </label>

              <label className="form-field">
                <span className="form-label">{t("footage.dateLabel", undefined, locale)}</span>
                <select
                  className="form-select"
                  value={filters.timeRange}
                  data-testid="footage-filter-date"
                  onChange={(e) =>
                    store.dispatch({
                      type: "update_filters",
                      patch: { timeRange: e.target.value as FootageTimeRange },
                    })
                  }
                >
                  <option value="">{t("footage.dateAny", undefined, locale)}</option>
                  <option value="24h">{t("footage.date24h", undefined, locale)}</option>
                  <option value="1w">{t("footage.date1w", undefined, locale)}</option>
                  <option value="1m">{t("footage.date1m", undefined, locale)}</option>
                  <option value="3m">{t("footage.date3m", undefined, locale)}</option>
                  <option value="6m">{t("footage.date6m", undefined, locale)}</option>
                  <option value="1y">{t("footage.date1y", undefined, locale)}</option>
                </select>
              </label>

              <label className="form-field">
                <span className="form-label">{t("footage.durationLabel", undefined, locale)}</span>
                <select
                  className="form-select"
                  value={filters.durationRange}
                  data-testid="footage-filter-duration"
                  onChange={(e) =>
                    store.dispatch({
                      type: "update_filters",
                      patch: { durationRange: e.target.value as FootageDurationRange },
                    })
                  }
                >
                  <option value="">{t("footage.durationAny", undefined, locale)}</option>
                  <option value="under_1m">{t("footage.durationUnder1m", undefined, locale)}</option>
                  <option value="1_10m">{t("footage.duration1to10m", undefined, locale)}</option>
                  <option value="10_20m">{t("footage.duration10to20m", undefined, locale)}</option>
                  <option value="over_20m">{t("footage.durationOver20m", undefined, locale)}</option>
                </select>
              </label>

              <label className="form-field">
                <span className="form-label">{t("footage.languageLabel", undefined, locale)}</span>
                <select
                  className="form-select"
                  value="en"
                  disabled
                  title={t("footage.languageComingSoon", undefined, locale)}
                  data-testid="footage-filter-language"
                >
                  <option value="en">{t("footage.languageEn", undefined, locale)}</option>
                </select>
              </label>

              <label className="form-field">
                <span className="form-label">{t("footage.sortLabel", undefined, locale)}</span>
                <select
                  className="form-select"
                  value={filters.sort}
                  data-testid="footage-filter-sort"
                  onChange={(e) =>
                    store.dispatch({
                      type: "update_filters",
                      patch: { sort: e.target.value as FootageSortMode },
                    })
                  }
                >
                  <option value="relevance">{t("footage.sortRelevance", undefined, locale)}</option>
                  <option value="latest">{t("footage.sortLatest", undefined, locale)}</option>
                  <option value="most_viewed">{t("footage.sortMostViewed", undefined, locale)}</option>
                </select>
              </label>
            </div>

            <div className="form-row-inline">
              <input
                type="url"
                className="form-input"
                value={filters.channelLink}
                placeholder={t("footage.channelPlaceholder", undefined, locale)}
                aria-label={t("footage.channelLabel", undefined, locale)}
                data-testid="footage-filter-channel"
                onChange={(e) =>
                  store.dispatch({ type: "update_filters", patch: { channelLink: e.target.value } })
                }
              />
              <button
                type="button"
                className="btn-primary"
                disabled={searching}
                data-testid="footage-search-btn"
                onClick={() => void handleSearch()}
              >
                <SearchFilmIcon width={14} height={14} />
                <span>
                  {searching
                    ? t("footage.searching", undefined, locale)
                    : t("footage.searchButton", undefined, locale)}
                </span>
              </button>
            </div>
          </section>

          <section className="footage-card" data-testid="footage-results-section">
            <h2 className="footage-card-title">
              {t("footage.resultsTitle", { count: searchResults.length }, locale)}
            </h2>
            {searchResults.length === 0 ? (
              <p className="muted-text">{t("footage.resultsEmpty", undefined, locale)}</p>
            ) : (
              <div className="footage-results-list" data-testid="footage-results-list">
                {searchResults.map((item, idx) => {
                  const rawVid = getResultVideoId(item);
                  const vid = rawVid || `idx_${idx}`;
                  const thumbUrl = item.thumbnail?.trim() ?? "";
                  const canShowThumb =
                    Boolean(thumbUrl) && isSafeHttpsUrl(thumbUrl) && !failedResultThumbs.has(thumbUrl);
                  const isSelected = Boolean(selectedVideoId && selectedVideoId === vid);

                  return (
                    <article
                      key={vid}
                      className={`footage-result-card${isSelected ? " footage-result-card-active" : ""}`}
                      data-testid={`footage-result-card-${vid}`}
                    >
                      <div className="footage-result-thumb">
                        {canShowThumb ? (
                          <img
                            src={thumbUrl}
                            alt=""
                            aria-hidden="true"
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            onError={() => markResultThumbFailed(thumbUrl)}
                          />
                        ) : (
                          <FilmIcon />
                        )}
                      </div>
                      <div className="footage-result-body">
                        <h3 className="footage-result-title">{item.title || vid}</h3>
                        <div className="footage-project-meta">
                          {[
                            item.channelTitle,
                            item.duration !== undefined
                              ? typeof item.duration === "number"
                                ? formatTimecode(item.duration)
                                : item.duration
                              : "",
                            item.viewCount !== undefined
                              ? t("footage.viewsLabel", { count: String(item.viewCount) }, locale)
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                        <div className="footage-card-actions">
                          {item.isShort ? (
                            <span className="footage-badge">{t("footage.shortBadge", undefined, locale)}</span>
                          ) : null}
                          <button
                            type="button"
                            className="btn-secondary"
                            data-testid={`footage-select-video-${vid}`}
                            onClick={() => handleSelectVideo(item)}
                          >
                            {isSelected
                              ? t("footage.selectedBadge", undefined, locale)
                              : t("footage.selectVideo", undefined, locale)}
                          </button>
                          <button
                            type="button"
                            className="dash-icon-btn"
                            aria-label={t("footage.openExternal", undefined, locale)}
                            title={t("footage.openExternal", undefined, locale)}
                            data-testid={`footage-open-external-${vid}`}
                            onClick={() => void handleOpenExternal(rawVid)}
                          >
                            <ExternalLinkIcon />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <div className="footage-workspace">
          <section className="footage-card" data-testid="footage-inspector">
            <div className="footage-card-header">
              <h2 className="footage-card-title">{t("footage.inspectorTitle", undefined, locale)}</h2>
              {selectedVideoId ? (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={loadingDetails}
                  data-testid="footage-load-details-btn"
                  onClick={() => void loadVideoDetails(selectedVideoId, true)}
                >
                  {loadingDetails
                    ? t("footage.loadingMetadata", undefined, locale)
                    : t("footage.loadMetadata", undefined, locale)}
                </button>
              ) : null}
            </div>

            {!selectedVideo ? (
              <p className="muted-text">{t("footage.inspectorEmpty", undefined, locale)}</p>
            ) : (
              <>
                <p className="footage-project-name">{selectedVideo.title || selectedVideoId}</p>
                <label className="form-field">
                  <span className="form-label">{t("footage.qualityLabel", undefined, locale)}</span>
                  <select
                    className="form-select"
                    value={String(selectedQualityHeight)}
                    data-testid="footage-quality-select"
                    onChange={(e) =>
                      store.dispatch({
                        type: "set_quality_height",
                        height: Number(e.target.value) || 1080,
                      })
                    }
                  >
                    {formats.length > 0
                      ? formats.map((fmt) => (
                          <option key={`${fmt.height}-${fmt.formatId ?? ""}`} value={String(fmt.height)}>
                            {fmt.label}
                          </option>
                        ))
                      : FALLBACK_HEIGHTS.map((height) => (
                          <option key={height} value={String(height)}>
                            {t("footage.qualityDefault", { height }, locale)}
                          </option>
                        ))}
                  </select>
                </label>

                <div className="form-field" data-testid="footage-heatmap">
                  <div className="footage-card-header">
                    <span className="form-label">{t("footage.heatmapTitle", undefined, locale)}</span>
                    {heatmapPeak ? (
                      <span className="footage-project-meta">
                        {t(
                          "footage.heatmapPeak",
                          {
                            value: Math.round((heatmapPeak.value ?? 0) * 100),
                            time: formatTimecode(heatmapPeak.start_time ?? 0),
                          },
                          locale,
                        )}
                      </span>
                    ) : null}
                  </div>
                  {heatmapBars.length === 0 ? (
                    <p className="muted-text">{t("footage.heatmapEmpty", undefined, locale)}</p>
                  ) : (
                    <div className="footage-heatmap-track" role="list">
                      {heatmapBars.map((point, idx) => {
                        const pct = Math.max(0, Math.min(100, Math.round((point.value ?? 0) * 100)));
                        const bucket = Math.max(0, Math.min(10, Math.round(pct / 10)));
                        const label = t(
                          "footage.heatmapBarAria",
                          { time: formatTimecode(point.start_time ?? 0), value: pct },
                          locale,
                        );
                        return (
                          <div
                            key={`${point.start_time ?? idx}-${idx}`}
                            role="listitem"
                            className={`footage-heatmap-bar footage-hm-${bucket}`}
                            title={label}
                            aria-label={label}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="footage-cut-inputs">
                  <label className="form-field">
                    <span className="form-label">{t("footage.inTimeLabel", undefined, locale)}</span>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      className="form-input"
                      value={inTime}
                      data-testid="footage-in-input"
                      onChange={(e) => setInTime(e.target.value)}
                    />
                  </label>
                  <label className="form-field">
                    <span className="form-label">{t("footage.outTimeLabel", undefined, locale)}</span>
                    <input
                      type="number"
                      min="0.5"
                      step="0.5"
                      className="form-input"
                      value={outTime}
                      data-testid="footage-out-input"
                      onChange={(e) => setOutTime(e.target.value)}
                    />
                  </label>
                </div>

                <button
                  type="button"
                  className="btn-primary"
                  data-testid="footage-add-cut-btn"
                  onClick={handleAddCut}
                >
                  <PlusIcon width={14} height={14} />
                  <span>{t("footage.addCut", undefined, locale)}</span>
                </button>
              </>
            )}
          </section>

          <section className="footage-card" data-testid="footage-cuts-section">
            <div className="footage-card-header">
              <h2 className="footage-card-title">
                {t("footage.cutsTitle", { count: cuts.length }, locale)}
              </h2>
              <span
                className={`footage-badge${sseStatus === "open" ? " footage-badge-accent" : ""}`}
                data-testid="footage-sse-status"
              >
                {t("footage.sseLabel", { status: getSseStatusLabel(sseStatus, locale) }, locale)}
              </span>
            </div>

            <div className="footage-card-actions">
              <button
                type="button"
                className="btn-secondary"
                disabled={busyAction}
                data-testid="footage-save-cuts-btn"
                onClick={() => void handleSaveCuts()}
              >
                {t("footage.saveProjectBtn", undefined, locale)}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={busyAction || cuts.length === 0}
                data-testid="footage-download-all-btn"
                onClick={() => void handleDownloadAll()}
              >
                <DownloadIcon />
                <span>{t("footage.downloadAllBtn", undefined, locale)}</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={busyAction}
                data-testid="footage-export-zip-btn"
                onClick={() => void handleExportZip()}
              >
                {isExportingZip
                  ? t("footage.exportingZip", undefined, locale)
                  : t("footage.exportZipBtn", undefined, locale)}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={busyAction}
                data-testid="footage-open-folder-btn"
                onClick={() => void handleOpenFolder()}
              >
                <FolderOpenIcon />
                <span>{t("footage.openFolderBtn", undefined, locale)}</span>
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={busyAction || cuts.length === 0}
                data-testid="footage-add-to-editor-btn"
                onClick={openAddToEditorModal}
              >
                {t("footage.addToEditorBtn", undefined, locale)}
              </button>
            </div>

            {cuts.length === 0 ? (
              <p className="muted-text">{t("footage.cutsEmpty", undefined, locale)}</p>
            ) : (
              <div className="footage-cut-list" data-testid="footage-cut-list">
                {cuts.map((cut) => {
                  const job = findJobForCut(jobs, cut);
                  const active = isJobActive(job);
                  const streamUrl = cut.filePath ? buildStreamCutUrl(cut.filePath) : null;
                  return (
                    <div
                      key={cut.id}
                      className="footage-cut-item"
                      data-testid={`footage-cut-item-${cut.id}`}
                    >
                      <div className="footage-card-header">
                        <span className="footage-project-name">{cut.videoTitle}</span>
                        {job ? (
                          <span
                            className="footage-badge footage-badge-accent"
                            data-testid={`footage-cut-status-${cut.id}`}
                          >
                            {t(
                              "footage.jobStatusLabel",
                              { status: job.status, progress: Math.round(job.progress) },
                              locale,
                            )}
                          </span>
                        ) : null}
                      </div>
                      <span className="footage-project-meta">
                        {t(
                          "footage.cutMeta",
                          {
                            start: formatTimecode(cut.startTime),
                            end: formatTimecode(cut.endTime),
                            duration: cut.duration,
                            height: cut.qualityHeight,
                          },
                          locale,
                        )}
                      </span>
                      <div className="footage-card-actions">
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={busyAction}
                          data-testid={`footage-cut-start-${cut.id}`}
                          onClick={() => void handleStartCut(cut)}
                        >
                          {t("footage.cutStartBtn", undefined, locale)}
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={busyAction || downloadingCutIds.has(cut.id)}
                          data-testid={`footage-cut-download-${cut.id}`}
                          onClick={() => void handleDownloadCut(cut)}
                        >
                          {t("footage.cutDownloadBtn", undefined, locale)}
                        </button>
                        {active && job ? (
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={busyAction}
                            data-testid={`footage-cut-cancel-${cut.id}`}
                            onClick={() => void handleCancelJob(job.id)}
                          >
                            {t("footage.cutCancelBtn", undefined, locale)}
                          </button>
                        ) : null}
                        {streamUrl ? (
                          <button
                            type="button"
                            className="btn-secondary"
                            data-testid={`footage-cut-preview-${cut.id}`}
                            onClick={() => handlePreviewCut(cut)}
                          >
                            {t("footage.cutPreviewBtn", undefined, locale)}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="dash-icon-btn"
                          aria-label={t("footage.cutRemoveBtn", undefined, locale)}
                          title={t("footage.cutRemoveBtn", undefined, locale)}
                          data-testid={`footage-cut-remove-${cut.id}`}
                          onClick={() => {
                            if (previewUrl && streamUrl === previewUrl) {
                              clearPreview();
                            }
                            store.dispatch({ type: "remove_cut", id: cut.id });
                          }}
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="footage-card" data-testid="footage-preview-section">
            <div className="footage-card-header">
              <h2 className="footage-card-title">{t("footage.previewTitle", undefined, locale)}</h2>
              {previewUrl ? (
                <button
                  type="button"
                  className="dash-icon-btn"
                  aria-label={t("footage.previewClose", undefined, locale)}
                  title={t("footage.previewClose", undefined, locale)}
                  data-testid="footage-preview-close-btn"
                  onClick={clearPreview}
                >
                  <CloseIcon />
                </button>
              ) : null}
            </div>
            {previewUrl && isSafeStreamCutUrl(previewUrl) ? (
              <video
                ref={videoRef}
                controls
                preload="none"
                className="footage-video-preview"
                aria-label={t("footage.previewVideoAria", undefined, locale)}
                data-testid="footage-preview-video"
              />
            ) : (
              <p className="muted-text">{t("footage.previewEmpty", undefined, locale)}</p>
            )}
          </section>
        </div>
      </div>

      <div className="footage-bottom-bar" data-testid="footage-bottom-bar">
        <button
          type="button"
          className="footage-placeholder-btn"
          disabled
          title={t("footage.placeholderTooltip", undefined, locale)}
          data-testid="footage-batch-cut-btn"
        >
          <span>{t("footage.batchCutPlaceholder", undefined, locale)}</span>
          <span className="footage-badge">{t("footage.placeholderBadge", undefined, locale)}</span>
        </button>
      </div>

      {showAddToEditor ? (
        <ModalDialog
          id="footage-add-editor-modal"
          title={t("footage.addToEditorTitle", undefined, locale)}
          locale={locale}
          onClose={closeAddToEditorModal}
        >
          <div className="modal-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={editorMode === "new"}
              className={`modal-tab${editorMode === "new" ? " modal-tab-active" : ""}`}
              data-testid="footage-editor-mode-new"
              onClick={() => setEditorMode("new")}
            >
              {t("footage.addToEditorModeNew", undefined, locale)}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={editorMode === "existing"}
              className={`modal-tab${editorMode === "existing" ? " modal-tab-active" : ""}`}
              data-testid="footage-editor-mode-existing"
              onClick={() => setEditorMode("existing")}
            >
              {t("footage.addToEditorModeExisting", undefined, locale)}
            </button>
          </div>

          {addToEditorError ? (
            <div className="notice-box notice-error" role="alert" data-testid="footage-add-editor-error">
              {addToEditorError}
            </div>
          ) : null}

          {editorMode === "new" ? (
            <label className="form-field">
              <span className="form-label">{t("footage.projectNameLabel", undefined, locale)}</span>
              <input
                type="text"
                className="form-input"
                value={newProjectName}
                placeholder={t("footage.projectNamePlaceholder", undefined, locale)}
                data-testid="footage-add-editor-name-input"
                onChange={(e) => setNewProjectName(e.target.value)}
              />
            </label>
          ) : (
            <div className="form-field">
              <span className="form-label">
                {t("footage.addToEditorTargetLabel", undefined, locale)}
              </span>
              {editorProjects.length === 0 ? (
                <p className="muted-text">{t("footage.addToEditorNoProjects", undefined, locale)}</p>
              ) : (
                <div className="footage-picker-list">
                  {editorProjects.map((proj) => (
                    <button
                      key={proj.id}
                      type="button"
                      className={`footage-picker-option${targetProjectId === proj.id ? " footage-picker-option-active" : ""}`}
                      data-testid={`footage-target-project-${proj.id}`}
                      onClick={() => setTargetProjectId(proj.id)}
                    >
                      <span>{proj.name}</span>
                    </button>
                  ))}
                </div>
              )}
              <label className="footage-checkbox-row">
                <input
                  type="checkbox"
                  checked={placeOnTimeline}
                  data-testid="footage-place-timeline-checkbox"
                  onChange={(e) => setPlaceOnTimeline(e.target.checked)}
                />
                <span>{t("footage.addToEditorPlaceTimeline", undefined, locale)}</span>
              </label>
            </div>
          )}

          <div className="form-row-inline">
            <button
              type="button"
              className="btn-primary"
              disabled={busyAction}
              data-testid="footage-add-editor-submit"
              onClick={() => void handleAddToEditorSubmit()}
            >
              {busyAction
                ? t("footage.addToEditorSubmitting", undefined, locale)
                : t("footage.addToEditorSubmit", undefined, locale)}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={busyAction}
              onClick={closeAddToEditorModal}
            >
              {t("common.cancel", undefined, locale)}
            </button>
          </div>
        </ModalDialog>
      ) : null}
    </div>
  );
}
