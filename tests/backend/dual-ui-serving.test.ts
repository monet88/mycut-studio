import { mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import vm from "node:vm";
import type express from "express";
import { afterEach, describe, expect, it } from "vitest";
import { createApp, type CreateAppDeps } from "../../src/backend/app/createApp";
import {
  buildStrictCspHeader,
  injectBootPrefsScript,
  normalizeUiRequestPath,
  resolveUiNextDir,
  serializeJsonForScript,
} from "../../src/backend/app/ui-serving";
import type { ContainFsLike } from "../../src/backend/core/paths";
import type { BootPrefs } from "../../src/shared/contracts";
import { createTempDirManager } from "../helpers/temp-dir";

const { makeTempDir, cleanupTempDirs } = createTempDirManager("catcut-dual-ui-");

function writeFile(filePath: string, content: string): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
}

function seedSharedLegacyAssets(distDir: string): void {
  for (const [relPath, body] of [
    ["fonts/inter-latin.woff2", "font-latin"],
    ["fonts/inter-vi.woff2", "font-vi"],
    ["catcut-logo.png", "logo-png"],
    ["catcut-white.svg", "<svg>logo</svg>"],
    ["favicon.ico", "ico-data"],
    ["favicon.png", "png-data"],
  ] as const) {
    writeFile(path.join(distDir, relPath), body);
  }
}

function seedUiNext(
  uiNextDir: string,
  marker = "V2_UI",
  bootSrc = "/v2-assets/boot-e3a3e305.js",
): void {
  writeFile(
    path.join(uiNextDir, "index.html"),
    `<!doctype html><html><head><title>CatCut</title></head><body><script src="${bootSrc}"></script><div id="root">${marker}</div></body></html>`,
  );
  writeFile(path.join(uiNextDir, "v2-assets", "boot-e3a3e305.js"), `/* ${marker} hashed boot */`);
  writeFile(path.join(uiNextDir, "v2-assets", "boot.js"), `/* ${marker} unhashed boot */`);
  writeFile(path.join(uiNextDir, "v2-assets", "index-abc12345.js"), `/* ${marker} index */`);
  writeFile(path.join(uiNextDir, "v2-assets", "shared.js"), `/* ${marker} from ui-next */`);
}

function extractCspNonce(cspHeader: string | null): string {
  expect(cspHeader).toBeTruthy();
  const match = cspHeader!.match(/script-src 'self' 'nonce-([^']+)'/);
  expect(match?.[1]).toBeTruthy();
  return match![1]!;
}

async function listenEphemeral(app: express.Express): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Expected numeric loopback address");
  }
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections?.();
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

async function rawGet(
  baseUrl: string,
  rawPath: string,
  method: "GET" | "HEAD" = "GET",
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  const url = new URL(baseUrl);
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: url.hostname, port: Number(url.port), path: rawPath, method },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.on("error", reject);
    req.end();
  });
}

afterEach(() => {
  cleanupTempDirs();
});

