import { useEffect, useState } from "react";
import { ModalDialog } from "../../components/ModalDialog";
import { t, type Locale, type TranslationKey } from "../../i18n";
import {
  applyCropAspectRatio,
  CROP_ASPECT_PRESETS,
  clampCropRect,
  DEFAULT_CROP_RECT,
  normalizeCropRotation,
  resetCropState,
  type CropAspectPreset,
  type CropRect,
} from "./cropMath";
import { isSafePreviewSrc } from "./helpers";
import "./editor-modals.css";

export interface CropApplyResult {
  rect: CropRect;
  rotation: number;
  aspect: CropAspectPreset;
}

export interface CropModalProps {
  isOpen?: boolean;
  isTopmost?: boolean;
  locale: Locale;
  initialRect?: CropRect;
  initialRotation?: number;
  initialAspect?: CropAspectPreset;
  mediaAspect?: number;
  previewUrl?: string | null;
  onApply: (result: CropApplyResult) => void;
  onCancel: () => void;
  onClose?: () => void;
}

const PRESET_LABEL_KEYS: Record<CropAspectPreset, TranslationKey> = {
  free: "editorModals.crop.presetFree",
  "16:9": "editorModals.crop.preset16x9",
  "9:16": "editorModals.crop.preset9x16",
  "1:1": "editorModals.crop.preset1x1",
  "4:3": "editorModals.crop.preset4x3",
  "4:5": "editorModals.crop.preset4x5",
};

interface RawCropDraft {
  x: string;
  y: string;
  width: string;
  height: string;
  rotation: string;
}

function toRawDraft(rect: CropRect, rotation: number): RawCropDraft {
  return {
    x: String(rect.x),
    y: String(rect.y),
    width: String(rect.width),
    height: String(rect.height),
    rotation: String(rotation),
  };
}

