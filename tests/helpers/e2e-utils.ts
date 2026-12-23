import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { type ElectronApplication, expect, type Page, type TestInfo } from "@playwright/test";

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

export function assertNoUnexpectedExternalRequests(blocked: BlockedExternalRequest[]): void {
  const telemetryOrServiceRequests = blocked.filter((r) =>
    /telemetry|feedback|catalog|update|manifest|r2\.|workers\.dev|supabase/i.test(r.url),
  );
  expect(telemetryOrServiceRequests).toEqual([]);

  const unexpectedExternal = blocked.filter(
    (r) => !/^https?:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com)\//i.test(r.url),
  );
  expect(unexpectedExternal).toEqual([]);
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
    { timeout: 45_000 },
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
    { timeout: 45_000 },
  );
  await mainWindow.waitForFunction(
    () => {
      const g = globalThis as unknown as { document?: { readyState?: string } };
      return g.document?.readyState === "complete";
    },
    undefined,
    { timeout: 30_000 },
  );
}

export async function attachDiagnostics(
  testInfo: TestInfo,
  userDataDir: string,
  getStdioLogs: () => string,
  pageErrors: string[],
  prefix = "",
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
