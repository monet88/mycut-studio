import { useState } from "react";
import type {
  EvaluatedClipProperties,
  KeyframeNumericProperty,
} from "../../../../../shared/contracts/domain/keyframe-eval";
import type { OverlayClip } from "../../../../../shared/contracts/domain/project";
import type { Locale } from "../../../i18n";
import { tEditor, type EditorTranslationKey } from "../../../i18n/namespaces/editor";
import { MASK_SHAPES, type MaskShape } from "../player/compositor";
import {
  AlignmentBar,
  AnimationControlsSection,
  AudioControlsSection,
  CollapsibleSection,
  KeyframeDiamond,
  RotationDial,
  ScrubSlider,
  SpeedControlsSection,
} from "./InspectorControls";
import {
  applyNumericPropertyChange,
  BLEND_MODES,
  CANVAS_TYPES,
  hasAnyKeyframe,
} from "./keyframeHelpers";

type VideoTab = "video" | "audio" | "speed" | "animation" | "adjust";
type VideoSubTab = "basic" | "mask";

interface MaskItem {
  [key: string]: unknown;
  id: string;
  shape: MaskShape;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  feather?: number;
  roundCorners?: number;
  expansion?: number;
}

const MASK_SHAPE_LABEL_KEYS: Record<MaskShape, EditorTranslationKey> = {
  split: "editor.inspector.maskShape.split",
  filmstrip: "editor.inspector.maskShape.filmstrip",
  circle: "editor.inspector.maskShape.circle",
  rectangle: "editor.inspector.maskShape.rectangle",
  stars: "editor.inspector.maskShape.stars",
  heart: "editor.inspector.maskShape.heart",
  text: "editor.inspector.maskShape.text",
  brush: "editor.inspector.maskShape.brush",
  pen: "editor.inspector.maskShape.pen",
};

const CANVAS_LABEL_KEYS: Record<(typeof CANVAS_TYPES)[number], EditorTranslationKey> = {
  none: "editor.inspector.canvas.none",
  blur: "editor.inspector.canvas.blur",
  color: "editor.inspector.canvas.color",
  pattern: "editor.inspector.canvas.pattern",
  brand: "editor.inspector.canvas.brand",
};

const BLEND_MODE_LABEL_KEYS: Record<(typeof BLEND_MODES)[number], EditorTranslationKey> = {
  normal: "editor.inspector.blendMode.normal",
  multiply: "editor.inspector.blendMode.multiply",
  screen: "editor.inspector.blendMode.screen",
  overlay: "editor.inspector.blendMode.overlay",
  darken: "editor.inspector.blendMode.darken",
  lighten: "editor.inspector.blendMode.lighten",
  "color-dodge": "editor.inspector.blendMode.color-dodge",
  "color-burn": "editor.inspector.blendMode.color-burn",
  "hard-light": "editor.inspector.blendMode.hard-light",
  "soft-light": "editor.inspector.blendMode.soft-light",
  difference: "editor.inspector.blendMode.difference",
};

export interface VideoInspectorPanelProps {
  clip: OverlayClip;
  evaluated: EvaluatedClipProperties;
  localTimeSec: number;
  locale: Locale;
  onUpdateClip: (clipId: string, updater: (prev: OverlayClip) => OverlayClip) => void;
}

