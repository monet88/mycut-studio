import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/base.css";
import { ErrorBoundary } from "./ErrorBoundary";
import { t } from "./i18n";
import { dismissAppSplash, installAppSplashHelper } from "./splash";

installAppSplashHelper();

function AppShell() {
  useEffect(() => {
    dismissAppSplash();
  }, []);

  return <main>{t("common.dashboardShell")}</main>;
}

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <ErrorBoundary>
        <AppShell />
      </ErrorBoundary>
    </StrictMode>,
  );
}
