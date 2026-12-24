import crypto from "node:crypto";
import nodeFs from "node:fs";
import path from "node:path";
import type { Request } from "express";
import { normalizeRequestPath } from "../core/http-auth";
import { resolveContainedPath, type ContainFsLike } from "../core/paths";

const NESTED_SIBLING_BASENAMES = new Set(["ui", "dist"]);

export interface HtmlCacheEntry {
  path: string;
  mtimeMs: number;
  size: number;
  content: string;
}

export function resolveUiNextDir(
  activeDistDir: string,
  fsImpl: ContainFsLike = nodeFs,
): string | null {
  const resolvedActiveDist = path.resolve(activeDistDir);
  const candidates: Array<{ dir: string; root: string }> = [
    { dir: path.join(resolvedActiveDist, "ui-next"), root: resolvedActiveDist },
  ];

  // Allow sibling ../ui-next only for nested .../ui or .../dist layouts so flat Apps/<ver>
  // and sibling temp test directories cannot escape into an unrelated ui-next bundle.
  if (NESTED_SIBLING_BASENAMES.has(path.basename(resolvedActiveDist).toLowerCase())) {
    const parentDir = path.dirname(resolvedActiveDist);
    candidates.push({ dir: path.join(parentDir, "ui-next"), root: parentDir });
  }

  for (const candidate of candidates) {
    const indexPath = path.join(candidate.dir, "index.html");
    if (!fsImpl.existsSync(indexPath)) continue;
    if (!resolveContainedPath(candidate.dir, [candidate.root], fsImpl)) continue;
    if (!resolveContainedPath(indexPath, [candidate.dir], fsImpl)) continue;
    return candidate.dir;
  }

  return null;
}

export function normalizeUiRequestPath(rawPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(String(rawPath || ""));
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const normalized = normalizeRequestPath(decoded);
  const lastSlash = normalized.lastIndexOf("/");
  if (lastSlash === -1) return normalized;
  const tail = normalized.slice(lastSlash + 1);
  const strippedTail = tail === "." || tail === ".." ? tail : tail.replace(/[. ]+$/, "");
  return normalized.slice(0, lastSlash + 1) + strippedTail;
}

export function isDashboardV2Request(req: Pick<Request, "path" | "query">): boolean {
  const normalizedPath = normalizeUiRequestPath(req.path);
  if (normalizedPath !== "/" && normalizedPath !== "/index.html") {
    return false;
  }
  const legacyParam = req.query.legacy;
  return !(legacyParam === "1" || (Array.isArray(legacyParam) && legacyParam.includes("1")));
}

const EDITOR_V2_ROUTE_RE = /^\/project\/[^/]+\/?$/;

export function isEditorV2Request(req: Pick<Request, "path" | "query">): boolean {
  const normalizedPath = normalizeUiRequestPath(req.path);
  if (!normalizedPath || !EDITOR_V2_ROUTE_RE.test(normalizedPath)) {
    return false;
  }
  const legacyParam = req.query.legacy;
  return !(legacyParam === "1" || (Array.isArray(legacyParam) && legacyParam.includes("1")));
}

export function buildStrictCspHeader(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    "media-src 'self' blob:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function createCspNonce(): string {
  return crypto.randomBytes(16).toString("base64");
}

export function serializeJsonForScript(value: unknown): string {
  return (JSON.stringify(value) ?? "null")
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function injectBootPrefsScript(html: string, prefs: unknown, nonce?: string): string {
  const nonceAttr = nonce ? ` nonce="${nonce}"` : "";
  const script = `<script${nonceAttr}>window.__CATCUT_BOOT_PREFS__=${serializeJsonForScript(prefs)};</script>`;
  return html.replace(/<\/head>/i, (closingTag) => `${script}${closingTag}`);
}

export function createHtmlCache(fsImpl: Pick<typeof nodeFs, "existsSync" | "statSync" | "readFileSync"> = nodeFs) {
  let cached: HtmlCacheEntry | null = null;
  return {
    read(filePath: string): string | null {
      try {
        if (!fsImpl.existsSync(filePath)) {
          cached = null;
          return null;
        }
        const stat = fsImpl.statSync(filePath);
        if (!cached || cached.path !== filePath || cached.mtimeMs !== stat.mtimeMs || cached.size !== stat.size) {
          cached = {
            path: filePath,
            mtimeMs: stat.mtimeMs,
            size: stat.size,
            content: fsImpl.readFileSync(filePath, "utf-8"),
          };
        }
        return cached.content;
      } catch {
        cached = null;
        return null;
      }
    },
    clear(): void {
      cached = null;
    },
  };
}
