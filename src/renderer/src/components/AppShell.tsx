import { useCallback, useEffect, useState, type ReactNode } from "react";
import { apiClient, type ApiClient } from "../api/client";
import { navigateToLegacyDashboard } from "../platform/bridge";
import { dismissAppSplash } from "../splash";
import { settingsAuthStore } from "../state/settings";
import { uiStore, type ModalDescriptor } from "../state/ui";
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
  children?: ReactNode;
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
  children,
}: AppShellProps) {
  const locale = settingsAuthStore.useStore((s) => s.language);
  const modals = uiStore.useStore((s) => s.modals);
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
          // Project/settings modal slots are provided by Phase 3.4 (#43) via renderModal.
          return renderModal ? (
            <div key={key} hidden={!isTopmost}>
              {renderModal(modal, onClose, isTopmost)}
            </div>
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
        <HeroSection locale={locale} onNavigateLegacy={onNavigateLegacy} />
        <div className="dash-workspace-slot" data-testid="workspace-slot">
          {children}
        </div>
      </main>
      {renderModalStack()}
    </div>
  );
}
