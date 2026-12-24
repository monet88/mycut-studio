import "./csp-init";
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/dashboard.css";
import { apiClient } from "./api/client";
import { AppShell } from "./components/AppShell";
import { BatchDeleteModal } from "./components/BatchDeleteModal";
import { CreateProjectModal } from "./components/CreateProjectModal";
import { DeleteProjectModal } from "./components/DeleteProjectModal";
import { ProjectsSection } from "./components/ProjectsSection";
import { RenameProjectModal } from "./components/RenameProjectModal";
import { ErrorBoundary } from "./ErrorBoundary";
import { getInitialLocale } from "./i18n";
import { navigateToEditor } from "./platform/bridge";
import { installAppSplashHelper } from "./splash";
import { settingsAuthStore } from "./state/settings";
import type { DashboardTab, ModalDescriptor } from "./state/ui";

const LazySettingsModal = lazy(() => import("./features/settings/SettingsModal"));
const LazyVoiceStudioWorkspace = lazy(() => import("./features/voice/VoiceStudioWorkspace"));
const LazyFootageFinderWorkspace = lazy(() => import("./features/footage/FootageFinderWorkspace"));
const LazyEditorShell = lazy(() => import("./features/editor/EditorShell"));

installAppSplashHelper();

if (window.__CATCUT_BOOT_PREFS__) {
  settingsAuthStore.dispatch({ type: "hydrate_prefs", prefs: window.__CATCUT_BOOT_PREFS__ });
} else {
  settingsAuthStore.dispatch({ type: "set_language", language: getInitialLocale() });
}

function DashboardApp() {
  const locale = settingsAuthStore.useStore((s) => s.language);

  const renderProjectModal = (modal: ModalDescriptor, close: () => void, isTopmost: boolean) => {
    switch (modal.type) {
      case "create_project":
        return (
          <CreateProjectModal
            api={apiClient}
            locale={locale}
            initialMode={modal.mode}
            isTopmost={isTopmost}
            onClose={close}
            onNavigateProject={navigateToEditor}
          />
        );
      case "rename_project":
        return (
          <RenameProjectModal
            api={apiClient}
            locale={locale}
            projectId={modal.projectId}
            currentName={modal.currentName}
            isTopmost={isTopmost}
            onClose={close}
          />
        );
      case "delete_project":
        return (
          <DeleteProjectModal
            api={apiClient}
            locale={locale}
            projectId={modal.projectId}
            projectName={modal.projectName}
            isTopmost={isTopmost}
            onClose={close}
          />
        );
      case "batch_delete_projects":
        return (
          <BatchDeleteModal
            api={apiClient}
            locale={locale}
            projectIds={modal.projectIds}
            isTopmost={isTopmost}
            onClose={close}
          />
        );
      case "settings":
        return (
          <LazySettingsModal
            api={apiClient}
            locale={locale}
            initialSection={modal.section}
            isTopmost={isTopmost}
            onClose={close}
          />
        );
      default:
        return null;
    }
  };

  const renderTab = (tab: Exclude<DashboardTab, "video_home">) => {
    if (tab === "tts" || tab === "clone_voices") {
      return <LazyVoiceStudioWorkspace api={apiClient} locale={locale} />;
    }
    if (tab === "footage_finder") {
      return <LazyFootageFinderWorkspace api={apiClient} locale={locale} />;
    }
    return null;
  };

  return (
    <AppShell api={apiClient} renderModal={renderProjectModal} renderTab={renderTab}>
      <ProjectsSection
        api={apiClient}
        locale={locale}
        onNavigateProject={navigateToEditor}
      />
    </AppShell>
  );
}

function parseEditorProjectId(): string | null {
  if (typeof window === "undefined") return null;
  const match = /^\/project\/([^/]+)\/?$/.exec(window.location.pathname);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]!);
  } catch {
    return match[1]!;
  }
}

function RootApp() {
  const locale = settingsAuthStore.useStore((s) => s.language);
  const editorProjectId = parseEditorProjectId();
  if (editorProjectId) {
    return (
      <Suspense fallback={null}>
        <LazyEditorShell projectId={editorProjectId} api={apiClient} locale={locale} />
      </Suspense>
    );
  }
  return <DashboardApp />;
}

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <ErrorBoundary>
        <RootApp />
      </ErrorBoundary>
    </StrictMode>,
  );
}
