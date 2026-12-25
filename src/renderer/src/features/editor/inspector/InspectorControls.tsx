import { useEffect, useRef, useState, type ReactNode } from "react";
import type {
  EvaluatedClipProperties,
  KeyframeNumericProperty,
} from "../../../../../shared/contracts/domain/keyframe-eval";
import type { OverlayClip } from "../../../../../shared/contracts/domain/project";
import animComboPreview from "../../../assets/animation-previews/combo.jpg";
import animInPreview from "../../../assets/animation-previews/in.jpg";
import animOutPreview from "../../../assets/animation-previews/out.jpg";
import type { Locale } from "../../../i18n";
import { tEditor } from "../../../i18n/namespaces/editor";
import { editorStore } from "../editorStore";
import {
  ANIMATION_COMBO_PRESETS,
  ANIMATION_IN_PRESETS,
  ANIMATION_OUT_PRESETS,
  applyNumericPropertyChange,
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

export interface CollapsibleSectionProps {
  title: string;
  collapseTestId?: string;
  resetTestId?: string;
  locale: Locale;
  defaultOpen?: boolean;
  onReset?: () => void;
  headerRight?: ReactNode;
  children: ReactNode;
}

export function CollapsibleSection({
  title,
  collapseTestId,
  resetTestId,
  locale,
  defaultOpen = true,
  onReset,
  headerRight,
  children,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="ei-section">
      <div className="ei-section-header">
        <button
          type="button"
          className="ei-section-toggle"
          data-testid={collapseTestId}
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
        >
          <span>{title}</span>
          <span className="ei-section-chevron">{open ? "▲" : "▼"}</span>
        </button>
        <div className="ei-field-actions">
          {onReset ? (
            <button
              type="button"
              className="ei-icon-btn"
              data-testid={resetTestId}
              title={tEditor("editor.inspector.resetSection", undefined, locale)}
              aria-label={tEditor("editor.inspector.resetSection", undefined, locale)}
              onClick={onReset}
            >
              {"↺"}
            </button>
          ) : null}
          {headerRight}
        </div>
      </div>
      {open ? <div className="ei-section-body">{children}</div> : null}
    </div>
  );
}

export interface RotationDialProps {
  angle: number;
  locale: Locale;
  onChange: (nextAngle: number) => void;
}

export function RotationDial({ angle, locale, onChange }: RotationDialProps) {
  const dialRef = useRef<HTMLButtonElement | null>(null);
  const draggedRef = useRef(false);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = dialRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const deg = Math.round((Math.atan2(clientX - cx, -(clientY - cy)) * 180) / Math.PI);
    onChange(deg);
  };

  return (
    <button
      ref={dialRef}
      type="button"
      className="ei-rotate-dial"
      data-testid="inspector-rotate-dial"
      title={tEditor("editor.inspector.rotateDial", undefined, locale)}
      aria-label={tEditor("editor.inspector.rotateDial", undefined, locale)}
      onPointerDown={(e) => {
        draggedRef.current = false;
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (e.buttons !== 1) return;
        draggedRef.current = true;
        updateFromPointer(e.clientX, e.clientY);
      }}
      onClick={() => {
        if (draggedRef.current) {
          draggedRef.current = false;
          return;
        }
        onChange((Math.round(angle) + 45) % 360);
      }}
    >
      <span className="ei-rotate-dial-needle" style={{ transform: `rotate(${angle}deg)` }} />
      <span className="ei-rotate-dial-dot" />
    </button>
  );
}

export interface AlignmentBarProps {
  locale: Locale;
  onAlign: (patch: { positionX?: number; positionY?: number; scale?: number; rotate?: number }) => void;
}

