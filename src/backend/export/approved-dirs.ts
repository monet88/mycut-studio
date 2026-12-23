import nodeFs from "node:fs";
import path from "node:path";
import {
  APPROVE_EXPORT_DIR_MESSAGE_TYPE,
  isApproveExportDirMessage,
} from "../../shared/contracts/ipc/backend-messages";
import { HttpError } from "../core/errors";
import {
  isPathInsideRoot,
  resolveCanonicalPath,
  resolveContainedPath,
  type BackendPaths,
  type ContainFsLike,
} from "../core/paths";

export { APPROVE_EXPORT_DIR_MESSAGE_TYPE };

export interface ParentPortLike {
  on(event: "message", listener: (event: unknown) => void): unknown;
  off?(event: "message", listener: (event: unknown) => void): unknown;
  removeListener?(event: "message", listener: (event: unknown) => void): unknown;
}

export interface ApprovedExportDirStoreOptions {
  paths: BackendPaths;
  fs?: ContainFsLike & Pick<typeof nodeFs, "mkdirSync">;
}

interface GlobalWithApprovedDirs {
  __catcutApprovedExportDirs?: Set<string>;
}

export interface ApprovedExportDirStore {
  approve(dir: string): void;
  list(): string[];
  getAllowedRoots(extraRoots?: string[]): string[];
  isAllowed(targetDir: string, extraRoots?: string[]): boolean;
  ensureAllowedDir(targetDir: string, extraRoots?: string[]): string;
  attachParentPort(port?: ParentPortLike | null): void;
  dispose(): void;
}

export function createApprovedExportDirStore(
  options: ApprovedExportDirStoreOptions,
): ApprovedExportDirStore {
  const { paths } = options;
  const fsImpl = options.fs ?? nodeFs;
  const approvedDirs = new Set<string>();
  const mirroredDirs = new Set<string>();
  let mirroredSetRef: Set<string> | null = null;
  const attachedPorts = new Map<ParentPortLike, (event: unknown) => void>();

  const approve = (dir: string): void => {
    const trimmed = String(dir ?? "").trim();
    if (!trimmed) return;
    const resolved = path.resolve(trimmed);
    approvedDirs.add(resolved);
    // shortcut: mirror approved dirs for unextracted legacy POST /api/export-still-frame; remove in Ticket #36.
    const g = globalThis as GlobalWithApprovedDirs;
    const globalSet =
      g.__catcutApprovedExportDirs instanceof Set
        ? g.__catcutApprovedExportDirs
        : (g.__catcutApprovedExportDirs = new Set<string>());
    mirroredSetRef = globalSet;
    if (!globalSet.has(resolved)) {
      globalSet.add(resolved);
      mirroredDirs.add(resolved);
    }
  };

  const getAllowedRoots = (extraRoots: string[] = []): string[] =>
    paths.allowedExportRoots([...approvedDirs, ...extraRoots]);

  const isAllowed = (targetDir: string, extraRoots: string[] = []): boolean =>
    resolveContainedPath(targetDir, getAllowedRoots(extraRoots), fsImpl) !== null;

  const ensureAllowedDir = (targetDir: string, extraRoots: string[] = []): string => {
    const roots = getAllowedRoots(extraRoots);
    const resolved = resolveContainedPath(targetDir, roots, fsImpl);
    if (!resolved) {
      throw new HttpError(
        403,
        "Access denied: export directory must be selected via folder dialog or inside an allowed export root",
      );
    }
    if (!fsImpl.existsSync(resolved)) {
      fsImpl.mkdirSync(resolved, { recursive: true });
    }
    const realTarget = fsImpl.realpathSync(resolved);
    const allowedAfterCreate = roots.some((root) => {
      const realRoot = resolveCanonicalPath(root, fsImpl);
      return realRoot !== null && isPathInsideRoot(realRoot, realTarget);
    });
    if (!allowedAfterCreate) {
      throw new HttpError(403, "Access denied: resolved export directory outside approved roots");
    }
    return realTarget;
  };

  const attachParentPort = (port?: ParentPortLike | null): void => {
    const targetPort =
      port !== undefined
        ? port
        : ((process as NodeJS.Process & { parentPort?: ParentPortLike }).parentPort ?? null);
    if (!targetPort || attachedPorts.has(targetPort)) return;

    const listener = (rawEvent: unknown) => {
      const payload =
        rawEvent && typeof rawEvent === "object" && "data" in rawEvent
          ? (rawEvent as { data?: unknown }).data
          : rawEvent;
      if (isApproveExportDirMessage(payload)) {
        approve(payload.dir);
      }
    };
    targetPort.on("message", listener);
    attachedPorts.set(targetPort, listener);
  };

  return {
    approve,
    list: () => Array.from(approvedDirs),
    getAllowedRoots,
    isAllowed,
    ensureAllowedDir,
    attachParentPort,
    dispose(): void {
      for (const [port, listener] of attachedPorts.entries()) {
        if (typeof port.off === "function") {
          port.off("message", listener);
        } else {
          port.removeListener?.("message", listener);
        }
      }
      attachedPorts.clear();
      if (mirroredSetRef) {
        for (const dir of mirroredDirs) {
          mirroredSetRef.delete(dir);
        }
        const g = globalThis as GlobalWithApprovedDirs;
        if (g.__catcutApprovedExportDirs === mirroredSetRef && mirroredSetRef.size === 0) {
          delete g.__catcutApprovedExportDirs;
        }
      }
      mirroredDirs.clear();
      mirroredSetRef = null;
    },
  };
}
