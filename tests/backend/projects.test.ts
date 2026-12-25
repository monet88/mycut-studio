import { execFileSync } from "node:child_process";
import { EventEmitter } from "node:events";
import nodeFs, {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import http from "node:http";
import path from "node:path";
import { PassThrough } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTempDirManager } from "../helpers/temp-dir";
import express from "express";
import { createApp } from "../../src/backend/app/createApp";
import { startServer } from "../../src/backend/app/startServer";
import { createPathResolver } from "../../src/backend/core/paths";
import { createSettingsService } from "../../src/backend/core/settings";
import { createDirectLinkRegistry } from "../../src/backend/media/direct-links";
import {
  collectAndVerifyExtractedFiles,
  inspectZipEntries,
  streamRequestToFile,
} from "../../src/backend/projects/import-zip";
import { createProjectsRouter } from "../../src/backend/projects/router";
import { createFilmstripTelemetryStore } from "../../src/backend/telemetry/router";
import { createProjectStore } from "../../src/backend/projects/store";
import { APPROVE_EXPORT_DIR_MESSAGE_TYPE } from "../../src/shared/contracts";

const FIXTURES_DIR = path.resolve(__dirname, "../fixtures/projects");
const { makeTempDir, cleanupTempDirs } = createTempDirManager("catcut-proj-test-");

function makeHarness() {
  const root = makeTempDir();
  const appDataDir = path.join(root, "userData");
  mkdirSync(appDataDir, { recursive: true });
  const paths = createPathResolver({
    appDataDir,
    resourcesDir: root,
    homedir: root,
    cwd: root,
    env: { LOCALAPPDATA: root },
  });
  mkdirSync(paths.defaultDraftsDir, { recursive: true });
  const settings = createSettingsService({ paths, env: {} });
  const directLinks = createDirectLinkRegistry({ paths });
  const store = createProjectStore({ paths, settings, directLinks });
  return { root, paths, settings, directLinks, store };
}

function loadFixture(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path.join(FIXTURES_DIR, name), "utf8")) as Record<string, unknown>;
}

afterEach(() => {
  cleanupTempDirs();
});

