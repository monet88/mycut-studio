import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import ts from "typescript";
import { afterEach, describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");
const RENDERER_OUT_DIR = path.join(ROOT, "out", "renderer");
const INDEX_HTML_PATH = path.join(RENDERER_OUT_DIR, "index.html");

// Legacy `/` JS gzip baseline: index-JcJKhAqs.js (1,088,935 B) + vendor-react (101,711 B) + vendor-gl (229,327 B) = 1,419,973 B (1,386.7 KiB).
const LEGACY_ROOT_JS_GZIP_BYTES = 1_419_973;
const BUDGET_MULTIPLIER = 1.1;
const MAX_ROOT_JS_GZIP_BYTES = Math.floor(LEGACY_ROOT_JS_GZIP_BYTES * BUDGET_MULTIPLIER);
const MAX_V2_ROOT_JS_GZIP_BYTES = 260 * 1024;
const MAX_EDITOR_SHELL_JS_GZIP_BYTES = 200 * 1024;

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

function extractInitialAssets(html: string): {
  scripts: string[];
  moduleEntries: string[];
  stylesheets: string[];
} {
  const scripts: string[] = [];
  const moduleEntries: string[] = [];
  const stylesheets: string[] = [];

  for (const match of html.matchAll(/<(script|link)\b([^>]*)>/gi)) {
    const tag = match[1]!.toLowerCase();
    const attrs = parseTagAttributes(match[2] ?? "");
    if (tag === "script" && attrs.src) {
      const url = assertLocalAssetUrl(attrs.src);
      scripts.push(url);
      if (attrs.type?.toLowerCase() === "module") {
        moduleEntries.push(url);
      }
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
    moduleEntries: Array.from(new Set(moduleEntries)),
    stylesheets: Array.from(new Set(stylesheets)),
  };
}

function resolveContainedRendererAsset(assetUrl: string, baseDir: string = RENDERER_OUT_DIR): string {
  const cleanUrl = assetUrl.split(/[?#]/, 1)[0]!;
  const rel = cleanUrl.replace(/^\//, "");
  const resolved = path.resolve(baseDir, rel);
  const relative = path.relative(baseDir, resolved);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`Asset reference escapes out/renderer or points to root dir: ${assetUrl}`);
  }
  return resolved;
}

function extractStaticImportSpecifiers(source: string, filePath = "chunk.js"): string[] {
  const sourceFile = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  const specs: string[] = [];
  for (const stmt of sourceFile.statements) {
    if (
      (ts.isImportDeclaration(stmt) || ts.isExportDeclaration(stmt)) &&
      stmt.moduleSpecifier &&
      ts.isStringLiteral(stmt.moduleSpecifier)
    ) {
      specs.push(stmt.moduleSpecifier.text);
    }
  }
  return specs;
}

function resolveStaticImportPath(specifier: string, importerFile: string, baseDir: string): string | null {
  const cleanSpec = specifier.split(/[?#]/, 1)[0]!;
  if (cleanSpec.startsWith("/")) {
    return resolveContainedRendererAsset(cleanSpec, baseDir);
  }
  if (cleanSpec.startsWith("./") || cleanSpec.startsWith("../")) {
    const resolved = path.resolve(path.dirname(importerFile), cleanSpec);
    const relative = path.relative(baseDir, resolved);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new Error(`Static import escapes renderer output directory: ${specifier} (from ${importerFile})`);
    }
    return resolved;
  }
  return null;
}

function collectEsmEvalOrder(entryFiles: readonly string[], baseDir: string): string[] {
  const visited = new Set<string>();
  const evalOrder: string[] = [];

  const visit = (filePath: string) => {
    const normalized = path.resolve(filePath);
    if (visited.has(normalized)) return;
    visited.add(normalized);
    if (!existsSync(normalized)) {
      throw new Error(`Missing statically imported ESM chunk: ${normalized}`);
    }
    const source = readFileSync(normalized, "utf8");
    for (const specifier of extractStaticImportSpecifiers(source, normalized)) {
      const depPath = resolveStaticImportPath(specifier, normalized, baseDir);
      if (depPath) visit(depPath);
    }
    evalOrder.push(normalized);
  };

  for (const entry of entryFiles) {
    visit(entry);
  }
  return evalOrder;
}

function findFirstJitlessAndSchemaCall(
  entryFiles: readonly string[],
  baseDir: string,
): {
  evalOrder: string[];
  firstJitless: { file: string; order: number; index: number } | null;
  firstLooseObject: { file: string; order: number; index: number } | null;
} {
  const evalOrder = collectEsmEvalOrder(entryFiles, baseDir);
  let firstJitless: { file: string; order: number; index: number } | null = null;
  let firstLooseObject: { file: string; order: number; index: number } | null = null;

  for (let order = 0; order < evalOrder.length; order += 1) {
    const file = evalOrder[order]!;
    const source = readFileSync(file, "utf8");
    if (!firstJitless) {
      const match = /config\(\{\s*jitless:\s*(?:true|!0)\s*\}\)/.exec(source);
      if (match) firstJitless = { file, order, index: match.index };
    }
    if (!firstLooseObject) {
      const match = /(?<!function\s+)\b(?:looseObject|strictObject)\(/.exec(source);
      if (match) firstLooseObject = { file, order, index: match.index };
    }
  }

  return { evalOrder, firstJitless, firstLooseObject };
}

function assertJitlessBeforeLooseObject(entryFiles: readonly string[], baseDir: string): void {
  const { firstJitless, firstLooseObject } = findFirstJitlessAndSchemaCall(entryFiles, baseDir);
  expect(firstJitless, "Initial ESM module graph must call Zod config({ jitless: true })").not.toBeNull();
  expect(firstLooseObject, "Initial ESM module graph must contain looseObject() schema calls").not.toBeNull();
  const ordered =
    firstJitless!.order < firstLooseObject!.order ||
    (firstJitless!.order === firstLooseObject!.order && firstJitless!.index < firstLooseObject!.index);
  expect(
    ordered,
    `Expected config({ jitless: true }) in ${firstJitless!.file}:${firstJitless!.index} (order ${firstJitless!.order}) before looseObject() in ${firstLooseObject!.file}:${firstLooseObject!.index} (order ${firstLooseObject!.order})`,
  ).toBe(true);
}

describe("Dashboard v2 renderer bundle budget", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  function makeTempOutDir(): string {
    const dir = mkdtempSync(path.join(os.tmpdir(), "catcut-dfs-jitless-"));
    tempDirs.push(dir);
    mkdirSync(path.join(dir, "v2-assets"), { recursive: true });
    return dir;
  }

  it("parses tag attributes order-/quote-independently and rejects external or root-escaping URLs", () => {
    const parsed = extractInitialAssets(
      `<link href='/v2-assets/preload.js?v=1' rel='modulepreload'>` +
        `<link href="/v2-assets/a.css#hash" rel="stylesheet">` +
        `<script type='module' src='/v2-assets/main.js'></script>`,
    );
    expect(parsed.scripts).toEqual(["/v2-assets/preload.js?v=1", "/v2-assets/main.js"]);
    expect(parsed.moduleEntries).toEqual(["/v2-assets/main.js"]);
    expect(parsed.stylesheets).toEqual(["/v2-assets/a.css#hash"]);
    expect(() => extractInitialAssets(`<script src="https://cdn.example.com/a.js"></script>`)).toThrow(/External/);
    expect(() => extractInitialAssets(`<link href='//cdn.example.com/a.css' rel='stylesheet'>`)).toThrow(/External/);
    expect(resolveContainedRendererAsset("/v2-assets/a.js?v=1#top")).toBe(
      path.join(RENDERER_OUT_DIR, "v2-assets", "a.js"),
    );
    expect(() => resolveContainedRendererAsset("/")).toThrow(/escapes out\/renderer/);
    expect(() => resolveContainedRendererAsset("/?v=1")).toThrow(/escapes out\/renderer/);
  });

  it("enforces jitless order via DFS static ESM traversal across imported/preloaded chunks, ignoring dynamic imports and cycles", () => {
    // Failing graph: preloaded/imported schema chunk runs looseObject() before entry calls config({ jitless: true })
    const badDir = makeTempOutDir();
    writeFileSync(
      path.join(badDir, "v2-assets", "schemas.js"),
      `function looseObject(s){return s}export const S=looseObject({a:1});`,
    );
    writeFileSync(
      path.join(badDir, "v2-assets", "entry.js"),
      `import{S}from"./schemas.js";config({jitless:true});console.log(S);`,
    );
    expect(() =>
      assertJitlessBeforeLooseObject([path.join(badDir, "v2-assets", "entry.js")], badDir),
    ).toThrow(/Expected config\(\{ jitless: true \}\)/);

    // Passing graph: config({ jitless: true }) runs first in an imported dep (via root-relative import), handles cycle, skips dynamic import()
    const goodDir = makeTempOutDir();
    writeFileSync(
      path.join(goodDir, "v2-assets", "csp.js"),
      `import"./cycle.js";export const ok=true;config({jitless:true});`,
    );
    writeFileSync(path.join(goodDir, "v2-assets", "cycle.js"), `import"./csp.js";export const c=1;`);
    writeFileSync(
      path.join(goodDir, "v2-assets", "schemas.js"),
      `export const S=looseObject({ok:true});`,
    );
    writeFileSync(
      path.join(goodDir, "v2-assets", "lazy.js"),
      `export const L=looseObject({lazy:true});`,
    );
    writeFileSync(
      path.join(goodDir, "v2-assets", "entry.js"),
      `import"/v2-assets/csp.js";import{S}from"./schemas.js";const load=()=>import("./lazy.js");console.log(S,load);`,
    );
    expect(() =>
      assertJitlessBeforeLooseObject([path.join(goodDir, "v2-assets", "entry.js")], goodDir),
    ).not.toThrow();

    // Dynamic import to a missing chunk is ignored during static initial graph traversal
    const lazyMissingDir = makeTempOutDir();
    writeFileSync(
      path.join(lazyMissingDir, "v2-assets", "entry.js"),
      `config({jitless:true});const S=looseObject({});const load=()=>import("./nonexistent-lazy.js");console.log(S,load);`,
    );
    expect(() =>
      assertJitlessBeforeLooseObject([path.join(lazyMissingDir, "v2-assets", "entry.js")], lazyMissingDir),
    ).not.toThrow();

    // AST traversal ignores import-like text inside strings/comments and matches minified !0 + strictObject
    const astEdgeDir = makeTempOutDir();
    writeFileSync(
      path.join(astEdgeDir, "v2-assets", "entry.js"),
      `const fake=';import "./fake.js"';config({jitless:!0});const S=strictObject({ok:!0});console.log(fake,S);`,
    );
    expect(() =>
      assertJitlessBeforeLooseObject([path.join(astEdgeDir, "v2-assets", "entry.js")], astEdgeDir),
    ).not.toThrow();

    const badStrictDir = makeTempOutDir();
    writeFileSync(
      path.join(badStrictDir, "v2-assets", "entry.js"),
      `const S=strictObject({});config({jitless:!0});console.log(S);`,
    );
    expect(() =>
      assertJitlessBeforeLooseObject([path.join(badStrictDir, "v2-assets", "entry.js")], badStrictDir),
    ).toThrow(/Expected config\(\{ jitless: true \}\)/);
  });

  it("keeps initial / JS gzip within 1.10x of legacy baseline (1,386.7 KiB)", () => {
    if (!existsSync(INDEX_HTML_PATH)) {
      throw new Error(`Missing ${INDEX_HTML_PATH}. Run "pnpm build" before "pnpm test".`);
    }

    const html = readFileSync(INDEX_HTML_PATH, "utf8");
    const { scripts, moduleEntries, stylesheets } = extractInitialAssets(html);

    expect(scripts.some((s) => /^\/v2-assets\/index-[^/]+\.js$/i.test(s))).toBe(true);
    expect(scripts.some((s) => /^\/v2-assets\/boot-[a-f0-9]+\.js$/i.test(s))).toBe(true);
    expect(moduleEntries.length).toBeGreaterThan(0);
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

    assertJitlessBeforeLooseObject(
      moduleEntries.map((entry) => resolveContainedRendererAsset(entry)),
      RENDERER_OUT_DIR,
    );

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
    expect(totalJsGzip).toBeLessThanOrEqual(MAX_V2_ROOT_JS_GZIP_BYTES);
    expect(totalCssGzip).toBeGreaterThan(0);

    expect(scripts.some((s) => /EditorShell-/i.test(s))).toBe(false);
    expect(moduleEntries.some((s) => /EditorShell-/i.test(s))).toBe(false);

    const v2AssetsDir = path.join(RENDERER_OUT_DIR, "v2-assets");
    const v2Assets = readdirSync(v2AssetsDir);
    const editorChunks = v2Assets.filter((name) => /^EditorShell-[^/]+\.js$/i.test(name));
    expect(editorChunks.length).toBe(1);
    const editorGzip = zlib.gzipSync(readFileSync(path.join(v2AssetsDir, editorChunks[0]!))).length;
    expect(editorGzip).toBeGreaterThan(0);
    expect(editorGzip).toBeLessThanOrEqual(MAX_EDITOR_SHELL_JS_GZIP_BYTES);

    // Phase 7.7: each of the 6 catalog panels is emitted in its own dynamic chunk, and sticker .webp assets live in v2-assets.
    for (const prefix of [
      "TextPresetsPanel-",
      "StickersCatalogPanel-",
      "AudioCatalogPanel-",
      "VideoEffectsCatalogPanel-",
      "TransitionsCatalogPanel-",
      "FiltersCatalogPanel-",
    ]) {
      expect(
        v2Assets.some((name) => name.startsWith(prefix) && name.endsWith(".js")),
        `Missing lazy catalog chunk ${prefix}*.js in v2-assets`,
      ).toBe(true);
    }
    const stickerWebps = v2Assets.filter((name) => name.endsWith(".webp"));
    expect(stickerWebps.length).toBeGreaterThanOrEqual(40);
  });
});
