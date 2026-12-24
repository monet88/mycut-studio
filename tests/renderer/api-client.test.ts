import { describe, expect, it, vi } from "vitest";
import {
  AppFavoritesSaveResponseSchema,
  AppFavoritesSchema,
  AuthGoogleStartResponseSchema,
  AuthSessionResponseSchema,
  AuthSignOutResponseSchema,
  AutoCaptionsProgressResponseSchema,
  ClonedVoiceSchema,
  ClonedVoicesResponseSchema,
  DiagnosticInfoResponseSchema,
  ExportCaptionsRequestSchema,
  ExportCaptionsResponseSchema,
  ExportCheckUniqueNameResponseSchema,
  FeedbackRequestSchema,
  FeedbackResponseSchema,
  FontFavoritesSaveResponseSchema,
  FontFavoritesSchema,
  FootageCutJobEventSchema,
  FootageProjectDetailSchema,
  FootageProjectSummarySchema,
  FootageProjectsResponseSchema,
  FootageSearchRequestSchema,
  FootageSearchResponseSchema,
  ProjectCacheInfoResponseSchema,
  ProjectClearCacheResponseSchema,
  ProjectDeleteResponseSchema,
  ProjectDuplicateResponseSchema,
  ProjectTouchOpenResponseSchema,
  R2CacheStatusResponseSchema,
  R2CatalogResponseSchema,
  R2CommunityResponseSchema,
  R2LegalResponseSchema,
  R2NotificationsReadRequestSchema,
  R2NotificationsReadResponseSchema,
  R2NotificationsResponseSchema,
  R2PrefetchRequestSchema,
  R2PrefetchResponseSchema,
  R2PromoResponseSchema,
  R2SupportResponseSchema,
  ReverseProgressResponseSchema,
  SettingsResetResponseSchema,
  SettingsSaveRequestSchema,
  SettingsSaveResponseSchema,
  SystemCacheInfoResponseSchema,
  SystemClearCacheResponseSchema,
  TtsVoicesResponseSchema,
  VerifyModelsRequestSchema,
  VerifyModelsResponseSchema,
  VoiceDraftStateSchema,
  VoiceEngineSchema,
  VoiceGenerateRequestSchema,
  VoiceGenerateResponseSchema,
  VoiceHistoryResponseSchema,
  VoiceModelStatusResponseSchema,
  VoicePreviewPoolsResponseSchema,
  VoicePreviewScriptResponseSchema,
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

  it("parses Phase 4 system, favorites, R2, voice, footage, and action modal schemas with unknown keys preserved", () => {
    expect(
      SystemCacheInfoResponseSchema.parse({
        totalBytes: 4096,
        formattedSize: "4.0 KB",
        projectCount: 1,
        projects: [{ id: "cc_1", name: "Demo", folderName: "Demo", bytes: 2048, formattedSize: "2.0 KB" }],
        appCache: { bytes: 2048, formattedSize: "2.0 KB" },
        extra: "keep",
      }),
    ).toMatchObject({ totalBytes: 4096, extra: "keep" });
    expect(
      SystemClearCacheResponseSchema.parse({ success: true, freedBytes: 1024, freedFormatted: "1.0 KB" })
        .freedBytes,
    ).toBe(1024);
    expect(
      SettingsResetResponseSchema.parse({ success: true, config: { language: "en", futureKey: 1 } }).config,
    ).toMatchObject({ language: "en", futureKey: 1 });
    expect(() => SettingsResetResponseSchema.parse({ success: true, settings: { language: "en" } })).toThrow();
    expect(
      DiagnosticInfoResponseSchema.parse({
        cpu: { model: "Ryzen", cores: 8, speedMhz: 3600 },
        ram: { totalMb: 16384, freeMb: 8192, usedPercent: 50 },
        process: { rssMb: 120, heapUsedMb: 50, heapTotalMb: 80, externalMb: 10, nodeVersion: "v22", platform: "win32", arch: "x64" },
        encoder: { name: "libx264", isGpu: false },
      }).encoder.name,
    ).toBe("libx264");
    expect(VerifyModelsRequestSchema.parse({ apiKey: "sk-test", provider: "gemini" }).provider).toBe("gemini");
    expect(VerifyModelsResponseSchema.parse({ success: true, models: [{ id: "gemini-2.5-flash", name: "Gemini" }] }).success).toBe(true);
    expect(VerifyModelsResponseSchema.parse({ success: false, error: "Invalid key" })).toEqual({
      success: false,
      error: "Invalid key",
    });
    expect(VerifyModelsResponseSchema.parse({ error: "API Key is required" })).toEqual({
      error: "API Key is required",
    });

    expect(
      AppFavoritesSchema.parse({ effects: ["blur"], transitions: ["fade"], voices: null, extraFav: true }),
    ).toMatchObject({ voices: null, extraFav: true });
    expect(
      AppFavoritesSaveResponseSchema.parse({ success: true, favorites: { voices: ["v1"] } }).favorites.voices,
    ).toEqual(["v1"]);
    expect(FontFavoritesSchema.parse({ favorites: ["Inter"] }).favorites).toEqual(["Inter"]);
    expect(FontFavoritesSaveResponseSchema.parse({ success: true, favorites: ["Inter"] }).success).toBe(true);
    expect(
      R2CatalogResponseSchema.parse({ source: "fallback", updatedAt: null, music: [], sfx: [] }).source,
    ).toBe("fallback");
    expect(
      R2CatalogResponseSchema.parse({ source: "disk-cache", updatedAt: "2026-01-01", categories: [], items: [] }).items,
    ).toEqual([]);
    expect(R2CatalogResponseSchema.parse({ source: "r2", updatedAt: null, voices: [] }).voices).toEqual([]);
    expect(R2CacheStatusResponseSchema.parse({ audio: ["audio/music/a.mp3"], stickers: [] }).audio).toHaveLength(1);
    expect(R2PrefetchRequestSchema.parse({ relPath: "audio/music/a.mp3" }).relPath).toBe("audio/music/a.mp3");
    expect(
      R2PrefetchResponseSchema.parse({ ok: true, cached: true, fromRemote: false, relPath: "audio/music/a.mp3", url: "/public/audio/music/a.mp3" }).ok,
    ).toBe(true);
    expect(R2PrefetchResponseSchema.parse({ ok: false, error: "Asset not available on R2 or offline" }).ok).toBe(false);

    expect(VoiceEngineSchema.parse({ id: "edge_tts", name: "Edge Neural TTS", enabled: true }).id).toBe("edge_tts");
    expect(
      VoiceModelStatusResponseSchema.parse({
        models: { vieneu: { id: "vieneu", name: "VieNeu TTS", state: "idle", progress: 0, downloaded: false } },
        modelsList: [{ id: "vieneu", name: "VieNeu TTS", state: "idle", progress: 0, downloaded: false }],
        edgeVoiceCount: 41,
      }).edgeVoiceCount,
    ).toBe(41);
    expect(VoiceDraftStateSchema.parse({ success: true, state: { text: "hello" } }).success).toBe(true);
    expect(VoiceDraftStateSchema.parse({ success: true, state: null }).state).toBeNull();
    expect(VoiceHistoryResponseSchema.parse({ success: true, history: [{ id: "hist_1", durationSec: 3 }] }).history).toHaveLength(1);
    expect(ClonedVoiceSchema.parse({ id: "clone_1", name: "Minh", engineId: "vieneu" }).id).toBe("clone_1");
    expect(ClonedVoicesResponseSchema.parse({ voices: [{ id: "clone_1", name: "Minh" }] }).voices).toHaveLength(1);
    expect(TtsVoicesResponseSchema.parse({ voices: [{ id: "v1", label: "Rachel" }], isPreset: true }).isPreset).toBe(true);
    expect(VoiceGenerateRequestSchema.parse({ text: "Hi", engine: "edge_tts" }).text).toBe("Hi");
    expect(VoiceGenerateResponseSchema.parse({ success: true, audioUrl: "/api/voice-studio/audio/a.mp3", duration: 2 }).success).toBe(true);
    expect(VoiceGenerateResponseSchema.parse({ success: false, error: "failed" }).success).toBe(false);
    expect(VoicePreviewScriptResponseSchema.parse({ text: "Sample", poolSize: 5 }).poolSize).toBe(5);
    expect(VoicePreviewPoolsResponseSchema.parse({ pools: { en: { NARRATION: ["Sample"] } } }).pools.en?.NARRATION).toEqual(["Sample"]);

    expect(FootageProjectSummarySchema.parse({ id: "fp_1", name: "Clipper", clipCount: 2, cutsCount: 2 }).id).toBe("fp_1");
    expect(FootageProjectsResponseSchema.parse({ success: true, projects: [{ id: "fp_1", name: "Clipper" }] }).projects).toHaveLength(1);
    expect(FootageProjectDetailSchema.parse({ id: "fp_1", searchHistory: [], videos: [], cuts: [], extractedKeywords: [] }).id).toBe("fp_1");
    expect(FootageSearchRequestSchema.parse({ keyword: "mountains", limit: 12 }).keyword).toBe("mountains");
    expect(
      FootageSearchResponseSchema.parse({
        success: true,
        results: [
          { id: "vid_1", videoId: "abc", title: "Peak", publishedAt: 1735000000 },
          { id: "vid_2", videoId: "def", title: "Valley", publishedAt: "2 days ago" },
          { id: "vid_3", videoId: "ghi", title: "Coast", publishedAt: null },
        ],
      }).results,
    ).toHaveLength(3);
    expect(FootageCutJobEventSchema.parse({ type: "initial", jobs: [{ id: "job_1", status: "queued", progress: 0 }] }).type).toBe("initial");
    expect(FootageCutJobEventSchema.parse({ type: "update", job: { id: "job_1", status: "completed", progress: 100 } }).type).toBe("update");

    expect(ExportCheckUniqueNameResponseSchema.parse({ exists: true, suggestedName: "0815(1)", fullPath: "C:/out/0815(1).mp4" }).suggestedName).toBe("0815(1)");
    expect(ExportCaptionsRequestSchema.parse({ format: "srt", content: "1\n00:00:00,000 --> 00:00:01,000\nHi" }).format).toBe("srt");
    expect(ExportCaptionsResponseSchema.parse({ success: true, savedPath: "C:/out/a.srt", fileName: "a.srt" }).fileName).toBe("a.srt");
    expect(ReverseProgressResponseSchema.parse({ progress: 42, stage: "reversing" }).progress).toBe(42);
    expect(
      AutoCaptionsProgressResponseSchema.parse({ success: true, active: true, phase: "transcribing", progress: 50, message: "Working" }).phase,
    ).toBe("transcribing");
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

  it("handles Phase 4 apiClient quirks (settings/reset config, unwrapped favorites, r2/prefetch ok:false on 200/400/404, 503 contract) and media/voice/footage wrappers", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/settings/reset") {
        return jsonResponse({ success: true, config: { language: "en" } });
      }
      if (url === "/api/favorites") {
        if (init?.method === "POST") {
          return jsonResponse({ success: true, favorites: { effects: ["blur"], voices: ["v1"] } });
        }
        return jsonResponse({ effects: ["blur"], transitions: ["fade"], voices: null });
      }
      if (url === "/api/r2/prefetch") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { relPath?: string };
        if (body.relPath === "ok-false-200") {
          return jsonResponse({ ok: false, error: "Offline 200" }, 200);
        }
        if (body.relPath === "invalid-400") {
          return jsonResponse({ ok: false, error: "Invalid R2 asset path" }, 400);
        }
        if (body.relPath === "missing-404") {
          return jsonResponse({ ok: false, error: "Asset not available on R2 or offline" }, 404);
        }
        return jsonResponse({ ok: true, cached: true, fromRemote: true, relPath: body.relPath, url: `/public/${body.relPath}` });
      }
      if (url === "/api/export-still-frame") {
        return jsonResponse({ success: true, filePath: "C:/out/f.png", fileName: "f.png", projectUrl: null, asset: null });
      }
      if (url === "/api/media/reveal-in-folder") {
        return jsonResponse({ success: true, path: "C:/out/f.png" });
      }
      if (url === "/api/media/check-file-exists") {
        return jsonResponse({ exists: true, path: "C:/out/f.png" });
      }
      if (url.startsWith("/api/projects/cc_1%20a/upload-stream")) {
        const headers = new Headers(init?.headers);
        expect(headers.get("x-file-name")).toBe(encodeURIComponent("clip 1.mp4"));
        expect(headers.get("x-file-type")).toBe("video");
        return jsonResponse({ success: true, asset: { id: "a1" }, mediaAssets: [{ id: "a1" }] });
      }
      if (url === "/api/projects/cc_1%20a/delete-asset" && init?.method === "DELETE") {
        return jsonResponse({ success: true });
      }
      if (url === "/api/cloned-voices/preview-pools") {
        return jsonResponse({ pools: { en: { NARRATION: ["Hello"] } } });
      }
      if (url.startsWith("/api/cloned-voices/preview-script?")) {
        return jsonResponse({ text: "Hello", poolSize: 1 });
      }
      if (url === "/api/video/reverse/progress/rev%2F1") {
        return jsonResponse({ progress: 25, stage: "reversing" });
      }
      if (url === "/api/auto-captions/progress") {
        return jsonResponse({ success: true, active: false, phase: "idle", progress: 0, message: "" });
      }
      if (url === "/api/voice-studio/generate") {
        return jsonResponse({ error: "Legacy backend load is forbidden (CATCUT_FORBID_LEGACY_LOAD=1)." }, 503);
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    const client = createApiClient(fetchMock);

    expect((await client.resetSettings()).config.language).toBe("en");
    expect((await client.getFavorites()).voices).toBeNull();
    expect((await client.saveFavorites({ effects: ["blur"], voices: ["v1"] })).favorites.voices).toEqual(["v1"]);

    expect(await client.r2Prefetch({ relPath: "ok-false-200" })).toEqual({ ok: false, error: "Offline 200" });
    expect(await client.r2Prefetch({ relPath: "invalid-400" })).toEqual({ ok: false, error: "Invalid R2 asset path" });
    expect(await client.r2Prefetch({ relPath: "missing-404" })).toEqual({
      ok: false,
      error: "Asset not available on R2 or offline",
    });
    expect(await client.r2Prefetch({ relPath: "audio/music/a.mp3" })).toMatchObject({ ok: true, cached: true });

    expect((await client.exportStillFrame({ base64: "data:image/png;base64,AA==", fileName: "f.png" })).fileName).toBe("f.png");
    expect((await client.revealInFolder({ filePath: "C:/out/f.png" })).success).toBe(true);
    expect((await client.checkFileExists({ filePath: "C:/out/f.png" })).exists).toBe(true);
    expect(
      (await client.uploadProjectStream("cc_1 a", new Uint8Array([1, 2]), { fileName: "clip 1.mp4", type: "video" })).success,
    ).toBe(true);
    expect((await client.deleteProjectAsset("cc_1 a", { assetId: "a1" })).success).toBe(true);
    expect((await client.getPreviewPools()).pools.en?.NARRATION).toEqual(["Hello"]);
    expect((await client.getPreviewScript({ language: "English (US)", exclude: "Old" })).text).toBe("Hello");
    expect((await client.getReverseProgress("rev/1")).progress).toBe(25);
    expect((await client.getAutoCaptionsProgress()).phase).toBe("idle");

    await expect(client.generateVoice({ text: "Hi" })).rejects.toMatchObject({
      name: "ApiClientError",
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      error: "Legacy backend load is forbidden (CATCUT_FORBID_LEGACY_LOAD=1).",
    });
  });

  it("encodes uploadProjectStream projectName in query string, omits non-finite duration, and rejects header control chars", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://127.0.0.1");
      const headers = new Headers(init?.headers);
      expect(url.pathname).toBe("/api/projects/cc_1/upload-stream");
      expect(url.searchParams.get("projectName")).toBe("My Project Việt");
      expect(url.searchParams.get("isProxyEnabled")).toBe("true");
      expect(headers.has("x-project-name")).toBe(false);
      expect(headers.has("x-file-duration")).toBe(false);
      return jsonResponse({ success: true, asset: { id: "a2" }, mediaAssets: [{ id: "a2" }] });
    });

    const client = createApiClient(fetchMock);
    expect(
      (
        await client.uploadProjectStream("cc_1", new Uint8Array([1]), {
          fileName: "clip.mp4",
          projectName: "My Project Việt",
          isProxyEnabled: true,
          duration: Number.NaN,
          type: "video",
        })
      ).success,
    ).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await expect(
      client.uploadProjectStream("cc_1", new Uint8Array([1]), {
        fileName: "clip.mp4",
        type: "video\r\nX-Injected: 1",
      }),
    ).rejects.toMatchObject({ name: "ApiClientError", status: 0, code: "INVALID_HEADER" });

    await expect(
      client.uploadProjectStream("cc_1", new Uint8Array([1]), {
        fileName: "clip.mp4",
        source: "media\0tab",
      }),
    ).rejects.toMatchObject({ name: "ApiClientError", status: 0, code: "INVALID_HEADER" });

    await expect(
      client.uploadProjectStream("cc_1", new Uint8Array([1]), {
        fileName: "clip.mp4",
        resolution: "720p\x7f",
      }),
    ).rejects.toMatchObject({ name: "ApiClientError", status: 0, code: "INVALID_HEADER" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
