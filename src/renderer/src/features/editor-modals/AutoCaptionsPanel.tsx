import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { apiClient, type ApiClient } from "../../api/client";
import { t, type Locale } from "../../i18n";
import {
  clampProgress,
  formatErrorText,
  isServiceUnavailableError,
} from "./helpers";
import {
  formatSrtTimestamp,
  parseSubtitles,
  type SubtitleCue,
  type SubtitleFormat,
} from "./subtitleParser";
import "./editor-modals.css";

type CaptionsTab = "import" | "auto";

export interface AutoCaptionsPanelProps {
  locale: Locale;
  defaultTab?: CaptionsTab;
  pollIntervalMs?: number;
  api?: ApiClient;
  projectId?: string;
  audioClips?: Array<Record<string, unknown>>;
  apiKey?: string;
  enableGemini?: boolean;
  includeRawContent?: boolean;
  isGenerating?: boolean;
  progress?: number;
  phase?: string;
  errorMessage?: string | null;
  onImportCues?: (
    cues: SubtitleCue[],
    meta: { format: SubtitleFormat; fileName?: string; rawContent?: string },
  ) => void;
  onStartAutoGenerate?: (options: {
    language: string;
    model: string;
    useGemini?: boolean;
  }) => void | Promise<void>;
  onBeforeStart?: () => Promise<void>;
  onCancelAutoGenerate?: () => void | Promise<void>;
  onAutoCaptionsComplete?: (captions: Array<Record<string, unknown>>) => void;
}

function inferFormatFromFileName(fileName: string): SubtitleFormat | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".lrc")) return "lrc";
  if (lower.endsWith(".ass") || lower.endsWith(".ssa")) return "ass";
  if (lower.endsWith(".srt")) return "srt";
  return null;
}

