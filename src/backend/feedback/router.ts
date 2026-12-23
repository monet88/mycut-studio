import crypto from "node:crypto";
import nodeFs from "node:fs";
import nodeOs from "node:os";
import path from "node:path";
import express, { type Router } from "express";
import { errorMessage, scrubSecretValues, sendOkError } from "../core/errors";
import { resolveContainedPath, type BackendPaths } from "../core/paths";
import { isAllowedServiceUrl, type SettingsService } from "../core/settings";

export interface FeedbackRouterDeps {
  paths: BackendPaths;
  settings: Pick<SettingsService, "getExternalEndpoints">;
  fs?: typeof nodeFs;
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  timeoutMs?: number;
}

const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
const MAX_CONFIG_BYTES = 5 * 1024 * 1024;
const DEFAULT_FEEDBACK_TIMEOUT_MS = 8_000;

const SECRET_FIELD_RE =
  /^(?:api[_-]?key|savedApiKey|customApiKey|aiKeys|voiceAiKeys|access[_-]?token|refresh[_-]?token|authorization|token|secret|password|anonKey|x-catcut-session|key)$/i;
const PATH_FIELD_RE =
  /^(?:filePath|projectDir|draftsDir|knownDraftsDirs|knownFootageDirs|footageDir|downloadDir|audioDraftsDir|footageDraftsDir|footageExportDir|materialsDir|videoRecordDir|targetPath|savedPath|exportTo|appDataDir|userDataDir|resourcesDir|originalPath|proxyPath|sourcePath|logs|logPath)$/i;

const WINDOWS_RESERVED_NAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9]) *(?:\..*)?$/i;
const PURE_PATH_RE = /^(?:[A-Za-z]:[\\/]|\\\\|\/(?:Users|home)\/)[^"'`,;)}\]\r\n]+$/;
const ENCODED_PATH_QUERY_RE = /([?&]path=)[^"'`,;)}\]&\r\n]+/gi;
const ENCODED_WIN_PATH_RE = /\b[A-Za-z]%3A(?:%5C|%2F)[^\s"'`,;)}\]&\r\n]+/gi;
const ENCODED_POSIX_HOME_RE = /%2F(?:Users|home)%2F[^\s"'`,;)}\]&\r\n]+/gi;
const ENCODED_UNC_PATH_RE = /%5C%5C[^\s"'`,;)}\]&\r\n]+/gi;
const WINDOWS_PATH_RE =
  /\b[A-Za-z]:[\\/]+(?:[^"'`,;)}\]\r\n\\/:*?<>|]+[\\/]+)*(?:[^"'`,;)}\]\r\n\\/:*?<>|\s]+(?: [^"'`,;)}\]\r\n\\/:*?<>|\s]+)*\.[A-Za-z0-9]{1,8}|[^\s"'`,;)}\]\r\n]+)/g;
const POSIX_HOME_PATH_RE =
  /(?:\/Users|\/home)\/(?:[^"'`,;)}\]\r\n/]+\/+)*(?:[^"'`,;)}\]\r\n/\s]+(?: [^"'`,;)}\]\r\n/\s]+)*\.[A-Za-z0-9]{1,8}|[^\s"'`,;)}\]\r\n]+)/g;
const UNC_PATH_RE =
  /\\\\(?:[^"'`,;)}\]\r\n\\/]+[\\/]+)*(?:[^"'`,;)}\]\r\n\\/\s]+(?: [^"'`,;)}\]\r\n\\/\s]+)*\.[A-Za-z0-9]{1,8}|[^\s"'`,;)}\]\r\n]+)/g;

function isSymlink(targetPath: string, fsImpl: typeof nodeFs): boolean {
  try {
    return fsImpl.lstatSync(targetPath).isSymbolicLink();
  } catch {
    return false;
  }
}

function sanitizeOutboundText(raw: string): string {
  // Redact secrets first so tokens are always replaced with [REDACTED] before path scrubbing runs.
  const scrubbed = scrubSecretValues(raw);
  if (!scrubbed.includes("[REDACTED]") && PURE_PATH_RE.test(scrubbed.trim())) {
    return "[PATH]";
  }
  return scrubbed
    .replace(ENCODED_PATH_QUERY_RE, "$1[PATH]")
    .replace(ENCODED_WIN_PATH_RE, "[PATH]")
    .replace(ENCODED_UNC_PATH_RE, "[PATH]")
    .replace(ENCODED_POSIX_HOME_RE, "[PATH]")
    .replace(WINDOWS_PATH_RE, "[PATH]")
    .replace(UNC_PATH_RE, "[PATH]")
    .replace(POSIX_HOME_PATH_RE, "[PATH]");
}

