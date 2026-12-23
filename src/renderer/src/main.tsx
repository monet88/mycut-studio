import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { ErrorBoundary } from "./ErrorBoundary";
import { dismissAppSplash, installAppSplashHelper } from "./splash";

installAppSplashHelper();

function AppShell() {
  useEffect(() => {
    dismissAppSplash();
  }, []);

  return <main>CatCut Dashboard v2 Shell</main>;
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
