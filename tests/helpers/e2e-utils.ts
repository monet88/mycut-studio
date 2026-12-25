import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { type BrowserContext, type ElectronApplication, expect, type Page, type TestInfo } from "@playwright/test";
import { buildStrictCspHeader } from "../../src/backend/app/ui-serving";
import { isPortFree } from "./electron-test-utils";

const EXTERNAL_NET_RE = /^(?:https?|wss?):\/\/(?!(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?:\/|$))/i;

export type BlockedExternalRequest = { url: string; method: string; resourceType: string };

export async function installExternalNetworkBlocker(
  electronApp: ElectronApplication,
): Promise<BlockedExternalRequest[]> {
  const blocked: BlockedExternalRequest[] = [];
  await electronApp.context().route(EXTERNAL_NET_RE, async (route) => {
    const req = route.request();
    blocked.push({
      url: req.url(),
      method: req.method(),
      resourceType: req.resourceType(),
    });
    await route.abort();
  });
  return blocked;
}

export interface ExternalRequestAssertionOptions {
  allowGoogleFonts?: boolean;
}

const LOOPBACK_PROXY_HINT =
  "Hint: if a local HTTPS/ad-block proxy injected into loopback HTML, exclude electron.exe/MyCut.exe (see docs/TESTING.md §1).";

export function assertNoUnexpectedExternalRequests(
  blocked: BlockedExternalRequest[],
  options: ExternalRequestAssertionOptions = {},
): void {
  const telemetryOrServiceRequests = blocked.filter((r) =>
    /telemetry|feedback|catalog|update|manifest|r2\.|workers\.dev|supabase/i.test(r.url),
  );
  expect(telemetryOrServiceRequests).toEqual([]);

  if (options.allowGoogleFonts === false) {
    expect(blocked, blocked.length > 0 ? LOOPBACK_PROXY_HINT : undefined).toEqual([]);
    return;
  }

  const unexpectedExternal = blocked.filter(
    (r) => !/^https?:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com)\//i.test(r.url),
  );
  expect(unexpectedExternal, unexpectedExternal.length > 0 ? LOOPBACK_PROXY_HINT : undefined).toEqual([]);
}

export interface WindowDiagnostics {
  pageErrors: string[];
  consoleErrors: string[];
  failedRequests: string[];
}

export function attachApi503Tracker(electronApp: ElectronApplication): string[] {
  const api503Responses: string[] = [];
  electronApp.context().on("response", (response) => {
    try {
      const url = new URL(response.url());
      if (url.pathname.startsWith("/api/") && response.status() === 503) {
        api503Responses.push(`${response.status()} ${url.pathname}`);
      }
    } catch {
      // Ignore non-URL responses.
    }
  });
  return api503Responses;
}

