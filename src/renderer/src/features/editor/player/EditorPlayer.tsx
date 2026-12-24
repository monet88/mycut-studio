import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { evaluateClipAtTime } from "../../../../../shared/contracts/domain/keyframe-eval";
import type { MediaAsset, OverlayClip } from "../../../../../shared/contracts/domain/project";
import type { Locale } from "../../../i18n";
import { tEditor } from "../../../i18n/namespaces/editor";
import { isSafeLocalImageUrl } from "../../../platform/bridge";
import { editorStore } from "../editorStore";
import { getClipTrackIndex } from "../timeline/timelineTypes";
import {
  ASPECT_RATIO_PRESETS,
  buildCssFilterString,
  captureCompositeFrame,
  resolveAspectRatioDimensions,
  VideoEffectCompositor,
} from "./compositor";
import { StageOverlay } from "./StageOverlay";
import { GLTransitionCompositor } from "./transitions";
import "./player.css";

export interface EditorPlayerProps {
  locale: Locale;
  previewAsset: MediaAsset | null;
  onClearPreviewAsset?: () => void;
  onOpenStillFrame?: (captureDataUrl: string, dims: { width: number; height: number }, captureFn: (includeOverlays: boolean) => string) => void;
}

function formatTimecode(seconds: number, fps = 30): string {
  const safeFps = Math.max(1, Math.round(Number.isFinite(fps) ? fps : 30));
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalFrames = Math.floor(safe * safeFps + 1e-6);
  const ff = totalFrames % safeFps;
  const totalSecs = Math.floor(totalFrames / safeFps);
  const ss = totalSecs % 60;
  const totalMins = Math.floor(totalSecs / 60);
  const mm = totalMins % 60;
  const hh = Math.floor(totalMins / 60);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}:${String(ff).padStart(2, "0")}`;
}

function resolveClipMediaSrc(
  clip: OverlayClip | undefined,
  isProxyEnabled = true,
  mediaAssets?: MediaAsset[],
): string | null {
  if (!clip) return null;
  if (isProxyEnabled) {
    if (clip.proxyStatus === "ready" && clip.proxyUrl && isSafeLocalImageUrl(clip.proxyUrl)) {
      return clip.proxyUrl;
    }
    const matchedAsset = mediaAssets?.find(
      (asset) =>
        (clip.assetId && asset.id === clip.assetId) ||
        (clip.url && (asset.url === clip.url || asset.originalUrl === clip.url)),
    );
    if (
      matchedAsset?.proxyStatus === "ready" &&
      matchedAsset.proxyUrl &&
      isSafeLocalImageUrl(matchedAsset.proxyUrl)
    ) {
      return matchedAsset.proxyUrl;
    }
  }
  const candidate = clip.url || clip.localUrl || clip.originalUrl;
  return candidate && isSafeLocalImageUrl(candidate) ? candidate : null;
}

export function EditorPlayer({
  locale,
  previewAsset,
  onClearPreviewAsset,
  onOpenStillFrame,
}: EditorPlayerProps) {
  const state = editorStore.useStore();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoPlayerRef = useRef<HTMLVideoElement | null>(null);
  const videoPlayerRefB = useRef<HTMLVideoElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const compositorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const transitionCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewImgRef = useRef<HTMLImageElement | null>(null);

  const effectCompositorRef = useRef<VideoEffectCompositor | null>(null);
  const transitionCompositorRef = useRef<GLTransitionCompositor | null>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [fallbackActive, setFallbackActive] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [masterVolume, setMasterVolume] = useState(1);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const volumeRef = useRef<HTMLDivElement | null>(null);
  const panDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const fps = state.exportOptions.fps || 30;
  const aspectRatio = state.exportOptions.aspectRatio || "Original";
  const stageDims = useMemo(() => resolveAspectRatioDimensions(aspectRatio), [aspectRatio]);

  const activeTimeline = useMemo(
    () => state.timelines.find((t) => t.id === state.activeTimelineId) ?? state.timelines[0],
    [state.timelines, state.activeTimelineId],
  );
  const mutedTracks = useMemo(
    () =>
      new Set<number>(
        (Array.isArray(activeTimeline?.mutedTracks)
          ? activeTimeline.mutedTracks
          : Array.isArray(state.project?.mutedTracks)
            ? state.project.mutedTracks
            : []
        ).filter((v): v is number => typeof v === "number"),
      ),
    [activeTimeline?.mutedTracks, state.project?.mutedTracks],
  );
  const hiddenTracks = useMemo(
    () =>
      new Set<number>(
        (Array.isArray(activeTimeline?.hiddenTracks)
          ? activeTimeline.hiddenTracks
          : Array.isArray(state.project?.hiddenTracks)
            ? state.project.hiddenTracks
            : []
        ).filter((v): v is number => typeof v === "number"),
      ),
    [activeTimeline?.hiddenTracks, state.project?.hiddenTracks],
  );

  const activeVisualClips = useMemo(() => {
    if (previewAsset) return [];
    const t = state.playheadSec;
    return state.overlayClips.filter((clip) => {
      if (clip.disabled) return false;
      if (hiddenTracks.has(getClipTrackIndex(clip))) return false;
      if (clip.type === "audio") return false;
      const start = clip.timelineStart ?? clip.startTime ?? 0;
      const dur = clip.duration ?? 0;
      return t >= start && t <= start + dur;
    });
  }, [hiddenTracks, previewAsset, state.overlayClips, state.playheadSec]);

  const videoSlots = useMemo(() => {
    const videos = activeVisualClips.filter((c) => c.type === "video");
    return { primary: videos[0], secondary: videos[1] };
  }, [activeVisualClips]);

  const primarySrc = previewAsset
    ? previewAsset.type === "video"
      ? state.isProxyEnabled &&
        previewAsset.proxyStatus === "ready" &&
        isSafeLocalImageUrl(previewAsset.proxyUrl)
        ? previewAsset.proxyUrl
        : isSafeLocalImageUrl(previewAsset.url)
          ? previewAsset.url
          : null
      : null
    : resolveClipMediaSrc(videoSlots.primary, state.isProxyEnabled, state.project?.mediaAssets);

  const secondarySrc = previewAsset
    ? null
    : resolveClipMediaSrc(videoSlots.secondary, state.isProxyEnabled, state.project?.mediaAssets);

  const primaryEval = useMemo(() => {
    if (!videoSlots.primary) return null;
    const start = videoSlots.primary.timelineStart ?? videoSlots.primary.startTime ?? 0;
    return evaluateClipAtTime(videoSlots.primary, Math.max(0, state.playheadSec - start));
  }, [videoSlots.primary, state.playheadSec]);

  // Initialize WebGL2 compositors on separate canvases with automatic 2D/CSS fallback
  useEffect(() => {
    const fxCanvas = compositorCanvasRef.current;
    const trCanvas = transitionCanvasRef.current;
    if (!fxCanvas || !trCanvas) return;
    const fx = new VideoEffectCompositor(fxCanvas);
    const tr = new GLTransitionCompositor(trCanvas);
    effectCompositorRef.current = fx;
    transitionCompositorRef.current = tr;
    setFallbackActive(fx.isUsingFallback() || tr.isUsingFallback());

    const onLost = (e: Event) => {
      e.preventDefault();
      setFallbackActive(true);
    };
    fxCanvas.addEventListener("webglcontextlost", onLost);
    trCanvas.addEventListener("webglcontextlost", onLost);
    return () => {
      fxCanvas.removeEventListener("webglcontextlost", onLost);
      trCanvas.removeEventListener("webglcontextlost", onLost);
      fx.dispose();
      tr.dispose();
      effectCompositorRef.current = null;
      transitionCompositorRef.current = null;
    };
  }, []);

  // Sync dual video slots to playheadSec & master volume / mutedTracks
  useEffect(() => {
    const syncSlot = (video: HTMLVideoElement | null, clip: OverlayClip | undefined, isPreview: boolean) => {
      if (!video) return;
      if (!clip && !isPreview) {
        video.muted = true;
        if (typeof video.pause === "function") video.pause();
        return;
      }
      const start = clip ? (clip.timelineStart ?? clip.startTime ?? 0) : 0;
      const localTime = clip ? Math.max(0, state.playheadSec - start) : 0;
      const trackMuted = clip ? mutedTracks.has(getClipTrackIndex(clip)) : false;
      const rawVol = clip ? evaluateClipAtTime(clip, localTime).volume : 1;
      const clipVol = Number.isFinite(rawVol) ? Math.max(0, Math.min(1, rawVol)) : 1;
      const effectiveVol = Math.max(0, Math.min(1, clipVol * masterVolume));
      video.muted = trackMuted || effectiveVol === 0;
      video.volume = effectiveVol;

      if (isPreview) {
        if (state.isPlaying && typeof video.play === "function") {
          void Promise.resolve(video.play()).catch(() => {});
        } else if (!state.isPlaying && typeof video.pause === "function") {
          video.pause();
        }
        return;
      }

      if (!clip) return;
      const offset = clip.mediaOffset ?? 0;
      const targetTime = Math.max(0, offset + localTime);
      if (Number.isFinite(targetTime) && Math.abs((video.currentTime || 0) - targetTime) > 0.08) {
        try {
          video.currentTime = targetTime;
        } catch {
          // Ignore unseekable media in headless test env
        }
      }
      if (state.isPlaying && typeof video.play === "function") {
        void Promise.resolve(video.play()).catch(() => {});
      } else if (!state.isPlaying && typeof video.pause === "function") {
        video.pause();
      }
    };

    syncSlot(videoPlayerRef.current, videoSlots.primary, Boolean(previewAsset));
    syncSlot(videoPlayerRefB.current, videoSlots.secondary, false);
  }, [masterVolume, mutedTracks, previewAsset, state.isPlaying, state.playheadSec, videoSlots.primary, videoSlots.secondary]);

  // Render compositor frame (effects / transitions / blurred bg)
  useEffect(() => {
    const fx = effectCompositorRef.current;
    const tr = transitionCompositorRef.current;
    if (fx && primaryEval) {
      fx.renderFrame(videoPlayerRef.current, primaryEval, stageDims.width, stageDims.height);
      setFallbackActive(fx.isUsingFallback());
    }
    if (tr && videoSlots.primary && videoSlots.secondary) {
      const transitionOut = (videoSlots.primary.outTransition ??
        (videoSlots.primary as Record<string, unknown>).transitionOut) as
        | { transitionId?: string; duration?: number }
        | undefined;
      const transitionId = typeof transitionOut?.transitionId === "string" ? transitionOut.transitionId : "fade";
      const tDur = typeof transitionOut?.duration === "number" && transitionOut.duration > 0 ? transitionOut.duration : 1;
      const pStart = videoSlots.primary.timelineStart ?? videoSlots.primary.startTime ?? 0;
      const pEnd = pStart + (videoSlots.primary.duration ?? 0);
      const tStart = Math.max(pStart, pEnd - tDur);
      const progress = Math.max(0, Math.min(1, (state.playheadSec - tStart) / tDur));
      tr.renderTransition(
        videoPlayerRef.current,
        videoPlayerRefB.current,
        transitionId,
        progress,
        stageDims.width,
        stageDims.height,
      );
      setFallbackActive(tr.isUsingFallback());
    }
  }, [primaryEval, stageDims.height, stageDims.width, state.playheadSec, videoSlots.primary, videoSlots.secondary]);

  // Playback RAF loop
  useEffect(() => {
    if (!state.isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      const curr = editorStore.getState();
      const maxDur = Math.max(0.1, curr.duration);
      const nextTime = curr.playheadSec + dt;
      if (nextTime >= maxDur) {
        editorStore.setState((prev) => ({ ...prev, playheadSec: maxDur, isPlaying: false }));
        return;
      }
      editorStore.setState((prev) => ({ ...prev, playheadSec: nextTime }));
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [state.isPlaying]);

  const toggleFullscreen = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
    } else {
      void el.requestFullscreen?.();
    }
  }, []);

  // Ctrl+Shift+F fullscreen shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleFullscreen]);

  const captureCurrentFrame = useCallback(
    (includeOverlays: boolean) =>
      captureCompositeFrame({
        width: stageDims.width,
        height: stageDims.height,
        videoElements: [videoPlayerRef.current, videoPlayerRefB.current],
        imageElement: previewImgRef.current,
        overlayClips: state.overlayClips,
        playheadSec: state.playheadSec,
        includeOverlays,
      }),
    [stageDims.height, stageDims.width, state.overlayClips, state.playheadSec],
  );

  const handleCaptureStill = () => {
    const dataUrl = captureCurrentFrame(true);
    onOpenStillFrame?.(dataUrl, { width: stageDims.width, height: stageDims.height }, captureCurrentFrame);
  };

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      setZoom((z) => Math.max(0.5, Math.min(5, Math.round((z + delta) * 100) / 100)));
    };
    vp.addEventListener("wheel", onWheel, { passive: false });
    return () => vp.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const p = panDragRef.current;
      if (!p) return;
      setPan({ x: p.origX + (e.clientX - p.startX), y: p.origY + (e.clientY - p.startY) });
    };
    const onPointerUp = () => {
      panDragRef.current = null;
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen && !volumeOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (menuOpen && menuRef.current && target && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (volumeOpen && volumeRef.current && target && !volumeRef.current.contains(target)) {
        setVolumeOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [menuOpen, volumeOpen]);

  const stageAspectStyle = {
    aspectRatio: `${stageDims.width} / ${stageDims.height}`,
    width: stageDims.ratio >= 1 ? "min(100%, 640px)" : "auto",
    height: stageDims.ratio < 1 ? "min(100%, 360px)" : "auto",
    maxWidth: "100%",
    maxHeight: "100%",
    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
  };

  const cssFilter = primaryEval ? buildCssFilterString(primaryEval) : "none";
  const primaryClip = videoSlots.primary;
  const primaryVideoStyle =
    primaryEval && primaryClip
      ? {
          filter: cssFilter,
          transform: `translate(${primaryEval.positionX}%, ${primaryEval.positionY}%) scale(${(primaryClip.uniformScale !== false ? primaryEval.scale : primaryEval.scaleX) / 100}, ${(primaryClip.uniformScale !== false ? primaryEval.scale : primaryEval.scaleY) / 100}) rotate(${primaryEval.rotate}deg)`,
          opacity: Math.max(0, Math.min(1, primaryEval.opacity / 100)),
        }
      : { filter: cssFilter };
  const headerTitle = previewAsset
    ? tEditor(
        "editor.player.previewing",
        {
          name:
            typeof (previewAsset as Record<string, unknown>).name === "string"
              ? String((previewAsset as Record<string, unknown>).name)
              : previewAsset.id,
        },
        locale,
      )
    : state.timelines.length > 1 && activeTimeline?.name
      ? `${tEditor("editor.player.title", undefined, locale)} - ${activeTimeline.name}`
      : tEditor("editor.player.title", undefined, locale);

  return (
    <div ref={rootRef} className="ep-root" data-testid="editor-player">
      <div className="ep-topbar">
        <div className="ep-header-group">
          <span className="ep-header-title" data-testid="editor-player-status">
            {headerTitle}
          </span>
          {previewAsset && onClearPreviewAsset ? (
            <button
              type="button"
              className="ep-icon-btn"
              data-testid="player-back-to-timeline-btn"
              title={tEditor("editor.player.backToTimeline", undefined, locale)}
              aria-label={tEditor("editor.player.backToTimeline", undefined, locale)}
              onClick={onClearPreviewAsset}
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
              </svg>
            </button>
          ) : null}
        </div>

        <div className="ep-header-actions">
          {fallbackActive ? (
            <span className="ep-fallback-badge" data-testid="player-webgl-fallback-badge">
              {tEditor("editor.player.webglFallbackNotice", undefined, locale)}
            </span>
          ) : null}
          <div className="ep-menu-wrap" ref={menuRef}>
            <button
              type="button"
              className={`ep-icon-btn${menuOpen ? " ep-icon-btn-active" : ""}`}
              data-testid="player-overflow-menu-btn"
              aria-label={tEditor("editor.player.moreOptions", undefined, locale)}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <circle cx="8" cy="3.2" r="1.3" />
                <circle cx="8" cy="8" r="1.3" />
                <circle cx="8" cy="12.8" r="1.3" />
              </svg>
            </button>
            {menuOpen ? (
              <div className="ep-overflow-menu" data-testid="player-overflow-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="ep-overflow-item"
                  data-testid="player-capture-still-btn"
                  onClick={() => {
                    setMenuOpen(false);
                    handleCaptureStill();
                  }}
                >
                  {tEditor("editor.player.captureFrame", undefined, locale)}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="ep-overflow-item"
                  data-testid="player-zoom-reset-btn"
                  onClick={() => {
                    setMenuOpen(false);
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                >
                  {tEditor("editor.player.zoomReset", undefined, locale)}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div
        ref={viewportRef}
        className={`ep-viewport${zoom > 1 ? " ep-panning" : ""}`}
        data-testid="player-viewport"
        onPointerDown={(e) => {
          if (zoom <= 1) return;
          panDragRef.current = { startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
        }}
      >
        <div ref={stageRef} className="ep-stage" data-testid="player-stage" style={stageAspectStyle}>
          <canvas ref={bgCanvasRef} className="ep-bg-canvas" data-testid="player-bg-canvas" />
          <video
            ref={videoPlayerRef}
            className="ep-video-slot"
            data-testid="player-video-slot-a"
            src={primarySrc ?? undefined}
            playsInline
            style={primaryVideoStyle}
          />
          <video
            ref={videoPlayerRefB}
            className={`ep-video-slot${secondarySrc ? "" : " ep-video-slot-hidden"}`}
            data-testid="player-video-slot-b"
            src={secondarySrc ?? undefined}
            playsInline
          />
          {previewAsset?.type === "image" && isSafeLocalImageUrl(previewAsset.url) ? (
            <img ref={previewImgRef} src={previewAsset.url} alt="" className="ep-media-img" />
          ) : null}
          <canvas
            ref={compositorCanvasRef}
            className="ep-compositor-canvas"
            data-testid="player-compositor-canvas"
          />
          <canvas
            ref={transitionCanvasRef}
            className="ep-compositor-canvas"
            data-testid="player-transition-canvas"
          />
          {!previewAsset ? (
            <StageOverlay
              locale={locale}
              activeClips={activeVisualClips}
              selectedClipIds={state.selectedClipIds}
              playheadSec={state.playheadSec}
              stageWidth={stageRef.current?.getBoundingClientRect().width || stageDims.width}
              stageHeight={stageRef.current?.getBoundingClientRect().height || stageDims.height}
            />
          ) : null}
        </div>
      </div>

      <div className="ep-scrubber-row">
        <input
          type="range"
          className="ep-scrubber"
          aria-label={tEditor("editor.player.seekAria", undefined, locale)}
          min={0}
          max={Math.max(0.1, state.duration)}
          step={0.01}
          value={Math.min(state.playheadSec, Math.max(0.1, state.duration))}
          onChange={(e) =>
            editorStore.setState((prev) => ({
              ...prev,
              isPlaying: false,
              playheadSec: Number(e.target.value),
            }))
          }
        />
      </div>

      <div className="ep-controls" data-testid="player-controls">
        <div className="ep-controls-left">
          <span className="ep-timecode" data-testid="player-timecode">
            {`${formatTimecode(state.playheadSec, fps)} / ${formatTimecode(state.duration, fps)}`}
          </span>
        </div>

        <div className="ep-controls-center">
          <button
            type="button"
            className="ep-icon-btn"
            data-testid="player-step-back-btn"
            aria-label={tEditor("editor.player.stepBack", undefined, locale)}
            onClick={() =>
              editorStore.setState((curr) => ({
                ...curr,
                isPlaying: false,
                playheadSec: Math.max(0, curr.playheadSec - 1 / fps),
              }))
            }
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M10.5 3.5L6 8l4.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            className="ep-play-btn"
            data-testid="player-play-btn"
            aria-label={
              state.isPlaying
                ? tEditor("editor.timelinePause", undefined, locale)
                : tEditor("editor.timelinePlay", undefined, locale)
            }
            onClick={() => editorStore.setState((curr) => ({ ...curr, isPlaying: !curr.isPlaying }))}
          >
            {state.isPlaying ? (
              <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <rect x="3.5" y="2.5" width="3" height="11" rx="0.6" />
                <rect x="9.5" y="2.5" width="3" height="11" rx="0.6" />
              </svg>
            ) : (
              <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d="M4 2.5L13.5 8L4 13.5V2.5Z" />
              </svg>
            )}
          </button>
          <button
            type="button"
            className="ep-icon-btn"
            data-testid="player-step-forward-btn"
            aria-label={tEditor("editor.player.stepForward", undefined, locale)}
            onClick={() =>
              editorStore.setState((curr) => ({
                ...curr,
                isPlaying: false,
                playheadSec: Math.min(curr.duration, curr.playheadSec + 1 / fps),
              }))
            }
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M5.5 3.5L10 8l-4.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        <div className="ep-controls-right">
          <div className="ep-menu-wrap" ref={volumeRef}>
            <button
              type="button"
              className={`ep-icon-btn${volumeOpen ? " ep-icon-btn-active" : ""}`}
              data-testid="player-volume-btn"
              aria-label={tEditor("editor.player.volume", undefined, locale)}
              onClick={() => setVolumeOpen((prev) => !prev)}
            >
              {masterVolume === 0 ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M22 9l-6 6M16 9l6 6" strokeLinecap="round" />
                </svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" strokeLinecap="round" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" strokeLinecap="round" />
                </svg>
              )}
            </button>
            {volumeOpen ? (
              <div className="ep-volume-popover" data-testid="player-volume-popover">
                <button
                  type="button"
                  className="ep-icon-btn"
                  data-testid="player-mute-toggle-btn"
                  aria-label={
                    masterVolume === 0
                      ? tEditor("editor.player.unmute", undefined, locale)
                      : tEditor("editor.player.mute", undefined, locale)
                  }
                  onClick={() => setMasterVolume((v) => (v > 0 ? 0 : 1))}
                >
                  {masterVolume === 0 ? (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                      <path d="M11 5L6 9H2v6h4l5 4V5z" />
                      <path d="M22 9l-6 6M16 9l6 6" strokeLinecap="round" />
                    </svg>
                  ) : (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                      <path d="M11 5L6 9H2v6h4l5 4V5z" />
                      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" strokeLinecap="round" />
                    </svg>
                  )}
                </button>
                <input
                  type="range"
                  className="ep-volume-slider"
                  data-testid="player-volume-slider"
                  aria-label={tEditor("editor.player.volume", undefined, locale)}
                  min={0}
                  max={1}
                  step={0.01}
                  value={masterVolume}
                  onChange={(e) => setMasterVolume(Number(e.target.value))}
                />
              </div>
            ) : null}
          </div>

          <select
            className="ep-select"
            data-testid="player-zoom-select"
            aria-label={tEditor("editor.player.zoom", undefined, locale)}
            value={String(Math.round(zoom * 100))}
            onChange={(e) => setZoom(Math.max(0.5, Math.min(5, Number(e.target.value) / 100)))}
          >
            {[50, 75, 100, 150, 200, 300, 500].map((pct) => (
              <option key={pct} value={String(pct)}>
                {`${pct}%`}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="ep-ctrl-btn"
            data-testid="player-zoom-fit-btn"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
          >
            {tEditor("editor.player.fitToScreen", undefined, locale)}
          </button>

          <select
            className="ep-select"
            data-testid="player-aspect-select"
            aria-label={tEditor("editor.player.aspectRatio", undefined, locale)}
            value={aspectRatio}
            onChange={(e) => {
              const nextAspect = e.target.value;
              editorStore.applyCommand((curr) => ({
                exportOptions: { ...curr.exportOptions, aspectRatio: nextAspect },
              }));
            }}
          >
            {ASPECT_RATIO_PRESETS.map((preset) => (
              <option key={preset} value={preset}>
                {preset === "Original" ? tEditor("editor.player.ratioLabel", undefined, locale) : preset}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="ep-icon-btn"
            data-testid="player-fullscreen-btn"
            aria-label={tEditor("editor.player.fullscreen", undefined, locale)}
            onClick={toggleFullscreen}
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M2.5 6V3.5a1 1 0 0 1 1-1H6M10 2.5h2.5a1 1 0 0 1 1 1V6M13.5 10v2.5a1 1 0 0 1-1 1H10M6 13.5H3.5a1 1 0 0 1-1-1V10" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
