import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import type { Project } from "../../../shared/contracts/domain/project";
import { ProjectListResponseSchema } from "../../../shared/contracts/http/schemas";
import { apiClient, type ApiClient } from "../api/client";
import { clearWaveformCache } from "../features/editor/timeline/mediaCacheHooks";
import { t, type Locale } from "../i18n";
import { isSafeProjectThumbnailUrl, navigateToEditor } from "../platform/bridge";
import {
  getProjectModifiedMs,
  projectsStore,
  useVisibleProjects,
  type ProjectSortBy,
} from "../state/projects";
import { settingsAuthStore } from "../state/settings";
import { uiStore } from "../state/ui";
import {
  CheckIcon,
  CopyIcon,
  EditIcon,
  EraserIcon,
  FilmIcon,
  FolderOpenIcon,
  GridIcon,
  ListIcon,
  MoreVerticalIcon,
  PlusIcon,
  SearchFilmIcon,
  TrashIcon,
} from "./icons";

const LOW_RAM_THUMB_CAP = 12;
const NORMAL_RAM_THUMB_CAP = 40;
const TOUCH_OPEN_TIMEOUT_MS = 1500;
const MENU_FLIP_THRESHOLD_PX = 220;

function formatProjectSize(sizeFormatted?: string): string {
  return sizeFormatted || "0.0M";
}

function formatDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatModifiedDate(project: Project, locale: Locale): string {
  const ms = getProjectModifiedMs(project);
  if (!ms) return "";
  try {
    return new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date(ms));
  } catch {
    return "";
  }
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  const ce = target.closest("[contenteditable]");
  return Boolean(ce && ce.getAttribute("contenteditable")?.toLowerCase() !== "false");
}

interface CacheInfoState {
  projectId: string | null;
  loading: boolean;
  formattedSize: string | null;
}

interface FeedbackState {
  kind: "success" | "error";
  message: string;
}

export interface ProjectsSectionProps {
  api?: ApiClient;
  locale: Locale;
  onNavigateProject?: (projectId: string) => void;
}

