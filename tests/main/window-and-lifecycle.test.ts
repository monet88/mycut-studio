import { describe, expect, it, vi } from "vitest";
import {
  installLifecycleHooks,
  installPowerMonitorRecovery,
} from "../../src/main/bootstrap/lifecycle";
import {
  attachNavigationGuards,
  installSessionSecurity,
  installSessionTokenHeader,
  type NavigationWebContentsLike,
  type PermissionSessionLike,
  type WebRequestSessionLike,
} from "../../src/main/window/security";
import { decideKeyboardShortcutAction } from "../../src/main/window/shortcuts";
import { computeWindowLayout } from "../../src/main/window/sizing";

const TRUSTED_ORIGIN = "http://127.0.0.1:6500";

describe("Window sizing and keyboard shortcuts", () => {
  it("computes responsive work-area and centered restored bounds", () => {
    expect(computeWindowLayout({ x: 0, y: 0, width: 1920, height: 1080 })).toEqual({
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
      minWidth: 1024,
      minHeight: 640,
      restoredX: 240,
      restoredY: 90,
      restoredWidth: 1440,
      restoredHeight: 900,
    });

    expect(computeWindowLayout({ x: 100, y: 40, width: 1000, height: 600 })).toEqual({
      x: 100,
      y: 40,
      width: 1000,
      height: 600,
      minWidth: 800,
      minHeight: 520,
      restoredX: 180,
      restoredY: 80,
      restoredWidth: 840,
      restoredHeight: 520,
    });
  });

  it("enforces packaged vs dev keyboard shortcut policy", () => {
    expect(decideKeyboardShortcutAction({ type: "keyUp", key: "F12" }, true)).toBe("allow");
    expect(decideKeyboardShortcutAction({ type: "keyDown", key: "F12" }, true)).toBe("block");
    expect(decideKeyboardShortcutAction({ type: "keyDown", key: "F5" }, true)).toBe("block");
    expect(decideKeyboardShortcutAction({ type: "keyDown", key: "r", control: true, shift: true }, true)).toBe("block");
    expect(decideKeyboardShortcutAction({ type: "keyDown", key: "i", meta: true, shift: true }, true)).toBe("block");
    expect(decideKeyboardShortcutAction({ type: "keyDown", key: "j", control: true, shift: true }, true)).toBe("block");
    expect(decideKeyboardShortcutAction({ type: "keyDown", key: "c", control: true, shift: true }, true)).toBe("block");
    expect(decideKeyboardShortcutAction({ type: "keyDown", key: "u", control: true }, true)).toBe("block");
    expect(decideKeyboardShortcutAction({ type: "keyDown", key: "u", control: true, alt: true }, true)).toBe("allow");

    expect(decideKeyboardShortcutAction({ type: "keyDown", key: "F5" }, false)).toBe("reload");
    expect(decideKeyboardShortcutAction({ type: "keyDown", key: "F5", shift: true }, false)).toBe("reload-ignore-cache");
    expect(decideKeyboardShortcutAction({ type: "keyDown", key: "F5", control: true }, false)).toBe("reload-ignore-cache");
    expect(decideKeyboardShortcutAction({ type: "keyDown", key: "R", control: true, shift: true }, false)).toBe("reload-ignore-cache");
    expect(decideKeyboardShortcutAction({ type: "keyDown", key: "F12" }, false)).toBe("allow");
  });
});

