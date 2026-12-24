import { useState } from "react";
import type {
  EvaluatedClipProperties,
  KeyframeNumericProperty,
} from "../../../../../shared/contracts/domain/keyframe-eval";
import type { OverlayClip } from "../../../../../shared/contracts/domain/project";
import type { Locale } from "../../../i18n";
import { tEditor } from "../../../i18n/namespaces/editor";
import { CURATED_TRANSITIONS } from "../player/transitions";
import { ScrubSlider } from "./InspectorControls";
import {
  ANIMATION_COMBO_PRESETS,
  ANIMATION_IN_PRESETS,
  ANIMATION_OUT_PRESETS,
  applyNumericPropertyChange,
} from "./keyframeHelpers";

export interface ContextPanelProps {
  clip: OverlayClip;
  evaluated: EvaluatedClipProperties;
  localTimeSec: number;
  locale: Locale;
  onUpdateClip: (clipId: string, updater: (prev: OverlayClip) => OverlayClip) => void;
}

export function AudioInspectorPanel({
  clip,
  evaluated,
  localTimeSec,
  locale,
  onUpdateClip,
}: ContextPanelProps) {
  const [tab, setTab] = useState<"audio" | "speed">("audio");
  const clipId = clip.id ?? "";
  const setProp = (prop: KeyframeNumericProperty, val: number) => {
    if (!clipId) return;
    onUpdateClip(clipId, (prev) => applyNumericPropertyChange(prev, prop, val, localTimeSec));
  };

  return (
    <div className="ei-root" data-testid="inspector-audio">
      <div className="ei-header">
        <h2 className="ei-title">{clip.name || tEditor("editor.inspector.tab.audio", undefined, locale)}</h2>
      </div>
      <div className="ei-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "audio"}
          data-testid="inspector-tab-audio"
          className={`ei-tab-btn${tab === "audio" ? " ei-active" : ""}`}
          onClick={() => setTab("audio")}
        >
          {tEditor("editor.inspector.tab.audio", undefined, locale)}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "speed"}
          data-testid="inspector-tab-speed"
          className={`ei-tab-btn${tab === "speed" ? " ei-active" : ""}`}
          onClick={() => setTab("speed")}
        >
          {tEditor("editor.inspector.tab.speed", undefined, locale)}
        </button>
      </div>

      {tab === "audio" ? (
        <div className="ei-section">
          <ScrubSlider
            label={tEditor("editor.inspector.volume", undefined, locale)}
            value={evaluated.volume}
            min={0}
            max={2}
            step={0.05}
            testId="inspector-volume"
            locale={locale}
            clip={clip}
            kfProp="volume"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("volume", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.fadeIn", undefined, locale)}
            value={evaluated.fadeIn}
            min={0}
            max={10}
            step={0.1}
            unit="s"
            testId="inspector-fade-in"
            locale={locale}
            clip={clip}
            kfProp="fadeIn"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("fadeIn", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.fadeOut", undefined, locale)}
            value={evaluated.fadeOut}
            min={0}
            max={10}
            step={0.1}
            unit="s"
            testId="inspector-fade-out"
            locale={locale}
            clip={clip}
            kfProp="fadeOut"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("fadeOut", v)}
            onUpdateClip={onUpdateClip}
          />
        </div>
      ) : (
        <div className="ei-section">
          <ScrubSlider
            label={tEditor("editor.inspector.speedMultiplier", undefined, locale)}
            value={evaluated.speed}
            min={0.1}
            max={10}
            step={0.1}
            unit="x"
            testId="inspector-speed"
            locale={locale}
            clip={clip}
            kfProp="speed"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("speed", v)}
            onUpdateClip={onUpdateClip}
          />
          <div className="ei-kv-item">
            <span className="ei-kv-key">{tEditor("editor.inspector.duration", undefined, locale)}</span>
            <span className="ei-kv-val">{`${Math.round((clip.duration ?? 0) * 100) / 100}s`}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function StickerInspectorPanel({
  clip,
  evaluated,
  localTimeSec,
  locale,
  onUpdateClip,
}: ContextPanelProps) {
  const [tab, setTab] = useState<"basic" | "animation">("basic");
  const clipId = clip.id ?? "";
  const setProp = (prop: KeyframeNumericProperty, val: number) => {
    if (!clipId) return;
    onUpdateClip(clipId, (prev) => applyNumericPropertyChange(prev, prop, val, localTimeSec));
  };
  const animIn = (clip.animationIn ?? {}) as { id?: string; duration?: number };
  const animOut = (clip.animationOut ?? {}) as { id?: string; duration?: number };
  const animCombo = (clip.animationCombo ?? {}) as { id?: string; duration?: number };

  return (
    <div className="ei-root" data-testid="inspector-sticker">
      <div className="ei-header">
        <h2 className="ei-title">{clip.name || clip.stickerId || tEditor("editor.rail.stickers", undefined, locale)}</h2>
      </div>
      <div className="ei-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "basic"}
          className={`ei-tab-btn${tab === "basic" ? " ei-active" : ""}`}
          onClick={() => setTab("basic")}
        >
          {tEditor("editor.inspector.tab.basic", undefined, locale)}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "animation"}
          className={`ei-tab-btn${tab === "animation" ? " ei-active" : ""}`}
          onClick={() => setTab("animation")}
        >
          {tEditor("editor.inspector.tab.animation", undefined, locale)}
        </button>
      </div>

      {tab === "basic" ? (
        <div className="ei-section">
          <ScrubSlider
            label={tEditor("editor.inspector.scale", undefined, locale)}
            value={evaluated.scale}
            min={10}
            max={500}
            step={1}
            unit="%"
            testId="inspector-scale"
            locale={locale}
            clip={clip}
            kfProp="scale"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("scale", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.positionX", undefined, locale)}
            value={evaluated.positionX}
            min={-100}
            max={100}
            step={0.5}
            unit="%"
            testId="inspector-pos-x"
            locale={locale}
            clip={clip}
            kfProp="positionX"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("positionX", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.positionY", undefined, locale)}
            value={evaluated.positionY}
            min={-100}
            max={100}
            step={0.5}
            unit="%"
            testId="inspector-pos-y"
            locale={locale}
            clip={clip}
            kfProp="positionY"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("positionY", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.rotate", undefined, locale)}
            value={evaluated.rotate}
            min={-360}
            max={360}
            step={1}
            unit="°"
            testId="inspector-rotate"
            locale={locale}
            clip={clip}
            kfProp="rotate"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("rotate", v)}
            onUpdateClip={onUpdateClip}
          />
          <ScrubSlider
            label={tEditor("editor.inspector.opacity", undefined, locale)}
            value={evaluated.opacity}
            min={0}
            max={100}
            step={1}
            unit="%"
            testId="inspector-opacity"
            locale={locale}
            clip={clip}
            kfProp="opacity"
            localTimeSec={localTimeSec}
            onChange={(v) => setProp("opacity", v)}
            onUpdateClip={onUpdateClip}
          />
        </div>
      ) : (
        <div className="ei-section">
          {(
            [
              ["animationIn", "editor.inspector.animIn", ANIMATION_IN_PRESETS, animIn],
              ["animationOut", "editor.inspector.animOut", ANIMATION_OUT_PRESETS, animOut],
              ["animationCombo", "editor.inspector.animCombo", ANIMATION_COMBO_PRESETS, animCombo],
            ] as const
          ).map(([field, labelKey, presets, current]) => (
            <div key={field} className="ei-row-inline">
              <span className="ei-field-label">{tEditor(labelKey, undefined, locale)}</span>
              <select
                className="ei-select"
                value={current.id || "none"}
                onChange={(e) =>
                  onUpdateClip(clipId, (prev) => ({
                    ...prev,
                    [field]: { id: e.target.value, duration: current.duration ?? 0.5 },
                  }))
                }
              >
                {presets.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function FilterInspectorPanel({ clip, locale, onUpdateClip }: ContextPanelProps) {
  const clipId = clip.id ?? "";
  const params = (clip.filterParams ?? {}) as { intensity?: number };

  return (
    <div className="ei-root" data-testid="inspector-filter">
      <div className="ei-header">
        <h2 className="ei-title">{clip.name || clip.filterId || tEditor("editor.inspector.filterId", undefined, locale)}</h2>
      </div>
      <div className="ei-section">
        <div className="ei-kv-item">
          <span className="ei-kv-key">{tEditor("editor.inspector.filterId", undefined, locale)}</span>
          <span className="ei-kv-val">{clip.filterId || clip.name || "—"}</span>
        </div>
        <ScrubSlider
          label={tEditor("editor.inspector.intensity", undefined, locale)}
          value={typeof params.intensity === "number" ? params.intensity : 100}
          min={0}
          max={100}
          step={1}
          testId="inspector-filter-intensity"
          locale={locale}
          onChange={(v) =>
            onUpdateClip(clipId, (prev) => ({
              ...prev,
              filterParams: { ...prev.filterParams, intensity: v },
            }))
          }
        />
        <ScrubSlider
          label={tEditor("editor.inspector.duration", undefined, locale)}
          value={clip.duration ?? 3}
          min={0.1}
          max={60}
          step={0.1}
          unit="s"
          testId="inspector-filter-duration"
          locale={locale}
          onChange={(v) => onUpdateClip(clipId, (prev) => ({ ...prev, duration: v }))}
        />
      </div>
    </div>
  );
}

export function EffectInspectorPanel({ clip, locale, onUpdateClip }: ContextPanelProps) {
  const clipId = clip.id ?? "";
  const params = (clip.effectParams ?? {}) as { intensity?: number };

  return (
    <div className="ei-root" data-testid="inspector-effect">
      <div className="ei-header">
        <h2 className="ei-title">{clip.name || clip.effectId || tEditor("editor.inspector.effectId", undefined, locale)}</h2>
      </div>
      <div className="ei-section">
        <div className="ei-kv-item">
          <span className="ei-kv-key">{tEditor("editor.inspector.effectId", undefined, locale)}</span>
          <span className="ei-kv-val">{clip.effectId || clip.name || "—"}</span>
        </div>
        <ScrubSlider
          label={tEditor("editor.inspector.intensity", undefined, locale)}
          value={typeof params.intensity === "number" ? params.intensity : 100}
          min={0}
          max={100}
          step={1}
          testId="inspector-effect-intensity"
          locale={locale}
          onChange={(v) =>
            onUpdateClip(clipId, (prev) => ({
              ...prev,
              effectParams: { ...prev.effectParams, intensity: v },
            }))
          }
        />
        <ScrubSlider
          label={tEditor("editor.inspector.duration", undefined, locale)}
          value={clip.duration ?? 3}
          min={0.1}
          max={60}
          step={0.1}
          unit="s"
          testId="inspector-effect-duration"
          locale={locale}
          onChange={(v) => onUpdateClip(clipId, (prev) => ({ ...prev, duration: v }))}
        />
      </div>
    </div>
  );
}

export function TransitionInspectorPanel({ clip, locale, onUpdateClip }: ContextPanelProps) {
  const clipId = clip.id ?? "";
  const currentId = clip.outTransition?.transitionId || (clip as Record<string, unknown>).transitionId as string || "fade";

  return (
    <div className="ei-root" data-testid="inspector-transition">
      <div className="ei-header">
        <h2 className="ei-title">{clip.name || tEditor("editor.inspector.transitionId", undefined, locale)}</h2>
      </div>
      <div className="ei-section">
        <div className="ei-row-inline">
          <span className="ei-field-label">{tEditor("editor.inspector.transitionId", undefined, locale)}</span>
          <select
            className="ei-select"
            data-testid="inspector-transition-select"
            value={currentId}
            onChange={(e) =>
              onUpdateClip(clipId, (prev) => ({
                ...prev,
                outTransition: { transitionId: e.target.value, duration: prev.duration ?? 1 },
              }))
            }
          >
            {CURATED_TRANSITIONS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <ScrubSlider
          label={tEditor("editor.inspector.duration", undefined, locale)}
          value={clip.duration ?? clip.outTransition?.duration ?? 1}
          min={0.1}
          max={5}
          step={0.1}
          unit="s"
          testId="inspector-transition-duration"
          locale={locale}
          onChange={(v) =>
            onUpdateClip(clipId, (prev) => ({
              ...prev,
              duration: v,
              outTransition: { transitionId: currentId, duration: v },
            }))
          }
        />
      </div>
    </div>
  );
}
