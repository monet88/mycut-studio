import { useCallback, useEffect, useRef } from "react";
import { apiClient, type ApiClient } from "../../api/client";
import { getLocale, t, type Locale } from "../../i18n";
import { FootageEditorView } from "./FootageEditorView";
import { FootageProjectList } from "./FootageProjectList";
import { footageStore, isFootageServiceUnavailable, type FootageStore } from "./footageStore";
import "./footage.css";

export interface FootageFinderWorkspaceProps {
  api?: ApiClient;
  locale?: Locale;
  store?: FootageStore;
}

export function FootageFinderWorkspace({
  api = apiClient,
  locale = getLocale(),
  store = footageStore,
}: FootageFinderWorkspaceProps) {
  const activeProjectId = store.useStore((s) => s.activeProjectId);
  const mountedRef = useRef(true);
  const listControllerRef = useRef<AbortController | null>(null);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const loadProjects = useCallback(async () => {
    listControllerRef.current?.abort();
    const controller = new AbortController();
    listControllerRef.current = controller;
    store.dispatch({ type: "set_projects_loading", loading: true });
    store.dispatch({ type: "set_projects_error", error: null });
    try {
      const res = await api.listFootageProjects(controller.signal);
      if (controller.signal.aborted || !mountedRef.current) return;
      store.dispatch({ type: "set_projects", projects: res.projects });
    } catch (err) {
      if (controller.signal.aborted || !mountedRef.current) return;
      const msg = isFootageServiceUnavailable(err)
        ? t("footage.serviceUnavailable", undefined, localeRef.current)
        : err instanceof Error && err.message
          ? err.message
          : t("footage.loadError", undefined, localeRef.current);
      store.dispatch({ type: "set_projects_error", error: msg });
    } finally {
      if (listControllerRef.current === controller) {
        listControllerRef.current = null;
        if (mountedRef.current) {
          store.dispatch({ type: "set_projects_loading", loading: false });
        }
      }
    }
  }, [api, store]);

  // Mount invariant: call ONLY GET /api/footage/projects (zero EventSource, zero detail/cut/heatmap/format fetches).
  useEffect(() => {
    mountedRef.current = true;
    void loadProjects();
    return () => {
      mountedRef.current = false;
      listControllerRef.current?.abort();
      store.dispatch({ type: "close_project" });
    };
  }, [loadProjects, store]);

  return (
    <section
      className="footage-workspace"
      aria-label={t("footage.workspaceAria", undefined, locale)}
      data-testid="footage-finder-workspace"
    >
      {activeProjectId ? (
        <FootageEditorView
          key={activeProjectId}
          api={api}
          locale={locale}
          store={store}
          projectId={activeProjectId}
          onBack={() => store.dispatch({ type: "close_project" })}
        />
      ) : (
        <FootageProjectList
          api={api}
          locale={locale}
          store={store}
          onRefresh={loadProjects}
          onOpenProject={(project) =>
            store.dispatch({ type: "open_project", projectId: project.id, summary: project })
          }
        />
      )}
    </section>
  );
}

export default FootageFinderWorkspace;
