const SPLASH_FADE_MS = 200;

export function dismissAppSplash(): void {
  const splash = document.getElementById("app-splash");
  if (!splash || splash.dataset.dismissing === "true") return;
  splash.dataset.dismissing = "true";
  splash.style.opacity = "0";
  splash.style.pointerEvents = "none";
  window.setTimeout(() => {
    splash.remove();
  }, SPLASH_FADE_MS);
}

export function installAppSplashHelper(): void {
  window.__dismissAppSplash = dismissAppSplash;
}
