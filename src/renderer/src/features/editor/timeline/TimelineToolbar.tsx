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
}: TimelineToolbarProps) {
  return (
    <div className="tl-toolbar" data-testid="timeline-toolbar">
      <div className="tl-toolbar-group">
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-undo"
          disabled={!canUndo}
          title={tEditor("editor.undo", undefined, locale)}
          aria-label={tEditor("editor.undo", undefined, locale)}
          onClick={() => editorStore.undo()}
        >
          <RotateCcwIcon width={13} height={13} />
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-redo"
          disabled={!canRedo}
          title={tEditor("editor.redo", undefined, locale)}
          onClick={() => editorStore.redo()}
        >
          {tEditor("editor.redo", undefined, locale)}
        </button>

        <span className="tl-tool-sep" aria-hidden="true" />

        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-split"
          onClick={() => splitClipsAtPlayhead(false)}
        >
          {tEditor("editor.timeline.tool.split", undefined, locale)}
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-split-all"
          onClick={() => splitClipsAtPlayhead(true)}
        >
          {tEditor("editor.timeline.tool.splitAll", undefined, locale)}
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-delete-left"
          onClick={() => trimDeleteSide("left")}
        >
          {tEditor("editor.timeline.tool.deleteLeft", undefined, locale)}
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-delete-right"
          onClick={() => trimDeleteSide("right")}
        >
          {tEditor("editor.timeline.tool.deleteRight", undefined, locale)}
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-delete"
          disabled={!hasSelection}
          aria-label={tEditor("editor.timeline.tool.delete", undefined, locale)}
          title={tEditor("editor.timeline.tool.delete", undefined, locale)}
          onClick={() => deleteSelectedClips(false)}
        >
          <TrashIcon width={13} height={13} />
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-marker"
          onClick={() => addMarkerAtPlayhead()}
        >
          {tEditor("editor.timeline.tool.markerAdd", undefined, locale)}
        </button>

        <span className="tl-tool-sep" aria-hidden="true" />

        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-crop"
          disabled={!hasSelection}
          onClick={() => (onOpenCropModal ? onOpenCropModal() : applyClipTransform("crop"))}
        >
          {tEditor("editor.timeline.tool.crop", undefined, locale)}
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-reverse"
          disabled={!hasSelection}
          onClick={() => (onOpenReverseModal ? onOpenReverseModal() : applyClipTransform("reverse"))}
        >
          {tEditor("editor.timeline.tool.reverse", undefined, locale)}
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-freeze"
          disabled={!hasSelection}
          onClick={() => applyClipTransform("freeze")}
        >
          {tEditor("editor.timeline.tool.freeze", undefined, locale)}
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-mirror"
          disabled={!hasSelection}
          onClick={() => applyClipTransform("mirror")}
        >
          {tEditor("editor.timeline.tool.mirror", undefined, locale)}
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-rotate90"
          disabled={!hasSelection}
          onClick={() => applyClipTransform("rotate90")}
        >
          {tEditor("editor.timeline.tool.rotate90", undefined, locale)}
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-tool-extract-audio"
          disabled={!hasSelection}
          onClick={() => extractAudioFromSelected()}
        >
          {tEditor("editor.timeline.tool.extractAudio", undefined, locale)}
        </button>
      </div>

      <div className="tl-toolbar-group">
        <button
          type="button"
          className={`tl-tool-btn${isMagnetic ? " tl-tool-btn-active" : ""}`}
          data-testid="timeline-tool-magnetic"
          aria-pressed={isMagnetic}
          onClick={() => toggleProjectTimelineBool("isMagnetic")}
        >
          {tEditor("editor.timelineMagnetic", undefined, locale)}
        </button>
        <button
          type="button"
          className={`tl-tool-btn${isSnapping ? " tl-tool-btn-active" : ""}`}
          data-testid="timeline-tool-snapping"
          aria-pressed={isSnapping}
          onClick={() => toggleProjectTimelineBool("isSnapping")}
        >
          {tEditor("editor.timelineSnapping", undefined, locale)}
        </button>
        <button
          type="button"
          className={`tl-tool-btn${isLinkage ? " tl-tool-btn-active" : ""}`}
          data-testid="timeline-tool-linkage"
          aria-pressed={isLinkage}
          onClick={() => toggleProjectTimelineBool("isLinkage")}
        >
          {tEditor("editor.timelineLinkage", undefined, locale)}
        </button>

        <span className="tl-tool-sep" aria-hidden="true" />

        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-zoom-out"
          aria-label={tEditor("editor.timeline.tool.zoomOut", undefined, locale)}
          onClick={() => onZoomChange(clampZoom(zoom - 0.25))}
        >
          <span aria-hidden="true">-</span>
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
          aria-label={tEditor("editor.timeline.tool.zoomIn", undefined, locale)}
          onClick={() => onZoomChange(clampZoom(zoom + 0.25))}
        >
          <span aria-hidden="true">+</span>
        </button>
        <button
          type="button"
          className="tl-tool-btn"
          data-testid="timeline-zoom-fit"
          onClick={onFitZoom}
        >
          {tEditor("editor.timeline.tool.zoomFit", undefined, locale)}
        </button>
      </div>
    </div>
  );
}
