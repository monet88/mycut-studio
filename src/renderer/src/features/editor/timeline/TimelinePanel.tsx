import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { OverlayClip } from "../../../../../shared/contracts/domain/project";
import type { ApiClient } from "../../../api/client";
import type { Locale } from "../../../i18n";
import { tEditor } from "../../../i18n/namespaces/editor";
import { isSafeLocalImageUrl } from "../../../platform/bridge";
import { isSafeSameOriginAudioUrl, isSafeStickerThumbnailUrl } from "../../catalogs/r2AssetCache";
import { editorStore } from "../editorStore";
import { useFilmstripFrames, useWaveformData } from "./mediaCacheHooks";
import { TimelineTabBar } from "./TimelineTabBar";
import { TimelineToolbar } from "./TimelineToolbar";
import {
  addMarkerAtPlayhead,
  applyClipTransform,
  compoundSelectedClips,
  copySelectedAttributes,
  copySelectedClips,
  createTimeline,
  cutSelectedClips,
  deleteSelectedClips,
  extractAudioFromSelected,
  getTimelineMarkers,
  pasteClipboardClips,
  pasteSelectedAttributes,
  removeMarkerAtPlayhead,
  splitClipsAtPlayhead,
  toggleProjectTimelineBool,
  toggleSelectedClipsActive,
  toggleTrackFlag,
  trimDeleteSide,
  uncompoundSelectedClips,
} from "./timelineOps";
import {
  buildTrackList,
  clampZoom,
  closeMainTrackGaps,
  computeTimelineDuration,
  formatTimecode,
  getClipDuration,
  getClipStart,
  getClipTrackIndex,
  getCutPoints,
  MIN_CLIP_DURATION,
  pxToTime,
  snapTime,
  timeToPx,
  zoomToPxPerSec,
  type ContextMenuState,
} from "./timelineTypes";

export interface TimelinePanelProps {
  api: ApiClient;
  locale: Locale;
  hasOpenModal?: boolean;
  onOpenProjectSettings?: () => void;
  onOpenCropModal?: () => void;
  onOpenReverseModal?: () => void;
  onAddOverlay?: () => void;
  onOpenAutoCaptions?: () => void;
}

interface ClipItemViewProps {
  clip: OverlayClip;
  projectId: string | undefined;
  zoom: number;
  fps: number;
  selected: boolean;
  isLocked: boolean;
  api: ApiClient;
  locale: Locale;
  onClipPointerDown: (e: React.PointerEvent<HTMLDivElement>, clip: OverlayClip, mode: "move" | "trim-left" | "trim-right") => void;
  onClipContextMenu: (e: React.MouseEvent<HTMLDivElement>, clip: OverlayClip) => void;
}

