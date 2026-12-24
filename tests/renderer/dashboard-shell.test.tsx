// @vitest-environment jsdom
import { act, lazy, StrictMode, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CatCutBridge } from "../../src/shared/contracts/ipc/bridge";
import type { UpdateProgressEvent } from "../../src/shared/contracts/ipc/schemas";
import type { ApiClient } from "../../src/renderer/src/api/client";
import { AppShell } from "../../src/renderer/src/components/AppShell";
import {
  isSafeAuthUrl,
  isSafeExternalUrl,
  isSafeHttpsUrl,
  isSafeLocalImageUrl,
  isSafeProjectThumbnailUrl,
  openSafeExternal,
} from "../../src/renderer/src/platform/bridge";
import { settingsAuthStore } from "../../src/renderer/src/state/settings";
import { uiStore } from "../../src/renderer/src/state/ui";

function createMockBridge(overrides?: Partial<CatCutBridge>): {
  bridge: CatCutBridge;
  emitMaximized: (value: boolean) => void;
  emitUpdateProgress: (event: UpdateProgressEvent) => void;
  unsubscribeMax: ReturnType<typeof vi.fn>;
  unsubscribeProgress: ReturnType<typeof vi.fn>;
} {
  let maxListener: ((isMaximized: boolean) => void) | null = null;
  let progressListener: ((event: UpdateProgressEvent) => void) | null = null;
  const unsubscribeMax = vi.fn(() => {
    maxListener = null;
  });
  const unsubscribeProgress = vi.fn(() => {
    progressListener = null;
  });

  const bridge: CatCutBridge = {
    isElectron: true,
    getPathForFile: vi.fn(() => ""),
    getAppInfo: vi.fn(async () => ({
      name: "CatCut",
      version: "1.0.3",
      port: 6500,
      userData: "/tmp",
      resourcesDir: "/tmp",
      isPackaged: false,
      platform: "win32",
    })),
    openFileDialog: vi.fn(async () => []),
    openFolderDialog: vi.fn(async () => null),
    showItemInFolder: vi.fn(async () => {}),
    openExternal: vi.fn(async () => true),
    clearAppCache: vi.fn(async () => ({ success: true as const })),
    getAppCacheInfo: vi.fn(async () => ({ bytes: 0, formattedSize: "0 B" })),
    getAppVersion: vi.fn(async () => ({ currentVersion: "1.0.3", factoryVersion: "1.0.3" })),
    checkForUpdates: vi.fn(async () => ({
      hasUpdate: false,
      currentVersion: "1.0.3",
      requiresFullInstaller: false,
      manifest: null,
    })),
    startHotUpdate: vi.fn(async () => ({ success: true })),
    relaunchApp: vi.fn(async () => {}),
    markBootVerified: vi.fn(),
    notifyUiReady: vi.fn(),
    onUpdateProgress: vi.fn((cb) => {
      progressListener = cb;
      return unsubscribeProgress;
    }),
    minimize: vi.fn(async () => {}),
    maximize: vi.fn(async () => true),
    close: vi.fn(async () => {}),
    isMaximized: vi.fn(async () => false),
    onMaximizedChange: vi.fn((cb) => {
      maxListener = cb;
      return unsubscribeMax;
    }),
    ...overrides,
  };

  return {
    bridge,
    emitMaximized: (value: boolean) => maxListener?.(value),
    emitUpdateProgress: (event: UpdateProgressEvent) => progressListener?.(event),
    unsubscribeMax,
    unsubscribeProgress,
  };
}

function createMockApi(overrides?: Partial<ApiClient>): ApiClient {
  return {
    listProjects: vi.fn(async () => ({ projects: [] })),
    getProject: vi.fn(),
    createProject: vi.fn(),
    saveProject: vi.fn(),
    deleteProject: vi.fn(),
    duplicateProject: vi.fn(),
    touchOpenProject: vi.fn(),
    getProjectCacheInfo: vi.fn(),
    clearProjectCache: vi.fn(),
    importProjectZip: vi.fn(),
    getSettings: vi.fn(),
    saveSettings: vi.fn(async (patch) => ({
      success: true as const,
      settings: { language: patch.language ?? "en" },
    })),
    getAuthSession: vi.fn(async () => ({
      configured: false,
      authenticated: false,
      user: null,
    })),
    startGoogleAuth: vi.fn(async () => ({
      ok: false as const,
      configured: false,
      error: "Not configured",
    })),
    signOut: vi.fn(async () => ({ ok: true as const })),
    submitFeedback: vi.fn(async () => ({ ok: true as const, delivery: "local" })),
    getNotifications: vi.fn(async () => ({
      source: "fallback",
      updatedAt: null,
      items: [],
      readIds: [],
    })),
    markNotificationsRead: vi.fn(async (payload) => ({
      ok: true as const,
      readIds: payload.ids ?? (payload.id ? [payload.id] : []),
    })),
    getCommunity: vi.fn(async () => ({
      source: "fallback",
      updatedAt: null,
      links: [],
    })),
    getSupport: vi.fn(async () => ({
      source: "fallback",
      updatedAt: null,
      enabled: false,
      buttonLabel: "",
      buttonLabelVi: "",
      title: "",
      titleVi: "",
      message: "",
      messageVi: "",
      vietqr: null,
      international: null,
      machineCode: "1234",
    })),
    getLegal: vi.fn(async () => ({
      source: "fallback",
      updatedAt: null,
      en: null,
      vi: null,
    })),
    getPromo: vi.fn(async () => ({
      source: "fallback",
      enabled: false,
      title: "",
      subtitle: "",
      badge: "",
      imageUrl: "",
      linkUrl: "",
      updatedAt: null,
    })),
    getUpdateManifest: vi.fn(async () => {
      throw new Error("offline");
    }),
    ...overrides,
  } as unknown as ApiClient;
}

function setInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("Dashboard shell (Phase 3.3)", () => {
  let root: Root | null = null;
  let container: HTMLDivElement;
  let originalCatcutDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    originalCatcutDescriptor = Object.getOwnPropertyDescriptor(window, "catcut");
    document.body.innerHTML = '<div id="app-splash" style="opacity:1"></div><div id="root"></div>';
    container = document.getElementById("root") as HTMLDivElement;
    settingsAuthStore.dispatch({ type: "set_language", language: "en" });
    settingsAuthStore.dispatch({ type: "set_auth_status", status: "loading" });
    uiStore.dispatch({ type: "clear" });
    uiStore.dispatch({ type: "set_active_tab", tab: "video_home" });
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    if (originalCatcutDescriptor) {
      Object.defineProperty(window, "catcut", originalCatcutDescriptor);
    } else {
      delete (window as { catcut?: unknown }).catcut;
    }
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("validates external, auth, and local image URLs strictly", async () => {
    const { bridge } = createMockBridge();
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });

    expect(isSafeExternalUrl("https://example.com/docs")).toBe(true);
    expect(isSafeExternalUrl("http://127.0.0.1:6500/auth")).toBe(true);
    expect(isSafeHttpsUrl("https://example.com/avatar.png")).toBe(true);
    expect(isSafeHttpsUrl("http://example.com/avatar.png")).toBe(false);
    expect(isSafeHttpsUrl("http://127.0.0.1:6500/avatar.png")).toBe(false);
    expect(isSafeHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeExternalUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeExternalUrl("data:text/html,hi")).toBe(false);
    expect(isSafeExternalUrl("file:///C:/Windows/win.ini")).toBe(false);
    expect(isSafeExternalUrl("http:example.com")).toBe(false);
    expect(isSafeExternalUrl("//example.com")).toBe(false);
    expect(isSafeExternalUrl("/\\example.com")).toBe(false);
    expect(isSafeExternalUrl("https://user:pass@example.com")).toBe(false);
    expect(isSafeExternalUrl("https://example.com\n")).toBe(false);
    expect(isSafeExternalUrl("https://ex\tample.com")).toBe(false);
    expect(isSafeExternalUrl("")).toBe(false);
    expect(isSafeExternalUrl("/relative")).toBe(false);

    expect(isSafeAuthUrl("https://auth.example.com/google")).toBe(true);
    expect(isSafeAuthUrl("http://127.0.0.1:6500/callback")).toBe(true);
    expect(isSafeAuthUrl("http://localhost:6500/callback")).toBe(true);
    expect(isSafeAuthUrl("http://[::1]:6500/callback")).toBe(true);
    expect(isSafeAuthUrl("http://auth.example.com/google")).toBe(false);
    expect(isSafeAuthUrl("http://127.0.0.1.evil.com/google")).toBe(false);
    expect(isSafeAuthUrl("https://user:pass@auth.example.com/google")).toBe(false);

    expect(isSafeLocalImageUrl("/promo/banner.png")).toBe(true);
    expect(isSafeLocalImageUrl("/stickers/x.png")).toBe(true);
    expect(isSafeLocalImageUrl("/projects/p1/cover.jpg")).toBe(true);
    expect(isSafeLocalImageUrl("/uploads/a.png")).toBe(true);
    expect(isSafeLocalImageUrl("/api/projects/x")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/../api/x")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/%2e%2e/api/x")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/%2E%2Fcover.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/p1/%5ccover.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("//evil.com/banner.png")).toBe(false);
    expect(isSafeLocalImageUrl("/\\evil.com/banner.png")).toBe(false);
    expect(isSafeLocalImageUrl("\\\\evil")).toBe(false);
    expect(isSafeLocalImageUrl("promo/banner.png")).toBe(false);
    expect(isSafeLocalImageUrl("https://evil.com/banner.png")).toBe(false);
    expect(isSafeLocalImageUrl("/promo/a\nb.png")).toBe(false);

    expect(isSafeProjectThumbnailUrl("/projects/p1/cover.jpg")).toBe(true);
    expect(isSafeProjectThumbnailUrl("/uploads/a.png")).toBe(true);
    expect(isSafeProjectThumbnailUrl("/promo/banner.png")).toBe(false);
    expect(isSafeProjectThumbnailUrl("/stickers/x.png")).toBe(false);
    expect(isSafeProjectThumbnailUrl("/api/projects/x")).toBe(false);
    expect(isSafeProjectThumbnailUrl("/projects/../api/x")).toBe(false);
    expect(isSafeProjectThumbnailUrl("/projects/%2e%2e/api/x")).toBe(false);
    expect(isSafeProjectThumbnailUrl("/projects/../promo/banner.png")).toBe(false);
    expect(isSafeProjectThumbnailUrl("\\\\evil")).toBe(false);
    expect(isSafeProjectThumbnailUrl("/\\evil")).toBe(false);

    expect(await openSafeExternal("javascript:alert(1)")).toBe(false);
    expect(bridge.openExternal).not.toHaveBeenCalled();
    expect(await openSafeExternal("https://example.com")).toBe(true);
    expect(bridge.openExternal).toHaveBeenCalledWith("https://example.com/");
  });

  it("wires window controls, version, single markBootVerified in StrictMode, and dismisses #app-splash", async () => {
    const { bridge, emitMaximized, unsubscribeMax, unsubscribeProgress } = createMockBridge();
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });
    const api = createMockApi();
    const onNavigateLegacy = vi.fn();

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <StrictMode>
          <AppShell api={api} onNavigateLegacy={onNavigateLegacy} />
        </StrictMode>,
      );
    });

    expect(bridge.markBootVerified).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("v1.0.3");
    expect(document.getElementById("app-splash")?.dataset.dismissing).toBe("true");

    const minBtn = container.querySelector<HTMLButtonElement>('[data-testid="win-minimize"]')!;
    const maxBtn = container.querySelector<HTMLButtonElement>('[data-testid="win-maximize"]')!;
    const closeBtn = container.querySelector<HTMLButtonElement>('[data-testid="win-close"]')!;

    await act(async () => {
      minBtn.click();
      maxBtn.click();
      closeBtn.click();
    });
    expect(bridge.minimize).toHaveBeenCalledTimes(1);
    expect(bridge.maximize).toHaveBeenCalledTimes(1);
    expect(bridge.close).toHaveBeenCalledTimes(1);

    await act(async () => {
      emitMaximized(true);
    });
    expect(maxBtn.getAttribute("aria-label")).toBe("Restore");

    act(() => {
      root!.unmount();
      root = null;
    });
    expect(unsubscribeMax).toHaveBeenCalledTimes(
      (bridge.onMaximizedChange as ReturnType<typeof vi.fn>).mock.calls.length,
    );
    expect(unsubscribeProgress).toHaveBeenCalledTimes(
      (bridge.onUpdateProgress as ReturnType<typeof vi.fn>).mock.calls.length,
    );
  });

  it("toggles vi/en language immediately, persists via saveSettings, and rolls back on failure", async () => {
    const { bridge } = createMockBridge();
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });
    const saveSettings = vi
      .fn()
      .mockResolvedValueOnce({ success: true as const, settings: { language: "vi" } })
      .mockRejectedValueOnce(new Error("disk full"));
    const api = createMockApi({ saveSettings });

    root = createRoot(container);
    await act(async () => {
      root!.render(<AppShell api={api} onNavigateLegacy={vi.fn()} />);
    });

    const toggle = container.querySelector<HTMLButtonElement>('[data-testid="language-toggle"]')!;
    expect(container.querySelector('[data-testid="hero-create-project"]')?.textContent).toContain(
      "Create project",
    );

    await act(async () => {
      toggle.click();
    });
    expect(saveSettings).toHaveBeenCalledWith({ language: "vi" });
    expect(container.querySelector('[data-testid="hero-create-project"]')?.textContent).toContain(
      "Tạo dự án mới",
    );

    await act(async () => {
      toggle.click();
    });
    expect(saveSettings).toHaveBeenCalledWith({ language: "en" });
    expect(settingsAuthStore.getState().language).toBe("vi");
    expect(container.querySelector('[data-testid="language-error-banner"]')).not.toBeNull();
  });

  it("loads notifications, marks items read, and blocks unsafe community links", async () => {
    const { bridge } = createMockBridge();
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });
    const markNotificationsRead = vi.fn(async (payload: { ids?: string[] }) => ({
      ok: true as const,
      readIds: payload.ids ?? [],
    }));
    const api = createMockApi({
      getNotifications: vi.fn(async () => ({
        source: "disk-cache",
        updatedAt: null,
        items: [
          { id: "n1", title: "Release Note", body: "New slice ready" },
          { id: "n2", title: "Tip", body: "Press Esc to close" },
        ],
        readIds: [],
      })),
      markNotificationsRead,
      getCommunity: vi.fn(async () => ({
        source: "disk-cache",
        updatedAt: null,
        links: [
          { id: "bad", label: "Unsafe", url: "javascript:alert(1)" },
          { id: "good", label: "Docs", url: "https://example.com/community" },
        ],
      })),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<AppShell api={api} onNavigateLegacy={vi.fn()} />);
    });

    const bell = container.querySelector<HTMLButtonElement>('[data-testid="notifications-toggle"]')!;
    expect(bell.textContent).toContain("2");

    await act(async () => {
      bell.click();
    });
    const item1 = container.querySelector<HTMLButtonElement>('[data-testid="notification-item-n1"]')!;
    await act(async () => {
      item1.click();
    });
    expect(markNotificationsRead).toHaveBeenCalledWith({ ids: ["n1"] });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="community-toggle"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="community-link-bad"]')!.click();
    });
    expect(bridge.openExternal).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="community-error"]')?.textContent).toContain(
      "Blocked unsafe external link.",
    );

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="community-link-good"]')!.click();
    });
    expect(bridge.openExternal).toHaveBeenCalledWith("https://example.com/community");
  });

  it("handles update check available -> install progress -> relaunch and offline fallback without bridge", async () => {
    const { bridge, emitUpdateProgress } = createMockBridge({
      checkForUpdates: vi.fn(async () => ({
        hasUpdate: true,
        currentVersion: "1.0.3",
        requiresFullInstaller: false,
        manifest: { version: "1.1.0" },
      })),
      startHotUpdate: vi.fn(async () => {
        emitUpdateProgress({ status: "downloading", percent: 55 });
        return { success: true };
      }),
    });
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });
    const api = createMockApi();

    root = createRoot(container);
    await act(async () => {
      root!.render(<AppShell api={api} onNavigateLegacy={vi.fn()} />);
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="check-updates-button"]')!.click();
    });
    expect(container.querySelector('[data-testid="update-banner"]')?.textContent).toContain("1.1.0");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="update-install-button"]')!.click();
    });
    expect(bridge.startHotUpdate).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="update-relaunch-button"]')).not.toBeNull();

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="update-relaunch-button"]')!.click();
    });
    expect(bridge.relaunchApp).toHaveBeenCalledTimes(1);

    // Offline fallback without window.catcut
    act(() => {
      root!.unmount();
    });
    Object.defineProperty(window, "catcut", { value: undefined, configurable: true, writable: true });
    root = createRoot(container);
    await act(async () => {
      root!.render(<AppShell api={api} onNavigateLegacy={vi.fn()} />);
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="check-updates-button"]')!.click();
    });
    expect(api.getUpdateManifest).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="update-banner"]')?.textContent).toContain("offline");
  });

  it("routes deferred Phase 4 tabs, Hero tools, and Settings to legacy dashboard and opens create_project slot", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 23, 9, 0, 0));
    const { bridge } = createMockBridge();
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });
    const onNavigateLegacy = vi.fn();
    const api = createMockApi({
      getPromo: vi.fn(async () => ({
        source: "disk-cache",
        enabled: true,
        title: "Promo Title",
        subtitle: "Promo Desc",
        badge: "HOT",
        imageUrl: "",
        linkUrl: "https://example.com/promo",
        updatedAt: null,
      })),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <AppShell
          api={api}
          onNavigateLegacy={onNavigateLegacy}
          renderModal={(modal) => <div data-testid="slotted-modal">{modal.type}</div>}
        >
          <div data-testid="projects-slot">slot</div>
        </AppShell>,
      );
    });

    expect(container.querySelector('[data-testid="sidebar-greeting"]')?.textContent).toBe(
      "Good morning",
    );
    expect(container.querySelector('[data-testid="projects-slot"]')).not.toBeNull();

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="nav-tts"]')!.click();
    });
    expect(uiStore.getState().activeTab).toBe("tts");
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="nav-clone-voices"]')!.click();
    });
    expect(uiStore.getState().activeTab).toBe("clone_voices");
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="nav-video-home"]')!.click();
    });
    expect(uiStore.getState().activeTab).toBe("video_home");
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="hero-tool-tts"]')!.click();
    });
    expect(uiStore.getState().activeTab).toBe("tts");
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="nav-video-home"]')!.click();
    });
    expect(onNavigateLegacy).not.toHaveBeenCalled();

    for (const testId of ["nav-footage-finder", "hero-tool-footage"]) {
      await act(async () => {
        container.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)!.click();
      });
      expect(uiStore.getState().activeTab).toBe("footage_finder");
      await act(async () => {
        container.querySelector<HTMLButtonElement>('[data-testid="nav-video-home"]')!.click();
      });
    }
    expect(onNavigateLegacy).not.toHaveBeenCalled();

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-button"]')!.click();
    });
    expect(onNavigateLegacy).not.toHaveBeenCalled();
    expect(uiStore.getState().modals).toEqual([{ type: "settings" }]);
    await act(async () => {
      uiStore.dispatch({ type: "pop" });
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="sidebar-promo-banner"]')!.click();
    });
    expect(bridge.openExternal).toHaveBeenCalledWith("https://example.com/promo");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="hero-create-project"]')!.click();
    });
    expect(uiStore.getState().modals).toEqual([{ type: "create_project" }]);
    expect(container.querySelector('[data-testid="slotted-modal"]')?.textContent).toBe(
      "create_project",
    );
  });

  it("shows honest unconfigured AuthModal with zero google/start calls, and opens LegalModal", async () => {
    const { bridge } = createMockBridge();
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });
    const startGoogleAuth = vi.fn();
    const api = createMockApi({
      startGoogleAuth,
      getLegal: vi.fn(async () => ({
        source: "disk-cache",
        updatedAt: null,
        en: {
          termsSections: [{ id: "t1", title: "Terms Section", paragraphs: ["Terms body"] }],
          privacySections: [{ id: "p1", title: "Privacy Section", paragraphs: ["Privacy body"] }],
        },
        vi: null,
      })),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<AppShell api={api} onNavigateLegacy={vi.fn()} />);
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="sidebar-signin-button"]')!.click();
    });
    expect(container.querySelector('[data-testid="auth-unconfigured"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="auth-google-start"]')).toBeNull();
    expect(startGoogleAuth).not.toHaveBeenCalled();

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="auth-open-terms"]')!.click();
    });
    expect(container.textContent).toContain("Terms Section");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="legal-tab-privacy"]')!.click();
    });
    expect(container.textContent).toContain("Privacy Section");

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    // Escape pops only the topmost LegalModal, returning to AuthModal.
    expect(container.querySelector('[data-testid="auth-modal-dialog"]')).not.toBeNull();
  });

  it("polls configured Google OAuth every 1.2s, stops on sign-in, stops at 300s timeout, and aborts/clears timer on close", async () => {
    vi.useFakeTimers();
    const { bridge } = createMockBridge();
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });

    let sessionCalls = 0;
    const getAuthSession = vi.fn(async (_signal?: AbortSignal) => {
      sessionCalls += 1;
      if (sessionCalls >= 4) {
        return {
          configured: true,
          authenticated: true,
          user: {
            id: "u1",
            email: "alice@example.com",
            fullName: "Alice",
            provider: "google" as const,
            lastSignInAt: "2026-12-23T00:00:00.000Z",
          },
        };
      }
      return { configured: true, authenticated: false, user: null };
    });

    const api = createMockApi({
      getAuthSession,
      startGoogleAuth: vi.fn(async () => ({
        ok: true as const,
        configured: true as const,
        authUrl: "https://auth.example.com/google",
        state: "st1",
      })),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<AppShell api={api} onNavigateLegacy={vi.fn()} />);
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="sidebar-signin-button"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="auth-google-start"]')!.click();
    });
    expect(bridge.openExternal).toHaveBeenCalledWith("https://auth.example.com/google");

    // Poll 1 at 1.2s -> not signed in; Poll 2 at 2.4s -> signed in & modal closes.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_200);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_200);
    });
    expect(settingsAuthStore.getState().authStatus).toBe("signed_in");
    expect(container.querySelector('[data-testid="auth-modal-dialog"]')).toBeNull();

    // Sign out from Sidebar
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="sidebar-signout-button"]')!.click();
    });
    expect(api.signOut).toHaveBeenCalledTimes(1);
    expect(settingsAuthStore.getState().authStatus).toBe("signed_out");

    // Timeout after 300s
    const neverSignedIn = vi.fn(async () => ({
      configured: true,
      authenticated: false,
      user: null,
    }));
    const timeoutApi = createMockApi({
      getAuthSession: neverSignedIn,
      startGoogleAuth: vi.fn(async () => ({
        ok: true as const,
        configured: true as const,
        authUrl: "https://auth.example.com/google",
        state: "st2",
      })),
    });
    await act(async () => {
      root!.render(<AppShell api={timeoutApi} onNavigateLegacy={vi.fn()} />);
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="sidebar-signin-button"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="auth-google-start"]')!.click();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(301_200);
    });
    expect(container.querySelector('[data-testid="auth-error"]')?.textContent).toContain(
      "timed out",
    );

    // Abort in-flight poll and clear timer on close (and block unsafe authUrl first).
    const unsafeApi = createMockApi({
      getAuthSession: vi.fn(async () => ({
        configured: true,
        authenticated: false,
        user: null,
      })),
      startGoogleAuth: vi.fn(async () => ({
        ok: true as const,
        configured: true as const,
        authUrl: "javascript:alert(1)",
        state: "st-bad",
      })),
    });
    const openExternalSpy = bridge.openExternal as ReturnType<typeof vi.fn>;
    openExternalSpy.mockClear();
    await act(async () => {
      uiStore.dispatch({ type: "clear" });
      root!.render(<AppShell api={unsafeApi} onNavigateLegacy={vi.fn()} />);
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="sidebar-signin-button"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="auth-google-start"]')!.click();
    });
    expect(openExternalSpy).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="auth-error"]')?.textContent).toContain(
      "Blocked unsafe external link.",
    );

    let aborted = false;
    let pollingStarted = false;
    let pollCallCount = 0;
    const abortApi = createMockApi({
      getAuthSession: vi.fn(async (signal?: AbortSignal) => {
        if (pollingStarted) {
          pollCallCount += 1;
          return new Promise<never>((_resolve, reject) => {
            signal?.addEventListener("abort", () => {
              aborted = true;
              reject(new DOMException("Aborted", "AbortError"));
            });
          });
        }
        return { configured: true, authenticated: false, user: null };
      }),
      startGoogleAuth: vi.fn(async () => {
        pollingStarted = true;
        return {
          ok: true as const,
          configured: true as const,
          authUrl: "https://auth.example.com/google",
          state: "st3",
        };
      }),
    });
    await act(async () => {
      uiStore.dispatch({ type: "clear" });
      root!.render(<AppShell api={abortApi} onNavigateLegacy={vi.fn()} />);
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="sidebar-signin-button"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="auth-google-start"]')!.click();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_200);
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="auth-modal-close"]')!.click();
    });
    expect(aborted).toBe(true);
    const countAfterClose = pollCallCount;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(pollCallCount).toBe(countAfterClose);
  });

  it("validates FeedbackModal, reports honest local vs webhook delivery, and renders SupportModal", async () => {
    const { bridge } = createMockBridge();
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });
    const submitFeedback = vi
      .fn()
      .mockResolvedValueOnce({ ok: true as const, delivery: "local" })
      .mockResolvedValueOnce({ ok: true as const, delivery: "webhook" })
      .mockResolvedValueOnce({ ok: false as const, error: "Server rejected" });

    const api = createMockApi({
      submitFeedback,
      getSupport: vi.fn(async () => ({
        source: "disk-cache",
        updatedAt: null,
        enabled: true,
        buttonLabel: "Support",
        buttonLabelVi: "Ủng hộ",
        title: "Support Us",
        titleVi: "Ủng hộ",
        message: "Thank you",
        messageVi: "Cảm ơn",
        vietqr: null,
        international: { kofiUrl: "https://ko-fi.com/catcut" },
        machineCode: "9876",
      })),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<AppShell api={api} onNavigateLegacy={vi.fn()} />);
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="feedback-button"]')!.click();
    });

    const formSubmit = () =>
      container.querySelector<HTMLButtonElement>('[data-testid="feedback-submit"]')!.click();
    const desc = () =>
      container.querySelector<HTMLTextAreaElement>('[data-testid="feedback-description"]')!;

    // Empty description rejected client-side
    await act(async () => {
      formSubmit();
    });
    expect(submitFeedback).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="feedback-error"]')).not.toBeNull();

    // Local delivery message
    await act(async () => {
      setInputValue(desc(), "Great editor");
    });
    await act(async () => {
      formSubmit();
    });
    expect(container.querySelector('[data-testid="feedback-success"]')?.textContent).toContain(
      "locally",
    );

    // Webhook delivery message
    await act(async () => {
      setInputValue(desc(), "Send relay");
    });
    await act(async () => {
      formSubmit();
    });
    expect(container.querySelector('[data-testid="feedback-success"]')?.textContent).toContain(
      "relay",
    );

    // Error response
    await act(async () => {
      setInputValue(desc(), "Trigger error");
    });
    await act(async () => {
      formSubmit();
    });
    expect(container.querySelector('[data-testid="feedback-error"]')?.textContent).toContain(
      "Server rejected",
    );

    // Support modal
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="support-button"]')!.click();
    });
    expect(container.textContent).toContain("9876");
  });

  it("gates external promo images to source='r2', blocks unsafe relative image paths, and sets no-referrer", async () => {
    const { bridge } = createMockBridge();
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });

    const cases = [
      { source: "disk-cache", imageUrl: "https://cdn.example.com/p.png", expectImg: false },
      { source: "fallback", imageUrl: "https://cdn.example.com/p.png", expectImg: false },
      { source: "r2", imageUrl: "//evil.com/p.png", expectImg: false },
      { source: "r2", imageUrl: "/\\evil.com/p.png", expectImg: false },
      { source: "r2", imageUrl: "http://cdn.example.com/p.png", expectImg: false },
      { source: "fallback", imageUrl: "/promo/local.png", expectImg: true },
      { source: "r2", imageUrl: "https://cdn.example.com/p.png", expectImg: true },
    ];

    root = createRoot(container);
    for (const testCase of cases) {
      const api = createMockApi({
        getPromo: vi.fn(async () => ({
          source: testCase.source,
          enabled: true,
          title: "Promo",
          subtitle: "",
          badge: "NEW",
          imageUrl: testCase.imageUrl,
          linkUrl: "",
          updatedAt: null,
        })),
      });
      await act(async () => {
        root!.render(<AppShell key={`${testCase.source}-${testCase.imageUrl}`} api={api} onNavigateLegacy={vi.fn()} />);
      });
      const img = container.querySelector<HTMLImageElement>(".dash-promo-image");
      expect(Boolean(img)).toBe(testCase.expectImg);
      if (img) {
        expect(img.getAttribute("referrerpolicy")).toBe("no-referrer");
      }
    }

    for (const avatarCase of [
      { avatarUrl: "http://cdn.example.com/a.png", expectImg: false },
      { avatarUrl: "https://cdn.example.com/a.png", expectImg: true },
    ]) {
      await act(async () => {
        settingsAuthStore.dispatch({
          type: "set_auth_session",
          configured: true,
          authenticated: true,
          user: {
            id: "u1",
            email: "alice@example.com",
            fullName: "Alice",
            provider: "google",
            avatarUrl: avatarCase.avatarUrl,
            lastSignInAt: "2026-12-23T00:00:00.000Z",
          },
        });
        root!.render(<AppShell key={avatarCase.avatarUrl} api={createMockApi()} onNavigateLegacy={vi.fn()} />);
      });
      const avatar = container.querySelector<HTMLImageElement>("img.dash-avatar");
      expect(Boolean(avatar)).toBe(avatarCase.expectImg);
      if (avatar) {
        expect(avatar.getAttribute("referrerpolicy")).toBe("no-referrer");
      }
    }
  });

  it("reports offline on null manifest, compares semver fallback, allows full installer button, and guards NaN percent", async () => {
    let emitProgressFn: ((event: UpdateProgressEvent) => void) | null = null;
    const { bridge } = createMockBridge({
      checkForUpdates: vi
        .fn()
        .mockResolvedValueOnce({
          hasUpdate: false,
          currentVersion: "1.0.3",
          requiresFullInstaller: false,
          manifest: null,
        })
        .mockResolvedValueOnce({
          hasUpdate: false,
          currentVersion: "1.0.3",
          requiresFullInstaller: false,
          manifest: { version: "1.0.3" },
        })
        .mockResolvedValueOnce({
          hasUpdate: true,
          currentVersion: "1.0.3",
          requiresFullInstaller: true,
          manifest: { version: "2.0.0", type: "full" },
        }),
      onUpdateProgress: vi.fn((cb) => {
        emitProgressFn = cb;
        return vi.fn();
      }),
    });
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });

    const saveSettings = vi.fn().mockRejectedValueOnce(new Error("save failed"));
    const api = createMockApi({ saveSettings });
    root = createRoot(container);
    await act(async () => {
      root!.render(<AppShell api={api} onNavigateLegacy={vi.fn()} />);
    });

    const checkBtn = container.querySelector<HTMLButtonElement>('[data-testid="check-updates-button"]')!;
    await act(async () => {
      checkBtn.click();
    });
    expect(container.querySelector('[data-testid="update-banner"]')?.textContent).toContain("offline");

    await act(async () => {
      checkBtn.click();
    });
    expect(container.querySelector('[data-testid="update-banner"]')?.textContent).toContain("up to date");

    await act(async () => {
      checkBtn.click();
    });
    expect(container.querySelector('[data-testid="update-install-button"]')).not.toBeNull();

    await act(async () => {
      emitProgressFn?.({ status: "downloading", percent: Number.NaN });
    });
    expect(container.querySelector('[data-testid="update-banner"]')?.textContent).toContain("0%");
    expect(container.querySelector('[data-testid="update-banner"]')?.textContent).not.toContain("NaN");

    // Trigger langError and verify active update banner stays visible.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="language-toggle"]')!.click();
    });
    expect(container.querySelector('[data-testid="language-error-banner"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="update-banner"]')).not.toBeNull();

    // Non-checkForUpdates semver fallback
    const getUpdateManifest = vi
      .fn()
      .mockResolvedValueOnce({ version: "1.0.3" })
      .mockResolvedValueOnce({ version: "1.0.2" })
      .mockResolvedValueOnce({ version: "1.2.0" });
    const partialBridge = createMockBridge({ checkForUpdates: undefined }).bridge;
    Object.defineProperty(window, "catcut", { value: partialBridge, configurable: true, writable: true });
    const fallbackApi = createMockApi({ getUpdateManifest });
    await act(async () => {
      root!.render(<AppShell key="semver-fallback" api={fallbackApi} onNavigateLegacy={vi.fn()} />);
    });
    const fbCheckBtn = container.querySelector<HTMLButtonElement>('[data-testid="check-updates-button"]')!;
    await act(async () => {
      fbCheckBtn.click();
    });
    expect(container.querySelector('[data-testid="update-banner"]')?.textContent).toContain("up to date");
    await act(async () => {
      fbCheckBtn.click();
    });
    expect(container.querySelector('[data-testid="update-banner"]')?.textContent).toContain("up to date");
    await act(async () => {
      fbCheckBtn.click();
    });
    expect(container.querySelector('[data-testid="update-banner"]')?.textContent).toContain("1.2.0");
  });

  it("handles AuthModal openExternal failure, hung poll 300s timeout, stacked LegalModal polling lifetime, and transient session errors", async () => {
    vi.useFakeTimers();
    const { bridge } = createMockBridge({
      openExternal: vi.fn(async () => false),
    });
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });

    const failOpenApi = createMockApi({
      getAuthSession: vi.fn(async () => ({ configured: true, authenticated: false, user: null })),
      startGoogleAuth: vi.fn(async () => ({
        ok: true as const,
        configured: true as const,
        authUrl: "https://auth.example.com/google",
        state: "st-fail-open",
      })),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<AppShell api={failOpenApi} onNavigateLegacy={vi.fn()} />);
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="sidebar-signin-button"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="auth-google-start"]')!.click();
    });
    expect(container.querySelector('[data-testid="auth-polling"]')).toBeNull();
    expect(container.querySelector('[data-testid="auth-error"]')?.textContent).toContain("Could not start");
    expect(settingsAuthStore.getState().authStatus).toBe("signed_out");

    // Transient session fetch error must not show unconfigured
    const transientApi = createMockApi({
      getAuthSession: vi.fn(async () => {
        throw new Error("HTTP 500");
      }),
    });
    await act(async () => {
      uiStore.dispatch({ type: "clear" });
      settingsAuthStore.dispatch({ type: "set_auth_status", status: "loading" });
      root!.render(<AppShell key="transient" api={transientApi} onNavigateLegacy={vi.fn()} />);
    });
    expect(settingsAuthStore.getState().authStatus).toBe("signed_out");
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="sidebar-signin-button"]')!.click();
    });
    expect(container.querySelector('[data-testid="auth-unconfigured"]')).toBeNull();
    expect(container.querySelector('[data-testid="auth-error"]')?.textContent).toContain("HTTP 500");

    // Remote http:// authUrl rejected
    const httpAuthBridge = createMockBridge({ openExternal: vi.fn(async () => true) }).bridge;
    Object.defineProperty(window, "catcut", { value: httpAuthBridge, configurable: true, writable: true });
    const remoteHttpApi = createMockApi({
      getAuthSession: vi.fn(async () => ({ configured: true, authenticated: false, user: null })),
      startGoogleAuth: vi.fn(async () => ({
        ok: true as const,
        configured: true as const,
        authUrl: "http://auth.example.com/google",
        state: "st-http",
      })),
    });
    await act(async () => {
      uiStore.dispatch({ type: "clear" });
      root!.render(<AppShell key="remote-http" api={remoteHttpApi} onNavigateLegacy={vi.fn()} />);
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="sidebar-signin-button"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="auth-google-start"]')!.click();
    });
    expect(httpAuthBridge.openExternal).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="auth-error"]')?.textContent).toContain("Blocked unsafe");

    // Stacked LegalModal keeps AuthModal polling alive; closing AuthModal resets polling -> signed_out
    let pollCalls = 0;
    let pollingStarted = false;
    const stackedApi = createMockApi({
      getAuthSession: vi.fn(async () => {
        if (pollingStarted) pollCalls += 1;
        return { configured: true, authenticated: false, user: null };
      }),
      startGoogleAuth: vi.fn(async () => {
        pollingStarted = true;
        return {
          ok: true as const,
          configured: true as const,
          authUrl: "http://127.0.0.1:6500/auth/google",
          state: "st-stack",
        };
      }),
    });
    await act(async () => {
      uiStore.dispatch({ type: "clear" });
      root!.render(<AppShell key="stacked" api={stackedApi} onNavigateLegacy={vi.fn()} />);
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="sidebar-signin-button"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="auth-google-start"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="auth-open-terms"]')!.click();
    });
    expect(container.querySelector('[data-testid="legal-modal-backdrop"]')?.hasAttribute("hidden")).toBe(false);
    expect(container.querySelector('[data-testid="auth-modal-backdrop"]')?.hasAttribute("hidden")).toBe(true);
    expect(container.querySelector('[data-testid="legal-tab-terms"]')?.getAttribute("role")).toBe("tab");
    expect(container.querySelector('[data-testid="legal-tab-terms"]')?.getAttribute("aria-selected")).toBe("true");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_500);
    });
    expect(pollCalls).toBeGreaterThanOrEqual(2);
    expect(settingsAuthStore.getState().authStatus).toBe("polling");

    // Rapid double close_by_type removes only LegalModal, not AuthModal
    await act(async () => {
      const legalClose = container.querySelector<HTMLButtonElement>('[data-testid="legal-modal-close"]')!;
      legalClose.click();
      legalClose.click();
    });
    expect(container.querySelector('[data-testid="legal-modal-backdrop"]')).toBeNull();
    expect(container.querySelector('[data-testid="auth-modal-backdrop"]')?.hasAttribute("hidden")).toBe(false);

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="auth-modal-close"]')!.click();
    });
    expect(settingsAuthStore.getState().authStatus).toBe("signed_out");

    // Hung getAuthSession() times out via dedicated 300s timer and aborts signal
    let hungAborted = false;
    let hungStarted = false;
    const hungApi = createMockApi({
      getAuthSession: vi.fn(async (signal?: AbortSignal) => {
        if (hungStarted) {
          return new Promise<never>((_resolve, reject) => {
            signal?.addEventListener("abort", () => {
              hungAborted = true;
              reject(new DOMException("Aborted", "AbortError"));
            });
          });
        }
        return { configured: true, authenticated: false, user: null };
      }),
      startGoogleAuth: vi.fn(async () => {
        hungStarted = true;
        return {
          ok: true as const,
          configured: true as const,
          authUrl: "https://auth.example.com/google",
          state: "st-hung",
        };
      }),
    });
    await act(async () => {
      uiStore.dispatch({ type: "clear" });
      root!.render(<AppShell key="hung" api={hungApi} onNavigateLegacy={vi.fn()} />);
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="sidebar-signin-button"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="auth-google-start"]')!.click();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_200);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(298_800);
    });
    expect(hungAborted).toBe(true);
    expect(settingsAuthStore.getState().authStatus).toBe("signed_out");
    expect(container.querySelector('[data-testid="auth-error"]')?.textContent).toContain("timed out");
  });

  it("handles ModalDialog isComposing Escape, focus trap/restore, popover close on modal open, markRead race, and late isMaximized", async () => {
    let emitMaxFn: ((value: boolean) => void) | null = null;
    let resolveInitialMax!: (value: boolean) => void;
    const { bridge } = createMockBridge({
      isMaximized: vi.fn(
        () =>
          new Promise<boolean>((resolve) => {
            resolveInitialMax = resolve;
          }),
      ),
      onMaximizedChange: vi.fn((cb) => {
        emitMaxFn = cb;
        return vi.fn();
      }),
    });
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });

    let resolveReq1!: (res: { ok: true; readIds: string[] }) => void;
    let resolveReq2!: (res: { ok: true; readIds: string[] }) => void;
    const markNotificationsRead = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<{ ok: true; readIds: string[] }>((resolve) => {
            resolveReq1 = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<{ ok: true; readIds: string[] }>((resolve) => {
            resolveReq2 = resolve;
          }),
      );
    const getNotifications = vi.fn(async () => ({
      source: "disk-cache",
      updatedAt: null,
      items: [
        { id: "n1", title: "One", body: "" },
        { id: "n2", title: "Two", body: "" },
      ],
      readIds: [],
    }));
    const api = createMockApi({ getNotifications, markNotificationsRead });

    root = createRoot(container);
    await act(async () => {
      root!.render(<AppShell api={api} onNavigateLegacy={vi.fn()} />);
    });

    // Late isMaximized() must not overwrite a newer onMaximizedChange push.
    await act(async () => {
      emitMaxFn?.(true);
    });
    await act(async () => {
      resolveInitialMax(false);
    });
    expect(container.querySelector('[data-testid="win-maximize"]')?.getAttribute("aria-label")).toBe("Restore");

    // Out-of-order markNotificationsRead keeps both read IDs.
    const bell = container.querySelector<HTMLButtonElement>('[data-testid="notifications-toggle"]')!;
    await act(async () => {
      bell.click();
    });
    expect(bell.getAttribute("aria-expanded")).toBe("true");
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="notification-item-n1"]')!.click();
      container.querySelector<HTMLButtonElement>('[data-testid="notification-item-n2"]')!.click();
    });
    await act(async () => {
      resolveReq2({ ok: true, readIds: ["n2"] });
    });
    await act(async () => {
      resolveReq1({ ok: true, readIds: ["n1"] });
    });
    expect(bell.querySelector(".dash-badge-dot")).toBeNull();

    // Opening Feedback modal closes active popover and focuses dialog; isComposing Escape is ignored.
    const feedbackBtn = container.querySelector<HTMLButtonElement>('[data-testid="feedback-button"]')!;
    feedbackBtn.focus();
    await act(async () => {
      feedbackBtn.click();
    });
    expect(container.querySelector('[data-testid="notifications-popover"]')).toBeNull();
    const dialog = container.querySelector<HTMLElement>('[data-testid="feedback-modal-dialog"]')!;
    expect(dialog.contains(document.activeElement)).toBe(true);

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", isComposing: true }));
    });
    expect(container.querySelector('[data-testid="feedback-modal-dialog"]')).not.toBeNull();

    // Focus wraps inside modal on Tab / Shift+Tab
    const focusables = Array.from(dialog.querySelectorAll<HTMLElement>("button, input, select, textarea"));
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    last.focus();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", cancelable: true }));
    });
    expect(document.activeElement).toBe(first);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(last);

    // Non-composing Escape closes modal and restores focus to trigger button.
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(container.querySelector('[data-testid="feedback-modal-dialog"]')).toBeNull();
    expect(document.activeElement).toBe(feedbackBtn);
  });

  it("renders HeroSection and children only on video_home, wires nav-video-home/aria-current, and wraps renderTab in Suspense + ErrorBoundary", async () => {
    const { bridge } = createMockBridge();
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });
    vi.spyOn(console, "error").mockImplementation(() => {});

    let resolveLazyTab!: (mod: { default: () => ReactElement }) => void;
    const LazyTts = lazy(
      () =>
        new Promise<{ default: () => ReactElement }>((resolve) => {
          resolveLazyTab = resolve;
        }),
    );

    const api = createMockApi();
    root = createRoot(container);
    await act(async () => {
      root!.render(
        <AppShell
          api={api}
          onNavigateLegacy={vi.fn()}
          renderTab={(tab) => {
            if (tab === "tts") return <LazyTts />;
            if (tab === "clone_voices") {
              throw new Error("tab-boom");
            }
            return <div data-testid="tab-footage">footage workspace</div>;
          }}
        >
          <div data-testid="projects-slot">home projects</div>
        </AppShell>,
      );
    });

    const homeBtn = container.querySelector<HTMLButtonElement>('[data-testid="nav-video-home"]')!;
    const ttsBtn = container.querySelector<HTMLButtonElement>('[data-testid="nav-tts"]')!;
    const cloneBtn = container.querySelector<HTMLButtonElement>('[data-testid="nav-clone-voices"]')!;
    const footageBtn = container.querySelector<HTMLButtonElement>('[data-testid="nav-footage-finder"]')!;
    expect(homeBtn.getAttribute("aria-current")).toBe("page");
    expect(homeBtn.className).toContain("dash-nav-item-active");
    expect(ttsBtn.getAttribute("aria-current")).toBeNull();
    expect(ttsBtn.querySelector(".dash-legacy-pill")).toBeNull();
    expect(cloneBtn.querySelector(".dash-legacy-pill")).toBeNull();
    expect(footageBtn.querySelector(".dash-legacy-pill")).toBeNull();
    expect(container.querySelector('[data-testid="hero-create-project"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="projects-slot"]')).not.toBeNull();

    // Switch to tts -> HeroSection + children hidden, Suspense fallback shown with localized loading text
    await act(async () => {
      uiStore.dispatch({ type: "set_active_tab", tab: "tts" });
    });
    expect(homeBtn.getAttribute("aria-current")).toBeNull();
    expect(homeBtn.className).not.toContain("dash-nav-item-active");
    expect(ttsBtn.getAttribute("aria-current")).toBe("page");
    expect(ttsBtn.className).toContain("dash-nav-item-active");
    expect(container.querySelector('[data-testid="hero-create-project"]')).toBeNull();
    expect(container.querySelector('[data-testid="projects-slot"]')).toBeNull();
    expect(container.querySelector('[data-testid="tab-loading-fallback"]')?.textContent).toContain("Loading...");

    // Resolve lazy tab
    await act(async () => {
      resolveLazyTab({ default: () => <div data-testid="tab-tts-ready">tts ready</div> });
    });
    expect(container.querySelector('[data-testid="tab-tts-ready"]')?.textContent).toBe("tts ready");

    // Switch to crashing tab -> inline ErrorBoundary catches without hiding Sidebar
    await act(async () => {
      uiStore.dispatch({ type: "set_active_tab", tab: "clone_voices" });
    });
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("tab-boom");
    expect(container.querySelector('[data-testid="nav-video-home"]')).not.toBeNull();
    expect(container.querySelector('a[href="/?legacy=1"]')).not.toBeNull();

    // Clicking nav-video-home returns cleanly and resets the per-tab ErrorBoundary
    await act(async () => {
      homeBtn.click();
    });
    expect(uiStore.getState().activeTab).toBe("video_home");
    expect(homeBtn.getAttribute("aria-current")).toBe("page");
    expect(container.querySelector('[data-testid="hero-create-project"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="projects-slot"]')).not.toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("renders crashing renderModal inside .modal-backdrop with dismiss button that clears uiStore.modals", async () => {
    const { bridge } = createMockBridge();
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });
    vi.spyOn(console, "error").mockImplementation(() => {});

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <AppShell
          api={createMockApi()}
          onNavigateLegacy={vi.fn()}
          renderModal={() => {
            throw new Error("modal-boom");
          }}
        />,
      );
    });

    await act(async () => {
      uiStore.dispatch({ type: "push", modal: { type: "create_project" } });
    });

    const backdrop = container.querySelector<HTMLElement>(".modal-backdrop");
    expect(backdrop).not.toBeNull();
    const alert = backdrop!.querySelector<HTMLElement>('[role="alert"]');
    expect(alert?.textContent).toContain("modal-boom");
    expect(container.querySelector('[data-testid="nav-video-home"]')).not.toBeNull();

    const closeBtn = alert!.querySelector<HTMLButtonElement>("button");
    expect(closeBtn?.textContent).toBe("Close");
    await act(async () => {
      closeBtn!.click();
    });

    expect(uiStore.getState().modals).toEqual([]);
    expect(container.querySelector(".modal-backdrop")).toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });
});
