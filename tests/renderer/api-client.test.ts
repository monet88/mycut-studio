import { describe, expect, it, vi } from "vitest";
import {
  AuthGoogleStartResponseSchema,
  AuthSessionResponseSchema,
  AuthSignOutResponseSchema,
  FeedbackRequestSchema,
  FeedbackResponseSchema,
  ProjectCacheInfoResponseSchema,
  ProjectClearCacheResponseSchema,
  ProjectDeleteResponseSchema,
  ProjectDuplicateResponseSchema,
  ProjectTouchOpenResponseSchema,
  R2CommunityResponseSchema,
  R2LegalResponseSchema,
  R2NotificationsReadRequestSchema,
  R2NotificationsReadResponseSchema,
  R2NotificationsResponseSchema,
  R2PromoResponseSchema,
  R2SupportResponseSchema,
  SettingsSaveRequestSchema,
  SettingsSaveResponseSchema,
} from "../../src/shared/contracts/http/schemas";
import { apiClient, ApiClientError, createApiClient } from "../../src/renderer/src/api/client";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Dashboard HTTP Zod schemas", () => {
  it("parses auth session states and preserves unknown fields", () => {
    const unconfigured = AuthSessionResponseSchema.parse({
      configured: false,
      authenticated: false,
      user: null,
      extraMeta: "keep",
    });
    expect(unconfigured).toMatchObject({ configured: false, authenticated: false, user: null, extraMeta: "keep" });

    const signedIn = AuthSessionResponseSchema.parse({
      configured: true,
      authenticated: true,
      user: {
        id: "u1",
        email: "dev@example.com",
        fullName: "Dev User",
        avatarUrl: "https://example.com/a.png",
        provider: "google",
        lastSignInAt: "2026-12-23T00:00:00.000Z",
        customRole: "beta",
      },
    });
    expect(signedIn.authenticated).toBe(true);
    expect((signedIn.user as Record<string, unknown> | null)?.customRole).toBe("beta");
  });

  it("parses google auth start ok and error unions (with and without configured)", () => {
    const started = AuthGoogleStartResponseSchema.parse({
      ok: true,
      configured: true,
      authUrl: "https://auth.example.com/start",
      state: "abc",
      extra: 1,
    });
    expect(started.ok).toBe(true);

    const unconfigured = AuthGoogleStartResponseSchema.parse({
      ok: false,
      configured: false,
      error: "Supabase Auth is not configured yet.",
    });
    expect(unconfigured.ok).toBe(false);

    const badHost = AuthGoogleStartResponseSchema.parse({
      ok: false,
      error: "Invalid callback host origin",
    });
    expect(badHost.ok).toBe(false);

    expect(AuthSignOutResponseSchema.parse({ ok: true, extra: true }).ok).toBe(true);
  });

  it("parses settings save, feedback, R2 catalog, and project management schemas", () => {
    expect(
      SettingsSaveRequestSchema.parse({ language: "vi", model: "gemini-2.5-flash", extraPref: 1 }),
    ).toMatchObject({ language: "vi", model: "gemini-2.5-flash", extraPref: 1 });
    expect(
      SettingsSaveRequestSchema.parse({
        aiKeys: [{ id: "k1", key: "sk-test", provider: "gemini" }],
        ttsSettings: {
          providers: [{ id: "p1", apiKey: "tts-key", savedApiKey: "tts-key", clearApiKey: false }],
        },
      }),
    ).toMatchObject({
      aiKeys: [{ id: "k1", key: "sk-test", provider: "gemini" }],
      ttsSettings: {
        providers: [{ id: "p1", name: "", apiKey: "tts-key", savedApiKey: "tts-key", clearApiKey: false }],
      },
    });
    expect(
      SettingsSaveResponseSchema.parse({
        success: true,
        settings: { language: "vi", futureField: "kept" },
      }).settings.language,
    ).toBe("vi");

    expect(FeedbackRequestSchema.parse({ type: "feature", description: "Need shortcuts" }).type).toBe("feature");
    expect(FeedbackResponseSchema.parse({ ok: true, delivery: "local" }).ok).toBe(true);
    expect(FeedbackResponseSchema.parse({ ok: false, error: "Description is required." }).ok).toBe(false);

    expect(
      R2NotificationsResponseSchema.parse({
        source: "cache",
        updatedAt: null,
        items: [{ id: "n1" }],
        readIds: ["n0"],
        extra: "kept",
      }),
    ).toMatchObject({ source: "cache", updatedAt: null, readIds: ["n0"], extra: "kept" });
    expect(R2NotificationsReadRequestSchema.parse({ ids: ["n1"] }).ids).toEqual(["n1"]);
    expect(R2NotificationsReadResponseSchema.parse({ ok: true, readIds: ["n1"] }).readIds).toEqual(["n1"]);
    expect(R2CommunityResponseSchema.parse({ source: "fallback", updatedAt: null, links: [] }).links).toEqual([]);
    expect(R2LegalResponseSchema.parse({ source: "r2", updatedAt: "2026-01-01", en: {}, vi: null }).vi).toBeNull();
    expect(
      R2SupportResponseSchema.parse({
        source: "fallback",
        updatedAt: null,
        enabled: true,
        buttonLabel: "Support",
        buttonLabelVi: "Ủng hộ",
        title: "Support CatCut",
        titleVi: "Ủng hộ CatCut",
        message: "Thanks",
        messageVi: "Cảm ơn",
        vietqr: null,
        international: null,
        machineCode: "ABC123",
      }).machineCode,
    ).toBe("ABC123");
    expect(
      R2PromoResponseSchema.parse({
        source: "fallback",
        enabled: false,
        title: "",
        subtitle: "",
        badge: "",
        imageUrl: "",
        linkUrl: "",
        updatedAt: null,
      }).enabled,
    ).toBe(false);

    expect(ProjectDeleteResponseSchema.parse({ success: true }).success).toBe(true);
    expect(
      ProjectDuplicateResponseSchema.parse({
        success: true,
        project: { id: "cc_2", name: "Demo (Copy)" },
      }).project.id,
    ).toBe("cc_2");
    expect(
      ProjectTouchOpenResponseSchema.parse({
        success: true,
        lastOpenedAt: "2026-12-23T01:02:03.000Z",
      }).lastOpenedAt,
    ).toBe("2026-12-23T01:02:03.000Z");
    expect(
      ProjectCacheInfoResponseSchema.parse({ bytes: 2048, formattedSize: "2.0 KB" }).formattedSize,
    ).toBe("2.0 KB");
    expect(
      ProjectClearCacheResponseSchema.parse({
        success: true,
        freedBytes: 1024,
        freedFormatted: "1.0 KB",
      }).freedBytes,
    ).toBe(1024);
  });
});