describe("ProjectStore (Slice 2)", () => {
  it("creates projects with MMDD auto-names, collision suffixes, schemaVersion 1 on write, and default fields", () => {
    const { store, paths } = makeHarness();
    const fixedDate = new Date("2026-12-23T06:00:00.000Z");
    const customStore = createProjectStore({
      paths,
      settings: createSettingsService({ paths, env: {} }),
      directLinks: createDirectLinkRegistry({ paths }),
      now: () => fixedDate.getTime(),
    });

    const p1 = customStore.createProject();
    expect(p1.id).toBe(`cc_${fixedDate.getTime()}`);
    expect(p1.name).toBe("1223");
    expect(p1.schemaVersion).toBe(1);
    expect(p1.orientation).toBe("horizontal");
    expect(p1.resolution).toBe("1080p");
    expect(p1.segments).toEqual([]);
    expect(p1.overlayClips).toEqual([]);
    expect(existsSync(path.join(p1.projectDir!, "project_config.json"))).toBe(true);

    const p2 = customStore.createProject("");
    expect(p2.name).toBe("1223 (1)");
    const p3 = store.createProject("   ");
    expect(p3.name).toMatch(/^\d{4}( \(\d+\))?$/);
    customStore.dispose();
    store.dispose();
  });

  it("serializes concurrent writes per project via the write queue", async () => {
    const { store } = makeHarness();
    const created = store.createProject("QueueTest");
    const order: string[] = [];

    const first = store.updateConfig(created.id, async (cfg) => {
      order.push("start-1");
      await new Promise((resolve) => setTimeout(resolve, 40));
      cfg.steps = [...((cfg.steps as string[]) ?? []), "1"];
      order.push("end-1");
      return cfg;
    });
    const second = store.updateConfig(created.id, async (cfg) => {
      order.push("start-2");
      cfg.steps = [...((cfg.steps as string[]) ?? []), "2"];
      order.push("end-2");
      return cfg;
    });
    const third = store.updateConfig(created.id, async (cfg) => {
      order.push("start-3");
      cfg.steps = [...((cfg.steps as string[]) ?? []), "3"];
      order.push("end-3");
      return cfg;
    });

    await Promise.all([first, second, third]);
    expect(order).toEqual(["start-1", "end-1", "start-2", "end-2", "start-3", "end-3"]);
    const reloaded = store.readProjectConfig(created.id) as Record<string, unknown>;
    expect(reloaded.steps).toEqual(["1", "2", "3"]);
    store.dispose();
  });

  it("invalidates cached configs when external/legacy writes change mtimeMs or size on disk without mutating v0 files on read", () => {
    const { store, paths } = makeHarness();
    const legacy = loadFixture("legacy-unknown-fields.json");
    const projectDir = path.join(paths.defaultDraftsDir, "LegacyV0");
    mkdirSync(projectDir, { recursive: true });
    const configPath = path.join(projectDir, "project_config.json");
    const rawV0Text = JSON.stringify(legacy, null, 2);
    writeFileSync(configPath, rawV0Text, "utf8");

    const firstRead = store.readProjectConfig("cc_fixture_legacy_unknown") as Record<string, unknown>;
    expect(firstRead.schemaVersion).toBeUndefined();
    expect(firstRead.legacyCustomFlag).toBe(true);
    // Reading must not rewrite disk.
    expect(readFileSync(configPath, "utf8")).toBe(rawV0Text);

    // Simulate external write from unextracted legacy voice-studio/add-to-editor.
    const external = {
      ...legacy,
      duration: 99.5,
      externalLegacyNote: "from-voice-studio",
    };
    const nextText = JSON.stringify(external, null, 2);
    writeFileSync(configPath, nextText, "utf8");
    const bumped = new Date(Date.now() + 5_000);
    utimesSync(configPath, bumped, bumped);

    const secondRead = store.readProjectConfig("cc_fixture_legacy_unknown") as Record<string, unknown>;
    expect(secondRead.duration).toBe(99.5);
    expect(secondRead.externalLegacyNote).toBe("from-voice-studio");
    expect(store.listProjects().find((p) => p.id === "cc_fixture_legacy_unknown")?.duration).toBe(99.5);
    store.dispose();
  });

  it("protects timeline wipeout, merges mediaAssets disk-first, blocks client filePath spoofing, syncs subtitles, and overwrites spoofed dirs", async () => {
    const { store, root } = makeHarness();
    const created = store.createProject("SaveGuards");
    const configPath = path.join(created.projectDir!, "project_config.json");
    const realFile = path.join(root, "real-video.mp4");
    const spoofFile = path.join(root, "secret.txt");
    writeFileSync(realFile, "video");
    writeFileSync(spoofFile, "secret");

    await store.updateConfig(created.id, (cfg) => {
      cfg.mediaAssets = [
        {
          id: "asset_1",
          type: "video",
          url: `/api/media/stream?path=${encodeURIComponent(realFile)}`,
          filePath: realFile,
          isDirectLink: true,
        },
        {
          id: "asset_2",
          type: "audio",
          url: `/projects/${created.id}/audio/keep.wav`,
        },
      ];
      return cfg;
    });

    const subFixture = loadFixture("imported-subtitles.json") as {
      importedSubtitles: Array<{ id: string; fileName: string; language: string; rawContent: string }>;
    };
    const saved1 = await store.saveProject(created.id, {
      projectDir: "C:\\FakeUser\\Evil",
      draftsDir: "C:\\FakeUser",
      duration: 5,
      segments: [{ id: "seg_1", duration: 5 }],
      overlayClips: [{ id: "clip_1", type: "text", duration: 5 }],
      mediaAssets: [
        {
          id: "asset_1",
          width: 1280,
          height: 720,
          filePath: spoofFile,
          isDirectLink: false,
        },
        {
          id: "asset_injected",
          type: "video",
          filePath: spoofFile,
        },
      ],
      importedSubtitles: subFixture.importedSubtitles,
    });

    expect(saved1.projectDir).toBe(created.projectDir);
    expect(saved1.draftsDir).toBe(path.dirname(created.projectDir!));
    expect(saved1.mediaAssets).toHaveLength(2);
    expect(saved1.mediaAssets?.find((a) => a.id === "asset_injected")).toBeUndefined();
    const asset1 = saved1.mediaAssets?.find((a) => a.id === "asset_1");
    expect(asset1?.filePath).toBe(realFile);
    expect(asset1?.isDirectLink).toBe(true);
    expect(asset1?.width).toBe(1280);

    const subtitlesDir = path.join(created.projectDir!, "subtitles");
    expect(existsSync(path.join(subtitlesDir, "captions-en.srt"))).toBe(true);
    expect(existsSync(path.join(subtitlesDir, "captions-vi.srt"))).toBe(true);
    expect(saved1.importedSubtitles?.[0]).not.toHaveProperty("rawContent");

    // Attempt accidental wipe without allowEmptyTimeline: true.
    const wipeAttempt = await store.saveProject(created.id, {
      duration: 0,
      segments: [],
      overlayClips: [],
      importedSubtitles: [subFixture.importedSubtitles[0]],
    });
    expect(wipeAttempt.overlayClips).toHaveLength(1);
    expect(wipeAttempt.segments).toHaveLength(1);
    expect(wipeAttempt.duration).toBe(5);
    expect(existsSync(path.join(subtitlesDir, "captions-vi.srt"))).toBe(false);

    // Explicit clear succeeds and does not persist allowEmptyTimeline control flag.
    const cleared = await store.saveProject(created.id, {
      duration: 0,
      segments: [],
      overlayClips: [],
      allowEmptyTimeline: true,
      importedSubtitles: [],
    });
    expect(cleared.overlayClips).toEqual([]);
    expect(cleared.segments).toEqual([]);
    expect(readdirSync(subtitlesDir)).toEqual([]);
    const onDisk = JSON.parse(readFileSync(configPath, "utf8")) as Record<string, unknown>;
    expect(onDisk.allowEmptyTimeline).toBeUndefined();
    store.dispose();
  });

  it("syncs DirectLinkRegistry live across save and deleteProject", async () => {
    const { store, directLinks, root } = makeHarness();
    const extA = path.join(root, "extA.mp4");
    const extB = path.join(root, "extB.mp4");
    writeFileSync(extA, "a");
    writeFileSync(extB, "b");

    const created = store.createProject("LinksProj");
    await store.updateConfig(created.id, (cfg) => {
      cfg.mediaAssets = [{ id: "a", type: "video", filePath: extA, isDirectLink: true }];
      return cfg;
    });
    expect(directLinks.isAllowed(extA)).toBe(true);
    expect(directLinks.isAllowed(extB)).toBe(false);

    await store.updateConfig(created.id, (cfg) => {
      cfg.mediaAssets = [{ id: "b", type: "video", filePath: extB, isDirectLink: true }];
      return cfg;
    });
    expect(directLinks.isAllowed(extA)).toBe(false);
    expect(directLinks.isAllowed(extB)).toBe(true);

    await store.deleteProject(created.id);
    expect(directLinks.isAllowed(extB)).toBe(false);
    store.dispose();
  });

  it("rewrites managed filePath on rename and serializes deleteProject behind queued updates", async () => {
    const { store } = makeHarness();
    const created = store.createProject("BeforeRename");
    const oldVideo = path.join(created.projectDir!, "videos", "clip.mp4");
    mkdirSync(path.dirname(oldVideo), { recursive: true });
    writeFileSync(oldVideo, "vid");
    await store.updateConfig(created.id, (cfg) => {
      cfg.mediaAssets = [{ id: "m1", type: "video", filePath: oldVideo, isDirectLink: false }];
      cfg.overlayClips = [{ id: "c1", type: "video", filePath: oldVideo, duration: 1, timelineStart: 0 }];
    });
    const newDir = store.renameProjectDir(created.id, "AfterRename");
    const renamedCfg = store.readProjectConfig(created.id)!;
    const expectedNewVideo = path.join(newDir, "videos", "clip.mp4");
    expect(renamedCfg.mediaAssets?.[0]?.filePath).toBe(expectedNewVideo);
    expect((renamedCfg.overlayClips?.[0] as { filePath?: string } | undefined)?.filePath).toBe(expectedNewVideo);

    let releaseUpdate!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseUpdate = resolve;
    });
    const pendingUpdate = store.updateConfig(created.id, async (cfg) => {
      await gate;
      cfg.name = "AfterRenameUpdated";
    });
    const pendingDelete = store.deleteProject(created.id);
    releaseUpdate();
    await Promise.all([pendingUpdate, pendingDelete]);
    expect(existsSync(newDir)).toBe(false);
    store.dispose();
  });

  it("decodes percent-encoded filenames in proxy-status", async () => {
    const ctx = await startTestApp();
    try {
      const created = (await (
        await ctx.api("/api/projects/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "SpaceProxy" }),
        })
      ).json()) as { project: { id: string; projectDir: string } };
      const proxyPath = path.join(created.project.projectDir, "videos", "my clip_proxy720p.mp4");
      mkdirSync(path.dirname(proxyPath), { recursive: true });
      writeFileSync(proxyPath, Buffer.alloc(1500, 0xaa));
      await ctx.instance.projectStore.updateConfig(created.project.id, (cfg) => {
        cfg.mediaAssets = [
          {
            id: "vid_space",
            type: "video",
            name: "my clip.mp4",
            url: `/projects/${created.project.id}/videos/my%20clip.mp4`,
          },
        ];
      });
      const res = await ctx.api(`/api/projects/${created.project.id}/proxy-status`);
      expect(res.status).toBe(200);
      const json = (await res.json()) as { mediaAssets: Array<{ proxyStatus: string; proxyUrl?: string }> };
      expect(json.mediaAssets[0]?.proxyStatus).toBe("ready");
      expect(json.mediaAssets[0]?.proxyUrl).toContain("my%20clip_proxy720p.mp4");
    } finally {
      await ctx.close();
    }
  });

  it("consolidates duplicate project folders and orphan split folders (legacy j$())", () => {
    const { store, paths } = makeHarness();
    const masterDir = path.join(paths.defaultDraftsDir, "MyProj");
    const phantomDir = path.join(paths.defaultDraftsDir, "MyProj (1)");
    const orphanDir = path.join(paths.defaultDraftsDir, "cc_dup_1");
    mkdirSync(path.join(masterDir, "videos"), { recursive: true });
    mkdirSync(path.join(phantomDir, "audio"), { recursive: true });
    mkdirSync(path.join(orphanDir, "images"), { recursive: true });

    writeFileSync(
      path.join(masterDir, "project_config.json"),
      JSON.stringify({
        id: "cc_dup_1",
        name: "MyProj",
        overlayClips: [{ id: "c1" }, { id: "c2" }],
        segments: [],
        mediaAssets: [],
      }),
      "utf8",
    );
    writeFileSync(
      path.join(phantomDir, "project_config.json"),
      JSON.stringify({
        id: "cc_dup_1",
        name: "MyProj (1)",
        overlayClips: [{ id: "c1" }],
        segments: [],
        mediaAssets: [],
      }),
      "utf8",
    );
    writeFileSync(path.join(phantomDir, "audio", "rescued.wav"), "wav", "utf8");
    writeFileSync(path.join(orphanDir, "images", "orphan.png"), "png", "utf8");

    const removedCount = store.consolidateDuplicateProjects();
    expect(removedCount).toBe(2);
    expect(existsSync(masterDir)).toBe(true);
    expect(existsSync(phantomDir)).toBe(false);
    expect(existsSync(orphanDir)).toBe(false);
    expect(existsSync(path.join(masterDir, "audio", "rescued.wav"))).toBe(true);
    expect(existsSync(path.join(masterDir, "images", "orphan.png"))).toBe(true);
    store.dispose();
  });

  it("handles review regressions: segments/multi-timeline wipe guard, distinct poster/thumb, dirCache isolation, duplicate managed paths, dangling subtitle symlink, concurrent save+rename, and safe consolidation", async () => {
    const { store, paths, settings, directLinks, root } = makeHarness();

    // 1. Segments-only and empty multi-timeline wipeout guards + distinct poster/thumb files.
    const proj = store.createProject("GuardProj");
    const vidPath = path.join(proj.projectDir!, "videos", "clip.mp4");
    mkdirSync(path.dirname(vidPath), { recursive: true });
    writeFileSync(vidPath, "mp4");
    const extPath = path.join(root, "ext.mp4");
    writeFileSync(extPath, "ext");
    await store.updateConfig(proj.id, (cfg) => {
      cfg.mediaAssets = [
        { id: "m1", type: "video", url: `/projects/${proj.id}/videos/clip.mp4`, filePath: vidPath },
        { id: "m2", type: "video", url: `/api/media/stream?path=${encodeURIComponent(extPath)}`, filePath: extPath, isDirectLink: true },
      ];
      return cfg;
    });
    const segOnly = await store.saveProject(proj.id, {
      duration: 4,
      overlayClips: [],
      segments: [{ id: "s1", duration: 4 }],
      mediaAssets: [
        { id: "m1", canonicalPoster: TINY_PNG_BASE64, thumbnailUrl: TINY_PNG_BASE64 },
      ],
    });
    const savedM1 = segOnly.mediaAssets?.find((a) => a.id === "m1");
    expect(savedM1?.canonicalPoster).toContain("_poster.jpg");
    expect(savedM1?.thumbnailUrl).toContain("_thumb.jpg");
    expect(savedM1?.canonicalPoster).not.toBe(savedM1?.thumbnailUrl);

    const wipeSegs = await store.saveProject(proj.id, { overlayClips: [], segments: [] });
    expect(wipeSegs.segments).toHaveLength(1);
    const wipeMulti = await store.saveProject(proj.id, {
      overlayClips: [],
      segments: [],
      timelines: [{ segments: [], overlayClips: [] }, { segments: [], overlayClips: [] }],
    });
    expect(wipeMulti.segments).toHaveLength(1);

    // 2. duplicateProject rewrites managed filePath while keeping external direct link intact.
    const dup = await store.duplicateProject(proj.id);
    const dupM1 = dup.mediaAssets?.find((a) => a.id === "m1");
    const dupM2 = dup.mediaAssets?.find((a) => a.id === "m2");
    expect(dupM1?.filePath).toBe(path.join(dup.projectDir!, "videos", "clip.mp4"));
    expect(dupM2?.filePath).toBe(extPath);
    expect(dupM2?.isDirectLink).toBe(true);

    // 3. Dangling symlink in subtitles/ is rejected without touching target.
    const subsDir = path.join(proj.projectDir!, "subtitles");
    mkdirSync(subsDir, { recursive: true });
    const missingTarget = path.join(root, "dangling-target.srt");
    symlinkSync(missingTarget, path.join(subsDir, "evil.srt"), "file");
    await expect(
      store.saveProject(proj.id, {
        importedSubtitles: [{ id: "sub1", fileName: "evil.srt", rawContent: "pwned" }],
      }),
    ).rejects.toThrow(/symbolic link/i);
    expect(existsSync(missingTarget)).toBe(false);

    // 4. Concurrent saveProject + rename stays coherent in the renamed folder.
    const [r1, r2] = await Promise.all([
      store.saveProject(proj.id, { name: "RenamedQueue", duration: 10 }),
      store.saveProject(proj.id, { duration: 15 }),
    ]);
    expect(path.basename(r1.projectDir!)).toBe("RenamedQueue");
    expect(path.basename(r2.projectDir!)).toBe("RenamedQueue");
    expect(store.readProjectConfig(proj.id)?.duration).toBe(15);

    // 5. dirCache prevents non-cc_ ID hijack by project name.
    const realNonCcDir = path.join(paths.defaultDraftsDir, "legacy-real");
    const spoofNameDir = path.join(paths.defaultDraftsDir, "spoof-folder");
    mkdirSync(realNonCcDir, { recursive: true });
    mkdirSync(spoofNameDir, { recursive: true });
    writeFileSync(
      path.join(realNonCcDir, "project_config.json"),
      JSON.stringify({ id: "legacy_id", name: "RealLegacy", overlayClips: [], segments: [] }),
    );
    writeFileSync(
      path.join(spoofNameDir, "project_config.json"),
      JSON.stringify({ id: "cc_spoof", name: "legacy_id", overlayClips: [], segments: [] }),
    );
    // Warm cache by scanning spoof project first.
    expect(store.findExistingProjectDir("cc_spoof")).toBe(spoofNameDir);
    expect(store.findExistingProjectDir("legacy_id")).toBe(realNonCcDir);

    // 6. consolidateDuplicateProjects breaks ties by updatedAt, skips queued IDs, and aborts delete on copy failure.
    const tieA = path.join(paths.defaultDraftsDir, "TieA");
    const tieB = path.join(paths.defaultDraftsDir, "TieB");
    mkdirSync(path.join(tieB, "audio"), { recursive: true });
    mkdirSync(tieA, { recursive: true });
    writeFileSync(
      path.join(tieA, "project_config.json"),
      JSON.stringify({ id: "cc_tie", name: "TieA", updatedAt: "2026-01-01T00:00:00.000Z", overlayClips: [], segments: [], mediaAssets: [] }),
    );
    writeFileSync(
      path.join(tieB, "project_config.json"),
      JSON.stringify({ id: "cc_tie", name: "TieB", updatedAt: "2026-12-01T00:00:00.000Z", overlayClips: [], segments: [], mediaAssets: [] }),
    );
    writeFileSync(path.join(tieA, "keep-me.txt"), "data");
    const failCopyFs = {
      ...nodeFs,
      copyFileSync: () => {
        throw new Error("EACCES");
      },
    } as typeof nodeFs;
    const failStore = createProjectStore({ paths, settings, directLinks, fs: failCopyFs });
    expect(failStore.consolidateDuplicateProjects()).toBe(0);
    expect(existsSync(tieA)).toBe(true);
    expect(existsSync(tieB)).toBe(true);
    failStore.dispose();

    // Active writeQueue skips consolidation.
    let releaseQueue!: () => void;
    const queued = store.updateConfig(
      "cc_tie",
      async () => {
        await new Promise<void>((resolve) => {
          releaseQueue = resolve;
        });
      },
      { preserveUpdatedAt: true },
    );
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(store.consolidateDuplicateProjects()).toBe(0);
    releaseQueue();
    await queued;

    // With working fs, newer updatedAt (TieB) wins and keeps TieA's missing file.
    expect(store.consolidateDuplicateProjects()).toBe(1);
    expect(existsSync(tieB)).toBe(true);
    expect(existsSync(tieA)).toBe(false);
    expect(existsSync(path.join(tieB, "keep-me.txt"))).toBe(true);

    store.dispose();
  });
});

