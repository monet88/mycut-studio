import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type LegacyBackendHandle, startLegacyBackend } from "../helpers/legacy-backend-harness";

describe("Legacy backend HTTP auth & network isolation", () => {
  let backend: LegacyBackendHandle;

  beforeAll(async () => {
    backend = await startLegacyBackend();
  });

  afterAll(async () => {
    await backend?.stop();
  });

  it("rejects missing x-catcut-session with 403 { error: 'Forbidden' } on protected prefixes", async () => {
    const paths = ["/api/system/paths", "/api/settings", "/api/projects", "/projects/", "/public/"];
    for (const p of paths) {
      const res = await backend.fetchRaw(p);
      expect(res.status, `GET ${p} without token`).toBe(403);
      const body = (await res.json()) as { error?: unknown };
      expect(body).toEqual({ error: "Forbidden" });
      expect(typeof body.error).toBe("string");
    }
  });

  it("rejects wrong x-catcut-session with 403 { error: 'Forbidden' }", async () => {
    const res = await backend.fetchRaw("/api/system/paths", {
      headers: { "x-catcut-session": "wrong-token-value" },
    });
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error?: unknown };
    expect(body).toEqual({ error: "Forbidden" });
  });

  it("allows valid x-catcut-session on /api/system/paths, /api/settings, /api/projects, /api/tts/voices (3647), and /api/cloned-voices/preview-pools (12)", async () => {
    for (const p of ["/api/system/paths", "/api/settings", "/api/projects"]) {
      const res = await backend.fetchApi(p);
      expect(res.status, `GET ${p} with valid token`).toBe(200);
    }

    const voicesRes = await backend.fetchApi("/api/tts/voices");
    expect(voicesRes.status).toBe(200);
    const voicesJson = (await voicesRes.json()) as { voices: unknown[] };
    expect(voicesJson.voices).toHaveLength(3647);

    const poolsRes = await backend.fetchApi("/api/cloned-voices/preview-pools");
    expect(poolsRes.status).toBe(200);
    const poolsJson = (await poolsRes.json()) as { pools: Record<string, unknown> };
    expect(Object.keys(poolsJson.pools)).toHaveLength(12);
  });

  it("exempts GET /api/auth/callback without token (not 403)", async () => {
    const res = await backend.fetchRaw("/api/auth/callback");
    expect(res.status).not.toBe(403);
  });

  it("serves GET / without token with 200 and window.__CATCUT_BOOT_PREFS__", async () => {
    const res = await backend.fetchRaw("/");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("window.__CATCUT_BOOT_PREFS__");
  });

  it("preserves { error: string } shape on API errors", async () => {
    const res = await backend.fetchApi("/api/projects/non-existent-project-id-check");
    expect(res.status).toBeGreaterThanOrEqual(400);
    const body = (await res.json()) as { error?: unknown };
    expect(typeof body.error).toBe("string");
  });

  it("records zero non-loopback outbound network attempts during boot and probes", () => {
    expect(backend.getOutboundAttempts()).toEqual([]);
  });
});
