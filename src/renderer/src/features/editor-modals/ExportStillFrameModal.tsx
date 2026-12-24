import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ExportStillFrameRequest,
  ExportStillFrameResponse,
} from "../../../../shared/contracts/http/schemas";
import { apiClient, type ApiClient } from "../../api/client";
import { ModalDialog } from "../../components/ModalDialog";
import { t, type Locale, type TranslationKey } from "../../i18n";
import {
  clampJpegQuality,
  formatErrorText,
  isSafePreviewSrc,
  pickExportFolder,
  validateExportFilename,
  type FilenameValidationError,
} from "./helpers";
import "./editor-modals.css";

export type StillFrameFormat = "PNG" | "JPEG";
export type StillFrameResolution = "720P" | "1080P" | "2K" | "4K";

const RESOLUTION_DIMENSIONS: Record<StillFrameResolution, { width: number; height: number }> = {
  "720P": { width: 1280, height: 720 },
  "1080P": { width: 1920, height: 1080 },
  "2K": { width: 2560, height: 1440 },
  "4K": { width: 3840, height: 2160 },
};

function resolveStillFrameDimensions(
  resolution: StillFrameResolution,
  projectWidth?: number,
  projectHeight?: number,
): { width: number; height: number } {
  const base = RESOLUTION_DIMENSIONS[resolution];
  if (
    typeof projectWidth === "number" &&
    typeof projectHeight === "number" &&
    Number.isFinite(projectWidth) &&
    Number.isFinite(projectHeight) &&
    projectWidth > 0 &&
    projectHeight > 0
  ) {
    const aspect = projectWidth / projectHeight;
    if (aspect >= 1) {
      const height = base.height;
      const width = Math.max(2, Math.round((height * aspect) / 2) * 2);
      return { width, height };
    }
    const width = base.height;
    const height = Math.max(2, Math.round((width / aspect) / 2) * 2);
    return { width, height };
  }
  return base;
}

const FILENAME_ERROR_KEYS: Record<FilenameValidationError, TranslationKey> = {
  empty: "editorModals.common.errorEmptyName",
  invalidChars: "editorModals.common.errorInvalidName",
  reserved: "editorModals.common.errorReservedName",
};

const IMAGE_EXT_RE = /\.(?:png|jpe?g|webp)$/i;
const DATA_IMAGE_URL_RE = /^data:image\/(png|jpe?g|webp);base64,([a-z0-9+/=]+)$/i;
const RAW_BASE64_IMAGE_RE = /^[a-z0-9+/]+={0,2}$/i;

function parseStillFrameSource(source: string): { mime: string; dataUrl: string } | null {
  if (!source) return null;
  const dataMatch = DATA_IMAGE_URL_RE.exec(source);
  if (dataMatch) {
    const sub = dataMatch[1]!.toLowerCase();
    return { mime: sub === "jpg" ? "image/jpeg" : `image/${sub}`, dataUrl: source };
  }
  // Reject URLs/relative paths while still allowing raw JPEG base64 starting with /9j/.
  if (source.startsWith("/") && !source.startsWith("/9j/")) return null;
  if (source.length % 4 === 0 && RAW_BASE64_IMAGE_RE.test(source)) {
    const mime = source.startsWith("/9j/")
      ? "image/jpeg"
      : source.startsWith("UklGR")
        ? "image/webp"
        : "image/png";
    return { mime, dataUrl: `data:${mime};base64,${source}` };
  }
  return null;
}

function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode frame image."));
    img.src = dataUrl;
  });
}

async function transcodeStillFrame(
  dataUrl: string,
  sourceMime: string,
  targetFormat: StillFrameFormat,
  targetWidth: number,
  targetHeight: number,
  quality: number,
): Promise<string> {
  const targetMime = targetFormat === "JPEG" ? "image/jpeg" : "image/png";
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is unavailable to encode still frame.");
  }
  const img = await loadImageElement(dataUrl);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  if (sourceMime === targetMime && srcWidth === targetWidth && srcHeight === targetHeight) {
    return dataUrl;
  }
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  if (targetMime === "image/jpeg") {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
  }
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  return targetMime === "image/jpeg"
    ? canvas.toDataURL("image/jpeg", quality / 100)
    : canvas.toDataURL("image/png");
}

export interface ExportStillFrameModalProps {
  isOpen?: boolean;
  isTopmost?: boolean;
  locale: Locale;
  projectId?: string;
  defaultFileName?: string;
  defaultExportDir?: string;
  defaultFormat?: StillFrameFormat;
  defaultResolution?: StillFrameResolution;
  previewDataUrl?: string | null;
  frameBase64?: string | null;
  includeOverlays?: boolean;
  projectWidth?: number;
  projectHeight?: number;
  isExporting?: boolean;
  api?: ApiClient;
  onIncludeOverlaysChange?: (include: boolean) => void;
  onPickFolder?: () => Promise<string | null>;
  onBeforeExport?: () => Promise<void>;
  onExport?: (payload: ExportStillFrameRequest) => Promise<ExportStillFrameResponse>;
  onSuccess?: (result: ExportStillFrameResponse) => void;
  onClose: () => void;
}

