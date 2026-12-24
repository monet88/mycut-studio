import { useEffect, useRef, useState } from "react";
import { evaluateClipAtTime } from "../../../../../shared/contracts/domain/keyframe-eval";
import type { OverlayClip } from "../../../../../shared/contracts/domain/project";
import type { Locale } from "../../../i18n";
import { tEditor } from "../../../i18n/namespaces/editor";
import { isSafeLocalImageUrl } from "../../../platform/bridge";
import { isSafeStickerThumbnailUrl } from "../../catalogs/r2AssetCache";
import { editorStore } from "../editorStore";
import { applyNumericPropertyChange, getClipLocalTimeSec } from "../inspector/keyframeHelpers";
import { MASK_SHAPES, type MaskShape } from "./compositor";

export interface StageOverlayProps {
  locale: Locale;
  activeClips: readonly OverlayClip[];
  selectedClipIds: readonly string[];
  playheadSec: number;
  stageWidth: number;
  stageHeight: number;
}

type DragMode = "move" | "scale" | "rotate" | "mask-move" | "mask-resize";

type ScaleCorner = "nw" | "ne" | "sw" | "se";

interface DragSession {
  clipId: string;
  mode: DragMode;
  corner?: ScaleCorner;
  startClientX: number;
  startClientY: number;
  startPosX: number;
  startPosY: number;
  startScale: number;
  startScaleX: number;
  startScaleY: number;
  startRotate: number;
  startMaskX: number;
  startMaskY: number;
  startMaskW: number;
  startMaskH: number;
}

function getActiveMaskIndex(clip: OverlayClip): number {
  const masks = Array.isArray(clip.masks) ? clip.masks : [];
  if (masks.length === 0) return 0;
  const idx = masks.findIndex((m) => (m as Record<string, unknown>).id === clip.activeMaskId);
  return idx >= 0 ? idx : 0;
}

function resolveMaskShape(clip: OverlayClip): MaskShape {
  const masks = Array.isArray(clip.masks) ? clip.masks : [];
  const activeMask = masks[getActiveMaskIndex(clip)] as Record<string, unknown> | undefined;
  const raw = typeof activeMask?.shape === "string" ? activeMask.shape : "rectangle";
  return (MASK_SHAPES as readonly string[]).includes(raw) ? (raw as MaskShape) : "rectangle";
}

function getMaskClipPath(shape: MaskShape): string | undefined {
  switch (shape) {
    case "circle":
      return "circle(50% at 50% 50%)";
    case "split":
      return "inset(0 50% 0 0)";
    case "filmstrip":
      return "inset(15% 0 15% 0)";
    case "stars":
      return "polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)";
    case "heart":
      return "polygon(50% 88%, 12% 52%, 12% 24%, 32% 12%, 50% 28%, 68% 12%, 88% 24%, 88% 52%)";
    default:
      return undefined;
  }
}