function TrackHeaderIcon({ children }: { children: React.ReactNode }) {
  return (
    <svg
      width={12}
      height={12}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

function ClipItemView({
  clip,
  projectId,
  zoom,
  fps,
  selected,
  isLocked,
  api,
  locale,
  onClipPointerDown,
  onClipContextMenu,
}: ClipItemViewProps) {
  const start = getClipStart(clip);
  const duration = getClipDuration(clip);
  const leftPx = timeToPx(start, zoom);
  const widthPx = Math.max(16, timeToPx(duration, zoom));
  const mediaUrl = clip.url || clip.originalUrl || clip.localUrl;
  const isVideo = clip.type === "video" || (!clip.type && Boolean(mediaUrl));
  const isAudio = clip.type === "audio" || isVideo;
  const mediaOffset =
    typeof clip.mediaOffset === "number" && Number.isFinite(clip.mediaOffset) ? clip.mediaOffset : 0;
  const speed =
    typeof clip.speed === "number" && Number.isFinite(clip.speed) && clip.speed > 0 ? clip.speed : 1;

  const frames = useFilmstripFrames(
    projectId,
    isVideo ? mediaUrl : undefined,
    clip.assetId,
    duration,
    zoom,
    api,
    mediaOffset,
    speed,
  );
  const waveform = useWaveformData(
    projectId,
    isAudio ? mediaUrl : undefined,
    clip.assetId,
    mediaOffset,
    duration,
    speed,
    api,
  );
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas || waveform.peaks.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#00c8ff";
    const barCount = Math.max(1, Math.min(waveform.peaks.length, Math.floor(w / 3)));
    const step = waveform.peaks.length / barCount;
    const barW = Math.max(1.5, w / barCount - 1);
    for (let i = 0; i < barCount; i += 1) {
      const idx = Math.min(waveform.peaks.length - 1, Math.floor(i * step));
      const amp = Math.max(0.08, Math.min(1, waveform.peaks[idx] ?? 0));
      const barH = Math.max(2, Math.round(amp * h));
      ctx.fillRect(Math.round(i * (w / barCount)), h - barH, barW, barH);
    }
  }, [waveform.peaks, widthPx]);

  const clipId = clip.id || "clip";
  const label = clip.name || clip.textContent || clip.type || clipId;
  const keyframes = Array.isArray(clip.keyframes) ? clip.keyframes : [];

  return (
    <div
      className={`tl-clip tl-clip-${clip.type || "video"}${selected ? " tl-clip-selected" : ""}${clip.disabled ? " tl-clip-disabled" : ""}${isLocked ? " tl-clip-locked" : ""}`}
      data-testid={`timeline-clip-${clipId}`}
      data-clip-id={clipId}
      style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        onClipPointerDown(e, clip, "move");
      }}
      onContextMenu={(e) => onClipContextMenu(e, clip)}
    >
      {frames.length > 0 ? (
        <div className="tl-clip-filmstrip" aria-hidden="true">
          {frames.map((frame) => (
            <img key={frame.key} src={frame.url} alt="" className="tl-clip-frame" loading="lazy" />
          ))}
        </div>
      ) : null}

      {waveform.peaks.length > 0 ? (
        <div
          className="tl-clip-waveform"
          data-waveform-url={waveform.url ?? undefined}
          aria-hidden="true"
        >
          <canvas
            ref={waveformCanvasRef}
            className="tl-clip-waveform-canvas"
            data-testid={`timeline-clip-waveform-${clipId}`}
            width={Math.max(16, Math.round(widthPx))}
            height={12}
          />
        </div>
      ) : null}

      <div className="tl-clip-label">
        <span className="tl-clip-name">{label}</span>
        <span className="tl-clip-duration" data-testid={`timeline-clip-duration-${clipId}`}>
          {formatTimecode(duration, fps)}
        </span>
        {clip.isCompound ? (
          <span className="tl-clip-badge">{tEditor("editor.timeline.clip.compound", undefined, locale)}</span>
        ) : null}
        {clip.isFreeze ? (
          <span className="tl-clip-badge">{tEditor("editor.timeline.clip.freeze", undefined, locale)}</span>
        ) : null}
        {clip.disabled ? (
          <span className="tl-clip-badge">{tEditor("editor.timeline.clip.disabled", undefined, locale)}</span>
        ) : null}
      </div>

      {keyframes.map((kf, idx) => {
        const kfTime = typeof kf.time === "number" ? kf.time : 0;
        const kfLeft = timeToPx(Math.min(duration, Math.max(0, kfTime)), zoom);
        return (
          <span
            key={`${clipId}_kf_${idx}`}
            className="tl-kf-diamond"
            style={{ left: `${kfLeft}px` }}
            aria-hidden="true"
          />
        );
      })}

      <div
        className="tl-clip-handle tl-clip-handle-left"
        data-testid={`timeline-clip-trim-left-${clipId}`}
        title={tEditor("editor.timeline.clip.trimLeft", undefined, locale)}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (e.button !== 0) return;
          onClipPointerDown(e, clip, "trim-left");
        }}
      />
      <div
        className="tl-clip-handle tl-clip-handle-right"
        data-testid={`timeline-clip-trim-right-${clipId}`}
        title={tEditor("editor.timeline.clip.trimRight", undefined, locale)}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (e.button !== 0) return;
          onClipPointerDown(e, clip, "trim-right");
        }}
      />
    </div>
  );
}

