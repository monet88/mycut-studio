import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { MediaAsset, OverlayClip } from "../../../../shared/contracts/domain/project";
import type { ApiClient } from "../../api/client";
import {
  CatCutMarkIcon,
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  DownloadIcon,
  FilmIcon,
  FiltersIcon,
  HeartIcon,
  KeyboardIcon,
  MaximizeIcon,
  MessageIcon,
  MinimizeIcon,
  PlusIcon,
  RestoreIcon,
  SettingsIcon,
  SparklesIcon,
  TransitionsIcon,
  TypeIcon,
  WaveformIcon,
} from "../../components/icons";
import { t, type Locale } from "../../i18n";
import { tEditor, type EditorTranslationKey } from "../../i18n/namespaces/editor";
import {
  getCatCutBridge,
  isSafeLocalImageUrl,
  navigateToEditor,
} from "../../platform/bridge";
import { isSafeStickerThumbnailUrl } from "../catalogs/r2AssetCache";
import type { CatalogItem } from "../catalogs/types";
import { AutoCaptionsPanel } from "../editor-modals/AutoCaptionsPanel";
import { CropModal, type CropApplyResult } from "../editor-modals/CropModal";
import type {
  ExportResolution,
  ExportShellStartRequest,
  ExportWarningItem,
} from "../editor-modals/ExportModalShell";
import { ExportStillFrameModal } from "../editor-modals/ExportStillFrameModal";
import { ReverseModal, type ReverseStatus } from "../editor-modals/ReverseModal";
import type { SubtitleCue, SubtitleFormat } from "../editor-modals/subtitleParser";
import { EditorPlayer } from "./player/EditorPlayer";
import { EditorInspector } from "./inspector/EditorInspector";
import {
  ProjectSettingsModal,
  type UpdateProjectSettingsCommand,
} from "../settings/ProjectSettingsModal";
import { editorStore } from "./editorStore";
import { KeyboardShortcutsModal } from "./KeyboardShortcutsModal";
import { MediaBinPanel } from "./MediaBinPanel";
import { TimelinePanel } from "./timeline/TimelinePanel";
import { getClipTrackIndex } from "./timeline/timelineTypes";
import "./editor.css";

const LazySettingsModal = lazy(() => import("../settings/SettingsModal"));
const LazyExportModalShell = lazy(() => import("../editor-modals/ExportModalShell"));
const LazyTextPresetsPanel = lazy(() =>
  import("../catalogs/TextPresetsPanel").then((m) => ({ default: m.TextPresetsPanel })),
);
const LazyStickersCatalogPanel = lazy(() =>
  import("../catalogs/StickersCatalogPanel").then((m) => ({ default: m.StickersCatalogPanel })),
);
const LazyAudioCatalogPanel = lazy(() =>
  import("../catalogs/AudioCatalogPanel").then((m) => ({ default: m.AudioCatalogPanel })),
);
const LazyVideoEffectsCatalogPanel = lazy(() =>
  import("../catalogs/VideoEffectsCatalogPanel").then((m) => ({
    default: m.VideoEffectsCatalogPanel,
  })),
);
const LazyTransitionsCatalogPanel = lazy(() =>
  import("../catalogs/TransitionsCatalogPanel").then((m) => ({
    default: m.TransitionsCatalogPanel,
  })),
);
const LazyFiltersCatalogPanel = lazy(() =>
  import("../catalogs/FiltersCatalogPanel").then((m) => ({ default: m.FiltersCatalogPanel })),
);

async function renderStickerUrlToPngBlob(url: string, size = 256): Promise<Blob | null> {
  if (typeof document === "undefined" || typeof Image === "undefined") return null;
  const trimmed = url.trim();
  if (!isSafeStickerThumbnailUrl(trimmed) && !isSafeLocalImageUrl(trimmed)) return null;
  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = trimmed;
  });
  if (!img) return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(img, 0, 0, size, size);
  return new Promise<Blob | null>((resolve) => {
    if (typeof canvas.toBlob !== "function") {
      resolve(null);
      return;
    }
    canvas.toBlob((blob) => resolve(blob && blob.size > 0 ? blob : null), "image/png");
  });
}

function captureLivePlayerCover(): string | null {
  try {
    const video = document.querySelector<HTMLVideoElement>('[data-testid="editor-player"] video');
    if (video && video.videoWidth > 0 && video.videoHeight > 0) {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL("image/jpeg", 0.85);
      }
    }
  } catch {
    // Ignore cross-origin or jsdom canvas errors and fall back to clip/project cover.
  }
  return null;
}

const VALID_EXPORT_RESOLUTIONS = new Set<ExportResolution>(["480p", "720p", "1080p", "2K", "4K", "8K"]);

export const EDITOR_RAIL_TABS = [
  "media",
  "text",
  "stickers",
  "audio",
  "effects",
  "transitions",
  "captions",
  "filters",
] as const;

export type EditorRailTab = (typeof EDITOR_RAIL_TABS)[number];

const MENU_KBD = {
  newProject: "Ctrl+N",
  backHome: "Ctrl+Q",
} as const;

export interface EditorWorkspaceProps {
  api: ApiClient;
  locale: Locale;
  renderPlayer?: (ctx: { previewAsset: MediaAsset | null }) => ReactNode;
  renderTimeline?: () => ReactNode;
  renderInspector?: () => ReactNode;
  onExportRequest?: () => void;
  onNavigateHome?: () => void;
}

const RAIL_LABEL_KEYS: Record<EditorRailTab, EditorTranslationKey> = {
  media: "editor.rail.media",
  text: "editor.rail.text",
  stickers: "editor.rail.stickers",
  audio: "editor.rail.audio",
  effects: "editor.rail.effects",
  transitions: "editor.rail.transitions",
  captions: "editor.rail.captions",
  filters: "editor.rail.filters",
};

function renderRailIcon(tab: EditorRailTab) {
  switch (tab) {
    case "media":
      return <FilmIcon width={16} height={16} />;
    case "text":
      return <TypeIcon width={16} height={16} />;
    case "stickers":
      return <HeartIcon width={16} height={16} />;
    case "audio":
      return <WaveformIcon width={16} height={16} />;
    case "effects":
      return <SparklesIcon width={16} height={16} />;
    case "transitions":
      return <TransitionsIcon width={16} height={16} />;
    case "captions":
      return <MessageIcon width={16} height={16} />;
    case "filters":
      return <FiltersIcon width={16} height={16} />;
    default:
      return <PlusIcon width={16} height={16} />;
  }
}

