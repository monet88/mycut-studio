import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import legacyIpcSnapshot from "../snapshots/legacy-ipc-preload.snapshot.json";
import * as allContracts from "../../src/shared/contracts";
import {
  ALL_IPC_CHANNELS,
  ApiErrorSchema,
  AppCacheInfoSchema,
  AppInfoSchema,
  AppVersionSchema,
  BootPrefsSchema,
  CATCUT_IPC_CHANNELS,
  ClearAppCacheResultSchema,
  CURRENT_PROJECT_SCHEMA_VERSION,
  ExportCancelRequestSchema,
  ExportJobSchema,
  ExportOptionsSchema,
  ExportProgressSchema,
  ExportRequestSchema,
  ExportResponseSchema,
  ExportStillFrameRequestSchema,
  ExportStillFrameResponseSchema,
  FOX_IPC_CHANNELS,
  getProjectSchemaVersion,
  HotUpdateResultSchema,
  IPC_CHANNEL_CONTRACTS,
  isSafeFileName,
  isSafeZipEntryPath,
  isValidProjectId,
  LEGACY_PROJECT_SCHEMA_VERSION,
  MAIN_IPC_HANDLE_CHANNELS,
  MAIN_IPC_ON_CHANNELS,
  MAIN_WEBCONTENTS_SEND_CHANNELS,
  migrateProjectForWrite,
  normalizeProjectOnRead,
  OpenExternalResultSchema,
  OpenExternalUrlSchema,
  OpenFilesArgsSchema,
  OpenFilesOptionsSchema,
  OpenFilesResultSchema,
  OpenFolderArgsSchema,
  OpenFolderOptionsSchema,
  OpenFolderResultSchema,
  PRELOAD_BRIDGE_MEMBERS,
  PRELOAD_GLOBALS,
  PRELOAD_ONLY_IPC_CHANNELS,
  ProjectCreateRequestSchema,
  ProjectCreateResponseSchema,
  ProjectDeleteAssetRequestSchema,
  ProjectGetResponseSchema,
  ProjectHistoryListResponseSchema,
  ProjectImportZipResponseSchema,
  ProjectLinkMediaRequestSchema,
  ProjectListResponseSchema,
  ProjectSaveRequestSchema,
  ProjectSaveResponseSchema,
  ProjectSchema,
  ProjectTimelineZoomRequestSchema,
  sanitizeSafeFileName,
  SettingsSchema,
  ShowInFolderPathSchema,
  SystemPathsResponseSchema,
  UpdateCheckResultSchema,
  UpdateManifestSchema,
  UpdateProgressEventSchema,
  VoidIpcSchema,
  WindowMaximizedSchema,
} from "../../src/shared/contracts";
import { type LegacyBackendHandle, startLegacyBackend } from "../helpers/legacy-backend-harness";