describe("Window security and session header scoping", () => {
  it("restricts permissions to allowlisted names on trusted origin only", () => {
    let checkHandler: ((wc: unknown, p: string, origin: string) => boolean) | null = null;
    let requestHandler:
      | ((wc: unknown, p: string, cb: (ok: boolean) => void, d: { requestingUrl?: string }) => void)
      | null = null;

    const session: PermissionSessionLike = {
      setPermissionCheckHandler: (fn) => {
        checkHandler = fn;
      },
      setPermissionRequestHandler: (fn) => {
        requestHandler = fn;
      },
    };
    installSessionSecurity(session, () => TRUSTED_ORIGIN);

    for (const perm of ["media", "clipboard-sanitized-write", "fullscreen"]) {
      expect(checkHandler!(null, perm, `${TRUSTED_ORIGIN}/editor`)).toBe(true);
      expect(checkHandler!(null, perm, "https://evil.example/")).toBe(false);

      const okCb = vi.fn();
      requestHandler!(null, perm, okCb, { requestingUrl: `${TRUSTED_ORIGIN}/` });
      expect(okCb).toHaveBeenCalledWith(true);

      const denyCb = vi.fn();
      requestHandler!(null, perm, denyCb, { requestingUrl: "https://evil.example/" });
      expect(denyCb).toHaveBeenCalledWith(false);
    }

    expect(checkHandler!(null, "geolocation", `${TRUSTED_ORIGIN}/`)).toBe(false);
    const geoCb = vi.fn();
    requestHandler!(null, "geolocation", geoCb, { requestingUrl: `${TRUSTED_ORIGIN}/` });
    expect(geoCb).toHaveBeenCalledWith(false);
  });

  it("injects x-catcut-session strictly for the backend origin URL pattern", () => {
    let capturedFilter: { urls: string[] } | undefined;
    let capturedListener:
      | ((
          details: { requestHeaders: Record<string, string> },
          cb: (res: { requestHeaders?: Record<string, string> }) => void,
        ) => void)
      | null = null;

    const session: WebRequestSessionLike = {
      webRequest: {
        onBeforeSendHeaders: (filter, listener) => {
          capturedFilter = filter;
          capturedListener = listener;
        },
      },
    };
    installSessionTokenHeader(session, TRUSTED_ORIGIN, "secret-token");

    expect(capturedFilter).toEqual({ urls: [`${TRUSTED_ORIGIN}/*`] });
    const cb = vi.fn();
    capturedListener!({ requestHeaders: { Accept: "application/json" } }, cb);
    expect(cb).toHaveBeenCalledWith({
      requestHeaders: { Accept: "application/json", "x-catcut-session": "secret-token" },
    });
  });

  it("guards window opens and navigations while allowing data: and opening external http(s) links", () => {
    let openHandler:
      | ((details: { url: string }) => { action: string; overrideBrowserWindowOptions?: Record<string, unknown> })
      | null = null;
    let willNavigate: ((event: { preventDefault(): void }, url: string) => void) | null = null;
    const openExternal = vi.fn(async () => {});

    const webContents: NavigationWebContentsLike = {
      setWindowOpenHandler: (fn) => {
        openHandler = fn;
      },
      on: (_event, fn) => {
        willNavigate = fn;
      },
    };
    attachNavigationGuards(webContents, {
      getTrustedOrigin: () => TRUSTED_ORIGIN,
      openExternal,
      iconPath: "C:\\icon.ico",
    });

    expect(openHandler!({ url: `${TRUSTED_ORIGIN}/popup` })).toEqual({
      action: "allow",
      overrideBrowserWindowOptions: { autoHideMenuBar: true, icon: "C:\\icon.ico" },
    });
    expect(openHandler!({ url: "https://example.com" })).toEqual({ action: "deny" });
    expect(openExternal).toHaveBeenCalledWith("https://example.com");

    expect(openHandler!({ url: "file:///etc/passwd" })).toEqual({ action: "deny" });
    expect(openExternal).toHaveBeenCalledTimes(1);

    const preventData = vi.fn();
    willNavigate!({ preventDefault: preventData }, "data:text/html,<h1>splash</h1>");
    expect(preventData).not.toHaveBeenCalled();

    const preventTrusted = vi.fn();
    willNavigate!({ preventDefault: preventTrusted }, `${TRUSTED_ORIGIN}/projects`);
    expect(preventTrusted).not.toHaveBeenCalled();

    const preventExternal = vi.fn();
    willNavigate!({ preventDefault: preventExternal }, "https://docs.example.com");
    expect(preventExternal).toHaveBeenCalledTimes(1);
    expect(openExternal).toHaveBeenCalledWith("https://docs.example.com");
  });
});

