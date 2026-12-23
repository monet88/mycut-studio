import crypto from "node:crypto";
import type { RequestHandler } from "express";

export const PROTECTED_PREFIXES = [
  "/api/",
  "/projects/",
  "/uploads/",
  "/cloned-voices/",
  "/public/",
  "/voice-previews/",
  "/audio/",
  "/promo/",
  "/notifications/",
  "/support/",
  "/stickers/",
] as const;

export function normalizeRequestPath(rawPath: string): string {
  return String(rawPath || "")
    .replace(/\/+/g, "/")
    .toLowerCase();
}

export function isProtectedPath(rawPath: string): boolean {
  const normalized = normalizeRequestPath(rawPath);
  return PROTECTED_PREFIXES.some((prefix) => {
    const bare = prefix.slice(0, -1);
    return normalized === bare || normalized.startsWith(prefix);
  });
}

export function isValidSessionToken(provided: unknown, expected: Buffer | null): boolean {
  if (!expected) return true;
  if (typeof provided !== "string" || !provided) return false;
  const candidate = Buffer.from(provided, "utf8");
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

export function createHttpAuthMiddleware(sessionToken: string): RequestHandler {
  const trimmed = sessionToken.trim();
  const expected = trimmed ? Buffer.from(trimmed, "utf8") : null;

  return (req, res, next) => {
    if (!expected) {
      next();
      return;
    }
    const normalized = normalizeRequestPath(req.path);
    if (
      (req.method === "GET" && normalized === "/api/auth/callback") ||
      !isProtectedPath(normalized) ||
      isValidSessionToken(req.headers["x-catcut-session"], expected)
    ) {
      next();
      return;
    }
    res.status(403).json({ error: "Forbidden" });
  };
}
