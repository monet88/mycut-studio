import type { RequestHandler } from "express";

export class HttpError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

export interface JsonErrorResponseLike {
  status(code: number): { json(body: unknown): unknown };
}

export function errorMessage(err: unknown, fallback = "Internal Server Error"): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err) return err;
  return fallback;
}

export function sendError(res: JsonErrorResponseLike, status: number, error: string): unknown {
  return res.status(status).json({ error });
}

export function sendOkError(res: JsonErrorResponseLike, status: number, error: string): unknown {
  return res.status(status).json({ ok: false, error });
}

const SECRET_VALUE_RE =
  /(?:\bAIza[0-9A-Za-z_-]{20,}|\bsk[-_][0-9A-Za-z_-]{16,}|\beyJ[0-9A-Za-z_-]+\.[0-9A-Za-z_-]+\.[0-9A-Za-z_-]+={0,2}|\bBearer\s+[A-Za-z0-9._~+/=-]+)/gi;

export const SENSITIVE_KEY_RE =
  /(?:^(?:voiceAiKeys|aiKeys|elevenlabs|minimax|cookie|set-cookie|authorization|token|secret|password|anonKey|supabaseAnonKey|x-catcut-session|key)$|api[_-]?key|token|secret|password|cookie|anonkey|elevenlabs|minimax)/i;

export function asyncHandler(fn: RequestHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function scrubSecretValues(message: string): string {
  return message.replace(SECRET_VALUE_RE, "[REDACTED]");
}

export function scrubSecret(message: string, ...secrets: string[]): string {
  let out = message;
  for (const secret of secrets) {
    if (!secret) continue;
    const jsonEscaped = JSON.stringify(secret).slice(1, -1);
    const uriEncoded = encodeURIComponent(secret);
    for (const form of new Set([secret, jsonEscaped, uriEncoded])) {
      if (form) out = out.replaceAll(form, "[REDACTED]");
    }
  }
  return out;
}
