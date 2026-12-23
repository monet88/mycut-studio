import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { apiClient, type ApiClient } from "../api/client";
import { t, type Locale } from "../i18n";
import { navigateToEditor } from "../platform/bridge";
import { generateDefaultProjectName, projectsStore } from "../state/projects";
import { ModalDialog } from "./ModalDialog";

const MAX_IMPORT_ZIP_BYTES = 2 * 1024 ** 3;

export interface CreateProjectModalProps {
  api?: ApiClient;
  locale: Locale;
  initialMode?: "create" | "import";
  isTopmost?: boolean;
  onClose: () => void;
  onNavigateProject?: (projectId: string) => void;
}

export function CreateProjectModal({
  api = apiClient,
  locale,
  initialMode = "create",
  isTopmost = true,
  onClose,
  onNavigateProject = navigateToEditor,
}: CreateProjectModalProps) {
  const [mode, setMode] = useState<"create" | "import">(initialMode);
  const [projectName, setProjectName] = useState(() =>
    generateDefaultProjectName(projectsStore.getState().projects.map((p) => p.name)),
  );
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [zipProjectName, setZipProjectName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirtyRef = useRef(false);
  const submittingRef = useRef(false);
  const importControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      importControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api
      .listProjects(controller.signal)
      .then((res) => {
        if (
          controller.signal.aborted ||
          !mountedRef.current ||
          dirtyRef.current ||
          submittingRef.current
        ) {
          return;
        }
        const freshDefault = generateDefaultProjectName(res.projects.map((p) => p.name));
        setProjectName(freshDefault);
      })
      .catch(() => {
        // Keep the initial in-memory default name if refresh fails.
      });
    return () => {
      controller.abort();
    };
  }, [api]);

  const safeClose = useCallback(() => {
    if (!submittingRef.current) onClose();
  }, [onClose]);

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;
    const trimmed = projectName.trim();
    const finalName =
      trimmed || generateDefaultProjectName(projectsStore.getState().projects.map((p) => p.name));

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    let navigated = false;
    try {
      const res = await api.createProject({ name: finalName });
      projectsStore.dispatch({ type: "upsert_project", project: res.project });
      if (mountedRef.current) {
        onNavigateProject(res.project.id);
        navigated = true;
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error && err.message
            ? err.message
            : t("modal.createFailed", undefined, localeRef.current),
        );
      }
    } finally {
      if (!navigated) {
        submittingRef.current = false;
        if (mountedRef.current) setSubmitting(false);
      }
    }
  };

  const handleImportSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;
    if (!zipFile) {
      setError(t("modal.zipFileRequired", undefined, localeRef.current));
      return;
    }
    if (zipFile.size <= 0) {
      setError(t("modal.zipFileEmpty", undefined, localeRef.current));
      return;
    }
    if (zipFile.size > MAX_IMPORT_ZIP_BYTES) {
      setError(t("modal.zipFileTooLarge", undefined, localeRef.current));
      return;
    }

    const trimmedName = zipProjectName.trim();
    const controller = new AbortController();
    importControllerRef.current?.abort();
    importControllerRef.current = controller;
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    let navigated = false;
    try {
      const res = await api.importProjectZip(zipFile, {
        fileName: zipFile.name,
        ...(trimmedName ? { projectName: trimmedName } : {}),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      projectsStore.dispatch({ type: "upsert_project", project: res.project });
      if (mountedRef.current) {
        onNavigateProject(res.project.id);
        navigated = true;
      }
    } catch (err) {
      if (!controller.signal.aborted && mountedRef.current) {
        setError(
          err instanceof Error && err.message
            ? err.message
            : t("modal.importFailed", undefined, localeRef.current),
        );
      }
    } finally {
      if (importControllerRef.current === controller) {
        importControllerRef.current = null;
      }
      if (!navigated) {
        submittingRef.current = false;
        if (mountedRef.current) setSubmitting(false);
      }
    }
  };

  return (
    <ModalDialog
      id="create-project-modal"
      title={t("projects.createModalTitle", undefined, locale)}
      locale={locale}
      isTopmost={isTopmost}
      onClose={safeClose}
    >
      <div
        className="modal-tabs"
        role="tablist"
        aria-label={t("modal.tabsAria", undefined, locale)}
      >
        <button
          type="button"
          id="create-tab-new"
          role="tab"
          aria-selected={mode === "create"}
          aria-controls="create-panel-new"
          className={`modal-tab${mode === "create" ? " modal-tab-active" : ""}`}
          data-testid="create-tab-new"
          disabled={submitting}
          onClick={() => {
            setMode("create");
            setError(null);
          }}
        >
          {t("modal.createTab", undefined, locale)}
        </button>
        <button
          type="button"
          id="create-tab-import"
          role="tab"
          aria-selected={mode === "import"}
          aria-controls="create-panel-import"
          className={`modal-tab${mode === "import" ? " modal-tab-active" : ""}`}
          data-testid="create-tab-import"
          disabled={submitting}
          onClick={() => {
            setMode("import");
            setError(null);
          }}
        >
          {t("modal.importZipTab", undefined, locale)}
        </button>
      </div>

      <form
        id="create-panel-new"
        role="tabpanel"
        aria-labelledby="create-tab-new"
        hidden={mode !== "create"}
        onSubmit={(event) => void handleCreateSubmit(event)}
        className="form-field"
      >
        {error && mode === "create" ? (
          <div className="notice-box notice-error" role="alert" data-testid="create-project-error">
            {error}
          </div>
        ) : null}

        <label className="form-field">
          <span className="form-label">{t("modal.projectNameLabel", undefined, locale)}</span>
          <input
            type="text"
            className="form-input"
            value={projectName}
            placeholder={t("modal.projectNamePlaceholder", undefined, locale)}
            disabled={submitting}
            data-testid="create-project-name"
            onChange={(event) => {
              dirtyRef.current = true;
              setProjectName(event.target.value);
            }}
          />
        </label>

        <div className="form-row-inline">
          <button
            type="submit"
            className="btn-primary"
            disabled={submitting}
            data-testid="create-project-submit"
          >
            {submitting
              ? t("modal.creating", undefined, locale)
              : t("modal.createSubmit", undefined, locale)}
          </button>
          <button type="button" className="btn-secondary" disabled={submitting} onClick={safeClose}>
            {t("common.cancel", undefined, locale)}
          </button>
        </div>
      </form>

      <form
        id="create-panel-import"
        role="tabpanel"
        aria-labelledby="create-tab-import"
        hidden={mode !== "import"}
        onSubmit={(event) => void handleImportSubmit(event)}
        className="form-field"
      >
        {error && mode === "import" ? (
          <div className="notice-box notice-error" role="alert" data-testid="import-zip-error">
            {error}
          </div>
        ) : null}

        <label className="form-field">
          <span className="form-label">{t("modal.zipFileLabel", undefined, locale)}</span>
          <input
            type="file"
            accept=".zip,application/zip"
            className="form-input"
            disabled={submitting}
            data-testid="import-zip-file"
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              setZipFile(file);
              setError(null);
            }}
          />
          <span className="muted-text">{t("modal.zipFileHint", undefined, locale)}</span>
        </label>

        <label className="form-field">
          <span className="form-label">{t("modal.zipProjectNameOptional", undefined, locale)}</span>
          <input
            type="text"
            className="form-input"
            value={zipProjectName}
            placeholder={t("modal.projectNamePlaceholder", undefined, locale)}
            disabled={submitting}
            data-testid="import-zip-name"
            onChange={(event) => setZipProjectName(event.target.value)}
          />
        </label>

        <div className="form-row-inline">
          <button
            type="submit"
            className="btn-primary"
            disabled={submitting}
            data-testid="import-zip-submit"
          >
            {submitting
              ? t("modal.importing", undefined, locale)
              : t("modal.importSubmit", undefined, locale)}
          </button>
          <button type="button" className="btn-secondary" disabled={submitting} onClick={safeClose}>
            {t("common.cancel", undefined, locale)}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
