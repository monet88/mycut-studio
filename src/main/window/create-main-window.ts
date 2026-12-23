import { CATCUT_IPC_CHANNELS } from "../../shared/contracts";
import { isTrustedOrigin } from "../ipc/origin-guard";
import { APP_NAME } from "../paths";
import { attachNavigationGuards } from "./security";
import { decideKeyboardShortcutAction } from "./shortcuts";
import { computeWindowLayout } from "./sizing";

const NET_ERR_ABORTED = -3;
const WM_INITMENUPOPUP = 278;
const WM_NCRBUTTONDOWN = 164;
const WM_NCRBUTTONUP = 165;
const WM_POPUPSYSTEMMENU = 787;

export interface CreateMainWindowDeps {
  BrowserWindow: typeof Electron.BrowserWindow;
  screen: Pick<typeof Electron.screen, "getPrimaryDisplay">;
  shell: Pick<typeof Electron.shell, "openExternal">;
  isPackaged: boolean;
  preloadPath: string;
  iconPath?: string;
  getTrustedOrigin: () => string | null;
  isQuitting: () => boolean;
  logger: {
    log: (...args: unknown[]) => void;
  };
  onClosed: (win: Electron.BrowserWindow) => void;
  platform?: NodeJS.Platform;
}

export function createMainWindow(deps: CreateMainWindowDeps): Electron.BrowserWindow {
  const { BrowserWindow, screen, shell, isPackaged, preloadPath, iconPath, getTrustedOrigin, isQuitting, logger, onClosed } = deps;
  const platform = deps.platform ?? process.platform;
  const layout = computeWindowLayout(screen.getPrimaryDisplay().workArea);

  let appliedInitialRestoredBounds = false;
  let revealed = false;

  const win = new BrowserWindow({
    x: layout.x,
    y: layout.y,
    width: layout.width,
    height: layout.height,
    minWidth: layout.minWidth,
    minHeight: layout.minHeight,
    show: false,
    opacity: 0,
    darkTheme: true,
    frame: false,
    title: APP_NAME,
    icon: iconPath,
    backgroundColor: "#121214",
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !isPackaged,
      backgroundThrottling: false,
      autoplayPolicy: "no-user-gesture-required",
      spellcheck: false,
    },
  });

  const revealWindow = (): void => {
    if (revealed || win.isDestroyed()) return;
    revealed = true;
    try {
      if (!win.isMaximized()) win.maximize();
      if (!win.isVisible()) win.show();
      win.setOpacity(1);
      win.focus();
    } catch {
      // Ignore window state errors if destroyed concurrently.
    }
  };

  try {
    win.maximize();
  } catch {
    // Ignore maximize failures on headless/unusual window managers.
  }

  win.on("page-title-updated", (event) => event.preventDefault());

  const onDidFinishLoad = (): void => {
    if (revealed || win.isDestroyed()) return;
    const currentUrl = win.webContents.getURL();
    if (!currentUrl || currentUrl === "about:blank") return;
    win.webContents.removeListener("did-finish-load", onDidFinishLoad);
    win.webContents
      .executeJavaScript("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
      .catch(() => {})
      .finally(() => {
        setTimeout(revealWindow, 50).unref?.();
      });
  };
  win.webContents.on("did-finish-load", onDidFinishLoad);
  setTimeout(revealWindow, 900).unref?.();

  win.on("maximize", () => {
    try {
      if (!win.isDestroyed()) {
        win.webContents.send(CATCUT_IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED, true);
      }
    } catch {
      // Ignore IPC send errors during teardown.
    }
  });

  win.on("unmaximize", () => {
    try {
      if (!win.isDestroyed()) {
        if (!appliedInitialRestoredBounds) {
          appliedInitialRestoredBounds = true;
          win.setBounds(
            {
              x: layout.restoredX,
              y: layout.restoredY,
              width: layout.restoredWidth,
              height: layout.restoredHeight,
            },
            false,
          );
        }
        win.webContents.send(CATCUT_IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED, false);
      }
    } catch {
      // Ignore bounds/IPC errors during teardown.
    }
  });

  win.on("closed", () => {
    onClosed(win);
  });

  win.webContents.on("render-process-gone", (_event, details) => {
    logger.log(`Renderer process gone (${details.reason})`);
    if (!isQuitting() && !win.isDestroyed() && details.reason !== "clean-exit") {
      setTimeout(() => {
        if (!isQuitting() && !win.isDestroyed()) {
          win.webContents.reload();
        }
      }, 350).unref?.();
    }
  });

  win.on("unresponsive", () => {
    logger.log("Main window temporarily unresponsive (e.g. OS sleep/GPU wake) — waiting for recovery without force reload.");
  });

  win.on("responsive", () => {
    logger.log("Main window became responsive again.");
  });

  win.webContents.on("did-fail-load", (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    const trustedOrigin = getTrustedOrigin();
    if (
      isMainFrame &&
      !isQuitting() &&
      errorCode !== NET_ERR_ABORTED &&
      validatedURL &&
      trustedOrigin &&
      isTrustedOrigin(validatedURL, trustedOrigin)
    ) {
      logger.log(`did-fail-load (${errorCode}) for ${validatedURL}, retrying...`);
      setTimeout(() => {
        if (!isQuitting() && !win.isDestroyed()) {
          win.loadURL(validatedURL).catch(() => {});
        }
      }, 700).unref?.();
    }
  });

  if (platform === "win32") {
    const resetSystemMenuFocus = (): void => {
      try {
        win.setEnabled(false);
        win.setEnabled(true);
      } catch {
        // Ignore Win32 focus reset errors on destroyed windows.
      }
    };
    win.hookWindowMessage(WM_INITMENUPOPUP, resetSystemMenuFocus);
    win.hookWindowMessage(WM_NCRBUTTONDOWN, resetSystemMenuFocus);
    win.hookWindowMessage(WM_NCRBUTTONUP, resetSystemMenuFocus);
    win.hookWindowMessage(WM_POPUPSYSTEMMENU, resetSystemMenuFocus);
  }

  win.webContents.on("before-input-event", (event, input) => {
    const action = decideKeyboardShortcutAction(input, isPackaged);
    if (action === "block") {
      event.preventDefault();
    } else if (action === "reload") {
      event.preventDefault();
      win.webContents.reload();
    } else if (action === "reload-ignore-cache") {
      event.preventDefault();
      win.webContents.reloadIgnoringCache();
    }
  });

  attachNavigationGuards(win.webContents, {
    getTrustedOrigin,
    openExternal: (url) => shell.openExternal(url),
    iconPath,
  });

  return win;
}