describe("Shared contracts: domain/project", () => {
  it("applies legacy defaults from project-format.md and preserves top-level & nested unknown fields", () => {
    const parsed = ProjectSchema.parse({
      id: "cc_1798000000000",
      name: "1223",
      legacyCustomFlag: "keep-me",
      exportOptions: {
        bitrate: "20M",
      },
      segments: [
        {
          id: "seg_1",
          url: "/api/media/stream?id=1",
          futureSegmentMeta: { nested: 42 },
        },
      ],
      overlayClips: [
        {
          id: "clip_1",
          type: "text",
          customOverlayProp: true,
        },
      ],
      mediaAssets: [
        {
          id: "asset_1",
          type: "video",
          customAssetTag: "raw",
        },
      ],
    });

    expect(parsed.duration).toBe(0);
    expect(parsed.orientation).toBe("horizontal");
    expect(parsed.resolution).toBe("1080p");
    expect(parsed.audioName).toBe("");
    expect(parsed.audioDuration).toBe(0);
    expect(parsed.customApiKey).toBe("");
    expect(parsed.exportOptions).toEqual({
      resolution: "1080p",
      orientation: "horizontal",
      format: "mp4",
      fps: 30,
      aspectRatio: "Original",
      bitrate: "20M",
    });
    expect((parsed as Record<string, unknown>).legacyCustomFlag).toBe("keep-me");
    expect((parsed.segments[0] as Record<string, unknown>).futureSegmentMeta).toEqual({ nested: 42 });
    expect((parsed.overlayClips[0] as Record<string, unknown>).customOverlayProp).toBe(true);
    expect((parsed.mediaAssets?.[0] as Record<string, unknown> | undefined)?.customAssetTag).toBe("raw");
  });

  it("rejects invalid core fields in ProjectSchema and ExportOptionsSchema", () => {
    expect(() => ProjectSchema.parse({ name: "missing-id" })).toThrow();
    expect(() => ProjectSchema.parse({ id: "", name: "empty-id" })).toThrow();
    expect(() => ProjectSchema.parse({ id: "cc_1", name: "bad-dur", duration: "10s" })).toThrow();
    expect(() => ExportOptionsSchema.parse({ fps: "60" })).toThrow();
  });

  it("normalizes v0 fixtures on read without stamping schemaVersion, upgrades to v1 on write idempotently, and preserves unknown keys", () => {
    const fixturesDir = path.resolve(__dirname, "../fixtures/projects");
    const fixtureNames = [
      "default-empty.json",
      "rich-timeline.json",
      "multi-timeline.json",
      "imported-subtitles.json",
      "legacy-unknown-fields.json",
    ];
    for (const fileName of fixtureNames) {
      const fullPath = path.join(fixturesDir, fileName);
      expect(existsSync(fullPath)).toBe(true);
      const raw = JSON.parse(readFileSync(fullPath, "utf8")) as Record<string, unknown>;
      const snapshot = JSON.stringify(raw);

      expect(getProjectSchemaVersion(raw), fileName).toBe(LEGACY_PROJECT_SCHEMA_VERSION);
      const onRead = normalizeProjectOnRead(raw);
      expect(JSON.stringify(raw), `${fileName} input mutated`).toBe(snapshot);
      expect(onRead.schemaVersion, `${fileName} read must not stamp schemaVersion`).toBeUndefined();

      const onWrite1 = migrateProjectForWrite(onRead);
      const onWrite2 = migrateProjectForWrite(onWrite1);
      expect(onWrite1.schemaVersion, fileName).toBe(CURRENT_PROJECT_SCHEMA_VERSION);
      expect(onWrite2, `${fileName} write migration must be idempotent`).toEqual(onWrite1);
      expect(onWrite1.id).toBe(raw.id);
      expect(onWrite1.name).toBe(raw.name);
    }

    const legacy = JSON.parse(
      readFileSync(path.join(fixturesDir, "legacy-unknown-fields.json"), "utf8"),
    ) as Record<string, unknown>;
    const migrated = migrateProjectForWrite(legacy) as Record<string, unknown>;
    expect(migrated.legacyCustomFlag).toBe(true);
    expect(migrated.recapMasterData).toEqual(legacy.recapMasterData);
    expect((migrated.exportOptions as Record<string, unknown>).legacyEncoderPreset).toBe("medium");
    expect(((migrated.segments as Array<Record<string, unknown>>)[0]).legacySceneScore).toBe(0.91);
    expect(((migrated.overlayClips as Array<Record<string, unknown>>)[0]).nestedPluginMeta).toEqual({
      plugin: "recap-v0",
      weight: 42,
    });

    // Future schema versions must never be downgraded.
    const future = migrateProjectForWrite({ id: "cc_future", name: "Future", schemaVersion: 3 });
    expect(future.schemaVersion).toBe(3);

    // Malformed core fields must fail clearly rather than coerce to defaults.
    expect(() => normalizeProjectOnRead({ id: "cc_bad", name: "Bad", duration: "abc" })).toThrow(/duration/i);
    expect(() => normalizeProjectOnRead({ id: "cc_bad", name: "Bad", segments: "nope" })).toThrow(/segments/i);
    expect(() => migrateProjectForWrite({ id: "cc_bad", name: "Bad", schemaVersion: "1" })).toThrow(/schemaVersion/i);
    expect(() => migrateProjectForWrite({ id: "cc_bad", name: "Bad", schemaVersion: -1 })).toThrow(/schemaVersion/i);
  });

  it("validates project IDs, safe filenames, and ZIP entry paths", () => {
    expect(isValidProjectId("cc_1798000000000")).toBe(true);
    expect(isValidProjectId("proj-1.2_ok")).toBe(true);
    expect(isValidProjectId("")).toBe(false);
    expect(isValidProjectId(".")).toBe(false);
    expect(isValidProjectId("..")).toBe(false);
    expect(isValidProjectId("../evil")).toBe(false);
    expect(isValidProjectId("a/b")).toBe(false);
    expect(isValidProjectId("a\\b")).toBe(false);
    expect(isValidProjectId("cc_1\0")).toBe(false);

    expect(sanitizeSafeFileName("../captions:en.srt")).toBe("captions_en.srt");
    expect(sanitizeSafeFileName("CON.txt")).toBeNull();
    expect(sanitizeSafeFileName("..")).toBeNull();

    expect(isSafeFileName("frame 1.png")).toBe(true);
    expect(isSafeFileName("CON.png")).toBe(false);
    expect(isSafeFileName("a:b.png")).toBe(false);
    expect(isSafeFileName("a..b.png")).toBe(false);
    expect(isSafeFileName("a/b.png")).toBe(false);

    expect(isSafeZipEntryPath("project_config.json")).toBe(true);
    expect(isSafeZipEntryPath("videos/clip_1.mp4")).toBe(true);
    expect(isSafeZipEntryPath("videos/")).toBe(true);
    expect(isSafeZipEntryPath("videos/my clip.mp4")).toBe(true);
    expect(isSafeZipEntryPath("../evil.txt")).toBe(false);
    expect(isSafeZipEntryPath("videos/../../evil.txt")).toBe(false);
    expect(isSafeZipEntryPath("a/.. /b")).toBe(false);
    expect(isSafeZipEntryPath("a/ . /b")).toBe(false);
    expect(isSafeZipEntryPath("videos//clip.mp4")).toBe(false);
    expect(isSafeZipEntryPath("clip.mp4:ads")).toBe(false);
    expect(isSafeZipEntryPath("videos/a\nb.mp4")).toBe(false);
    expect(isSafeZipEntryPath("CON.txt")).toBe(false);
    expect(isSafeZipEntryPath("videos/nul.mp4")).toBe(false);
    expect(isSafeZipEntryPath("lpt1 .doc")).toBe(false);
    expect(isSafeZipEntryPath("/etc/passwd")).toBe(false);
    expect(isSafeZipEntryPath("\\windows\\system32\\cmd.exe")).toBe(false);
    expect(isSafeZipEntryPath("C:\\evil\\a.txt")).toBe(false);
    expect(isSafeZipEntryPath("C:relative.txt")).toBe(false);
    expect(isSafeZipEntryPath("videos/a\0b.mp4")).toBe(false);
    expect(isSafeZipEntryPath("\\\\server\\share\\a.mp4")).toBe(false);
  });

  it("validates Phase 2.4 HTTP schemas for history, zoom, delete-asset, link-media, import-zip, and still-frame", () => {
    expect(ProjectHistoryListResponseSchema.parse({ history: [{ id: "clipping_1", extra: true }] }).history).toHaveLength(1);
    expect(ProjectTimelineZoomRequestSchema.parse({ timelineZoom: 1.5 }).timelineZoom).toBe(1.5);
    expect(() => ProjectTimelineZoomRequestSchema.parse({ timelineZoom: -2 })).toThrow();
    expect(ProjectDeleteAssetRequestSchema.parse({ assetId: "a1" }).assetId).toBe("a1");
    expect(ProjectLinkMediaRequestSchema.parse({ filePath: "/tmp/a.mp4" }).filePath).toBe("/tmp/a.mp4");
    expect(
      ProjectImportZipResponseSchema.parse({
        success: true,
        projectId: "cc_1",
        projectName: "Imp",
        project: { id: "cc_1", name: "Imp" },
        totalClips: 0,
        importedMediaCount: 0,
      }).projectId,
    ).toBe("cc_1");
    expect(ExportStillFrameRequestSchema.parse({ base64: "data:image/png;base64,AA==", fileName: "f.png" }).fileName).toBe("f.png");
    expect(ExportStillFrameResponseSchema.parse({ success: true, filePath: "/tmp/f.png", fileName: "f.png", projectUrl: null, asset: null }).success).toBe(true);
  });
});