describe("Dual-UI serving, OTA precedence, and strict nonce CSP (Phase 3)", () => {
  it("defaults to Dashboard v2 and Editor v2 when flags are unset, opts out with 0, enables with 1, and bypasses cleanly for ?legacy=1, /trdemo, and other routes", async () => {
    const root = makeTempDir("catcut-dual-ui-gate-");
    const distDir = path.join(root, "dist");
    const uiNextDir = path.join(root, "ui-next");
    writeFile(path.join(distDir, "index.html"), "<html><head></head><body>LEGACY_UI</body></html>");
    seedUiNext(uiNextDir, "V2_UI");

    const env: NodeJS.ProcessEnv = { CATCUT_ACTIVE_DIST: distDir };
    const instance = createApp({ appDataDir: root, resourcesDir: root, env, sessionToken: "tok" });
    const srv = await listenEphemeral(instance.app);
    try {
      // Flag unset -> default ui-next HTML on /, /index.html, and /project/:projectId with strict nonce CSP
      for (const route of ["/", "/index.html", "/project/cc_12345"]) {
        const defaultRes = await fetch(`${srv.baseUrl}${route}`);
        expect(defaultRes.status, `default GET ${route}`).toBe(200);
        const csp = defaultRes.headers.get("content-security-policy");
        const nonce = extractCspNonce(csp);
        expect(csp).toBe(
          `default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self'; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`,
        );
        expect(await defaultRes.text()).toContain("V2_UI");
      }

      // Flag "0" -> legacy HTML, no CSP header
      env.CATCUT_UI_DASHBOARD_V2 = "0";
      env.CATCUT_UI_EDITOR_V2 = "0";
      for (const route of ["/", "/index.html", "/project/cc_12345"]) {
        const zeroRes = await fetch(`${srv.baseUrl}${route}`);
        expect(zeroRes.status, `flag 0 GET ${route}`).toBe(200);
        expect(zeroRes.headers.get("content-security-policy")).toBeNull();
        expect(await zeroRes.text()).toContain("LEGACY_UI");
      }

      // Flag "1" -> ui-next HTML on /, /index.html, and /project/:projectId (not bypassed by express.static)
      env.CATCUT_UI_DASHBOARD_V2 = "1";
      env.CATCUT_UI_EDITOR_V2 = "1";
      for (const route of ["/", "/index.html", "/project/cc_12345"]) {
        const v2Res = await fetch(`${srv.baseUrl}${route}`);
        expect(v2Res.status, `flag 1 GET ${route}`).toBe(200);
        const csp = v2Res.headers.get("content-security-policy");
        const nonce = extractCspNonce(csp);
        expect(csp).toBe(
          `default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self'; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`,
        );
        expect(await v2Res.text()).toContain("V2_UI");
      }

      delete env.CATCUT_UI_DASHBOARD_V2;
      delete env.CATCUT_UI_EDITOR_V2;

      // Bypass routes -> legacy HTML, never strict CSP
      for (const route of [
        "/?legacy=1",
        "/index.html?legacy=1",
        "/?legacy=0&legacy=1",
        "/project/cc_12345?legacy=1",
        "/trdemo",
        "/trdemo/",
        "/editor",
      ]) {
        const bypassRes = await fetch(`${srv.baseUrl}${route}`);
        expect(bypassRes.status, `GET ${route}`).toBe(200);
        expect(bypassRes.headers.get("content-security-policy"), `CSP on ${route}`).toBeNull();
        expect(await bypassRes.text(), `body on ${route}`).toContain("LEGACY_UI");
      }

      // Missing ui-next/index.html -> fallback cleanly to legacy HTML with no CSP
      rmSync(path.join(uiNextDir, "index.html"));
      const fallbackRes = await fetch(`${srv.baseUrl}/`);
      expect(fallbackRes.status).toBe(200);
      expect(fallbackRes.headers.get("content-security-policy")).toBeNull();
      expect(await fallbackRes.text()).toContain("LEGACY_UI");
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("emits unique CSP nonces per response, places nonced __CATCUT_BOOT_PREFS__ before boot.js, and escapes script-breaking JSON", async () => {
    const root = makeTempDir("catcut-dual-ui-csp-");
    const distDir = path.join(root, "dist");
    const uiNextDir = path.join(root, "ui-next");
    writeFile(path.join(distDir, "index.html"), "<html><head></head><body>LEGACY</body></html>");
    seedUiNext(uiNextDir, "V2_NONCE");

    const customPrefs = {
      language: "</script>$&'\u2028\u2029",
      defaultFrameRate: 30,
      defaultImageDuration: 5,
      totalRamGb: 16,
      isLowRamDevice: false,
    } satisfies BootPrefs;

    const instance = createApp({
      appDataDir: root,
      resourcesDir: root,
      env: { CATCUT_ACTIVE_DIST: distDir },
      sessionToken: "tok",
      settings: {
        readBootPrefs: () => customPrefs,
      } as CreateAppDeps["settings"],
    });
    const srv = await listenEphemeral(instance.app);
    try {
      const res1 = await fetch(`${srv.baseUrl}/`);
      const html1 = await res1.text();
      const csp1 = res1.headers.get("content-security-policy");
      const nonce1 = extractCspNonce(csp1);

      const res2 = await fetch(`${srv.baseUrl}/`);
      const html2 = await res2.text();
      const csp2 = res2.headers.get("content-security-policy");
      const nonce2 = extractCspNonce(csp2);

      expect(nonce1).not.toBe(nonce2);
      expect(Buffer.from(nonce1, "base64").byteLength).toBeGreaterThanOrEqual(16);
      expect(csp1).toBe(buildStrictCspHeader(nonce1));
      expect(csp2).toBe(buildStrictCspHeader(nonce2));

      const expectedTag = `<script nonce="${nonce1}">window.__CATCUT_BOOT_PREFS__=${serializeJsonForScript(customPrefs)};</script>`;
      const prefsPos = html1.indexOf(expectedTag);
      const bootPos = html1.indexOf('<script src="/v2-assets/boot-e3a3e305.js"></script>');
      expect(prefsPos).toBeGreaterThan(-1);
      expect(bootPos).toBeGreaterThan(prefsPos);
      expect(html1).toContain("\\u003c/script>$&'\\u2028\\u2029");
      expect(html1).not.toContain("</script>$&");
      expect(html2).toContain(`<script nonce="${nonce2}">`);
      expect(res1.headers.get("cache-control")).toBe("no-cache");
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("mounts /v2-assets ahead of activeDistDir, applies boot.js no-cache vs immutable hashing, and falls through to shared fonts/brand assets", async () => {
    const root = makeTempDir("catcut-dual-ui-assets-");
    const distDir = path.join(root, "dist");
    const uiNextDir = path.join(root, "ui-next");
    writeFile(path.join(distDir, "index.html"), "<html><head></head><body>LEGACY</body></html>");
    writeFile(path.join(distDir, "v2-assets", "shared.js"), "/* from activeDistDir */");
    seedSharedLegacyAssets(distDir);
    seedUiNext(uiNextDir, "V2_ASSETS");

    const instance = createApp({
      appDataDir: root,
      resourcesDir: root,
      env: { CATCUT_ACTIVE_DIST: distDir },
      sessionToken: "tok",
    });
    const srv = await listenEphemeral(instance.app);
    try {
      // /v2-assets wins over activeDistDir/v2-assets
      const sharedRes = await fetch(`${srv.baseUrl}/v2-assets/shared.js`);
      expect(sharedRes.status).toBe(200);
      expect(await sharedRes.text()).toBe("/* V2_ASSETS from ui-next */");

      // Unhashed boot.js must never be cached as 1-year immutable
      const unhashedBoot = await fetch(`${srv.baseUrl}/v2-assets/boot.js`);
      expect(unhashedBoot.status).toBe(200);
      expect(unhashedBoot.headers.get("cache-control")).toBe("no-cache");
      expect(await unhashedBoot.text()).toBe("/* V2_ASSETS unhashed boot */");

      // Content-hashed assets are served immutable for 1 year
      for (const hashed of ["/v2-assets/boot-e3a3e305.js", "/v2-assets/index-abc12345.js"]) {
        const res = await fetch(`${srv.baseUrl}${hashed}`);
        expect(res.status, hashed).toBe(200);
        expect(res.headers.get("cache-control"), hashed).toContain("max-age=31536000");
        expect(res.headers.get("cache-control"), hashed).toContain("immutable");
      }

      // Shared fonts and brand assets fall through to activeDistDir
      for (const [assetPath, expected] of [
        ["/fonts/inter-latin.woff2", "font-latin"],
        ["/fonts/inter-vi.woff2", "font-vi"],
        ["/catcut-logo.png", "logo-png"],
        ["/catcut-white.svg", "<svg>logo</svg>"],
        ["/favicon.ico", "ico-data"],
        ["/favicon.png", "png-data"],
      ] as const) {
        const res = await fetch(`${srv.baseUrl}${assetPath}`);
        expect(res.status, assetPath).toBe(200);
        expect(await res.text(), assetPath).toBe(expected);
      }
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("preserves nested and flat CATCUT_ACTIVE_DIST / HotUpdater OTA precedence without escaping flat dirs or sibling temp dirs", async () => {
    const root = makeTempDir("catcut-dual-ui-ota-");

    // 1. Packaged nested layout: app.asar/ui + app.asar/ui-next
    const pkgRoot = path.join(root, "packaged");
    const pkgUi = path.join(pkgRoot, "ui");
    writeFile(path.join(pkgUi, "index.html"), "<html><head></head><body>PKG_LEGACY</body></html>");
    seedUiNext(path.join(pkgRoot, "ui-next"), "PKG_V2");

    // 2. Nested OTA layout with BOTH <activeDist>/ui-next and sibling <release>/ui-next -> <activeDist>/ui-next wins
    const otaNestedRoot = path.join(root, "Apps", "1.0.4");
    const otaNestedDist = path.join(otaNestedRoot, "dist");
    writeFile(path.join(otaNestedDist, "index.html"), "<html><head></head><body>OTA_NESTED_LEGACY</body></html>");
    seedUiNext(path.join(otaNestedRoot, "ui-next"), "OTA_SIBLING_V2");
    seedUiNext(path.join(otaNestedDist, "ui-next"), "OTA_INNER_V2");

    // 3. Flat OTA layout Apps/1.0.3 with sibling Apps/ui-next -> MUST NOT escape to Apps/ui-next
    const appsRoot = path.join(root, "Apps");
    const flatRelease = path.join(appsRoot, "1.0.3");
    writeFile(path.join(flatRelease, "index.html"), "<html><head></head><body>FLAT_LEGACY</body></html>");
    seedUiNext(path.join(appsRoot, "ui-next"), "BAD_APPS_SIBLING_V2");

    // 4. Flat OTA layout Apps/1.0.5 with its OWN nested Apps/1.0.5/ui-next -> resolves nested
    const flatWithOwnNext = path.join(appsRoot, "1.0.5");
    writeFile(path.join(flatWithOwnNext, "index.html"), "<html><head></head><body>FLAT_OWN_LEGACY</body></html>");
    seedUiNext(path.join(flatWithOwnNext, "ui-next"), "FLAT_OWN_V2");

    // 5. Temp sibling dir tmp/dist-a with sibling tmp/ui-next -> MUST NOT hijack sibling
    const tempParent = path.join(root, "tmp-case");
    const tempDistA = path.join(tempParent, "dist-a");
    writeFile(path.join(tempDistA, "index.html"), "<html><head></head><body>TEMP_DIST_A_LEGACY</body></html>");
    seedUiNext(path.join(tempParent, "ui-next"), "BAD_TEMP_SIBLING_V2");

    const env: NodeJS.ProcessEnv = {
      CATCUT_ACTIVE_DIST: pkgUi,
    };
    const instance = createApp({ appDataDir: root, resourcesDir: root, env, sessionToken: "tok" });
    const srv = await listenEphemeral(instance.app);
    try {
      expect(await (await fetch(`${srv.baseUrl}/`)).text()).toContain("PKG_V2");
      expect(await (await fetch(`${srv.baseUrl}/v2-assets/shared.js`)).text()).toBe("/* PKG_V2 from ui-next */");

      env.CATCUT_ACTIVE_DIST = otaNestedDist;
      expect(await (await fetch(`${srv.baseUrl}/`)).text()).toContain("OTA_INNER_V2");
      expect(await (await fetch(`${srv.baseUrl}/v2-assets/shared.js`)).text()).toBe(
        "/* OTA_INNER_V2 from ui-next */",
      );

      env.CATCUT_ACTIVE_DIST = flatRelease;
      const flatRes = await fetch(`${srv.baseUrl}/`);
      expect(flatRes.headers.get("content-security-policy")).toBeNull();
      expect(await flatRes.text()).toContain("FLAT_LEGACY");
      const flatAssetRes = await fetch(`${srv.baseUrl}/v2-assets/shared.js`);
      expect(flatAssetRes.status).toBe(404);
      expect(await flatAssetRes.text()).not.toContain("BAD_APPS_SIBLING_V2");

      env.CATCUT_ACTIVE_DIST = flatWithOwnNext;
      expect(await (await fetch(`${srv.baseUrl}/`)).text()).toContain("FLAT_OWN_V2");
      expect(await (await fetch(`${srv.baseUrl}/v2-assets/shared.js`)).text()).toBe("/* FLAT_OWN_V2 from ui-next */");

      env.CATCUT_ACTIVE_DIST = tempDistA;
      const tempRes = await fetch(`${srv.baseUrl}/`);
      expect(tempRes.headers.get("content-security-policy")).toBeNull();
      expect(await tempRes.text()).toContain("TEMP_DIST_A_LEGACY");
      const tempAssetRes = await fetch(`${srv.baseUrl}/v2-assets/shared.js`);
      expect(tempAssetRes.status).toBe(404);
      expect(await tempAssetRes.text()).not.toContain("BAD_TEMP_SIBLING_V2");
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("maintains separate mtime-aware HTML caches for legacy index.html and ui-next/index.html", async () => {
    const root = makeTempDir("catcut-dual-ui-cache-");
    const distDir = path.join(root, "dist");
    const uiNextDir = path.join(root, "ui-next");
    const legacyIndex = path.join(distDir, "index.html");
    const v2Index = path.join(uiNextDir, "index.html");

    writeFile(legacyIndex, "<html><head></head><body>LEGACY_V1</body></html>");
    seedUiNext(uiNextDir, "NEXT_V1");

    const instance = createApp({
      appDataDir: root,
      resourcesDir: root,
      env: { CATCUT_ACTIVE_DIST: distDir },
      sessionToken: "tok",
    });
    const srv = await listenEphemeral(instance.app);
    try {
      expect(await (await fetch(`${srv.baseUrl}/`)).text()).toContain("NEXT_V1");
      expect(await (await fetch(`${srv.baseUrl}/?legacy=1`)).text()).toContain("LEGACY_V1");

      const newer = new Date(Date.now() + 5_000);
      writeFile(v2Index, "<html><head></head><body>NEXT_V2</body></html>");
      utimesSync(v2Index, newer, newer);
      expect(await (await fetch(`${srv.baseUrl}/`)).text()).toContain("NEXT_V2");
      expect(await (await fetch(`${srv.baseUrl}/?legacy=1`)).text()).toContain("LEGACY_V1");

      writeFile(legacyIndex, "<html><head></head><body>LEGACY_V2</body></html>");
      utimesSync(legacyIndex, newer, newer);
      expect(await (await fetch(`${srv.baseUrl}/?legacy=1`)).text()).toContain("LEGACY_V2");
      expect(await (await fetch(`${srv.baseUrl}/`)).text()).toContain("NEXT_V2");
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("rejects symlink-escaped ui-next directories and index.html files", () => {
    const activeDist = path.resolve(path.sep, "app", "dist");
    const nestedCandidate = path.join(activeDist, "ui-next");
    const nestedIndex = path.join(nestedCandidate, "index.html");
    const siblingCandidate = path.join(path.dirname(activeDist), "ui-next");
    const siblingIndex = path.join(siblingCandidate, "index.html");
    const escapedTarget = path.resolve(path.sep, "outside", "evil");

    const fakeFs = {
      existsSync: (p: Parameters<ContainFsLike["existsSync"]>[0]) => {
        const key = String(p);
        return key === nestedIndex || key === siblingIndex;
      },
      lstatSync: (() => ({ isSymbolicLink: () => false })) as unknown as NonNullable<ContainFsLike["lstatSync"]>,
      realpathSync: ((p: Parameters<ContainFsLike["realpathSync"]>[0]) => {
        const key = String(p);
        if (key === activeDist) return activeDist;
        if (key === path.dirname(activeDist)) return path.dirname(activeDist);
        if (key === nestedCandidate || key === siblingCandidate) return escapedTarget;
        if (key === nestedIndex || key === siblingIndex) return path.join(escapedTarget, "index.html");
        return key;
      }) as ContainFsLike["realpathSync"],
    } satisfies ContainFsLike;

    expect(resolveUiNextDir(activeDist, fakeFs)).toBeNull();
  });

  it("normalizes percent-encoded, duplicate-slash, and Windows trailing-dot index paths with flag on and off", async () => {
    expect(normalizeUiRequestPath("/%E0%A4%A")).toBeNull();
    expect(normalizeUiRequestPath("/index.html%00")).toBeNull();
    expect(normalizeUiRequestPath("/.")).toBe("/.");
    expect(normalizeUiRequestPath("/..")).toBe("/..");
    expect(serializeJsonForScript(undefined)).toBe("null");
    expect(injectBootPrefsScript("<html><HEAD></HEAD><body></body></html>", { ok: true }, "n1")).toBe(
      '<html><HEAD></HEAD><body></body></html>'.replace(
        "</HEAD>",
        '<script nonce="n1">window.__CATCUT_BOOT_PREFS__={"ok":true};</script></HEAD>',
      ),
    );

    const root = makeTempDir("catcut-dual-ui-norm-");
    const distDir = path.join(root, "dist");
    const uiNextDir = path.join(root, "ui-next");
    writeFile(path.join(distDir, "index.html"), "<html><head></head><body>LEGACY_NORM</body></html>");
    seedUiNext(uiNextDir, "V2_NORM");

    const env: NodeJS.ProcessEnv = { CATCUT_ACTIVE_DIST: distDir, CATCUT_UI_DASHBOARD_V2: "0" };
    const instance = createApp({ appDataDir: root, resourcesDir: root, env, sessionToken: "tok" });
    const srv = await listenEphemeral(instance.app);
    try {
      for (const rawPath of ["/%69ndex.html", "//index.html", "/index.html.", "//"]) {
        const legacyRes = await rawGet(srv.baseUrl, rawPath);
        expect(legacyRes.status, `flag off ${rawPath}`).toBe(200);
        expect(legacyRes.headers["content-security-policy"], `flag off CSP ${rawPath}`).toBeUndefined();
        expect(legacyRes.headers["cache-control"], `flag off CC ${rawPath}`).toBe("no-cache");
        expect(legacyRes.body, `flag off prefs ${rawPath}`).toContain("window.__CATCUT_BOOT_PREFS__=");
        expect(legacyRes.body, `flag off body ${rawPath}`).toContain("LEGACY_NORM");
      }

      delete env.CATCUT_UI_DASHBOARD_V2;
      for (const rawPath of ["/%69ndex.html", "//index.html", "/index.html.", "//"]) {
        const v2Res = await rawGet(srv.baseUrl, rawPath);
        expect(v2Res.status, `default ${rawPath}`).toBe(200);
        const csp = typeof v2Res.headers["content-security-policy"] === "string"
          ? v2Res.headers["content-security-policy"]
          : null;
        const nonce = extractCspNonce(csp);
        expect(csp, `default CSP ${rawPath}`).toBe(buildStrictCspHeader(nonce));
        expect(v2Res.headers["cache-control"], `default CC ${rawPath}`).toBe("no-cache");
        expect(v2Res.body, `default body ${rawPath}`).toContain("V2_NORM");
      }

      // Missing /v2-assets/* returns 404 (not legacy 200 HTML) with ui-next present and absent
      for (const method of ["GET", "HEAD"] as const) {
        const missingAsset = await rawGet(srv.baseUrl, "/v2-assets/missing.js", method);
        expect(missingAsset.status, `${method} missing asset with ui-next`).toBe(404);
      }
      rmSync(uiNextDir, { recursive: true, force: true });
      for (const method of ["GET", "HEAD"] as const) {
        const missingNoUiNext = await rawGet(srv.baseUrl, "/v2-assets/missing.js", method);
        expect(missingNoUiNext.status, `${method} missing asset without ui-next`).toBe(404);
      }
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("gates boot.js prefetch strictly to non-legacy root/index paths and arms an idempotent 4s splash timeout", () => {
    const bootScript = readFileSync(path.resolve(__dirname, "../../src/renderer/src/boot.js"), "utf8");

    const runBoot = (pathname: string, search: string, alreadyDismissing = false) => {
      const fetchCalls: string[] = [];
      const timers: Array<{ fn: () => void; ms: number }> = [];
      let removed = false;
      const splash = {
        dataset: alreadyDismissing ? { dismissing: "true" } : ({} as Record<string, string>),
        style: { opacity: "1", pointerEvents: "auto" },
        remove: () => {
          removed = true;
        },
      };
      const win: Record<string, unknown> = {
        setTimeout: (fn: () => void, ms: number) => {
          timers.push({ fn, ms });
          return timers.length;
        },
      };
      vm.runInNewContext(bootScript, {
        window: win,
        document: { getElementById: (id: string) => (id === "app-splash" ? splash : null) },
        location: { pathname, search },
        URLSearchParams,
        Date,
        fetch: (url: string) => {
          fetchCalls.push(url);
          return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
        },
      });
      return { fetchCalls, timers, splash, wasRemoved: () => removed };
    };

    for (const [p, s] of [
      ["/", ""],
      ["//index.html", ""],
      ["/INDEX.HTML", "?foo=1"],
      ["/index.html.", ""],
      ["/index.html ", ""],
      ["/%69ndex.html", ""],
    ] as const) {
      expect(runBoot(p, s).fetchCalls.length, `${p}${s}`).toBe(1);
    }
    for (const [p, s] of [
      ["/", "?legacy=1"],
      ["/index.html", "?legacy=0&legacy=1"],
      ["/%E0%A4%A", ""],
      ["/index.html%00", ""],
      ["/project/cc_123", ""],
      ["/trdemo", ""],
      ["/other", ""],
    ] as const) {
      expect(runBoot(p, s).fetchCalls.length, `${p}${s}`).toBe(0);
    }

    const fresh = runBoot("/", "");
    expect(fresh.timers[0]?.ms).toBe(4000);
    fresh.timers[0]!.fn();
    expect(fresh.splash.dataset.dismissing).toBe("true");
    expect(fresh.splash.style.opacity).toBe("0");
    expect(fresh.splash.style.pointerEvents).toBe("none");
    expect(fresh.wasRemoved()).toBe(false);
    expect(fresh.timers[1]?.ms).toBe(200);
    fresh.timers[1]!.fn();
    expect(fresh.wasRemoved()).toBe(true);

    const dismissed = runBoot("/", "", true);
    dismissed.timers[0]!.fn();
    expect(dismissed.timers.length).toBe(1);
    expect(dismissed.splash.style.opacity).toBe("1");
  });

  it("falls back to ui-next/index.html with strict nonce CSP when legacy index.html is absent (lean packaged ASAR)", async () => {
    const root = makeTempDir("catcut-lean-asar-");
    const distDir = path.join(root, "ui");
    const uiNextDir = path.join(root, "ui-next");
    seedSharedLegacyAssets(distDir);
    seedUiNext(uiNextDir, "LEAN_V2_UI");

    const instance = createApp({ appDataDir: root, resourcesDir: root, env: { CATCUT_ACTIVE_DIST: distDir }, sessionToken: "tok" });
    const srv = await listenEphemeral(instance.app);
    try {
      for (const route of ["/?legacy=1", "/project/cc_12345?legacy=1", "/trdemo", "/unknown-route"]) {
        const res = await fetch(`${srv.baseUrl}${route}`);
        expect(res.status, route).toBe(200);
        expect(res.headers.get("x-content-type-options")).toBe("nosniff");
        expect(res.headers.get("referrer-policy")).toBe("no-referrer");
        expect(res.headers.get("x-frame-options")).toBe("DENY");
        extractCspNonce(res.headers.get("content-security-policy"));
        const html = await res.text();
        expect(html).toContain("LEAN_V2_UI");
        expect(html).toContain("window.__CATCUT_BOOT_PREFS__=");
      }
    } finally {
      await srv.close();
      instance.dispose();
    }
  });
});