export function StageOverlay({
  locale,
  activeClips,
  selectedClipIds,
  playheadSec,
  stageWidth,
  stageHeight,
}: StageOverlayProps) {
  const selectedSet = new Set(selectedClipIds);
  const [editingClipId, setEditingClipId] = useState<string | null>(null);
  const [textDraft, setTextDraft] = useState("");
  const [snapV, setSnapV] = useState(false);
  const [snapH, setSnapH] = useState(false);
  const dragRef = useRef<DragSession | null>(null);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const session = dragRef.current;
      if (!session) return;
      const dxPct = ((e.clientX - session.startClientX) / Math.max(1, stageWidth)) * 100;
      const dyPct = ((e.clientY - session.startClientY) / Math.max(1, stageHeight)) * 100;

      if (session.mode === "move") {
        let nextX = Math.round((session.startPosX + dxPct) * 10) / 10;
        let nextY = Math.round((session.startPosY + dyPct) * 10) / 10;
        const hitV = Math.abs(nextX) < 2;
        const hitH = Math.abs(nextY) < 2;
        if (hitV) nextX = 0;
        if (hitH) nextY = 0;
        setSnapV(hitV);
        setSnapH(hitH);
        editorStore.applyCommand((curr) => ({
          overlayClips: curr.overlayClips.map((c) => {
            if (c.id !== session.clipId) return c;
            const localTimeSec = getClipLocalTimeSec(c, curr.playheadSec);
            return applyNumericPropertyChange(
              applyNumericPropertyChange(c, "positionX", nextX, localTimeSec),
              "positionY",
              nextY,
              localTimeSec,
            );
          }),
        }));
      } else if (session.mode === "scale") {
        const signX = session.corner === "nw" || session.corner === "sw" ? -1 : 1;
        const signY = session.corner === "nw" || session.corner === "ne" ? -1 : 1;
        const delta = signX * dxPct + signY * dyPct;
        const nextScale = Math.max(10, Math.min(500, Math.round(session.startScale + delta)));
        const nextScaleX = Math.max(10, Math.min(500, Math.round(session.startScaleX + signX * dxPct)));
        const nextScaleY = Math.max(10, Math.min(500, Math.round(session.startScaleY + signY * dyPct)));
        editorStore.applyCommand((curr) => ({
          overlayClips: curr.overlayClips.map((c) => {
            if (c.id !== session.clipId) return c;
            const localTimeSec = getClipLocalTimeSec(c, curr.playheadSec);
            return c.uniformScale !== false
              ? applyNumericPropertyChange(c, "scale", nextScale, localTimeSec)
              : applyNumericPropertyChange(
                  applyNumericPropertyChange(c, "scaleX", nextScaleX, localTimeSec),
                  "scaleY",
                  nextScaleY,
                  localTimeSec,
                );
          }),
        }));
      } else if (session.mode === "rotate") {
        const nextRotate = Math.round(session.startRotate + (e.clientX - session.startClientX) * 0.8);
        editorStore.applyCommand((curr) => ({
          overlayClips: curr.overlayClips.map((c) => {
            if (c.id !== session.clipId) return c;
            return applyNumericPropertyChange(c, "rotate", nextRotate, getClipLocalTimeSec(c, curr.playheadSec));
          }),
        }));
      } else if (session.mode === "mask-move" || session.mode === "mask-resize") {
        const dxNorm = (e.clientX - session.startClientX) / Math.max(1, stageWidth);
        const dyNorm = (e.clientY - session.startClientY) / Math.max(1, stageHeight);
        editorStore.applyCommand((curr) => ({
          overlayClips: curr.overlayClips.map((c) => {
            if (c.id !== session.clipId) return c;
            const prevMasks = Array.isArray(c.masks) ? [...c.masks] : [];
            const activeIdx = getActiveMaskIndex(c);
            const prevMask = prevMasks[activeIdx] as Record<string, unknown> | undefined;
            if (session.mode === "mask-move") {
              const x = Math.max(0, Math.min(1, session.startMaskX + dxNorm));
              const y = Math.max(0, Math.min(1, session.startMaskY + dyNorm));
              prevMasks[activeIdx] = { ...prevMask, x, y };
              return { ...c, masks: prevMasks };
            }
            const width = Math.max(0.05, Math.min(1, session.startMaskW + dxNorm));
            const height = Math.max(0.05, Math.min(1, session.startMaskH + dyNorm));
            prevMasks[activeIdx] = { ...prevMask, width, height };
            return { ...c, masks: prevMasks };
          }),
        }));
      }
    };

    const endDrag = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      setSnapV(false);
      setSnapH(false);
      editorStore.commitTransaction();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dragRef.current) {
        dragRef.current = null;
        setSnapV(false);
        setSnapH(false);
        editorStore.abortTransaction();
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("keydown", onKeyDown);
      if (dragRef.current) {
        dragRef.current = null;
        editorStore.abortTransaction();
      }
    };
  }, [stageWidth, stageHeight]);

  const startDrag = (
    e: React.PointerEvent,
    clip: OverlayClip,
    mode: DragMode,
    evaluated: ReturnType<typeof evaluateClipAtTime>,
    corner?: ScaleCorner,
  ) => {
    if (!clip.id || editingClipId === clip.id) return;
    e.stopPropagation();
    editorStore.beginTransaction(`stage-${mode}`);
    editorStore.applyCommand(() => ({ selectedClipIds: [clip.id!] }));
    const activeMask = (
      Array.isArray(clip.masks) ? clip.masks[getActiveMaskIndex(clip)] : undefined
    ) as Record<string, unknown> | undefined;
    dragRef.current = {
      clipId: clip.id,
      mode,
      corner,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPosX: evaluated.positionX,
      startPosY: evaluated.positionY,
      startScale: evaluated.scale,
      startScaleX: evaluated.scaleX,
      startScaleY: evaluated.scaleY,
      startRotate: evaluated.rotate,
      startMaskX: typeof activeMask?.x === "number" ? activeMask.x : evaluated.maskX,
      startMaskY: typeof activeMask?.y === "number" ? activeMask.y : evaluated.maskY,
      startMaskW: typeof activeMask?.width === "number" ? activeMask.width : evaluated.maskWidth,
      startMaskH: typeof activeMask?.height === "number" ? activeMask.height : evaluated.maskHeight,
    };
  };

  const commitTextEdit = (clipId: string) => {
    const nextText = textDraft;
    setEditingClipId(null);
    editorStore.applyCommand((curr) => ({
      overlayClips: curr.overlayClips.map((c) =>
        c.id === clipId ? { ...c, textContent: nextText } : c,
      ),
    }));
  };

  return (
    <div className="ep-overlay-layer" data-testid="stage-overlay">
      {snapV ? <div className="ep-snap-guide ep-snap-guide-v" style={{ left: "50%" }} data-testid="stage-snap-v" /> : null}
      {snapH ? <div className="ep-snap-guide ep-snap-guide-h" style={{ top: "50%" }} data-testid="stage-snap-h" /> : null}

      {activeClips.map((clip) => {
        if (!clip.id) return null;
        const start = clip.timelineStart ?? clip.startTime ?? 0;
        const evaluated = evaluateClipAtTime(clip, Math.max(0, playheadSec - start));
        const isSelected = selectedSet.has(clip.id);
        const maskShape = resolveMaskShape(clip);
        const activeMask =
          (Array.isArray(clip.masks)
            ? clip.masks.find((m) => (m as Record<string, unknown>).id === clip.activeMaskId) ?? clip.masks[0]
            : undefined) as Record<string, unknown> | undefined;
        const hasMaskKf = (prop: string) =>
          Array.isArray(clip.keyframes) &&
          clip.keyframes.some((kf) => typeof (kf as Record<string, unknown>)[prop] === "number");
        const maskX = hasMaskKf("maskX")
          ? evaluated.maskX
          : typeof activeMask?.x === "number"
            ? activeMask.x
            : evaluated.maskX;
        const maskY = hasMaskKf("maskY")
          ? evaluated.maskY
          : typeof activeMask?.y === "number"
            ? activeMask.y
            : evaluated.maskY;
        const maskW = hasMaskKf("maskWidth")
          ? evaluated.maskWidth
          : typeof activeMask?.width === "number"
            ? activeMask.width
            : evaluated.maskWidth;
        const maskH = hasMaskKf("maskHeight")
          ? evaluated.maskHeight
          : typeof activeMask?.height === "number"
            ? activeMask.height
            : evaluated.maskHeight;

        const scaleXPercent = clip.uniformScale !== false ? evaluated.scale : evaluated.scaleX;
        const scaleYPercent = clip.uniformScale !== false ? evaluated.scale : evaluated.scaleY;
        const rawImgSrc =
          clip.type === "sticker"
            ? clip.url || clip.imageUrl || clip.localUrl || clip.originalUrl
            : clip.url || clip.localUrl || clip.originalUrl || clip.imageUrl;
        const safeImgSrc =
          typeof rawImgSrc === "string" &&
          (clip.type === "sticker" ? isSafeStickerThumbnailUrl(rawImgSrc) : isSafeLocalImageUrl(rawImgSrc))
            ? rawImgSrc.trim()
            : null;

        return (
          <div
            key={clip.id}
            className={`ep-clip-box${isSelected ? " ep-clip-selected" : ""}`}
            data-testid={`stage-clip-${clip.id}`}
            style={{
              left: `${50 + evaluated.positionX}%`,
              top: `${50 + evaluated.positionY}%`,
              transform: `translate(-50%, -50%) scale(${scaleXPercent / 100}, ${scaleYPercent / 100}) rotate(${evaluated.rotate}deg)`,
              opacity: Math.max(0, Math.min(1, evaluated.opacity / 100)),
              mixBlendMode: (clip.blendMode || "normal") as React.CSSProperties["mixBlendMode"],
              minWidth: clip.type === "text" ? "120px" : "45%",
              minHeight: clip.type === "text" ? "40px" : "45%",
            }}
            onPointerDown={(e) => startDrag(e, clip, "move", evaluated)}
            onDoubleClick={(e) => {
              if (clip.type !== "text") return;
              e.stopPropagation();
              setEditingClipId(clip.id!);
              setTextDraft(clip.textContent ?? "");
            }}
          >
            {clip.type === "text" ? (
              editingClipId === clip.id ? (
                <textarea
                  className="ep-inline-textarea"
                  data-testid="stage-inline-text-input"
                  aria-label={tEditor("editor.player.inlineTextLabel", undefined, locale)}
                  autoFocus
                  value={textDraft}
                  onChange={(e) => setTextDraft(e.target.value)}
                  onBlur={() => commitTextEdit(clip.id!)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      commitTextEdit(clip.id!);
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      setEditingClipId(null);
                    }
                  }}
                />
              ) : (
                <div
                  className="ep-text-node"
                  data-testid={`stage-text-${clip.id}`}
                  style={{
                    fontFamily: clip.fontFamily ? `"${clip.fontFamily}", sans-serif` : undefined,
                    fontSize: `${Math.max(12, evaluated.fontSize * 0.45)}px`,
                    lineHeight: evaluated.lineHeight,
                    letterSpacing: `${evaluated.letterSpacing}px`,
                    color: clip.textColor || "#ffffff",
                    textAlign: (clip.textAlign as "left" | "center" | "right") || "center",
                    backgroundColor: clip.textBgColor || undefined,
                  }}
                >
                  {clip.textContent || ""}
                </div>
              )
            ) : (clip.type === "image" || clip.type === "sticker") && safeImgSrc ? (
              <img
                src={safeImgSrc}
                alt={clip.name || ""}
                className="ep-stage-media-img"
                data-testid={`stage-image-${clip.id}`}
                draggable={false}
              />
            ) : null}

            {clip.maskEnabled ? (
              <div
                className="ep-mask-overlay"
                data-testid={`stage-mask-${clip.id}`}
                data-mask-shape={maskShape}
                  style={{
                    left: `${maskX * 100}%`,
                    top: `${maskY * 100}%`,
                    width: `${maskW * 100}%`,
                    height: `${maskH * 100}%`,
                    transform: `translate(-50%, -50%) rotate(${evaluated.maskRotation}deg)`,
                    clipPath: getMaskClipPath(maskShape),
                    borderRadius:
                      maskShape === "circle"
                        ? "50%"
                        : evaluated.maskRoundness > 0
                          ? `${evaluated.maskRoundness}px`
                          : undefined,
                    filter: evaluated.maskFeather > 0 ? `blur(${evaluated.maskFeather * 0.2}px)` : undefined,
                  }}
                onPointerDown={(e) => startDrag(e, clip, "mask-move", evaluated)}
              >
                <div
                  className="ep-mask-handle"
                  data-testid="stage-mask-handle"
                  title={tEditor("editor.player.maskHandle", undefined, locale)}
                  onPointerDown={(e) => startDrag(e, clip, "mask-resize", evaluated)}
                />
              </div>
            ) : null}

            {isSelected ? (
              <>
                <div
                  className="ep-handle ep-handle-nw"
                  data-testid="stage-scale-handle-nw"
                  title={tEditor("editor.player.scaleHandle", undefined, locale)}
                  onPointerDown={(e) => startDrag(e, clip, "scale", evaluated, "nw")}
                />
                <div
                  className="ep-handle ep-handle-ne"
                  data-testid="stage-scale-handle-ne"
                  title={tEditor("editor.player.scaleHandle", undefined, locale)}
                  onPointerDown={(e) => startDrag(e, clip, "scale", evaluated, "ne")}
                />
                <div
                  className="ep-handle ep-handle-sw"
                  data-testid="stage-scale-handle-sw"
                  title={tEditor("editor.player.scaleHandle", undefined, locale)}
                  onPointerDown={(e) => startDrag(e, clip, "scale", evaluated, "sw")}
                />
                <div
                  className="ep-handle ep-handle-se"
                  data-testid="stage-scale-handle"
                  title={tEditor("editor.player.scaleHandle", undefined, locale)}
                  onPointerDown={(e) => startDrag(e, clip, "scale", evaluated, "se")}
                />
                <div
                  className="ep-handle ep-handle-rotate"
                  data-testid="stage-rotate-handle"
                  title={tEditor("editor.player.rotateHandle", undefined, locale)}
                  onPointerDown={(e) => startDrag(e, clip, "rotate", evaluated)}
                />
              </>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
