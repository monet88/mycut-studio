import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { FootageProjectSummary } from "../../../../shared/contracts/http/schemas";
import type { ApiClient } from "../../api/client";
import {
  CopyIcon,
  EditIcon,
  FilmIcon,
  PlusIcon,
  RefreshIcon,
  TrashIcon,
} from "../../components/icons";
import { ModalDialog } from "../../components/ModalDialog";
import { t, type Locale } from "../../i18n";
import {
  getDefaultFootageProjectName,
  isFootageServiceUnavailable,
  resolveSafeFootageCoverUrl,
  type FootageStore,
} from "./footageStore";

function formatProjectDate(raw: string | undefined, locale: Locale): string {
  if (!raw) return "";
  const date = new Date(raw);
  if (!Number.isFinite(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date);
  } catch {
    return "";
  }
}

function formatMutationError(err: unknown, locale: Locale): string {
  if (isFootageServiceUnavailable(err)) {
    return t("footage.serviceUnavailable", undefined, locale);
  }
  const message =
    err instanceof Error && err.message ? err.message : t("footage.loadError", undefined, locale);
  return t("footage.actionError", { message }, locale);
}

type ActiveModal =
  | { type: "create" }
  | { type: "rename"; project: FootageProjectSummary }
  | { type: "delete"; project: FootageProjectSummary }
  | { type: "batch_delete"; ids: string[] }
  | null;

export interface FootageProjectListProps {
  api: ApiClient;
  locale: Locale;
  store: FootageStore;
  onRefresh: () => Promise<void>;
  onOpenProject: (project: FootageProjectSummary) => void;
}