describe("Shared contracts: domain/settings & domain/export", () => {
  it("parses SettingsSchema with unknown fields preserved", () => {
    const parsed = SettingsSchema.parse({
      language: "en",
      defaultFrameRate: 30,
      defaultImageDuration: 5,
      telemetryEnabled: false,
      aiKeys: [{ id: "k1", provider: "openai", enabled: true, isPrimary: true, hasKey: true, extraKeyField: 1 }],
      ttsSettings: { edgeTtsEnabled: true, providers: [], extraTtsField: "ok" },
      futureSetting: "preserve",
    });

    expect(parsed.language).toBe("en");
    expect(parsed.telemetryEnabled).toBe(false);
    expect((parsed as Record<string, unknown>).futureSetting).toBe("preserve");
    expect((parsed.aiKeys?.[0] as Record<string, unknown> | undefined)?.extraKeyField).toBe(1);
    expect((parsed.ttsSettings as Record<string, unknown>).extraTtsField).toBe("ok");
  });

  it("parses export schemas with defaults and unknown fields preserved", () => {
    const idle = ExportProgressSchema.parse({});
    expect(idle).toEqual({ progress: 0, stage: "idle" });

    const job = ExportJobSchema.parse({ jobId: "exp_1", progress: 50, stage: "encoding", customJobMeta: "x" });
    expect((job as Record<string, unknown>).customJobMeta).toBe("x");

    const req = ExportRequestSchema.parse({ projectId: "cc_1", segments: [], overlayClips: [], extraReq: 1 });
    expect((req as Record<string, unknown>).extraReq).toBe(1);

    const res = ExportResponseSchema.parse({ status: "success", downloadUrl: "/public/out.mp4", extraRes: 2 });
    expect((res as Record<string, unknown>).extraRes).toBe(2);

    const cancel = ExportCancelRequestSchema.parse({ jobId: "exp_1", extraCancel: true });
    expect((cancel as Record<string, unknown>).extraCancel).toBe(true);

    expect(() => ExportProgressSchema.parse({ progress: "50%" })).toThrow();
    expect(() => ExportResponseSchema.parse({})).toThrow();
  });
});