function parseRawNumber(raw: string, fallback: number): number {
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  const parsed = Number.parseFloat(trimmed);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function CropModal({
  isOpen = true,
  isTopmost = true,
  locale,
  initialRect = DEFAULT_CROP_RECT,
  initialRotation = 0,
  initialAspect = "free",
  mediaAspect = 16 / 9,
  previewUrl,
  onApply,
  onCancel,
  onClose,
}: CropModalProps) {
  const clampedInitial = clampCropRect(initialRect);
  const normalizedInitialRot = normalizeCropRotation(initialRotation);

  const [rect, setRect] = useState<CropRect>(clampedInitial);
  const [rotation, setRotation] = useState<number>(normalizedInitialRot);
  const [aspect, setAspect] = useState<CropAspectPreset>(initialAspect);
  const [draft, setDraft] = useState<RawCropDraft>(() =>
    toRawDraft(clampedInitial, normalizedInitialRot),
  );

  useEffect(() => {
    if (!isOpen) return;
    const nextRect = clampCropRect(initialRect);
    const nextRot = normalizeCropRotation(initialRotation);
    setRect(nextRect);
    setRotation(nextRot);
    setAspect(initialAspect);
    setDraft(toRawDraft(nextRect, nextRot));
  }, [
    isOpen,
    initialRect.x,
    initialRect.y,
    initialRect.width,
    initialRect.height,
    initialRotation,
    initialAspect,
  ]);

  if (!isOpen) return null;

  const commitDraft = (nextDraft: RawCropDraft = draft): { rect: CropRect; rotation: number } => {
    const nextRect = clampCropRect({
      x: parseRawNumber(nextDraft.x, rect.x),
      y: parseRawNumber(nextDraft.y, rect.y),
      width: parseRawNumber(nextDraft.width, rect.width),
      height: parseRawNumber(nextDraft.height, rect.height),
    });
    const nextRot = normalizeCropRotation(parseRawNumber(nextDraft.rotation, rotation));
    setRect(nextRect);
    setRotation(nextRot);
    setDraft(toRawDraft(nextRect, nextRot));
    return { rect: nextRect, rotation: nextRot };
  };

  const handleFieldBlur = (field: keyof RawCropDraft) => {
    if (field === "rotation") {
      const nextRot = normalizeCropRotation(parseRawNumber(draft.rotation, rotation));
      setRotation(nextRot);
      setDraft((prev) => ({ ...prev, rotation: String(nextRot) }));
      return;
    }
    const nextRect = clampCropRect({
      x: parseRawNumber(draft.x, rect.x),
      y: parseRawNumber(draft.y, rect.y),
      width: parseRawNumber(draft.width, rect.width),
      height: parseRawNumber(draft.height, rect.height),
    });
    setRect(nextRect);
    setDraft((prev) => ({
      ...prev,
      x: field === "x" || field === "width" ? String(nextRect.x) : prev.x,
      y: field === "y" || field === "height" ? String(nextRect.y) : prev.y,
      width: field === "width" ? String(nextRect.width) : prev.width,
      height: field === "height" ? String(nextRect.height) : prev.height,
    }));
  };

  const handleSelectPreset = (preset: CropAspectPreset) => {
    const current = commitDraft();
    const nextRect = applyCropAspectRatio(current.rect, preset, mediaAspect);
    setAspect(preset);
    setRect(nextRect);
    setDraft((prev) => ({
      ...prev,
      x: String(nextRect.x),
      y: String(nextRect.y),
      width: String(nextRect.width),
      height: String(nextRect.height),
    }));
  };

  const handleReset = () => {
    const fresh = resetCropState();
    setRect(fresh.rect);
    setRotation(fresh.rotation);
    setAspect(fresh.aspect);
    setDraft(toRawDraft(fresh.rect, fresh.rotation));
  };

  const handleApply = () => {
    const committed = commitDraft();
    onApply({ rect: committed.rect, rotation: committed.rotation, aspect });
  };

  const handleDismiss = () => {
    if (onClose) onClose();
    else onCancel();
  };

  const previewSrc = isSafePreviewSrc(previewUrl) ? previewUrl : null;
  const overlayStyle = {
    left: `${rect.x * 100}%`,
    top: `${rect.y * 100}%`,
    width: `${rect.width * 100}%`,
    height: `${rect.height * 100}%`,
    transform: `rotate(${rotation}deg)`,
  };

  return (
    <ModalDialog
      id="crop-modal"
      title={t("editorModals.crop.title", undefined, locale)}
      locale={locale}
      onClose={handleDismiss}
      maxWidth={560}
      isTopmost={isTopmost}
    >
      <div className="em-stack">
        <div className="em-preview-box">
          {previewSrc ? (
            <img
              src={previewSrc}
              alt={t("editorModals.crop.previewAlt", undefined, locale)}
              className="em-preview-img"
            />
          ) : (
            <span className="muted-text">{t("editorModals.crop.previewEmpty", undefined, locale)}</span>
          )}
          <div className="em-crop-overlay" style={overlayStyle} aria-hidden="true" />
        </div>

        <div className="form-field">
          <span className="form-label">{t("editorModals.crop.presetsLabel", undefined, locale)}</span>
          <div className="em-preset-row">
            {CROP_ASPECT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`em-preset-btn${aspect === preset ? " em-preset-btn-active" : ""}`}
                aria-pressed={aspect === preset}
                data-testid={`crop-preset-${preset}`}
                onClick={() => handleSelectPreset(preset)}
              >
                {t(PRESET_LABEL_KEYS[preset], undefined, locale)}
              </button>
            ))}
          </div>
        </div>

        <div className="em-grid-2">
          <label className="form-field">
            <span className="form-label">{t("editorModals.crop.xLabel", undefined, locale)}</span>
            <input
              type="number"
              step="0.01"
              className="form-input"
              data-testid="crop-input-x"
              value={draft.x}
              onChange={(e) => setDraft((prev) => ({ ...prev, x: e.target.value }))}
              onBlur={() => handleFieldBlur("x")}
            />
          </label>
          <label className="form-field">
            <span className="form-label">{t("editorModals.crop.yLabel", undefined, locale)}</span>
            <input
              type="number"
              step="0.01"
              className="form-input"
              data-testid="crop-input-y"
              value={draft.y}
              onChange={(e) => setDraft((prev) => ({ ...prev, y: e.target.value }))}
              onBlur={() => handleFieldBlur("y")}
            />
          </label>
          <label className="form-field">
            <span className="form-label">{t("editorModals.crop.widthLabel", undefined, locale)}</span>
            <input
              type="number"
              step="0.01"
              className="form-input"
              data-testid="crop-input-width"
              value={draft.width}
              onChange={(e) => {
                setAspect("free");
                setDraft((prev) => ({ ...prev, width: e.target.value }));
              }}
              onBlur={() => handleFieldBlur("width")}
            />
          </label>
          <label className="form-field">
            <span className="form-label">{t("editorModals.crop.heightLabel", undefined, locale)}</span>
            <input
              type="number"
              step="0.01"
              className="form-input"
              data-testid="crop-input-height"
              value={draft.height}
              onChange={(e) => {
                setAspect("free");
                setDraft((prev) => ({ ...prev, height: e.target.value }));
              }}
              onBlur={() => handleFieldBlur("height")}
            />
          </label>
        </div>

        <div className="form-field">
          <label htmlFor="crop-rotation-input" className="form-label">
            {t("editorModals.crop.rotationLabel", undefined, locale)}
          </label>
          <div className="em-path-row">
            <input
              type="range"
              min={-180}
              max={180}
              step={1}
              className="em-range"
              aria-label={t("editorModals.crop.rotationSliderAria", undefined, locale)}
              value={rotation}
              onChange={(e) => {
                const next = normalizeCropRotation(Number.parseFloat(e.target.value));
                setRotation(next);
                setDraft((prev) => ({ ...prev, rotation: String(next) }));
              }}
            />
            <input
              id="crop-rotation-input"
              type="number"
              step="1"
              className="form-input"
              style={{ maxWidth: 96 }}
              data-testid="crop-input-rotation"
              value={draft.rotation}
              onChange={(e) => setDraft((prev) => ({ ...prev, rotation: e.target.value }))}
              onBlur={() => handleFieldBlur("rotation")}
            />
          </div>
        </div>

        <div className="em-footer">
          <button
            type="button"
            className="btn-secondary"
            data-testid="crop-reset"
            onClick={handleReset}
          >
            {t("editorModals.common.reset", undefined, locale)}
          </button>
          <div className="em-footer-end">
            <button
              type="button"
              className="btn-secondary"
              data-testid="crop-cancel"
              onClick={onCancel}
            >
              {t("editorModals.common.cancel", undefined, locale)}
            </button>
            <button
              type="button"
              className="btn-primary"
              data-testid="crop-apply"
              onClick={handleApply}
            >
              {t("editorModals.common.apply", undefined, locale)}
            </button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
