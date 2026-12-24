import { Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { apiClient, type ApiClient } from "../api/client";
import { ErrorBoundary } from "../ErrorBoundary";
import { t } from "../i18n";
import { navigateToLegacyDashboard } from "../platform/bridge";
import { dismissAppSplash } from "../splash";
import { settingsAuthStore } from "../state/settings";
import { uiStore, type DashboardTab, type ModalDescriptor } from "../state/ui";
import { AuthModal } from "./AuthModal";
import { FeedbackModal } from "./FeedbackModal";
import { Header } from "./Header";
import { HeroSection } from "./HeroSection";
import { LegalModal } from "./LegalModal";
import { Sidebar } from "./Sidebar";
import { SupportModal } from "./SupportModal";

export interface AppShellProps {
  api?: ApiClient;
  onNavigateLegacy?: () => void;
  renderModal?: (modal: ModalDescriptor, close: () => void, isTopmost: boolean) => ReactNode;
  renderTab?: (tab: Exclude<DashboardTab, "video_home">) => ReactNode;
  children?: ReactNode;
}

function RenderSlot({ render }: { render: () => ReactNode }) {
  return <>{render()}</>;
}

function getModalEntityKey(modal: ModalDescriptor): string {
  switch (modal.type) {
    case "rename_project":
    case "delete_project":
      return modal.projectId;
    case "batch_delete_projects":
      return modal.projectIds.join(",");
    default:
      return "";
  }
}

export function AppShell({
  api = apiClient,
  onNavigateLegacy = navigateToLegacyDashboard,
  renderModal,
  renderTab,
  children,
}: AppShellProps) {
  const locale = settingsAuthStore.useStore((s) => s.language);
  const modals = uiStore.useStore((s) => s.modals);
  const activeTab = uiStore.useStore((s) => s.activeTab);
  const [appVersion, setAppVersion] = useState<string>("");

  useEffect(() => {
    dismissAppSplash();
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const closeModal = useCallback((modalType: ModalDescriptor["type"]) => {
    uiStore.dispatch({ type: "close_by_type", modalType });
  }, []);

  const renderModalStack = (): ReactNode[] =>
    modals.map((modal, idx) => {
      const isTopmost = idx === modals.length - 1;
      const entityKey = getModalEntityKey(modal);
      const key = entityKey ? `${modal.type}-${idx}-${entityKey}` : `${modal.type}-${idx}`;
      const onClose = () => closeModal(modal.type);
      switch (modal.type) {
        case "auth_login":
          return (
            <AuthModal
              key={key}
              api={api}
              locale={locale}
              isTopmost={isTopmost}
              onClose={onClose}
            />
          );
        case "feedback":
          return (
            <FeedbackModal
              key={key}
              api={api}
              locale={locale}
              appVersion={appVersion || undefined}
              isTopmost={isTopmost}
              onClose={onClose}
            />
          );
        case "support":
          return (
            <SupportModal
              key={key}
              api={api}
              locale={locale}
              isTopmost={isTopmost}
              onClose={onClose}
            />
          );
        case "legal":
          return (
            <LegalModal
              key={key}
              api={api}
              locale={locale}
              initialTab={modal.tab}
              isTopmost={isTopmost}
              onClose={onClose}
            />
          );
        default:
          return renderModal ? (
            <ErrorBoundary key={key} onDismiss={onClose}>
              <Suspense
                fallback={
                  <div
                    className="modal-backdrop"
                    role="status"
                    aria-live="polite"
                    data-testid="modal-loading-fallback"
                  >
                    <p className="muted-text">{t("common.loading", undefined, locale)}</p>
                  </div>
                }
              >
                <RenderSlot render={() => renderModal(modal, onClose, isTopmost)} />
              </Suspense>
            </ErrorBoundary>
          ) : null;
      }
    });

  return (
    <div className="app-shell" data-locale={locale}>
      <Header
        api={api}
        locale={locale}
        onNavigateLegacy={onNavigateLegacy}
        onVersionChange={setAppVersion}
      />
      <Sidebar api={api} locale={locale} onNavigateLegacy={onNavigateLegacy} />
      <main className="dash-main">
        {activeTab === "video_home" ? (
          <>
            <HeroSection locale={locale} onNavigateLegacy={onNavigateLegacy} />
            <div className="dash-workspace-slot" data-testid="workspace-slot" data-active-tab="video_home">
              {children}
            </div>
          </>
        ) : (
          <div className="dash-workspace-slot" data-testid="workspace-slot" data-active-tab={activeTab}>
            <ErrorBoundary key={activeTab} inline>
              <Suspense
                fallback={
                  <div
                    className="projects-state-box"
                    role="status"
                    aria-live="polite"
                    data-testid="tab-loading-fallback"
                  >
                    <div className="projects-spinner" aria-hidden="true" />
                    <p className="muted-text">{t("common.loading", undefined, locale)}</p>
                  </div>
                }
              >
                {renderTab ? <RenderSlot render={() => renderTab(activeTab)} /> : null}
              </Suspense>
            </ErrorBoundary>
          </div>
        )}
      </main>
      {renderModalStack()}
    </div>
  );
}
