import { useCallback, useEffect, useRef, useState } from "react";
import { apiClient, type ApiClient } from "../../api/client";
import { ModalDialog } from "../../components/ModalDialog";
import { t, type Locale, type TranslationKey } from "../../i18n";
import { getCatCutBridge } from "../../platform/bridge";
import {
  clampProgress,
  clampVideoBitrateKbps,
  formatErrorText,
  pickExportFolder,
  validateExportFilename,
  VIDEO_BITRATE_DEFAULT_KBPS,
  VIDEO_BITRATE_MAX_KBPS,
  VIDEO_BITRATE_MIN_KBPS,
  type FilenameValidationError,
} from "./helpers";
import { serializeSrt, serializeTxt, type SubtitleCue } from "./subtitleParser";
import "./editor-modals.css";

export type ExportShellTab = "video" | "audio" | "captions" | "zip";
export type ExportVideoFormat = "mp4" | "webm";
export type ExportAudioFormat = "mp3" | "wav";
export type ExportCaptionFormat = "srt" | "txt";
export type ExportResolution = "480p" | "720p" | "1080p" | "2K" | "4K" | "8K";
export type ExportFps = 24 | 25 | 30 | 50 | 60;

export interface ExportWarningItem {
  code: string;
  message: string;
}

export type ExportShellStartRequest =
  | {
      tab: "video";
      fileName: string;
      dir: string;
      format: ExportVideoFormat;
      resolution: ExportResolution;
      fps: ExportFps;
      bitrateKbps: number;
    }
  | {
      tab: "audio";
      fileName: string;
      dir: string;
      format: ExportAudioFormat;
      bitrateKbps?: 320;
    }
  | {
      tab: "captions";
      fileName: string;
      dir: string;
      format: ExportCaptionFormat;
      content: string;
    }
  | {
      tab: "zip";
      fileName: string;
      dir: string;
      includeMedia: boolean;
    };

export interface ExportModalShellProps {
  isOpen?: boolean;
  isTopmost?: boolean;
  locale: Locale;
  defaultTab?: ExportShellTab;
  defaultFileName?: string;
  defaultExportDir?: string;
  hasMasks?: boolean;
  warnings?: readonly ExportWarningItem[];
  exportedFilePath?: string | null;
  projectId?: string;
  captions?: readonly SubtitleCue[];
  isExporting?: boolean;
  progress?: number;
  stage?: string;
  api?: ApiClient;
  onPickFolder?: () => Promise<string | null>;
  onBeforeExport?: () => Promise<void>;
  onStartExport?: (request: ExportShellStartRequest) => void | Promise<void>;
  onCancelExport?: () => void | Promise<void>;
  onRunBenchmark?: () => void | Promise<void>;
  onClose: () => void;
}

const FPS_OPTIONS: readonly ExportFps[] = [24, 25, 30, 50, 60];
const EMPTY_CAPTIONS: readonly SubtitleCue[] = [];

const FILENAME_ERROR_KEYS: Record<FilenameValidationError, TranslationKey> = {
  empty: "editorModals.common.errorEmptyName",
  invalidChars: "editorModals.common.errorInvalidName",
  reserved: "editorModals.common.errorReservedName",
};

function serializeCaptionsForFormat(
  cues: readonly SubtitleCue[],
  format: ExportCaptionFormat,
): string {
  return format === "txt" ? serializeTxt(cues) : serializeSrt(cues);
}