function sanitizeJsonForOutbound(value: unknown, depth = 0): unknown {
  if (depth > 8) return "[TRUNCATED]";
  if (typeof value === "string") return sanitizeOutboundText(value);
  if (Array.isArray(value)) return value.map((item) => sanitizeJsonForOutbound(item, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_FIELD_RE.test(k) || PATH_FIELD_RE.test(k)) continue;
      out[k] = sanitizeJsonForOutbound(v, depth + 1);
    }
    return out;
  }
  return value;
}

function sanitizeProjectConfig(cfg: { name: string; content: string }): { name: string; content: string } {
  try {
    return {
      name: cfg.name,
      content: JSON.stringify(sanitizeJsonForOutbound(JSON.parse(cfg.content))),
    };
  } catch {
    return { name: cfg.name, content: sanitizeOutboundText(cfg.content) };
  }
}

function sanitizeAttachmentName(raw: unknown, fallback: string): string | null {
  let base = path.basename(String(raw || fallback)).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100);
  if (!base || base === "." || base === ".." || base.startsWith(".")) return fallback;
  if (base.toLowerCase() === "feedback.json") return null;
  const trimmed = base.replace(/[. ]+$/, "");
  const stem = path.parse(trimmed).name;
  if (WINDOWS_RESERVED_NAME_RE.test(trimmed) || WINDOWS_RESERVED_NAME_RE.test(stem)) {
    base = `file_${base}`;
  }
  return base;
}