describe("Shared contracts: ipc/channels & ipc/schemas", () => {
  it("exposes all 30 legacy IPC channels, grouped channel sets, 4 preload globals, and 21 bridge members", () => {
    expect(PRELOAD_GLOBALS).toEqual(legacyIpcSnapshot.preload.globals);
    expect(CATCUT_IPC_CHANNELS.UI_READY).toBe("catcut:ui-ready");
    expect(CATCUT_IPC_CHANNELS.GET_APP_INFO).toBe("catcut:get-app-info");
    expect(FOX_IPC_CHANNELS.GET_APP_INFO).toBe("fox:get-app-info");
    expect(ALL_IPC_CHANNELS).toHaveLength(30);
    expect(new Set(ALL_IPC_CHANNELS).size).toBe(30);

    expect([...MAIN_IPC_HANDLE_CHANNELS].sort()).toEqual([...legacyIpcSnapshot.main.handle].sort());
    expect(MAIN_IPC_ON_CHANNELS).toEqual(legacyIpcSnapshot.main.on);
    expect(MAIN_WEBCONTENTS_SEND_CHANNELS).toEqual(legacyIpcSnapshot.main.webContentsSend);
    expect(PRELOAD_ONLY_IPC_CHANNELS).toEqual(legacyIpcSnapshot.preload.preloadOnlyChannels);
    expect(PRELOAD_BRIDGE_MEMBERS).toEqual(Object.keys(legacyIpcSnapshot.preload.members));
  });

  it("validates IPC payload/response schemas and preserves unknown fields", () => {
    const info = AppInfoSchema.parse({
      name: "CatCut",
      version: "1.0.3",
      port: 3456,
      userData: "C:\\Users\\test\\AppData\\Roaming\\CatCut",
      resourcesDir: "C:\\CatCut",
      isPackaged: false,
      platform: "win32",
      extraInfo: "keep",
    });
    expect((info as Record<string, unknown>).extraInfo).toBe("keep");

    expect(AppCacheInfoSchema.parse({ bytes: 1024, formattedSize: "1 KB" }).bytes).toBe(1024);
    expect(ClearAppCacheResultSchema.parse({ success: true }).success).toBe(true);
    expect(AppVersionSchema.parse({ currentVersion: "1.0.3", factoryVersion: "1.0.0" }).currentVersion).toBe("1.0.3");
    const manifest = UpdateManifestSchema.parse({
      version: "1.1.0",
      minAppVersion: "1.0.0",
      type: "hot",
      bundleUrl: "https://example.com/bundle.zip",
      fullInstallerUrl: "https://example.com/setup.exe",
      bundleSize: 4096,
      sha256: "abc",
      installerSha256: "def",
      extraManifestField: "keep-manifest",
    });
    expect((manifest as Record<string, unknown>).extraManifestField).toBe("keep-manifest");
    expect(
      UpdateCheckResultSchema.parse({
        hasUpdate: true,
        currentVersion: "1.0.3",
        requiresFullInstaller: false,
        manifest,
        extraCheckField: "keep-check",
      }),
    ).toMatchObject({
      hasUpdate: true,
      manifest: { version: "1.1.0", extraManifestField: "keep-manifest" },
      extraCheckField: "keep-check",
    });
    expect(
      UpdateCheckResultSchema.parse({
        hasUpdate: false,
        currentVersion: "1.0.3",
        requiresFullInstaller: false,
        manifest: null,
      }).hasUpdate,
    ).toBe(false);
    expect(HotUpdateResultSchema.parse({ success: false, error: "offline" }).error).toBe("offline");
    expect(UpdateProgressEventSchema.parse({ status: "downloading", percent: 42 }).percent).toBe(42);
    expect(
      OpenFilesOptionsSchema.parse({
        title: "Pick media",
        multi: true,
        filters: [{ name: "Video", extensions: ["mp4"] }],
      }).multi,
    ).toBe(true);
    expect(OpenFilesArgsSchema.parse(undefined)).toBeUndefined();
    expect(OpenFilesResultSchema.parse(["C:\\a.mp4"])).toEqual(["C:\\a.mp4"]);
    expect(OpenFolderOptionsSchema.parse({ title: "Export dir" }).title).toBe("Export dir");
    expect(OpenFolderArgsSchema.parse(undefined)).toBeUndefined();
    expect(OpenFolderResultSchema.parse(null)).toBeNull();
    expect(OpenFolderResultSchema.parse("C:\\exports")).toBe("C:\\exports");
    expect(ShowInFolderPathSchema.parse("C:\\exports\\out.mp4")).toBe("C:\\exports\\out.mp4");
    expect(OpenExternalUrlSchema.parse("https://example.com")).toBe("https://example.com");
    expect(OpenExternalUrlSchema.parse("HTTP://localhost:3000/test")).toBe("HTTP://localhost:3000/test");
    expect(OpenExternalResultSchema.parse(true)).toBe(true);
    expect(WindowMaximizedSchema.parse(false)).toBe(false);
    expect(VoidIpcSchema.parse(undefined)).toBeUndefined();

    expect(() => UpdateManifestSchema.parse({})).toThrow();
    expect(() => UpdateCheckResultSchema.parse({ hasUpdate: true, currentVersion: "1.0.3", requiresFullInstaller: false, manifest: {} })).toThrow();
    expect(() => OpenExternalUrlSchema.parse("javascript:alert(1)")).toThrow();
    expect(() => OpenExternalUrlSchema.parse("file:///C:/secret")).toThrow();
    expect(() => OpenFilesResultSchema.parse([123])).toThrow();
    expect(() => OpenFolderResultSchema.parse(42)).toThrow();
    expect(() => ShowInFolderPathSchema.parse(123)).toThrow();
    expect(() => OpenExternalResultSchema.parse("yes")).toThrow();
    expect(() => WindowMaximizedSchema.parse(1)).toThrow();
    expect(() => VoidIpcSchema.parse("unexpected")).toThrow();
    expect(() => ClearAppCacheResultSchema.parse({ success: false })).toThrow();
    expect(() => AppInfoSchema.parse({ name: "CatCut", port: "3456" })).toThrow();
  });

  it("registers IPC_CHANNEL_CONTRACTS for all 29 main channels and 1 preload-only hook", () => {
    const contractChannels = Object.keys(IPC_CHANNEL_CONTRACTS).sort();
    expect(contractChannels).toEqual([...legacyIpcSnapshot.allChannels].sort());

    for (const ch of legacyIpcSnapshot.main.handle) {
      expect(IPC_CHANNEL_CONTRACTS[ch as keyof typeof IPC_CHANNEL_CONTRACTS].direction, ch).toBe("handle");
    }
    for (const ch of legacyIpcSnapshot.main.on) {
      expect(IPC_CHANNEL_CONTRACTS[ch as keyof typeof IPC_CHANNEL_CONTRACTS].direction, ch).toBe("on");
    }
    for (const ch of legacyIpcSnapshot.main.webContentsSend) {
      expect(IPC_CHANNEL_CONTRACTS[ch as keyof typeof IPC_CHANNEL_CONTRACTS].direction, ch).toBe("send");
    }
    for (const ch of legacyIpcSnapshot.preload.preloadOnlyChannels) {
      expect(IPC_CHANNEL_CONTRACTS[ch as keyof typeof IPC_CHANNEL_CONTRACTS].direction, ch).toBe("preload-only");
    }

    expect(() => IPC_CHANNEL_CONTRACTS["catcut:open-external"].input.parse("ftp://invalid")).toThrow();
    expect(IPC_CHANNEL_CONTRACTS["catcut:open-external"].output.parse(false)).toBe(false);
    expect(IPC_CHANNEL_CONTRACTS["update:progress"].output.parse({ status: "ok", percent: 100, extra: 1 })).toEqual({
      status: "ok",
      percent: 100,
      extra: 1,
    });
    expect(IPC_CHANNEL_CONTRACTS["catcut:window-maximized-changed"].output.parse(true)).toBe(true);
    expect(IPC_CHANNEL_CONTRACTS["fox:open-files"].input.parse({ multi: false, extraOpt: true })).toEqual({
      multi: false,
      extraOpt: true,
    });
    expect(() => IPC_CHANNEL_CONTRACTS["catcut:ui-ready"].input.parse("bad")).toThrow();
  });
});