export function FootageProjectList({
  api,
  locale,
  store,
  onRefresh,
  onOpenProject,
}: FootageProjectListProps) {
  const projects = store.useStore((s) => s.projects);
  const loading = store.useStore((s) => s.projectsLoading);
  const loadError = store.useStore((s) => s.projectsError);
  const projectFilter = store.useStore((s) => s.projectFilter);
  const selectedIds = store.useStore((s) => s.selectedProjectIds);

  const [modal, setModal] = useState<ActiveModal>(null);
  const [nameInput, setNameInput] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [failedThumbs, setFailedThumbs] = useState<ReadonlySet<string>>(() => new Set());
  const [sortBy, setSortBy] = useState<"updatedDesc" | "updatedAsc" | "nameAsc" | "nameDesc">("updatedDesc");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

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

  const visibleProjects = useMemo(() => {
    const needle = projectFilter.trim().toLowerCase();
    const filtered = needle
      ? projects.filter((p) => p.name.toLowerCase().includes(needle))
      : [...projects];
    filtered.sort((a, b) => {
      if (sortBy === "nameAsc") return a.name.localeCompare(b.name);
      if (sortBy === "nameDesc") return b.name.localeCompare(a.name);
      const aTime = Date.parse(a.updatedAt ?? a.createdAt ?? "") || 0;
      const bTime = Date.parse(b.updatedAt ?? b.createdAt ?? "") || 0;
      return sortBy === "updatedAsc" ? aTime - bTime : bTime - aTime;
    });
    return filtered;
  }, [projects, projectFilter, sortBy]);

  const openCreateModal = () => {
    setNameInput(getDefaultFootageProjectName(store.getState().projects));
    setModalError(null);
    setModal({ type: "create" });
  };

  const openRenameModal = (project: FootageProjectSummary) => {
    setNameInput(project.name);
    setModalError(null);
    setModal({ type: "rename", project });
  };

  const openDeleteModal = (project: FootageProjectSummary) => {
    setModalError(null);
    setModal({ type: "delete", project });
  };

  const openBatchDeleteModal = () => {
    if (selectedIds.length === 0) return;
    setModalError(null);
    setModal({ type: "batch_delete", ids: [...selectedIds] });
  };

  const closeModal = () => {
    if (submittingRef.current) return;
    setModal(null);
    setModalError(null);
  };

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;
    const finalName =
      nameInput.trim() || getDefaultFootageProjectName(store.getState().projects);
    submittingRef.current = true;
    setSubmitting(true);
    setModalError(null);
    setBannerError(null);
    setNotice(null);
    try {
      const res = await api.createFootageProject(finalName);
      const created: FootageProjectSummary = {
        id: res.project.id,
        name: res.project.name || finalName,
        projectDir: res.project.projectDir,
        createdAt: res.project.createdAt,
        updatedAt: res.project.updatedAt,
        clipCount: Array.isArray(res.project.cuts) ? res.project.cuts.length : 0,
        cutsCount: Array.isArray(res.project.cuts) ? res.project.cuts.length : 0,
      };
      store.dispatch({ type: "upsert_project", project: created });
      if (mountedRef.current) {
        setModal(null);
        setNotice(t("footage.createSuccess", { name: created.name }, localeRef.current));
      }
    } catch (err) {
      if (mountedRef.current) {
        const msg = formatMutationError(err, localeRef.current);
        setModalError(msg);
        if (isFootageServiceUnavailable(err)) setBannerError(msg);
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) setSubmitting(false);
    }
  };

  const handleRenameSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || modal?.type !== "rename") return;
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setModalError(t("footage.projectNameRequired", undefined, localeRef.current));
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setModalError(null);
    setBannerError(null);
    setNotice(null);
    try {
      const res = await api.renameFootageProject(modal.project.id, trimmed);
      const nextName = res.project.name || trimmed;
      store.dispatch({
        type: "upsert_project",
        project: { ...modal.project, name: nextName, updatedAt: res.project.updatedAt ?? new Date().toISOString() },
      });
      if (mountedRef.current) {
        setModal(null);
        setNotice(t("footage.renameSuccess", { name: nextName }, localeRef.current));
      }
    } catch (err) {
      if (mountedRef.current) {
        const msg = formatMutationError(err, localeRef.current);
        setModalError(msg);
        if (isFootageServiceUnavailable(err)) setBannerError(msg);
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) setSubmitting(false);
    }
  };

  const handleDuplicate = async (project: FootageProjectSummary) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setBannerError(null);
    setNotice(null);
    try {
      const res = await api.duplicateFootageProject(project.id);
      const copy: FootageProjectSummary = {
        id: res.project.id,
        name: res.project.name || `${project.name} (Copy)`,
        projectDir: res.project.projectDir,
        createdAt: res.project.createdAt,
        updatedAt: res.project.updatedAt,
        clipCount: Array.isArray(res.project.cuts) ? res.project.cuts.length : project.clipCount,
        cutsCount: Array.isArray(res.project.cuts) ? res.project.cuts.length : project.cutsCount,
      };
      store.dispatch({ type: "upsert_project", project: copy });
      if (mountedRef.current) {
        setNotice(t("footage.duplicateSuccess", { name: copy.name }, localeRef.current));
      }
    } catch (err) {
      if (mountedRef.current) {
        setBannerError(formatMutationError(err, localeRef.current));
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) setSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (submittingRef.current || modal?.type !== "delete") return;
    submittingRef.current = true;
    setSubmitting(true);
    setModalError(null);
    setBannerError(null);
    setNotice(null);
    try {
      await api.deleteFootageProject(modal.project.id);
      store.dispatch({ type: "remove_projects", ids: [modal.project.id] });
      if (mountedRef.current) {
        setModal(null);
        setNotice(t("footage.deleteSuccess", undefined, localeRef.current));
      }
    } catch (err) {
      if (mountedRef.current) {
        const msg = formatMutationError(err, localeRef.current);
        setModalError(msg);
        if (isFootageServiceUnavailable(err)) setBannerError(msg);
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) setSubmitting(false);
    }
  };

  const handleBatchDeleteConfirm = async () => {
    if (submittingRef.current || modal?.type !== "batch_delete" || modal.ids.length === 0) return;
    submittingRef.current = true;
    setSubmitting(true);
    setModalError(null);
    setBannerError(null);
    setNotice(null);
    try {
      const res = await api.batchDeleteFootageProjects(modal.ids);
      if (res.deletedIds.length > 0) {
        store.dispatch({ type: "remove_projects", ids: res.deletedIds });
      }
      if (mountedRef.current) {
        if (res.failedIds.length > 0) {
          setModalError(
            t(
              "footage.batchDeletePartial",
              { deleted: res.deletedIds.length, failed: res.failedIds.length },
              localeRef.current,
            ),
          );
          setModal({ type: "batch_delete", ids: res.failedIds });
        } else {
          setModal(null);
          setNotice(
            t("footage.batchDeleteSuccess", { count: res.deletedIds.length }, localeRef.current),
          );
        }
      }
    } catch (err) {
      if (mountedRef.current) {
        const msg = formatMutationError(err, localeRef.current);
        setModalError(msg);
        if (isFootageServiceUnavailable(err)) setBannerError(msg);
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) setSubmitting(false);
    }
  };

  const markThumbFailed = (url: string) => {
    setFailedThumbs((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  };

  const displayError = bannerError ?? loadError;

  return (
    <div className="footage-workspace" data-testid="footage-project-list">
      <button
        type="button"
        className="hero-banner"
        disabled={submitting}
        data-testid="footage-create-btn"
        onClick={openCreateModal}
      >
        <span className="hero-banner-icon" aria-hidden="true">
          <PlusIcon width={15} height={15} />
        </span>
        <span className="hero-banner-label">{t("footage.createProject", undefined, locale)}</span>
      </button>

      {displayError ? (
        <div className="notice-box notice-error" role="alert" data-testid="footage-error-banner">
          {displayError}
        </div>
      ) : null}

      {notice ? (
        <div className="notice-box notice-success" role="status" data-testid="footage-notice-banner">
          {notice}
        </div>
      ) : null}

      <div className="footage-toolbar">
        <div className="projects-heading-group">
          <h1 className="footage-title">{t("footage.title", undefined, locale)}</h1>
          <span className="projects-count">{projects.length}</span>
        </div>
        <div className="footage-header-actions">
          <input
            type="search"
            className="form-input footage-search-input"
            value={projectFilter}
            placeholder={t("footage.searchProjectsPlaceholder", undefined, locale)}
            aria-label={t("footage.searchProjectsAria", undefined, locale)}
            data-testid="footage-projects-search"
            onChange={(event) =>
              store.dispatch({ type: "set_project_filter", filter: event.target.value })
            }
          />
          <select
            className="form-select footage-sort-select"
            value={sortBy}
            aria-label={t("footage.sortLabel", undefined, locale)}
            data-testid="footage-sort-select"
            onChange={(event) =>
              setSortBy(
                event.target.value as "updatedDesc" | "updatedAsc" | "nameAsc" | "nameDesc",
              )
            }
          >
            <option value="updatedDesc">{t("footage.sortUpdatedDesc", undefined, locale)}</option>
            <option value="updatedAsc">{t("footage.sortUpdatedAsc", undefined, locale)}</option>
            <option value="nameAsc">{t("footage.sortNameAsc", undefined, locale)}</option>
            <option value="nameDesc">{t("footage.sortNameDesc", undefined, locale)}</option>
          </select>
          <div className="footage-view-toggle" role="group" aria-label={t("footage.viewGrid", undefined, locale)}>
            <button
              type="button"
              className={`dash-icon-btn${viewMode === "grid" ? " footage-view-btn-active" : ""}`}
              aria-pressed={viewMode === "grid"}
              aria-label={t("footage.viewGrid", undefined, locale)}
              title={t("footage.viewGrid", undefined, locale)}
              data-testid="footage-view-grid-btn"
              onClick={() => setViewMode("grid")}
            >
              ▦
            </button>
            <button
              type="button"
              className={`dash-icon-btn${viewMode === "list" ? " footage-view-btn-active" : ""}`}
              aria-pressed={viewMode === "list"}
              aria-label={t("footage.viewList", undefined, locale)}
              title={t("footage.viewList", undefined, locale)}
              data-testid="footage-view-list-btn"
              onClick={() => setViewMode("list")}
            >
              ☰
            </button>
          </div>
          <button
            type="button"
            className="dash-icon-btn"
            aria-label={t("footage.refresh", undefined, locale)}
            title={t("footage.refresh", undefined, locale)}
            disabled={loading || submitting}
            data-testid="footage-refresh-btn"
            onClick={() => {
              setBannerError(null);
              void onRefresh();
            }}
          >
            <RefreshIcon width={14} height={14} />
          </button>
        </div>
      </div>

      {selectedIds.length > 0 ? (
        <div className="footage-selection-bar" data-testid="footage-selection-bar">
          <span>{t("footage.selectedCount", { count: selectedIds.length }, locale)}</span>
          <div className="footage-card-actions">
            <button
              type="button"
              className="btn-secondary"
              disabled={submitting}
              data-testid="footage-clear-selection-btn"
              onClick={() => store.dispatch({ type: "clear_project_selection" })}
            >
              {t("footage.clearSelection", undefined, locale)}
            </button>
            <button
              type="button"
              className="btn-danger"
              disabled={submitting}
              data-testid="footage-batch-delete-btn"
              onClick={openBatchDeleteModal}
            >
              <TrashIcon width={14} height={14} />
              <span>{t("footage.batchDelete", undefined, locale)}</span>
            </button>
          </div>
        </div>
      ) : null}

      {loading && projects.length === 0 ? (
        <div className="footage-state-box" role="status" data-testid="footage-loading">
          <p className="muted-text">{t("common.loading", undefined, locale)}</p>
        </div>
      ) : projects.length === 0 ? (
        loadError ? null : (
          <div className="footage-state-box" data-testid="footage-empty">
            <FilmIcon />
            <h2 className="footage-card-title">{t("footage.emptyTitle", undefined, locale)}</h2>
          </div>
        )
      ) : visibleProjects.length === 0 ? (
        <div className="footage-state-box" data-testid="footage-no-results">
          <h2 className="footage-card-title">{t("footage.noResultsTitle", undefined, locale)}</h2>
          <p className="muted-text">{t("footage.noResultsDesc", undefined, locale)}</p>
          <button
            type="button"
            className="btn-secondary"
            data-testid="footage-clear-filter-btn"
            onClick={() => store.dispatch({ type: "set_project_filter", filter: "" })}
          >
            {t("footage.clearSearch", undefined, locale)}
          </button>
        </div>
      ) : (
        <div
          className={`footage-project-grid${viewMode === "list" ? " footage-project-list-view" : ""}`}
          data-testid="footage-projects-grid"
        >
          {visibleProjects.map((project) => {
            const isSelected = selectedIds.includes(project.id);
            const coverUrl = resolveSafeFootageCoverUrl(project.thumbnail);
            const showCover = Boolean(coverUrl) && !failedThumbs.has(coverUrl!);
            const clipCount = project.clipCount ?? project.cutsCount ?? 0;
            const dateLabel = formatProjectDate(project.updatedAt ?? project.createdAt, locale);

            return (
              <article
                key={project.id}
                className={`footage-project-card${isSelected ? " footage-project-card-selected" : ""}`}
                data-testid={`footage-project-card-${project.id}`}
              >
                <div className="footage-project-thumb">
                  {showCover ? (
                    <img
                      src={coverUrl!}
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                      onError={() => markThumbFailed(coverUrl!)}
                    />
                  ) : (
                    <FilmIcon />
                  )}
                </div>
                <div className="footage-project-body">
                  <div className="footage-project-title-row">
                    <input
                      type="checkbox"
                      className="footage-project-checkbox"
                      checked={isSelected}
                      aria-label={t("footage.selectProjectAria", { name: project.name }, locale)}
                      data-testid={`footage-project-select-${project.id}`}
                      onChange={() =>
                        store.dispatch({ type: "toggle_project_selection", id: project.id })
                      }
                    />
                    <h2
                      className="footage-project-name"
                      title={project.name}
                      data-testid={`footage-project-title-${project.id}`}
                    >
                      {project.name}
                    </h2>
                  </div>
                  <div className="footage-project-meta">
                    {t("footage.clipCount", { count: clipCount }, locale)}
                    {dateLabel
                      ? ` · ${t("footage.updatedLabel", { date: dateLabel }, locale)}`
                      : ""}
                  </div>
                  <div className="footage-card-actions">
                    <button
                      type="button"
                      className="btn-secondary"
                      data-testid={`footage-open-btn-${project.id}`}
                      onClick={() => onOpenProject(project)}
                    >
                      {t("footage.openProject", undefined, locale)}
                    </button>
                    <button
                      type="button"
                      className="dash-icon-btn"
                      aria-label={t("footage.rename", undefined, locale)}
                      title={t("footage.rename", undefined, locale)}
                      disabled={submitting}
                      data-testid={`footage-rename-btn-${project.id}`}
                      onClick={() => openRenameModal(project)}
                    >
                      <EditIcon />
                    </button>
                    <button
                      type="button"
                      className="dash-icon-btn"
                      aria-label={t("footage.duplicate", undefined, locale)}
                      title={t("footage.duplicate", undefined, locale)}
                      disabled={submitting}
                      data-testid={`footage-duplicate-btn-${project.id}`}
                      onClick={() => void handleDuplicate(project)}
                    >
                      <CopyIcon />
                    </button>
                    <button
                      type="button"
                      className="dash-icon-btn"
                      aria-label={t("footage.delete", undefined, locale)}
                      title={t("footage.delete", undefined, locale)}
                      disabled={submitting}
                      data-testid={`footage-delete-btn-${project.id}`}
                      onClick={() => openDeleteModal(project)}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {modal?.type === "create" ? (
        <ModalDialog
          id="footage-create-modal"
          title={t("footage.createModalTitle", undefined, locale)}
          locale={locale}
          onClose={closeModal}
        >
          <form className="form-field" onSubmit={(e) => void handleCreateSubmit(e)}>
            {modalError ? (
              <div className="notice-box notice-error" role="alert" data-testid="footage-modal-error">
                {modalError}
              </div>
            ) : null}
            <label className="form-field">
              <span className="form-label">{t("footage.projectNameLabel", undefined, locale)}</span>
              <input
                type="text"
                className="form-input"
                value={nameInput}
                placeholder={t("footage.projectNamePlaceholder", undefined, locale)}
                disabled={submitting}
                data-testid="footage-create-name-input"
                onChange={(e) => setNameInput(e.target.value)}
              />
            </label>
            <div className="form-row-inline">
              <button
                type="submit"
                className="btn-primary"
                disabled={submitting}
                data-testid="footage-create-submit"
              >
                {submitting
                  ? t("footage.creating", undefined, locale)
                  : t("footage.createProject", undefined, locale)}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={submitting}
                onClick={closeModal}
              >
                {t("common.cancel", undefined, locale)}
              </button>
            </div>
          </form>
        </ModalDialog>
      ) : null}

      {modal?.type === "rename" ? (
        <ModalDialog
          id="footage-rename-modal"
          title={t("footage.renameModalTitle", undefined, locale)}
          locale={locale}
          onClose={closeModal}
        >
          <form className="form-field" onSubmit={(e) => void handleRenameSubmit(e)}>
            {modalError ? (
              <div className="notice-box notice-error" role="alert" data-testid="footage-modal-error">
                {modalError}
              </div>
            ) : null}
            <label className="form-field">
              <span className="form-label">{t("footage.projectNameLabel", undefined, locale)}</span>
              <input
                type="text"
                className="form-input"
                value={nameInput}
                placeholder={t("footage.projectNamePlaceholder", undefined, locale)}
                disabled={submitting}
                data-testid="footage-rename-name-input"
                onChange={(e) => setNameInput(e.target.value)}
              />
            </label>
            <div className="form-row-inline">
              <button
                type="submit"
                className="btn-primary"
                disabled={submitting}
                data-testid="footage-rename-submit"
              >
                {submitting
                  ? t("footage.saving", undefined, locale)
                  : t("footage.rename", undefined, locale)}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={submitting}
                onClick={closeModal}
              >
                {t("common.cancel", undefined, locale)}
              </button>
            </div>
          </form>
        </ModalDialog>
      ) : null}

      {modal?.type === "delete" ? (
        <ModalDialog
          id="footage-delete-modal"
          title={t("footage.deleteModalTitle", undefined, locale)}
          locale={locale}
          onClose={closeModal}
        >
          <p className="muted-text">
            {t("footage.confirmDelete", { name: modal.project.name }, locale)}
          </p>
          <p className="muted-text">{t("footage.deleteWarning", undefined, locale)}</p>
          {modalError ? (
            <div className="notice-box notice-error" role="alert" data-testid="footage-modal-error">
              {modalError}
            </div>
          ) : null}
          <div className="form-row-inline">
            <button
              type="button"
              className="btn-danger"
              disabled={submitting}
              data-testid="footage-delete-confirm"
              onClick={() => void handleDeleteConfirm()}
            >
              {submitting
                ? t("footage.deleting", undefined, locale)
                : t("footage.delete", undefined, locale)}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={submitting}
              onClick={closeModal}
            >
              {t("common.cancel", undefined, locale)}
            </button>
          </div>
        </ModalDialog>
      ) : null}

      {modal?.type === "batch_delete" ? (
        <ModalDialog
          id="footage-batch-delete-modal"
          title={t("footage.batchDeleteModalTitle", undefined, locale)}
          locale={locale}
          onClose={closeModal}
        >
          <p className="muted-text">
            {t("footage.confirmBatchDelete", { count: modal.ids.length }, locale)}
          </p>
          <p className="muted-text">{t("footage.deleteWarning", undefined, locale)}</p>
          {modalError ? (
            <div className="notice-box notice-error" role="alert" data-testid="footage-modal-error">
              {modalError}
            </div>
          ) : null}
          <div className="form-row-inline">
            <button
              type="button"
              className="btn-danger"
              disabled={submitting}
              data-testid="footage-batch-delete-confirm"
              onClick={() => void handleBatchDeleteConfirm()}
            >
              {submitting
                ? t("footage.deleting", undefined, locale)
                : t("footage.delete", undefined, locale)}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={submitting}
              onClick={closeModal}
            >
              {t("common.cancel", undefined, locale)}
            </button>
          </div>
        </ModalDialog>
      ) : null}
    </div>
  );
}
