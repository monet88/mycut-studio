import { useEffect, useRef } from "react";
import type { KeyframeNumericProperty } from "../../../../../shared/contracts/domain/keyframe-eval";
import type { OverlayClip } from "../../../../../shared/contracts/domain/project";
import type { Locale } from "../../../i18n";
import { tEditor } from "../../../i18n/namespaces/editor";
import { editorStore } from "../editorStore";
import {
  findAdjacentKeyframe,
  hasAnyKeyframe,
  hasKeyframeAt,
  toggleKeyframeAt,
} from "./keyframeHelpers";

export interface KeyframeDiamondProps {
  clip: OverlayClip;
  prop: KeyframeNumericProperty;
  localTimeSec: number;
  currentValue: number;
  locale: Locale;
  onUpdateClip: (clipId: string, updater: (prev: OverlayClip) => OverlayClip) => void;
}

export function KeyframeDiamond({
  clip,
  prop,
  localTimeSec,
  currentValue,
  locale,
  onUpdateClip,
}: KeyframeDiamondProps) {
  const atPlayhead = hasKeyframeAt(clip, prop, localTimeSec);
  const anyKf = hasAnyKeyframe(clip, prop);
  const prevTime = findAdjacentKeyframe(clip, prop, localTimeSec, "prev");
  const nextTime = findAdjacentKeyframe(clip, prop, localTimeSec, "next");

  return (
    <span className="ei-kf-group">
      {anyKf ? (
        <button
          type="button"
          className="ei-kf-nav"
          data-testid={`kf-prev-${prop}`}
          aria-label={tEditor("editor.inspector.kfPrev", undefined, locale)}
          disabled={prevTime === null}
          onClick={() => {
            if (prevTime !== null) {
              editorStore.setState((prev) => ({ ...prev, playheadSec: prevTime, isPlaying: false }));
            }
          }}
        >
          {"<"}
        </button>
      ) : null}
      <button
        type="button"
        className={`ei-kf-diamond${atPlayhead ? " ei-kf-active" : anyKf ? " ei-kf-lit" : ""}`}
        data-testid={`kf-toggle-${prop}`}
        aria-label={tEditor("editor.inspector.kfToggle", undefined, locale)}
        aria-pressed={atPlayhead}
        onClick={() => {
          if (!clip.id) return;
          onUpdateClip(clip.id, (prev) => ({
            ...prev,
            keyframes: toggleKeyframeAt(prev, prop, localTimeSec, currentValue),
          }));
        }}
      >
        {atPlayhead ? "\u25C6" : "\u25C7"}
      </button>
      {anyKf ? (
        <button
          type="button"
          className="ei-kf-nav"
          data-testid={`kf-next-${prop}`}
          aria-label={tEditor("editor.inspector.kfNext", undefined, locale)}
          disabled={nextTime === null}
          onClick={() => {
            if (nextTime !== null) {
              editorStore.setState((prev) => ({ ...prev, playheadSec: nextTime, isPlaying: false }));
            }
          }}
        >
          {">"}
        </button>
      ) : null}
    </span>
  );
}

export interface ScrubSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  testId?: string;
  locale: Locale;
  clip?: OverlayClip;
  kfProp?: KeyframeNumericProperty;
  localTimeSec?: number;
  onChange: (next: number) => void;
  onUpdateClip?: (clipId: string, updater: (prev: OverlayClip) => OverlayClip) => void;
}

export function ScrubSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  testId,
  locale,
  clip,
  kfProp,
  localTimeSec = 0,
  onChange,
  onUpdateClip,
}: ScrubSliderProps) {
  const safeVal = Number.isFinite(value) ? value : min;
  const isTxOpenRef = useRef(false);

  useEffect(() => {
    return () => {
      if (isTxOpenRef.current) {
        isTxOpenRef.current = false;
        editorStore.abortTransaction();
      }
    };
  }, []);

  const startTransaction = () => {
    if (isTxOpenRef.current) return;
    isTxOpenRef.current = true;
    editorStore.beginTransaction(`inspector-${kfProp ?? label}`);
  };
  const endTransaction = () => {
    if (!isTxOpenRef.current) return;
    isTxOpenRef.current = false;
    editorStore.commitTransaction();
  };
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && isTxOpenRef.current) {
      isTxOpenRef.current = false;
      editorStore.abortTransaction();
    }
  };

  return (
    <div className="ei-field-row">
      <div className="ei-field-header">
        <span className="ei-field-label">{label}</span>
        <div className="ei-field-actions">
          <span className="ei-field-value">
            {`${Math.round(safeVal * 100) / 100}${unit}`}
          </span>
          {clip && kfProp && onUpdateClip ? (
            <KeyframeDiamond
              clip={clip}
              prop={kfProp}
              localTimeSec={localTimeSec}
              currentValue={safeVal}
              locale={locale}
              onUpdateClip={onUpdateClip}
            />
          ) : null}
        </div>
      </div>
      <div className="ei-slider-row">
        <input
          type="range"
          className="ei-range"
          aria-label={label}
          data-testid={testId}
          min={min}
          max={max}
          step={step}
          value={safeVal}
          onPointerDown={startTransaction}
          onPointerUp={endTransaction}
          onPointerCancel={endTransaction}
          onBlur={endTransaction}
          onKeyDown={handleKeyDown}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <input
          type="number"
          className="ei-num-input"
          aria-label={label}
          data-testid={testId ? `${testId}-num` : undefined}
          min={min}
          max={max}
          step={step}
          value={Math.round(safeVal * 100) / 100}
          onFocus={startTransaction}
          onBlur={endTransaction}
          onKeyDown={handleKeyDown}
          onChange={(e) => {
            if (e.target.value.trim() === "") return;
            const parsed = Number(e.target.value);
            if (Number.isFinite(parsed)) {
              onChange(Math.max(min, Math.min(max, parsed)));
            }
          }}
        />
      </div>
    </div>
  );
}
