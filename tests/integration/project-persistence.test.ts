import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type LegacyBackendHandle, startLegacyBackend } from "../helpers/legacy-backend-harness";

const FIXTURES_DIR = path.resolve(__dirname, "../fixtures/projects");

function loadFixture<T = Record<string, unknown>>(name: string): T {
  return JSON.parse(readFileSync(path.join(FIXTURES_DIR, name), "utf8")) as T;
}

// Minimal valid 1x1 transparent PNG (67 bytes)
const TINY_PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

// Minimal valid 8-bit mono PCM WAV (44-byte header + 8 silent samples)
function createTinyWavBytes(): Buffer {
  const numSamples = 8;
  const dataSize = numSamples;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(8000, 24); // sample rate
  buf.writeUInt32LE(8000, 28); // byte rate
  buf.writeUInt16LE(1, 32); // block align
  buf.writeUInt16LE(8, 34); // bits per sample
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  buf.fill(0x80, 44);
  return buf;
}

describe("Project persistence & legacy compatibility (live backend HTTP)", () => {
  let backend: LegacyBackendHandle;

  beforeAll(async () => {
    backend = await startLegacyBackend();
  });

  afterAll(async () => {
    await backend?.stop();
  });

  it("creates a default empty project with expected defaults, ISO timestamps, and normalized paths", async () => {
    const emptyFixture = loadFixture<Record<string, unknown>>("default-empty.json");

    const createRes = await backend.fetchApi("/api/projects/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Empty Smoke" }),
    });
    expect(createRes.status).toBe(200);

    const created = (await createRes.json()) as { success: boolean; project: Record<string, unknown> };
    expect(created.success).toBe(true);
    const project = created.project;

    expect(typeof project.id).toBe("string");
    expect((project.id as string).startsWith("cc_")).toBe(true);
    expect(project.name).toBe("Empty Smoke");

    const projectDir = project.projectDir as string;
    const draftsDir = project.draftsDir as string;
    expect(path.isAbsolute(projectDir)).toBe(true);
    expect(path.isAbsolute(draftsDir)).toBe(true);
    expect(projectDir.startsWith(backend.tempRoot)).toBe(true);
    expect(path.dirname(projectDir)).toBe(draftsDir);
    expect(existsSync(path.join(projectDir, "project_config.json"))).toBe(true);

    expect(Date.parse(project.createdAt as string)).not.toBeNaN();
    expect(Date.parse(project.updatedAt as string)).not.toBeNaN();

    expect(project.duration).toBe(emptyFixture.duration);
    expect(project.orientation).toBe(emptyFixture.orientation);
    expect(project.resolution).toBe(emptyFixture.resolution);
    expect(project.exportOptions).toEqual(emptyFixture.exportOptions);
    expect(project.segments).toEqual([]);
    expect(project.overlayClips).toEqual([]);
    expect(project.audioName).toBe("");
    expect(project.audioDuration).toBe(0);
    expect(project.customApiKey).toBe("");

    const getRes = await backend.fetchApi(`/api/projects/${project.id}`);
    expect(getRes.status).toBe(200);
    const loadedBody = (await getRes.json()) as { project: Record<string, unknown> };
    expect(loadedBody.project.id).toBe(project.id);
    expect(loadedBody.project.projectDir).toBe(projectDir);

    const listRes = await backend.fetchApi("/api/projects");
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { projects: Array<Record<string, unknown>> };
    expect(listBody.projects.some((p) => p.id === project.id)).toBe(true);
  });

  it("enforces disk-first mediaAssets: updates allowed fields on existing assets and ignores client-only assets", async () => {
    const richFixture = loadFixture<{
      duration: number;
      exportOptions: Record<string, unknown>;
      mediaAssets: Array<Record<string, unknown>>;
      segments: Array<Record<string, unknown>>;
      overlayClips: Array<Record<string, unknown>>;
    }>("rich-timeline.json");

    const createRes = await backend.fetchApi("/api/projects/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Disk First Media" }),
    });
    expect(createRes.status).toBe(200);
    const { project } = (await createRes.json()) as { project: Record<string, unknown> };
    const projectId = project.id as string;
    const projectDir = project.projectDir as string;

    // Generate tiny synthetic media inside the isolated temp project folder
    const imagesDir = path.join(projectDir, "images");
    const audioDir = path.join(projectDir, "audio");
    mkdirSync(imagesDir, { recursive: true });
    mkdirSync(audioDir, { recursive: true });
    const imgPath = path.join(imagesDir, "sample-frame.png");
    const wavPath = path.join(audioDir, "sample-tone.wav");
    writeFileSync(imgPath, TINY_PNG_BYTES);
    writeFileSync(wavPath, createTinyWavBytes());

    // Seed disk project_config.json with fixture mediaAssets pointing to this project's synthetic files
    const configPath = path.join(projectDir, "project_config.json");
    const diskConfig = JSON.parse(readFileSync(configPath, "utf8")) as Record<string, unknown>;
    const seededAssets = richFixture.mediaAssets.map((asset) => ({
      ...asset,
      url: String(asset.url).replace("cc_fixture_rich_timeline", projectId),
      originalUrl: String(asset.originalUrl).replace("cc_fixture_rich_timeline", projectId),
      filePath: asset.type === "image" ? imgPath : wavPath,
    }));
    diskConfig.mediaAssets = seededAssets;
    writeFileSync(configPath, JSON.stringify(diskConfig, null, 2), "utf8");

    // Client save updates allowed fields on existing disk asset and tries to inject a new unknown asset
    const clientAssets = [
      {
        id: "asset_img_1",
        type: "image",
        url: `/projects/${projectId}/images/sample-frame.png`,
        originalUrl: `/projects/${projectId}/images/sample-frame.png`,
        width: 1920,
        height: 1080,
        geminiAnalysis: { summary: "synthetic-frame" },
      },
      {
        id: "asset_client_only",
        name: "injected.mp4",
        type: "video",
        url: `/projects/${projectId}/videos/injected.mp4`,
        originalUrl: `/projects/${projectId}/videos/injected.mp4`,
      },
    ];

    const saveRes = await backend.fetchApi(`/api/projects/${projectId}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        duration: richFixture.duration,
        exportOptions: richFixture.exportOptions,
        segments: richFixture.segments,
        overlayClips: richFixture.overlayClips,
        mediaAssets: clientAssets,
      }),
    });
    expect(saveRes.status).toBe(200);
    const savedBody = (await saveRes.json()) as { success: boolean; project: { mediaAssets: Array<Record<string, unknown>> } };
    expect(savedBody.success).toBe(true);

    // Client-only asset must NOT be created; disk assets remain count 2
    expect(savedBody.project.mediaAssets).toHaveLength(2);
    expect(savedBody.project.mediaAssets.find((a) => a.id === "asset_client_only")).toBeUndefined();

    const updatedImg = savedBody.project.mediaAssets.find((a) => a.id === "asset_img_1");
    expect(updatedImg).toBeDefined();
    expect(updatedImg?.width).toBe(1920);
    expect(updatedImg?.height).toBe(1080);
    expect(updatedImg?.geminiAnalysis).toEqual({ summary: "synthetic-frame" });

    // Unmentioned disk asset is preserved
    const preservedAud = savedBody.project.mediaAssets.find((a) => a.id === "asset_aud_1");
    expect(preservedAud).toBeDefined();

    // Verify on-disk project_config.json matches
    const onDiskAfter = JSON.parse(readFileSync(configPath, "utf8")) as { mediaAssets: Array<Record<string, unknown>> };
    expect(onDiskAfter.mediaAssets).toHaveLength(2);
    expect(onDiskAfter.mediaAssets.find((a) => a.id === "asset_client_only")).toBeUndefined();
  });

  it("round-trips multi-timeline tabs across save, GET, and on-disk project_config.json", async () => {
    const multiFixture = loadFixture<{
      duration: number;
      exportOptions: Record<string, unknown>;
      segments: Array<Record<string, unknown>>;
      overlayClips: Array<Record<string, unknown>>;
      timelines: Array<Record<string, unknown>>;
    }>("multi-timeline.json");

    const createRes = await backend.fetchApi("/api/projects/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Multi Timeline Roundtrip" }),
    });
    expect(createRes.status).toBe(200);
    const { project } = (await createRes.json()) as { project: Record<string, unknown> };
    const projectId = project.id as string;
    const projectDir = project.projectDir as string;

    const saveRes = await backend.fetchApi(`/api/projects/${projectId}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        duration: multiFixture.duration,
        exportOptions: multiFixture.exportOptions,
        segments: multiFixture.segments,
        overlayClips: multiFixture.overlayClips,
        timelines: multiFixture.timelines,
      }),
    });
    expect(saveRes.status).toBe(200);

    const getRes = await backend.fetchApi(`/api/projects/${projectId}`);
    expect(getRes.status).toBe(200);
    const reloadedBody = (await getRes.json()) as { project: { timelines: Array<Record<string, unknown>> } };
    expect(reloadedBody.project.timelines).toEqual(multiFixture.timelines);

    const onDisk = JSON.parse(readFileSync(path.join(projectDir, "project_config.json"), "utf8")) as {
      timelines: Array<Record<string, unknown>>;
    };
    expect(onDisk.timelines).toHaveLength(2);
    expect(onDisk.timelines).toEqual(multiFixture.timelines);
  });

  it("writes importedSubtitles.rawContent to subtitles/ files, strips rawContent from config, and deletes removed files", async () => {
    const subFixture = loadFixture<{
      importedSubtitles: Array<{ id: string; fileName: string; language: string; rawContent?: string }>;
    }>("imported-subtitles.json");

    const createRes = await backend.fetchApi("/api/projects/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Subtitles Sync" }),
    });
    expect(createRes.status).toBe(200);
    const { project } = (await createRes.json()) as { project: Record<string, unknown> };
    const projectId = project.id as string;
    const projectDir = project.projectDir as string;

    // 1. Save with 2 subtitles containing rawContent
    const saveRes1 = await backend.fetchApi(`/api/projects/${projectId}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ importedSubtitles: subFixture.importedSubtitles }),
    });
    expect(saveRes1.status).toBe(200);
    const body1 = (await saveRes1.json()) as {
      project: { importedSubtitles: Array<Record<string, unknown>> };
    };

    const subtitlesDir = path.join(projectDir, "subtitles");
    expect(existsSync(path.join(subtitlesDir, "captions-en.srt"))).toBe(true);
    expect(existsSync(path.join(subtitlesDir, "captions-vi.srt"))).toBe(true);
    expect(readFileSync(path.join(subtitlesDir, "captions-en.srt"), "utf8")).toBe(
      subFixture.importedSubtitles[0].rawContent,
    );
    expect(readFileSync(path.join(subtitlesDir, "captions-vi.srt"), "utf8")).toBe(
      subFixture.importedSubtitles[1].rawContent,
    );

    // rawContent must be stripped from response and project_config.json
    expect(body1.project.importedSubtitles).toHaveLength(2);
    for (const entry of body1.project.importedSubtitles) {
      expect(entry).not.toHaveProperty("rawContent");
    }
    const disk1 = JSON.parse(readFileSync(path.join(projectDir, "project_config.json"), "utf8")) as {
      importedSubtitles: Array<Record<string, unknown>>;
    };
    for (const entry of disk1.importedSubtitles) {
      expect(entry).not.toHaveProperty("rawContent");
    }

    // 2. Remove captions-vi.srt on subsequent save -> deleted from disk
    const saveRes2 = await backend.fetchApi(`/api/projects/${projectId}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ importedSubtitles: [subFixture.importedSubtitles[0]] }),
    });
    expect(saveRes2.status).toBe(200);
    expect(existsSync(path.join(subtitlesDir, "captions-en.srt"))).toBe(true);
    expect(existsSync(path.join(subtitlesDir, "captions-vi.srt"))).toBe(false);

    // 3. Clear all importedSubtitles -> subtitles/ emptied
    const saveRes3 = await backend.fetchApi(`/api/projects/${projectId}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ importedSubtitles: [] }),
    });
    expect(saveRes3.status).toBe(200);
    expect(readdirSync(subtitlesDir)).toEqual([]);
  });

  it("preserves unknown top-level/nested fields and overwrites spoofed projectDir/draftsDir", async () => {
    const legacyFixture = loadFixture<Record<string, unknown>>("legacy-unknown-fields.json");

    const createRes = await backend.fetchApi("/api/projects/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Legacy Unknown" }),
    });
    expect(createRes.status).toBe(200);
    const { project } = (await createRes.json()) as { project: Record<string, unknown> };
    const projectId = project.id as string;
    const realProjectDir = project.projectDir as string;
    const realDraftsDir = project.draftsDir as string;

    const { id: _ignoredId, name: _ignoredName, ...legacyPayload } = legacyFixture;
    const saveRes = await backend.fetchApi(`/api/projects/${projectId}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(legacyPayload),
    });
    expect(saveRes.status).toBe(200);
    const saved = (await saveRes.json()) as { project: Record<string, unknown> };

    // Spoofed paths must be overwritten with real isolated paths
    expect(saved.project.projectDir).toBe(realProjectDir);
    expect(saved.project.draftsDir).toBe(realDraftsDir);
    expect(saved.project.projectDir).not.toContain("FakeUser");

    // Unknown top-level and nested fields preserved
    expect(saved.project.legacyCustomFlag).toBe(true);
    expect(saved.project.recapMasterData).toEqual(legacyFixture.recapMasterData);
    expect((saved.project.exportOptions as Record<string, unknown>).legacyEncoderPreset).toBe("medium");
    expect((saved.project.segments as Array<Record<string, unknown>>)[0].legacySceneScore).toBe(0.91);
    expect((saved.project.overlayClips as Array<Record<string, unknown>>)[0].nestedPluginMeta).toEqual({
      plugin: "recap-v0",
      weight: 42,
    });

    const getRes = await backend.fetchApi(`/api/projects/${projectId}`);
    expect(getRes.status).toBe(200);
    const reloadedBody = (await getRes.json()) as { project: Record<string, unknown> };
    expect(reloadedBody.project.projectDir).toBe(realProjectDir);
    expect(reloadedBody.project.draftsDir).toBe(realDraftsDir);
    expect(reloadedBody.project.legacyCustomFlag).toBe(true);
    expect(reloadedBody.project.recapMasterData).toEqual(legacyFixture.recapMasterData);
  });

  it("protects against accidental timeline wipe unless allowEmptyTimeline: true is passed", async () => {
    const createRes = await backend.fetchApi("/api/projects/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Wipe Protection" }),
    });
    expect(createRes.status).toBe(200);
    const { project } = (await createRes.json()) as { project: Record<string, unknown> };
    const projectId = project.id as string;
    const projectDir = project.projectDir as string;

    const initialClips = [{ id: "clip_keep_1", type: "text", timelineStart: 0, duration: 3, text: "Keep Me" }];
    const initialSegments = [{ id: "seg_keep_1", timelineStart: 0, duration: 3 }];

    const seedRes = await backend.fetchApi(`/api/projects/${projectId}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        duration: 3,
        overlayClips: initialClips,
        segments: initialSegments,
      }),
    });
    expect(seedRes.status).toBe(200);

    // Saving empty arrays WITHOUT allowEmptyTimeline must preserve disk clips
    const wipeAttemptRes = await backend.fetchApi(`/api/projects/${projectId}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        duration: 0,
        overlayClips: [],
        segments: [],
      }),
    });
    expect(wipeAttemptRes.status).toBe(200);
    const wipeAttemptBody = (await wipeAttemptRes.json()) as {
      project: { overlayClips: unknown[]; segments: unknown[]; duration: number };
    };
    expect(wipeAttemptBody.project.overlayClips).toEqual(initialClips);
    expect(wipeAttemptBody.project.segments).toEqual(initialSegments);
    expect(wipeAttemptBody.project.duration).toBe(3);

    // Saving empty arrays WITH allowEmptyTimeline: true must clear them
    const explicitClearRes = await backend.fetchApi(`/api/projects/${projectId}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        duration: 0,
        overlayClips: [],
        segments: [],
        allowEmptyTimeline: true,
      }),
    });
    expect(explicitClearRes.status).toBe(200);
    const clearedBody = (await explicitClearRes.json()) as {
      project: { overlayClips: unknown[]; segments: unknown[] };
    };
    expect(clearedBody.project.overlayClips).toEqual([]);
    expect(clearedBody.project.segments).toEqual([]);

    const onDisk = JSON.parse(readFileSync(path.join(projectDir, "project_config.json"), "utf8")) as {
      overlayClips: unknown[];
      segments: unknown[];
    };
    expect(onDisk.overlayClips).toEqual([]);
    expect(onDisk.segments).toEqual([]);
  });

  it("records zero non-loopback outbound network requests across all persistence operations", () => {
    expect(backend.getOutboundAttempts()).toEqual([]);
  });
});