export function ProjectsSection({
  api = apiClient,
  locale,
  onNavigateProject = navigateToEditor,
}: ProjectsSectionProps) {
  const projects = projectsStore.useStore((s) => s.projects);
  const loading = projectsStore.useStore((s) => s.loading);
  const error = projectsStore.useStore((s) => s.error);
  const searchQuery = projectsStore.useStore((s) => s.searchQuery);
  const sortBy = projectsStore.useStore((s) => s.sortBy);
  const viewMode = projectsStore.useStore((s) => s.viewMode);
  const selectedIds = projectsStore.useStore((s) => s.selectedIds);
  const isLowRamDevice = settingsAuthStore.useStore((s) => s.isLowRamDevice);
  const modalCount = uiStore.useStore((s) => s.modals.length);
  const visibleProjects = useVisibleProjects(projectsStore);

  const [failedThumbUrls, setFailedThumbUrls] = useState<ReadonlySet<string>>(() => new Set());
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuFlipUp, setMenuFlipUp] = useState(false);
  const [cacheInfo, setCacheInfo] = useState<CacheInfoState>({
    projectId: null,
    loading: false,
    formattedSize: null,
  });
  const [busyProjectIds, setBusyProjectIds] = useState<ReadonlySet<string>>(() => new Set());
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const bootPromiseRef = useRef<{ consumed: boolean; promise: Promise<unknown> | undefined }>({
    consumed: false,
    promise: undefined,
  });
  const decodedUrlsRef = useRef<Set<string>>(new Set());
  const activeImagesRef = useRef<Map<HTMLImageElement, string>>(new Map());
  const activeLoadControllerRef = useRef<AbortController | null>(null);
  const openMenuRef = useRef<HTMLDivElement | null>(null);
  const openMenuAnchorRef = useRef<HTMLDivElement | null>(null);
  const openTriggerRef = useRef<HTMLButtonElement | null>(null);
  const openMenuIdRef = useRef<string | null>(null);
  openMenuIdRef.current = openMenuId;
  const openReqRef = useRef(0);
  const busyProjectIdsRef = useRef<Set<string>>(new Set());
  const visibleProjectsRef = useRef<Project[]>(visibleProjects);
  visibleProjectsRef.current = visibleProjects;
  const mountedRef = useRef(true);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const visibleIdSet = new Set(visibleProjects.map((project) => project.id));
  const visibleSelectedIds = selectedIds.filter((id) => visibleIdSet.has(id));
  const selectedIdSet = new Set(visibleSelectedIds);

  const fetchFromApi = useCallback(
    async (controller: AbortController, startProjects: Project[] = projectsStore.getState().projects) => {
      try {
        const res = await api.listProjects(controller.signal);
        if (controller.signal.aborted || !mountedRef.current) return;
        if (projectsStore.getState().projects === startProjects) {
          projectsStore.dispatch({ type: "set_projects", projects: res.projects });
        }
        projectsStore.dispatch({ type: "set_error", error: null });
      } catch (err) {
        if (controller.signal.aborted || !mountedRef.current) return;
        const message =
          err instanceof Error && err.message
            ? err.message
            : t("projects.loadError", undefined, localeRef.current);
        projectsStore.dispatch({ type: "set_error", error: message });
      } finally {
        if (!controller.signal.aborted && mountedRef.current) {
          projectsStore.dispatch({ type: "set_loading", loading: false });
        }
      }
    },
    [api],
  );

  const handleRetry = useCallback(() => {
    activeLoadControllerRef.current?.abort();
    const controller = new AbortController();
    activeLoadControllerRef.current = controller;
    projectsStore.dispatch({ type: "set_loading", loading: true });
    projectsStore.dispatch({ type: "set_error", error: null });
    void fetchFromApi(controller);
  }, [fetchFromApi]);

  useEffect(() => {
    mountedRef.current = true;
    const controller = new AbortController();
    activeLoadControllerRef.current = controller;

    // Capture and clear boot prefetch once so StrictMode remounts reuse the same promise without refetching.
    if (!bootPromiseRef.current.consumed) {
      bootPromiseRef.current.consumed = true;
      bootPromiseRef.current.promise =
        typeof window !== "undefined" ? window.__catcutBootProjectsPromise : undefined;
      if (typeof window !== "undefined") {
        window.__catcutBootProjectsPromise = undefined;
      }
    }

    const prefetchedPromise = bootPromiseRef.current.promise;
    const startProjects = projectsStore.getState().projects;
    projectsStore.dispatch({ type: "set_loading", loading: true });
    projectsStore.dispatch({ type: "set_error", error: null });

    if (prefetchedPromise) {
      prefetchedPromise
        .then((raw) => {
          if (controller.signal.aborted || !mountedRef.current) return;
          const parsed = ProjectListResponseSchema.safeParse(raw);
          if (parsed.success) {
            if (projectsStore.getState().projects === startProjects) {
              projectsStore.dispatch({ type: "set_projects", projects: parsed.data.projects });
            }
            projectsStore.dispatch({ type: "set_error", error: null });
            projectsStore.dispatch({ type: "set_loading", loading: false });
            return;
          }
          return fetchFromApi(controller, startProjects);
        })
        .catch(() => {
          if (controller.signal.aborted || !mountedRef.current) return;
          return fetchFromApi(controller, startProjects);
        })
        .finally(() => {
          if (bootPromiseRef.current.promise === prefetchedPromise) {
            bootPromiseRef.current.promise = undefined;
          }
        });
    } else {
      void fetchFromApi(controller, startProjects);
    }

    return () => {
      mountedRef.current = false;
      openReqRef.current += 1;
      controller.abort();
      if (activeLoadControllerRef.current === controller) {
        activeLoadControllerRef.current = null;
      }
    };
  }, [fetchFromApi]);

  useEffect(() => {
    const cap = isLowRamDevice ? LOW_RAM_THUMB_CAP : NORMAL_RAM_THUMB_CAP;
    const decoded = decodedUrlsRef.current;
    const activeImages = activeImagesRef.current;
    if (decoded.size >= cap) return;

    for (const project of visibleProjects) {
      if (decoded.size >= cap) break;
      const url = project.thumbnailUrl?.trim();
      if (!url || !isSafeProjectThumbnailUrl(url) || decoded.has(url)) continue;
      decoded.add(url);
      const img = new Image();
      img.decoding = "async";
      activeImages.set(img, url);
      const cleanup = () => {
        img.onload = null;
        img.onerror = null;
        activeImages.delete(img);
      };
      img.onload = cleanup;
      img.onerror = () => {
        cleanup();
        if (mountedRef.current) {
          setFailedThumbUrls((prev) => {
            if (prev.has(url)) return prev;
            const next = new Set(prev);
            next.add(url);
            return next;
          });
        }
      };
      img.src = url;
      if (typeof img.decode === "function") {
        img.decode().catch(() => {});
      }
    }
  }, [visibleProjects, isLowRamDevice]);

  useEffect(() => {
    const activeImages = activeImagesRef.current;
    const decoded = decodedUrlsRef.current;
    return () => {
      for (const [img, url] of activeImages) {
        img.onload = null;
        img.onerror = null;
        img.src = "";
        decoded.delete(url);
      }
      activeImages.clear();
    };
  }, []);

  // Close open menu if any modal opens on top of the workspace.
  useEffect(() => {
    if (modalCount > 0) setOpenMenuId(null);
  }, [modalCount]);

  // Fetch cache size lazily and focus first enabled menu item when a card menu opens.
  useEffect(() => {
    if (!openMenuId) return;
    const firstItem = openMenuRef.current?.querySelector<HTMLButtonElement>(
      '[role="menuitem"]:not([disabled])',
    );
    firstItem?.focus();
    const controller = new AbortController();
    setCacheInfo({ projectId: openMenuId, loading: true, formattedSize: null });
    api
      .getProjectCacheInfo(openMenuId, controller.signal)
      .then((info) => {
        if (!controller.signal.aborted && mountedRef.current) {
          setCacheInfo({ projectId: openMenuId, loading: false, formattedSize: info.formattedSize });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted && mountedRef.current) {
          setCacheInfo({ projectId: openMenuId, loading: false, formattedSize: null });
        }
      });
    return () => {
      controller.abort();
    };
  }, [api, openMenuId]);

  // Close open menu on outside pointer, outside focus, scroll outside menu, or resize.
  useEffect(() => {
    if (!openMenuId) return;
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (openMenuRef.current?.contains(target) || openTriggerRef.current?.contains(target)) {
        return;
      }
      setOpenMenuId(null);
    };
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as Node | null;
      if (target && !openMenuAnchorRef.current?.contains(target)) {
        setOpenMenuId(null);
      }
    };
    const onScroll = (event: Event) => {
      const target = event.target as Node | null;
      if (target && openMenuRef.current?.contains(target)) return;
      setOpenMenuId(null);
    };
    const onResize = () => setOpenMenuId(null);

    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("focusin", onFocusIn);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [openMenuId]);

  // Keyboard shortcuts guarded against editable focus and open modals.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.defaultPrevented) return;
      if (uiStore.getState().modals.length > 0) return;

      if (event.key === "Escape" && openMenuIdRef.current !== null) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const trigger = openTriggerRef.current;
        setOpenMenuId(null);
        if (trigger?.isConnected) trigger.focus();
        return;
      }

      if (isEditableElement(event.target) || isEditableElement(document.activeElement)) return;

      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "a"
      ) {
        const visible = visibleProjectsRef.current;
        if (visible.length === 0) return;
        event.preventDefault();
        projectsStore.dispatch({
          type: "select_all",
          visibleIds: visible.map((project) => project.id),
        });
        return;
      }

      if (event.key === "Escape" && projectsStore.getState().selectedIds.length > 0) {
        event.preventDefault();
        projectsStore.dispatch({ type: "select_clear" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const handleMenuKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    const menu = openMenuRef.current;
    if (!menu) return;
    if (event.key === "Tab") {
      setOpenMenuId(null);
      return;
    }
    const items = Array.from(
      menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])'),
    );
    if (items.length === 0) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex: number | null = null;
    if (event.key === "ArrowDown") {
      nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % items.length;
    } else if (event.key === "ArrowUp") {
      nextIndex =
        currentIndex === -1 ? items.length - 1 : (currentIndex - 1 + items.length) % items.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = items.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      items[nextIndex]?.focus();
    }
  }, []);

  const markBusy = useCallback((projectId: string): boolean => {
    if (busyProjectIdsRef.current.has(projectId)) return false;
    busyProjectIdsRef.current.add(projectId);
    setBusyProjectIds(new Set(busyProjectIdsRef.current));
    return true;
  }, []);

  const clearBusy = useCallback((projectId: string) => {
    busyProjectIdsRef.current.delete(projectId);
    if (mountedRef.current) {
      setBusyProjectIds(new Set(busyProjectIdsRef.current));
    }
  }, []);

  const handleOpenProject = useCallback(
    async (projectId: string) => {
      const reqId = ++openReqRef.current;
      let timerId: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          api.touchOpenProject(projectId),
          new Promise<void>((resolve) => {
            timerId = setTimeout(resolve, TOUCH_OPEN_TIMEOUT_MS);
          }),
        ]);
      } catch {
        // Opening the editor should proceed even if touch-open metadata update fails.
      } finally {
        if (timerId !== undefined) clearTimeout(timerId);
      }
      if (!mountedRef.current || openReqRef.current !== reqId) return;
      onNavigateProject(projectId);
    },
    [api, onNavigateProject],
  );

  const handleCardOpenClick = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>, project: Project, index: number) => {
      if (event.shiftKey) {
        event.preventDefault();
        projectsStore.dispatch({
          type: "select_range",
          index,
          visibleIds: visibleProjects.map((item) => item.id),
        });
        return;
      }
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        projectsStore.dispatch({ type: "select_toggle", id: project.id, index });
        return;
      }
      void handleOpenProject(project.id);
    },
    [handleOpenProject, visibleProjects],
  );

  const handleDuplicate = useCallback(
    async (projectId: string) => {
      if (!markBusy(projectId)) return;
      setOpenMenuId(null);
      setFeedback(null);
      try {
        const res = await api.duplicateProject(projectId);
        if (!mountedRef.current) return;
        projectsStore.dispatch({ type: "upsert_project", project: res.project });
      } catch (err) {
        if (!mountedRef.current) return;
        setFeedback({
          kind: "error",
          message:
            err instanceof Error && err.message
              ? err.message
              : t("projects.duplicateError", undefined, localeRef.current),
        });
      } finally {
        clearBusy(projectId);
      }
    },
    [api, clearBusy, markBusy],
  );

  const handleClearCache = useCallback(
    async (projectId: string) => {
      if (!markBusy(projectId)) return;
      setOpenMenuId(null);
      setFeedback(null);
      try {
        const res = await api.clearProjectCache(projectId);
        clearWaveformCache(projectId);
        if (!mountedRef.current) return;
        setFeedback({
          kind: "success",
          message: t("projects.cacheCleared", { size: res.freedFormatted }, localeRef.current),
        });
      } catch (err) {
        if (!mountedRef.current) return;
        setFeedback({
          kind: "error",
          message:
            err instanceof Error && err.message
              ? err.message
              : t("projects.cacheError", undefined, localeRef.current),
        });
      } finally {
        clearBusy(projectId);
      }
    },
    [api, clearBusy, markBusy],
  );

  const openCreateModal = useCallback(() => {
    uiStore.dispatch({ type: "push", modal: { type: "create_project" } });
  }, []);

  return (
    <section
      className="projects-section"
      aria-label={t("projects.title", undefined, locale)}
      data-testid="projects-section"
    >
      <div className="projects-toolbar">
        <div className="projects-heading-group">
          <h2 className="projects-title">{t("projects.title", undefined, locale)}</h2>
          <span className="projects-count">{projects.length}</span>
        </div>

        <div className="projects-controls">
          <div className="projects-search-wrap">
            <SearchFilmIcon className="projects-search-icon" />
            <input
              type="search"
              className="form-input projects-search-input"
              value={searchQuery}
              placeholder={t("projects.searchPlaceholder", undefined, locale)}
              aria-label={t("projects.searchAria", undefined, locale)}
              data-testid="projects-search"
              onChange={(event) =>
                projectsStore.dispatch({ type: "set_search_query", query: event.target.value })
              }
            />
          </div>

          <label className="projects-sort-wrap">
            <span className="projects-sort-label">{t("projects.sort", undefined, locale)}</span>
            <select
              className="form-select projects-sort-select"
              value={sortBy}
              aria-label={t("projects.sortAria", undefined, locale)}
              data-testid="projects-sort"
              onChange={(event) =>
                projectsStore.dispatch({
                  type: "set_sort_by",
                  sortBy: event.target.value as ProjectSortBy,
                })
              }
            >
              <option value="modified_desc">{t("projects.sortModifiedDesc", undefined, locale)}</option>
              <option value="modified_asc">{t("projects.sortModifiedAsc", undefined, locale)}</option>
              <option value="name_asc">{t("projects.sortNameAsc", undefined, locale)}</option>
              <option value="duration_desc">{t("projects.sortDurationDesc", undefined, locale)}</option>
            </select>
          </label>

          <div
            className="projects-view-toggle"
            role="group"
            aria-label={t("projects.viewToggleAria", undefined, locale)}
          >
            <button
              type="button"
              className={`dash-icon-btn${viewMode === "grid" ? " projects-view-btn-active" : ""}`}
              aria-label={t("projects.viewGrid", undefined, locale)}
              aria-pressed={viewMode === "grid"}
              data-testid="projects-view-grid"
              onClick={() => projectsStore.dispatch({ type: "set_view_mode", viewMode: "grid" })}
            >
              <GridIcon />
            </button>
            <button
              type="button"
              className={`dash-icon-btn${viewMode === "list" ? " projects-view-btn-active" : ""}`}
              aria-label={t("projects.viewList", undefined, locale)}
              aria-pressed={viewMode === "list"}
              data-testid="projects-view-list"
              onClick={() => projectsStore.dispatch({ type: "set_view_mode", viewMode: "list" })}
            >
              <ListIcon />
            </button>
          </div>
        </div>
      </div>

      {feedback ? (
        <div
          className={`notice-box${feedback.kind === "error" ? " notice-error" : " notice-success"}`}
          role={feedback.kind === "error" ? "alert" : "status"}
          data-testid="projects-feedback"
        >
          <div className="projects-feedback-row">
            <span>{feedback.message}</span>
            <button
              type="button"
              className="btn-link"
              onClick={() => setFeedback(null)}
            >
              {t("common.close", undefined, locale)}
            </button>
          </div>
        </div>
      ) : null}

      {visibleSelectedIds.length > 0 ? (
        <div
          className="projects-selection-bar"
          role="toolbar"
          aria-label={t("projects.selectionToolbarAria", undefined, locale)}
          data-testid="projects-selection-toolbar"
        >
          <span className="projects-selection-count">
            {t("projects.selectedCount", { count: visibleSelectedIds.length }, locale)}
          </span>
          <div className="projects-selection-actions">
            <button
              type="button"
              className="btn-secondary"
              disabled={visibleProjects.length === 0}
              data-testid="projects-selection-all"
              onClick={() =>
                projectsStore.dispatch({
                  type: "select_all",
                  visibleIds: visibleProjects.map((project) => project.id),
                })
              }
            >
              {t("common.selectAll", undefined, locale)}
            </button>
            <button
              type="button"
              className="btn-secondary"
              data-testid="projects-selection-clear"
              onClick={() => projectsStore.dispatch({ type: "select_clear" })}
            >
              {t("common.clear", undefined, locale)}
            </button>
            <button
              type="button"
              className="btn-danger"
              data-testid="projects-batch-delete"
              onClick={() =>
                uiStore.dispatch({
                  type: "push",
                  modal: { type: "batch_delete_projects", projectIds: [...visibleSelectedIds] },
                })
              }
            >
              <TrashIcon />
              <span>{t("projects.deleteSelected", undefined, locale)}</span>
            </button>
          </div>
        </div>
      ) : null}

      {loading && projects.length === 0 ? (
        <div
          className="projects-state-box"
          role="status"
          aria-live="polite"
          data-testid="projects-loading"
        >
          <span className="projects-spinner" aria-hidden="true" />
          <p className="muted-text">{t("common.loading", undefined, locale)}</p>
        </div>
      ) : error && projects.length === 0 ? (
        <div className="projects-state-box notice-error" role="alert" data-testid="projects-error">
          <p className="projects-state-title">{error}</p>
          <button
            type="button"
            className="btn-secondary"
            data-testid="projects-retry"
            onClick={handleRetry}
          >
            {t("common.retry", undefined, locale)}
          </button>
        </div>
      ) : projects.length === 0 ? (
        <div className="projects-state-box" data-testid="projects-empty">
          <FilmIcon className="projects-empty-icon" />
          <h3 className="projects-state-title">{t("projects.emptyTitle", undefined, locale)}</h3>
          <p className="muted-text">{t("projects.emptyDesc", undefined, locale)}</p>
          <button
            type="button"
            className="btn-primary"
            data-testid="projects-empty-create"
            onClick={openCreateModal}
          >
            <PlusIcon />
            <span>{t("projects.createNew", undefined, locale)}</span>
          </button>
        </div>
      ) : visibleProjects.length === 0 ? (
        <div className="projects-state-box" data-testid="projects-no-results">
          <SearchFilmIcon className="projects-empty-icon" />
          <h3 className="projects-state-title">{t("projects.noResultsTitle", undefined, locale)}</h3>
          <p className="muted-text">{t("projects.noResultsDesc", undefined, locale)}</p>
          <button
            type="button"
            className="btn-secondary"
            data-testid="projects-clear-search"
            onClick={() => projectsStore.dispatch({ type: "set_search_query", query: "" })}
          >
            {t("projects.clearSearch", undefined, locale)}
          </button>
        </div>
      ) : (
        <div
          className={viewMode === "grid" ? "projects-grid" : "projects-list"}
          data-testid="projects-collection"
          data-view-mode={viewMode}
        >
          {visibleProjects.map((project, index) => {
            const thumbUrl = project.thumbnailUrl?.trim();
            const showThumb =
              Boolean(thumbUrl) && isSafeProjectThumbnailUrl(thumbUrl) && !failedThumbUrls.has(thumbUrl!);
            const modifiedLabel = formatModifiedDate(project, locale);
            const isSelected = selectedIdSet.has(project.id);
            const isMenuOpen = openMenuId === project.id;
            const isBusy = busyProjectIds.has(project.id);
            const cardCacheInfo = cacheInfo.projectId === project.id ? cacheInfo : null;

            return (
              <article
                key={project.id}
                className={`project-card${viewMode === "list" ? " project-card-list" : ""}${isSelected ? " project-card-selected" : ""}`}
                data-testid={`project-card-${project.id}`}
                data-selected={isSelected ? "true" : "false"}
              >
                <div
                  className="project-card-thumb-wrap"
                  data-testid={`project-card-thumb-${project.id}`}
                >
                  <button
                    type="button"
                    className="project-card-open-btn"
                    aria-label={t("projects.openProjectAria", { name: project.name }, locale)}
                    data-testid={`project-card-open-${project.id}`}
                    onClick={(event) => handleCardOpenClick(event, project, index)}
                  >
                    {showThumb ? (
                      <img
                        src={thumbUrl}
                        alt=""
                        aria-hidden="true"
                        className="project-card-thumb-img"
                        loading="lazy"
                        decoding="async"
                        onError={() =>
                          setFailedThumbUrls((prev) => {
                            if (!thumbUrl || prev.has(thumbUrl)) return prev;
                            const next = new Set(prev);
                            next.add(thumbUrl);
                            return next;
                          })
                        }
                      />
                    ) : null}
                  </button>

                  <button
                    type="button"
                    className={`project-card-select-btn${isSelected ? " project-card-select-btn-active" : ""}`}
                    aria-label={t(
                      isSelected ? "projects.deselectProjectAria" : "projects.selectProjectAria",
                      { name: project.name },
                      locale,
                    )}
                    aria-pressed={isSelected}
                    data-testid={`project-card-select-${project.id}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (event.shiftKey) {
                        projectsStore.dispatch({
                          type: "select_range",
                          index,
                          visibleIds: visibleProjects.map((item) => item.id),
                        });
                      } else {
                        projectsStore.dispatch({ type: "select_toggle", id: project.id, index });
                      }
                    }}
                  >
                    {isSelected ? <CheckIcon /> : null}
                  </button>
                </div>

                {/* Keep menu anchor outside .project-card-thumb-wrap (overflow: hidden) so popover never clips. */}
                <div className="project-card-footer">
                  <div className="project-card-meta">
                    <span
                      className="project-card-title"
                      data-testid={`project-card-title-${project.id}`}
                    >
                      {project.name}
                    </span>
                    <span className="project-card-sub">
                      {formatProjectSize(project.sizeFormatted)}
                      {" | "}
                      {formatDuration(project.duration)}
                      {viewMode === "list" && modifiedLabel ? ` | ${modifiedLabel}` : ""}
                    </span>
                  </div>

                  <div
                    className="project-card-menu-anchor"
                    ref={(el) => {
                      if (isMenuOpen) openMenuAnchorRef.current = el;
                    }}
                  >
                    <button
                      type="button"
                      ref={(el) => {
                        if (isMenuOpen) openTriggerRef.current = el;
                      }}
                      className="dash-icon-btn project-card-menu-trigger"
                      aria-label={t("projects.moreActionsAria", { name: project.name }, locale)}
                      aria-haspopup="menu"
                      aria-expanded={isMenuOpen}
                      disabled={isBusy}
                      data-testid={`project-card-menu-trigger-${project.id}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        const nextId = openMenuIdRef.current === project.id ? null : project.id;
                        openTriggerRef.current = event.currentTarget;
                        if (nextId !== null) {
                          const rect = event.currentTarget.getBoundingClientRect();
                          setMenuFlipUp(rect.bottom + MENU_FLIP_THRESHOLD_PX > window.innerHeight);
                          setCacheInfo({ projectId: nextId, loading: true, formattedSize: null });
                        }
                        setOpenMenuId(nextId);
                      }}
                    >
                      <MoreVerticalIcon />
                    </button>

                    {isMenuOpen ? (
                      <div
                        ref={openMenuRef}
                        className={`project-card-menu${menuFlipUp ? " project-card-menu-up" : ""}`}
                        role="menu"
                        aria-label={t("projects.actionsMenuAria", undefined, locale)}
                        data-testid={`project-card-menu-${project.id}`}
                        onKeyDown={handleMenuKeyDown}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          className="project-card-menu-item"
                          data-testid={`project-menu-open-${project.id}`}
                          onClick={() => {
                            setOpenMenuId(null);
                            void handleOpenProject(project.id);
                          }}
                        >
                          <FolderOpenIcon />
                          <span>{t("common.open", undefined, locale)}</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="project-card-menu-item"
                          data-testid={`project-menu-rename-${project.id}`}
                          onClick={() => {
                            const trigger = openTriggerRef.current;
                            setOpenMenuId(null);
                            if (trigger?.isConnected) trigger.focus();
                            uiStore.dispatch({
                              type: "push",
                              modal: {
                                type: "rename_project",
                                projectId: project.id,
                                currentName: project.name,
                              },
                            });
                          }}
                        >
                          <EditIcon />
                          <span>{t("common.rename", undefined, locale)}</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="project-card-menu-item"
                          disabled={isBusy}
                          data-testid={`project-menu-duplicate-${project.id}`}
                          onClick={() => void handleDuplicate(project.id)}
                        >
                          <CopyIcon />
                          <span>{t("common.duplicate", undefined, locale)}</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="project-card-menu-item"
                          disabled={isBusy}
                          data-testid={`project-menu-clear-cache-${project.id}`}
                          onClick={() => void handleClearCache(project.id)}
                        >
                          <EraserIcon />
                          <span className="project-card-menu-item-stack">
                            <span>{t("projects.clearCache", undefined, locale)}</span>
                            <span className="project-card-menu-hint">
                              {cardCacheInfo?.loading
                                ? t("projects.cacheInfoLoading", undefined, locale)
                                : cardCacheInfo?.formattedSize
                                  ? t("projects.cacheSize", { size: cardCacheInfo.formattedSize }, locale)
                                  : ""}
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="project-card-menu-item project-card-menu-item-danger"
                          data-testid={`project-menu-delete-${project.id}`}
                          onClick={() => {
                            const trigger = openTriggerRef.current;
                            setOpenMenuId(null);
                            if (trigger?.isConnected) trigger.focus();
                            uiStore.dispatch({
                              type: "push",
                              modal: {
                                type: "delete_project",
                                projectId: project.id,
                                projectName: project.name,
                              },
                            });
                          }}
                        >
                          <TrashIcon />
                          <span>{t("common.delete", undefined, locale)}</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
