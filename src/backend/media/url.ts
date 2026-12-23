import nodeFs from "node:fs";
import path from "node:path";
import type { MediaAsset } from "../../shared/contracts";
import { isPathInsideRoot, resolveContainedPath, type BackendPaths, type ContainFsLike } from "../core/paths";

export type MediaUrlFsLike = ContainFsLike & Pick<typeof nodeFs, "statSync">;

export type MediaAssetLike = Partial<
  Pick<MediaAsset, "id" | "url" | "originalUrl" | "proxyUrl" | "filePath">
> & {
  assetId?: string;
  name?: string;
  isDirectLink?: boolean;
  projectId?: string;
};

export interface ResolveMediaOptions {
  projectId?: string;
  resolveProjectDir?: (projectId: string) => string | null;
  resolveStaticAsset?: (rawUrl: string) => string | null;
  fs?: MediaUrlFsLike;
}

const STREAM_ENDPOINT_RE = /^(?:https?:\/\/[^/?#]+)?\/api\/media\/stream(?:[?#]|$)/i;
const STREAM_PATH_RE = /[?&]path=([^&#]+)/;
const PROJECT_SUBDIRS = ["videos", "audio", "images", "cache"] as const;

export function buildMediaStreamUrl(filePath: string): string {
  return `/api/media/stream?path=${encodeURIComponent(filePath)}`;
}

export function parseMediaStreamPath(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  if (!STREAM_ENDPOINT_RE.test(rawUrl.trim())) return null;
  const match = STREAM_PATH_RE.exec(rawUrl);
  if (!match?.[1]) return null;
  try {
    const decoded = decodeURIComponent(match[1]);
    if (!decoded || decoded.includes("\0")) return null;
    return path.resolve(decoded);
  } catch {
    return null;
  }
}

export function resolveExistingProjectDir(
  paths: Pick<BackendPaths, "knownDraftsDirs" | "draftsDir">,
  projectId: string,
  fsImpl: ContainFsLike = nodeFs,
): string | null {
  if (!projectId || typeof projectId !== "string") return null;
  const trimmed = projectId.trim();
  if (!trimmed || trimmed.includes("\0") || /[\\/]/.test(trimmed) || trimmed === "." || trimmed === "..") {
    return null;
  }
  const roots = Array.from(new Set([...paths.knownDraftsDirs(), paths.draftsDir]));
  for (const root of roots) {
    const candidate = path.join(root, trimmed);
    const contained = resolveContainedPath(candidate, [root], fsImpl);
    if (contained && fsImpl.existsSync(contained)) {
      return contained;
    }
  }
  return null;
}

function isExistingFile(filePath: string, fsImpl: MediaUrlFsLike): boolean {
  try {
    return fsImpl.existsSync(filePath) && fsImpl.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function stripBaseName(name: string): string {
  return name.replace(/\.[^.]+$/, "").toLowerCase();
}

export function resolveMediaFilePath(
  input: string | MediaAssetLike | null | undefined,
  mediaAssets: MediaAssetLike[] = [],
  options: ResolveMediaOptions = {},
): string | null {
  if (!input) return null;
  const fsImpl = options.fs ?? nodeFs;

  let asset: MediaAssetLike;
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed || trimmed.includes("\0")) return null;
    if (path.isAbsolute(trimmed)) {
      const resolved = path.resolve(trimmed);
      if (isExistingFile(resolved, fsImpl)) return resolved;
    }
    const streamed = parseMediaStreamPath(trimmed);
    if (streamed && isExistingFile(streamed, fsImpl)) return streamed;
    asset = { url: trimmed };
  } else {
    asset = input;
  }

  if (asset.isDirectLink === true || (typeof asset.filePath === "string" && asset.filePath.length > 0)) {
    if (typeof asset.filePath === "string" && asset.filePath && !asset.filePath.includes("\0")) {
      const resolved = path.resolve(asset.filePath);
      if (isExistingFile(resolved, fsImpl)) return resolved;
    }
    return null;
  }

  const candidateUrls = [asset.originalUrl, asset.url].filter(
    (item): item is string => typeof item === "string" && item.length > 0,
  );
  for (const url of candidateUrls) {
    const streamed = parseMediaStreamPath(url);
    if (streamed) {
      return isExistingFile(streamed, fsImpl) ? streamed : null;
    }
  }

  const assets = Array.isArray(mediaAssets) ? mediaAssets.filter(Boolean) : [];
  let matched: MediaAssetLike | undefined;
  if (asset.assetId) matched = assets.find((entry) => entry.id === asset.assetId);
  if (!matched && asset.id) matched = assets.find((entry) => entry.id === asset.id);
  if (!matched) {
    for (const url of candidateUrls) {
      matched = assets.find(
        (entry) => entry.url === url || entry.originalUrl === url || entry.proxyUrl === url,
      );
      if (matched) break;
    }
  }
  if (!matched && asset.name) {
    const targetStem = stripBaseName(String(asset.name));
    const matches = assets.filter((entry) => entry.name && stripBaseName(entry.name) === targetStem);
    if (matches.length === 1) matched = matches[0];
  }

  if (matched) {
    if (matched.isDirectLink === true || (typeof matched.filePath === "string" && matched.filePath.length > 0)) {
      if (typeof matched.filePath === "string" && matched.filePath && !matched.filePath.includes("\0")) {
        const resolved = path.resolve(matched.filePath);
        if (isExistingFile(resolved, fsImpl)) return resolved;
      }
      return null;
    }
    for (const url of [matched.originalUrl, matched.url]) {
      if (typeof url !== "string" || !url) continue;
      const streamed = parseMediaStreamPath(url);
      if (streamed && isExistingFile(streamed, fsImpl)) return streamed;
    }
  }

  const rawUrl = asset.originalUrl || asset.url || matched?.originalUrl || matched?.url || "";
  const strippedUrl =
    typeof rawUrl === "string"
      ? rawUrl
          .replace(/^https?:\/\/[^/]+/, "")
          .replace(/^\/+/, "")
          .split("?")[0] || ""
      : "";
  let decodedUrl = strippedUrl;
  try {
    decodedUrl = decodeURIComponent(strippedUrl);
  } catch {
    // Keep raw relative segment when URL encoding is malformed.
  }
  if (decodedUrl.includes("\0")) return null;

  const projectMatch = decodedUrl.match(/^projects\/([^/]+)\//i);
  const resolvedProjectId = options.projectId || asset.projectId || matched?.projectId || projectMatch?.[1];
  const fileName = path.basename(decodedUrl);

  if (resolvedProjectId && options.resolveProjectDir) {
    const projectDir = options.resolveProjectDir(resolvedProjectId);
    if (projectDir) {
      for (const sub of PROJECT_SUBDIRS) {
        const candidate = path.join(projectDir, sub, fileName);
        if (isPathInsideRoot(projectDir, candidate) && isExistingFile(candidate, fsImpl)) {
          return candidate;
        }
      }
      const relative = decodedUrl.replace(/^projects\/[^/]+\//i, "");
      const directCandidate = path.join(projectDir, relative);
      if (isPathInsideRoot(projectDir, directCandidate) && isExistingFile(directCandidate, fsImpl)) {
        return directCandidate;
      }
    }
  }

  if (rawUrl && options.resolveStaticAsset) {
    const staticPath = options.resolveStaticAsset(rawUrl);
    if (staticPath && isExistingFile(staticPath, fsImpl)) return staticPath;
  }

  return null;
}