describe("Shared contracts: http/schemas", () => {
  it("validates HTTP contract schemas and preserves unknown fields", () => {
    expect(ApiErrorSchema.parse({ error: "Forbidden", extra: 1 })).toEqual({ error: "Forbidden", extra: 1 });
    expect(
      BootPrefsSchema.parse({
        language: "en",
        defaultFrameRate: 30,
        defaultImageDuration: 5,
        totalRamGb: 16,
        isLowRamDevice: false,
      }).language,
    ).toBe("en");
    expect(SystemPathsResponseSchema.parse({ home: "/home/u", downloads: "/home/u/Downloads" }).home).toBe("/home/u");
    expect(ProjectCreateRequestSchema.parse({ name: "demo" }).name).toBe("demo");
    expect(ProjectSaveRequestSchema.parse({})).toEqual({});
    expect(ProjectSaveRequestSchema.parse({ allowEmptyTimeline: true, customSaveField: "x" })).toEqual({
      allowEmptyTimeline: true,
      customSaveField: "x",
    });
    expect(
      ProjectSaveRequestSchema.parse({
        exportOptions: { fps: 60, bitrate: "20M" },
        timelines: [{ id: "t1", custom: 1 }],
      }),
    ).toEqual({
      exportOptions: { fps: 60, bitrate: "20M" },
      timelines: [{ id: "t1", custom: 1 }],
    });
    expect(() => ProjectSaveRequestSchema.parse({ duration: "10s" })).toThrow();
    expect(() => ProjectSaveRequestSchema.parse({ exportOptions: { fps: "60" } })).toThrow();
    expect(() => ApiErrorSchema.parse({})).toThrow();
  });

  it("never materializes default values on any exported Patch or SaveRequest schema", () => {
    const patchEntries = Object.entries(allContracts).filter(([name]) => /(Patch|SaveRequest)Schema$/.test(name));
    expect(patchEntries.length).toBeGreaterThan(0);
    for (const [name, schema] of patchEntries) {
      expect((schema as { parse: (input: unknown) => unknown }).parse({}), name).toEqual({});
    }
  });
});

