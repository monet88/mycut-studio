import { useCallback, useEffect, useRef, useState } from "react";
import { apiClient, type ApiClient } from "../api/client";
import { t, type Locale } from "../i18n";
import { projectsStore } from "../state/projects";
import { ModalDialog } from "./ModalDialog";

const DELETE_CONCURRENCY = 4;

export interface BatchDeleteModalProps {
  api?: ApiClient;
  locale: Locale;
  projectIds: string[];
  isTopmost?: boolean;
  onClose: () => void;
}

export function BatchDeleteModal({
  api = apiClient,
  locale,
  projectIds,
  isTopmost = true,
  onClose,
}: BatchDeleteModalProps) {
  const [remainingIds, setRemainingIds] = useState<string[]>(() => [...projectIds]);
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
    if (submittingRef.current || remainingIds.length === 0) return;
    submittingRef.current = true;
    setDeleting(true);
    setError(null);

    const projectNameMap = new Map(projectsStore.getState().projects.map((p) => [p.id, p.name]));
    const succeededIds: string[] = [];
    const failedItems: Array<{ id: string; detail: string }> = [];

    try {
      for (let i = 0; i < remainingIds.length; i += DELETE_CONCURRENCY) {
        const chunk = remainingIds.slice(i, i + DELETE_CONCURRENCY);
        const results = await Promise.allSettled(chunk.map((id) => api.deleteProject(id)));
        results.forEach((result, idx) => {
          const id = chunk[idx]!;
          if (result.status === "fulfilled") {
            succeededIds.push(id);
          } else {
            const label = projectNameMap.get(id) ?? id;
            const reason =
              result.reason instanceof Error && result.reason.message
                ? result.reason.message
                : t("modal.deleteFailed", undefined, localeRef.current);
            failedItems.push({ id, detail: `${label} (${reason})` });
          }
        });
      }

      if (succeededIds.length > 0) {
        projectsStore.dispatch({ type: "remove_projects", ids: succeededIds });
      }

      if (failedItems.length === 0) {
        if (mountedRef.current) onClose();
        return;
      }

      if (mountedRef.current) {
        setRemainingIds(failedItems.map((item) => item.id));
        setError(
          t(
            "modal.batchDeletePartial",
            {
              succeeded: succeededIds.length,
              failed: failedItems.length,
              details: failedItems.map((item) => item.detail).join(", "),
            },
            localeRef.current,
          ),
        );
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) setDeleting(false);
    }
  };

  return (
    <ModalDialog
      id="batch-delete-modal"
      title={t("projects.deleteModalTitle", undefined, locale)}
      locale={locale}
      isTopmost={isTopmost}
      onClose={safeClose}
    >
      <p className="muted-text">
        {t("modal.confirmBatchDelete", { count: remainingIds.length }, locale)}
      </p>
      <p className="muted-text">{t("modal.deleteWarning", undefined, locale)}</p>

      {error ? (
        <div className="notice-box notice-error" role="alert" data-testid="batch-delete-error">
          {error}
        </div>
      ) : null}

      <div className="form-row-inline">
        <button
          type="button"
          className="btn-danger"
          disabled={deleting || remainingIds.length === 0}
          data-testid="batch-delete-confirm"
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