export function VideoInspectorPanel({
  clip,
  evaluated,
  localTimeSec,
  locale,
  onUpdateClip,
}: VideoInspectorPanelProps) {
  const [tab, setTab] = useState<VideoTab>("video");
  const [videoSubTab, setVideoSubTab] = useState<VideoSubTab>("basic");

  const clipId = clip.id ?? "";
  const setProp = (prop: KeyframeNumericProperty, val: number) => {
    if (!clipId) return;
    onUpdateClip(clipId, (prev) => applyNumericPropertyChange(prev, prop, val, localTimeSec));
  };

  const masks = (Array.isArray(clip.masks) ? clip.masks : []) as unknown as MaskItem[];
  const activeMaskIdx = Math.max(
    0,
    masks.findIndex((m) => m.id === clip.activeMaskId),
  );
  const activeMask = masks[activeMaskIdx];

  const handleAddMask = (shape: MaskShape = "rectangle") => {
    if (!clipId) return;
    onUpdateClip(clipId, (prev) => {
      const prevMasks = Array.isArray(prev.masks) ? prev.masks : [];
      const newMask: MaskItem = {
        id: `mask_${Date.now()}_${prevMasks.length}_${Math.random().toString(36).slice(2, 6)}`,
        shape,
        x: 0.5,
        y: 0.5,
        width: 0.5,
        height: 0.5,
        rotation: 0,
        feather: 0,
        roundCorners: 0,
        expansion: 0,
      };
      return {
        ...prev,
        maskEnabled: true,
        activeMaskId: newMask.id,
        masks: [...prevMasks, newMask],
      };
    });
  };

  const handleDeleteMask = (maskId: string) => {
    if (!clipId) return;
    onUpdateClip(clipId, (prev) => {
      const nextMasks = (Array.isArray(prev.masks) ? prev.masks : []).filter(
        (m) => (m as { id?: string }).id !== maskId,
      );
      return {
        ...prev,
        masks: nextMasks,
        activeMaskId: (nextMasks[0] as { id?: string } | undefined)?.id ?? null,
        maskEnabled: nextMasks.length > 0 ? prev.maskEnabled : false,
      };
    });
  };

  const updateActiveMaskField = (patch: Partial<MaskItem>) => {
    if (!clipId || !activeMask) return;
    onUpdateClip(clipId, (prev) => {
      const prevMasks = Array.isArray(prev.masks) ? prev.masks : [];
      const nextMasks = prevMasks.map((m, i) => (i === activeMaskIdx ? { ...m, ...patch } : m));
      return { ...prev, masks: nextMasks };
    });
  };

  return (
    <div className="ei-root" data-testid="inspector-video">
      <div className="ei-header">
        <h2 className="ei-title">{clip.name || tEditor("editor.inspector.tab.video", undefined, locale)}</h2>
      </div>

      <div className="ei-tabs" role="tablist">
        {(
          [
            ["video", "editor.inspector.tab.video"],
            ["audio", "editor.inspector.tab.audio"],
            ["speed", "editor.inspector.tab.speed"],
            ["animation", "editor.inspector.tab.animation"],
            ["adjust", "editor.inspector.tab.adjust"],
          ] as const
        ).map(([id, key]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            data-testid={`inspector-tab-${id}`}
            className={`ei-tab-btn${tab === id ? " ei-active" : ""}`}
            onClick={() => setTab(id)}
          >
            {tEditor(key, undefined, locale)}
          </button>
        ))}
      </div>

      {tab === "video" ? (
        <>
          <div className="ei-subtabs">
            <button
              type="button"
              data-testid="inspector-subtab-basic"
              className={`ei-subtab-btn${videoSubTab === "basic" ? " ei-active" : ""}`}
              onClick={() => setVideoSubTab("basic")}
            >
              {tEditor("editor.inspector.tab.basic", undefined, locale)}
            </button>
            <button
              type="button"
              data-testid="inspector-subtab-mask"
              className={`ei-subtab-btn${videoSubTab === "mask" ? " ei-active" : ""}`}
              onClick={() => setVideoSubTab("mask")}
            >
              {tEditor("editor.inspector.tab.mask", undefined, locale)}
            </button>
          </div>

          {videoSubTab === "basic" ? (
            <>
              <CollapsibleSection
                title={tEditor("editor.inspector.transform", undefined, locale)}
                collapseTestId="inspector-transform-collapse"
                resetTestId="inspector-transform-reset"
                locale={locale}
                onReset={() =>
                  onUpdateClip(clipId, (prev) => {
                    const transformKeys = ["scale", "scaleX", "scaleY", "positionX", "positionY", "rotate"];
                    const nextKfs = Array.isArray(prev.keyframes)
                      ? prev.keyframes
                          .map((kf) => {
                            const copy = { ...(kf as Record<string, unknown>) };
                            for (const k of transformKeys) delete copy[k];
                            return copy;
                          })
                          .filter((kf) => Object.keys(kf).some((k) => k !== "time" && typeof kf[k] === "number"))
                      : undefined;
                    return {
                      ...prev,
                      scale: 100,
                      scaleX: 100,
                      scaleY: 100,
                      positionX: 0,
                      positionY: 0,
                      rotate: 0,
                      ...(nextKfs ? { keyframes: nextKfs } : {}),
                    };
                  })
                }
                headerRight={
                  <KeyframeDiamond
                    clip={clip}
                    prop="scale"
                    localTimeSec={localTimeSec}
                    currentValue={evaluated.scale}
                    locale={locale}
                    onUpdateClip={onUpdateClip}
                  />
                }
              >
                <ScrubSlider
                  label={tEditor("editor.inspector.scale", undefined, locale)}
                  value={evaluated.scale}
                  min={10}
                  max={500}
                  step={1}
                  unit=" %"
                  testId="inspector-scale"
                  locale={locale}
                  clip={clip}
                  kfProp="scale"
                  localTimeSec={localTimeSec}
                  onChange={(v) => setProp("scale", v)}
                  onUpdateClip={onUpdateClip}
                />
                <div className="ei-row-inline">
                  <span className="ei-field-label">{tEditor("editor.inspector.uniformScale", undefined, locale)}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={clip.uniformScale !== false}
                    aria-label={tEditor("editor.inspector.uniformScale", undefined, locale)}
                    data-testid="inspector-uniform-scale"
                    className={`ei-switch${clip.uniformScale !== false ? " ei-switch-on" : ""}`}
                    onClick={() =>
                      onUpdateClip(clipId, (prev) => ({ ...prev, uniformScale: prev.uniformScale === false }))
                    }
                  >
                    <span className="ei-switch-thumb" />
                  </button>
                </div>
                {clip.uniformScale === false ? (
                  <>
                    <ScrubSlider
                      label={tEditor("editor.inspector.scaleX", undefined, locale)}
                      value={evaluated.scaleX}
                      min={10}
                      max={500}
                      step={1}
                      unit=" %"
                      testId="inspector-scale-x"
                      locale={locale}
                      clip={clip}
                      kfProp="scaleX"
                      localTimeSec={localTimeSec}
                      onChange={(v) => setProp("scaleX", v)}
                      onUpdateClip={onUpdateClip}
                    />
                    <ScrubSlider
                      label={tEditor("editor.inspector.scaleY", undefined, locale)}
                      value={evaluated.scaleY}
                      min={10}
                      max={500}
                      step={1}
                      unit=" %"
                      testId="inspector-scale-y"
                      locale={locale}
                      clip={clip}
                      kfProp="scaleY"
                      localTimeSec={localTimeSec}
                      onChange={(v) => setProp("scaleY", v)}
                      onUpdateClip={onUpdateClip}
                    />
                  </>
                ) : null}

                <div className="ei-row-inline">
                  <span className="ei-field-label">{tEditor("editor.inspector.position", undefined, locale)}</span>
                  <div className="ei-inline-steppers">
                    <label className="ei-stepper-box">
                      <span className="ei-stepper-prefix">{tEditor("editor.inspector.axisX", undefined, locale)}</span>
                      <input
                        type="number"
                        className="ei-stepper-input"
                        aria-label={tEditor("editor.inspector.positionX", undefined, locale)}
                        data-testid="inspector-pos-x-num"
                        min={-100}
                        max={100}
                        step={0.5}
                        value={Math.round(evaluated.positionX * 100) / 100}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v)) setProp("positionX", Math.max(-100, Math.min(100, v)));
                        }}
                      />
                    </label>
                    <label className="ei-stepper-box">
                      <span className="ei-stepper-prefix">{tEditor("editor.inspector.axisY", undefined, locale)}</span>
                      <input
                        type="number"
                        className="ei-stepper-input"
                        aria-label={tEditor("editor.inspector.positionY", undefined, locale)}
                        data-testid="inspector-pos-y-num"
                        min={-100}
                        max={100}
                        step={0.5}
                        value={Math.round(evaluated.positionY * 100) / 100}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v)) setProp("positionY", Math.max(-100, Math.min(100, v)));
                        }}
                      />
                    </label>
                  </div>
                  <KeyframeDiamond
                    clip={clip}
                    prop="positionX"
                    localTimeSec={localTimeSec}
                    currentValue={evaluated.positionX}
                    locale={locale}
                    onUpdateClip={onUpdateClip}
                  />
                </div>

                <div className="ei-row-inline">
                  <span className="ei-field-label">{tEditor("editor.inspector.rotate", undefined, locale)}</span>
                  <div className="ei-inline-steppers">
                    <label className="ei-stepper-box">
                      <input
                        type="number"
                        className="ei-stepper-input"
                        aria-label={tEditor("editor.inspector.rotate", undefined, locale)}
                        data-testid="inspector-rotate-num"
                        min={-360}
                        max={360}
                        step={1}
                        value={Math.round(evaluated.rotate * 100) / 100}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v)) setProp("rotate", Math.max(-360, Math.min(360, v)));
                        }}
                      />
                      <span className="ei-stepper-prefix">{"°"}</span>
                    </label>
                    <RotationDial
                      angle={evaluated.rotate}
                      locale={locale}
                      onChange={(deg) => setProp("rotate", deg)}
                    />
                  </div>
                  <KeyframeDiamond
                    clip={clip}
                    prop="rotate"
                    localTimeSec={localTimeSec}
                    currentValue={evaluated.rotate}
                    locale={locale}
                    onUpdateClip={onUpdateClip}
                  />
                </div>

                <AlignmentBar
                  locale={locale}
                  onAlign={(patch) =>
                    onUpdateClip(clipId, (prev) => {
                      let next = prev;
                      for (const [k, v] of Object.entries(patch)) {
                        if (typeof v === "number") {
                          next = applyNumericPropertyChange(next, k as KeyframeNumericProperty, v, localTimeSec);
                        }
                      }
                      return next;
                    })
                  }
                />
              </CollapsibleSection>

              <CollapsibleSection
                title={tEditor("editor.inspector.blend", undefined, locale)}
                collapseTestId="inspector-blend-collapse"
                resetTestId="inspector-blend-reset"
                locale={locale}
                onReset={() =>
                  onUpdateClip(clipId, (prev) => ({
                    ...prev,
                    blendEnabled: false,
                    blendMode: "normal",
                    opacity: 100,
                  }))
                }
                headerRight={
                  <KeyframeDiamond
                    clip={clip}
                    prop="opacity"
                    localTimeSec={localTimeSec}
                    currentValue={evaluated.opacity}
                    locale={locale}
                    onUpdateClip={onUpdateClip}
                  />
                }
              >
                <div className="ei-row-inline">
                  <span className="ei-field-label">{tEditor("editor.inspector.blendMode", undefined, locale)}</span>
                  <select
                    className="ei-select"
                    data-testid="inspector-blend-mode"
                    aria-label={tEditor("editor.inspector.blendMode", undefined, locale)}
                    value={clip.blendMode || "normal"}
                    onChange={(e) =>
                      onUpdateClip(clipId, (prev) => ({
                        ...prev,
                        blendEnabled: e.target.value !== "normal",
                        blendMode: e.target.value,
                      }))
                    }
                  >
                    {BLEND_MODES.map((m) => (
                      <option key={m} value={m}>
                        {tEditor(BLEND_MODE_LABEL_KEYS[m], undefined, locale)}
                      </option>
                    ))}
                  </select>
                </div>
                <ScrubSlider
                  label={tEditor("editor.inspector.opacity", undefined, locale)}
                  value={evaluated.opacity}
                  min={0}
                  max={100}
                  step={1}
                  unit=" %"
                  testId="inspector-opacity"
                  locale={locale}
                  clip={clip}
                  kfProp="opacity"
                  localTimeSec={localTimeSec}
                  onChange={(v) => setProp("opacity", v)}
                  onUpdateClip={onUpdateClip}
                />
              </CollapsibleSection>

              <div className="ei-section">
                <h3 className="ei-section-title">{tEditor("editor.inspector.canvas", undefined, locale)}</h3>
                <div className="ei-chip-grid">
                  {CANVAS_TYPES.map((ct) => (
                    <button
                      key={ct}
                      type="button"
                      data-testid={`inspector-canvas-${ct}`}
                      className={`ei-btn${(clip.canvasType || "none") === ct ? " ei-active" : ""}`}
                      onClick={() =>
                        onUpdateClip(clipId, (prev) => ({
                          ...prev,
                          canvasEnabled: ct !== "none",
                          canvasType: ct,
                        }))
                      }
                    >
                      {tEditor(CANVAS_LABEL_KEYS[ct], undefined, locale)}
                    </button>
                  ))}
                </div>
                {clip.canvasType === "blur" ? (
                  <ScrubSlider
                    label={tEditor("editor.inspector.canvasBlur", undefined, locale)}
                    value={evaluated.canvasBlurLevel}
                    min={0}
                    max={100}
                    step={1}
                    testId="inspector-canvas-blur-level"
                    locale={locale}
                    clip={clip}
                    kfProp="canvasBlurLevel"
                    localTimeSec={localTimeSec}
                    onChange={(v) => setProp("canvasBlurLevel", v)}
                    onUpdateClip={onUpdateClip}
                  />
                ) : null}
                {clip.canvasType === "color" || clip.canvasType === "brand" ? (
                  <div className="ei-row-inline">
                    <span className="ei-field-label">{tEditor("editor.inspector.canvasColor", undefined, locale)}</span>
                    <input
                      type="color"
                      data-testid="inspector-canvas-color"
                      aria-label={tEditor("editor.inspector.canvasColor", undefined, locale)}
                      value={clip.canvasColor || "#000000"}
                      onChange={(e) =>
                        onUpdateClip(clipId, (prev) => ({ ...prev, canvasColor: e.target.value }))
                      }
                    />
                  </div>
                ) : null}
              </div>

              <div className="ei-section">
                <h3 className="ei-section-title">{tEditor("editor.inspector.crop", undefined, locale)}</h3>
                <ScrubSlider
                  label={tEditor("editor.inspector.cropX", undefined, locale)}
                  value={evaluated.cropX}
                  min={0}
                  max={1}
                  step={0.01}
                  testId="inspector-crop-x"
                  locale={locale}
                  clip={clip}
                  kfProp="cropX"
                  localTimeSec={localTimeSec}
                  onChange={(v) => setProp("cropX", v)}
                  onUpdateClip={onUpdateClip}
                />
                <ScrubSlider
                  label={tEditor("editor.inspector.cropY", undefined, locale)}
                  value={evaluated.cropY}
                  min={0}
                  max={1}
                  step={0.01}
                  testId="inspector-crop-y"
                  locale={locale}
                  clip={clip}
                  kfProp="cropY"
                  localTimeSec={localTimeSec}
                  onChange={(v) => setProp("cropY", v)}
                  onUpdateClip={onUpdateClip}
                />
                <ScrubSlider
                  label={tEditor("editor.inspector.cropWidth", undefined, locale)}
                  value={evaluated.cropWidth}
                  min={0.05}
                  max={1}
                  step={0.01}
                  testId="inspector-crop-w"
                  locale={locale}
                  clip={clip}
                  kfProp="cropWidth"
                  localTimeSec={localTimeSec}
                  onChange={(v) => setProp("cropWidth", v)}
                  onUpdateClip={onUpdateClip}
                />
                <ScrubSlider
                  label={tEditor("editor.inspector.cropHeight", undefined, locale)}
                  value={evaluated.cropHeight}
                  min={0.05}
                  max={1}
                  step={0.01}
                  testId="inspector-crop-h"
                  locale={locale}
                  clip={clip}
                  kfProp="cropHeight"
                  localTimeSec={localTimeSec}
                  onChange={(v) => setProp("cropHeight", v)}
                  onUpdateClip={onUpdateClip}
                />
                <ScrubSlider
                  label={tEditor("editor.inspector.cropRotation", undefined, locale)}
                  value={evaluated.cropRotation}
                  min={-180}
                  max={180}
                  step={1}
                  unit="°"
                  testId="inspector-crop-rot"
                  locale={locale}
                  clip={clip}
                  kfProp="cropRotation"
                  localTimeSec={localTimeSec}
                  onChange={(v) => setProp("cropRotation", v)}
                  onUpdateClip={onUpdateClip}
                />
              </div>
            </>
          ) : (
            <div className="ei-section" data-testid="inspector-mask-panel">
              <div className="ei-row-inline">
                <label className="ei-row-inline">
                  <input
                    type="checkbox"
                    data-testid="inspector-mask-enabled"
                    checked={Boolean(clip.maskEnabled)}
                    onChange={(e) =>
                      onUpdateClip(clipId, (prev) => ({ ...prev, maskEnabled: e.target.checked }))
                    }
                  />
                  <span className="ei-field-label">{tEditor("editor.inspector.maskEnabled", undefined, locale)}</span>
                </label>
                <button
                  type="button"
                  className="ei-btn ei-active"
                  data-testid="inspector-mask-add"
                  onClick={() => handleAddMask("rectangle")}
                >
                  {tEditor("editor.inspector.maskAdd", undefined, locale)}
                </button>
              </div>

              {masks.length > 0 ? (
                <div className="ei-chip-grid" data-testid="inspector-mask-list">
                  {masks.map((m, idx) => (
                    <span key={m.id || idx} className="ei-row-inline">
                      <button
                        type="button"
                        data-testid={`inspector-mask-item-${idx}`}
                        className={`ei-btn${idx === activeMaskIdx ? " ei-active" : ""}`}
                        onClick={() =>
                          onUpdateClip(clipId, (prev) => ({ ...prev, activeMaskId: m.id }))
                        }
                      >
                        {tEditor(MASK_SHAPE_LABEL_KEYS[m.shape] ?? "editor.inspector.maskShape.rectangle", undefined, locale)}
                      </button>
                      <button
                        type="button"
                        className="ei-btn"
                        data-testid={`inspector-mask-delete-${idx}`}
                        aria-label={tEditor("editor.inspector.maskDelete", undefined, locale)}
                        onClick={() => handleDeleteMask(m.id)}
                      >
                        {"×"}
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}

              <div className="ei-chip-grid" data-testid="inspector-mask-shapes">
                {MASK_SHAPES.map((shape) => (
                  <button
                    key={shape}
                    type="button"
                    data-testid={`inspector-mask-shape-${shape}`}
                    className={`ei-btn${activeMask?.shape === shape ? " ei-active" : ""}`}
                    onClick={() => {
                      if (!activeMask) {
                        handleAddMask(shape);
                      } else {
                        updateActiveMaskField({ shape });
                      }
                    }}
                  >
                    {tEditor(MASK_SHAPE_LABEL_KEYS[shape], undefined, locale)}
                  </button>
                ))}
              </div>

              <ScrubSlider
                label={tEditor("editor.inspector.maskX", undefined, locale)}
                value={
                  !hasAnyKeyframe(clip, "maskX") && typeof activeMask?.x === "number"
                    ? activeMask.x
                    : evaluated.maskX
                }
                min={0}
                max={1}
                step={0.01}
                testId="inspector-mask-x"
                locale={locale}
                clip={clip}
                kfProp="maskX"
                localTimeSec={localTimeSec}
                onChange={(v) => setProp("maskX", v)}
                onUpdateClip={onUpdateClip}
              />
              <ScrubSlider
                label={tEditor("editor.inspector.maskY", undefined, locale)}
                value={
                  !hasAnyKeyframe(clip, "maskY") && typeof activeMask?.y === "number"
                    ? activeMask.y
                    : evaluated.maskY
                }
                min={0}
                max={1}
                step={0.01}
                testId="inspector-mask-y"
                locale={locale}
                clip={clip}
                kfProp="maskY"
                localTimeSec={localTimeSec}
                onChange={(v) => setProp("maskY", v)}
                onUpdateClip={onUpdateClip}
              />
              <ScrubSlider
                label={tEditor("editor.inspector.maskWidth", undefined, locale)}
                value={
                  !hasAnyKeyframe(clip, "maskWidth") && typeof activeMask?.width === "number"
                    ? activeMask.width
                    : evaluated.maskWidth
                }
                min={0.05}
                max={1}
                step={0.01}
                testId="inspector-mask-w"
                locale={locale}
                clip={clip}
                kfProp="maskWidth"
                localTimeSec={localTimeSec}
                onChange={(v) => setProp("maskWidth", v)}
                onUpdateClip={onUpdateClip}
              />
              <ScrubSlider
                label={tEditor("editor.inspector.maskHeight", undefined, locale)}
                value={
                  !hasAnyKeyframe(clip, "maskHeight") && typeof activeMask?.height === "number"
                    ? activeMask.height
                    : evaluated.maskHeight
                }
                min={0.05}
                max={1}
                step={0.01}
                testId="inspector-mask-h"
                locale={locale}
                clip={clip}
                kfProp="maskHeight"
                localTimeSec={localTimeSec}
                onChange={(v) => setProp("maskHeight", v)}
                onUpdateClip={onUpdateClip}
              />
              <ScrubSlider
                label={tEditor("editor.inspector.maskRotation", undefined, locale)}
                value={
                  !hasAnyKeyframe(clip, "maskRotation") && typeof activeMask?.rotation === "number"
                    ? activeMask.rotation
                    : evaluated.maskRotation
                }
                min={-180}
                max={180}
                step={1}
                unit="°"
                testId="inspector-mask-rot"
                locale={locale}
                clip={clip}
                kfProp="maskRotation"
                localTimeSec={localTimeSec}
                onChange={(v) => setProp("maskRotation", v)}
                onUpdateClip={onUpdateClip}
              />
              <ScrubSlider
                label={tEditor("editor.inspector.maskFeather", undefined, locale)}
                value={
                  !hasAnyKeyframe(clip, "maskFeather") && typeof activeMask?.feather === "number"
                    ? activeMask.feather
                    : evaluated.maskFeather
                }
                min={0}
                max={100}
                step={1}
                testId="inspector-mask-feather"
                locale={locale}
                clip={clip}
                kfProp="maskFeather"
                localTimeSec={localTimeSec}
                onChange={(v) => setProp("maskFeather", v)}
                onUpdateClip={onUpdateClip}
              />
              <ScrubSlider
                label={tEditor("editor.inspector.maskRoundness", undefined, locale)}
                value={
                  !hasAnyKeyframe(clip, "maskRoundness") && typeof activeMask?.roundCorners === "number"
                    ? activeMask.roundCorners
                    : evaluated.maskRoundness
                }
                min={0}
                max={100}
                step={1}
                testId="inspector-mask-roundness"
                locale={locale}
                clip={clip}
                kfProp="maskRoundness"
                localTimeSec={localTimeSec}
                onChange={(v) => setProp("maskRoundness", v)}
                onUpdateClip={onUpdateClip}
              />
              <ScrubSlider
                label={tEditor("editor.inspector.maskExpansion", undefined, locale)}
                value={typeof activeMask?.expansion === "number" ? activeMask.expansion : 0}
                min={-50}
                max={50}
                step={1}
                testId="inspector-mask-expansion"
                locale={locale}
                onChange={(v) => updateActiveMaskField({ expansion: v })}
              />
            </div>
          )}
        </>
      ) : null}

      {tab === "audio" ? (
        <AudioControlsSection
          clip={clip}
          evaluated={evaluated}
          localTimeSec={localTimeSec}
          locale={locale}
          testId="inspector-audio-panel"
          onUpdateClip={onUpdateClip}
        />
      ) : null}

      {tab === "speed" ? (
        <SpeedControlsSection
          clip={clip}
          evaluated={evaluated}
          localTimeSec={localTimeSec}
          locale={locale}
          testId="inspector-speed-panel"
          onUpdateClip={onUpdateClip}
        />
      ) : null}

      {tab === "animation" ? (
        <AnimationControlsSection
          clip={clip}
          locale={locale}
          testId="inspector-animation-panel"
          onApply={(updater) => clipId && onUpdateClip(clipId, updater)}
        />
      ) : null}

      {tab === "adjust" ? (
        <div className="ei-section" data-testid="inspector-adjust-panel">
          <ScrubSlider
            label={tEditor("editor.inspector.temp", undefined, locale)}
            value={evaluated.temp}
            min={-50}
            max={50}
            step={1}
            testId="inspector-adjust-temp"
            locale={locale}
            clip={clip}
            kfProp="temp"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("temp", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.tint", undefined, locale)}
            value={evaluated.tint}
            min={-50}
            max={50}
            step={1}
            testId="inspector-adjust-tint"
            locale={locale}
            clip={clip}
            kfProp="tint"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("tint", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.saturation", undefined, locale)}
            value={evaluated.saturation}
            min={-50}
            max={50}
            step={1}
            testId="inspector-adjust-saturation"
            locale={locale}
            clip={clip}
            kfProp="saturation"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("saturation", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.exposure", undefined, locale)}
            value={evaluated.exposure}
            min={-50}
            max={50}
            step={1}
            testId="inspector-adjust-exposure"
            locale={locale}
            clip={clip}
            kfProp="exposure"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("exposure", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.contrast", undefined, locale)}
            value={evaluated.contrast}
            min={-50}
            max={50}
            step={1}
            testId="inspector-adjust-contrast"
            locale={locale}
            clip={clip}
            kfProp="contrast"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("contrast", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.highlights", undefined, locale)}
            value={evaluated.highlights}
            min={-50}
            max={50}
            step={1}
            testId="inspector-adjust-highlights"
            locale={locale}
            clip={clip}
            kfProp="highlights"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("highlights", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.shadows", undefined, locale)}
            value={evaluated.shadows}
            min={-50}
            max={50}
            step={1}
            testId="inspector-adjust-shadows"
            locale={locale}
            clip={clip}
            kfProp="shadows"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("shadows", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.whites", undefined, locale)}
            value={typeof (clip as Record<string, unknown>).whites === "number" ? Number((clip as Record<string, unknown>).whites) : 0}
            min={-50}
            max={50}
            step={1}
            testId="inspector-adjust-whites"
            locale={locale}
            onChange={(v) => onUpdateClip(clipId, (prev) => ({ ...prev, whites: v }))}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.blacks", undefined, locale)}
            value={typeof (clip as Record<string, unknown>).blacks === "number" ? Number((clip as Record<string, unknown>).blacks) : 0}
            min={-50}
            max={50}
            step={1}
            testId="inspector-adjust-blacks"
            locale={locale}
            onChange={(v) => onUpdateClip(clipId, (prev) => ({ ...prev, blacks: v }))}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.brilliance", undefined, locale)}
            value={typeof (clip as Record<string, unknown>).brilliance === "number" ? Number((clip as Record<string, unknown>).brilliance) : 0}
            min={-50}
            max={50}
            step={1}
            testId="inspector-adjust-brilliance"
            locale={locale}
            onChange={(v) => onUpdateClip(clipId, (prev) => ({ ...prev, brilliance: v }))}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.sharpness", undefined, locale)}
            value={evaluated.sharpness}
            min={0}
            max={100}
            step={1}
            testId="inspector-adjust-sharpness"
            locale={locale}
            clip={clip}
            kfProp="sharpness"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("sharpness", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.clarity", undefined, locale)}
            value={typeof (clip as Record<string, unknown>).clarity === "number" ? Number((clip as Record<string, unknown>).clarity) : 0}
            min={-50}
            max={50}
            step={1}
            testId="inspector-adjust-clarity"
            locale={locale}
            onChange={(v) => onUpdateClip(clipId, (prev) => ({ ...prev, clarity: v }))}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.brightness", undefined, locale)}
            value={evaluated.brightness}
            min={-50}
            max={50}
            step={1}
            testId="inspector-adjust-brightness"
            locale={locale}
            clip={clip}
            kfProp="brightness"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("brightness", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.vignette", undefined, locale)}
            value={evaluated.vignette}
            min={0}
            max={100}
            step={1}
            testId="inspector-adjust-vignette"
            locale={locale}
            clip={clip}
            kfProp="vignette"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("vignette", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.fade", undefined, locale)}
            value={evaluated.fade}
            min={0}
            max={100}
            step={1}
            testId="inspector-adjust-fade"
            locale={locale}
            clip={clip}
            kfProp="fade"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("fade", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.grain", undefined, locale)}
            value={evaluated.grain}
            min={0}
            max={100}
            step={1}
            testId="inspector-adjust-grain"
            locale={locale}
            clip={clip}
            kfProp="grain"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("grain", v)}
            onUpdateClip={onUpdateClip}
          />
        </div>
      ) : null}
    </div>
  );
}