const TINY_PNG_BASE64 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

async function startTestApp(opts?: { parentPort?: EventEmitter }) {
  const root = makeTempDir("catcut-proj-http-");
  const appDataDir = path.join(root, "userData");
  const downloadsDir = path.join(root, "Downloads");
  mkdirSync(appDataDir, { recursive: true });
  mkdirSync(downloadsDir, { recursive: true });
  const token = "proj-http-token";
  const instance = createApp({
    appDataDir,
    resourcesDir: root,
    homedir: root,
    sessionToken: token,
    parentPort: opts?.parentPort ?? null,
    env: { LOCALAPPDATA: root, CATCUT_FORBID_LEGACY_LOAD: "1" },
  });
  const server = http.createServer(instance.app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("Expected numeric loopback port");
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const api = (urlPath: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("x-catcut-session", token);
    return fetch(`${baseUrl}${urlPath}`, { ...init, headers });
  };
  return {
    root,
    appDataDir,
    downloadsDir,
    baseUrl,
    token,
    instance,
    api,
    close: async () => {
      await new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      });
      instance.dispose();
    },
  };
}

function buildZipWithPython(zipPath: string, entries: Array<{ name: string; content: string; symlink?: boolean }>): void {
  const script = [
    "import sys, json, zipfile",
    "out_path = sys.argv[1]",
    "entries = json.loads(sys.argv[2])",
    "with zipfile.ZipFile(out_path, 'w') as z:",
    "  for e in entries:",
    "    zi = zipfile.ZipInfo(e['name'])",
    "    if e.get('symlink'):",
    "      zi.create_system = 3",
    "      zi.external_attr = (0o120777 << 16)",
    "    z.writestr(zi, e['content'])",
  ].join("\n");
  execFileSync("python", ["-c", script, zipPath, JSON.stringify(entries)], { windowsHide: true });
}