export function trackWindowDiagnostics(electronApp: ElectronApplication): WindowDiagnostics {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];
  const attached = new WeakSet<Page>();

  const attach = (page: Page) => {
    if (attached.has(page)) return;
    attached.add(page);
    const isDevToolsPage = () => page.url().startsWith("devtools://");
    page.on("pageerror", (err) => {
      if (isDevToolsPage()) return;
      pageErrors.push(err.stack || err.message);
    });
    page.on("console", (msg) => {
      if (isDevToolsPage()) return;
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("requestfailed", (req) => {
      if (isDevToolsPage()) return;
      failedRequests.push(`${req.method()} ${req.url()} (${req.failure()?.errorText || "failed"})`);
    });
  };

  for (const win of electronApp.windows()) {
    attach(win);
  }
  electronApp.on("window", attach);

  return { pageErrors, consoleErrors, failedRequests };
}

export function assertStrictCspHeader(csp: string | undefined): void {
  expect(csp, "Dashboard v2 HTML must include Content-Security-Policy").toBeTruthy();
  const match = /(?:^|;\s*)script-src 'self' 'nonce-([A-Za-z0-9+/=]+)'(?:;|$)/.exec(csp!);
  expect(match, `Unexpected script-src directive in CSP: ${csp}. ${LOOPBACK_PROXY_HINT}`).not.toBeNull();
  const nonce = match![1]!;
  expect(Buffer.from(nonce, "base64").byteLength).toBeGreaterThanOrEqual(16);
  expect(csp, LOOPBACK_PROXY_HINT).toBe(buildStrictCspHeader(nonce));
}

export interface RootResponseRecord {
  status: number;
  csp: string | undefined;
}

export function trackInitialRootResponses(electronApp: ElectronApplication): RootResponseRecord[] {
  const responses: RootResponseRecord[] = [];
  electronApp.context().on("response", (res) => {
    try {
      const req = res.request();
      const parsed = new URL(res.url());
      if (
        req.isNavigationRequest() &&
        (parsed.pathname === "/" || parsed.pathname === "/index.html") &&
        !parsed.searchParams.getAll("legacy").includes("1")
      ) {
        responses.push({
          status: res.status(),
          csp: res.headers()["content-security-policy"],
        });
      }
    } catch {
      // Ignore non-URL responses.
    }
  });
  return responses;
}

const cspViolationLists = new WeakMap<BrowserContext, string[]>();

function installCspViolationDomListener(): void {
  const g = globalThis as unknown as {
    document?: {
      addEventListener: (
        type: string,
        listener: (event: { effectiveDirective: string; blockedURI: string }) => void,
        useCapture: boolean,
      ) => void;
    };
    __catcutE2eCspViolation?: (s: string) => void;
    __catcutE2eCspAttached?: boolean;
  };
  if (!g.document || g.__catcutE2eCspAttached) return;
  g.__catcutE2eCspAttached = true;
  g.document.addEventListener(
    "securitypolicyviolation",
    (event) => {
      g.__catcutE2eCspViolation?.(`${event.effectiveDirective}: ${event.blockedURI || "inline"}`);
    },
    true,
  );
}

export async function attachContextCspViolationListener(electronApp: ElectronApplication): Promise<string[]> {
  const context = electronApp.context();
  let violations = cspViolationLists.get(context);
  if (!violations) {
    violations = [];
    cspViolationLists.set(context, violations);
    try {
      await context.exposeFunction("__catcutE2eCspViolation", (detail: string) => {
        violations!.push(detail);
      });
      await context.addInitScript(installCspViolationDomListener);
    } catch (err) {
      cspViolationLists.delete(context);
      throw err;
    }
  }
  await Promise.all(
    context.pages().map((page) => page.evaluate(installCspViolationDomListener).catch(() => {})),
  );
  return violations;
}

export async function waitForDashboardReady(mainWindow: Page): Promise<void> {
  await mainWindow.waitForLoadState("domcontentloaded", { timeout: 30_000 });
  await mainWindow.waitForLoadState("load", { timeout: 45_000 });
  await mainWindow.waitForFunction(
    () => {
      const g = globalThis as unknown as {
        document?: {
          getElementById: (id: string) => { childElementCount: number; innerText?: string } | null;
        };
      };
      const root = g.document?.getElementById("root");
      return Boolean(root && root.childElementCount > 0 && (root.innerText || "").trim().length > 0);
    },
    undefined,
    { timeout: 45_000, polling: 200 },
  );
  await mainWindow.waitForFunction(
    () => {
      const g = globalThis as unknown as {
        document?: { getElementById: (id: string) => unknown };
        getComputedStyle: (el: unknown) => { display: string; opacity: string; visibility: string };
      };
      const splash = g.document?.getElementById("app-splash");
      if (!splash) return true;
      const style = g.getComputedStyle(splash);
      return style.display === "none" || style.opacity === "0" || style.visibility === "hidden";
    },
    undefined,
    { timeout: 45_000, polling: 200 },
  );
  await mainWindow.waitForFunction(
    () => {
      const g = globalThis as unknown as { document?: { readyState?: string } };
      return g.document?.readyState === "complete";
    },
    undefined,
    { timeout: 30_000, polling: 200 },
  );
}

export interface ExtraDiagnostics {
  mainWindow?: Page | null;
  consoleErrors?: string[];
  failedRequests?: string[];
}

export async function attachDiagnostics(
  testInfo: TestInfo,
  userDataDir: string,
  getStdioLogs: () => string,
  pageErrors: string[],
  prefix = "",
  extra?: ExtraDiagnostics,
): Promise<void> {
  const namePrefix = prefix ? `${prefix}-` : "";
  const stdio = getStdioLogs();
  if (stdio) {
    await testInfo.attach(`${namePrefix}electron-stdio.log`, { body: stdio, contentType: "text/plain" });
    if (process.env.CI === "true") {
      console.error(`[${namePrefix}e2e-diag:stdio]\n${stdio.split(/\r?\n/).slice(-40).join("\n")}`);
    }
  }
  if (pageErrors.length > 0) {
    const joinedErrors = pageErrors.join("\n");
    await testInfo.attach(`${namePrefix}page-errors.log`, { body: joinedErrors, contentType: "text/plain" });
    if (process.env.CI === "true") {
      console.error(`[${namePrefix}e2e-diag:pageerror]\n${joinedErrors}`);
    }
  }
  if (extra?.consoleErrors && extra.consoleErrors.length > 0) {
    const joinedConsole = extra.consoleErrors.join("\n");
    await testInfo.attach(`${namePrefix}console-errors.log`, { body: joinedConsole, contentType: "text/plain" });
    if (process.env.CI === "true") {
      console.error(`[${namePrefix}e2e-diag:console]\n${joinedConsole}`);
    }
  }
  if (extra?.failedRequests && extra.failedRequests.length > 0) {
    const joinedFailed = extra.failedRequests.join("\n");
    await testInfo.attach(`${namePrefix}failed-requests.log`, { body: joinedFailed, contentType: "text/plain" });
    if (process.env.CI === "true") {
      console.error(`[${namePrefix}e2e-diag:requestfailed]\n${joinedFailed}`);
    }
  }
  if (extra?.mainWindow && !extra.mainWindow.isClosed()) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const domState = await Promise.race([
        extra.mainWindow.evaluate(() => {
          const g = globalThis as unknown as {
            location?: { href?: string };
            document?: {
              readyState?: string;
              getElementById: (id: string) => { childElementCount: number; innerText?: string } | null;
            };
            getComputedStyle: (el: unknown) => { display: string };
            sessionStorage?: { getItem: (k: string) => string | null };
            __dismissAppSplash?: unknown;
          };
          const root = g.document?.getElementById("root");
          const splash = g.document?.getElementById("app-splash");
          return {
            url: g.location?.href ?? "",
            readyState: g.document?.readyState ?? "",
            rootChildCount: root?.childElementCount ?? -1,
            rootTextLen: (root?.innerText || "").trim().length,
            splashDisplay: splash ? g.getComputedStyle(splash).display : "absent",
            bootRetries: g.sessionStorage?.getItem("__catcut_boot_retries") ?? null,
            hasDismissFn: typeof g.__dismissAppSplash,
          };
        }),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), 3_000);
        }),
      ]);
      if (domState) {
        const json = JSON.stringify(domState, null, 2);
        await testInfo.attach(`${namePrefix}dom-state.json`, { body: json, contentType: "application/json" });
        if (process.env.CI === "true") {
          console.error(`[${namePrefix}e2e-diag:dom-state]\n${json}`);
        }
      }
    } catch {
      // Ignore evaluation errors if renderer crashed or navigated during diagnostics.
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  const mainLogPath = path.join(userDataDir, "logs", "catcut-main.log");
  if (existsSync(mainLogPath)) {
    const mainLog = readFileSync(mainLogPath, "utf8");
    await testInfo.attach(`${namePrefix}catcut-main.log`, {
      body: mainLog,
      contentType: "text/plain",
    });
    if (process.env.CI === "true") {
      console.error(`[${namePrefix}e2e-diag:main-log]\n${mainLog.split(/\r?\n/).slice(-40).join("\n")}`);
    }
  }
}

