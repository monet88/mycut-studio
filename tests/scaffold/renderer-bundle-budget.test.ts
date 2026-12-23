import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");
const RENDERER_OUT_DIR = path.join(ROOT, "out", "renderer");
const INDEX_HTML_PATH = path.join(RENDERER_OUT_DIR, "index.html");

// Legacy `/` JS gzip baseline: index-JcJKhAqs.js (1,088,935 B) + vendor-react (101,711 B) + vendor-gl (229,327 B) = 1,419,973 B (1,386.7 KiB).
const LEGACY_ROOT_JS_GZIP_BYTES = 1_419_973;
const BUDGET_MULTIPLIER = 1.1;
const MAX_ROOT_JS_GZIP_BYTES = Math.floor(LEGACY_ROOT_JS_GZIP_BYTES * BUDGET_MULTIPLIER);

function parseTagAttributes(rawAttrs: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  for (const match of rawAttrs.matchAll(attrRe)) {
    const name = match[1]!.toLowerCase();
    attrs[name] = match[2] ?? match[3] ?? match[4] ?? "";
  }
  return attrs;
}

function assertLocalAssetUrl(url: string): string {
  if (/^(?:https?:)?\/\//i.test(url.trim())) {
    throw new Error(`External initial asset is forbidden in Dashboard v2 index.html: ${url}`);
  }
  return url;
}

function extractInitialAssets(html: string): { scripts: string[]; stylesheets: string[] } {
  const scripts: string[] = [];
  const stylesheets: string[] = [];

  for (const match of html.matchAll(/<(script|link)\b([^>]*)>/gi)) {
    const tag = match[1]!.toLowerCase();
    const attrs = parseTagAttributes(match[2] ?? "");
    if (tag === "script" && attrs.src) {
      scripts.push(assertLocalAssetUrl(attrs.src));
      continue;
    }
    if (tag === "link" && attrs.href && attrs.rel) {
      const rels = attrs.rel.toLowerCase().split(/\s+/);
      if (rels.includes("modulepreload")) {
        scripts.push(assertLocalAssetUrl(attrs.href));
      } else if (rels.includes("stylesheet")) {
        stylesheets.push(assertLocalAssetUrl(attrs.href));
      }
    }
  }

  return {
    scripts: Array.from(new Set(scripts)),
    stylesheets: Array.from(new Set(stylesheets)),
  };
}

function resolveContainedRendererAsset(assetUrl: string): string {
  const cleanUrl = assetUrl.split(/[?#]/, 1)[0]!;
  const rel = cleanUrl.replace(/^\//, "");
  const resolved = path.resolve(RENDERER_OUT_DIR, rel);
  const relative = path.relative(RENDERER_OUT_DIR, resolved);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`Asset reference escapes out/renderer or points to root dir: ${assetUrl}`);
  }
  return resolved;
}

describe("Dashboard v2 renderer bundle budget", () => {
  it("parses tag attributes order-/quote-independently and rejects external or root-escaping URLs", () => {
    const parsed = extractInitialAssets(
      `<link href='/v2-assets/preload.js?v=1' rel='modulepreload'>` +
        `<link href="/v2-assets/a.css#hash" rel="stylesheet">` +
        `<script type='module' src='/v2-assets/main.js'></script>`,
    );
    expect(parsed.scripts).toEqual(["/v2-assets/preload.js?v=1", "/v2-assets/main.js"]);
    expect(parsed.stylesheets).toEqual(["/v2-assets/a.css#hash"]);
    expect(() => extractInitialAssets(`<script src="https://cdn.example.com/a.js"></script>`)).toThrow(/External/);
    expect(() => extractInitialAssets(`<link href='//cdn.example.com/a.css' rel='stylesheet'>`)).toThrow(/External/);
    expect(resolveContainedRendererAsset("/v2-assets/a.js?v=1#top")).toBe(
      path.join(RENDERER_OUT_DIR, "v2-assets", "a.js"),
    );
    expect(() => resolveContainedRendererAsset("/")).toThrow(/escapes out\/renderer/);
    expect(() => resolveContainedRendererAsset("/?v=1")).toThrow(/escapes out\/renderer/);
  });

  it("keeps initial / JS gzip within 1.10x of legacy baseline (1,386.7 KiB)", () => {
    if (!existsSync(INDEX_HTML_PATH)) {
      throw new Error(`Missing ${INDEX_HTML_PATH}. Run "pnpm build" before "pnpm test".`);
    }

    const html = readFileSync(INDEX_HTML_PATH, "utf8");
    const { scripts, stylesheets } = extractInitialAssets(html);

    expect(scripts.some((s) => /^\/v2-assets\/index-[^/]+\.js$/i.test(s))).toBe(true);
    expect(scripts.some((s) => /^\/v2-assets\/boot-[a-f0-9]+\.js$/i.test(s))).toBe(true);
    expect(stylesheets.some((s) => /^\/v2-assets\/index-[^/]+\.css$/i.test(s))).toBe(true);

    let totalJsRaw = 0;
    let totalJsGzip = 0;
    for (const src of scripts) {
      const filePath = resolveContainedRendererAsset(src);
      expect(existsSync(filePath), `Missing built JS asset ${src}`).toBe(true);
      const buf = readFileSync(filePath);
      totalJsRaw += buf.length;
      totalJsGzip += zlib.gzipSync(buf).length;
    }

    const entryAsset = scripts.find((s) => /^\/v2-assets\/index-[^/]+\.js$/i.test(s))!;
    const entrySource = readFileSync(resolveContainedRendererAsset(entryAsset), "utf8");
    const jitlessMatch = /config\(\{\s*jitless:\s*true\s*\}\)/.exec(entrySource);
    const firstSchemaCall = /(?<!function\s)\blooseObject\(/.exec(entrySource);
    expect(jitlessMatch, "Entry bundle must call Zod config({ jitless: true })").not.toBeNull();
    expect(firstSchemaCall, "Entry bundle must contain looseObject() schema calls").not.toBeNull();
    expect(jitlessMatch!.index).toBeLessThan(firstSchemaCall!.index);

    let totalCssRaw = 0;
    let totalCssGzip = 0;
    for (const href of stylesheets) {
      const filePath = resolveContainedRendererAsset(href);
      expect(existsSync(filePath), `Missing built CSS asset ${href}`).toBe(true);
      const buf = readFileSync(filePath);
      totalCssRaw += buf.length;
      totalCssGzip += zlib.gzipSync(buf).length;
    }

    expect(totalJsRaw).toBeGreaterThan(0);
    expect(totalCssRaw).toBeGreaterThan(0);
    expect(totalJsGzip).toBeLessThanOrEqual(MAX_ROOT_JS_GZIP_BYTES);
    expect(totalCssGzip).toBeGreaterThan(0);
  });
});
