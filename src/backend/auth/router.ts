import crypto from "node:crypto";
import path from "node:path";
import express, { type RequestHandler, type Router } from "express";
import { errorMessage, scrubSecret } from "../core/errors";
import type { BackendPaths } from "../core/paths";
import { isAllowedServiceUrl, type SettingsService } from "../core/settings";
import type { SecretStore } from "../platform/adapters";

export interface AuthRouterDeps {
  paths: BackendPaths;
  settings: Pick<SettingsService, "getExternalEndpoints">;
  secretStore: SecretStore;
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  timeoutMs?: number;
}

interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  provider: "google";
  lastSignInAt: string;
}

interface StoredAuthSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  user: AuthUser;
}

interface PendingOAuthFlow {
  codeVerifier: string;
  redirectTo: string;
  createdAt: number;
}

const FLOW_TTL_MS = 600_000;
const DEFAULT_AUTH_TIMEOUT_MS = 8_000;
const LOOPBACK_HOST_RE = /^(127\.0\.0\.1|localhost|\[::1\])(?::(\d{1,5}))?$/i;

function toBase64Url(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function generatePkcePair(): { verifier: string; challenge: string } {
  const verifier = toBase64Url(crypto.randomBytes(32));
  const challenge = toBase64Url(crypto.createHash("sha256").update(verifier).digest());
  return { verifier, challenge };
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderAuthResultHtml(opts: { ok: boolean; title: string; subtitle: string }): string {
  const accent = opts.ok ? "#00c8ff" : "#f43f5e";
  const icon = opts.ok ? "\u2713" : "!";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>CatCut Sign In</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #121215; color: #f4f4f5; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    .card { width: 100%; max-width: 400px; background: #1b1b1e; border: 1px solid rgba(255,255,255,0.08); border-radius: 16px; padding: 32px 28px; text-align: center; box-shadow: 0 20px 50px rgba(0,0,0,0.6); }
    .icon { width: 48px; height: 48px; border-radius: 50%; margin: 0 auto 18px; display: flex; align-items: center; justify-content: center; font-size: 22px; font-weight: 700; color: #121215; background: ${accent}; }
    h1 { font-size: 18px; font-weight: 600; margin-bottom: 8px; }
    p { font-size: 13px; color: #a1a1aa; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">${icon}</div>
    <h1>${escapeHtml(opts.title)}</h1>
    <p>${escapeHtml(opts.subtitle)}</p>
  </div>
  ${opts.ok ? "<script>setTimeout(() => { try { window.close(); } catch {} }, 1800);</script>" : ""}
</body>
</html>`;
}

function normalizeUser(raw: Record<string, unknown>, nowMs: number): AuthUser {
  const meta =
    raw.user_metadata && typeof raw.user_metadata === "object"
      ? (raw.user_metadata as Record<string, unknown>)
      : {};
  const email = String(raw.email || meta.email || "").trim();
  const fullName =
    String(meta.full_name || meta.name || meta.preferred_username || "").trim() ||
    (email ? email.split("@")[0] || "CatCut User" : "CatCut User");
  const avatarUrl = String(meta.avatar_url || meta.picture || "").trim() || undefined;
  return {
    id: String(raw.id || ""),
    email,
    fullName,
    ...(avatarUrl ? { avatarUrl } : {}),
    provider: "google",
    lastSignInAt: String(raw.last_sign_in_at || new Date(nowMs).toISOString()),
  };
}

function parseLoopbackHost(rawHost: unknown): string | null {
  if (typeof rawHost !== "string") return null;
  const trimmed = rawHost.trim();
  const match = LOOPBACK_HOST_RE.exec(trimmed);
  if (!match) return null;
  if (match[2]) {
    const port = Number.parseInt(match[2], 10);
    if (!Number.isInteger(port) || port < 1 || port > 65_535) return null;
  }
  const hostname = match[1]!.toLowerCase() === "localhost" ? "127.0.0.1" : match[1]!;
  return match[2] ? `${hostname}:${match[2]}` : hostname;
}

function asyncHandler(fn: RequestHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function createAuthRouter(deps: AuthRouterDeps): Router {
  const router = express.Router();
  const fetchFn = deps.fetch ?? globalThis.fetch;
  const now = deps.now ?? Date.now;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_AUTH_TIMEOUT_MS;
  const jsonParser = express.json({ limit: "1mb" });
  const flows = new Map<string, PendingOAuthFlow>();

  const sessionPath = () => path.join(deps.paths.appDataDir, "auth_session.json");

  const getSupabaseConfig = (): { url: string; anonKey: string } | null => {
    const { supabaseUrl, supabaseAnonKey } = deps.settings.getExternalEndpoints();
    if (!supabaseUrl || !supabaseAnonKey || !isAllowedServiceUrl(supabaseUrl)) return null;
    return { url: supabaseUrl, anonKey: supabaseAnonKey };
  };

  const pruneFlows = () => {
    const currentMs = now();
    for (const [state, flow] of flows.entries()) {
      if (currentMs - flow.createdAt > FLOW_TTL_MS) {
        flows.delete(state);
      }
    }
  };

  const readSession = async (): Promise<StoredAuthSession | null> => {
    const session = await deps.secretStore.readJsonAsync<StoredAuthSession>(sessionPath());
    if (!session || typeof session.accessToken !== "string" || !session.accessToken || !session.user?.id) {
      return null;
    }
    return session;
  };

  const refreshIfNeeded = async (
    session: StoredAuthSession,
    config: { url: string; anonKey: string },
  ): Promise<StoredAuthSession | null> => {
    const nowSec = Math.floor(now() / 1_000);
    const isExpired = Boolean(session.expiresAt && session.expiresAt <= nowSec);
    if (session.expiresAt && session.expiresAt - nowSec > 120) return session;
    if (!session.refreshToken) return isExpired ? null : session;
    try {
      const response = await fetchFn(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: config.anonKey },
        body: JSON.stringify({ refresh_token: session.refreshToken }),
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "error",
      });
      if (!response.ok) {
        if (response.status === 400 || response.status === 401) {
          deps.secretStore.remove(sessionPath());
          return null;
        }
        return isExpired ? null : session;
      }
      const payload = (await response.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_at?: number;
        expires_in?: number;
        user?: Record<string, unknown>;
      };
      if (!payload?.access_token || !payload?.user) return isExpired ? null : session;
      const updated: StoredAuthSession = {
        accessToken: payload.access_token,
        refreshToken: payload.refresh_token || session.refreshToken,
        expiresAt: payload.expires_at || nowSec + Number(payload.expires_in || 3_600),
        user: normalizeUser(payload.user, now()),
      };
      const persisted = await deps.secretStore.writeJsonAsync(sessionPath(), updated);
      if (!persisted) return isExpired ? null : session;
      return updated;
    } catch {
      return isExpired ? null : session;
    }
  };

  router.get(
    "/api/auth/session",
    asyncHandler(async (_req, res) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      const config = getSupabaseConfig();
      if (!config) {
        res.json({ configured: false, authenticated: false, user: null });
        return;
      }
      const stored = await readSession();
      if (!stored) {
        res.json({ configured: true, authenticated: false, user: null });
        return;
      }
      const active = await refreshIfNeeded(stored, config);
      if (!active) {
        res.json({ configured: true, authenticated: false, user: null });
        return;
      }
      res.json({ configured: true, authenticated: true, user: active.user });
    }),
  );

  router.post(
    "/api/auth/google/start",
    jsonParser,
    asyncHandler((req, res) => {
      const config = getSupabaseConfig();
      if (!config) {
        res.status(200).json({
          ok: false,
          configured: false,
          error: "Supabase Auth is not configured yet. Add SUPABASE_URL and SUPABASE_ANON_KEY to your .env file.",
        });
        return;
      }
      const host = parseLoopbackHost(req.headers.host);
      if (!host) {
        res.status(400).json({ ok: false, error: "Invalid callback host origin" });
        return;
      }
      pruneFlows();
      const { verifier, challenge } = generatePkcePair();
      const state = toBase64Url(crypto.randomBytes(16));
      const redirectTo = `http://${host}/api/auth/callback?flow_state=${encodeURIComponent(state)}`;
      flows.set(state, { codeVerifier: verifier, redirectTo, createdAt: now() });
      const params = new URLSearchParams({
        provider: "google",
        redirect_to: redirectTo,
        code_challenge: challenge,
        code_challenge_method: "S256",
        prompt: "select_account",
      });
      res.json({
        ok: true,
        configured: true,
        authUrl: `${config.url}/auth/v1/authorize?${params.toString()}`,
        state,
      });
    }),
  );

  router.get(
    "/api/auth/callback",
    asyncHandler(async (req, res) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.setHeader("Referrer-Policy", "no-referrer");
      if (!parseLoopbackHost(req.headers.host)) {
        res.status(403).send(
          renderAuthResultHtml({
            ok: false,
            title: "Invalid origin",
            subtitle: "OAuth callback must target the local CatCut loopback server.",
          }),
        );
        return;
      }

      const config = getSupabaseConfig();
      const oauthError = String(req.query.error_description || req.query.error || "").trim();
      if (oauthError) {
        res.status(400).send(
          renderAuthResultHtml({ ok: false, title: "Sign in cancelled", subtitle: oauthError }),
        );
        return;
      }

      pruneFlows();
      const code = String(req.query.code || "").trim();
      const flowState = String(req.query.flow_state || "").trim();
      const flow = flowState ? flows.get(flowState) : undefined;
      if (!config || !code || !flow) {
        res.status(400).send(
          renderAuthResultHtml({
            ok: false,
            title: "Sign in link expired",
            subtitle: "Please return to CatCut and try signing in with Google again.",
          }),
        );
        return;
      }
      flows.delete(flowState);

      let accessTokenToScrub = "";
      let refreshTokenToScrub = "";
      try {
        const response = await fetchFn(`${config.url}/auth/v1/token?grant_type=pkce`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: config.anonKey },
          body: JSON.stringify({ auth_code: code, code_verifier: flow.codeVerifier }),
          signal: AbortSignal.timeout(timeoutMs),
          redirect: "error",
        });
        const payload = (await response.json().catch(() => ({}))) as {
          access_token?: string;
          refresh_token?: string;
          expires_at?: number;
          expires_in?: number;
          user?: Record<string, unknown>;
          error_description?: string;
          msg?: string;
          error?: string;
        };
        accessTokenToScrub = payload?.access_token ?? "";
        refreshTokenToScrub = payload?.refresh_token ?? "";
        if (!response.ok || !payload?.access_token || !payload?.user) {
          const msg = scrubSecret(
            String(payload?.error_description || payload?.msg || payload?.error || "Failed to complete Google sign-in."),
            config.anonKey,
            code,
            flow.codeVerifier,
            accessTokenToScrub,
            refreshTokenToScrub,
          );
          res.status(400).send(renderAuthResultHtml({ ok: false, title: "Could not sign in", subtitle: msg }));
          return;
        }

        const session: StoredAuthSession = {
          accessToken: payload.access_token,
          refreshToken: payload.refresh_token || "",
          expiresAt: payload.expires_at || Math.floor(now() / 1_000) + Number(payload.expires_in || 3_600),
          user: normalizeUser(payload.user, now()),
        };
        const persisted = await deps.secretStore.writeJsonAsync(sessionPath(), session);
        if (!persisted) {
          res.status(500).send(
            renderAuthResultHtml({
              ok: false,
              title: "Secure storage unavailable",
              subtitle: "CatCut could not securely store your sign-in session.",
            }),
          );
          return;
        }
        res.status(200).send(
          renderAuthResultHtml({
            ok: true,
            title: `Welcome to CatCut, ${session.user.fullName}!`,
            subtitle: "You are now signed in. You can close this browser tab and return to CatCut.",
          }),
        );
      } catch (err) {
        const msg = scrubSecret(
          errorMessage(err, "Please check your internet connection and try again."),
          config.anonKey,
          code,
          flow.codeVerifier,
          accessTokenToScrub,
          refreshTokenToScrub,
        );
        res.status(500).send(renderAuthResultHtml({ ok: false, title: "Connection error", subtitle: msg }));
      }
    }),
  );

  router.post(
    "/api/auth/signout",
    jsonParser,
    asyncHandler(async (_req, res) => {
      const config = getSupabaseConfig();
      const stored = await readSession();
      deps.secretStore.remove(sessionPath());
      if (config && stored?.accessToken) {
        try {
          await fetchFn(`${config.url}/auth/v1/logout`, {
            method: "POST",
            headers: { apikey: config.anonKey, Authorization: `Bearer ${stored.accessToken}` },
            signal: AbortSignal.timeout(timeoutMs),
            redirect: "error",
          });
        } catch {
          // Ignore remote logout errors after local session removal.
        }
      }
      res.json({ ok: true });
    }),
  );

  return router;
}