export function TimelinePanel({
  api,
  locale,
  hasOpenModal = false,
  onOpenProjectSettings,
  onOpenCropModal,
  onOpenReverseModal,
  onAddOverlay,
  onOpenAutoCaptions,
}: TimelinePanelProps) {
  const state = editorStore.useStore();
  const project = state.project;
  const zoom = state.timelineZoom || 1;
  const fps = state.exportOptions.fps || 30;
  const activeTl = useMemo(
    () => state.timelines.find((t) => t.id === state.activeTimelineId) ?? state.timelines[0],
    [state.timelines, state.activeTimelineId],
  );
  const isMagnetic =
    typeof activeTl?.isMagnetic === "boolean" ? activeTl.isMagnetic : (project?.isMagnetic ?? true);
  const isSnapping =
    typeof activeTl?.isSnapping === "boolean" ? activeTl.isSnapping : (project?.isSnapping ?? true);
  const isLinkage =
    typeof activeTl?.isLinkage === "boolean" ? activeTl.isLinkage : (project?.isLinkage ?? true);

  const mutedSet = useMemo(() => {
    const raw = Array.isArray(activeTl?.mutedTracks)
      ? (activeTl.mutedTracks as Array<number | string>)
      : (project?.mutedTracks ?? []);
    return new Set(raw.map(Number));
  }, [activeTl?.mutedTracks, project?.mutedTracks]);
  const hiddenSet = useMemo(() => {
    const raw = Array.isArray(activeTl?.hiddenTracks)
      ? (activeTl.hiddenTracks as Array<number | string>)
      : (project?.hiddenTracks ?? []);
    return new Set(raw.map(Number));
  }, [activeTl?.hiddenTracks, project?.hiddenTracks]);
  const lockedSet = useMemo(() => {
    const raw = Array.isArray(activeTl?.lockedTracks)
      ? (activeTl.lockedTracks as Array<number | string>)
      : (project?.lockedTracks ?? []);
    return new Set(raw.map(Number));
  }, [activeTl?.lockedTracks, project?.lockedTracks]);

  const tracks = useMemo(() => buildTrackList(state.overlayClips), [state.overlayClips]);
  const markers = useMemo(() => getTimelineMarkers(state), [state]);
  const totalSec = Math.max(20, state.duration + 5);
  const totalWidthPx = timeToPx(totalSec, zoom);

  const playheadRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const zoomSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [toolMode, setToolMode] = useState<"select" | "split">("select");

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
      editorStore.abortTransaction();
    };
  }, []);

  const handleZoomChange = useCallback(
    (nextZoom: number) => {
      const clamped = clampZoom(nextZoom);
      editorStore.setState((prev) => ({
        ...prev,
        timelineZoom: clamped,
        project: prev.project ? { ...prev.project, timelineZoom: clamped } : null,
      }));
      if (project?.id && typeof api.saveTimelineZoom === "function") {
        void api.saveTimelineZoom(project.id, clamped).catch(() => {});
      }
    },
    [api, project?.id],
  );

  const handleFitZoom = useCallback(() => {
    const dur = Math.max(1, state.duration || 10);
    const viewportWidth = scrollRef.current?.clientWidth || 720;
    const targetZoom = clampZoom(viewportWidth / (dur * 60));
    handleZoomChange(targetZoom);
  }, [handleZoomChange, state.duration]);

  useEffect(() => {
    return () => {
      if (zoomSaveTimerRef.current) clearTimeout(zoomSaveTimerRef.current);
    };
  }, []);

  // 60fps DOM-ref playhead scrubbing
  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const calcSec = (clientX: number) => pxToTime(Math.max(0, clientX - rect.left), zoom);
    const initialSec = calcSec(e.clientX);
    if (playheadRef.current) {
      playheadRef.current.style.transform = `translate3d(${timeToPx(initialSec, zoom)}px, 0, 0)`;
    }

    let latestSec = initialSec;
    const onMove = (ev: PointerEvent) => {
      latestSec = calcSec(ev.clientX);
      if (playheadRef.current) {
        playheadRef.current.style.transform = `translate3d(${timeToPx(latestSec, zoom)}px, 0, 0)`;
      }
    };
    const onEnd = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      editorStore.setState((prev) => ({ ...prev, playheadSec: latestSec }));
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
  };

  // 60fps DOM-ref clip move / trim with transaction coalescing
  const handleClipPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    clip: OverlayClip,
    mode: "move" | "trim-left" | "trim-right",
  ) => {
    const clipId = clip.id;
    if (!clipId) return;
    const trackIdx = getClipTrackIndex(clip);
    if (lockedSet.has(trackIdx)) return;

    const clipEl =
      mode === "move"
        ? e.currentTarget
        : (e.currentTarget.closest("[data-clip-id]") as HTMLDivElement | null);
    if (!clipEl) return;

    const startX = e.clientX;
    const origStart = getClipStart(clip);
    const origDur = getClipDuration(clip);
    if (toolMode === "split" && mode === "move") {
      const rect = clipEl.getBoundingClientRect();
      const clickedSec = origStart + Math.min(origDur, pxToTime(e.clientX - rect.left, zoom));
      editorStore.setState((prev) => ({
        ...prev,
        selectedClipIds: [clipId],
        playheadSec: clickedSec,
      }));
      splitClipsAtPlayhead(false);
      return;
    }
    const origOffset =
      typeof clip.mediaOffset === "number" && Number.isFinite(clip.mediaOffset)
        ? clip.mediaOffset
        : 0;
    const speed =
      typeof clip.speed === "number" && Number.isFinite(clip.speed) && clip.speed > 0
        ? clip.speed
        : 1;
    const pxPerSec = zoomToPxPerSec(zoom);
    const snapThreshSec = 8 / pxPerSec;

    editorStore.setState((prev) => ({
      ...prev,
      selectedClipIds: prev.selectedClipIds.includes(clipId) ? prev.selectedClipIds : [clipId],
    }));
    editorStore.beginTransaction(`clip-${mode}`);

    let finalStart = origStart;
    let finalDur = origDur;
    let finalOffset = origOffset;
    let finalTrackIndex = trackIdx;
    let aborted = false;

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKeyDown);
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null;
      }
    };
    dragCleanupRef.current = cleanup;

    const resetDom = () => {
      clipEl.style.transform = "";
      clipEl.style.left = `${timeToPx(origStart, zoom)}px`;
      clipEl.style.width = `${Math.max(16, timeToPx(origDur, zoom))}px`;
    };

    const onMove = (ev: PointerEvent) => {
      const deltaSec = (ev.clientX - startX) / pxPerSec;
      const curr = editorStore.getState();
      if (mode === "move") {
        const rawStart = Math.max(0, origStart + deltaSec);
        finalStart = snapTime(
          rawStart,
          curr.overlayClips,
          clipId,
          curr.playheadSec,
          markers,
          snapThreshSec,
          isSnapping,
        );
        if (scrollRef.current) {
          const laneEls = scrollRef.current.querySelectorAll<HTMLElement>('[data-testid^="timeline-lane-"]');
          for (const laneEl of laneEls) {
            const rect = laneEl.getBoundingClientRect();
            if (ev.clientY >= rect.top && ev.clientY <= rect.bottom) {
              const candidateTrack = Number(laneEl.dataset.testid?.replace("timeline-lane-", ""));
              if (Number.isFinite(candidateTrack) && !lockedSet.has(candidateTrack)) {
                finalTrackIndex = candidateTrack;
              }
              break;
            }
          }
        }
        clipEl.style.transform = `translate3d(${(finalStart - origStart) * pxPerSec}px, 0, 0)`;
      } else if (mode === "trim-left") {
        const maxDelta = origDur - MIN_CLIP_DURATION;
        const minDelta = Math.max(-origStart, -origOffset / speed);
        const clampedDelta = Math.min(maxDelta, Math.max(minDelta, deltaSec));
        finalStart = Math.max(0, origStart + clampedDelta);
        finalDur = Math.max(MIN_CLIP_DURATION, origDur - (finalStart - origStart));
        finalOffset = Math.max(0, origOffset + (finalStart - origStart) * speed);
        clipEl.style.left = `${timeToPx(finalStart, zoom)}px`;
        clipEl.style.width = `${Math.max(16, timeToPx(finalDur, zoom))}px`;
      } else {
        finalDur = Math.max(MIN_CLIP_DURATION, origDur + deltaSec);
        clipEl.style.width = `${Math.max(16, timeToPx(finalDur, zoom))}px`;
      }
    };

    const onCancel = () => {
      if (aborted) return;
      aborted = true;
      cleanup();
      resetDom();
      editorStore.abortTransaction();
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        onCancel();
      }
    };

    const onUp = () => {
      if (aborted) return;
      cleanup();
      clipEl.style.transform = "";
      const changed =
        finalStart !== origStart || finalDur !== origDur || finalTrackIndex !== trackIdx;
      if (!changed) {
        editorStore.abortTransaction();
        return;
      }
      let committedChange = true;
      editorStore.applyCommand((curr) => {
        let nextClips = curr.overlayClips.map((c) =>
          c.id === clipId
            ? {
                ...c,
                trackIndex: finalTrackIndex,
                timelineStart: finalStart,
                startTime: finalStart,
                duration: finalDur,
                endTime: finalStart + finalDur,
                mediaOffset: finalOffset,
              }
            : c,
        );
        if (isMagnetic && finalTrackIndex === 1) {
          nextClips = closeMainTrackGaps(nextClips);
        }
        const updated = nextClips.find((c) => c.id === clipId);
        if (
          updated &&
          getClipStart(updated) === origStart &&
          getClipDuration(updated) === origDur &&
          getClipTrackIndex(updated) === trackIdx
        ) {
          committedChange = false;
          return {};
        }
        return {
          overlayClips: nextClips,
          duration: computeTimelineDuration(curr.segments, nextClips),
        };
      });
      if (committedChange) {
        editorStore.commitTransaction();
      } else {
        editorStore.abortTransaction();
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKeyDown);
  };

  // Drop from Media Bin or Catalogs
  const handleLaneDrop = (e: React.DragEvent<HTMLDivElement>, trackIndex: number) => {
    e.preventDefault();
    if (lockedSet.has(trackIndex)) return;
    const raw = e.dataTransfer?.getData("application/json");
    if (!raw) return;
    try {
      const payload = JSON.parse(raw) as Record<string, unknown>;
      const rect = e.currentTarget.getBoundingClientRect();
      const dropTime = pxToTime(Math.max(0, e.clientX - rect.left), zoom);
      const dur = typeof payload.duration === "number" && payload.duration > 0 ? payload.duration : 5;
      const rawType = typeof payload.type === "string" ? payload.type : "video";
      const strippedType = rawType.startsWith("catcut/") ? rawType.slice("catcut/".length) : rawType;
      const clipType = strippedType === "text-preset" ? "text" : strippedType;
      const rawUrl = typeof payload.url === "string" ? payload.url.trim() : "";
      const safeUrl =
        rawUrl &&
        (clipType === "sticker"
          ? isSafeStickerThumbnailUrl(rawUrl)
          : clipType === "audio"
            ? isSafeSameOriginAudioUrl(rawUrl)
            : isSafeLocalImageUrl(rawUrl))
          ? rawUrl
          : undefined;
      const payloadId = typeof payload.id === "string" ? payload.id : undefined;
      const newClip: OverlayClip = {
        id: `drop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        assetId: payloadId,
        type: clipType,
        name: typeof payload.name === "string" ? payload.name : undefined,
        url: safeUrl,
        ...(clipType === "sticker" && payloadId ? { stickerId: payloadId } : {}),
        ...(clipType === "filter" && payloadId ? { filterId: payloadId } : {}),
        ...(clipType === "effect" && payloadId ? { effectId: payloadId } : {}),
        trackIndex,
        timelineStart: dropTime,
        startTime: dropTime,
        duration: dur,
        endTime: dropTime + dur,
      };
      editorStore.applyCommand((curr) => {
        let nextClips = [...curr.overlayClips, newClip];
        if (curr.project?.isMagnetic && trackIndex === 1) {
          nextClips = closeMainTrackGaps(nextClips);
        }
        return {
          overlayClips: nextClips,
          selectedClipIds: [newClip.id!],
          duration: computeTimelineDuration(curr.segments, nextClips),
        };
      });
    } catch {
      // Ignore malformed drop payloads.
    }
  };

  // Close context menu on outside click
  useEffect(() => {
    if (!contextMenu) return;
    const onDown = () => setContextMenu(null);
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [contextMenu]);

  // Full Keyboard Shortcut Registry (hc parity)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (hasOpenModal || document.querySelector('[role="dialog"]')) return;
      const target = e.target as HTMLElement | null;
      const isEditable =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;
      if (isEditable) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const frameSec = 1 / fps;

      if (e.key === "Escape") {
        setContextMenu(null);
        editorStore.abortTransaction();
        return;
      }
      if (e.key === " " && !mod && !e.altKey) {
        e.preventDefault();
        editorStore.setState((prev) => ({ ...prev, isPlaying: !prev.isPlaying }));
        return;
      }
      if (e.key === "ArrowLeft" && !mod) {
        e.preventDefault();
        const step = e.shiftKey ? frameSec * 5 : frameSec;
        editorStore.setState((prev) => ({ ...prev, playheadSec: Math.max(0, prev.playheadSec - step) }));
        return;
      }
      if (e.key === "ArrowRight" && !mod) {
        e.preventDefault();
        const step = e.shiftKey ? frameSec * 5 : frameSec;
        editorStore.setState((prev) => ({ ...prev, playheadSec: prev.playheadSec + step }));
        return;
      }
      if (e.key === "Home") {
        e.preventDefault();
        editorStore.setState((prev) => ({ ...prev, playheadSec: 0 }));
        return;
      }
      if (e.key === "End") {
        e.preventDefault();
        editorStore.setState((prev) => ({ ...prev, playheadSec: prev.duration }));
        return;
      }
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        const curr = editorStore.getState();
        const cuts = getCutPoints(curr.overlayClips);
        const targetCut =
          e.key === "ArrowUp"
            ? [...cuts].reverse().find((c) => c < curr.playheadSec - 0.001) ?? 0
            : cuts.find((c) => c > curr.playheadSec + 0.001) ?? curr.duration;
        editorStore.setState((prev) => ({ ...prev, playheadSec: targetCut }));
        return;
      }
      if (mod && (e.key === "." || e.key === ",")) {
        e.preventDefault();
        const delta = e.key === "." ? frameSec : -frameSec;
        editorStore.applyCommand((curr) => {
          const sel = new Set(curr.selectedClipIds);
          if (sel.size === 0) return {};
          let changed = false;
          const nextClips = curr.overlayClips.map((c) => {
            if (!c.id || !sel.has(c.id) || lockedSet.has(getClipTrackIndex(c))) return c;
            changed = true;
            const s = Math.max(0, getClipStart(c) + delta);
            const d = getClipDuration(c);
            return { ...c, timelineStart: s, startTime: s, endTime: s + d };
          });
          if (!changed) return {};
          return { overlayClips: nextClips, duration: computeTimelineDuration(curr.segments, nextClips) };
        });
        return;
      }
      if (mod && key === "c") {
        e.preventDefault();
        copySelectedClips();
      } else if (mod && key === "x") {
        e.preventDefault();
        cutSelectedClips();
      } else if (mod && key === "v") {
        e.preventDefault();
        pasteClipboardClips();
      } else if (mod && key === "a") {
        e.preventDefault();
        editorStore.setState((prev) => ({
          ...prev,
          selectedClipIds: prev.overlayClips.map((c) => c.id).filter((id): id is string => Boolean(id)),
        }));
      } else if (e.altKey && key === "x") {
        e.preventDefault();
        editorStore.setState((prev) => ({ ...prev, selectedClipIds: [] }));
      } else if (mod && key === "r") {
        e.preventDefault();
        applyClipTransform("reverse");
      } else if ((mod && key === "b" && e.shiftKey)) {
        e.preventDefault();
        splitClipsAtPlayhead(true);
      } else if ((mod && key === "b") || (!mod && !e.altKey && key === "c")) {
        e.preventDefault();
        splitClipsAtPlayhead(false);
      } else if (!mod && !e.altKey && key === "q") {
        e.preventDefault();
        trimDeleteSide("left");
      } else if (!mod && !e.altKey && key === "w") {
        e.preventDefault();
        trimDeleteSide("right");
      } else if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        deleteSelectedClips(false);
      } else if (key === "m" && (e.shiftKey || e.altKey)) {
        e.preventDefault();
        removeMarkerAtPlayhead();
      } else if (!mod && !e.altKey && key === "m") {
        e.preventDefault();
        addMarkerAtPlayhead();
      } else if (mod && e.shiftKey && key === "s") {
        e.preventDefault();
        extractAudioFromSelected();
      } else if (!mod && !e.altKey && key === "p") {
        e.preventDefault();
        toggleProjectTimelineBool("isMagnetic");
      } else if (!mod && !e.altKey && key === "n") {
        e.preventDefault();
        toggleProjectTimelineBool("isSnapping");
      } else if (e.key === "`" || (mod && key === "l")) {
        e.preventDefault();
        toggleProjectTimelineBool("isLinkage");
      } else if (mod && (e.key === "=" || e.key === "+")) {
        e.preventDefault();
        handleZoomChange(zoom + 0.25);
      } else if (mod && e.key === "-") {
        e.preventDefault();
        handleZoomChange(zoom - 0.25);
      } else if (e.shiftKey && key === "z" && !mod) {
        e.preventDefault();
        handleFitZoom();
      } else if (!mod && !e.altKey && key === "v") {
        e.preventDefault();
        toggleSelectedClipsActive();
      } else if (e.altKey && e.shiftKey && key === "g") {
        e.preventDefault();
        uncompoundSelectedClips();
      } else if (e.altKey && key === "g") {
        e.preventDefault();
        compoundSelectedClips();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fps, handleFitZoom, handleZoomChange, hasOpenModal, lockedSet, zoom]);

  const rulerTicks = useMemo(() => {
    const step = zoom >= 2 ? 1 : zoom >= 0.8 ? 2 : 5;
    const ticks: number[] = [];
    for (let t = 0; t <= totalSec; t += step) ticks.push(t);
    return ticks;
  }, [totalSec, zoom]);

  const mainTrackClips = useMemo(
    () =>
      state.overlayClips
        .filter((c) => getClipTrackIndex(c) === 1)
        .sort((a, b) => getClipStart(a) - getClipStart(b)),
    [state.overlayClips],
  );

  const selectedSet = useMemo(() => new Set(state.selectedClipIds), [state.selectedClipIds]);

  return (
    <div
      className="tl-root"
      data-testid="timeline-panel"
      onWheel={(e) => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          handleZoomChange(zoom + (e.deltaY < 0 ? 0.2 : -0.2));
        }
      }}
    >
      <TimelineTabBar
        timelines={state.timelines}
        activeTimelineId={state.activeTimelineId}
        locale={locale}
        onOpenSettings={onOpenProjectSettings}
      />

      <TimelineToolbar
        locale={locale}
        canUndo={state.undoStack.length > 0}
        canRedo={state.redoStack.length > 0}
        hasSelection={state.selectedClipIds.length > 0}
        isMagnetic={isMagnetic}
        isSnapping={isSnapping}
        isLinkage={isLinkage}
        zoom={zoom}
        onZoomChange={handleZoomChange}
        onFitZoom={handleFitZoom}
        onOpenCropModal={onOpenCropModal}
        onOpenReverseModal={onOpenReverseModal}
        onCreateTimeline={() =>
          createTimeline(
            tEditor("editor.timeline.tabs.defaultName", { index: state.timelines.length + 1 }, locale),
          )
        }
        toolMode={toolMode}
        onToggleToolMode={() => setToolMode((m) => (m === "select" ? "split" : "select"))}
        onAddOverlay={onAddOverlay}
        onOpenAutoCaptions={onOpenAutoCaptions}
      />

      <div className="tl-body">
        <div className="tl-headers">
          <div className="tl-ruler-corner" aria-hidden="true" />
          {tracks.map((track) => {
            const muted = mutedSet.has(track.trackIndex);
            const hidden = hiddenSet.has(track.trackIndex);
            const locked = lockedSet.has(track.trackIndex);
            const trackLabel =
              track.kind === "video"
                ? tEditor("editor.timeline.track.mainVideo", undefined, locale)
                : track.kind === "audio"
                  ? tEditor("editor.timeline.track.audio", { index: Math.abs(track.trackIndex) }, locale)
                  : tEditor("editor.timeline.track.overlay", { index: track.trackIndex - 1 }, locale);

            return (
              <div
                key={track.trackIndex}
                className="tl-track-header"
                data-testid={`timeline-track-header-${track.trackIndex}`}
              >
                <span className="tl-track-label">
                  <span className="tl-track-icon" aria-hidden="true">
                    {track.kind === "video" ? (
                      <TrackHeaderIcon>
                        <rect x="2" y="4" width="20" height="16" rx="2" />
                        <path d="M7 4v16" />
                        <path d="M17 4v16" />
                      </TrackHeaderIcon>
                    ) : track.kind === "audio" ? (
                      <TrackHeaderIcon>
                        <path d="M9 18V5l12-2v13" />
                        <circle cx="6" cy="18" r="3" />
                        <circle cx="18" cy="16" r="3" />
                      </TrackHeaderIcon>
                    ) : (
                      <TrackHeaderIcon>
                        <polygon points="12 2 2 7 12 12 22 7 12 2" />
                        <polyline points="2 17 12 22 22 17" />
                      </TrackHeaderIcon>
                    )}
                  </span>
                  <span className="tl-track-name">{trackLabel}</span>
                </span>
                <div className="tl-track-controls">
                  <button
                    type="button"
                    className={`tl-track-btn${muted ? " tl-track-btn-active" : ""}`}
                    data-testid={`timeline-track-mute-${track.trackIndex}`}
                    aria-pressed={muted}
                    aria-label={
                      muted
                        ? tEditor("editor.timeline.track.unmute", undefined, locale)
                        : tEditor("editor.timeline.track.mute", undefined, locale)
                    }
                    title={
                      muted
                        ? tEditor("editor.timeline.track.unmute", undefined, locale)
                        : tEditor("editor.timeline.track.mute", undefined, locale)
                    }
                    onClick={() => toggleTrackFlag("mutedTracks", track.trackIndex)}
                  >
                    <TrackHeaderIcon>
                      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                      {muted ? (
                        <>
                          <line x1="23" y1="9" x2="17" y2="15" />
                          <line x1="17" y1="9" x2="23" y2="15" />
                        </>
                      ) : (
                        <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                      )}
                    </TrackHeaderIcon>
                  </button>
                  <button
                    type="button"
                    className={`tl-track-btn${hidden ? " tl-track-btn-active" : ""}`}
                    data-testid={`timeline-track-hide-${track.trackIndex}`}
                    aria-pressed={hidden}
                    aria-label={
                      hidden
                        ? tEditor("editor.timeline.track.show", undefined, locale)
                        : tEditor("editor.timeline.track.hide", undefined, locale)
                    }
                    title={
                      hidden
                        ? tEditor("editor.timeline.track.show", undefined, locale)
                        : tEditor("editor.timeline.track.hide", undefined, locale)
                    }
                    onClick={() => toggleTrackFlag("hiddenTracks", track.trackIndex)}
                  >
                    <TrackHeaderIcon>
                      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                      {hidden ? (
                        <line x1="3" y1="3" x2="21" y2="21" />
                      ) : (
                        <circle cx="12" cy="12" r="3" />
                      )}
                    </TrackHeaderIcon>
                  </button>
                  <button
                    type="button"
                    className={`tl-track-btn${locked ? " tl-track-btn-active" : ""}`}
                    data-testid={`timeline-track-lock-${track.trackIndex}`}
                    aria-pressed={locked}
                    aria-label={
                      locked
                        ? tEditor("editor.timeline.track.unlock", undefined, locale)
                        : tEditor("editor.timeline.track.lock", undefined, locale)
                    }
                    title={
                      locked
                        ? tEditor("editor.timeline.track.unlock", undefined, locale)
                        : tEditor("editor.timeline.track.lock", undefined, locale)
                    }
                    onClick={() => toggleTrackFlag("lockedTracks", track.trackIndex)}
                  >
                    <TrackHeaderIcon>
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      {locked ? (
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      ) : (
                        <path d="M7 11V7a5 5 0 0 1 9.9-1" />
                      )}
                    </TrackHeaderIcon>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="tl-scroll" ref={scrollRef}>
          <div className="tl-canvas" style={{ width: `${totalWidthPx}px` }}>
            <div
              className="tl-ruler"
              data-testid="timeline-ruler"
              aria-label={tEditor("editor.timeline.ruler.aria", undefined, locale)}
              onPointerDown={handleRulerPointerDown}
            >
              {rulerTicks.map((t) => (
                <span key={t} className="tl-ruler-tick" style={{ left: `${timeToPx(t, zoom)}px` }}>
                  {formatTimecode(t, fps)}
                </span>
              ))}
              {markers.map((marker) => (
                <span
                  key={marker.id}
                  className="tl-marker-pin"
                  data-testid={`timeline-marker-${marker.id}`}
                  style={{ left: `${timeToPx(marker.time, zoom)}px` }}
                />
              ))}
            </div>

            <div className="tl-lanes">
              {tracks.map((track) => {
                const trackClips = state.overlayClips.filter(
                  (c) => getClipTrackIndex(c) === track.trackIndex,
                );
                const isLocked = lockedSet.has(track.trackIndex);

                return (
                  <div
                    key={track.trackIndex}
                    className={`tl-lane${track.kind === "video" ? " tl-lane-main" : ""}`}
                    data-testid={`timeline-lane-${track.trackIndex}`}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleLaneDrop(e, track.trackIndex)}
                  >
                    {trackClips.map((clip, idx) => (
                      <ClipItemView
                        key={clip.id || `${track.trackIndex}_${idx}`}
                        clip={clip}
                        projectId={project?.id}
                        zoom={zoom}
                        fps={fps}
                        selected={Boolean(clip.id && selectedSet.has(clip.id))}
                        isLocked={isLocked}
                        api={api}
                        locale={locale}
                        onClipPointerDown={handleClipPointerDown}
                        onClipContextMenu={(ev, c) => {
                          ev.preventDefault();
                          if (!c.id) return;
                          editorStore.setState((prev) => ({
                            ...prev,
                            selectedClipIds: [c.id!],
                          }));
                          setContextMenu({ clipId: c.id, x: ev.clientX, y: ev.clientY });
                        }}
                      />
                    ))}

                    {track.trackIndex === 1 &&
                      mainTrackClips.slice(0, -1).map((clip, idx) => {
                        const nextClip = mainTrackClips[idx + 1];
                        if (!nextClip) return null;
                        const cutSec = getClipStart(clip) + getClipDuration(clip);
                        if (Math.abs(getClipStart(nextClip) - cutSec) > 0.15) return null;
                        return (
                          <button
                            key={`tr_${clip.id || idx}`}
                            type="button"
                            className={`tl-transition-pill${clip.outTransition ? " tl-transition-pill-active" : ""}`}
                            data-testid={`timeline-transition-${clip.id || idx}`}
                            style={{ left: `${timeToPx(cutSec, zoom)}px` }}
                            title={tEditor("editor.timeline.clip.transition", undefined, locale)}
                            aria-label={tEditor("editor.timeline.clip.transition", undefined, locale)}
                            onClick={() => {
                              editorStore.applyCommand((curr) => ({
                                overlayClips: curr.overlayClips.map((c) =>
                                  c.id === clip.id
                                    ? {
                                        ...c,
                                        outTransition: c.outTransition
                                          ? null
                                          : { transitionId: "fade", duration: 0.5 },
                                      }
                                    : c,
                                ),
                              }));
                            }}
                          >
                            <span aria-hidden="true">{"\u21C4"}</span>
                          </button>
                        );
                      })}
                  </div>
                );
              })}
            </div>

            <div
              ref={playheadRef}
              className="tl-playhead"
              data-testid="timeline-playhead"
              aria-label={tEditor("editor.timeline.playhead.aria", undefined, locale)}
              style={{ transform: `translate3d(${timeToPx(state.playheadSec, zoom)}px, 0, 0)` }}
            />
          </div>
          {state.overlayClips.length === 0 ? (
            <div
              className="tl-empty-dropzone"
              data-testid="timeline-empty-dropzone"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => handleLaneDrop(e, 1)}
            >
              <TrackHeaderIcon>
                <rect x="2" y="4" width="20" height="16" rx="2" />
                <line x1="2" y1="12" x2="22" y2="12" />
                <line x1="7" y1="4" x2="7" y2="20" />
                <line x1="17" y1="4" x2="17" y2="20" />
              </TrackHeaderIcon>
              <span>{tEditor("editor.timeline.emptyDropzone", undefined, locale)}</span>
            </div>
          ) : null}
        </div>
      </div>

      {contextMenu ? (
        <div
          className="tl-context-menu"
          role="menu"
          data-testid="timeline-context-menu"
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
        >
          <button type="button" className="tl-ctx-item" onClick={() => { copySelectedClips(); setContextMenu(null); }}>
            {tEditor("editor.timeline.ctx.copy", undefined, locale)}
          </button>
          <button type="button" className="tl-ctx-item" onClick={() => { cutSelectedClips(); setContextMenu(null); }}>
            {tEditor("editor.timeline.ctx.cut", undefined, locale)}
          </button>
          <button type="button" className="tl-ctx-item" onClick={() => { pasteClipboardClips(); setContextMenu(null); }}>
            {tEditor("editor.timeline.ctx.paste", undefined, locale)}
          </button>
          <button type="button" className="tl-ctx-item" onClick={() => { copySelectedAttributes(); setContextMenu(null); }}>
            {tEditor("editor.timeline.ctx.copyAttrs", undefined, locale)}
          </button>
          <button type="button" className="tl-ctx-item" onClick={() => { pasteSelectedAttributes(); setContextMenu(null); }}>
            {tEditor("editor.timeline.ctx.pasteAttrs", undefined, locale)}
          </button>
          <button type="button" className="tl-ctx-item" onClick={() => { toggleSelectedClipsActive(); setContextMenu(null); }}>
            {state.overlayClips.find((c) => c.id === contextMenu.clipId)?.disabled
              ? tEditor("editor.timeline.ctx.activate", undefined, locale)
              : tEditor("editor.timeline.ctx.deactivate", undefined, locale)}
          </button>
          <button type="button" className="tl-ctx-item" onClick={() => { compoundSelectedClips(); setContextMenu(null); }}>
            {tEditor("editor.timeline.ctx.compound", undefined, locale)}
          </button>
          <button type="button" className="tl-ctx-item" onClick={() => { uncompoundSelectedClips(); setContextMenu(null); }}>
            {tEditor("editor.timeline.ctx.uncompound", undefined, locale)}
          </button>
          <button
            type="button"
            className="tl-ctx-item"
            onClick={() => {
              const target = state.overlayClips.find((c) => c.id === contextMenu.clipId);
              const url = target?.url || target?.localUrl || target?.originalUrl;
              if (url) {
                void api.revealInFolder({ url, projectId: project?.id }).catch(() => {});
              }
              setContextMenu(null);
            }}
          >
            {tEditor("editor.timeline.ctx.revealFile", undefined, locale)}
          </button>
          <button type="button" className="tl-ctx-item tl-ctx-danger" onClick={() => { deleteSelectedClips(false); setContextMenu(null); }}>
            {tEditor("editor.timeline.ctx.delete", undefined, locale)}
          </button>
        </div>
      ) : null}
    </div>
  );
}
