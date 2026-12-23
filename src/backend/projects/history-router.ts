import nodeFs from "node:fs";
import path from "node:path";
import express, { type Router } from "express";
import { isSafeToken, isValidProjectId } from "../../shared/contracts";
import { errorMessage, HttpError, sendError } from "../core/errors";
import { isPathInsideRoot, resolveCanonicalPath, type ContainFsLike } from "../core/paths";
import type { ProjectStore } from "./store";

export interface ProjectHistoryRouterDeps {
  projectStore: ProjectStore;
  fs?: ContainFsLike &
    Pick<
      typeof nodeFs,
      "readFileSync" | "writeFileSync" | "mkdirSync" | "rmSync" | "unlinkSync"
    >;
}

function formatSnapshotDate(tsMs: number): string {
  const date = new Date(tsMs);
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${dd}/${mm} ${hh}:${min}`;
}

export function createProjectHistoryRouter(deps: ProjectHistoryRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;

  const isNotSymlink = (target: string): boolean => {
    if (typeof fsImpl.lstatSync !== "function") return true;
    try {
      return !fsImpl.lstatSync(target).isSymbolicLink();
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      return code === "ENOENT" || code === "ENOTDIR";
    }
  };

  const assertSafeHistoryPath = (rootDir: string, target: string): boolean => {
    if (!isPathInsideRoot(rootDir, target) || !isNotSymlink(target)) return false;
    const realRoot = resolveCanonicalPath(rootDir, fsImpl);
    const realTarget = resolveCanonicalPath(target, fsImpl);
    if (!realRoot || !realTarget) return false;
    return isPathInsideRoot(realRoot, realTarget);
  };

  const resolveHistoryDir = (
    projectId: string,
    type: string,
  ): { projectDir: string; historyDir: string } | null => {
    if (!isValidProjectId(projectId) || !isSafeToken(type)) return null;
    const projectDir = deps.projectStore.resolveProjectDir(projectId);
    const historyRoot = path.join(projectDir, "history");
    const historyDir = path.join(historyRoot, type);
    if (!isPathInsideRoot(projectDir, historyDir)) return null;
    if (!isNotSymlink(historyRoot) || !isNotSymlink(historyDir)) {
      throw new HttpError(403, "Access denied: symbolic link detected in history path");
    }
    const realProjectDir = resolveCanonicalPath(projectDir, fsImpl);
    const realHistoryDir = resolveCanonicalPath(historyDir, fsImpl);
    if (!realProjectDir || !realHistoryDir || !isPathInsideRoot(realProjectDir, realHistoryDir)) {
      throw new HttpError(403, "Access denied: history path escapes project directory");
    }
    return { projectDir: realProjectDir, historyDir: realHistoryDir };
  };

  const handleHistoryError = (res: express.Response, err: unknown): void => {
    if (err instanceof HttpError) {
      sendError(res, err.status, err.message);
      return;
    }
    sendError(res, 500, errorMessage(err, String(err)));
  };

  router.get("/api/projects/:id/history/:type", (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const type = String(req.params.type ?? "");
      const resolved = resolveHistoryDir(projectId, type);
      if (!resolved) {
        sendError(res, 400, "Invalid project ID or history type");
        return;
      }
      const { projectDir, historyDir } = resolved;
      const manifestPath = path.join(historyDir, "manifest.json");
      if (!assertSafeHistoryPath(historyDir, manifestPath)) {
        sendError(res, 403, "Access denied: unsafe history manifest path");
        return;
      }
      if (!fsImpl.existsSync(manifestPath)) {
        if (type === "clipping" || type === "recap") {
          const configPath = path.join(projectDir, "project_config.json");
          if (fsImpl.existsSync(configPath) && assertSafeHistoryPath(projectDir, configPath)) {
            try {
              const config = JSON.parse(fsImpl.readFileSync(configPath, "utf8").replace(/^\uFEFF/, "")) as Record<
                string,
                unknown
              >;
              const overlayClips = Array.isArray(config.overlayClips)
                ? (config.overlayClips as Array<Record<string, unknown>>)
                : [];
              const matched = overlayClips.filter((clip) => {
                if (clip.trackIndex !== 1) return false;
                const clipId = typeof clip.id === "string" ? clip.id : "";
                return type === "recap"
                  ? clip.sourceFeature === "AI_RECAP" || clipId.startsWith("recap_")
                  : clipId.startsWith("cut_") || clip.type === "video";
              });
              if (matched.length > 0) {
                if (!fsImpl.existsSync(historyDir)) fsImpl.mkdirSync(historyDir, { recursive: true });
                const ts =
                  typeof config.updatedAt === "string" && config.updatedAt
                    ? new Date(config.updatedAt).getTime() || Date.now()
                    : Date.now();
                const historyId = `${type}_${ts}`;
                const uniqueAssetsCount = new Set(matched.map((clip) => clip.assetId ?? clip.name)).size;
                const totalDuration = Number.parseFloat((Number(config.duration) || 0).toFixed(2));
                const recapData =
                  config.recapMasterData && typeof config.recapMasterData === "object"
                    ? (config.recapMasterData as Record<string, unknown>)
                    : {};
                const item = {
                  id: historyId,
                  timestamp: ts,
                  dateFormatted: formatSnapshotDate(ts),
                  pacingMode: "flexible",
                  contextMatchRatio: 75,
                  antiRepeatMode: "smart_slice",
                  cutsCount: matched.length,
                  uniqueAssetsCount,
                  totalDuration,
                  title: `Snapshot #1 (${matched.length} cuts, ${uniqueAssetsCount} videos)`,
                };
                const snapshotPath = path.join(historyDir, `gen_${historyId}.json`);
                if (!assertSafeHistoryPath(historyDir, snapshotPath)) {
                  sendError(res, 403, "Access denied: unsafe history snapshot path");
                  return;
                }
                fsImpl.writeFileSync(
                  snapshotPath,
                  JSON.stringify(
                    {
                      ...item,
                      overlayClips,
                      recapSentences: recapData.recapSentences ?? [],
                      masterScript: recapData.masterScript ?? "",
                      scriptLanguage: recapData.scriptLanguage ?? "en",
                    },
                    null,
                    2,
                  ),
                  "utf8",
                );
                fsImpl.writeFileSync(manifestPath, JSON.stringify([item], null, 2), "utf8");
                res.json({ history: [item] });
                return;
              }
            } catch {
              // Fall through to empty history list on unreadable project config.
            }
          }
        }
        res.json({ history: [] });
        return;
      }
      const parsed = JSON.parse(fsImpl.readFileSync(manifestPath, "utf8").replace(/^\uFEFF/, "")) as unknown;
      res.json({ history: Array.isArray(parsed) ? parsed : [] });
    } catch (err) {
      handleHistoryError(res, err);
    }
  });

  router.get("/api/projects/:id/history/:type/:historyId", (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const type = String(req.params.type ?? "");
      const historyId = String(req.params.historyId ?? "");
      const resolved = resolveHistoryDir(projectId, type);
      if (!resolved || !isSafeToken(historyId)) {
        sendError(res, 400, "Invalid history identifier");
        return;
      }
      const snapshotPath = path.join(resolved.historyDir, `gen_${historyId}.json`);
      if (!assertSafeHistoryPath(resolved.historyDir, snapshotPath)) {
        sendError(res, 403, "Access denied: unsafe history snapshot path");
        return;
      }
      if (!fsImpl.existsSync(snapshotPath)) {
        sendError(res, 404, "History snapshot not found.");
        return;
      }
      const parsed = JSON.parse(fsImpl.readFileSync(snapshotPath, "utf8").replace(/^\uFEFF/, "")) as unknown;
      res.json(parsed);
    } catch (err) {
      handleHistoryError(res, err);
    }
  });

  router.delete("/api/projects/:id/history/:type", (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const type = String(req.params.type ?? "");
      const resolved = resolveHistoryDir(projectId, type);
      if (!resolved) {
        sendError(res, 400, "Invalid project ID or history type");
        return;
      }
      const { projectDir, historyDir } = resolved;
      if (!assertSafeHistoryPath(projectDir, historyDir)) {
        sendError(res, 403, "Access denied: unsafe history directory");
        return;
      }
      if (fsImpl.existsSync(historyDir)) {
        try {
          fsImpl.rmSync(historyDir, { recursive: true, force: true });
          fsImpl.mkdirSync(historyDir, { recursive: true });
          const manifestPath = path.join(historyDir, "manifest.json");
          if (assertSafeHistoryPath(historyDir, manifestPath)) {
            fsImpl.writeFileSync(manifestPath, "[]", "utf8");
          }
        } catch {
          // Ignore locked files when clearing history directory.
        }
      }
      res.json({ success: true, history: [] });
    } catch (err) {
      handleHistoryError(res, err);
    }
  });

  router.delete("/api/projects/:id/history/:type/:historyId", (req, res) => {
    try {
      const projectId = String(req.params.id ?? "");
      const type = String(req.params.type ?? "");
      const historyId = String(req.params.historyId ?? "");
      const resolved = resolveHistoryDir(projectId, type);
      if (!resolved || !isSafeToken(historyId)) {
        sendError(res, 400, "Invalid history identifier");
        return;
      }
      const { historyDir } = resolved;
      const snapshotPath = path.join(historyDir, `gen_${historyId}.json`);
      if (!assertSafeHistoryPath(historyDir, snapshotPath)) {
        sendError(res, 403, "Access denied: unsafe history snapshot path");
        return;
      }
      if (fsImpl.existsSync(snapshotPath)) {
        try {
          fsImpl.unlinkSync(snapshotPath);
        } catch {
          // Ignore locked snapshot unlink failure.
        }
      }
      const manifestPath = path.join(historyDir, "manifest.json");
      if (fsImpl.existsSync(manifestPath) && assertSafeHistoryPath(historyDir, manifestPath)) {
        try {
          const parsed = JSON.parse(fsImpl.readFileSync(manifestPath, "utf8").replace(/^\uFEFF/, "")) as unknown;
          if (Array.isArray(parsed)) {
            const next = parsed.filter((entry) => !(entry && typeof entry === "object" && (entry as { id?: unknown }).id === historyId));
            fsImpl.writeFileSync(manifestPath, JSON.stringify(next, null, 2), "utf8");
          }
        } catch {
          // Ignore malformed manifest on single-entry delete.
        }
      }
      res.json({ success: true });
    } catch (err) {
      handleHistoryError(res, err);
    }
  });

  return router;
}
