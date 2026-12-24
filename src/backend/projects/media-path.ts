import nodeFs from "node:fs";
import path from "node:path";
import { sanitizeSafeFileName } from "../../shared/contracts";
import { HttpError } from "../core/errors";
import { isPathInsideRoot, isSymlink, resolveContainedPath, type BackendPaths, type ContainFsLike } from "../core/paths";
import type { DirectLinkRegistry } from "../media/direct-links";
import { isUnsafeRawPath } from "../media/router";
import { resolveMediaFilePath, type MediaAssetLike } from "../media/url";
import type { ApprovedExportDirStore } from "../export/approved-dirs";

export type ProjectMediaFsLike = ContainFsLike & Pick<typeof nodeFs, "statSync" | "readdirSync">;

export interface VerifyProjectMediaDeps {
  paths: BackendPaths;
  directLinks?: Pick<DirectLinkRegistry, "isAllowed">;
  approvedExportDirs?: Pick<ApprovedExportDirStore, "getAllowedRoots">;
}

export interface ResolveProjectMediaPathOptions extends VerifyProjectMediaDeps {
  projectId: string;
  projectDir: string;
  rawUrl: string;
  assetId?: string;
  mediaAssets?: MediaAssetLike[];
  resolveProjectDir?: (projectId: string) => string | null;
  fs?: ProjectMediaFsLike;
}

function realpathNative(targetPath: string, fsImpl: ContainFsLike): string | null {
  try {
    const fn = fsImpl.realpathSync?.native ?? fsImpl.realpathSync;
    return fn(targetPath);
  } catch {
    return null;
  }
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Verifies that `candidate` is not a symlink, resolves via `realpathSync.native`,
 * and resides inside `<projectDir>` OR is authorized via `DirectLinkRegistry` / allowed media roots.
 */
export function verifyProjectOrDirectLinkPath(
  candidate: string,
  projectDir: string | null,
  deps: VerifyProjectMediaDeps,
  fsImpl: ContainFsLike = nodeFs,
): string | null {
  if (!candidate || isUnsafeRawPath(candidate)) return null;
  const resolved = path.resolve(candidate);
  if (isUnsafeRawPath(resolved) || isSymlink(resolved, fsImpl)) return null;
  if (!fsImpl.existsSync(resolved)) return null;

  const canonical = realpathNative(resolved, fsImpl);
  if (!canonical || isUnsafeRawPath(canonical) || isSymlink(canonical, fsImpl)) return null;

  if (projectDir && !isSymlink(projectDir, fsImpl)) {
    const realProjectDir = realpathNative(path.resolve(projectDir), fsImpl);
    if (realProjectDir && isPathInsideRoot(realProjectDir, canonical)) {
      return canonical;
    }
  }

  if (deps.directLinks?.isAllowed(canonical)) {
    return canonical;
  }

  const sharedRoots = [
    deps.paths.uploadsDir,
    deps.paths.cacheDir,
    deps.paths.publicDir,
    deps.paths.clonedVoicesDir,
    deps.paths.audioDraftsDir,
    ...(deps.approvedExportDirs?.getAllowedRoots() ?? []),
  ];
  return resolveContainedPath(canonical, sharedRoots, fsImpl) ? canonical : null;
}

/**
 * Resolves a project media asset path against `<projectDir>` OR `DirectLinkRegistry`
 * using `fs.realpathSync.native` + `!isSymlink`.
 */
export function resolveProjectMediaPath(options: ResolveProjectMediaPathOptions): string | null {
  const fsImpl = options.fs ?? nodeFs;
  const { projectId, projectDir, rawUrl, assetId, mediaAssets = [] } = options;

  const rawStreamMatch = /[?&]path=([^&#]+)/.exec(rawUrl);
  if (rawStreamMatch?.[1]) {
    const decodedParam = safeDecode(rawStreamMatch[1]);
    if (isUnsafeRawPath(decodedParam)) {
      throw new HttpError(403, "Access denied: unsafe media path");
    }
  } else if (!/^https?:\/\//i.test(rawUrl) && isUnsafeRawPath(rawUrl)) {
    throw new HttpError(403, "Access denied: unsafe media path");
  }

  const safeAssets = mediaAssets.filter((asset) => !asset?.filePath || !isUnsafeRawPath(asset.filePath));
  const resolved = resolveMediaFilePath({ url: rawUrl, assetId }, safeAssets, {
    projectId,
    resolveProjectDir: options.resolveProjectDir,
    fs: fsImpl,
  });
  if (resolved) {
    const canonical = verifyProjectOrDirectLinkPath(resolved, projectDir, options, fsImpl);
    if (!canonical) {
      throw new HttpError(403, "Access denied: unauthorized media path");
    }
    return canonical;
  }

  const cleanName = sanitizeSafeFileName(rawUrl.split("?")[0] ?? "");
  if (!cleanName || cleanName.length === 0) return null;
  for (const sub of ["videos", "audio"]) {
    const subDir = path.join(projectDir, sub);
    if (isSymlink(subDir, fsImpl)) continue;
    const direct = path.join(subDir, cleanName);
    if (isPathInsideRoot(subDir, direct) && fsImpl.existsSync(direct)) {
      const canonical = verifyProjectOrDirectLinkPath(direct, projectDir, options, fsImpl);
      if (!canonical) {
        throw new HttpError(403, "Access denied: unauthorized media path");
      }
      return canonical;
    }
  }

  const videosDir = path.join(projectDir, "videos");
  if (fsImpl.existsSync(videosDir) && !isSymlink(videosDir, fsImpl)) {
    try {
      const match = fsImpl
        .readdirSync(videosDir)
        .find((entry) => entry === cleanName || entry.includes(cleanName) || cleanName.includes(entry));
      if (match) {
        const matchedPath = path.join(videosDir, match);
        if (isPathInsideRoot(videosDir, matchedPath)) {
          const canonical = verifyProjectOrDirectLinkPath(matchedPath, projectDir, options, fsImpl);
          if (!canonical) {
            throw new HttpError(403, "Access denied: unauthorized media path");
          }
          return canonical;
        }
      }
    } catch (err) {
      if (err instanceof HttpError) throw err;
    }
  }

  return null;
}