export function ExportModalShell({
  isOpen = true,
  isTopmost = true,
  locale,
  defaultTab = "video",
  defaultFileName = "CatCut_Export",
  defaultExportDir = "",
  hasMasks = false,
  warnings,
  exportedFilePath = null,
  projectId,
  captions = EMPTY_CAPTIONS,
  isExporting = false,
  progress = 0,
  stage = "",
  api = apiClient,
  onPickFolder,
  onBeforeExport,
  onStartExport,
  onCancelExport,
  onRunBenchmark,
  onClose,
}: ExportModalShellProps) {
  const [activeTab, setActiveTab] = useState<ExportShellTab>(defaultTab);
  const [fileName, setFileName] = useState(defaultFileName);
  const [exportDir, setExportDir] = useState(defaultExportDir);

  // Video options (MP4/WebM only — no MOV)
  const [videoFormat, setVideoFormat] = useState<ExportVideoFormat>("mp4");
  const [resolution, setResolution] = useState<ExportResolution>("1080p");
  const [fps, setFps] = useState<ExportFps>(30);
  const [bitrateDraft, setBitrateDraft] = useState(String(VIDEO_BITRATE_DEFAULT_KBPS));

  // Audio options
  const [audioFormat, setAudioFormat] = useState<ExportAudioFormat>("mp3");

  // Captions options
  const [captionFormat, setCaptionFormat] = useState<ExportCaptionFormat>("srt");
  const [captionContent, setCaptionContent] = useState(() =>
    serializeCaptionsForFormat(captions, "srt"),
  );
  const [captionEdited, setCaptionEdited] = useState(false);

  // ZIP options
  const [zipIncludeMedia, setZipIncludeMedia] = useState(true);

  const [checkingName, setCheckingName] = useState(false);
  const [nameCheckStatus, setNameCheckStatus] = useState<{
    exists: boolean;
    suggestedName?: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const checkSeqRef = useRef(0);
  const busyRef = useRef(false);
  busyRef.current = isExporting || submitting;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!captionEdited) {
      setCaptionContent(serializeCaptionsForFormat(captions, captionFormat));
    }
  }, [captionEdited, captionFormat, captions]);

  const safeClose = useCallback(() => {
    if (!busyRef.current) onClose();
  }, [onClose]);

  if (!isOpen) return null;

  const busy = isExporting || submitting;
  const clampedProgress = clampProgress(progress);

  const currentFormatExt =
    activeTab === "video"
      ? videoFormat
      : activeTab === "audio"
        ? audioFormat
        : activeTab === "captions"
          ? captionFormat
          : "zip";

  const invalidateNameCheck = () => {
    checkSeqRef.current += 1;
    setCheckingName(false);
    setNameCheckStatus(null);
  };

  const handleBrowseFolder = async () => {
    if (busyRef.current) return;
    setError(null);
    try {
      if (onPickFolder) {
        const picked = await onPickFolder();
        if (picked && mountedRef.current) {
          setExportDir(picked);
          invalidateNameCheck();
        }
      } else {
        const result = await pickExportFolder(
          t("editorModals.export.folderLabel", undefined, locale),
          exportDir || undefined,
        );
        if (!mountedRef.current) return;
        if (result.status === "selected") {
          setExportDir(result.path);
          invalidateNameCheck();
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

  const handleCheckUniqueName = async () => {
    if (busyRef.current || checkingName) return;
    setError(null);
    setSuccessMessage(null);
    const nameError = validateExportFilename(fileName);
    if (nameError) {
      setError(t(FILENAME_ERROR_KEYS[nameError], undefined, locale));
      return;
    }

    const seq = ++checkSeqRef.current;
    setCheckingName(true);
    try {
      const res = await api.checkUniqueExportName({
        ...(exportDir.trim() ? { dir: exportDir.trim() } : {}),
        name: fileName.trim(),
        format: currentFormatExt,
      });
      if (!mountedRef.current || seq !== checkSeqRef.current) return;
      setNameCheckStatus({
        exists: res.exists,
        suggestedName: res.suggestedName,
      });
    } catch (err) {
      if (mountedRef.current && seq === checkSeqRef.current) {
        setError(
          formatErrorText(err, t("editorModals.export.checkNameFailed", undefined, locale)),
        );
      }
    } finally {
      if (mountedRef.current && seq === checkSeqRef.current) setCheckingName(false);
    }
  };

  const handleCancelExport = async () => {
    if (!onCancelExport) return;
    try {
      await onCancelExport();
    } catch (err) {
      if (mountedRef.current) {
        setError(formatErrorText(err, t("editorModals.export.startFailed", undefined, locale)));
      }
    }
  };

  const handleStart = async () => {
    if (busyRef.current) return;
    checkSeqRef.current += 1;
    setCheckingName(false);
    setError(null);
    setSuccessMessage(null);

    const nameError = validateExportFilename(fileName);
    if (nameError) {
      setError(t(FILENAME_ERROR_KEYS[nameError], undefined, locale));
      return;
    }

    const trimmedName = fileName.trim();
    const trimmedDir = exportDir.trim();

    if (onBeforeExport) {
      busyRef.current = true;
      setSubmitting(true);
      try {
        await onBeforeExport();
      } catch (err) {
        if (mountedRef.current) {
          setError(formatErrorText(err, t("editorModals.export.startFailed", undefined, locale)));
        }
        return;
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setSubmitting(false);
      }
    }

    if (activeTab === "captions") {
      if (!captionContent.trim()) {
        setError(t("editorModals.export.captionEmpty", undefined, locale));
        return;
      }
      busyRef.current = true;
      setSubmitting(true);
      try {
        const res = await api.exportCaptions({
          ...(trimmedDir ? { dir: trimmedDir } : {}),
          name: trimmedName,
          format: captionFormat,
          content: captionContent,
        });
        if (mountedRef.current) {
          setSuccessMessage(t("editorModals.common.savedTo", { path: res.savedPath }, locale));
        }
      } catch (err) {
        if (mountedRef.current) {
          setError(
            formatErrorText(err, t("editorModals.export.captionExportFailed", undefined, locale)),
          );
        }
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setSubmitting(false);
      }
      return;
    }

    if (!onStartExport) {
      if (activeTab === "zip" && projectId) {
        busyRef.current = true;
        setSubmitting(true);
        try {
          const res = await api.exportTimelineZip({
            projectId,
            projectName: trimmedName,
            includeMedia: zipIncludeMedia,
            options: trimmedDir ? { exportTo: trimmedDir } : undefined,
          });
          if (mountedRef.current) {
            setSuccessMessage(
              res.message || t("editorModals.common.savedTo", { path: res.zipName }, locale),
            );
          }
        } catch (err) {
          if (mountedRef.current) {
            setError(formatErrorText(err, t("editorModals.export.startFailed", undefined, locale)));
          }
        } finally {
          busyRef.current = false;
          if (mountedRef.current) setSubmitting(false);
        }
        return;
      }
      setError(t("editorModals.export.runnerUnavailable", undefined, locale));
      return;
    }

    let request: ExportShellStartRequest;
    if (activeTab === "video") {
      const bitrateKbps = clampVideoBitrateKbps(bitrateDraft);
      setBitrateDraft(String(bitrateKbps));
      request = {
        tab: "video",
        fileName: trimmedName,
        dir: trimmedDir,
        format: videoFormat,
        resolution,
        fps,
        bitrateKbps,
      };
    } else if (activeTab === "audio") {
      request = {
        tab: "audio",
        fileName: trimmedName,
        dir: trimmedDir,
        format: audioFormat,
        ...(audioFormat === "mp3" ? { bitrateKbps: 320 } : {}),
      };
    } else {
      request = {
        tab: "zip",
        fileName: trimmedName,
        dir: trimmedDir,
        includeMedia: zipIncludeMedia,
      };
    }

    busyRef.current = true;
    setSubmitting(true);
    try {
      await onStartExport(request);
    } catch (err) {
      if (mountedRef.current) {
        setError(formatErrorText(err, t("editorModals.export.startFailed", undefined, locale)));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setSubmitting(false);
    }
  };

  const handleBenchmark = async () => {
    if (!onRunBenchmark || busyRef.current) return;
    setError(null);
    busyRef.current = true;
    setSubmitting(true);
    try {
      await onRunBenchmark();
    } catch (err) {
      if (mountedRef.current) {
        setError(formatErrorText(err, t("editorModals.export.startFailed", undefined, locale)));
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      id="export-modal"
      title={t("editorModals.export.title", undefined, locale)}
      locale={locale}
      onClose={safeClose}
      maxWidth={640}
      isTopmost={isTopmost}
    >
      <div className="em-stack">
        <div
          className="em-tabs"
          role="tablist"
          aria-label={t("editorModals.export.tabsAria", undefined, locale)}
        >
          {(
            [
              ["video", "editorModals.export.tabVideo"],
              ["audio", "editorModals.export.tabAudio"],
              ["captions", "editorModals.export.tabCaptions"],
              ["zip", "editorModals.export.tabZip"],
            ] as const
          ).map(([tabId, labelKey]) => (
            <button
              key={tabId}
              type="button"
              role="tab"
              id={`export-tab-${tabId}`}
              aria-selected={activeTab === tabId}
              aria-controls={`export-panel-${tabId}`}
              className={`em-tab${activeTab === tabId ? " em-tab-active" : ""}`}
              data-testid={`export-tab-${tabId}`}
              disabled={busy}
              onClick={() => {
                setActiveTab(tabId);
                invalidateNameCheck();
                setError(null);
                setSuccessMessage(null);
              }}
            >
              {t(labelKey, undefined, locale)}
            </button>
          ))}
        </div>

        <fieldset disabled={busy} className="em-fieldset">
          <div className="form-field">
            <label htmlFor="export-name-input" className="form-label">
              {t("editorModals.export.nameLabel", undefined, locale)}
            </label>
            <div className="em-path-row">
              <input
                id="export-name-input"
                type="text"
                className="form-input"
                data-testid="export-name-input"
                placeholder={t("editorModals.export.namePlaceholder", undefined, locale)}
                value={fileName}
                onChange={(e) => {
                  setFileName(e.target.value);
                  invalidateNameCheck();
                }}
              />
              <button
                type="button"
                className="btn-secondary"
                disabled={checkingName}
                data-testid="export-check-name-btn"
                onClick={() => void handleCheckUniqueName()}
              >
                {checkingName
                  ? t("editorModals.export.checkingName", undefined, locale)
                  : t("editorModals.export.checkNameBtn", undefined, locale)}
              </button>
            </div>
            {nameCheckStatus ? (
              <div className="em-path-row">
                <p className="em-hint">
                  {nameCheckStatus.exists
                    ? t(
                        "editorModals.export.nameExists",
                        { name: nameCheckStatus.suggestedName || fileName },
                        locale,
                      )
                    : t("editorModals.export.nameAvailable", undefined, locale)}
                </p>
                {nameCheckStatus.exists && nameCheckStatus.suggestedName ? (
                  <button
                    type="button"
                    className="btn-link"
                    data-testid="export-use-suggested-btn"
                    onClick={() => {
                      checkSeqRef.current += 1;
                      setCheckingName(false);
                      setFileName(nameCheckStatus.suggestedName!);
                      setNameCheckStatus({ exists: false });
                    }}
                  >
                    {t("editorModals.export.useSuggested", undefined, locale)}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <label className="form-field">
            <span className="form-label">{t("editorModals.export.folderLabel", undefined, locale)}</span>
            <div className="em-path-row">
              <input
                type="text"
                className="form-input"
                data-testid="export-folder-input"
                placeholder={t("editorModals.export.folderPlaceholder", undefined, locale)}
                value={exportDir}
                onChange={(e) => {
                  setExportDir(e.target.value);
                  invalidateNameCheck();
                }}
              />
              <button
                type="button"
                className="btn-secondary"
                data-testid="export-browse-btn"
                onClick={() => void handleBrowseFolder()}
              >
                {t("editorModals.common.browse", undefined, locale)}
              </button>
            </div>
          </label>

          <div
            role="tabpanel"
            id="export-panel-video"
            aria-labelledby="export-tab-video"
            className="em-tabpanel"
            hidden={activeTab !== "video"}
          >
            <div className="em-grid-2">
              <label className="form-field">
                <span className="form-label">
                  {t("editorModals.export.formatLabel", undefined, locale)}
                </span>
                <select
                  className="form-select"
                  data-testid="export-video-format"
                  value={videoFormat}
                  onChange={(e) => {
                    setVideoFormat(e.target.value as ExportVideoFormat);
                    invalidateNameCheck();
                  }}
                >
                  <option value="mp4">{t("editorModals.export.videoMp4", undefined, locale)}</option>
                  <option value="webm">{t("editorModals.export.videoWebm", undefined, locale)}</option>
                </select>
              </label>

              <label className="form-field">
                <span className="form-label">
                  {t("editorModals.export.resolutionLabel", undefined, locale)}
                </span>
                <select
                  className="form-select"
                  data-testid="export-resolution-select"
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value as ExportResolution)}
                >
                  <option value="480p">{t("editorModals.export.res480p", undefined, locale)}</option>
                  <option value="720p">{t("editorModals.export.res720p", undefined, locale)}</option>
                  <option value="1080p">{t("editorModals.export.res1080p", undefined, locale)}</option>
                  <option value="2K">{t("editorModals.export.res2k", undefined, locale)}</option>
                  <option value="4K">{t("editorModals.export.res4k", undefined, locale)}</option>
                  <option value="8K">{t("editorModals.export.res8k", undefined, locale)}</option>
                </select>
              </label>

              <label className="form-field">
                <span className="form-label">
                  {t("editorModals.export.fpsLabel", undefined, locale)}
                </span>
                <select
                  className="form-select"
                  data-testid="export-fps-select"
                  value={String(fps)}
                  onChange={(e) => setFps(Number(e.target.value) as ExportFps)}
                >
                  {FPS_OPTIONS.map((opt) => (
                    <option key={opt} value={String(opt)}>
                      {t("editorModals.export.fpsOption", { fps: opt }, locale)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="form-field">
                <span className="form-label">
                  {t("editorModals.export.bitrateLabel", undefined, locale)}
                </span>
                <input
                  type="number"
                  min={VIDEO_BITRATE_MIN_KBPS}
                  max={VIDEO_BITRATE_MAX_KBPS}
                  step={100}
                  className="form-input"
                  data-testid="export-bitrate-input"
                  value={bitrateDraft}
                  onChange={(e) => setBitrateDraft(e.target.value)}
                  onBlur={() => setBitrateDraft(String(clampVideoBitrateKbps(bitrateDraft)))}
                />
                <span className="em-hint">
                  {t("editorModals.export.bitrateHint", undefined, locale)}
                </span>
              </label>
            </div>
          </div>

          <div
            role="tabpanel"
            id="export-panel-audio"
            aria-labelledby="export-tab-audio"
            className="em-tabpanel"
            hidden={activeTab !== "audio"}
          >
            <label className="form-field">
              <span className="form-label">
                {t("editorModals.export.formatLabel", undefined, locale)}
              </span>
              <select
                className="form-select"
                data-testid="export-audio-format"
                value={audioFormat}
                onChange={(e) => {
                  setAudioFormat(e.target.value as ExportAudioFormat);
                  invalidateNameCheck();
                }}
              >
                <option value="mp3">{t("editorModals.export.audioMp3", undefined, locale)}</option>
                <option value="wav">{t("editorModals.export.audioWav", undefined, locale)}</option>
              </select>
            </label>
            <div className="notice-box">{t("editorModals.export.audioNote", undefined, locale)}</div>
          </div>

          <div
            role="tabpanel"
            id="export-panel-captions"
            aria-labelledby="export-tab-captions"
            className="em-tabpanel"
            hidden={activeTab !== "captions"}
          >
            <label className="form-field">
              <span className="form-label">
                {t("editorModals.export.formatLabel", undefined, locale)}
              </span>
              <select
                className="form-select"
                data-testid="export-caption-format"
                value={captionFormat}
                onChange={(e) => {
                  const next = e.target.value as ExportCaptionFormat;
                  setCaptionFormat(next);
                  invalidateNameCheck();
                  if (!captionEdited) {
                    setCaptionContent(serializeCaptionsForFormat(captions, next));
                  }
                }}
              >
                <option value="srt">{t("editorModals.export.captionSrt", undefined, locale)}</option>
                <option value="txt">{t("editorModals.export.captionTxt", undefined, locale)}</option>
              </select>
            </label>
            <label className="form-field">
              <span className="form-label">
                {t("editorModals.export.captionContentLabel", undefined, locale)}
              </span>
              <textarea
                className="form-textarea"
                data-testid="export-caption-content"
                placeholder={t("editorModals.export.captionContentPlaceholder", undefined, locale)}
                value={captionContent}
                onChange={(e) => {
                  setCaptionEdited(true);
                  setCaptionContent(e.target.value);
                }}
              />
            </label>
            <p className="em-hint">
              {t("editorModals.export.captionCount", { count: captions.length }, locale)}
            </p>
          </div>

          <div
            role="tabpanel"
            id="export-panel-zip"
            aria-labelledby="export-tab-zip"
            className="em-tabpanel"
            hidden={activeTab !== "zip"}
          >
            <label className="em-checkbox-label">
              <input
                type="checkbox"
                data-testid="export-zip-include-media"
                checked={zipIncludeMedia}
                onChange={(e) => setZipIncludeMedia(e.target.checked)}
              />
              <span>{t("editorModals.export.zipIncludeMedia", undefined, locale)}</span>
            </label>
            <div className="notice-box">{t("editorModals.export.zipNote", undefined, locale)}</div>
          </div>
        </fieldset>

        {hasMasks ? (
          <div className="notice-box em-warning-box" role="note" data-testid="export-mask-warning">
            {t("editorModals.export.maskWarning", undefined, locale)}
          </div>
        ) : null}

        {warnings?.map((w) => (
          <div key={w.code} className="notice-box em-warning-box" role="note" data-testid={`export-warning-${w.code}`}>
            {w.message}
          </div>
        ))}

        {isExporting ? (
          <div className="em-progress-wrap">
            <div className="em-progress-meta">
              <span>{t("editorModals.common.exporting", undefined, locale)}</span>
              <span>{`${clampedProgress}%`}</span>
            </div>
            <div
              className="em-progress-track"
              role="progressbar"
              aria-label={t("editorModals.export.progressAria", undefined, locale)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={clampedProgress}
            >
              <div className="em-progress-fill" style={{ width: `${clampedProgress}%` }} />
            </div>
            {stage ? (
              <p className="muted-text">
                {t("editorModals.export.stageLabel", { stage }, locale)}
              </p>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <div className="notice-box notice-error" role="alert" data-testid="export-error">
            {error}
          </div>
        ) : null}

        {successMessage || exportedFilePath ? (
          <div className="notice-box notice-success" role="status" data-testid="export-success">
            <span>
              {successMessage || t("editorModals.common.savedTo", { path: exportedFilePath! }, locale)}
            </span>
            {exportedFilePath ? (
              <button
                type="button"
                className="btn-link"
                data-testid="export-show-in-folder-btn"
                onClick={() => {
                  const bridge = getCatCutBridge();
                  if (typeof bridge?.showItemInFolder === "function") {
                    void bridge.showItemInFolder(exportedFilePath);
                  } else {
                    void api.revealInFolder({ filePath: exportedFilePath });
                  }
                }}
              >
                {t("editorModals.export.showInFolder", undefined, locale)}
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="em-footer">
          {onRunBenchmark ? (
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              data-testid="export-benchmark-btn"
              onClick={() => void handleBenchmark()}
            >
              {t("editorModals.export.benchmarkBtn", undefined, locale)}
            </button>
          ) : null}
          <div className="em-footer-end">
            {isExporting && onCancelExport ? (
              <button
                type="button"
                className="btn-danger"
                data-testid="export-cancel-btn"
                onClick={() => void handleCancelExport()}
              >
                {t("editorModals.export.cancelExport", undefined, locale)}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={busy}
                  data-testid="export-close-btn"
                  onClick={safeClose}
                >
                  {t("editorModals.common.cancel", undefined, locale)}
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busy}
                  data-testid="export-start-btn"
                  onClick={() => void handleStart()}
                >
                  {busy
                    ? t("editorModals.common.exporting", undefined, locale)
                    : t("editorModals.common.export", undefined, locale)}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