describe("Shared contracts: live legacy backend validation", () => {
  let backend: LegacyBackendHandle;

  beforeAll(async () => {
    backend = await startLegacyBackend();
  });

  afterAll(async () => {
    await backend?.stop();
  });

  it("validates 403 ApiErrorSchema and live /api/system/paths, /api/settings, /api/export-progress/:jobId", async () => {
    const unauthRes = await backend.fetchRaw("/api/system/paths");
    expect(unauthRes.status).toBe(403);
    const errBody = ApiErrorSchema.parse(await unauthRes.json());
    expect(errBody.error).toBe("Forbidden");

    const pathsRes = await backend.fetchApi("/api/system/paths");
    expect(pathsRes.status).toBe(200);
    const paths = SystemPathsResponseSchema.parse(await pathsRes.json());
    expect(paths.home.length).toBeGreaterThan(0);
    expect(paths.downloads.length).toBeGreaterThan(0);

    const settingsRes = await backend.fetchApi("/api/settings");
    expect(settingsRes.status).toBe(200);
    const settings = SettingsSchema.parse(await settingsRes.json());
    expect(settings.telemetryEnabled).toBe(false);

    const progressRes = await backend.fetchApi("/api/export-progress/non-existent-job");
    expect(progressRes.status).toBe(200);
    const progress = ExportProgressSchema.parse(await progressRes.json());
    expect(progress).toEqual({ progress: 0, stage: "idle" });
  });

  it("validates /api/projects/create, /api/projects, /api/projects/:id, and /api/projects/:id/save without stripping unknown fields", async () => {
    const createRes = await backend.fetchApi("/api/projects/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "ContractTestProj" }),
    });
    expect(createRes.status).toBe(200);
    const created = ProjectCreateResponseSchema.parse(await createRes.json());
    const projectId = created.project.id;
    expect(projectId).toMatch(/^cc_\d+$/);

    const listRes = await backend.fetchApi("/api/projects");
    expect(listRes.status).toBe(200);
    const listed = ProjectListResponseSchema.parse(await listRes.json());
    expect(listed.projects.some((p) => p.id === projectId)).toBe(true);

    const saveRes = await backend.fetchApi(`/api/projects/${projectId}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customUnknownField: { keep: "yes", count: 7 },
        segments: [{ id: "seg_live_1", unknownSegAttr: "preserved" }],
      }),
    });
    expect(saveRes.status).toBe(200);
    const saved = ProjectSaveResponseSchema.parse(await saveRes.json());
    expect((saved.project as Record<string, unknown>).customUnknownField).toEqual({ keep: "yes", count: 7 });
    expect((saved.project.segments[0] as Record<string, unknown>).unknownSegAttr).toBe("preserved");

    const getRes = await backend.fetchApi(`/api/projects/${projectId}`);
    expect(getRes.status).toBe(200);
    const fetched = ProjectGetResponseSchema.parse(await getRes.json());
    expect((fetched.project as Record<string, unknown>).customUnknownField).toEqual({ keep: "yes", count: 7 });
    expect((fetched.project.segments[0] as Record<string, unknown>).unknownSegAttr).toBe("preserved");
  });
});