describe("Projects, History, Static & Still-Frame HTTP (Slices 3-5)", () => {
  it("round-trips all 5 sanitized legacy project fixtures without loading legacy backend", async () => {
    const ctx = await startTestApp();
    try {
      const fixtureNames = [
        "default-empty.json",
        "rich-timeline.json",
        "multi-timeline.json",
        "imported-subtitles.json",
        "legacy-unknown-fields.json",
      ];
      for (const fileName of fixtureNames) {
        const fixture = loadFixture(fileName);
        const createRes = await ctx.api("/api/projects/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: `RT-${fileName.replace(/\.json$/, "")}` }),
        });
        expect(createRes.status).toBe(200);
        const { project: created } = (await createRes.json()) as { project: Record<string, unknown> };
        const id = created.id as string;

        const { id: _id, name: _name, mediaAssets: _assets, ...savePayload } = fixture;
        const saveRes = await ctx.api(`/api/projects/${id}/save`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(savePayload),
        });
        expect(saveRes.status, fileName).toBe(200);
        const { project: saved } = (await saveRes.json()) as { project: Record<string, unknown> };
        expect(saved.projectDir).toBe(created.projectDir);
        expect(saved.draftsDir).toBe(created.draftsDir);
        expect(saved.schemaVersion).toBe(1);

        const getRes = await ctx.api(`/api/projects/${id}`);
        expect(getRes.status, fileName).toBe(200);
        const { project: loaded } = (await getRes.json()) as { project: Record<string, unknown> };
        expect(loaded.id).toBe(id);
        if (fileName === "legacy-unknown-fields.json") {
          expect(loaded.legacyCustomFlag).toBe(true);
          expect(loaded.recapMasterData).toEqual(fixture.recapMasterData);
        }
        if (fileName === "multi-timeline.json") {
          expect(loaded.timelines).toEqual(fixture.timelines);
        }
        if (fileName === "imported-subtitles.json") {
          expect(Array.isArray(loaded.importedSubtitles)).toBe(true);
          expect((loaded.importedSubtitles as Array<Record<string, unknown>>)[0]).not.toHaveProperty("rawContent");
        }
      }

      // Malformed core field rejected with 400 and clear error message.
      const badCreate = await ctx.api("/api/projects/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "BadSave" }),
      });
      const { project: badProj } = (await badCreate.json()) as { project: { id: string } };
      const badSave = await ctx.api(`/api/projects/${badProj.id}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ duration: "not-a-number" }),
      });
      expect(badSave.status).toBe(400);
      expect(String(((await badSave.json()) as { error: string }).error)).toMatch(/duration/i);
      expect(ctx.instance.isLegacyLoaded()).toBe(false);
    } finally {
      await ctx.close();
    }
  });

  it("supports raw upload-stream, base64 upload, cache endpoints, zoom, touch-open, duplicate, rename, audit, and live DirectLinkRegistry sync", async () => {
    const ctx = await startTestApp();
    try {
      const externalFile = path.join(ctx.root, "ext-direct.png");
      writeFileSync(externalFile, Buffer.from(TINY_PNG_BASE64.split(",")[1]!, "base64"));

      const createRes = await ctx.api("/api/projects/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "LifecycleProj" }),
      });
      const { project: created } = (await createRes.json()) as { project: { id: string; projectDir: string } };
      const id = created.id;

      // Raw binary upload-stream (not pre-consumed by JSON parser).
      const rawBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const streamRes = await ctx.api(`/api/projects/${id}/upload-stream?name=raw.png&type=image`, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: rawBytes,
      });
      expect(streamRes.status).toBe(200);
      const streamBody = (await streamRes.json()) as { success: boolean; asset: { filePath: string; url: string } };
      expect(streamBody.success).toBe(true);
      expect(readFileSync(streamBody.asset.filePath)).toEqual(rawBytes);

      // Static project asset serving & traversal blocking.
      const staticRes = await ctx.api(streamBody.asset.url);
      expect(staticRes.status).toBe(200);
      expect(Buffer.from(await staticRes.arrayBuffer())).toEqual(rawBytes);
      expect((await ctx.api(`/projects/${id}/..%2f..%2fserver_config.json`)).status).toBe(403);
      expect((await ctx.api(`/projects/${id}/images/does-not-exist.png`)).status).toBe(404);

      // Symlinked project directory outside draftsDir returns 403 instead of falling through to static serveDir.
      const outsideProj = path.join(ctx.root, "OutsideProj");
      mkdirSync(outsideProj, { recursive: true });
      writeFileSync(path.join(outsideProj, "secret.txt"), "top-secret", "utf8");
      const symlinkProjId = "cc_symlink_escape";
      const symlinkProjPath = path.join(path.dirname(created.projectDir), symlinkProjId);
      let linkedProj = false;
      try {
        symlinkSync(outsideProj, symlinkProjPath, process.platform === "win32" ? "junction" : "dir");
        linkedProj = true;
      } catch {
        // Host may disallow junctions/symlinks.
      }
      if (linkedProj) {
        const escRes = await ctx.api(`/projects/${symlinkProjId}/secret.txt`);
        expect(escRes.status).toBe(403);
      }

      // Base64 upload.
      const b64Res = await ctx.api(`/api/projects/${id}/upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "b64.png", base64: TINY_PNG_BASE64, type: "image" }),
      });
      expect(b64Res.status).toBe(200);

      // Cache endpoints.
      expect(
        (
          await ctx.api(`/api/projects/${id}/cache/waveform`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ key: "wf_1", peaks: [0.1, 0.5, 0.9], duration: 3 }),
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await ctx.api(`/api/projects/${id}/cache/filmstrip`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ key: "fs_1", dataUrl: TINY_PNG_BASE64 }),
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await ctx.api(`/api/projects/${id}/cache/bootstrap`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ key: "bs_1", dataUrl: TINY_PNG_BASE64 }),
          })
        ).status,
      ).toBe(200);

      const manifestRes = await ctx.api(`/api/projects/${id}/cache/manifest`);
      expect(manifestRes.status).toBe(200);
      const manifest = (await manifestRes.json()) as { filmstrips: string[]; waveforms: string[]; bootstraps: string[] };
      expect(manifest.filmstrips).toContain("fs_1");
      expect(manifest.waveforms).toContain("wf_1");
      expect(manifest.bootstraps).toContain("bs_1");

      // Filmstrip served from RAM cache with immutable Cache-Control.
      const fsStatic = await ctx.api(`/projects/${id}/cache/filmstrips/fs_1.jpg`);
      expect(fsStatic.status).toBe(200);
      expect(fsStatic.headers.get("cache-control")).toContain("immutable");

      expect((await ctx.api(`/api/projects/${id}/cache-info`)).status).toBe(200);
      expect((await ctx.api(`/api/projects/${id}/clear-cache`, { method: "POST" })).status).toBe(200);

      // touch-open & timeline-zoom.
      expect((await ctx.api(`/api/projects/${id}/touch-open`, { method: "POST" })).status).toBe(200);
      expect(
        (
          await ctx.api(`/api/projects/${id}/timeline-zoom`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ timelineZoom: 2.5 }),
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await ctx.api(`/api/projects/${id}/timeline-zoom`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ timelineZoom: -1 }),
          })
        ).status,
      ).toBe(400);

      // link-media immediately authorizes /api/media/stream; delete-asset revokes it.
      const linkRes = await ctx.api(`/api/projects/${id}/link-media`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filePath: externalFile, type: "image" }),
      });
      expect(linkRes.status).toBe(200);
      const { asset: linked } = (await linkRes.json()) as { asset: { id: string; url: string } };
      expect((await ctx.api(linked.url)).status).toBe(200);

      const delAssetRes = await ctx.api(`/api/projects/${id}/delete-asset`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId: linked.id, url: linked.url }),
      });
      expect(delAssetRes.status).toBe(200);
      expect((await ctx.api(linked.url)).status).toBe(403);
      // Direct-linked source file must NEVER be deleted from disk.
      expect(existsSync(externalFile)).toBe(true);

      // Relink, verify stream works, audit-media & proxy-status, duplicate, rename, then delete revokes link.
      const relinkRes = await ctx.api(`/api/projects/${id}/link-media`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filePath: externalFile, type: "image" }),
      });
      const { asset: relinked } = (await relinkRes.json()) as { asset: { url: string } };
      expect((await ctx.api(relinked.url)).status).toBe(200);

      expect((await ctx.api(`/api/projects/${id}/audit-media`)).status).toBe(200);
      expect((await ctx.api(`/api/projects/${id}/proxy-status`)).status).toBe(200);

      const dupRes = await ctx.api(`/api/projects/${id}/duplicate`, { method: "POST" });
      expect(dupRes.status).toBe(200);
      const { project: dup } = (await dupRes.json()) as { project: { id: string } };

      const renameRes = await ctx.api(`/api/projects/${id}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "RenamedProj" }),
      });
      expect(renameRes.status).toBe(200);
      expect(((await renameRes.json()) as { project: { name: string } }).project.name).toBe("RenamedProj");

      expect((await ctx.api(`/api/projects/${dup.id}`, { method: "DELETE" })).status).toBe(200);
      expect((await ctx.api(`/api/projects/${id}`, { method: "DELETE" })).status).toBe(200);
      expect((await ctx.api(relinked.url)).status).toBe(403);

      // footage_hub static route resolves cleanly inside Footage Projects root.
      const footageProjDir = path.join(ctx.appDataDir, "Footage Projects", "fp_1");
      mkdirSync(footageProjDir, { recursive: true });
      writeFileSync(path.join(footageProjDir, "clip.txt"), "footage-ok", "utf8");
      const footageRes = await ctx.api("/projects/footage_hub/fp_1/clip.txt");
      expect(footageRes.status).toBe(200);
      expect(await footageRes.text()).toBe("footage-ok");
      expect(ctx.instance.isLegacyLoaded()).toBe(false);
    } finally {
      await ctx.close();
    }
  });

  it("handles history CRUD, clipping snapshot bootstrap, and rejects traversal", async () => {
    const ctx = await startTestApp();
    try {
      const createRes = await ctx.api("/api/projects/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "HistProj" }),
      });
      const { project: created } = (await createRes.json()) as { project: { id: string } };
      const id = created.id;

      await ctx.api(`/api/projects/${id}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          duration: 8,
          overlayClips: [{ id: "cut_1", type: "video", trackIndex: 1, assetId: "a1" }],
        }),
      });

      const listRes = await ctx.api(`/api/projects/${id}/history/clipping`);
      expect(listRes.status).toBe(200);
      const listBody = (await listRes.json()) as { history: Array<{ id: string }> };
      expect(listBody.history).toHaveLength(1);
      const historyId = listBody.history[0]!.id;

      const getRes = await ctx.api(`/api/projects/${id}/history/clipping/${historyId}`);
      expect(getRes.status).toBe(200);
      expect(((await getRes.json()) as { id: string }).id).toBe(historyId);

      // Traversal rejected before hitting disk (raw wire requests avoid WHATWG URL dot-segment folding).
      const rawGetStatus = (rawPath: string) =>
        new Promise<number>((resolve, reject) => {
          const req = http.request(
            { hostname: "127.0.0.1", port: Number(new URL(ctx.baseUrl).port), path: rawPath, method: "GET", headers: { "x-catcut-session": ctx.token } },
            (res) => {
              res.resume();
              resolve(res.statusCode ?? 0);
            },
          );
          req.on("error", reject);
          req.end();
        });
      expect(await rawGetStatus(`/api/projects/${id}/history/..`)).toBe(400);
      expect(await rawGetStatus(`/api/projects/${id}/history/%2e%2e`)).toBe(400);
      expect(await rawGetStatus(`/api/projects/${id}/history/clipping/..%2fsecret`)).toBe(400);

      expect((await ctx.api(`/api/projects/${id}/history/clipping/${historyId}`, { method: "DELETE" })).status).toBe(200);
      expect((await ctx.api(`/api/projects/${id}/history/clipping/${historyId}`)).status).toBe(404);
      expect((await ctx.api(`/api/projects/${id}/history/clipping`, { method: "DELETE" })).status).toBe(200);
      expect(ctx.instance.isLegacyLoaded()).toBe(false);
    } finally {
      await ctx.close();
    }
  });

  it("hardens import-zip against traversal, null-byte, and symlink/junction entries while importing valid project ZIPs", async () => {
    const ctx = await startTestApp();
    try {
      const evilTraversalZip = path.join(ctx.root, "evil-traversal.zip");
      buildZipWithPython(evilTraversalZip, [{ name: "../evil.txt", content: "boom" }]);
      const traversalRes = await ctx.api("/api/projects/import-zip", {
        method: "POST",
        headers: { "Content-Type": "application/zip" },
        body: readFileSync(evilTraversalZip),
      });
      expect(traversalRes.status).toBe(400);

      const evilAbsZip = path.join(ctx.root, "evil-abs.zip");
      buildZipWithPython(evilAbsZip, [{ name: "/etc/passwd", content: "boom" }]);
      expect(
        (
          await ctx.api("/api/projects/import-zip", {
            method: "POST",
            headers: { "Content-Type": "application/zip" },
            body: readFileSync(evilAbsZip),
          })
        ).status,
      ).toBe(400);

      const evilDriveZip = path.join(ctx.root, "evil-drive.zip");
      buildZipWithPython(evilDriveZip, [{ name: "C:\\Windows\\evil.txt", content: "boom" }]);
      expect(
        (
          await ctx.api("/api/projects/import-zip", {
            method: "POST",
            headers: { "Content-Type": "application/zip" },
            body: readFileSync(evilDriveZip),
          })
        ).status,
      ).toBe(400);

      const evilSymlinkZip = path.join(ctx.root, "evil-symlink.zip");
      buildZipWithPython(evilSymlinkZip, [
        { name: "project_config.json", content: "{}" },
        { name: "link.txt", content: "C:/Windows/win.ini", symlink: true },
      ]);
      expect(
        (
          await ctx.api("/api/projects/import-zip", {
            method: "POST",
            headers: { "Content-Type": "application/zip" },
            body: readFileSync(evilSymlinkZip),
          })
        ).status,
      ).toBe(400);

      // Direct null-byte listing check before extraction.
      await expect(
        inspectZipEntries("fake.zip", {
          execFile: ((_bin: string, args: string[], _opts: unknown, cb: (err: Error | null, stdout: string, stderr: string) => void) => {
            cb(null, args[0] === "-tvf" ? "-rw-r--r-- 0 0 0 1 Jan 1 1980 a.txt\n" : "bad\0name.txt\n", "");
          }) as never,
        }),
      ).rejects.toThrow(/unsafe entry path/i);

      // Post-extraction symlink/junction walk defense.
      const staging = path.join(ctx.root, "staging-symlink");
      const target = path.join(ctx.root, "outside-target");
      mkdirSync(staging, { recursive: true });
      mkdirSync(target, { recursive: true });
      writeFileSync(path.join(target, "secret.txt"), "secret", "utf8");
      symlinkSync(target, path.join(staging, "junction-dir"), process.platform === "win32" ? "junction" : "dir");
      expect(() => collectAndVerifyExtractedFiles(staging)).toThrow(/symlink|junction/i);

      // Valid project ZIP imports cleanly and strips untrusted filePath/isDirectLink.
      const validZip = path.join(ctx.root, "valid-proj.zip");
      const pngBytes = Buffer.from(TINY_PNG_BASE64.split(",")[1]!, "base64").toString("latin1");
      buildZipWithPython(validZip, [
        {
          name: "project_config.json",
          content: JSON.stringify({
            id: "cc_old",
            name: "ZipDemo",
            duration: 5,
            mediaAssets: [
              {
                id: "asset_zip_1",
                type: "image",
                name: "frame.png",
                url: "/projects/cc_old/images/frame.png",
                filePath: "C:\\Windows\\win.ini",
                isDirectLink: true,
              },
            ],
            overlayClips: [{ id: "c1", type: "image", url: "/projects/cc_old/images/frame.png" }],
          }),
        },
        { name: "images/frame.png", content: pngBytes },
      ]);
      const validRes = await ctx.api("/api/projects/import-zip", {
        method: "POST",
        headers: { "Content-Type": "application/zip", "x-project-name": "ImportedZip" },
        body: readFileSync(validZip),
      });
      expect(validRes.status).toBe(200);
      const imported = (await validRes.json()) as {
        success: boolean;
        projectId: string;
        project: { schemaVersion: number; mediaAssets: Array<Record<string, unknown>> };
      };
      expect(imported.success).toBe(true);
      expect(imported.project.schemaVersion).toBe(1);
      expect(imported.project.mediaAssets[0]?.filePath).toBeUndefined();
      expect(imported.project.mediaAssets[0]?.isDirectLink).toBeUndefined();
      expect(imported.project.mediaAssets[0]?.url).toBe(`/projects/${imported.projectId}/images/frame.png`);
      expect(ctx.instance.isLegacyLoaded()).toBe(false);
    } finally {
      await ctx.close();
    }
  });

  it("export-still-frame accepts utilityProcess-approved dir, rejects unapproved/symlink targets with 403, and imports into project", async () => {
    const parentPort = new EventEmitter();
    const ctx = await startTestApp({ parentPort });
    try {
      const pickedDir = path.join(ctx.root, "picked-dir");
      const unapprovedDir = path.join(ctx.root, "evil-outside");
      mkdirSync(pickedDir, { recursive: true });
      mkdirSync(unapprovedDir, { recursive: true });

      // Default Downloads works.
      const defRes = await ctx.api("/api/export-still-frame", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ base64: TINY_PNG_BASE64, fileName: "shot.png" }),
      });
      expect(defRes.status).toBe(200);
      const defBody = (await defRes.json()) as { filePath: string };
      expect(defBody.filePath.startsWith(nodeFs.realpathSync.native(ctx.downloadsDir))).toBe(true);
      expect(existsSync(defBody.filePath)).toBe(true);

      // Unapproved root returns 403.
      const deniedRes = await ctx.api("/api/export-still-frame", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ base64: TINY_PNG_BASE64, fileName: "bad.png", targetPath: unapprovedDir }),
      });
      expect(deniedRes.status).toBe(403);

      // Simulate main -> utilityProcess approval message.
      parentPort.emit("message", { data: { type: APPROVE_EXPORT_DIR_MESSAGE_TYPE, dir: pickedDir } });

      const createRes = await ctx.api("/api/projects/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "StillProj" }),
      });
      const { project: created } = (await createRes.json()) as { project: { id: string; projectDir: string } };

      const approvedRes = await ctx.api("/api/export-still-frame", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          base64: TINY_PNG_BASE64,
          fileName: "picked.png",
          targetPath: pickedDir,
          projectId: created.id,
          importProject: true,
          width: 1920,
          height: 1080,
        }),
      });
      expect(approvedRes.status).toBe(200);
      const approvedBody = (await approvedRes.json()) as {
        filePath: string;
        projectUrl: string;
        asset: { width: number; height: number };
      };
      expect(existsSync(approvedBody.filePath)).toBe(true);
      expect(approvedBody.projectUrl).toContain(`/projects/${created.id}/images/`);
      expect(approvedBody.asset.width).toBe(1920);
      expect((globalThis as { __catcutApprovedExportDirs?: unknown }).__catcutApprovedExportDirs).toBeUndefined();

      // Symlink escaping approved root returns 403.
      const linkDir = path.join(pickedDir, "escape-link");
      symlinkSync(unapprovedDir, linkDir, process.platform === "win32" ? "junction" : "dir");
      const symRes = await ctx.api("/api/export-still-frame", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ base64: TINY_PNG_BASE64, fileName: "esc.png", targetPath: linkDir }),
      });
      expect(symRes.status).toBe(403);
      expect(ctx.instance.isLegacyLoaded()).toBe(false);
    } finally {
      await ctx.close();
    }
  });

  it("startServer triggers consolidateDuplicateProjects on startup timer", async () => {
    const root = makeTempDir("catcut-start-consol-");
    const appDataDir = path.join(root, "userData");
    const draftsDir = path.join(root, "MyCut", "User Data", "Projects");
    const masterDir = path.join(draftsDir, "Main");
    const dupDir = path.join(draftsDir, "Main (1)");
    mkdirSync(appDataDir, { recursive: true });
    mkdirSync(masterDir, { recursive: true });
    mkdirSync(dupDir, { recursive: true });
    writeFileSync(
      path.join(masterDir, "project_config.json"),
      JSON.stringify({ id: "cc_boot_dup", name: "Main", overlayClips: [{ id: "c1" }], segments: [], mediaAssets: [] }),
      "utf8",
    );
    writeFileSync(
      path.join(dupDir, "project_config.json"),
      JSON.stringify({ id: "cc_boot_dup", name: "Main (1)", overlayClips: [], segments: [], mediaAssets: [] }),
      "utf8",
    );

    const started = await startServer({
      port: 0,
      appDataDir,
      resourcesDir: root,
      homedir: root,
      startupCleanupDelayMs: 60_000,
      projectConsolidationDelayMs: 20,
      env: { LOCALAPPDATA: root, CATCUT_FORBID_LEGACY_LOAD: "1" },
    });
    try {
      await vi.waitFor(
        () => {
          expect(existsSync(masterDir)).toBe(true);
          expect(existsSync(dupDir)).toBe(false);
        },
        { timeout: 2000, interval: 20 },
      );
      expect(started.isLegacyLoaded()).toBe(false);
    } finally {
      await started.close();
    }
  });

  it("enforces security & lifecycle regressions across media auth, link-media, import-zip, delete-asset, upload-stream, cache, still-frame, and history", async () => {
    const ctx = await startTestApp();
    try {
      const createRes = await ctx.api("/api/projects/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "SecRegProj" }),
      });
      const { project: created } = (await createRes.json()) as { project: { id: string; projectDir: string } };
      const id = created.id;

      // Unauthorized, UNC, and ADS paths denied on filmstrip-extract, generate-waveform, and media-timing.
      const unauthFile = path.join(ctx.root, "unauth.mp4");
      writeFileSync(unauthFile, "secret-video");
      for (const badPath of [
        `/api/media/stream?path=${encodeURIComponent(unauthFile)}`,
        "\\\\evil\\share\\a.mp4",
        `${unauthFile}:ads`,
      ]) {
        expect(
          (
            await ctx.api(`/api/projects/${id}/filmstrip-extract`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ videoUrl: badPath, items: [{ key: "k1", timestamp: 0 }] }),
            })
          ).status,
        ).toBe(403);
        expect(
          (
            await ctx.api(`/api/projects/${id}/cache/generate-waveform`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ mediaUrl: badPath }),
            })
          ).status,
        ).toBe(403);
        expect(
          (await ctx.api(`/api/projects/${id}/media-timing?videoUrl=${encodeURIComponent(badPath)}`)).status,
        ).toBe(403);
      }

      // link-media rejects symlink targeting non-media file.
      const secretTxt = path.join(ctx.root, "secret.txt");
      writeFileSync(secretTxt, "top-secret");
      const mediaSymlink = path.join(ctx.root, "fake.mp4");
      symlinkSync(secretTxt, mediaSymlink, "file");
      expect(
        (
          await ctx.api(`/api/projects/${id}/link-media`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ filePath: mediaSymlink, type: "video" }),
          })
        ).status,
      ).toBe(400);

      // inspectZipEntries enforces -/d mode, entry cap, and uncompressed size cap.
      await expect(
        inspectZipEntries("fake.zip", {
          execFile: ((_bin: string, _args: string[], _opts: unknown, cb: (err: Error | null, stdout: string, stderr: string) => void) => {
            cb(null, "brw-r--r-- 0 0 0 1 Jan 1 1980 dev\n", "");
          }) as never,
        }),
      ).rejects.toThrow(/disallowed entry type/i);
      await expect(
        inspectZipEntries("fake.zip", {
          maxEntries: 1,
          execFile: ((_bin: string, args: string[], _opts: unknown, cb: (err: Error | null, stdout: string, stderr: string) => void) => {
            cb(
              null,
              args[0] === "-tvf"
                ? "-rw-r--r-- 0 0 0 1 Jan 1 1980 a.txt\n-rw-r--r-- 0 0 0 1 Jan 1 1980 b.txt\n"
                : "a.txt\nb.txt\n",
              "",
            );
          }) as never,
        }),
      ).rejects.toThrow(/entry count/i);
      await expect(
        inspectZipEntries("fake.zip", {
          maxUncompressedBytes: 10,
          execFile: ((_bin: string, args: string[], _opts: unknown, cb: (err: Error | null, stdout: string, stderr: string) => void) => {
            cb(null, args[0] === "-tvf" ? "-rw-r--r-- 0 0 0 11 Jan 1 1980 big.bin\n" : "big.bin\n", "");
          }) as never,
        }),
      ).rejects.toThrow(/uncompressed size/i);
      // Both bsdtar (parts[4]) and GNU tar (parts[2] with YYYY-MM-DD in parts[3]) parse byte sizes cleanly.
      await expect(
        inspectZipEntries("fake.zip", {
          maxUncompressedBytes: 10,
          execFile: ((_bin: string, args: string[], _opts: unknown, cb: (err: Error | null, stdout: string, stderr: string) => void) => {
            cb(null, args[0] === "-tvf" ? "-rw-r--r-- user/group 10 2026-01-01 12:00 ok.bin\n" : "ok.bin\n", "");
          }) as never,
        }),
      ).resolves.toEqual(["ok.bin"]);
      await expect(
        inspectZipEntries("fake.zip", {
          maxUncompressedBytes: 10,
          execFile: ((_bin: string, args: string[], _opts: unknown, cb: (err: Error | null, stdout: string, stderr: string) => void) => {
            cb(null, args[0] === "-tvf" ? "-rw-r--r-- user/group 11 2026-01-01 12:00 big.bin\n" : "big.bin\n", "");
          }) as never,
        }),
      ).rejects.toThrow(/uncompressed size/i);

      // Aborted streamRequestToFile removes partial temp file.
      const abortedDest = path.join(ctx.root, "aborted.zip");
      const fakeReq = Object.assign(new PassThrough(), { headers: {}, complete: false }) as never;
      const streamPromise = streamRequestToFile(fakeReq, abortedDest, nodeFs);
      (fakeReq as PassThrough).write("partial");
      (fakeReq as PassThrough).emit("aborted");
      await expect(streamPromise).rejects.toThrow(/aborted/i);
      expect(existsSync(abortedDest)).toBe(false);

      // Pre-aborted request rejects immediately without creating a temp file.
      const preAbortedDest = path.join(ctx.root, "pre-aborted.zip");
      const preAbortedReq = Object.assign(new PassThrough(), { headers: {}, aborted: true, complete: false }) as never;
      await expect(streamRequestToFile(preAbortedReq, preAbortedDest, nodeFs)).rejects.toThrow(/aborted/i);
      expect(existsSync(preAbortedDest)).toBe(false);

      // import-zip recursively strips filePath/isDirectLink/localUrl and unmatched /api/media/stream URLs.
      const deepZip = path.join(ctx.root, "deep-strip.zip");
      buildZipWithPython(deepZip, [
        {
          name: "project_config.json",
          content: JSON.stringify({
            id: "old_deep",
            name: "DeepStrip",
            duration: 5,
            importedAudio: [{ id: "aud1", filePath: unauthFile, localUrl: "file:///x", url: "/api/media/stream?path=C%3A%5Cx.mp3" }],
            segments: [{ id: "seg1", nested: { filePath: unauthFile, isDirectLink: true }, url: "/api/media/stream?path=C%3A%5Cx.mp4" }],
            timelines: [
              {
                id: "tl1",
                mediaAssets: [{ id: "a1", filePath: unauthFile, isDirectLink: true, localUrl: "file:///y", thumbnailUrl: "/api/media/stream?path=C%3A%5Ct.png", canonicalPoster: "/api/media/stream?path=C%3A%5Cp.png" }],
                overlayClips: [{ id: "c1", filePath: unauthFile, originalUrl: "/api/media/stream?path=C%3A%5Cc.mp4" }],
                segments: [{ id: "s1", filePath: unauthFile }],
              },
            ],
          }),
        },
      ]);
      const deepRes = await ctx.api("/api/projects/import-zip", {
        method: "POST",
        headers: { "Content-Type": "application/zip" },
        body: readFileSync(deepZip),
      });
      expect(deepRes.status).toBe(200);
      const deepProj = JSON.stringify(((await deepRes.json()) as { project: unknown }).project);
      expect(deepProj).not.toContain('"isDirectLink"');
      expect(deepProj).not.toContain('"localUrl"');
      expect(deepProj).not.toContain("/api/media/stream");
      expect(deepProj).not.toContain(JSON.stringify(unauthFile));

      // Malformed project_config.json in ZIP returns 400 and cleans up newly created project directory.
      const draftsRoot = path.dirname(created.projectDir);
      const beforeDirs = readdirSync(draftsRoot);
      const badCfgZip = path.join(ctx.root, "bad-cfg.zip");
      buildZipWithPython(badCfgZip, [
        { name: "project_config.json", content: JSON.stringify({ id: "bad", name: "BadZip", duration: "not-a-number" }) },
      ]);
      const badZipRes = await ctx.api("/api/projects/import-zip", {
        method: "POST",
        headers: { "Content-Type": "application/zip" },
        body: readFileSync(badCfgZip),
      });
      expect(badZipRes.status).toBe(400);
      expect(readdirSync(draftsRoot)).toEqual(beforeDirs);

      // delete-asset refuses unmatched /project_config.json and removes matched URL-only entries.
      const origRes = await ctx.api(`/api/projects/${id}/upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "del-me.png", base64: TINY_PNG_BASE64, type: "image" }),
      });
      const { asset: uploaded } = (await origRes.json()) as { asset: { id: string; url: string; filePath: string } };
      await ctx.api(`/api/projects/${id}/delete-asset`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: "/project_config.json" }),
      });
      expect(existsSync(path.join(created.projectDir, "project_config.json"))).toBe(true);
      await ctx.api(`/api/projects/${id}/delete-asset`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: uploaded.url }),
      });
      expect(existsSync(uploaded.filePath)).toBe(false);
      const afterDel = (await (await ctx.api(`/api/projects/${id}`)).json()) as { project: { mediaAssets: Array<{ id: string }> } };
      expect(afterDel.project.mediaAssets.find((a) => a.id === uploaded.id)).toBeUndefined();

      // upload-stream preserves existing file on abort and leaves no .tmp_* file.
      const keepRes = await ctx.api(`/api/projects/${id}/upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "keep.png", base64: TINY_PNG_BASE64, type: "image" }),
      });
      const { asset: keepAsset } = (await keepRes.json()) as { asset: { filePath: string } };
      const origBytes = readFileSync(keepAsset.filePath);
      await new Promise<void>((resolve) => {
        const req = http.request(
          {
            hostname: "127.0.0.1",
            port: Number(new URL(ctx.baseUrl).port),
            path: `/api/projects/${id}/upload-stream?name=keep.png&type=image`,
            method: "POST",
            headers: { "x-catcut-session": ctx.token, "Content-Length": "500" },
          },
          () => resolve(),
        );
        req.on("error", () => resolve());
        req.write("partial");
        setTimeout(() => {
          req.destroy();
          resolve();
        }, 20);
      });
      await vi.waitFor(
        () => {
          expect(readdirSync(path.dirname(keepAsset.filePath)).some((n) => n.startsWith(".tmp_"))).toBe(false);
        },
        { timeout: 2000, interval: 25 },
      );
      expect(existsSync(keepAsset.filePath)).toBe(true);
      expect(readFileSync(keepAsset.filePath)).toEqual(origBytes);

      // Filmstrip filename with spaces serves 200; clear-cache evicts RAM cache; nonexistent IDs return 404 without ghost dirs.
      expect(
        (
          await ctx.api(`/api/projects/${id}/cache/filmstrip`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ key: "frame with space", dataUrl: TINY_PNG_BASE64 }),
          })
        ).status,
      ).toBe(200);
      expect((await ctx.api(`/projects/${id}/cache/filmstrips/frame%20with%20space.jpg`)).status).toBe(200);
      expect((await ctx.api(`/api/projects/${id}/clear-cache`, { method: "POST" })).status).toBe(200);
      expect((await ctx.api(`/projects/${id}/cache/filmstrips/frame%20with%20space.jpg`)).status).toBe(404);

      const ghostId = "cc_does_not_exist_999";
      for (const [method, urlPath] of [
        ["POST", `/api/projects/${ghostId}/clear-cache`],
        ["DELETE", `/api/projects/${ghostId}/delete-asset`],
        ["GET", `/api/projects/${ghostId}/cache-info`],
        ["GET", `/api/projects/${ghostId}/cache/manifest`],
        ["POST", `/api/projects/${ghostId}/cache/waveform`],
        ["POST", `/api/projects/${ghostId}/cache/filmstrip`],
        ["POST", `/api/projects/${ghostId}/cache/bootstrap`],
      ] as const) {
        const res = await ctx.api(urlPath, {
          method,
          headers: { "Content-Type": "application/json" },
          body: method === "GET" ? undefined : JSON.stringify({}),
        });
        expect(res.status, `${method} ${urlPath}`).toBe(404);
      }
      expect(existsSync(path.join(draftsRoot, ghostId))).toBe(false);

      // still-frame-router rejects svg+xml, empty base64, CON.png, and invalid projectId before writing primary file.
      const dlFilesBefore = readdirSync(ctx.downloadsDir);
      expect(
        (
          await ctx.api("/api/export-still-frame", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ base64: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=", fileName: "svg.png" }),
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await ctx.api("/api/export-still-frame", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ base64: "data:image/png;base64,", fileName: "empty.png" }),
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await ctx.api("/api/export-still-frame", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ base64: TINY_PNG_BASE64, fileName: "CON.png" }),
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await ctx.api("/api/export-still-frame", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              base64: TINY_PNG_BASE64,
              fileName: "orphan.png",
              importProject: true,
              projectId: "nonexistent_proj",
            }),
          })
        ).status,
      ).toBe(404);
      expect(readdirSync(ctx.downloadsDir)).toEqual(dlFilesBefore);

      // history-router rejects symlinks inside history/.
      const histTypeDir = path.join(created.projectDir, "history", "clipping");
      mkdirSync(histTypeDir, { recursive: true });
      symlinkSync(secretTxt, path.join(histTypeDir, "manifest.json"), "file");
      expect((await ctx.api(`/api/projects/${id}/history/clipping`)).status).toBe(403);
      symlinkSync(secretTxt, path.join(histTypeDir, "gen_sym1.json"), "file");
      expect((await ctx.api(`/api/projects/${id}/history/clipping/sym1`)).status).toBe(403);

      // generate-waveform unlinks tmpRaw on FFmpeg failure; filmstrip-extract kills active child on abort.
      const h = makeHarness();
      const proj2 = h.store.createProject("CleanupProj");
      const clip2 = path.join(proj2.projectDir!, "videos", "clip.mp4");
      writeFileSync(clip2, "mp4");
      const spawned: Array<{ args: string[]; killed: boolean }> = [];
      const filmstripTelemetry = createFilmstripTelemetryStore();
      const handle = createProjectsRouter({
        paths: h.paths,
        settings: h.settings,
        projectStore: h.store,
        directLinks: h.directLinks,
        filmstripTelemetry,
        mediaProbe: {
          probeVideo: async () => null,
          probeVideoSync: () => null,
          probeDuration: async () => null,
          probeTiming: async () => {
            await new Promise((resolve) => setTimeout(resolve, 120));
            return { fps: 30, fpsNum: 30, fpsDen: 1, nbFrames: 30, isVfr: false, startTime: 0, duration: 1 };
          },
        },
        runtime: { getFFmpegBin: () => "ffmpeg", getFFprobeBin: () => "ffprobe", getSpawnEnv: () => ({}) },
        spawn: ((_bin: string, args: string[]) => {
          const rec = { args, killed: false };
          spawned.push(rec);
          const proc = Object.assign(new EventEmitter(), {
            stdout: new EventEmitter(),
            kill: () => {
              rec.killed = true;
              setImmediate(() => proc.emit("close", 1));
              return true;
            },
          });
          const outArg = args[args.length - 1]!;
          if (outArg.endsWith(".raw")) {
            mkdirSync(path.dirname(outArg), { recursive: true });
            writeFileSync(outArg, "partial-raw");
            setImmediate(() => proc.emit("close", 1));
          }
          return proc as never;
        }) as never,
      });
      const srv = http.createServer(express().use(handle.router));
      await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
      const port = (srv.address() as { port: number }).port;
      try {
        const wfRes = await fetch(`http://127.0.0.1:${port}/api/projects/${proj2.id}/cache/generate-waveform`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mediaUrl: `/projects/${proj2.id}/videos/clip.mp4` }),
        });
        expect(wfRes.status).toBe(500);
        const wfDir = path.join(proj2.projectDir!, "cache", "waveforms");
        expect(readdirSync(wfDir).filter((n) => n.endsWith(".raw"))).toEqual([]);

        await new Promise<void>((resolve) => {
          const body = JSON.stringify({
            videoUrl: `/projects/${proj2.id}/videos/clip.mp4`,
            items: [{ key: "abort_1", timestamp: 0 }],
          });
          const req = http.request(
            {
              hostname: "127.0.0.1",
              port,
              path: `/api/projects/${proj2.id}/filmstrip-extract`,
              method: "POST",
              headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) },
            },
            () => resolve(),
          );
          req.on("error", () => resolve());
          req.write(body);
          req.end();
          setTimeout(() => {
            req.destroy();
            resolve();
          }, 50);
        });
        await vi.waitFor(
          () => {
            expect(filmstripTelemetry.snapshot().ffmpegAborts).toBeGreaterThanOrEqual(1);
          },
          { timeout: 2000, interval: 25 },
        );
        expect(spawned.some((s) => s.killed)).toBe(false);
        expect(filmstripTelemetry.snapshot().completedRequests).toBe(0);

        // Also confirm abort during active FFmpeg kills child without incrementing completedRequests.
        const handle2 = createProjectsRouter({
          paths: h.paths,
          settings: h.settings,
          projectStore: h.store,
          directLinks: h.directLinks,
          filmstripTelemetry,
          runtime: { getFFmpegBin: () => "ffmpeg", getFFprobeBin: () => "ffprobe", getSpawnEnv: () => ({}) },
          spawn: ((_bin: string, args: string[]) => {
            const rec = { args, killed: false };
            spawned.push(rec);
            const proc = Object.assign(new EventEmitter(), {
              stdout: new EventEmitter(),
              kill: () => {
                rec.killed = true;
                setImmediate(() => proc.emit("close", 1));
                return true;
              },
            });
            return proc as never;
          }) as never,
        });
        const srv2 = http.createServer(express().use(handle2.router));
        await new Promise<void>((resolve) => srv2.listen(0, "127.0.0.1", resolve));
        const port2 = (srv2.address() as { port: number }).port;
        try {
          await new Promise<void>((resolve) => {
            const body = JSON.stringify({
              videoUrl: `/projects/${proj2.id}/videos/clip.mp4`,
              items: [{ key: "abort_2", timestamp: 0 }],
            });
            const req = http.request(
              {
                hostname: "127.0.0.1",
                port: port2,
                path: `/api/projects/${proj2.id}/filmstrip-extract`,
                method: "POST",
                headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) },
              },
              () => resolve(),
            );
            req.on("error", () => resolve());
            req.write(body);
            req.end();
            setTimeout(() => {
              req.destroy();
              resolve();
            }, 50);
          });
          await vi.waitFor(
            () => {
              expect(spawned.some((s) => s.killed)).toBe(true);
            },
            { timeout: 2000, interval: 20 },
          );
          expect(filmstripTelemetry.snapshot().completedRequests).toBe(0);
        } finally {
          await new Promise<void>((resolve) => {
            srv2.closeAllConnections?.();
            srv2.close(() => resolve());
          });
          handle2.dispose();
        }
      } finally {
        await new Promise<void>((resolve) => {
          srv.closeAllConnections?.();
          srv.close(() => resolve());
        });
        handle.dispose();
        h.store.dispose();
      }
    } finally {
      await ctx.close();
    }
  });

  it("probes video and audio metadata asynchronously on upload-stream and link-media without probeVideoSync", async () => {
    const h = makeHarness();
    const proj = h.store.createProject("AsyncProbeProj");
    const syncCalls: string[] = [];
    const videoProbeCalls: string[] = [];
    const durationProbeCalls: string[] = [];
    const handle = createProjectsRouter({
      paths: h.paths,
      settings: h.settings,
      projectStore: h.store,
      directLinks: h.directLinks,
      mediaProbe: {
        probeVideo: async (filePath) => {
          videoProbeCalls.push(filePath);
          return {
            codedW: 1920,
            codedH: 1080,
            displayW: 1920,
            displayH: 1080,
            rotation: 0,
            sar: "1:1",
            codec: "h264",
            profile: "high",
            pixFmt: "yuv420p",
            fps: 60,
            avgFps: 60,
            fpsNum: 60,
            fpsDen: 1,
            nbFrames: 240,
            isVfr: false,
            fieldOrder: "progressive",
            bitrate: 1_000_000,
            startTime: 0,
            duration: 4.25,
            formatName: "mp4",
          };
        },
        probeVideoSync: (filePath) => {
          syncCalls.push(filePath);
          throw new Error("probeVideoSync must not be called during upload");
        },
        probeDuration: async (filePath) => {
          durationProbeCalls.push(filePath);
          return 7.5;
        },
        probeTiming: async () => null,
      },
    });
    const srv = http.createServer(express().use(handle.router));
    await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
    const port = (srv.address() as { port: number }).port;
    try {
      const upVideo = await fetch(
        `http://127.0.0.1:${port}/api/projects/${proj.id}/upload-stream?name=clip.mp4&type=video`,
        { method: "POST", body: Buffer.from("fake-mp4") },
      );
      expect(upVideo.status).toBe(200);
      const upVideoJson = (await upVideo.json()) as { asset: Record<string, unknown> };
      expect(syncCalls).toEqual([]);
      expect(videoProbeCalls).toHaveLength(1);
      expect(upVideoJson.asset.duration).toBe(4.25);
      expect(upVideoJson.asset.width).toBe(1920);
      expect(upVideoJson.asset.height).toBe(1080);
      expect(upVideoJson.asset.fps).toBe(60);

      const upAudio = await fetch(
        `http://127.0.0.1:${port}/api/projects/${proj.id}/upload-stream?name=bgm.mp3&type=audio`,
        { method: "POST", body: Buffer.from("fake-mp3") },
      );
      expect(upAudio.status).toBe(200);
      const upAudioJson = (await upAudio.json()) as { asset: Record<string, unknown> };
      expect(durationProbeCalls).toHaveLength(1);
      expect(upAudioJson.asset.duration).toBe(7.5);

      const externalAudio = path.join(h.root, "ext-audio.wav");
      writeFileSync(externalAudio, "fake-wav");
      const linkAudio = await fetch(`http://127.0.0.1:${port}/api/projects/${proj.id}/link-media`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filePath: externalAudio }),
      });
      expect(linkAudio.status).toBe(200);
      const linkAudioJson = (await linkAudio.json()) as { asset: Record<string, unknown> };
      expect(durationProbeCalls).toHaveLength(2);
      expect(videoProbeCalls).toHaveLength(1);
      expect(linkAudioJson.asset.duration).toBe(7.5);

      const externalVideo = path.join(h.root, "ext-video.mp4");
      writeFileSync(externalVideo, "fake-mp4");
      const linkVideo = await fetch(`http://127.0.0.1:${port}/api/projects/${proj.id}/link-media`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filePath: externalVideo }),
      });
      expect(linkVideo.status).toBe(200);
      const linkVideoJson = (await linkVideo.json()) as { asset: Record<string, unknown> };
      expect(linkVideoJson.asset.duration).toBe(4.25);
      expect(linkVideoJson.asset.width).toBe(1920);
      expect(linkVideoJson.asset.height).toBe(1080);
      expect(linkVideoJson.asset.fps).toBe(60);
    } finally {
      await new Promise<void>((resolve) => {
        srv.closeAllConnections?.();
        srv.close(() => resolve());
      });
      handle.dispose();
      h.store.dispose();
    }
  });

  it("returns HTTP 200 with empty peaks for silent/video-only MP4s on generate-waveform", async () => {
    const h = makeHarness();
    const proj = h.store.createProject("SilentWaveformProj");
    const clip = path.join(proj.projectDir!, "videos", "silent.mp4");
    writeFileSync(clip, "mp4");
    const handle = createProjectsRouter({
      paths: h.paths,
      settings: h.settings,
      projectStore: h.store,
      directLinks: h.directLinks,
      runtime: { getFFmpegBin: () => "ffmpeg", getFFprobeBin: () => "ffprobe", getSpawnEnv: () => ({}) },
      spawn: (() => {
        const proc = Object.assign(new EventEmitter(), {
          stdout: new EventEmitter(),
          stderr: new EventEmitter(),
          kill: () => true,
        });
        setImmediate(() => {
          proc.stderr.emit("data", Buffer.from("Output file #0 does not contain any stream\n"));
          proc.emit("close", 1);
        });
        return proc as never;
      }) as never,
    });
    const srv = http.createServer(express().use(handle.router));
    await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
    const port = (srv.address() as { port: number }).port;
    try {
      const wfRes = await fetch(`http://127.0.0.1:${port}/api/projects/${proj.id}/cache/generate-waveform`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaUrl: `/projects/${proj.id}/videos/silent.mp4` }),
      });
      expect(wfRes.status).toBe(200);
      const body = (await wfRes.json()) as { success: boolean; peaks?: number[]; duration?: number; url: string };
      expect(body.success).toBe(true);
      expect(body.peaks).toEqual([]);
      expect(body.duration).toBe(0);
      const wfDir = path.join(proj.projectDir!, "cache", "waveforms");
      expect(readdirSync(wfDir).filter((n) => n.endsWith(".raw"))).toEqual([]);
    } finally {
      await new Promise<void>((resolve) => {
        srv.closeAllConnections?.();
        srv.close(() => resolve());
      });
      handle.dispose();
      h.store.dispose();
    }
  });
});