describe("Lifecycle and powerMonitor recovery", () => {
  it("suppresses dialog.showErrorBox once quitting has started", () => {
    const appHandlers = new Map<string, () => void>();
    const procHandlers = new Map<string, (...args: unknown[]) => void>();
    const app = {
      on: (event: string, fn: () => void) => {
        appHandlers.set(event, fn);
      },
      quit: vi.fn(),
      exit: vi.fn(),
    };
    const processRef = {
      on: (event: string, fn: (...args: unknown[]) => void) => {
        procHandlers.set(event, fn);
      },
    };
    const dialog = { showErrorBox: vi.fn() };
    const logger = { log: vi.fn() };
    const shutdown = vi.fn();
    let quitting = false;
    let mainWindow: unknown = null;

    installLifecycleHooks({
      app,
      processRef,
      dialog,
      logger,
      getMainWindow: () => mainWindow,
      shutdown,
      isQuitting: () => quitting,
      appName: "CatCut",
    });

    // Teardown in progress: never pop a blocking modal error box.
    quitting = true;
    procHandlers.get("uncaughtException")!(new Error("late teardown error"));
    expect(dialog.showErrorBox).not.toHaveBeenCalled();
    expect(app.exit).not.toHaveBeenCalled();

    // Window already open: log and do not show modal.
    quitting = false;
    mainWindow = { id: 1 };
    procHandlers.get("uncaughtException")!(new Error("non-fatal"));
    expect(dialog.showErrorBox).not.toHaveBeenCalled();

    // Pre-window startup crash: show modal, shutdown, exit(1).
    mainWindow = null;
    procHandlers.get("uncaughtException")!(new Error("fatal boot"));
    expect(dialog.showErrorBox).toHaveBeenCalledWith("CatCut", "fatal boot");
    expect(shutdown).toHaveBeenCalledTimes(1);
    expect(app.exit).toHaveBeenCalledWith(1);

    appHandlers.get("window-all-closed")!();
    expect(app.quit).toHaveBeenCalledTimes(1);
  });

  it("debounces wake recovery to 5s, restarts unhealthy backend silently, and dismisses splash without reloading", async () => {
    const events = new Map<string, () => void>();
    let currentTime = 0;
    const executeJavaScript = vi.fn<(code: string) => Promise<void>>(async () => {});
    const win = {
      isDestroyed: () => false,
      webContents: { executeJavaScript },
    };
    const callOrder: string[] = [];
    const supervisor = {
      checkHealth: vi.fn(async () => false),
      shutdown: vi.fn(() => {
        callOrder.push("shutdown");
      }),
      start: vi.fn(async () => {
        callOrder.push("start");
      }),
      waitForReady: vi.fn(async () => {}),
    };
    const logger = { log: vi.fn() };

    installPowerMonitorRecovery({
      powerMonitor: {
        on: (event, fn) => {
          events.set(event, fn);
        },
      },
      getMainWindow: () => win,
      isQuitting: () => false,
      hasDevUrl: false,
      getBackendPort: () => 6500,
      supervisor,
      logger,
      debounceMs: 5_000,
      now: () => currentTime,
    });

    events.get("resume")!();
    await new Promise((r) => setImmediate(r));
    expect(supervisor.checkHealth).toHaveBeenCalledWith(6500);
    expect(supervisor.shutdown).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(["shutdown", "start"]);
    expect(supervisor.start).toHaveBeenCalledWith(6500);
    expect(supervisor.waitForReady).toHaveBeenCalledWith(6500, 8_000);
    expect(executeJavaScript).toHaveBeenCalledTimes(1);
    expect(executeJavaScript.mock.calls[0][0]).toContain("__dismissAppSplash");

    // Within 5s debounce window: ignored.
    currentTime = 4_999;
    events.get("unlock-screen")!();
    await new Promise((r) => setImmediate(r));
    expect(supervisor.checkHealth).toHaveBeenCalledTimes(1);

    // After 5s debounce window with healthy backend: no restart, still dismiss splash.
    currentTime = 5_000;
    supervisor.checkHealth.mockResolvedValueOnce(true);
    events.get("unlock-screen")!();
    await new Promise((r) => setImmediate(r));
    expect(supervisor.checkHealth).toHaveBeenCalledTimes(2);
    expect(supervisor.start).toHaveBeenCalledTimes(1);
    expect(executeJavaScript).toHaveBeenCalledTimes(2);
  });
});
