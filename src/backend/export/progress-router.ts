import nodeFs from "node:fs";
import path from "node:path";
import express, { type NextFunction, type Request, type Response, type Router } from "express";
import type { LegacyBridge } from "../app/legacy-bridge";
import { errorMessage, HttpError, sendError } from "../core/errors";
import { isPathInsideRoot, resolveContainedPath, type BackendPaths, type ContainFsLike } from "../core/paths";
import type { ApprovedExportDirStore } from "./approved-dirs";
import type { ExportJobManager } from "./jobs";
import type { ExportReportStore } from "./runner";

const WINDOWS_RESERVED_NAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9]) *(?:\..*)?$/i;

export interface ExportProgressRouterDeps {
  paths: BackendPaths;
  approvedExportDirs: ApprovedExportDirStore;
  exportJobs: ExportJobManager;
  exportReports: ExportReportStore;
  legacyBridge: LegacyBridge;
  fs?: ContainFsLike & Pick<typeof nodeFs, "mkdirSync" | "writeFileSync">;
}

function forwardCancelWithMergedCount(
  legacyBridge: LegacyBridge,
  req: Request,
  res: Response,
  next: NextFunction,
  tsKilled: number,
): void {
  const origWrite = res.write;
  const origEnd = res.end;
  const origWriteHead = res.writeHead;
  const chunks: Buffer[] = [];
  let savedStatusCode: number | undefined;
  let restored = false;

  const restore = () => {
    if (restored) return;
    restored = true;
    res.write = origWrite;
    res.end = origEnd;
    res.writeHead = origWriteHead;
  };

  res.writeHead = ((statusCode: number, ...args: unknown[]) => {
    savedStatusCode = statusCode;
    const maybeHeaders = args.find(
      (arg): arg is Record<string, string | number | readonly string[]> =>
        Boolean(arg) && typeof arg === "object" && !Array.isArray(arg),
    );
    if (maybeHeaders) {
      for (const [k, v] of Object.entries(maybeHeaders)) {
        res.setHeader(k, v);
      }
    }
    return res;
  }) as typeof res.writeHead;

  res.write = ((chunk: unknown) => {
    if (chunk !== undefined && chunk !== null) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    return true;
  }) as typeof res.write;

  res.end = ((chunk?: unknown) => {
    if (chunk !== undefined && chunk !== null && typeof chunk !== "function") {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    restore();
    const status = savedStatusCode ?? res.statusCode ?? 200;
    const raw = Buffer.concat(chunks);
    if (status >= 200 && status < 300) {
      try {
        const parsed = JSON.parse(raw.toString("utf8")) as { killed?: unknown };
        const legacyKilled =
          typeof parsed.killed === "number" && Number.isFinite(parsed.killed) ? parsed.killed : 0;
        res.removeHeader("content-length");
        res.status(status).json({ ...parsed, success: true, killed: tsKilled + legacyKilled });
        return res;
      } catch {
        // Fall through to sending the raw legacy payload.
      }
    }
    res.status(status);
    res.removeHeader("content-length");
    return (origEnd as (this: Response, chunk?: unknown) => Response).call(res, raw);
  }) as typeof res.end;

  legacyBridge.handleRequest(req, res, (err?: unknown) => {
    restore();
    if (err !== undefined) {
      next(err);
      return;
    }
    if (res.headersSent) return;
    res.json({ success: true, killed: tsKilled });
  });
}

export function createExportProgressRouter(deps: ExportProgressRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const jsonParser = express.json({ limit: "50mb" });
  const urlencodedParser = express.urlencoded({ extended: true, limit: "50mb" });

  router.get("/api/export-progress/:jobId", (req, res, next) => {
    const jobId = String(req.params.jobId || "");
    const tsProgress = deps.exportJobs.getProgress(jobId);
    if (tsProgress) {
      res.json(tsProgress);
      return;
    }
    if (deps.legacyBridge.isLegacyLoaded()) {
      deps.legacyBridge.handleRequest(req, res, next);
      return;
    }
    res.json({ progress: 0, stage: "idle" });
  });

  router.post("/api/export/check-unique-name", jsonParser, urlencodedParser, (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawDir = typeof body.dir === "string" && body.dir.trim() ? body.dir : deps.paths.downloadDir;
      const allowedRoots = deps.approvedExportDirs.getAllowedRoots();
      const targetDir = resolveContainedPath(rawDir, allowedRoots, fsImpl);
      if (!targetDir) {
        sendError(
          res,
          403,
          "Access denied: export directory must be selected via folder dialog or inside an allowed export root",
        );
        return;
      }

      const rawName = String(body.name ?? "0815").trim() || "0815";
      if (
        rawName.includes("\0") ||
        /[\\/]/.test(rawName) ||
        rawName.includes("..") ||
        Array.from(rawName).some((ch) => ch.charCodeAt(0) < 0x20 || /[<>:"|?*]/.test(ch)) ||
        WINDOWS_RESERVED_NAME_RE.test(rawName.replace(/[. ]+$/, ""))
      ) {
        sendError(res, 400, "Invalid export file name.");
        return;
      }
      const format =
        String(body.format ?? "mp4")
          .trim()
          .toLowerCase()
          .replace(/^\./, "") || "mp4";
      if (!/^[a-z0-9]+$/i.test(format)) {
        sendError(res, 400, "Invalid export format.");
        return;
      }

      const match = rawName.match(/^(.*?)(?:\s*\(([0-9]+)\))?$/);
      const baseName = match?.[1]?.trim() ? match[1].trim() : rawName;
      const assertContainedCandidate = (candidate: string): string => {
        if (!isPathInsideRoot(targetDir, candidate) || !resolveContainedPath(candidate, allowedRoots, fsImpl)) {
          throw new HttpError(403, "Access denied: export path outside approved roots");
        }
        return candidate;
      };

      let candidateName = rawName;
      let candidatePath = assertContainedCandidate(path.join(targetDir, `${candidateName}.${format}`));
      const exists = fsImpl.existsSync(candidatePath);
      if (exists) {
        let index = 1;
        while (fsImpl.existsSync(candidatePath)) {
          candidateName = `${baseName}(${index})`;
          candidatePath = assertContainedCandidate(path.join(targetDir, `${candidateName}.${format}`));
          index += 1;
        }
      }
      res.json({
        exists,
        suggestedName: candidateName,
        fullPath: candidatePath.replace(/\\/g, "/"),
      });
    } catch (err) {
      if (err instanceof HttpError) {
        sendError(res, err.status, err.message);
        return;
      }
      sendError(res, 500, errorMessage(err, String(err)));
    }
  });

  router.post("/api/export/captions", jsonParser, urlencodedParser, (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const content = typeof body.content === "string" ? body.content : "";
      if (!content.trim()) {
        sendError(res, 400, "No caption content to export.");
        return;
      }

      const rawDir = typeof body.dir === "string" && body.dir.trim() ? body.dir : deps.paths.downloadDir;
      const resolvedDir = deps.approvedExportDirs.ensureAllowedDir(String(rawDir));
      const safeName =
        Array.from(String(body.name || "CatCut_Captions").trim())
          .map((ch) => (ch.charCodeAt(0) < 0x20 || /[<>:"/\\|?*]/.test(ch) ? "_" : ch))
          .join("")
          .replace(/[. ]+$/, "") || "CatCut_Captions";
      if (safeName === "." || safeName === ".." || WINDOWS_RESERVED_NAME_RE.test(safeName)) {
        sendError(res, 400, "Invalid or reserved caption file name.");
        return;
      }
      const ext =
        String(body.format || "srt")
          .toLowerCase()
          .replace(/^\./, "") === "txt"
          ? "txt"
          : "srt";
      const fileName = `${safeName}.${ext}`;
      if (WINDOWS_RESERVED_NAME_RE.test(fileName)) {
        sendError(res, 400, "Invalid or reserved caption file name.");
        return;
      }
      const savedPath = path.join(resolvedDir, fileName);
      const allowedRoots = deps.approvedExportDirs.getAllowedRoots();
      if (!isPathInsideRoot(resolvedDir, savedPath) || !resolveContainedPath(savedPath, allowedRoots, fsImpl)) {
        throw new HttpError(403, "Access denied: caption destination outside approved roots");
      }
      if (typeof fsImpl.lstatSync === "function") {
        try {
          if (fsImpl.lstatSync(savedPath).isSymbolicLink()) {
            throw new HttpError(403, "Access denied: refusing to overwrite a symbolic link");
          }
        } catch (err) {
          if (err instanceof HttpError) throw err;
          const code = (err as NodeJS.ErrnoException)?.code;
          if (code !== "ENOENT" && code !== "ENOTDIR") {
            throw new HttpError(403, "Access denied: unable to verify caption destination");
          }
        }
      }

      fsImpl.writeFileSync(savedPath, content, "utf8");
      res.json({ success: true, savedPath, fileName });
    } catch (err) {
      if (err instanceof HttpError) {
        sendError(res, err.status, err.message);
        return;
      }
      sendError(res, 500, errorMessage(err, String(err)));
    }
  });

  router.get("/api/export-performance-report-latest", (req, res, next) => {
    const report = deps.exportReports.getLatest();
    if (!report) {
      if (deps.legacyBridge.isLegacyLoaded()) {
        deps.legacyBridge.handleRequest(req, res, next);
        return;
      }
      sendError(res, 404, "No export performance report found yet");
      return;
    }
    res.json(report);
  });

  router.get("/api/export-performance-report/:jobId", (req, res, next) => {
    const jobId = String(req.params.jobId || "");
    const report = deps.exportReports.get(jobId);
    if (!report) {
      if (deps.legacyBridge.isLegacyLoaded()) {
        deps.legacyBridge.handleRequest(req, res, next);
        return;
      }
      sendError(res, 404, `Report for job ${jobId} not found`);
      return;
    }
    res.json(report);
  });

  router.post("/api/export-cancel", jsonParser, urlencodedParser, (req, res, next) => {
    const body = (req.body ?? {}) as { projectId?: unknown; jobId?: unknown; audioJobId?: unknown };
    const { killed: tsKilled } = deps.exportJobs.cancelJobs(body);
    if (!deps.legacyBridge.isLegacyLoaded()) {
      res.json({ success: true, killed: tsKilled });
      return;
    }
    forwardCancelWithMergedCount(deps.legacyBridge, req, res, next, tsKilled);
  });

  return router;
}
