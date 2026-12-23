// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "../../src/renderer/src/ErrorBoundary";
import { dismissAppSplash, installAppSplashHelper } from "../../src/renderer/src/splash";

function ThrowingChild(): never {
  throw new Error("boom-render-failure");
}

function ThrowingFalsyChild({ value }: { value: unknown }): never {
  throw value;
}

describe("Splash dismissal and ErrorBoundary (Phase 3.1)", () => {
  let root: Root | null = null;
  let container: HTMLDivElement;
  let prevActEnv: unknown;
  let hadActEnv = false;

  beforeEach(() => {
    vi.useFakeTimers();
    const g = globalThis as Record<string, unknown>;
    hadActEnv = "IS_REACT_ACT_ENVIRONMENT" in g;
    prevActEnv = g.IS_REACT_ACT_ENVIRONMENT;
    g.IS_REACT_ACT_ENVIRONMENT = true;
    document.body.innerHTML = '<div id="app-splash" style="opacity:1"></div><div id="root"></div>';
    container = document.getElementById("root") as HTMLDivElement;
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    const g = globalThis as Record<string, unknown>;
    if (hadActEnv) {
      g.IS_REACT_ACT_ENVIRONMENT = prevActEnv;
    } else {
      delete g.IS_REACT_ACT_ENVIRONMENT;
    }
    delete window.__dismissAppSplash;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("fades #app-splash immediately via dataset.dismissing and opacity 0, removes it after 200ms, and exposes window.__dismissAppSplash", () => {
    installAppSplashHelper();
    expect(window.__dismissAppSplash).toBe(dismissAppSplash);

    const splash = document.getElementById("app-splash")!;
    dismissAppSplash();
    expect(splash.dataset.dismissing).toBe("true");
    expect(splash.style.opacity).toBe("0");
    expect(splash.style.pointerEvents).toBe("none");
    expect(document.getElementById("app-splash")).not.toBeNull();

    // Calling again is a no-op and does not throw
    dismissAppSplash();

    vi.advanceTimersByTime(199);
    expect(document.getElementById("app-splash")).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(document.getElementById("app-splash")).toBeNull();
  });

  it("dismisses #app-splash inside ErrorBoundary catch and exposes a /?legacy=1 escape link", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    root = createRoot(container);
    act(() => {
      root!.render(
        <ErrorBoundary>
          <ThrowingChild />
        </ErrorBoundary>,
      );
    });

    const splash = document.getElementById("app-splash")!;
    expect(splash.dataset.dismissing).toBe("true");
    expect(splash.style.opacity).toBe("0");

    const legacyLink = container.querySelector('a[href="/?legacy=1"]');
    expect(legacyLink).not.toBeNull();
    expect(legacyLink?.textContent?.trim().length).toBeGreaterThan(0);
    expect(container.textContent).toContain("boom-render-failure");

    vi.advanceTimersByTime(200);
    expect(document.getElementById("app-splash")).toBeNull();
  });

  it("handles falsy thrown values in ErrorBoundary, dismisses #app-splash, and renders /?legacy=1", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    for (const falsy of ["", null]) {
      document.body.innerHTML = '<div id="app-splash" style="opacity:1"></div><div id="root"></div>';
      container = document.getElementById("root") as HTMLDivElement;
      root = createRoot(container);
      act(() => {
        root!.render(
          <ErrorBoundary>
            <ThrowingFalsyChild value={falsy} />
          </ErrorBoundary>,
        );
      });

      const splash = document.getElementById("app-splash")!;
      expect(splash.dataset.dismissing).toBe("true");
      expect(splash.style.opacity).toBe("0");
      expect(container.querySelector('a[href="/?legacy=1"]')).not.toBeNull();
      expect(container.textContent).toContain("An unexpected UI error occurred.");

      act(() => {
        root?.unmount();
      });
      root = null;
    }
  });
});
