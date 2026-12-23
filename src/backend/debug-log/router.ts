import express, { type Router } from "express";
import { scrubSecretValues } from "../core/errors";

export interface DebugLogRouterDeps {
  env?: NodeJS.ProcessEnv;
  logger?: (line: string) => void;
}

const SENSITIVE_KEY_RE =
  /(?:^(?:voiceAiKeys|aiKeys|elevenlabs|minimax|cookie|set-cookie|authorization|token|secret|password|anonKey|supabaseAnonKey|x-catcut-session|key)$|api[_-]?key|token|secret|password|cookie|anonkey|elevenlabs|minimax)/i;
const MAX_LOG_CHARS = 2_000;

function stripControlAndAnsi(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code === 0x1b) {
      const next = input.charCodeAt(i + 1);
      if (next === 0x5d) {
        i += 2;
        while (i < input.length) {
          const c = input.charCodeAt(i);
          if (c === 0x07) break;
          if (c === 0x1b && input.charCodeAt(i + 1) === 0x5c) {
            i += 1;
            break;
          }
          i += 1;
        }
        continue;
      }
      if (next === 0x5b) {
        i += 2;
        while (i < input.length) {
          const c = input.charCodeAt(i);
          if (c >= 0x40 && c <= 0x7e) break;
          i += 1;
        }
        continue;
      }
      if (Number.isFinite(next)) i += 1;
      continue;
    }
    if (code === 0x0d || code === 0x0a) {
      out += " ";
      continue;
    }
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029) {
      continue;
    }
    out += input[i]!;
  }
  return out.replace(/ {2,}/g, " ");
}

function sanitizeString(value: string, maxLen: number): string {
  return scrubSecretValues(stripControlAndAnsi(value)).slice(0, maxLen);
}

function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 5) return "[TRUNCATED]";
  if (typeof value === "string") {
    return sanitizeString(value, 500);
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactValue(item, depth + 1));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY_RE.test(k) ? "[REDACTED]" : redactValue(v, depth + 1);
    }
    return out;
  }
  return value;
}

function safeField(value: unknown): string {
  return sanitizeString(String(value ?? ""), 200);
}

export function createDebugLogRouter(deps: DebugLogRouterDeps = {}): Router {
  const router = express.Router();
  const getEnv = () => deps.env ?? process.env;
  const log = deps.logger ?? ((line: string) => console.log(line));
  const jsonParser = express.json({ limit: "256kb" });

  router.post("/api/debug-log", jsonParser, (req, res) => {
    if (getEnv().NODE_ENV === "production") {
      res.status(204).end();
      return;
    }

    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const type = safeField(body.type);
    let line: string;
    if (type === "PLAYER_LATENCY") {
      line = `[PLAYER LATENCY] Clip: ${safeField(body.clipId)} | TimeToFirstFrame: ${safeField(body.timeToFirstFrameMs)}ms | Res: ${safeField(body.videoWidth)}x${safeField(body.videoHeight)}`;
    } else if (type === "PLAY_LATENCY") {
      line = `[PLAY LATENCY] Clip: ${safeField(body.clipId)} | TimeToPlay: ${safeField(body.timeToPlayMs)}ms | currentTime: ${safeField(body.currentTime)}`;
    } else if (type === "FILMSTRIP_BATCH_COMPLETED") {
      line = `[FILMSTRIP COMPLETED - ENGINE: ${safeField(body.engine || "BACKEND_FFMPEG")}] Extracted: ${safeField(body.capturedCount)}/${safeField(body.requestedCount)} cells | Total: ${safeField(body.totalBatchMs)}ms`;
    } else {
      line = `[CLIENT DEBUG] ${JSON.stringify(redactValue(body)).slice(0, MAX_LOG_CHARS)}`;
    }
    log(line.slice(0, MAX_LOG_CHARS));
    res.json({ ok: true });
  });

  return router;
}