export function AlignmentBar({ locale, onAlign }: AlignmentBarProps) {
  const items = [
    {
      id: "left",
      testId: "inspector-align-left",
      labelKey: "editor.inspector.alignLeft" as const,
      patch: { positionX: -25 },
      svg: (
        <>
          <rect x="2" y="2" width="1.5" height="12" rx="0.4" />
          <rect x="5" y="4" width="9" height="2.4" rx="0.5" />
          <rect x="5" y="9.2" width="5.5" height="2.4" rx="0.5" />
        </>
      ),
    },
    {
      id: "center-h",
      testId: "inspector-align-center-h",
      labelKey: "editor.inspector.alignCenterH" as const,
      patch: { positionX: 0 },
      svg: (
        <>
          <rect x="7.25" y="2" width="1.5" height="12" rx="0.4" />
          <rect x="3" y="4" width="10" height="2.4" rx="0.5" />
          <rect x="4.75" y="9.2" width="6.5" height="2.4" rx="0.5" />
        </>
      ),
    },
    {
      id: "right",
      testId: "inspector-align-right",
      labelKey: "editor.inspector.alignRight" as const,
      patch: { positionX: 25 },
      svg: (
        <>
          <rect x="12.5" y="2" width="1.5" height="12" rx="0.4" />
          <rect x="2" y="4" width="9" height="2.4" rx="0.5" />
          <rect x="5.5" y="9.2" width="5.5" height="2.4" rx="0.5" />
        </>
      ),
    },
    {
      id: "top",
      testId: "inspector-align-top",
      labelKey: "editor.inspector.alignTop" as const,
      patch: { positionY: -25 },
      svg: (
        <>
          <rect x="2" y="2" width="12" height="1.5" rx="0.4" />
          <rect x="4" y="5" width="2.4" height="9" rx="0.5" />
          <rect x="9.2" y="5" width="2.4" height="5.5" rx="0.5" />
        </>
      ),
    },
    {
      id: "center-v",
      testId: "inspector-align-center-v",
      labelKey: "editor.inspector.alignCenterV" as const,
      patch: { positionY: 0 },
      svg: (
        <>
          <rect x="2" y="7.25" width="12" height="1.5" rx="0.4" />
          <rect x="4" y="3" width="2.4" height="10" rx="0.5" />
          <rect x="9.2" y="4.75" width="2.4" height="6.5" rx="0.5" />
        </>
      ),
    },
    {
      id: "bottom",
      testId: "inspector-align-bottom",
      labelKey: "editor.inspector.alignBottom" as const,
      patch: { positionY: 25 },
      svg: (
        <>
          <rect x="2" y="12.5" width="12" height="1.5" rx="0.4" />
          <rect x="4" y="2" width="2.4" height="9" rx="0.5" />
          <rect x="9.2" y="5.5" width="2.4" height="5.5" rx="0.5" />
        </>
      ),
    },
    {
      id: "center-both",
      testId: "inspector-align-center-both",
      labelKey: "editor.inspector.alignCenterBoth" as const,
      patch: { positionX: 0, positionY: 0 },
      svg: (
        <>
          <rect x="7.25" y="2" width="1.5" height="12" rx="0.4" />
          <rect x="2" y="7.25" width="12" height="1.5" rx="0.4" />
        </>
      ),
    },
    {
      id: "reset",
      testId: "inspector-align-reset",
      labelKey: "editor.inspector.alignReset" as const,
      patch: { scale: 100, positionX: 0, positionY: 0, rotate: 0 },
      svg: (
        <path
          d="M4.5 7.5a3.5 3.5 0 1 1 1 2.45M4.5 4.5v3h3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ),
    },
  ];

  return (
    <div className="ei-align-bar" data-testid="inspector-align-bar">
      {items.map((item) => {
        const label = tEditor(item.labelKey, undefined, locale);
        return (
          <button
            key={item.id}
            type="button"
            className="ei-align-btn"
            data-testid={item.testId}
            title={label}
            aria-label={label}
            onClick={() => onAlign(item.patch)}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              {item.svg}
            </svg>
          </button>
        );
      })}
    </div>
  );
}

export interface AudioSectionProps {
  clip: OverlayClip;
  evaluated: EvaluatedClipProperties;
  localTimeSec: number;
  locale: Locale;
  testId?: string;
  onUpdateClip: (clipId: string, updater: (prev: OverlayClip) => OverlayClip) => void;
}

export function AudioControlsSection({
  clip,
  evaluated,
  localTimeSec,
  locale,
  testId,
  onUpdateClip,
}: AudioSectionProps) {
  const clipId = clip.id ?? "";
  const setProp = (prop: KeyframeNumericProperty, val: number) => {
    if (!clipId) return;
    onUpdateClip(clipId, (prev) => applyNumericPropertyChange(prev, prop, val, localTimeSec));
  };
  const denoiseEnabled = Boolean((clip as Record<string, unknown>).denoiseEnabled);

  return (
    <div className="ei-section" data-testid={testId}>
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
      <div className="ei-row-inline">
        <span className="ei-field-label">{tEditor("editor.inspector.denoise", undefined, locale)}</span>
        <button
          type="button"
          role="switch"
          aria-checked={denoiseEnabled}
          aria-label={tEditor("editor.inspector.denoise", undefined, locale)}
          data-testid="inspector-denoise"
          className={`ei-switch${denoiseEnabled ? " ei-switch-on" : ""}`}
          onClick={() =>
            clipId &&
            onUpdateClip(clipId, (prev) => ({
              ...prev,
              denoiseEnabled: !(prev as Record<string, unknown>).denoiseEnabled,
            }))
          }
        >
          <span className="ei-switch-thumb" />
        </button>
      </div>
    </div>
  );
}

export function SpeedControlsSection({
  clip,
  evaluated,
  localTimeSec,
  locale,
  testId,
  onUpdateClip,
}: AudioSectionProps) {
  const clipId = clip.id ?? "";
  const setProp = (prop: KeyframeNumericProperty, val: number) => {
    if (!clipId) return;
    onUpdateClip(clipId, (prev) => applyNumericPropertyChange(prev, prop, val, localTimeSec));
  };
  const safeSpeed = Math.max(0.1, Number.isFinite(evaluated.speed) ? evaluated.speed : 1);
  const liveDurationSec = (clip.duration ?? 0) / safeSpeed;

  return (
    <div className="ei-section" data-testid={testId}>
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
        <span className="ei-kv-val" data-testid="inspector-duration">
          {`${liveDurationSec.toFixed(2)}s`}
        </span>
      </div>
    </div>
  );
}

export interface AnimationSectionProps {
  clip: OverlayClip;
  locale: Locale;
  testId?: string;
  onApply: (updater: (prev: OverlayClip) => OverlayClip) => void;
}

export function AnimationControlsSection({ clip, locale, testId, onApply }: AnimationSectionProps) {
  const animIn = (clip.animationIn ?? {}) as { id?: string; duration?: number };
  const animOut = (clip.animationOut ?? {}) as { id?: string; duration?: number };
  const animCombo = (clip.animationCombo ?? {}) as { id?: string; duration?: number };

  const groups = [
    ["animationIn", "editor.inspector.animIn", ANIMATION_IN_PRESETS, animIn, animInPreview],
    ["animationOut", "editor.inspector.animOut", ANIMATION_OUT_PRESETS, animOut, animOutPreview],
    ["animationCombo", "editor.inspector.animCombo", ANIMATION_COMBO_PRESETS, animCombo, animComboPreview],
  ] as const;

  return (
    <div className="ei-section" data-testid={testId}>
      {groups.map(([field, labelKey, presets, current, previewSrc]) => (
        <div key={field} className="ei-anim-card">
          <div className="ei-row-inline">
            <div className="ei-anim-label-group">
              <img
                src={previewSrc}
                alt={tEditor(labelKey, undefined, locale)}
                className="ei-anim-thumb"
                data-testid={`inspector-anim-preview-${field}`}
              />
              <span className="ei-field-label">{tEditor(labelKey, undefined, locale)}</span>
            </div>
            <select
              className="ei-select"
              data-testid={`inspector-${field}-select`}
              aria-label={tEditor(labelKey, undefined, locale)}
              value={current.id || "none"}
              onChange={(e) =>
                onApply((prev) => ({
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
          <ScrubSlider
            label={tEditor("editor.inspector.animDuration", undefined, locale)}
            value={current.duration ?? 0.5}
            min={0.1}
            max={5}
            step={0.1}
            unit="s"
            testId={`inspector-${field}-dur`}
            locale={locale}
            onChange={(v) =>
              onApply((prev) => ({
                ...prev,
                [field]: { id: current.id || "none", duration: v },
              }))
            }
          />
        </div>
      ))}
    </div>
  );
}
