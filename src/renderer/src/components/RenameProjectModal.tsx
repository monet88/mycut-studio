import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { apiClient, type ApiClient } from "../api/client";
import { t, type Locale } from "../i18n";
import { projectsStore } from "../state/projects";
import { ModalDialog } from "./ModalDialog";

export interface RenameProjectModalProps {
  api?: ApiClient;
  locale: Locale;
  projectId: string;
  currentName: string;
  isTopmost?: boolean;
  onClose: () => void;
}

export function RenameProjectModal({
  api = apiClient,
  locale,
  projectId,
  currentName,
  isTopmost = true,
  onClose,
}: RenameProjectModalProps) {
  const [name, setName] = useState(currentName);
  const [projectLoaded, setProjectLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirtyRef = useRef(false);
  const submittingRef = useRef(false);
  const loadControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const loadFullProject = useCallback(() => {
    loadControllerRef.current?.abort();
    const controller = new AbortController();
    loadControllerRef.current = controller;
    setLoading(true);
    setProjectLoaded(false);
    setLoadError(null);
    api
      .getProject(projectId, controller.signal)
      .then((res) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        setProjectLoaded(true);
        if (!dirtyRef.current && res.project.name) {
          setName(res.project.name);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        setLoadError(
          err instanceof Error && err.message
            ? err.message
            : t("modal.renameLoadFailed", undefined, localeRef.current),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted && mountedRef.current) {
          setLoading(false);
        }
      });
  }, [api, projectId]);

  useEffect(() => {
    mountedRef.current = true;
    loadFullProject();
    return () => {
      mountedRef.current = false;
      loadControllerRef.current?.abort();
    };
  }, [loadFullProject]);

  const safeClose = useCallback(() => {
    if (!submittingRef.current) onClose();
  }, [onClose]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || !projectLoaded) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t("modal.projectNameRequired", undefined, localeRef.current));
      return;
    }

    submittingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      // Patch name only so concurrent timeline/media edits on disk are preserved.
      const res = await api.saveProject(projectId, { name: trimmed });
      projectsStore.dispatch({ type: "upsert_project", project: res.project });
      if (mountedRef.current) onClose();
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error && err.message
            ? err.message
            : t("modal.renameFailed", undefined, localeRef.current),
        );
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
  };

  return (
    <ModalDialog
      id="rename-project-modal"
      title={t("projects.renameModalTitle", undefined, locale)}
      locale={locale}
      isTopmost={isTopmost}
      onClose={safeClose}
    >
      {loadError ? (
        <div className="form-field">
          <div className="notice-box notice-error" role="alert" data-testid="rename-project-error">
            {loadError}
          </div>
          <div className="form-row-inline">
            <button type="button" className="btn-secondary" onClick={loadFullProject}>
              {t("common.retry", undefined, locale)}
            </button>
            <button type="button" className="btn-secondary" onClick={safeClose}>
              {t("common.cancel", undefined, locale)}
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={(event) => void handleSubmit(event)} className="form-field">
          {loading ? (
            <p className="muted-text" role="status">
              {t("modal.loadingProject", undefined, locale)}
            </p>
          ) : null}

          {error ? (
            <div className="notice-box notice-error" role="alert" data-testid="rename-project-error">
              {error}
            </div>
          ) : null}

          <label className="form-field">
            <span className="form-label">{t("modal.projectNameLabel", undefined, locale)}</span>
            <input
              type="text"
              className="form-input"
              value={name}
              placeholder={t("modal.projectNamePlaceholder", undefined, locale)}
              disabled={saving}
              data-testid="rename-project-name"
              onChange={(event) => {
                dirtyRef.current = true;
                setName(event.target.value);
              }}
            />
          </label>

          <div className="form-row-inline">
            <button
              type="submit"
              className="btn-primary"
              disabled={loading || !projectLoaded || saving}
              data-testid="rename-project-submit"
            >
              {saving ? t("modal.saving", undefined, locale) : t("common.save", undefined, locale)}
            </button>
            <button type="button" className="btn-secondary" disabled={saving} onClick={safeClose}>
              {t("common.cancel", undefined, locale)}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