export function ExportStillFrameModal({
  isOpen = true,
  isTopmost = true,
  locale,
  projectId,
  defaultFileName = "still_frame",
  defaultExportDir = "",
  defaultFormat = "PNG",
  defaultResolution = "1080P",
  previewDataUrl = null,
  frameBase64 = null,
  includeOverlays,
  projectWidth,
  projectHeight,
  isExporting = false,
  api = apiClient,
  onIncludeOverlaysChange,
  onPickFolder,
  onBeforeExport,
  onExport,
  onSuccess,
  onClose,
}: ExportStillFrameModalProps) {
  const [fileName, setFileName] = useState(defaultFileName);
  const [exportDir, setExportDir] = useState(defaultExportDir);
  const [format, setFormat] = useState<StillFrameFormat>(defaultFormat);
  const [resolution, setResolution] = useState<StillFrameResolution>(defaultResolution);
  const [qualityDraft, setQualityDraft] = useState("92");
  const [importProject, setImportProject] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const busyRef = useRef(false);
  busyRef.current = isExporting || submitting;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const safeClose = useCallback(() => {
    if (!busyRef.current) onClose();
  }, [onClose]);

  if (!isOpen) return null;

  const busy = isExporting || submitting;
  const canImportProject = Boolean(projectId);
  const source = frameBase64?.trim() || previewDataUrl?.trim() || "";
  const previewSrc = isSafePreviewSrc(source) ? source : null;

  const handleBrowseFolder = async () => {
    if (busyRef.current) return;
    setError(null);
    try {
      if (onPickFolder) {
        const picked = await onPickFolder();
        if (picked && mountedRef.current) {
          setExportDir(picked);
        }
      } else {
        const result = await pickExportFolder(
          t("editorModals.stillFrame.folderLabel", undefined, locale),
          exportDir || undefined,
        );
        if (!mountedRef.current) return;
        if (result.status === "selected") {
          setExportDir(result.path);
        } else if (result.status === "unavailable") {
          setError(t("editorModals.common.folderUnavailable", undefined, locale));
        }
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(
          formatErrorText(err, t("editorModals.common.folderUnavailable", undefined, locale)),
        );
      }
    }
  };

  const handleExport = async () => {
    if (busyRef.current) return;
    setError(null);
    setSuccessMessage(null);

    const rawNameError = validateExportFilename(fileName);
    if (rawNameError) {
      setError(t(FILENAME_ERROR_KEYS[rawNameError], undefined, locale));
      return;
    }

    const stem = fileName.trim().replace(IMAGE_EXT_RE, "");
    const stemError = validateExportFilename(stem);
    if (stemError) {
      setError(t(FILENAME_ERROR_KEYS[stemError], undefined, locale));
      return;
    }

    const finalFileName = `${stem}${format === "JPEG" ? ".jpg" : ".png"}`;
    const finalNameError = validateExportFilename(finalFileName);
    if (finalNameError) {
      setError(t(FILENAME_ERROR_KEYS[finalNameError], undefined, locale));
      return;
    }

    const parsedSource = parseStillFrameSource(source);
    if (!parsedSource) {
      setError(t("editorModals.stillFrame.missingFrame", undefined, locale));
      return;
    }

    const dims = resolveStillFrameDimensions(resolution, projectWidth, projectHeight);
    const quality = clampJpegQuality(qualityDraft);
    setQualityDraft(String(quality));

    busyRef.current = true;
    setSubmitting(true);
    try {
      if (onBeforeExport) {
        await onBeforeExport();
      }
      const encodedBase64 = await transcodeStillFrame(
        parsedSource.dataUrl,
        parsedSource.mime,
        format,
        dims.width,
        dims.height,
        quality,
      );
      const payload: ExportStillFrameRequest = {
        base64: encodedBase64,
        fileName: finalFileName,
        ...(exportDir.trim() ? { targetPath: exportDir.trim() } : {}),
        ...(projectId ? { projectId } : {}),
        importProject: canImportProject && importProject,
        width: dims.width,
        height: dims.height,
        ...(format === "JPEG" ? { quality } : {}),
      };

      const result = onExport ? await onExport(payload) : await api.exportStillFrame(payload);
      if (mountedRef.current) {
        setSuccessMessage(
          t("editorModals.common.savedTo", { path: result.filePath }, locale),
        );
      }
      onSuccess?.(result);
    } catch (err) {
      if (mountedRef.current) {
        setError(
          formatErrorText(err, t("editorModals.stillFrame.errorFailed", undefined, locale)),
        );
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      id="still-frame-modal"
      title={t("editorModals.stillFrame.title", undefined, locale)}
      locale={locale}
      onClose={safeClose}
      maxWidth={620}
      isTopmost={isTopmost}
    >
      <div className="em-stack">
        <div className="em-split">
          <div className="em-preview-box">
            {previewSrc ? (
              <img
                src={previewSrc}
                alt={t("editorModals.stillFrame.previewAlt", undefined, locale)}
                className="em-preview-img"
              />
            ) : (
              <span className="muted-text">
                {t("editorModals.stillFrame.previewEmpty", undefined, locale)}
              </span>
            )}
          </div>

          <fieldset disabled={busy} className="em-fieldset">
            <label className="form-field">
              <span className="form-label">
                {t("editorModals.stillFrame.nameLabel", undefined, locale)}
              </span>
              <input
                type="text"
                className="form-input"
                data-testid="still-name-input"
                placeholder={t("editorModals.stillFrame.namePlaceholder", undefined, locale)}
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
              />
            </label>

            <label className="form-field">
              <span className="form-label">
                {t("editorModals.stillFrame.folderLabel", undefined, locale)}
              </span>
              <div className="em-path-row">
                <input
                  type="text"
                  className="form-input"
                  data-testid="still-folder-input"
                  placeholder={t("editorModals.stillFrame.folderPlaceholder", undefined, locale)}
                  value={exportDir}
                  onChange={(e) => setExportDir(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  data-testid="still-browse-btn"
                  onClick={() => void handleBrowseFolder()}
                >
                  {t("editorModals.common.browse", undefined, locale)}
                </button>
              </div>
            </label>

            <div className="em-grid-2">
              <label className="form-field">
                <span className="form-label">
                  {t("editorModals.stillFrame.formatLabel", undefined, locale)}
                </span>
                <select
                  className="form-select"
                  data-testid="still-format-select"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as StillFrameFormat)}
                >
                  <option value="PNG">{t("editorModals.stillFrame.formatPng", undefined, locale)}</option>
                  <option value="JPEG">{t("editorModals.stillFrame.formatJpeg", undefined, locale)}</option>
                </select>
              </label>

              <label className="form-field">
                <span className="form-label">
                  {t("editorModals.stillFrame.resolutionLabel", undefined, locale)}
                </span>
                <select
                  className="form-select"
                  data-testid="still-resolution-select"
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value as StillFrameResolution)}
                >
                  <option value="720P">{t("editorModals.stillFrame.res720p", undefined, locale)}</option>
                  <option value="1080P">{t("editorModals.stillFrame.res1080p", undefined, locale)}</option>
                  <option value="2K">{t("editorModals.stillFrame.res2k", undefined, locale)}</option>
                  <option value="4K">{t("editorModals.stillFrame.res4k", undefined, locale)}</option>
                </select>
              </label>
            </div>

            {format === "JPEG" ? (
              <label className="form-field">
                <span className="form-label">
                  {t("editorModals.stillFrame.qualityLabel", undefined, locale)}
                </span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  className="form-input"
                  data-testid="still-quality-input"
                  value={qualityDraft}
                  onChange={(e) => setQualityDraft(e.target.value)}
                  onBlur={() => setQualityDraft(String(clampJpegQuality(qualityDraft)))}
                />
              </label>
            ) : null}

            <label className="em-checkbox-label">
              <input
                type="checkbox"
                checked={canImportProject && importProject}
                disabled={!canImportProject}
                onChange={(e) => setImportProject(e.target.checked)}
              />
              <span>{t("editorModals.stillFrame.importProject", undefined, locale)}</span>
            </label>
            {includeOverlays !== undefined || onIncludeOverlaysChange ? (
              <label className="em-checkbox-label">
                <input
                  type="checkbox"
                  data-testid="still-include-overlays"
                  checked={Boolean(includeOverlays)}
                  onChange={(e) => onIncludeOverlaysChange?.(e.target.checked)}
                />
                <span>{t("editorModals.stillFrame.includeOverlays", undefined, locale)}</span>
              </label>
            ) : null}
          </fieldset>
        </div>

        {error ? (
          <div className="notice-box notice-error" role="alert" data-testid="still-error">
            {error}
          </div>
        ) : null}

        {successMessage ? (
          <div className="notice-box notice-success" role="status" data-testid="still-success">
            {successMessage}
          </div>
        ) : null}

        <div className="em-footer">
          <div className="em-footer-end">
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              data-testid="still-cancel-btn"
              onClick={safeClose}
            >
              {t("editorModals.common.cancel", undefined, locale)}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              data-testid="still-export-btn"
              onClick={() => void handleExport()}
            >
              {busy
                ? t("editorModals.common.exporting", undefined, locale)
                : t("editorModals.common.export", undefined, locale)}
            </button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