export function AutoCaptionsPanel({
  locale,
  defaultTab = "import",
  pollIntervalMs = 300,
  api = apiClient,
  projectId,
  audioClips,
  apiKey,
  enableGemini = false,
  includeRawContent = false,
  isGenerating,
  progress,
  phase,
  errorMessage = null,
  onImportCues,
  onStartAutoGenerate,
  onBeforeStart,
  onCancelAutoGenerate,
  onAutoCaptionsComplete,
}: AutoCaptionsPanelProps) {
  const [activeTab, setActiveTab] = useState<CaptionsTab>(defaultTab);
  const [importFormat, setImportFormat] = useState<SubtitleFormat>("srt");
  const [rawText, setRawText] = useState("");
  const [loadedFileName, setLoadedFileName] = useState<string | undefined>(undefined);
  const [language, setLanguage] = useState("auto");
  const [model, setModel] = useState("whisper-small");
  const [useGemini, setUseGemini] = useState(enableGemini);

  const [internalGenerating, setInternalGenerating] = useState(false);
  const [starting, setStarting] = useState(false);
  const [polledProgress, setPolledProgress] = useState(0);
  const [polledPhase, setPolledPhase] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [pollStoppedByError, setPollStoppedByError] = useState(false);

  const mountedRef = useRef(true);
  const startingRef = useRef(false);
  const runIdRef = useRef(0);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const parsedCues = useMemo(() => parseSubtitles(rawText, importFormat), [rawText, importFormat]);

  const effectiveGenerating = isGenerating !== undefined ? isGenerating : internalGenerating;
  const effectiveProgress = clampProgress(progress !== undefined ? progress : polledProgress);
  const effectivePhase = phase ?? polledPhase;
  const effectiveError = errorMessage ?? localError;

  useEffect(() => {
    if (!effectiveGenerating) {
      setPollStoppedByError(false);
      return;
    }
    if (pollStoppedByError) return;

    let cancelled = false;
    let inFlight = false;
    let controller: AbortController | null = null;

    const stopPolling = () => {
      cancelled = true;
      window.clearInterval(timerId);
      controller?.abort();
    };

    const tick = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      controller = new AbortController();
      try {
        const res = await api.getAutoCaptionsProgress(controller.signal);
        if (cancelled) return;
        setPolledProgress(clampProgress(res.progress));
        setPolledPhase(res.phase || "");
        if (!res.active && isGenerating === undefined) {
          setInternalGenerating(false);
          stopPolling();
        }
      } catch (err) {
        if (cancelled) return;
        if (isServiceUnavailableError(err)) {
          setLocalError(t("editorModals.captions.serviceUnavailable", undefined, localeRef.current));
        } else {
          setLocalError(
            formatErrorText(err, t("editorModals.captions.errorFailed", undefined, localeRef.current)),
          );
        }
        setPollStoppedByError(true);
        if (isGenerating === undefined) {
          setInternalGenerating(false);
        }
        stopPolling();
      } finally {
        inFlight = false;
      }
    };

    const intervalMs = Math.max(50, Number.isFinite(pollIntervalMs) ? pollIntervalMs : 1000);
    const timerId = window.setInterval(() => {
      void tick();
    }, intervalMs);

    return () => {
      stopPolling();
    };
  }, [api, effectiveGenerating, isGenerating, pollIntervalMs, pollStoppedByError]);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setLocalError(null);
    try {
      const text = await file.text();
      if (!mountedRef.current) return;
      const inferred = inferFormatFromFileName(file.name);
      if (inferred) setImportFormat(inferred);
      setLoadedFileName(file.name);
      setRawText(text);
    } catch (err) {
      if (mountedRef.current) {
        setLocalError(
          formatErrorText(err, t("editorModals.captions.errorReadFile", undefined, localeRef.current)),
        );
      }
    }
  };

  const handleImport = () => {
    if (parsedCues.length === 0) return;
    const withRaw = includeRawContent || projectId !== undefined || onAutoCaptionsComplete !== undefined;
    onImportCues?.(parsedCues, {
      format: importFormat,
      fileName: loadedFileName,
      ...(withRaw ? { rawContent: rawText } : {}),
    });
  };

  const handleStartAuto = async () => {
    if (startingRef.current || effectiveGenerating) return;
    const runId = ++runIdRef.current;
    startingRef.current = true;
    setStarting(true);
    setLocalError(null);
    setPollStoppedByError(false);
    setPolledProgress(0);
    setPolledPhase("generating");
    try {
      if (onBeforeStart) {
        await onBeforeStart();
        if (!mountedRef.current || runId !== runIdRef.current) return;
      }
      if (onStartAutoGenerate) {
        await onStartAutoGenerate({ language, model, ...(useGemini ? { useGemini: true } : {}) });
        if (!mountedRef.current || runId !== runIdRef.current) return;
        if (isGenerating === undefined) setInternalGenerating(true);
      } else if (audioClips && audioClips.length > 0) {
        if (isGenerating === undefined) setInternalGenerating(true);
        const res = await api.startAutoCaptions({
          audioClips,
          language,
          whisperModel: model,
          ...(projectId ? { projectId } : {}),
          ...(useGemini && apiKey ? { apiKey, captionModel: "gemini" } : {}),
        });
        if (!mountedRef.current || runId !== runIdRef.current) return;
        if (isGenerating === undefined) setInternalGenerating(false);
        onAutoCaptionsComplete?.(res.captions);
      }
    } catch (err) {
      if (!mountedRef.current || runId !== runIdRef.current) return;
      if ((err as { status?: number })?.status === 499) {
        if (isGenerating === undefined) setInternalGenerating(false);
        return;
      }
      if (isServiceUnavailableError(err)) {
        setLocalError(t("editorModals.captions.serviceUnavailable", undefined, localeRef.current));
      } else {
        setLocalError(
          formatErrorText(err, t("editorModals.captions.errorFailed", undefined, localeRef.current)),
        );
      }
      if (isGenerating === undefined) setInternalGenerating(false);
    } finally {
      if (runId === runIdRef.current) {
        startingRef.current = false;
        if (mountedRef.current) setStarting(false);
      }
    }
  };

  const handleCancelAuto = async () => {
    runIdRef.current += 1;
    startingRef.current = false;
    setStarting(false);
    if (isGenerating === undefined) setInternalGenerating(false);
    setPolledProgress(0);
    setPolledPhase("");
    try {
      if (onCancelAutoGenerate) {
        await onCancelAutoGenerate();
      } else {
        await api.cancelAutoCaptions();
      }
    } catch (err) {
      if (mountedRef.current) {
        setLocalError(
          formatErrorText(err, t("editorModals.captions.errorFailed", undefined, localeRef.current)),
        );
      }
    }
  };

  const isBusy = effectiveGenerating || starting;
  const phaseText =
    effectivePhase === "downloading"
      ? t("editorModals.captions.phaseDownloading", undefined, locale)
      : isBusy
        ? t("editorModals.captions.phaseGenerating", undefined, locale)
        : t("editorModals.captions.phaseIdle", undefined, locale);

  return (
    <section className="em-panel" data-testid="auto-captions-panel">
      <h3 className="em-panel-title">{t("editorModals.captions.title", undefined, locale)}</h3>

      <div
        className="em-tabs"
        role="tablist"
        aria-label={t("editorModals.captions.tabsAria", undefined, locale)}
      >
        <button
          type="button"
          role="tab"
          id="captions-tab-import"
          aria-selected={activeTab === "import"}
          aria-controls="captions-panel-import"
          className={`em-tab${activeTab === "import" ? " em-tab-active" : ""}`}
          data-testid="captions-tab-import"
          onClick={() => setActiveTab("import")}
        >
          {t("editorModals.captions.tabImport", undefined, locale)}
        </button>
        <button
          type="button"
          role="tab"
          id="captions-tab-auto"
          aria-selected={activeTab === "auto"}
          aria-controls="captions-panel-auto"
          className={`em-tab${activeTab === "auto" ? " em-tab-active" : ""}`}
          data-testid="captions-tab-auto"
          onClick={() => setActiveTab("auto")}
        >
          {t("editorModals.captions.tabAuto", undefined, locale)}
        </button>
      </div>

      <div
        role="tabpanel"
        id="captions-panel-import"
        aria-labelledby="captions-tab-import"
        className="em-tabpanel"
        hidden={activeTab !== "import"}
      >
        <div className="em-grid-2">
          <label className="form-field">
            <span className="form-label">{t("editorModals.captions.formatLabel", undefined, locale)}</span>
            <select
              className="form-select"
              data-testid="captions-format-select"
              value={importFormat}
              onChange={(e) => setImportFormat(e.target.value as SubtitleFormat)}
            >
              <option value="srt">{t("editorModals.captions.formatSrt", undefined, locale)}</option>
              <option value="lrc">{t("editorModals.captions.formatLrc", undefined, locale)}</option>
              <option value="ass">{t("editorModals.captions.formatAss", undefined, locale)}</option>
            </select>
          </label>
          <label className="form-field">
            <span className="form-label">{t("editorModals.captions.fileInputLabel", undefined, locale)}</span>
            <input
              type="file"
              accept=".srt,.lrc,.ass,.ssa"
              className="form-input"
              data-testid="captions-file-input"
              onChange={(e) => void handleFileChange(e)}
            />
          </label>
        </div>

        <label className="form-field">
          <span className="form-label">{t("editorModals.captions.textareaLabel", undefined, locale)}</span>
          <textarea
            className="form-textarea"
            data-testid="captions-textarea"
            placeholder={t("editorModals.captions.textareaPlaceholder", undefined, locale)}
            value={rawText}
            onChange={(e) => {
              setLoadedFileName(undefined);
              setRawText(e.target.value);
            }}
          />
        </label>

        <div className="form-field">
          <span className="form-label">
            {t("editorModals.captions.previewHeading", { count: parsedCues.length }, locale)}
          </span>
          <div className="em-cue-list" data-testid="captions-preview">
            {parsedCues.length === 0 ? (
              <p className="muted-text">{t("editorModals.captions.previewEmpty", undefined, locale)}</p>
            ) : (
              parsedCues.map((cue) => (
                <div key={`${cue.index}-${cue.startMs}`} className="em-cue-item">
                  <span className="em-cue-time">
                    {`${formatSrtTimestamp(cue.startMs)} - ${formatSrtTimestamp(cue.endMs)}`}
                  </span>
                  <span className="em-cue-text">{cue.text}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="em-footer">
          <div className="em-footer-end">
            <button
              type="button"
              className="btn-primary"
              disabled={parsedCues.length === 0}
              data-testid="captions-import-btn"
              onClick={handleImport}
            >
              {t("editorModals.captions.importBtn", undefined, locale)}
            </button>
          </div>
        </div>
      </div>

      <div
        role="tabpanel"
        id="captions-panel-auto"
        aria-labelledby="captions-tab-auto"
        className="em-tabpanel"
        hidden={activeTab !== "auto"}
      >
        <div className="em-grid-2">
          <label className="form-field">
            <span className="form-label">{t("editorModals.captions.languageLabel", undefined, locale)}</span>
            <select
              className="form-select"
              data-testid="captions-language-select"
              disabled={isBusy}
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            >
              <option value="auto">{t("editorModals.captions.langAuto", undefined, locale)}</option>
              <option value="vi">{t("editorModals.captions.langVi", undefined, locale)}</option>
              <option value="en">{t("editorModals.captions.langEn", undefined, locale)}</option>
            </select>
          </label>
          <label className="form-field">
            <span className="form-label">{t("editorModals.captions.modelLabel", undefined, locale)}</span>
            <select
              className="form-select"
              data-testid="captions-model-select"
              disabled={isBusy}
              value={model}
              onChange={(e) => setModel(e.target.value)}
            >
              <option value="whisper-tiny">{t("editorModals.captions.modelTiny", undefined, locale)}</option>
              <option value="whisper-base">{t("editorModals.captions.modelBase", undefined, locale)}</option>
              <option value="whisper-small">{t("editorModals.captions.modelSmall", undefined, locale)}</option>
              <option value="whisper-medium">{t("editorModals.captions.modelMedium", undefined, locale)}</option>
            </select>
          </label>
        </div>

        {apiKey || enableGemini ? (
          <label className="em-checkbox-label">
            <input
              type="checkbox"
              data-testid="captions-gemini-toggle"
              disabled={isBusy}
              checked={useGemini}
              onChange={(e) => setUseGemini(e.target.checked)}
            />
            <span>{t("editorModals.captions.useGemini", undefined, locale)}</span>
          </label>
        ) : null}

        <div className="em-progress-wrap">
          <div className="em-progress-meta">
            <span>{phaseText}</span>
            <span>{`${effectiveProgress}%`}</span>
          </div>
          <div
            className="em-progress-track"
            role="progressbar"
            aria-label={t("editorModals.captions.progressAria", undefined, locale)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={effectiveProgress}
          >
            <div className="em-progress-fill" style={{ width: `${effectiveProgress}%` }} />
          </div>
        </div>

        <div className="em-footer">
          <div className="em-footer-end">
            {isBusy ? (
              <button
                type="button"
                className="btn-danger"
                data-testid="captions-cancel-btn"
                onClick={() => void handleCancelAuto()}
              >
                {t("editorModals.captions.cancelBtn", undefined, locale)}
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary"
                data-testid="captions-generate-btn"
                onClick={() => void handleStartAuto()}
              >
                {t("editorModals.captions.generateBtn", undefined, locale)}
              </button>
            )}
          </div>
        </div>
      </div>

      {effectiveError ? (
        <div className="notice-box notice-error" role="alert" data-testid="captions-error">
          {effectiveError}
        </div>
      ) : null}
    </section>
  );
}
