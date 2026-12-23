import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/dashboard.css";
import { AppShell } from "./components/AppShell";
import { ErrorBoundary } from "./ErrorBoundary";
import { getInitialLocale } from "./i18n";
import { installAppSplashHelper } from "./splash";
import { settingsAuthStore } from "./state/settings";

installAppSplashHelper();

if (window.__CATCUT_BOOT_PREFS__) {
  settingsAuthStore.dispatch({ type: "hydrate_prefs", prefs: window.__CATCUT_BOOT_PREFS__ });
} else {
  settingsAuthStore.dispatch({ type: "set_language", language: getInitialLocale() });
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