describe("Typed same-origin HTTP client", () => {
  it("calls relative same-origin routes without injecting session tokens and preserves unknown keys", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse({
        projects: [{ id: "cc_1", name: "1223", futureProjectKey: "preserve-me" }],
        extraTopLevel: true,
      }),
    );
    const client = createApiClient(fetchMock);
    const result = await client.listProjects();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("/api/projects");
    const headers = new Headers(init?.headers);
    expect(headers.has("x-catcut-session")).toBe(false);
    expect((result as Record<string, unknown>).extraTopLevel).toBe(true);
    expect((result.projects[0] as Record<string, unknown>).futureProjectKey).toBe("preserve-me");
  });

  it("handles { ok: false } HTTP 200 auth start payload and all Dashboard endpoints cleanly", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/auth/google/start") {
        return jsonResponse({
          ok: false,
          configured: false,
          error: "Supabase Auth is not configured yet.",
        });
      }
      if (url === "/api/projects/import-zip") {
        const headers = new Headers(init?.headers);
        expect(headers.get("content-type")).toBe("application/zip");
        expect(headers.get("x-project-name")).toBe(encodeURIComponent("Dự án Tết"));
        expect(headers.get("x-file-name")).toBe(encodeURIComponent("tet clip.zip"));
        expect(init?.body).toBeInstanceOf(Uint8Array);
        return jsonResponse({
          success: true,
          projectId: "cc_zip",
          projectName: "Dự án Tết",
          project: { id: "cc_zip", name: "Dự án Tết" },
          totalClips: 2,
          importedMediaCount: 1,
        });
      }
      if (url === "/api/r2/notifications/read") {
        return jsonResponse({ ok: true, readIds: ["n1"] });
      }
      if (url === "/api/projects/cc_1/cache-info") {
        return jsonResponse({ bytes: 512, formattedSize: "512 B" });
      }
      if (url === "/api/projects/cc_1/clear-cache") {
        return jsonResponse({ success: true, freedBytes: 512, freedFormatted: "512 B" });
      }
      if (url === "/api/projects/cc_1/duplicate") {
        return jsonResponse({ success: true, project: { id: "cc_2", name: "Copy" } });
      }
      if (url === "/api/projects/cc_1/touch-open") {
        return jsonResponse({ success: true, lastOpenedAt: "2026-12-23T00:00:00.000Z" });
      }
      if (url === "/api/projects/cc_1" && init?.method === "DELETE") {
        return jsonResponse({ success: true });
      }
      if (url === "/api/update/manifest") {
        return jsonResponse({ version: "1.1.0", _source: "configured" });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    const client = createApiClient(fetchMock);

    const authStart = await client.startGoogleAuth();
    expect(authStart).toEqual({
      ok: false,
      configured: false,
      error: "Supabase Auth is not configured yet.",
    });

    const imported = await client.importProjectZip(new Uint8Array([1, 2, 3, 4]), {
      projectName: "Dự án Tết",
      fileName: "tet clip.zip",
    });
    expect(imported.projectId).toBe("cc_zip");

    expect((await client.markNotificationsRead({ ids: ["n1"] })).readIds).toEqual(["n1"]);
    expect((await client.getProjectCacheInfo("cc_1")).bytes).toBe(512);
    expect((await client.clearProjectCache("cc_1")).freedBytes).toBe(512);
    expect((await client.duplicateProject("cc_1")).project.id).toBe("cc_2");
    expect((await client.touchOpenProject("cc_1")).success).toBe(true);
    expect((await client.deleteProject("cc_1")).success).toBe(true);
    expect((await client.getUpdateManifest()).version).toBe("1.1.0");
  });

  it("normalizes network failures, non-JSON bodies, Zod failures, and 4xx/5xx error/message payloads", async () => {
    const networkClient = createApiClient(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(networkClient.listProjects()).rejects.toMatchObject({
      name: "ApiClientError",
      status: 0,
      code: "NETWORK_ERROR",
      error: "Failed to fetch",
    });

    const serverErrClient = createApiClient(async () => jsonResponse({ error: "Project not found" }, 404));
    await expect(serverErrClient.getProject("cc_missing")).rejects.toMatchObject({
      status: 404,
      error: "Project not found",
    });

    const messageErrClient = createApiClient(async () =>
      jsonResponse({ ok: false, message: "Update checks are disabled." }, 404),
    );
    await expect(messageErrClient.getUpdateManifest()).rejects.toMatchObject({
      status: 404,
      error: "Update checks are disabled.",
    });

    const plainTextErrClient = createApiClient(
      async () => new Response("Bad Gateway", { status: 502, headers: { "Content-Type": "text/plain" } }),
    );
    await expect(plainTextErrClient.listProjects()).rejects.toMatchObject({
      status: 502,
      error: "Bad Gateway",
    });

    const nonJsonOkClient = createApiClient(
      async () => new Response("<html>oops</html>", { status: 200, headers: { "Content-Type": "text/html" } }),
    );
    await expect(nonJsonOkClient.listProjects()).rejects.toMatchObject({
      status: 200,
      code: "INVALID_JSON",
    });

    const zodFailClient = createApiClient(async () => jsonResponse({ projects: "not-an-array" }));
    try {
      await zodFailClient.listProjects();
      expect.unreachable("Expected ApiClientError");
    } catch (err) {
      expect(err).toBeInstanceOf(ApiClientError);
      const apiErr = err as ApiClientError;
      expect(apiErr.status).toBe(200);
      expect(apiErr.code).toBe("INVALID_RESPONSE");
      expect(apiErr.issues?.length).toBeGreaterThan(0);
    }
  });

  it("preserves globalThis receiver when calling the exported apiClient singleton and allows write-only settings fields", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = function (this: unknown, input: RequestInfo | URL) {
      if (this !== globalThis) {
        throw new TypeError("Illegal invocation");
      }
      const url = String(input);
      if (url === "/api/settings") {
        return Promise.resolve(jsonResponse({ success: true, settings: { language: "vi" } }));
      }
      return Promise.resolve(jsonResponse({ projects: [] }));
    };

    try {
      expect((await apiClient.listProjects()).projects).toEqual([]);
      const saved = await apiClient.saveSettings({
        aiKeys: [{ id: "k1", key: "sk-test" }],
        ttsSettings: {
          providers: [{ id: "p1", apiKey: "tts-key", savedApiKey: "tts-key", clearApiKey: true }],
        },
      });
      expect(saved.success).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("classifies aborted requests with code ABORT_ERROR instead of NETWORK_ERROR", async () => {
    const controller = new AbortController();
    const abortClient = createApiClient(async (_input, init) => {
      controller.abort();
      if (init?.signal?.aborted) {
        throw new DOMException("The operation was aborted.", "AbortError");
      }
      throw new Error("Should have aborted");
    });

    await expect(abortClient.listProjects(controller.signal)).rejects.toMatchObject({
      name: "ApiClientError",
      status: 0,
      code: "ABORT_ERROR",
    });

    const abortedByErrorName = createApiClient(async () => {
      const err = new Error("Aborted by caller");
      err.name = "AbortError";
      throw err;
    });
    await expect(abortedByErrorName.listProjects()).rejects.toMatchObject({
      name: "ApiClientError",
      status: 0,
      code: "ABORT_ERROR",
      error: "Aborted by caller",
    });
  });
});
