import { useCallback, useEffect, useRef, useState } from "react";
import { apiClient, type ApiClient } from "../../api/client";
import { ModalDialog } from "../../components/ModalDialog";
import { t, type Locale } from "../../i18n";
import { clampProgress, formatErrorText, isServiceUnavailableError } from "./helpers";
import "./editor-modals.css";

export type ReverseStatus = "idle" | "running" | "completed" | "error";

export interface ReverseModalProps {
  isOpen?: boolean;
  isTopmost?: boolean;
  locale: Locale;
  jobId?: string | null;
  progress?: number;
  stage?: string;
  status?: ReverseStatus;
  errorMessage?: string | null;
  pollIntervalMs?: number;
  api?: ApiClient;
  onCancel?: () => void | Promise<void>;
  onComplete?: (stage: string) => void;
  onClose: () => void;
}

export function ReverseModal({
  isOpen = true,
  isTopmost = true,
  locale,
  jobId = null,
  progress,
  stage,
  status,
  errorMessage = null,
  pollIntervalMs = 500,
  api = apiClient,
  onCancel,
  onComplete,
  onClose,
}: ReverseModalProps) {
  const [polledProgress, setPolledProgress] = useState(0);
  const [polledStage, setPolledStage] = useState("");
  const [polledStatus, setPolledStatus] = useState<ReverseStatus>("idle");
  const [polledError, setPolledError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const effectiveStatus: ReverseStatus =
    status ?? (jobId ? (polledStatus === "idle" ? "running" : polledStatus) : "idle");
  const effectiveProgress = clampProgress(progress !== undefined ? progress : polledProgress);
  const effectiveStage = stage ?? polledStage;
  const effectiveError = errorMessage ?? polledError;

  const isRunning = effectiveStatus === "running";
  const isRunningRef = useRef(isRunning);
  isRunningRef.current = isRunning;

  useEffect(() => {
    if (!isOpen || !jobId) {
      setPolledProgress(0);
      setPolledStage("");
      setPolledStatus("idle");
      setPolledError(null);
      return;
    }
    if (status === "completed" || status === "error") {
      return;
    }

    let cancelled = false;
    let inFlight = false;
    let controller: AbortController | null = null;
    setPolledProgress(0);
    setPolledStage("");
    setPolledStatus("running");
    setPolledError(null);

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
        const res = await api.getReverseProgress(jobId, controller.signal);
        if (cancelled) return;
        const stageText = res.stage || "";
        const normalizedStage = stageText.trim().toLowerCase();
        const nextProgress = clampProgress(res.progress);
        setPolledProgress(nextProgress);
        setPolledStage(stageText);
        if (normalizedStage === "error" || normalizedStage === "failed") {
          setPolledStatus("error");
          setPolledError(t("editorModals.reverse.errorFailed", undefined, localeRef.current));
          stopPolling();
          return;
        }
        if (nextProgress >= 100 || normalizedStage === "completed" || normalizedStage === "done") {
          setPolledStatus("completed");
          stopPolling();
          onCompleteRef.current?.(stageText || "completed");
        }
      } catch (err) {
        if (cancelled) return;
        if (isServiceUnavailableError(err)) {
          setPolledError(t("editorModals.reverse.serviceUnavailable", undefined, localeRef.current));
        } else {
          setPolledError(
            formatErrorText(err, t("editorModals.reverse.errorFailed", undefined, localeRef.current)),
          );
        }
        setPolledStatus("error");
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
  }, [api, isOpen, jobId, pollIntervalMs, status]);

  const handleCancel = useCallback(async () => {
    if (!onCancel) return;
    try {
      await onCancel();
    } catch (err) {
      if (mountedRef.current) {
        setPolledError(
          formatErrorText(err, t("editorModals.reverse.errorFailed", undefined, localeRef.current)),
        );
      }
    }
  }, [onCancel]);

  const safeClose = useCallback(() => {
    if (!isRunningRef.current) onClose();
  }, [onClose]);

  if (!isOpen) return null;

  const statusText =
    effectiveStatus === "completed"
      ? t("editorModals.reverse.statusCompleted", undefined, locale)
      : isRunning
        ? t("editorModals.reverse.statusRunning", undefined, locale)
        : t("editorModals.reverse.statusIdle", undefined, locale);

  return (
    <ModalDialog
      id="reverse-modal"
      title={t("editorModals.reverse.title", undefined, locale)}
      locale={locale}
      onClose={safeClose}
      maxWidth={440}
      isTopmost={isTopmost}
    >
      <div className="em-stack">
        <div className="em-progress-wrap">
          <div className="em-progress-meta">
            <span>{statusText}</span>
            <span>{`${effectiveProgress}%`}</span>
          </div>
          <div
            className="em-progress-track"
            role="progressbar"
            aria-label={t("editorModals.reverse.progressAria", undefined, locale)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={effectiveProgress}
          >
            <div className="em-progress-fill" style={{ width: `${effectiveProgress}%` }} />
          </div>
          {effectiveStage ? (
            <p className="muted-text">
              {t("editorModals.reverse.stageLabel", { stage: effectiveStage }, locale)}
            </p>
          ) : null}
        </div>

        {effectiveError ? (
          <div className="notice-box notice-error" role="alert" data-testid="reverse-error">
            {effectiveError}
          </div>
        ) : null}

        <div className="em-footer">
          <div className="em-footer-end">
            {isRunning && onCancel ? (
              <button
                type="button"
                className="btn-danger"
                data-testid="reverse-cancel"
                onClick={() => void handleCancel()}
              >
                {t("editorModals.reverse.cancel", undefined, locale)}
              </button>
            ) : (
              <button
                type="button"
                className="btn-secondary"
                disabled={isRunning}
                data-testid="reverse-close"
                onClick={safeClose}
              >
                {t("editorModals.common.close", undefined, locale)}
              </button>
            )}
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