export async function waitForAssetsSettled(page: Page): Promise<void> {
  type ImgLike = {
    complete: boolean;
    naturalWidth: number;
    decode?: () => Promise<void>;
    addEventListener: (type: string, cb: () => void, opts?: { once?: boolean }) => void;
    getAttribute: (name: string) => string | null;
  };
  await page.evaluate(async () => {
    const g = globalThis as unknown as {
      document: {
        fonts: { ready: Promise<unknown> };
        querySelectorAll: (sel: string) => ArrayLike<ImgLike>;
      };
    };
    await g.document.fonts.ready;
    const imgs = Array.from(g.document.querySelectorAll("img"));
    await Promise.all(
      imgs.map(async (img) => {
        if (!img.complete) {
          await new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          });
        }
        if (img.naturalWidth > 0 && typeof img.decode === "function") {
          await img.decode().catch(() => {});
        }
      }),
    );
  });
  const brokenImages = await page.evaluate(() => {
    const g = globalThis as unknown as {
      document: { querySelectorAll: (sel: string) => ArrayLike<ImgLike> };
    };
    return Array.from(g.document.querySelectorAll("img"))
      .filter((img) => !img.complete || img.naturalWidth === 0)
      .map((img) => img.getAttribute("src") ?? "");
  });
  expect(brokenImages).toEqual([]);
}

export async function waitForScreenshotReady(page: Page): Promise<void> {
  await expect(page.getByTestId("app-version")).toBeVisible();
  await expect(page.getByTestId("app-version")).toContainText(/\S/);
  await expect(page.getByTestId("win-maximize")).toHaveAttribute("aria-label", /\S+/);
  await page.waitForFunction(
    () => {
      const g = globalThis as unknown as {
        document?: { getElementById: (id: string) => unknown };
      };
      return !g.document?.getElementById("app-splash");
    },
    undefined,
    { timeout: 10_000, polling: 50 },
  );
  await waitForAssetsSettled(page);
}

export async function ensureBuiltAndPortFree(
  rootDir = path.resolve(__dirname, "../.."),
  remoteDebuggingPort = 9223,
): Promise<void> {
  const mainEntry = path.join(rootDir, "out", "main", "index.js");
  if (!existsSync(mainEntry)) {
    throw new Error(`Missing built entry at ${mainEntry}. Run "pnpm build" before "pnpm test:e2e".`);
  }
  const uiNextEntry = path.join(rootDir, "out", "runtime", "ui-next", "index.html");
  if (!existsSync(uiNextEntry)) {
    throw new Error(`Missing staged Dashboard v2 at ${uiNextEntry}. Run "pnpm build" before "pnpm test:e2e".`);
  }
  if (!(await isPortFree(remoteDebuggingPort))) {
    throw new Error(
      `Remote debugging port ${remoteDebuggingPort} is already in use on 127.0.0.1. Close any running CatCut/Electron dev instance before running E2E tests.`,
    );
  }
}
