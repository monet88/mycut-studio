import type { Locale } from "../../../i18n";
import { tEditor } from "../../../i18n/namespaces/editor";
import { RotateCcwIcon, TrashIcon } from "../../../components/icons";
import { editorStore } from "../editorStore";
import {
  addMarkerAtPlayhead,
  applyClipTransform,
  deleteSelectedClips,
  extractAudioFromSelected,
  splitClipsAtPlayhead,
  toggleProjectTimelineBool,
  trimDeleteSide,
} from "./timelineOps";
import { clampZoom, MAX_ZOOM, MIN_ZOOM } from "./timelineTypes";

export interface TimelineToolbarProps {
  locale: Locale;
  canUndo: boolean;
  canRedo: boolean;
  hasSelection: boolean;
  isMagnetic: boolean;
  isSnapping: boolean;
  isLinkage: boolean;
  zoom: number;
  onZoomChange: (nextZoom: number) => void;
  onFitZoom: () => void;
  onOpenCropModal?: () => void;
  onOpenReverseModal?: () => void;
  onCreateTimeline?: () => void;
  toolMode?: "select" | "split";
  onToggleToolMode?: () => void;
  onAddOverlay?: () => void;
  onOpenAutoCaptions?: () => void;
}

function ToolIcon({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <svg
      width={13}
      height={13}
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

export function TimelineToolbar({
  locale,
  canUndo,
  canRedo,
  hasSelection,
  isMagnetic,
  isSnapping,
  isLinkage,
  zoom,
  onZoomChange,
  onFitZoom,
  onOpenCropModal,
  onOpenReverseModal,
  onCreateTimeline,
  toolMode = "select",
  onToggleToolMode,
  onAddOverlay,
  onOpenAutoCaptions,
}: TimelineToolbarProps) {
  const addTrackLabel = tEditor("editor.timeline.tool.addTrack", undefined, locale);
  const isSplitMode = toolMode === "split";
  const toolModeLabel = tEditor(
    isSplitMode ? "editor.timeline.tool.modeSplit" : "editor.timeline.tool.modeSelect",
    undefined,
    locale,
  );
  const undoLabel = tEditor("editor.undo", undefined, locale);
  const redoLabel = tEditor("editor.redo", undefined, locale);
  const splitLabel = tEditor("editor.timeline.tool.split", undefined, locale);
  const splitAllLabel = tEditor("editor.timeline.tool.splitAll", undefined, locale);
  const deleteLeftLabel = tEditor("editor.timeline.tool.deleteLeft", undefined, locale);
  const deleteRightLabel = tEditor("editor.timeline.tool.deleteRight", undefined, locale);
  const deleteLabel = tEditor("editor.timeline.tool.delete", undefined, locale);
  const markerLabel = tEditor("editor.timeline.tool.markerAdd", undefined, locale);
  const cropLabel = tEditor("editor.timeline.tool.crop", undefined, locale);
  const reverseLabel = tEditor("editor.timeline.tool.reverse", undefined, locale);
  const freezeLabel = tEditor("editor.timeline.tool.freeze", undefined, locale);
  const mirrorLabel = tEditor("editor.timeline.tool.mirror", undefined, locale);
  const rotate90Label = tEditor("editor.timeline.tool.rotate90", undefined, locale);
  const extractAudioLabel = tEditor("editor.timeline.tool.extractAudio", undefined, locale);
  const addOverlayLabel = tEditor("editor.timeline.tool.addOverlay", undefined, locale);
  const autoCaptionsLabel = tEditor("editor.timeline.tool.autoCaptions", undefined, locale);
  const magneticLabel = tEditor("editor.timelineMagnetic", undefined, locale);
  const snappingLabel = tEditor("editor.timelineSnapping", undefined, locale);
  const linkageLabel = tEditor("editor.timelineLinkage", undefined, locale);
  const zoomOutLabel = tEditor("editor.timeline.tool.zoomOut", undefined, locale);
  const zoomInLabel = tEditor("editor.timeline.tool.zoomIn", undefined, locale);
  const zoomFitLabel = tEditor("editor.timeline.tool.zoomFit", undefined, locale);

  return (
    <div className="tl-toolbar" data-testid="timeline-toolbar">
      <div className="tl-toolbar-group">
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-add-track"
          title={addTrackLabel}
          aria-label={addTrackLabel}
          onClick={() => onCreateTimeline?.()}
        >
          <ToolIcon>
            <path d="M12 5v14" />
            <path d="M5 12h14" />
          </ToolIcon>
          <span className="sr-only">{addTrackLabel}</span>
        </button>
        <button
          type="button"
          className={`tl-tool-btn${isSplitMode ? " tl-tool-btn-active" : ""}`}
          data-testid="timeline-tool-mode"
          aria-pressed={isSplitMode}
          title={toolModeLabel}
          aria-label={toolModeLabel}
          onClick={() => onToggleToolMode?.()}
        >
          <ToolIcon>
            {isSplitMode ? (
              <>
                <circle cx="6" cy="6" r="2.5" />
                <circle cx="6" cy="18" r="2.5" />
                <path d="M20 4 8.12 15.88" />
                <path d="M14.47 14.48 20 20" />
                <path d="M8.12 8.12 12 12" />
              </>
            ) : (
              <path d="M4 4l7.07 17 2.51-7.39L21 11.07z" />
            )}
          </ToolIcon>
          <span className="sr-only">{toolModeLabel}</span>
        </button>

        <span className="tl-tool-sep" aria-hidden="true" />

        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-undo"
          disabled={!canUndo}
          title={undoLabel}
          aria-label={undoLabel}
          onClick={() => editorStore.undo()}
        >
          <RotateCcwIcon width={13} height={13} />
          <span className="sr-only">{undoLabel}</span>
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-redo"
          disabled={!canRedo}
          title={redoLabel}
          aria-label={redoLabel}
          onClick={() => editorStore.redo()}
        >
          <ToolIcon>
            <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
            <path d="M21 3v5h-5" />
          </ToolIcon>
          <span className="sr-only">{redoLabel}</span>
        </button>

        <span className="tl-tool-sep" aria-hidden="true" />

        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-split"
          title={splitLabel}
          aria-label={splitLabel}
          onClick={() => splitClipsAtPlayhead(false)}
        >
          <ToolIcon>
            <circle cx="6" cy="6" r="2.5" />
            <circle cx="6" cy="18" r="2.5" />
            <path d="M20 4 8.12 15.88" />
            <path d="M14.47 14.48 20 20" />
            <path d="M8.12 8.12 12 12" />
          </ToolIcon>
          <span className="sr-only">{splitLabel}</span>
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-split-all"
          title={splitAllLabel}
          aria-label={splitAllLabel}
          onClick={() => splitClipsAtPlayhead(true)}
        >
          <ToolIcon>
            <path d="M12 3v18" />
            <path d="M5 7h4v10H5z" />
            <path d="M15 7h4v10h-4z" />
          </ToolIcon>
          <span className="sr-only">{splitAllLabel}</span>
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-delete-left"
          title={deleteLeftLabel}
          aria-label={deleteLeftLabel}
          onClick={() => trimDeleteSide("left")}
        >
          <ToolIcon>
            <path d="M19 4v16" />
            <path d="M15 12H5" />
            <path d="m9 8-4 4 4 4" />
          </ToolIcon>
          <span className="sr-only">{deleteLeftLabel}</span>
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-delete-right"
          title={deleteRightLabel}
          aria-label={deleteRightLabel}
          onClick={() => trimDeleteSide("right")}
        >
          <ToolIcon>
            <path d="M5 4v16" />
            <path d="M9 12h10" />
            <path d="m15 8 4 4-4 4" />
          </ToolIcon>
          <span className="sr-only">{deleteRightLabel}</span>
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-delete"
          disabled={!hasSelection}
          aria-label={deleteLabel}
          title={deleteLabel}
          onClick={() => deleteSelectedClips(false)}
        >
          <TrashIcon width={13} height={13} />
          <span className="sr-only">{deleteLabel}</span>
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-marker"
          title={markerLabel}
          aria-label={markerLabel}
          onClick={() => addMarkerAtPlayhead()}
        >
          <ToolIcon>
            <path d="M6 3h12l-3 6 3 6H6V3Z" />
            <path d="M6 15v6" />
          </ToolIcon>
          <span className="sr-only">{markerLabel}</span>
        </button>

        <span className="tl-tool-sep" aria-hidden="true" />

        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-crop"
          disabled={!hasSelection}
          title={cropLabel}
          aria-label={cropLabel}
          onClick={() => (onOpenCropModal ? onOpenCropModal() : applyClipTransform("crop"))}
        >
          <ToolIcon>
            <path d="M6 2v14a2 2 0 0 0 2 2h14" />
            <path d="M18 22V8a2 2 0 0 0-2-2H2" />
          </ToolIcon>
          <span className="sr-only">{cropLabel}</span>
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-reverse"
          disabled={!hasSelection}
          title={reverseLabel}
          aria-label={reverseLabel}
          onClick={() => (onOpenReverseModal ? onOpenReverseModal() : applyClipTransform("reverse"))}
        >
          <ToolIcon>
            <path d="m11 17-5-5 5-5" />
            <path d="m18 17-5-5 5-5" />
          </ToolIcon>
          <span className="sr-only">{reverseLabel}</span>
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-freeze"
          disabled={!hasSelection}
          title={freezeLabel}
          aria-label={freezeLabel}
          onClick={() => applyClipTransform("freeze")}
        >
          <ToolIcon>
            <path d="M12 2v20" />
            <path d="m4.93 4.93 14.14 14.14" />
            <path d="M2 12h20" />
            <path d="m19.07 4.93-14.14 14.14" />
          </ToolIcon>
          <span className="sr-only">{freezeLabel}</span>
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-mirror"
          disabled={!hasSelection}
          title={mirrorLabel}
          aria-label={mirrorLabel}
          onClick={() => applyClipTransform("mirror")}
        >
          <ToolIcon>
            <path d="M12 3v18" />
            <path d="m8 7-5 5 5 5V7Z" />
            <path d="m16 7 5 5-5 5V7Z" />
          </ToolIcon>
          <span className="sr-only">{mirrorLabel}</span>
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-rotate90"
          disabled={!hasSelection}
          title={rotate90Label}
          aria-label={rotate90Label}
          onClick={() => applyClipTransform("rotate90")}
        >
          <ToolIcon>
            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
            <path d="M21 3v5h-5" />
          </ToolIcon>
          <span className="sr-only">{rotate90Label}</span>
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-extract-audio"
          disabled={!hasSelection}
          title={extractAudioLabel}
          aria-label={extractAudioLabel}
          onClick={() => extractAudioFromSelected()}
        >
          <ToolIcon>
            <path d="M9 18V5l12-2v13" />
            <circle cx="6" cy="18" r="3" />
            <circle cx="18" cy="16" r="3" />
          </ToolIcon>
          <span className="sr-only">{extractAudioLabel}</span>
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-add-overlay"
          title={addOverlayLabel}
          aria-label={addOverlayLabel}
          onClick={() => onAddOverlay?.()}
        >
          <ToolIcon>
            <polygon points="12 2 2 7 12 12 22 7 12 2" />
            <polyline points="2 17 12 22 22 17" />
            <polyline points="2 12 12 17 22 12" />
          </ToolIcon>
          <span className="sr-only">{addOverlayLabel}</span>
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-auto-captions"
          title={autoCaptionsLabel}
          aria-label={autoCaptionsLabel}
          onClick={() => onOpenAutoCaptions?.()}
        >
          <ToolIcon>
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="M7 12h4" />
            <path d="M13 12h4" />
            <path d="M7 15h6" />
          </ToolIcon>
          <span className="sr-only">{autoCaptionsLabel}</span>
        </button>
      </div>

      <div className="tl-toolbar-group">
        <button
          type="button"
          className={`tl-tool-btn${isMagnetic ? " tl-tool-btn-active" : ""}`}
          data-testid="timeline-tool-magnetic"
          aria-pressed={isMagnetic}
          title={magneticLabel}
          aria-label={magneticLabel}
          onClick={() => toggleProjectTimelineBool("isMagnetic")}
        >
          <ToolIcon>
            <path d="m6 15-4-4 6.75-6.77a7.79 7.79 0 0 1 11 11L13 22l-4-4 6.39-6.36a2.14 2.14 0 0 0-3-3L6 15Z" />
          </ToolIcon>
          <span className="sr-only">{magneticLabel}</span>
        </button>
        <button
          type="button"
          className={`tl-tool-btn${isSnapping ? " tl-tool-btn-active" : ""}`}
          data-testid="timeline-tool-snapping"
          aria-pressed={isSnapping}
          title={snappingLabel}
          aria-label={snappingLabel}
          onClick={() => toggleProjectTimelineBool("isSnapping")}
        >
          <ToolIcon>
            <path d="M12 2v4" />
            <path d="M12 18v4" />
            <path d="M4 12h16" />
            <path d="m8 8 4 4 4-4" />
            <path d="m8 16 4-4 4 4" />
          </ToolIcon>
          <span className="sr-only">{snappingLabel}</span>
        </button>
        <button
          type="button"
          className={`tl-tool-btn${isLinkage ? " tl-tool-btn-active" : ""}`}
          data-testid="timeline-tool-linkage"
          aria-pressed={isLinkage}
          title={linkageLabel}
          aria-label={linkageLabel}
          onClick={() => toggleProjectTimelineBool("isLinkage")}
        >
          <ToolIcon>
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </ToolIcon>
          <span className="sr-only">{linkageLabel}</span>
        </button>

        <span className="tl-tool-sep" aria-hidden="true" />

        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-zoom-out"
          title={zoomOutLabel}
          aria-label={zoomOutLabel}
          onClick={() => onZoomChange(clampZoom(zoom - 0.25))}
        >
          <ToolIcon>
            <path d="M5 12h14" />
          </ToolIcon>
          <span className="sr-only">{zoomOutLabel}</span>
        </button>
        <input
          type="range"
          className="tl-zoom-slider"
          data-testid="timeline-zoom-slider"
          aria-label={tEditor("editor.timelineZoom", undefined, locale)}
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.1}
          value={zoom}
          onChange={(e) => onZoomChange(clampZoom(Number(e.target.value)))}
        />
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-zoom-in"
          title={zoomInLabel}
          aria-label={zoomInLabel}
          onClick={() => onZoomChange(clampZoom(zoom + 0.25))}
        >
          <ToolIcon>
            <path d="M12 5v14" />
            <path d="M5 12h14" />
          </ToolIcon>
          <span className="sr-only">{zoomInLabel}</span>
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-zoom-fit"
          title={zoomFitLabel}
          aria-label={zoomFitLabel}
          onClick={onFitZoom}
        >
          <ToolIcon>
            <path d="M15 3h6v6" />
            <path d="M9 21H3v-6" />
            <path d="M21 3l-7 7" />
            <path d="M3 21l7-7" />
          </ToolIcon>
          <span className="sr-only">{zoomFitLabel}</span>
        </button>
      </div>
    </div>
  );
}
