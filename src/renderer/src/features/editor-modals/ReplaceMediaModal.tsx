import { useCallback, useEffect, useRef, useState } from "react";
import { apiClient, type ApiClient } from "../../api/client";
import { ModalDialog } from "../../components/ModalDialog";
import { t, type Locale } from "../../i18n";
import { getCatCutBridge, isSafeExternalUrl } from "../../platform/bridge";
import { formatErrorText, isSafeLocalFilePath } from "./helpers";
import "./editor-modals.css";

type ReplaceMode = "file" | "link";

export interface ReplaceMediaModalProps {
  isOpen?: boolean;
  isTopmost?: boolean;
  locale: Locale;
  currentMediaName?: string;
  showProxyNote?: boolean;
  isBusy?: boolean;
  api?: ApiClient;
  onPickFile?: () => Promise<string | null>;
  onCheckFile?: (filePath: string) => Promise<{ exists: boolean; path?: string | null; error?: string }>;
  onReplaceWithFile: (filePath: string) => void | Promise<void>;
  onReplaceWithLink: (url: string) => void | Promise<void>;
  onClose: () => void;
}

export function ReplaceMediaModal({
  isOpen = true,
  isTopmost = true,
  locale,
  currentMediaName,
  showProxyNote = true,
  isBusy = false,
  api = apiClient,
  onPickFile,
  onCheckFile,
  onReplaceWithFile,
  onReplaceWithLink,
  onClose,
}: ReplaceMediaModalProps) {
  const [mode, setMode] = useState<ReplaceMode>("file");
  const [filePath, setFilePath] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const pickedPathRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  busyRef.current = isBusy || submitting;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) pickedPathRef.current = null;
  }, [isOpen]);

  const safeClose = useCallback(() => {
    if (!busyRef.current) onClose();
  }, [onClose]);

  if (!isOpen) return null;

  const busy = isBusy || submitting;

  const handleBrowse = async () => {
    if (busyRef.current) return;
    setError(null);
    try {
      let picked: string | null = null;
      if (onPickFile) {
        picked = await onPickFile();
      } else {
        const bridge = getCatCutBridge();
        if (typeof bridge?.openFileDialog !== "function") {
          setError(t("editorModals.common.filePickerUnavailable", undefined, locale));
          return;
        }
        const files = await bridge.openFileDialog({ multi: false });
        picked = files[0] ?? null;
      }
      if (picked && mountedRef.current) {
        const trimmedPicked = picked.trim();
        if (!isSafeLocalFilePath(trimmedPicked)) {
          setError(t("editorModals.replace.errorInvalidFile", undefined, locale));
          return;
        }
        pickedPathRef.current = trimmedPicked;
        setFilePath(picked);
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(formatErrorText(err, t("editorModals.replace.errorFailed", undefined, locale)));
      }
    }
  };

  const handleSubmit = async () => {
    if (busyRef.current) return;
    setError(null);

    if (mode === "link") {
      const trimmedUrl = linkUrl.trim();
      if (!isSafeExternalUrl(trimmedUrl)) {
        setError(t("editorModals.replace.errorInvalidUrl", undefined, locale));
        return;
      }
      busyRef.current = true;
      setSubmitting(true);
      try {
        await onReplaceWithLink(trimmedUrl);
      } catch (err) {
        if (mountedRef.current) {
          setError(formatErrorText(err, t("editorModals.replace.errorFailed", undefined, locale)));
        }
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setSubmitting(false);
      }
      return;
    }

    const trimmedFile = filePath.trim();
    if (!isSafeLocalFilePath(trimmedFile)) {
      setError(t("editorModals.replace.errorInvalidFile", undefined, locale));
      return;
    }

    busyRef.current = true;
    setSubmitting(true);
    try {
      let resolvedPath = trimmedFile;
      if (onCheckFile) {
        const check = await onCheckFile(trimmedFile);
        if (!check.exists) {
          if (mountedRef.current) {
            setError(check.error || t("editorModals.replace.errorFileNotFound", undefined, locale));
          }
          return;
        }
        resolvedPath = check.path != null && check.path.length > 0 ? check.path.trim() : trimmedFile;
      } else if (pickedPathRef.current !== trimmedFile) {
        const check = await api.checkFileExists({ filePath: trimmedFile });
        if (!check.exists) {
          if (mountedRef.current) {
            setError(check.error || t("editorModals.replace.errorFileNotFound", undefined, locale));
          }
          return;
        }
        resolvedPath = check.path != null && check.path.length > 0 ? check.path.trim() : trimmedFile;
      }
      if (!isSafeLocalFilePath(resolvedPath)) {
        if (mountedRef.current) {
          setError(t("editorModals.replace.errorInvalidFile", undefined, locale));
        }
        return;
      }
      await onReplaceWithFile(resolvedPath);
    } catch (err) {
      if (mountedRef.current) {
        setError(
          formatErrorText(err, t("editorModals.replace.errorFileCheckFailed", undefined, locale)),
        );
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      id="replace-media-modal"
      title={t("editorModals.replace.title", undefined, locale)}
      locale={locale}
      onClose={safeClose}
      maxWidth={500}
      isTopmost={isTopmost}
    >
      <div className="em-stack">
        {currentMediaName ? (
          <p className="muted-text">
            {t("editorModals.replace.currentMedia", { name: currentMediaName }, locale)}
          </p>
        ) : null}

        <div
          className="em-tabs"
          role="tablist"
          aria-label={t("editorModals.replace.tabsAria", undefined, locale)}
        >
          <button
            type="button"
            role="tab"
            id="replace-tab-file"
            aria-selected={mode === "file"}
            aria-controls="replace-panel-file"
            className={`em-tab${mode === "file" ? " em-tab-active" : ""}`}
            data-testid="replace-tab-file"
            disabled={busy}
            onClick={() => {
              setMode("file");
              setError(null);
            }}
          >
            {t("editorModals.replace.tabFile", undefined, locale)}
          </button>
          <button
            type="button"
            role="tab"
            id="replace-tab-link"
            aria-selected={mode === "link"}
            aria-controls="replace-panel-link"
            className={`em-tab${mode === "link" ? " em-tab-active" : ""}`}
            data-testid="replace-tab-link"
            disabled={busy}
            onClick={() => {
              setMode("link");
              setError(null);
            }}
          >
            {t("editorModals.replace.tabLink", undefined, locale)}
          </button>
        </div>

        <fieldset disabled={busy} className="em-fieldset">
          <div
            role="tabpanel"
            id="replace-panel-file"
            aria-labelledby="replace-tab-file"
            className="em-tabpanel"
            hidden={mode !== "file"}
          >
            <label className="form-field">
              <span className="form-label">{t("editorModals.replace.fileLabel", undefined, locale)}</span>
              <div className="em-path-row">
                <input
                  type="text"
                  className="form-input"
                  data-testid="replace-file-input"
                  placeholder={t("editorModals.replace.filePlaceholder", undefined, locale)}
                  value={filePath}
                  onChange={(e) => {
                    if (e.target.value.trim() !== pickedPathRef.current) {
                      pickedPathRef.current = null;
                    }
                    setFilePath(e.target.value);
                  }}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  data-testid="replace-browse"
                  onClick={() => void handleBrowse()}
                >
                  {t("editorModals.common.browse", undefined, locale)}
                </button>
              </div>
            </label>
          </div>

          <div
            role="tabpanel"
            id="replace-panel-link"
            aria-labelledby="replace-tab-link"
            className="em-tabpanel"
            hidden={mode !== "link"}
          >
            <label className="form-field">
              <span className="form-label">{t("editorModals.replace.linkLabel", undefined, locale)}</span>
              <input
                type="url"
                className="form-input"
                data-testid="replace-link-input"
                placeholder={t("editorModals.replace.linkPlaceholder", undefined, locale)}
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
              />
            </label>
          </div>
        </fieldset>

        {showProxyNote ? (
          <div className="notice-box" data-testid="replace-proxy-note">
            {t("editorModals.replace.proxyNote", undefined, locale)}
          </div>
        ) : null}

        {error ? (
          <div className="notice-box notice-error" role="alert" data-testid="replace-error">
            {error}
          </div>
        ) : null}

        <div className="em-footer">
          <div className="em-footer-end">
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              data-testid="replace-cancel"
              onClick={safeClose}
            >
              {t("editorModals.common.cancel", undefined, locale)}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              data-testid="replace-submit"
              onClick={() => void handleSubmit()}
            >
              {busy
                ? t("editorModals.replace.submitting", undefined, locale)
                : t("editorModals.replace.submit", undefined, locale)}
            </button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