function formatSavedTime(timestamp: number): string {
  const date = new Date(timestamp);
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function EditorWorkspace({
  api,
  locale,
  renderPlayer,
  renderTimeline,
  renderInspector,
  onExportRequest,
  onNavigateHome,
}: EditorWorkspaceProps) {
  const state = editorStore.useStore();
  const project = state.project;

  const [activeTab, setActiveTab] = useState<EditorRailTab>("media");
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [projectSettingsOpen, setProjectSettingsOpen] = useState(false);
  const [appSettingsOpen, setAppSettingsOpen] = useState(false);
  const [headerNotice, setHeaderNotice] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);
  const previewOriginRef = useRef<{ playheadSec: number; selectedKey: string }>({
    playheadSec: 0,
    selectedKey: "",
  });
  const selectedClipKey = state.selectedClipIds.join(",");

  useEffect(() => {
    if (!previewAsset) return;
    const prev = previewOriginRef.current;
    const playheadChanged = Math.abs(state.playheadSec - prev.playheadSec) > 1e-6;
    const selectionChanged =
      state.selectedClipIds.length > 0 && selectedClipKey !== prev.selectedKey;
    if (playheadChanged || selectionChanged) {
      setPreviewAsset(null);
    }
  }, [previewAsset, selectedClipKey, state.playheadSec, state.selectedClipIds.length]);
  const [importTrigger, setImportTrigger] = useState(0);
  const [stillFrameState, setStillFrameState] = useState<{
    dataUrl: string;
    width: number;
    height: number;
    includeOverlays: boolean;
    captureFn?: (includeOverlays: boolean) => string;
  } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportCoverDataUrl, setExportCoverDataUrl] = useState<string | null>(null);
  const [exportJob, setExportJob] = useState<{
    jobId: string | null;
    isExporting: boolean;
    progress: number;
    stage: string;
    exportedFilePath: string | null;
    warnings: ExportWarningItem[];
  }>({
    jobId: null,
    isExporting: false,
    progress: 0,
    stage: "",
    exportedFilePath: null,
    warnings: [],
  });
  const [cropClipId, setCropClipId] = useState<string | null>(null);
  const [reverseState, setReverseState] = useState<{
    clipId: string;
    jobId: string | null;
    status: ReverseStatus;
    errorMessage: string | null;
    pendingReversedUrl?: string;
    pendingReversedDuration?: number;
  } | null>(null);

  const [isMaximized, setIsMaximized] = useState(false);

  const exportPollTimerRef = useRef<number | null>(null);
  const exportGenerationRef = useRef(0);
  const reverseGenerationRef = useRef(0);
  const mountedRef = useRef(true);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    const bridge = getCatCutBridge();
    let cancelled = false;
    let hasPush = false;
    if (typeof bridge?.isMaximized === "function") {
      bridge
        .isMaximized()
        .then((maximized) => {
          if (!cancelled && !hasPush) setIsMaximized(Boolean(maximized));
        })
        .catch(() => {});
    }
    const unsubMax =
      typeof bridge?.onMaximizedChange === "function"
        ? bridge.onMaximizedChange((maximized) => {
            hasPush = true;
            setIsMaximized(Boolean(maximized));
          })
        : undefined;
    return () => {
      cancelled = true;
      unsubMax?.();
      mountedRef.current = false;
      exportGenerationRef.current += 1;
      reverseGenerationRef.current += 1;
      if (exportPollTimerRef.current !== null) {
        window.clearTimeout(exportPollTimerRef.current);
        exportPollTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void api
      .getSettings?.()
      .then((res) => {
        if (cancelled) return;
        const val =
          (res as { settings?: { isProxyEnabled?: boolean }; isProxyEnabled?: boolean })?.settings
            ?.isProxyEnabled ?? (res as { isProxyEnabled?: boolean })?.isProxyEnabled;
        if (typeof val === "boolean") {
          editorStore.setProxyEnabled(val);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [api]);

  const hasGeneratingProxy = Boolean(
    project?.id &&
      (project.mediaAssets ?? []).some((asset) => asset.proxyStatus === "generating"),
  );

  useEffect(() => {
    if (!hasGeneratingProxy || !project?.id || typeof api.getProxyStatus !== "function") {
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const projectId = project.id;
    const poll = async () => {
      try {
        const res = await api.getProxyStatus(projectId, controller.signal);
        if (cancelled || !res?.mediaAssets) return;
        editorStore.patchMediaAssetProxyStatuses(
          res.mediaAssets
            .filter((a): a is typeof a & { id: string } => typeof a.id === "string" && a.id.length > 0)
            .map((a) => ({
              id: a.id,
              proxyStatus: typeof a.proxyStatus === "string" ? a.proxyStatus : undefined,
              proxyUrl: typeof a.proxyUrl === "string" ? a.proxyUrl : undefined,
            })),
        );
      } catch {
        // Ignore transient poll/abort errors.
      }
    };
    const timer = window.setInterval(() => {
      void poll();
    }, 1500);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [api, hasGeneratingProxy, project?.id]);

  useEffect(() => {
    if (!menuOpen) return;
    const onMouseDown = (event: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onEscape);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onEscape);
    };
  }, [menuOpen]);

  const handleBackHome = useCallback(async () => {
    setMenuOpen(false);
    setHeaderNotice(null);
    await editorStore.flushAutosave({ skipCoverCapture: true });
    const saveErr = editorStore.getState().saveError;
    if (saveErr) {
      setHeaderNotice(saveErr);
      return;
    }
    if (onNavigateHome) {
      onNavigateHome();
      return;
    }
    if (typeof window !== "undefined") {
      window.location.assign("/");
    }
  }, [onNavigateHome]);

  const handleNewProject = useCallback(async () => {
    setMenuOpen(false);
    setHeaderNotice(null);
    await editorStore.flushAutosave({ skipCoverCapture: true });
    const saveErr = editorStore.getState().saveError;
    if (saveErr) {
      setHeaderNotice(saveErr);
      return;
    }
    try {
      const res = await api.createProject({});
      navigateToEditor(res.project.id);
    } catch (err) {
      setHeaderNotice(
        err instanceof Error && err.message
          ? err.message
          : tEditor("editor.project.createFailed", undefined, locale),
      );
    }
  }, [api, locale]);

  const handleQuit = useCallback(async () => {
    setMenuOpen(false);
    await editorStore.flushAutosave({ skipCoverCapture: true });
    void getCatCutBridge()?.close?.();
  }, []);

  const handleMinimizeWindow = useCallback(() => {
    Promise.resolve(getCatCutBridge()?.minimize?.()).catch(() => {});
  }, []);

  const handleMaximizeWindow = useCallback(async () => {
    const bridge = getCatCutBridge();
    if (typeof bridge?.maximize !== "function") return;
    try {
      const next = await bridge.maximize();
      setIsMaximized(Boolean(next));
    } catch {
      // Ignore failed window IPC call.
    }
  }, []);

  const handleCloseWindow = useCallback(() => {
    void handleQuit();
  }, [handleQuit]);

  const handleExportClick = useCallback(() => {
    setHeaderNotice(null);
    const curr = editorStore.getState();
    if (curr.segments.length === 0 && curr.overlayClips.length === 0) {
      setHeaderNotice(tEditor("editor.exportEmptyTimeline", undefined, locale));
      return;
    }
    if (onExportRequest) {
      onExportRequest();
      return;
    }
    setExportJob({
      jobId: null,
      isExporting: false,
      progress: 0,
      stage: "",
      exportedFilePath: null,
      warnings: [],
    });
    setExportCoverDataUrl(captureLivePlayerCover());
    setExportOpen(true);
  }, [locale, onExportRequest]);

  const stopExportPolling = useCallback(() => {
    exportGenerationRef.current += 1;
    if (exportPollTimerRef.current !== null) {
      window.clearTimeout(exportPollTimerRef.current);
      exportPollTimerRef.current = null;
    }
  }, []);

  const handleStartExport = useCallback(
    async (req: ExportShellStartRequest) => {
      const curr = editorStore.getState();
      if (!curr.project) return;
      stopExportPolling();
      const gen = exportGenerationRef.current;

      if (req.tab === "zip") {
        setExportJob((prev) => ({ ...prev, isExporting: true, stage: "starting", progress: 0 }));
        try {
          const res = await api.exportTimelineZip({
            projectId: curr.project.id,
            projectName: req.fileName,
            includeMedia: req.includeMedia,
            options: req.dir ? { exportTo: req.dir } : undefined,
          });
          if (!mountedRef.current || exportGenerationRef.current !== gen) return;
          setExportJob((prev) => ({
            ...prev,
            isExporting: false,
            progress: 100,
            stage: "completed",
            exportedFilePath:
              typeof res.zipPath === "string"
                ? res.zipPath
                : typeof res.zipName === "string"
                  ? res.zipName
                  : null,
          }));
        } catch (err) {
          if (mountedRef.current && exportGenerationRef.current === gen) {
            setExportJob((prev) => ({ ...prev, isExporting: false, stage: "error" }));
          }
          throw err;
        }
        return;
      }

      const activeTl = curr.timelines.find((t) => t.id === curr.activeTimelineId);
      const jobId = `exp_${Date.now()}`;
      setExportJob({
        jobId,
        isExporting: true,
        progress: 0,
        stage: "starting",
        exportedFilePath: null,
        warnings: [],
      });

      let stickerMediaMap: Record<string, { path: string; isVideo?: boolean }> | undefined;
      if (
        req.tab === "video" &&
        typeof api.stickerCacheCheck === "function" &&
        typeof api.stickerUpload === "function"
      ) {
        const stickerClips = curr.overlayClips.filter(
          (c) => !c.disabled && c.type === "sticker" && (Number(c.duration) || 0) > 0,
        );
        if (stickerClips.length > 0) {
          const builtMap: Record<string, { path: string; isVideo?: boolean }> = {};
          for (const clip of stickerClips) {
            if (!clip.id) continue;
            const stickerId = String(clip.stickerId || clip.id || "sticker");
            const stickerSrc = clip.url || clip.localUrl || clip.originalUrl || clip.imageUrl;
            try {
              const checkRes = await api.stickerCacheCheck({
                stickerId,
                animated: false,
                fps: req.fps || 30,
                size: 256,
              });
              if (checkRes.hit && checkRes.path) {
                builtMap[clip.id] = { path: checkRes.path, isVideo: Boolean(checkRes.isVideo) };
                continue;
              }
              if (typeof stickerSrc === "string") {
                const trimmed = stickerSrc.trim();
                if (trimmed && (isSafeStickerThumbnailUrl(trimmed) || isSafeLocalImageUrl(trimmed))) {
                  const pngBlob = await renderStickerUrlToPngBlob(trimmed, 256);
                  if (pngBlob) {
                    const uploaded = await api.stickerUpload(checkRes.cacheKey, pngBlob, {
                      animated: false,
                      fps: req.fps || 30,
                    });
                    if (uploaded.path) {
                      builtMap[clip.id] = {
                        path: uploaded.path,
                        isVideo: Boolean(uploaded.isVideo),
                      };
                    }
                  }
                }
              }
            } catch {
              // Fall back to backend on-disk sticker resolution if pre-upload fails.
            }
          }
          if (Object.keys(builtMap).length > 0) {
            stickerMediaMap = builtMap;
          }
        }
      }

      let resolvedJobId = jobId;
      let latestWarnings: ExportWarningItem[] = [];
      let latestSavedPath: string | null = null;
      const scheduleNextPoll = () => {
        if (!mountedRef.current || exportGenerationRef.current !== gen) return;
        exportPollTimerRef.current = window.setTimeout(() => {
          void api
            .getExportProgress(resolvedJobId)
            .then((prog) => {
              if (!mountedRef.current || exportGenerationRef.current !== gen) return;
              const st = (prog.stage || "").trim().toLowerCase();
              if (prog.progress >= 100 || st === "completed" || st === "done") {
                stopExportPolling();
                const progRecord = prog as Record<string, unknown>;
                const outPath =
                  typeof progRecord.savedPath === "string" ? progRecord.savedPath : latestSavedPath;
                const progWarnings = Array.isArray(progRecord.warnings)
                  ? (progRecord.warnings as ExportWarningItem[])
                  : latestWarnings;
                setExportJob({
                  jobId: resolvedJobId,
                  isExporting: false,
                  progress: 100,
                  stage: prog.stage || "completed",
                  exportedFilePath: outPath,
                  warnings: progWarnings,
                });
              } else if (st === "error" || st === "failed") {
                stopExportPolling();
                setExportJob((prev) => ({ ...prev, isExporting: false, stage: prog.stage || "error" }));
              } else {
                setExportJob((prev) => ({ ...prev, progress: prog.progress, stage: prog.stage || prev.stage }));
                scheduleNextPoll();
              }
            })
            .catch(() => {
              if (!mountedRef.current || exportGenerationRef.current !== gen) return;
              stopExportPolling();
              setExportJob((prev) => ({ ...prev, isExporting: false }));
            });
        }, 250);
      };
      scheduleNextPoll();

      let res: Awaited<ReturnType<typeof api.startVideoExport>>;
      try {
        res = await api.startVideoExport({
          projectId: curr.project.id,
          jobId,
          overlayClips: curr.overlayClips,
          segments: curr.segments,
          projectMediaAssets: curr.project.mediaAssets,
          ...(stickerMediaMap ? { stickerMediaMap } : {}),
          options: {
            ...curr.exportOptions,
            format: req.format,
            exportVideo: req.tab === "video",
            exportAudio: req.tab === "audio",
            ...(req.tab === "video"
              ? { resolution: req.resolution, fps: req.fps, bitrate: "Custom", customBitrateKbps: req.bitrateKbps }
              : req.tab === "audio" && req.bitrateKbps
                ? { bitrateKbps: req.bitrateKbps }
                : {}),
            ...(req.dir ? { exportTo: req.dir } : {}),
            name: req.fileName.trim() || curr.exportOptions?.name || curr.project.name,
            fileName: req.fileName.trim() || curr.exportOptions?.name || curr.project.name,
          },
          mutedTracks: Array.isArray(activeTl?.mutedTracks)
            ? activeTl.mutedTracks
            : Array.isArray(curr.project.mutedTracks)
              ? curr.project.mutedTracks
              : undefined,
          hiddenTracks: Array.isArray(activeTl?.hiddenTracks)
            ? activeTl.hiddenTracks
            : Array.isArray(curr.project.hiddenTracks)
              ? curr.project.hiddenTracks
              : undefined,
        });
      } catch (err) {
        if (mountedRef.current && exportGenerationRef.current === gen) {
          stopExportPolling();
          setExportJob((prev) => ({ ...prev, jobId: null, isExporting: false, stage: "error" }));
        }
        throw err;
      }

      if (!mountedRef.current || exportGenerationRef.current !== gen) return;

      const rawDetails = res.details as Record<string, unknown> | undefined;
      const rawWarnings = Array.isArray((res as Record<string, unknown>).warnings)
        ? ((res as Record<string, unknown>).warnings as ExportWarningItem[])
        : Array.isArray(rawDetails?.warnings)
          ? (rawDetails.warnings as ExportWarningItem[])
          : [];
      latestWarnings = rawWarnings;
      latestSavedPath = res.savedPath ?? null;
      resolvedJobId =
        typeof (res as Record<string, unknown>).jobId === "string"
          ? String((res as Record<string, unknown>).jobId)
          : typeof rawDetails?.jobId === "string"
            ? String(rawDetails.jobId)
            : jobId;

      if (res.savedPath && res.status !== "started") {
        stopExportPolling();
        setExportJob({
          jobId: resolvedJobId,
          isExporting: false,
          progress: 100,
          stage: "completed",
          exportedFilePath: res.savedPath,
          warnings: rawWarnings,
        });
        return;
      }

      setExportJob((prev) => ({ ...prev, jobId: resolvedJobId, warnings: rawWarnings }));
    },
    [api, stopExportPolling],
  );

  const handleCancelExport = useCallback(async () => {
    stopExportPolling();
    const curr = editorStore.getState();
    await api.cancelExport({
      ...(curr.project?.id ? { projectId: curr.project.id } : {}),
      ...(exportJob.jobId ? { jobId: exportJob.jobId } : {}),
    });
    setExportJob((prev) => ({ ...prev, isExporting: false }));
  }, [api, exportJob.jobId, stopExportPolling]);

  const handleRunBenchmark = useCallback(async () => {
    const res = await api.exportBenchmark10s({});
    setExportJob((prev) => ({
      ...prev,
      exportedFilePath: typeof res.outputPath === "string" ? res.outputPath : null,
      stage: typeof res.message === "string" ? res.message : "benchmark",
    }));
  }, [api]);

  const handleOpenCropModal = useCallback(() => {
    const curr = editorStore.getState();
    const firstId = curr.selectedClipIds[0];
    if (firstId) setCropClipId(firstId);
  }, []);

  const handleApplyCrop = useCallback(
    (result: CropApplyResult) => {
      if (!cropClipId) return;
      editorStore.applyCommand((curr) => ({
        overlayClips: curr.overlayClips.map((c) =>
          c.id === cropClipId
            ? {
                ...c,
                cropEnabled: true,
                cropRect: { ...result.rect },
                cropRotation: result.rotation,
                cropX: result.rect.x,
                cropY: result.rect.y,
                cropWidth: result.rect.width,
                cropHeight: result.rect.height,
              }
            : c,
        ),
      }));
      setCropClipId(null);
    },
    [cropClipId],
  );

  const applyReversedClipResult = useCallback(
    (clipId: string, reversedUrl?: string, reversedDuration?: number) => {
      editorStore.applyCommand((curr) => {
        const updateItem = <T extends { id?: string; url?: string; originalUrl?: string; duration?: number; mediaOffset?: number; timelineStart?: number; startTime?: number; endTime?: number; isReversed?: boolean; keyframes?: Array<{ time?: number } & Record<string, unknown>> }>(
          c: T,
        ): T => {
          if (c.id !== clipId) return c;
          const nextDur =
            typeof reversedDuration === "number" && reversedDuration > 0
              ? Math.min(c.duration ?? reversedDuration, reversedDuration)
              : c.duration;
          const curOffset = c.mediaOffset ?? 0;
          const span = nextDur ?? 0;
          const nextOffset =
            typeof reversedDuration === "number" && reversedDuration > 0
              ? Math.max(0, reversedDuration - (curOffset + span))
              : curOffset;
          const nextKeyframes = Array.isArray(c.keyframes)
            ? c.keyframes
                .map((kf) => ({
                  ...kf,
                  time:
                    typeof nextDur === "number" && typeof kf.time === "number"
                      ? Math.max(0, Math.min(nextDur, nextDur - kf.time))
                      : kf.time,
                }))
                .sort((a, b) => Number(a.time ?? 0) - Number(b.time ?? 0))
            : c.keyframes;
          const preservedOriginal = c.originalUrl || c.url;
          return {
            ...c,
            isReversed: !c.isReversed,
            ...(preservedOriginal ? { originalUrl: preservedOriginal } : {}),
            ...(reversedUrl ? { url: reversedUrl, reversedUrl } : {}),
            ...(typeof nextDur === "number"
              ? { duration: nextDur, endTime: (c.timelineStart ?? c.startTime ?? 0) + nextDur }
              : {}),
            mediaOffset: nextOffset,
            keyframes: nextKeyframes,
          };
        };
        return {
          overlayClips: curr.overlayClips.map(updateItem),
          segments: curr.segments.map(updateItem),
        };
      });
    },
    [],
  );

  const handleOpenReverseModal = useCallback(async () => {
    const curr = editorStore.getState();
    const firstId = curr.selectedClipIds[0];
    const clip = curr.overlayClips.find((c) => c.id === firstId);
    if (!clip || !clip.id) return;
    const videoUrl = clip.url || clip.originalUrl || clip.localUrl;
    if (!videoUrl) return;
    const reqId = ++reverseGenerationRef.current;
    const jobId = `rev_${Date.now()}`;
    setReverseState({ clipId: clip.id, jobId, status: "running", errorMessage: null });
    try {
      const res = await api.startVideoReverse({
        videoUrl,
        jobId,
        ...(curr.project?.id ? { projectId: curr.project.id } : {}),
        clipStart: clip.mediaOffset ?? 0,
        clipDuration: clip.duration,
      });
      if (!mountedRef.current || reverseGenerationRef.current !== reqId) return;
      const resRec = res as Record<string, unknown>;
      const revDur = typeof resRec.duration === "number" ? resRec.duration : undefined;
      if (res.reversedUrl && !res.jobId) {
        applyReversedClipResult(clip.id, res.reversedUrl, revDur);
        setReverseState({ clipId: clip.id, jobId, status: "completed", errorMessage: null });
        return;
      }
      setReverseState({
        clipId: clip.id,
        jobId: res.jobId ?? jobId,
        status: "running",
        errorMessage: null,
        pendingReversedUrl: res.reversedUrl,
        pendingReversedDuration: revDur,
      });
    } catch (err) {
      if (!mountedRef.current || reverseGenerationRef.current !== reqId) return;
      setReverseState({
        clipId: clip.id,
        jobId: null,
        status: "error",
        errorMessage:
          err instanceof Error && err.message
            ? err.message
            : tEditor("editor.player.reverseFailed", undefined, locale),
      });
    }
  }, [api, applyReversedClipResult, locale]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.isComposing) return;
      if (shortcutsOpen || projectSettingsOpen || appSettingsOpen || exportOpen || Boolean(stillFrameState) || Boolean(cropClipId) || Boolean(reverseState)) return;
      const target = event.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;
      if (isInput) return;

      const mod = event.ctrlKey || event.metaKey;
      if (!mod) return;
      const key = event.key.toLowerCase();
      if (key === "n") {
        event.preventDefault();
        void handleNewProject();
      } else if (key === "q") {
        event.preventDefault();
        void handleBackHome();
      } else if (key === "e") {
        event.preventDefault();
        handleExportClick();
      } else if (key === "i") {
        event.preventDefault();
        setActiveTab("media");
        setImportTrigger((n) => n + 1);
      } else if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        editorStore.undo();
      } else if (key === "y" || (key === "z" && event.shiftKey)) {
        event.preventDefault();
        editorStore.redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [appSettingsOpen, cropClipId, exportOpen, handleBackHome, handleExportClick, handleNewProject, projectSettingsOpen, reverseState, shortcutsOpen, stillFrameState]);

  if (!project) return null;

  const commitRename = async () => {
    const trimmed = renameDraft.trim();
    setRenaming(false);
    if (!trimmed || trimmed === project.name) return;
    editorStore.applyCommand((curr) => ({
      project: curr.project ? { ...curr.project, name: trimmed } : null,
    }));
    await editorStore.flushAutosave();
  };

  const addOverlayClip = (clip: OverlayClip) => {
    editorStore.applyCommand((curr) => {
      const nextClips = [...curr.overlayClips, clip];
      const clipEnd = (clip.timelineStart ?? clip.startTime ?? 0) + (clip.duration ?? 0);
      return {
        overlayClips: nextClips,
        duration: Math.max(curr.duration, clipEnd),
        selectedClipIds: clip.id ? [clip.id] : curr.selectedClipIds,
      };
    });
  };

  const handleAddMediaToTimeline = (item: {
    id: string;
    name: string;
    type: string;
    url: string;
    duration?: number;
  }) => {
    setPreviewAsset(null);
    const curr = editorStore.getState();
    const start = curr.playheadSec;
    const dur = item.duration && item.duration > 0 ? item.duration : 5;
    addOverlayClip({
      id: `clip_${item.id}_${Date.now()}`,
      assetId: item.id,
      type: item.type,
      name: item.name,
      url: item.url,
      originalUrl: item.url,
      localUrl: item.url,
      timelineStart: start,
      startTime: start,
      duration: dur,
      endTime: start + dur,
      mediaOffset: 0,
    });
  };

  const handleAddTextOverlay = (preset?: CatalogItem) => {
    const curr = editorStore.getState();
    const start = curr.playheadSec;
    const meta = preset?.metadata ?? {};
    const textContent = preset?.sampleText || tEditor("editor.text.defaultContent", undefined, locale);
    addOverlayClip({
      id: `text_${Date.now()}`,
      type: "text",
      name: preset?.name || textContent,
      textContent,
      fontFamily: preset?.fontFamily || (typeof meta.fontFamily === "string" ? meta.fontFamily : "Inter"),
      fontSize: typeof meta.fontSize === "number" ? meta.fontSize : 36,
      fontWeight: typeof meta.fontWeight === "number" || typeof meta.fontWeight === "string" ? meta.fontWeight : 600,
      textColor: typeof meta.color === "string" ? meta.color : "#ffffff",
      timelineStart: start,
      startTime: start,
      duration: 3,
      endTime: start + 3,
    });
  };

  const handleApplyCatalogItem = (type: string, item: CatalogItem) => {
    const curr = editorStore.getState();
    const start = curr.playheadSec;
    const dur = item.duration && item.duration > 0 ? item.duration : 3;

    if (type === "audio" && item.isLocal && item.url) {
      const existing = curr.project?.mediaAssets ?? [];
      if (!existing.some((a) => a.id === item.id || a.url === item.url)) {
        editorStore.applyCommand((prev) => ({
          project: prev.project
            ? {
                ...prev.project,
                mediaAssets: [
                  ...(prev.project.mediaAssets ?? []),
                  {
                    id: item.id,
                    type: "audio",
                    url: item.url,
                    originalUrl: item.url,
                    localUrl: item.url,
                    name: item.name,
                    duration: item.duration,
                  },
                ],
              }
            : null,
        }));
      }
    }

    if (type === "transition") {
      editorStore.applyCommand((prev) => {
        const isVisual = (c: OverlayClip) =>
          c.type !== "audio" &&
          c.type !== "filter" &&
          c.type !== "effect" &&
          c.type !== "sticker" &&
          c.type !== "text" &&
          c.type !== "transition";
        const selectedSet = new Set(prev.selectedClipIds);
        const candidates = prev.overlayClips.filter((c) => Boolean(c.id) && isVisual(c));
        const mainCandidates = candidates.filter((c) => getClipTrackIndex(c) === 1);
        const atPlayhead = (c: OverlayClip) => {
          const s = c.timelineStart ?? c.startTime ?? 0;
          const d = c.duration ?? 0;
          return prev.playheadSec >= s && prev.playheadSec <= s + d;
        };
        const target =
          mainCandidates.find((c) => c.id && selectedSet.has(c.id)) ??
          mainCandidates.find(atPlayhead) ??
          candidates.find((c) => c.id && selectedSet.has(c.id)) ??
          candidates.find(atPlayhead) ??
          mainCandidates[mainCandidates.length - 1] ??
          candidates[candidates.length - 1];
        if (!target?.id) return {};
        return {
          overlayClips: prev.overlayClips.map((c) =>
            c.id === target.id ? { ...c, outTransition: { transitionId: item.id, duration: dur } } : c,
          ),
          selectedClipIds: [target.id],
        };
      });
      return;
    }

    addOverlayClip({
      id: `${type}_${item.id}_${Date.now()}`,
      type,
      name: item.name,
      url: item.url,
      imageUrl: item.thumbnailUrl ?? item.previewUrl ?? null,
      stickerId: type === "sticker" ? item.id : undefined,
      effectId: type === "effect" ? item.id : undefined,
      filterId: type === "filter" ? item.id : undefined,
      ...(type === "sticker" || type === "effect" || type === "filter" ? { trackIndex: 2 } : {}),
      timelineStart: start,
      startTime: start,
      duration: dur,
      endTime: start + dur,
    });
  };

  const handleImportSubtitleCues = (
    cues: SubtitleCue[],
    meta: { format: SubtitleFormat; fileName?: string; rawContent?: string },
  ) => {
    editorStore.beginTransaction("import-captions");
    editorStore.applyCommand((curr) => {
      const captionClips: OverlayClip[] = cues.map((cue, idx) => {
        const start = cue.startMs / 1000;
        const end = cue.endMs / 1000;
        const words = (cue as { words?: OverlayClip["words"] }).words;
        return {
          id: `cap_${Date.now()}_${idx}`,
          type: "text",
          isCaption: true,
          textContent: cue.text,
          ...(Array.isArray(words) ? { words } : {}),
          timelineStart: start,
          startTime: start,
          duration: Math.max(0.1, end - start),
          endTime: end,
        };
      });
      const nextSubs = meta.rawContent
        ? [
            ...(curr.project?.importedSubtitles ?? []),
            {
              id: `sub_${Date.now()}`,
              fileName: meta.fileName || `captions.${meta.format}`,
              rawContent: meta.rawContent,
            },
          ]
        : curr.project?.importedSubtitles;

      let maxEnd = curr.duration;
      for (const clip of captionClips) {
        const end = (clip.timelineStart ?? 0) + (clip.duration ?? 0);
        if (end > maxEnd) maxEnd = end;
      }

      return {
        project: curr.project
          ? { ...curr.project, importedSubtitles: nextSubs }
          : null,
        overlayClips: [...curr.overlayClips, ...captionClips],
        duration: maxEnd,
      };
    });
    editorStore.commitTransaction();
  };

  const handleAutoCaptionsComplete = (captions: Array<Record<string, unknown>>) => {
    editorStore.beginTransaction("auto-captions");
    editorStore.applyCommand((curr) => {
      const newClips: OverlayClip[] = captions.map((cap, idx) => {
        const start = typeof cap.start === "number" ? cap.start : typeof cap.timelineStart === "number" ? cap.timelineStart : 0;
        const end = typeof cap.end === "number" ? cap.end : start + 2;
        return {
          id: `autocap_${Date.now()}_${idx}`,
          type: "text",
          isCaption: true,
          textContent: String(cap.text ?? cap.textContent ?? ""),
          words: Array.isArray(cap.words) ? (cap.words as OverlayClip["words"]) : undefined,
          timelineStart: start,
          startTime: start,
          duration: Math.max(0.1, end - start),
          endTime: end,
        };
      });
      let maxEnd = curr.duration;
      for (const clip of newClips) {
        const end = (clip.timelineStart ?? 0) + (clip.duration ?? 0);
        if (end > maxEnd) maxEnd = end;
      }
      return {
        overlayClips: [...curr.overlayClips, ...newClips],
        duration: maxEnd,
      };
    });
    editorStore.commitTransaction();
  };

  const handleApplyProjectSettings = (command: UpdateProjectSettingsCommand) => {
    const { name, timelineId, exportOptions } = command.payload;
    editorStore.applyCommand((curr) => {
      const targetTlId = timelineId || curr.activeTimelineId;
      const nextTimelines = curr.timelines.map((tl) =>
        tl.id === targetTlId ? { ...tl, exportOptions } : tl,
      );
      return {
        project: curr.project ? { ...curr.project, name, exportOptions } : null,
        exportOptions: targetTlId === curr.activeTimelineId ? exportOptions : curr.exportOptions,
        timelines: nextTimelines,
      };
    });
  };

  const autosaveStatus = state.saving
    ? "saving"
    : state.saveError
      ? "error"
      : state.revision > state.savedRevision
        ? "unsaved"
        : "saved";

  const hasTimelineClips = state.segments.length > 0 || state.overlayClips.length > 0;

  const autosaveLabel =
    autosaveStatus === "saving"
      ? tEditor("editor.autosaveSaving", undefined, locale)
      : autosaveStatus === "error"
        ? tEditor("editor.autosaveError", undefined, locale)
        : autosaveStatus === "unsaved"
          ? tEditor("editor.autosaveUnsaved", undefined, locale)
          : state.lastSavedAt
            ? tEditor("editor.autosaveSavedAt", { time: formatSavedTime(state.lastSavedAt) }, locale)
            : tEditor("editor.autosaveSaved", undefined, locale);

  const cropTargetClip = cropClipId
    ? state.overlayClips.find((c) => c.id === cropClipId) ?? null
    : null;

  const projectCaptionCues: SubtitleCue[] = state.overlayClips
    .filter((c) => c.type === "text" && c.isCaption && c.textContent)
    .map((c, idx) => {
      const startMs = Math.round((c.timelineStart ?? c.startTime ?? 0) * 1000);
      const endMs = Math.round(((c.timelineStart ?? c.startTime ?? 0) + (c.duration ?? 1)) * 1000);
      return { index: idx + 1, startMs, endMs, text: c.textContent ?? "" };
    });

  return (
    <main className="editor-shell" data-testid="editor-v2-shell">
      <header className="editor-header" data-testid="editor-header">
        <div className="editor-header-left">
          <div className="editor-brand-mark" data-testid="editor-brand-mark">
            <CatCutMarkIcon width={16} height={16} />
            <span>MyCut</span>
          </div>
          <div className="editor-menu-wrap" ref={menuWrapRef}>
            <button
              type="button"
              className="btn-secondary editor-menu-pill"
              data-testid="editor-menu-trigger"
              aria-expanded={menuOpen}
              aria-label={tEditor("editor.menu.trigger", undefined, locale)}
              onClick={() => setMenuOpen((o) => !o)}
            >
              <span>{tEditor("editor.menu.trigger", undefined, locale)}</span>
              <ChevronDownIcon width={12} height={12} />
            </button>
            {menuOpen ? (
              <div className="editor-menu-popover" role="menu" data-testid="editor-menu-popover">
                <button
                  type="button"
                  role="menuitem"
                  className="editor-menu-item"
                  data-testid="editor-menu-new-project"
                  onClick={() => void handleNewProject()}
                >
                  <span>{tEditor("editor.menu.newProject", undefined, locale)}</span>
                  <span className="editor-menu-shortcut">{MENU_KBD.newProject}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="editor-menu-item"
                  data-testid="editor-menu-app-settings"
                  onClick={() => {
                    setMenuOpen(false);
                    setAppSettingsOpen(true);
                  }}
                >
                  <span>{tEditor("editor.menu.appSettings", undefined, locale)}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="editor-menu-item"
                  data-testid="editor-menu-back-home"
                  onClick={() => void handleBackHome()}
                >
                  <span>{tEditor("editor.menu.backHome", undefined, locale)}</span>
                  <span className="editor-menu-shortcut">{MENU_KBD.backHome}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="editor-menu-item editor-menu-item-danger"
                  data-testid="editor-menu-quit"
                  onClick={() => void handleQuit()}
                >
                  <span>{tEditor("editor.menu.quit", undefined, locale)}</span>
                </button>
              </div>
            ) : null}
          </div>

          <span
            className="editor-autosave-badge"
            data-testid="editor-autosave-badge"
            data-status={autosaveStatus}
          >
            {autosaveStatus === "saved" ? (
              <span className="editor-autosave-check" data-testid="editor-autosave-check" aria-hidden="true">
                <CheckIcon width={10} height={10} />
              </span>
            ) : null}
            <span>{autosaveLabel}</span>
          </span>
        </div>

        <div className="editor-header-center">
          {renaming ? (
            <input
              ref={renameInputRef}
              type="text"
              className="editor-title-input"
              data-testid="editor-title-input"
              aria-label={tEditor("editor.project.renameInputAria", undefined, locale)}
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={() => void commitRename()}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) void commitRename();
                if (e.key === "Escape") setRenaming(false);
              }}
            />
          ) : (
            <button
              type="button"
              className="editor-title-btn"
              data-testid="editor-title-btn"
              aria-label={tEditor("editor.project.renameAria", undefined, locale)}
              onClick={() => {
                setRenameDraft(project.name || tEditor("editor.project.untitled", undefined, locale));
                setRenaming(true);
                queueMicrotask(() => renameInputRef.current?.focus());
              }}
            >
              {project.name || tEditor("editor.project.untitled", undefined, locale)}
            </button>
          )}
          {headerNotice ? (
            <div className="notice-box" role="status" data-testid="editor-header-notice">
              {headerNotice}
            </div>
          ) : null}
        </div>

        <div className="editor-header-right">
          <button
            type="button"
            className="btn-secondary editor-shortcuts-icon-btn"
            data-testid="editor-shortcuts-btn"
            aria-label={tEditor("editor.shortcuts.openButton", undefined, locale)}
            title={tEditor("editor.shortcuts.openButton", undefined, locale)}
            onClick={() => setShortcutsOpen(true)}
          >
            <KeyboardIcon width={14} height={14} />
            <span className="sr-only">{tEditor("editor.shortcuts.openButton", undefined, locale)}</span>
          </button>
          <button
            type="button"
            className="btn-primary editor-export-btn"
            data-testid="editor-export-btn"
            disabled={!hasTimelineClips}
            onClick={handleExportClick}
          >
            <DownloadIcon width={13} height={13} />
            <span>{tEditor("editor.exportButton", undefined, locale)}</span>
          </button>
          <span className="editor-win-sep" aria-hidden="true" />
          <div className="editor-win-controls">
            <button
              type="button"
              className="editor-win-btn"
              aria-label={t("header.minimize", undefined, locale)}
              data-testid="editor-win-minimize"
              onClick={handleMinimizeWindow}
            >
              <MinimizeIcon />
            </button>
            <button
              type="button"
              className="editor-win-btn"
              aria-label={
                isMaximized
                  ? t("header.restore", undefined, locale)
                  : t("header.maximize", undefined, locale)
              }
              data-testid="editor-win-maximize"
              onClick={() => void handleMaximizeWindow()}
            >
              {isMaximized ? <RestoreIcon /> : <MaximizeIcon />}
            </button>
            <button
              type="button"
              className="editor-win-btn editor-win-btn-close"
              aria-label={t("header.close", undefined, locale)}
              data-testid="editor-win-close"
              onClick={handleCloseWindow}
            >
              <CloseIcon />
            </button>
          </div>
        </div>
      </header>

      <div className="editor-body">
        <div className="editor-main-row" data-testid="editor-main-row">
          <div className="editor-left-card">
            <nav
              className="editor-rail"
              aria-label={tEditor("editor.rail.aria", undefined, locale)}
              data-testid="editor-left-rail"
            >
              <div className="editor-rail-tabs" role="tablist">
                {EDITOR_RAIL_TABS.map((tab) => {
                  const tabLabel = tEditor(RAIL_LABEL_KEYS[tab], undefined, locale);
                  return (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab}
                      aria-label={tabLabel}
                      title={tabLabel}
                      data-testid={`editor-rail-tab-${tab}`}
                      className={`editor-rail-btn${activeTab === tab ? " editor-rail-btn-active" : ""}`}
                      onClick={() => setActiveTab(tab)}
                    >
                      {renderRailIcon(tab)}
                      <span className="sr-only">{tabLabel}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="editor-rail-btn"
                aria-label={tEditor("editor.settingsButton", undefined, locale)}
                title={tEditor("editor.settingsButton", undefined, locale)}
                data-testid="editor-project-settings-btn"
                onClick={() => setProjectSettingsOpen(true)}
              >
                <SettingsIcon width={16} height={16} />
                <span className="sr-only">{tEditor("editor.settingsButton", undefined, locale)}</span>
              </button>
            </nav>

            <aside className="editor-left-panel" data-testid="editor-left-panel">
          {activeTab === "media" ? (
            <MediaBinPanel
              projectId={project.id}
              projectName={project.name}
              mediaAssets={project.mediaAssets ?? []}
              segments={state.segments}
              overlayClips={state.overlayClips}
              api={api}
              locale={locale}
              importTrigger={importTrigger}
              onPreviewAsset={(asset) => {
                const curr = editorStore.getState();
                previewOriginRef.current = {
                  playheadSec: curr.playheadSec,
                  selectedKey: curr.selectedClipIds.join(","),
                };
                setPreviewAsset(asset);
              }}
              onAddToTimeline={handleAddMediaToTimeline}
              onMediaAssetsChanged={(nextAssets) => {
                editorStore.applyCommand((curr) => ({
                  project: curr.project ? { ...curr.project, mediaAssets: nextAssets } : null,
                }));
              }}
            />
          ) : null}

          {activeTab === "text" ? (
            <div className="editor-panel-stack" data-testid="editor-text-panel">
              <div className="editor-text-quickbar">
                <button
                  type="button"
                  className="btn-primary"
                  data-testid="editor-quick-add-text"
                  onClick={() => handleAddTextOverlay()}
                >
                  <PlusIcon width={14} height={14} />
                  <span>{tEditor("editor.text.quickAdd", undefined, locale)}</span>
                </button>
              </div>
              <Suspense fallback={null}>
                <LazyTextPresetsPanel
                  locale={locale}
                  api={api}
                  onApply={(item) => handleAddTextOverlay(item)}
                />
              </Suspense>
            </div>
          ) : null}

          {activeTab === "stickers" ? (
            <Suspense fallback={null}>
              <LazyStickersCatalogPanel
                locale={locale}
                api={api}
                onApply={(item) => handleApplyCatalogItem("sticker", item)}
              />
            </Suspense>
          ) : null}

          {activeTab === "audio" ? (
            <Suspense fallback={null}>
              <LazyAudioCatalogPanel
                locale={locale}
                api={api}
                projectId={project.id}
                onApply={(item) => handleApplyCatalogItem("audio", item)}
              />
            </Suspense>
          ) : null}

          {activeTab === "effects" ? (
            <Suspense fallback={null}>
              <LazyVideoEffectsCatalogPanel
                locale={locale}
                api={api}
                onApply={(item) => handleApplyCatalogItem("effect", item)}
              />
            </Suspense>
          ) : null}

          {activeTab === "transitions" ? (
            <Suspense fallback={null}>
              <LazyTransitionsCatalogPanel
                locale={locale}
                api={api}
                onApply={(item) => handleApplyCatalogItem("transition", item)}
              />
            </Suspense>
          ) : null}

          {activeTab === "captions" ? (
            <AutoCaptionsPanel
              locale={locale}
              api={api}
              projectId={project.id}
              audioClips={[
                ...state.segments
                  .filter((seg) => Boolean(seg.url || seg.originalUrl || seg.localUrl))
                  .map((seg) => ({
                    id: seg.id,
                    url: seg.url || seg.originalUrl || seg.localUrl,
                    startTime: seg.startTime ?? 0,
                    duration: seg.duration ?? 0,
                  })),
                ...state.overlayClips
                  .filter(
                    (clip) =>
                      (clip.type === "video" || clip.type === "audio") &&
                      Boolean(clip.url || clip.originalUrl || clip.localUrl),
                  )
                  .map((clip) => ({
                    id: clip.id,
                    url: clip.url || clip.originalUrl || clip.localUrl,
                    startTime: clip.timelineStart ?? clip.startTime ?? 0,
                    duration: clip.duration ?? 0,
                  })),
              ]}
              apiKey={
                typeof (project as Record<string, unknown>).customApiKey === "string"
                  ? String((project as Record<string, unknown>).customApiKey)
                  : undefined
              }
              includeRawContent
              enableGemini
              onBeforeStart={() => editorStore.flushAutosave()}
              onImportCues={handleImportSubtitleCues}
              onAutoCaptionsComplete={handleAutoCaptionsComplete}
            />
          ) : null}

          {activeTab === "filters" ? (
            <Suspense fallback={null}>
              <LazyFiltersCatalogPanel
                locale={locale}
                api={api}
                onApply={(item) => handleApplyCatalogItem("filter", item)}
              />
            </Suspense>
          ) : null}
          </aside>
        </div>

        <section className="editor-player-slot" data-testid="editor-player-slot">
          {renderPlayer ? (
            renderPlayer({ previewAsset })
          ) : (
            <EditorPlayer
              locale={locale}
              previewAsset={previewAsset}
              onClearPreviewAsset={() => setPreviewAsset(null)}
              onOpenStillFrame={(dataUrl, dims, captureFn) =>
                setStillFrameState({
                  dataUrl,
                  width: dims.width,
                  height: dims.height,
                  includeOverlays: true,
                  captureFn,
                })
              }
            />
          )}
        </section>

        <aside className="editor-inspector-slot" data-testid="editor-inspector-slot">
          {renderInspector ? (
            renderInspector()
          ) : (
            <EditorInspector
              api={api}
              locale={locale}
              onOpenProjectSettings={() => setProjectSettingsOpen(true)}
            />
          )}
        </aside>
        </div>

        <section className="editor-timeline-slot" data-testid="editor-timeline-slot">
          {renderTimeline ? (
            renderTimeline()
          ) : (
            <TimelinePanel
              api={api}
              locale={locale}
              hasOpenModal={
                shortcutsOpen ||
                projectSettingsOpen ||
                appSettingsOpen ||
                exportOpen ||
                Boolean(stillFrameState) ||
                Boolean(cropClipId) ||
                Boolean(reverseState)
              }
              onOpenProjectSettings={() => setProjectSettingsOpen(true)}
              onOpenCropModal={handleOpenCropModal}
              onOpenReverseModal={() => void handleOpenReverseModal()}
              onAddOverlay={() => handleAddTextOverlay()}
              onOpenAutoCaptions={() => setActiveTab("captions")}
            />
          )}
        </section>
      </div>

      <KeyboardShortcutsModal
        isOpen={shortcutsOpen}
        locale={locale}
        onClose={() => setShortcutsOpen(false)}
      />

      {projectSettingsOpen ? (
        <ProjectSettingsModal
          isOpen
          locale={locale}
          project={project}
          timelines={state.timelines}
          activeTimelineId={state.activeTimelineId}
          api={api}
          onApplySettings={handleApplyProjectSettings}
          onClose={() => setProjectSettingsOpen(false)}
        />
      ) : null}

      {appSettingsOpen ? (
        <Suspense fallback={null}>
          <LazySettingsModal
            api={api}
            locale={locale}
            onClose={() => setAppSettingsOpen(false)}
          />
        </Suspense>
      ) : null}

      {stillFrameState ? (
        <ExportStillFrameModal
          isOpen
          locale={locale}
          projectId={project.id}
          defaultFileName={`${project.name}_still`}
          previewDataUrl={stillFrameState.dataUrl}
          includeOverlays={stillFrameState.includeOverlays}
          projectWidth={stillFrameState.width}
          projectHeight={stillFrameState.height}
          api={api}
          onIncludeOverlaysChange={(include) => {
            setStillFrameState((prev) =>
              prev
                ? {
                    ...prev,
                    includeOverlays: include,
                    dataUrl: prev.captureFn ? prev.captureFn(include) : prev.dataUrl,
                  }
                : null,
            );
          }}
          onBeforeExport={() => editorStore.flushAutosave({ skipCoverCapture: true })}
          onClose={() => setStillFrameState(null)}
        />
      ) : null}

      {exportOpen ? (
        <Suspense fallback={null}>
          <LazyExportModalShell
            isOpen
            locale={locale}
            projectId={project.id}
            defaultFileName={project.name}
            defaultResolution={
              VALID_EXPORT_RESOLUTIONS.has(
                (state.exportOptions?.resolution || project.resolution) as ExportResolution,
              )
                ? ((state.exportOptions?.resolution || project.resolution) as ExportResolution)
                : "1080p"
            }
            coverPreviewUrl={
              exportCoverDataUrl ||
              (() => {
                const visual = state.overlayClips.find(
                  (c) => c.type === "video" || c.type === "image" || c.type === "compound",
                );
                if (typeof visual?.thumbnailUrl === "string") return visual.thumbnailUrl;
                return typeof project.coverUrl === "string" ? project.coverUrl : null;
              })()
            }
            previewMediaUrl={
              (() => {
                const visual = state.overlayClips.find(
                  (c) => c.type === "video" || c.type === "image" || c.type === "compound",
                );
                return visual?.url || visual?.localUrl || visual?.originalUrl || null;
              })()
            }
            previewMediaType={
              state.overlayClips.find((c) => c.type === "video" || c.type === "image" || c.type === "compound")
                ?.type === "image"
                ? "image"
                : "video"
            }
            durationSeconds={Math.max(
              state.duration,
              ...state.overlayClips.map((c) => (c.timelineStart ?? c.startTime ?? 0) + (c.duration ?? 0)),
              ...state.segments.map(
                (s) => (typeof s.timelineStart === "number" ? s.timelineStart : 0) + (s.duration ?? 0),
              ),
              0,
            )}
            mediaSummary={{
              videoCount: state.overlayClips.filter((c) => c.type === "video" || c.type === "compound").length,
              imageCount: state.overlayClips.filter((c) => c.type === "image").length,
              audioCount: state.overlayClips.filter((c) => c.type === "audio").length,
            }}
            hasMasks={state.overlayClips.some((c) => Boolean(c.maskEnabled))}
            warnings={exportJob.warnings}
            exportedFilePath={exportJob.exportedFilePath}
            captions={projectCaptionCues}
            isExporting={exportJob.isExporting}
            progress={exportJob.progress}
            stage={exportJob.stage}
            api={api}
            onBeforeExport={() => editorStore.flushAutosave({ skipCoverCapture: true })}
            onStartExport={handleStartExport}
            onCancelExport={handleCancelExport}
            onRunBenchmark={handleRunBenchmark}
            onClose={() => {
              stopExportPolling();
              setExportOpen(false);
            }}
          />
        </Suspense>
      ) : null}

      {cropTargetClip ? (
        <CropModal
          isOpen
          locale={locale}
          initialRect={cropTargetClip.cropRect ?? undefined}
          initialRotation={cropTargetClip.cropRotation ?? 0}
          previewUrl={cropTargetClip.url || cropTargetClip.localUrl || cropTargetClip.originalUrl || null}
          onApply={handleApplyCrop}
          onCancel={() => setCropClipId(null)}
        />
      ) : null}

      {reverseState ? (
        <ReverseModal
          isOpen
          locale={locale}
          jobId={reverseState.jobId}
          status={reverseState.status}
          errorMessage={reverseState.errorMessage}
          api={api}
          onCancel={async () => {
            reverseGenerationRef.current += 1;
            const jid = reverseState.jobId;
            setReverseState(null);
            await api.cancelVideoReverse(jid ?? undefined);
          }}
          onComplete={() => {
            applyReversedClipResult(
              reverseState.clipId,
              reverseState.pendingReversedUrl,
              reverseState.pendingReversedDuration,
            );
            setReverseState((prev) => (prev ? { ...prev, status: "completed" } : null));
          }}
          onClose={() => setReverseState(null)}
        />
      ) : null}
    </main>
  );
}
