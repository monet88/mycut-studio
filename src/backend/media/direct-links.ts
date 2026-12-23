import nodeFs from "node:fs";
import path from "node:path";
import { resolveCanonicalPath, type BackendPaths, type ContainFsLike } from "../core/paths";

export type DirectLinkFsLike = ContainFsLike &
  Pick<typeof nodeFs, "readdirSync" | "readFileSync"> & {
    statSync?: typeof nodeFs.statSync;
  };

export interface DirectLinkRegistryOptions {
  paths: Pick<BackendPaths, "knownDraftsDirs">;
  fs?: DirectLinkFsLike;
  platform?: NodeJS.Platform;
}

export interface DirectLinkRegistry {
  readonly size: number;
  add(filePath: string, owner?: string): boolean;
  remove(filePath: string, owner?: string): void;
  syncProject(projectId: string, filePaths: Iterable<string>): void;
  removeProject(projectId: string): void;
  isAllowed(filePath: string): boolean;
  rebuildFromDisk(draftsDirs?: Iterable<string>): number;
  clear(): void;
}

export function createDirectLinkRegistry(options: DirectLinkRegistryOptions): DirectLinkRegistry {
  const fsImpl = options.fs ?? nodeFs;
  const isWin = (options.platform ?? process.platform) === "win32";
  const ownerAliases = new Map<string, Map<string, string>>();
  const targetRefs = new Map<string, Set<string>>();
  const configEntries = new Map<string, { mtimeMs: number; owner: string }>();
  let trackedRoots: string[] | null = null;

  const normalizeKey = (targetPath: string): string => (isWin ? targetPath.toLowerCase() : targetPath);
  const aliasKey = (rawPath: string): string => normalizeKey(path.resolve(rawPath));
  const refId = (owner: string, alias: string): string => `${owner}\0${alias}`;

  const canonicalKey = (rawPath: string): string | null => {
    if (!rawPath || typeof rawPath !== "string" || rawPath.includes("\0")) return null;
    const real = resolveCanonicalPath(rawPath, fsImpl);
    return real ? normalizeKey(real) : null;
  };

  const deleteRef = (canonical: string, owner: string, alias: string): void => {
    const refs = targetRefs.get(canonical);
    if (refs) {
      refs.delete(refId(owner, alias));
      if (refs.size === 0) targetRefs.delete(canonical);
    }
    const aliases = ownerAliases.get(owner);
    if (aliases) {
      aliases.delete(alias);
      if (aliases.size === 0) ownerAliases.delete(owner);
    }
  };

  const add = (filePath: string, owner = "global"): boolean => {
    const key = canonicalKey(filePath);
    if (!key) return false;
    const alias = aliasKey(filePath);
    let aliases = ownerAliases.get(owner);
    if (!aliases) {
      aliases = new Map<string, string>();
      ownerAliases.set(owner, aliases);
    }
    const prevKey = aliases.get(alias);
    if (prevKey && prevKey !== key) {
      deleteRef(prevKey, owner, alias);
    }
    aliases.set(alias, key);

    let refs = targetRefs.get(key);
    if (!refs) {
      refs = new Set<string>();
      targetRefs.set(key, refs);
    }
    refs.add(refId(owner, alias));
    return true;
  };

  const remove = (filePath: string, owner = "global"): void => {
    if (!filePath || typeof filePath !== "string" || filePath.includes("\0")) return;
    const aliases = ownerAliases.get(owner);
    if (!aliases) return;
    const alias = aliasKey(filePath);
    const prevKey = aliases.get(alias);
    if (prevKey) {
      deleteRef(prevKey, owner, alias);
      return;
    }
    const key = canonicalKey(filePath);
    if (!key) return;
    for (const [mappedAlias, mappedKey] of Array.from(aliases.entries())) {
      if (mappedKey === key) deleteRef(mappedKey, owner, mappedAlias);
    }
  };

  const removeProject = (projectId: string): void => {
    const aliases = ownerAliases.get(projectId);
    if (!aliases) return;
    for (const [alias, key] of Array.from(aliases.entries())) {
      deleteRef(key, projectId, alias);
    }
  };

  const syncProject = (projectId: string, filePaths: Iterable<string>): void => {
    removeProject(projectId);
    for (const filePath of filePaths) {
      add(filePath, projectId);
    }
  };

  const syncChangedFromDisk = (): void => {
    const roots = Array.from(new Set(trackedRoots ?? options.paths.knownDraftsDirs()));
    const seenConfigs = new Set<string>();
    for (const root of roots) {
      if (!root || !fsImpl.existsSync(root)) continue;
      let entries: nodeFs.Dirent[];
      try {
        entries = fsImpl.readdirSync(root, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const projectDir = path.join(root, entry.name);
        const owner = canonicalKey(projectDir) ?? normalizeKey(path.resolve(projectDir));
        const configPath = path.join(projectDir, "project_config.json");
        const configKey = normalizeKey(path.resolve(configPath));
        if (!fsImpl.existsSync(configPath)) continue;
        seenConfigs.add(configKey);
        let mtimeMs: number | undefined;
        try {
          mtimeMs = fsImpl.statSync?.(configPath).mtimeMs;
        } catch {
          continue;
        }
        const cached = configEntries.get(configKey);
        if (cached && mtimeMs !== undefined && cached.mtimeMs === mtimeMs && cached.owner === owner) {
          continue;
        }
        try {
          const parsed = JSON.parse(fsImpl.readFileSync(configPath, "utf-8").replace(/^\uFEFF/, "")) as {
            mediaAssets?: unknown;
          };
          const filePaths: string[] = [];
          if (Array.isArray(parsed.mediaAssets)) {
            for (const asset of parsed.mediaAssets) {
              const filePath =
                asset && typeof asset === "object" ? (asset as { filePath?: unknown }).filePath : undefined;
              if (typeof filePath === "string" && filePath.trim()) filePaths.push(filePath);
            }
          }
          syncProject(owner, filePaths);
          if (mtimeMs !== undefined) configEntries.set(configKey, { mtimeMs, owner });
        } catch {
          // Skip malformed or unreadable project_config.json entries.
        }
      }
    }
    for (const [configKey, entry] of Array.from(configEntries.entries())) {
      if (!seenConfigs.has(configKey)) {
        removeProject(entry.owner);
        configEntries.delete(configKey);
      }
    }
  };

  const isAllowed = (filePath: string): boolean => {
    const key = canonicalKey(filePath);
    if (key === null) return false;
    if (targetRefs.has(key)) return true;
    syncChangedFromDisk();
    return targetRefs.has(key);
  };

  const rebuildFromDisk = (draftsDirs?: Iterable<string>): number => {
    ownerAliases.clear();
    targetRefs.clear();
    configEntries.clear();
    trackedRoots = draftsDirs ? Array.from(new Set(draftsDirs)) : null;
    syncChangedFromDisk();
    return targetRefs.size;
  };

  return {
    get size(): number {
      return targetRefs.size;
    },
    add,
    remove,
    syncProject,
    removeProject,
    isAllowed,
    rebuildFromDisk,
    clear(): void {
      ownerAliases.clear();
      targetRefs.clear();
      configEntries.clear();
    },
  };
}