function getOrCreateDeviceId(appDataDir: string, fsImpl: typeof nodeFs): string {
  const filePath = path.join(appDataDir, "device_id.txt");
  try {
    if (fsImpl.existsSync(filePath) && !isSymlink(filePath, fsImpl)) {
      const existing = fsImpl.readFileSync(filePath, "utf8").trim();
      if (/^CC-[A-F0-9]{8}$/i.test(existing)) return existing.toUpperCase();
    }
    const created = `CC-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    fsImpl.mkdirSync(appDataDir, { recursive: true });
    fsImpl.writeFileSync(filePath, created, "utf8");
    return created;
  } catch {
    return "CC-UNKNOWN";
  }
}

function buildSystemSummary(gpu: string): string {
  const platformName =
    ({ win32: "Windows", darwin: "macOS", linux: "Linux" } as Record<string, string>)[nodeOs.platform()] ||
    nodeOs.platform();
  const ramGb = Math.max(1, Math.round(nodeOs.totalmem() / 1024 ** 3));
  const cores = nodeOs.cpus().length;
  const parts = [`${platformName} ${nodeOs.arch()}`, `${ramGb} GB RAM`];
  if (cores > 0) parts.push(`${cores} CPU`);
  if (gpu.trim()) parts.push(sanitizeOutboundText(gpu.trim().slice(0, 64)));
  return parts.join(" · ");
}

export function createFeedbackRouter(deps: FeedbackRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const fetchFn = deps.fetch ?? globalThis.fetch;
  const now = deps.now ?? Date.now;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_FEEDBACK_TIMEOUT_MS;
  const jsonParser = express.json({ limit: "70mb" });

  router.post("/api/feedback", jsonParser, async (req, res) => {
    try {
      const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
      const type = body.type === "feature" ? "feature" : "issue";
      const category = String(body.category || "General").trim().slice(0, 64) || "General";
      const description = String(body.description || "").trim().slice(0, 4_000);
      const contact = String(body.contact || "").trim().slice(0, 120);
      const appVersion = String(body.appVersion || "1.0.0").trim().slice(0, 32);
      const gpu = String(body.gpu || "").trim().slice(0, 80);

      if (!description) {
        sendOkError(res, 400, "Description is required.");
        return;
      }

      let media: { name: string; mimeType: string; buffer: Buffer } | null = null;
      const rawMedia = body.media as { base64?: unknown; name?: unknown; mimeType?: unknown } | undefined;
      if (rawMedia?.base64) {
        const buffer = Buffer.from(String(rawMedia.base64), "base64");
        if (buffer.length > MAX_MEDIA_BYTES) {
          sendOkError(res, 413, "Media file exceeds 50 MB limit.");
          return;
        }
        const mediaName = sanitizeAttachmentName(rawMedia.name, "attachment.bin");
        if (!mediaName) {
          sendOkError(res, 400, "Invalid attachment filename.");
          return;
        }
        media = {
          name: mediaName,
          mimeType: String(rawMedia.mimeType || "application/octet-stream").replace(/[\r\n]/g, "").slice(0, 100),
          buffer,
        };
      }

      let projectConfig: { name: string; content: string } | null = null;
      const rawProjectConfig = body.projectConfig as { content?: unknown; name?: unknown } | undefined;
      if (rawProjectConfig?.content) {
        const content = String(rawProjectConfig.content);
        if (Buffer.byteLength(content, "utf8") > MAX_CONFIG_BYTES) {
          sendOkError(res, 413, "Project config exceeds 5 MB limit.");
          return;
        }
        const configName = sanitizeAttachmentName(rawProjectConfig.name, "project_config.json");
        if (!configName) {
          sendOkError(res, 400, "Invalid attachment filename.");
          return;
        }
        projectConfig = {
          name: configName,
          content,
        };
      }

      const deviceId = getOrCreateDeviceId(deps.paths.appDataDir, fsImpl);
      const systemSummary = buildSystemSummary(gpu);
      const sanitizedConfig = projectConfig ? sanitizeProjectConfig(projectConfig) : undefined;

      // ADR 0009: feedback stays strictly local unless CATCUT_FEEDBACK_URL is explicitly configured.
      const { feedbackUrl } = deps.settings.getExternalEndpoints();
      if (feedbackUrl) {
        if (!isAllowedServiceUrl(feedbackUrl)) {
          sendOkError(res, 400, "Invalid CATCUT_FEEDBACK_URL configuration.");
          return;
        }

        const outboundPayload: Record<string, unknown> = {
          type,
          category: sanitizeOutboundText(category),
          description: sanitizeOutboundText(description),
          contact: sanitizeOutboundText(contact),
          appVersion: sanitizeOutboundText(appVersion),
          deviceId,
          systemSummary,
          ...(media
            ? {
                media: {
                  name: media.name,
                  mimeType: media.mimeType,
                  base64: media.buffer.toString("base64"),
                },
              }
            : {}),
          ...(sanitizedConfig ? { projectConfig: sanitizedConfig } : {}),
        };

        const response = await fetchFn(feedbackUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(outboundPayload),
          signal: AbortSignal.timeout(timeoutMs),
          redirect: "error",
        });
        const payload = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!response.ok || !payload?.ok) {
          sendOkError(res, 502, sanitizeOutboundText(payload?.error || `Feedback relay failed (${response.status})`));
          return;
        }
        res.json({ ok: true, delivery: "webhook" });
        return;
      }

      const feedbackRoot = path.join(deps.paths.appDataDir, "feedback");
      const stamp = new Date(now()).toISOString().replace(/[:.]/g, "-");
      const suffix = crypto.randomBytes(4).toString("hex");
      const entryDir = resolveContainedPath(path.join(feedbackRoot, `${stamp}_${type}_${suffix}`), [feedbackRoot], fsImpl);
      if (!entryDir || isSymlink(feedbackRoot, fsImpl)) {
        sendOkError(res, 403, "Invalid feedback storage destination.");
        return;
      }
      fsImpl.mkdirSync(entryDir, { recursive: true });
      const recordPath = resolveContainedPath(path.join(entryDir, "feedback.json"), [entryDir], fsImpl);
      if (!recordPath || isSymlink(recordPath, fsImpl)) {
        sendOkError(res, 403, "Invalid feedback storage destination.");
        return;
      }
      fsImpl.writeFileSync(
        recordPath,
        JSON.stringify(
          {
            createdAt: new Date(now()).toISOString(),
            type,
            category: sanitizeOutboundText(category),
            description: sanitizeOutboundText(description),
            deviceId,
            contact: sanitizeOutboundText(contact),
            appVersion: sanitizeOutboundText(appVersion),
            systemSummary,
            mediaName: media?.name ?? null,
            projectConfigName: projectConfig?.name ?? null,
          },
          null,
          2,
        ),
        "utf8",
      );
      if (media) {
        const mediaPath = resolveContainedPath(path.join(entryDir, media.name), [entryDir], fsImpl);
        if (mediaPath && !isSymlink(mediaPath, fsImpl)) fsImpl.writeFileSync(mediaPath, media.buffer);
      }
      if (sanitizedConfig) {
        const cfgPath = resolveContainedPath(path.join(entryDir, sanitizedConfig.name), [entryDir], fsImpl);
        if (cfgPath && !isSymlink(cfgPath, fsImpl)) fsImpl.writeFileSync(cfgPath, sanitizedConfig.content, "utf8");
      }
      res.json({ ok: true, delivery: "local" });
    } catch (err) {
      sendOkError(res, 500, sanitizeOutboundText(errorMessage(err, "Failed to send feedback.")));
    }
  });

  return router;
}
