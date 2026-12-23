import { useCallback, useEffect, useRef, useState } from "react";
import { apiClient, type ApiClient } from "../api/client";
import { t, type Locale } from "../i18n";
import { projectsStore } from "../state/projects";
import { ModalDialog } from "./ModalDialog";

export interface DeleteProjectModalProps {
  api?: ApiClient;
  locale: Locale;
  projectId: string;
  projectName: string;
  isTopmost?: boolean;
  onClose: () => void;
}

export function DeleteProjectModal({
  api = apiClient,
  locale,
  projectId,
  projectName,
  isTopmost = true,
  onClose,
}: DeleteProjectModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const mountedRef = useRef(true);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const safeClose = useCallback(() => {
    if (!submittingRef.current) onClose();
  }, [onClose]);

  const handleConfirm = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setDeleting(true);
    setError(null);
    try {
      await api.deleteProject(projectId);
      projectsStore.dispatch({ type: "remove_projects", ids: [projectId] });
      if (mountedRef.current) onClose();
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error && err.message
            ? err.message
            : t("modal.deleteFailed", undefined, localeRef.current),
        );
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) setDeleting(false);
    }
  };

  return (
    <ModalDialog
      id="delete-project-modal"
      title={t("projects.deleteModalTitle", undefined, locale)}
      locale={locale}
      isTopmost={isTopmost}
      onClose={safeClose}
    >
      <p className="muted-text">{t("modal.confirmDelete", { name: projectName }, locale)}</p>
      <p className="muted-text">{t("modal.deleteWarning", undefined, locale)}</p>

      {error ? (
        <div className="notice-box notice-error" role="alert" data-testid="delete-project-error">
          {error}
        </div>
      ) : null}

      <div className="form-row-inline">
        <button
          type="button"
          className="btn-danger"
          disabled={deleting}
          data-testid="delete-project-confirm"
          onClick={() => void handleConfirm()}
        >
          {deleting ? t("modal.deleting", undefined, locale) : t("common.delete", undefined, locale)}
        </button>
        <button type="button" className="btn-secondary" disabled={deleting} onClick={safeClose}>
          {t("common.cancel", undefined, locale)}
        </button>
      </div>
    </ModalDialog>
  );
}
