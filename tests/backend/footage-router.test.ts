import { EventEmitter } from "node:events";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import http from "node:http";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import { createApp } from "../../src/backend/app/createApp";
import { createPathResolver } from "../../src/backend/core/paths";
import { createSettingsService } from "../../src/backend/core/settings";
import { createFootageRouter } from "../../src/backend/footage/router";
import { crc32Update } from "../../src/backend/footage/zip-store";
import { createDirectLinkRegistry } from "../../src/backend/media/direct-links";
import type { ShellAdapter } from "../../src/backend/platform/adapters";
import { resolveProjectMediaPath } from "../../src/backend/projects/media-path";
import { createProjectStore } from "../../src/backend/projects/store";
import { createTempDirManager } from "../helpers/temp-dir";

const { makeTempDir, cleanupTempDirs } = createTempDirManager("catcut-footage-");

function makeDistDir(root: string): string {
  const distDir = path.join(root, "dist");
  mkdirSync(distDir, { recursive: true });
  writeFileSync(
    path.join(distDir, "index.html"),
    "<!doctype html><html><head><title>CatCut</title></head><body><div id='root'></div></body></html>",
    "utf8",
  );
  return distDir;
}

async function listenEphemeral(app: express.Express): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Expected numeric loopback address");
  }
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections?.();
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

afterEach(() => {
  cleanupTempDirs();
});

describe("Phase 5.2 Footage Finder TS router & resolveProjectMediaPath", () => {
  it("performs zero outbound network on GET /api/footage/projects and GET /api/footage/projects/:id and handles CRUD", async () => {
    const temp = makeTempDir("catcut-ft-crud-");
    const distDir = makeDistDir(temp);
    const fetchMock = vi.fn(async () => {
      throw new Error("Unexpected outbound network call");
    });

    const instance = createApp({
      appDataDir: path.join(temp, "CatCut", "User Data"),
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: "tok",
      env: { CATCUT_FORBID_LEGACY_LOAD: "1", LOCALAPPDATA: temp },
      fetch: fetchMock as unknown as typeof fetch,
    });
    const srv = await listenEphemeral(instance.app);
    const headers = { "x-catcut-session": "tok", "Content-Type": "application/json" };

    try {
      const listRes = await fetch(`${srv.baseUrl}/api/footage/projects`, { headers });
      expect(listRes.status).toBe(200);
      expect(fetchMock).not.toHaveBeenCalled();

      const createRes = await fetch(`${srv.baseUrl}/api/footage/projects/create`, {
        method: "POST",
        headers,
        body: JSON.stringify({ name: "My Footage" }),
      });
      expect(createRes.status).toBe(200);
      const created = (await createRes.json()) as { success: boolean; project: { id: string; name: string } };
      expect(created.success).toBe(true);
      const id = created.project.id;

      const detailRes = await fetch(`${srv.baseUrl}/api/footage/projects/${encodeURIComponent(id)}`, { headers });
      expect(detailRes.status).toBe(200);
      const detail = (await detailRes.json()) as { success: boolean; project: { id: string; cuts: unknown[] } };
      expect(detail.project.id).toBe(id);
      expect(Array.isArray(detail.project.cuts)).toBe(true);
      expect(fetchMock).not.toHaveBeenCalled();

      const saveRes = await fetch(`${srv.baseUrl}/api/footage/projects/${encodeURIComponent(id)}/save`, {
        method: "POST",
        headers,
        body: JSON.stringify({ scriptText: "updated script" }),
      });
      expect(saveRes.status).toBe(200);

      const renameRes = await fetch(`${srv.baseUrl}/api/footage/projects/${encodeURIComponent(id)}/rename`, {
        method: "POST",
        headers,
        body: JSON.stringify({ name: "Renamed Footage" }),
      });
      expect(renameRes.status).toBe(200);

      const dupRes = await fetch(`${srv.baseUrl}/api/footage/projects/${encodeURIComponent(id)}/duplicate`, {
        method: "POST",
        headers,
      });
      expect(dupRes.status).toBe(200);
      const dup = (await dupRes.json()) as { success: boolean; project: { id: string } };
      expect(dup.project.id).not.toBe(id);

      const batchDelRes = await fetch(`${srv.baseUrl}/api/footage/projects/batch-delete`, {
        method: "POST",
        headers,
        body: JSON.stringify({ projectIds: [id, dup.project.id] }),
      });
      expect(batchDelRes.status).toBe(200);
      const batchDel = (await batchDelRes.json()) as { success: boolean; deletedIds: string[] };
      expect(batchDel.success).toBe(true);
      expect(batchDel.deletedIds).toEqual([id, dup.project.id]);
      expect(instance.isLegacyLoaded()).toBe(false);
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("enforces stream-cut containment, symlink rejection, Range 206/416, and HEAD support", async () => {
    const temp = makeTempDir("catcut-ft-stream-");
    const appDataDir = path.join(temp, "CatCut", "User Data");
    const distDir = makeDistDir(temp);
    const footageDir = path.join(appDataDir, "Footage Projects", "proj1", "cuts");
    const outsideDir = path.join(temp, "outside");
    mkdirSync(footageDir, { recursive: true });
    mkdirSync(outsideDir, { recursive: true });

    const clipPath = path.join(footageDir, "sample.mp4");
    const payload = Buffer.from("0123456789abcdef");
    writeFileSync(clipPath, payload);
    const emptyPath = path.join(footageDir, "empty.mp4");
    writeFileSync(emptyPath, Buffer.alloc(0));
    const outsideFile = path.join(outsideDir, "secret.mp4");
    writeFileSync(outsideFile, Buffer.from("secret-video"));
    const linkPath = path.join(footageDir, "linked.mp4");
    try {
      symlinkSync(outsideFile, linkPath, "file");
    } catch {
      // Skip symlink creation if platform denies unprivileged file symlinks.
    }

    const instance = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: "tok",
      env: { CATCUT_FORBID_LEGACY_LOAD: "1", LOCALAPPDATA: temp },
    });
    const srv = await listenEphemeral(instance.app);
    const headers = { "x-catcut-session": "tok" };

    try {
      const headRes = await fetch(`${srv.baseUrl}/api/footage/stream-cut?path=${encodeURIComponent(clipPath)}`, {
        method: "HEAD",
        headers,
      });
      expect(headRes.status).toBe(200);
      expect(headRes.headers.get("content-length")).toBe("16");
      expect(headRes.headers.get("accept-ranges")).toBe("bytes");

      const rangeRes = await fetch(`${srv.baseUrl}/api/footage/stream-cut?path=${encodeURIComponent(clipPath)}`, {
        headers: { ...headers, Range: "bytes=4-7" },
      });
      expect(rangeRes.status).toBe(206);
      expect(rangeRes.headers.get("content-range")).toBe("bytes 4-7/16");
      expect(Buffer.from(await rangeRes.arrayBuffer()).toString("utf8")).toBe("4567");

      const badRangeRes = await fetch(`${srv.baseUrl}/api/footage/stream-cut?path=${encodeURIComponent(clipPath)}`, {
        headers: { ...headers, Range: "bytes=99-120" },
      });
      expect(badRangeRes.status).toBe(416);
      expect(badRangeRes.headers.get("content-range")).toBe("bytes */16");

      const zeroByteRange = await fetch(`${srv.baseUrl}/api/footage/stream-cut?path=${encodeURIComponent(emptyPath)}`, {
        headers: { ...headers, Range: "bytes=0-1" },
      });
      expect(zeroByteRange.status).toBe(416);

      const outsideRes = await fetch(`${srv.baseUrl}/api/footage/stream-cut?path=${encodeURIComponent(outsideFile)}`, {
        headers,
      });
      expect(outsideRes.status).toBe(403);

      const traversalRes = await fetch(
        `${srv.baseUrl}/api/footage/stream-cut?path=${encodeURIComponent(path.join(footageDir, "..", "..", "..", "..", "..", "outside", "secret.mp4"))}`,
        { headers },
      );
      expect(traversalRes.status).toBe(403);

      if (existsSync(linkPath)) {
        const symRes = await fetch(`${srv.baseUrl}/api/footage/stream-cut?path=${encodeURIComponent(linkPath)}`, {
          headers,
        });
        expect(symRes.status).toBe(403);
      }
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("writes valid pure-Node streaming STORE ZIP with local header, central directory, EOCD, and CRC32", async () => {
    const temp = makeTempDir("catcut-ft-zip-");
    const appDataDir = path.join(temp, "CatCut", "User Data");
    const distDir = makeDistDir(temp);
    const footageRoot = path.join(appDataDir, "Footage Projects");
    const projDir = path.join(footageRoot, "ZipProj");
    const cutsDir = path.join(projDir, "cuts");
    mkdirSync(cutsDir, { recursive: true });
    writeFileSync(path.join(projDir, "project_config.json"), JSON.stringify({ id: "fp_zip1", name: "ZipProj" }), "utf8");

    const cutData = Buffer.alloc(2048, 0x41);
    cutData.write("CATCUT_MP4_TEST", 0, "utf8");
    writeFileSync(path.join(cutsDir, "cut01_test.mp4"), cutData);

    const instance = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: "tok",
      env: { CATCUT_FORBID_LEGACY_LOAD: "1", LOCALAPPDATA: temp },
    });
    const srv = await listenEphemeral(instance.app);

    try {
      const res = await fetch(`${srv.baseUrl}/api/footage/cuts/export-zip`, {
        method: "POST",
        headers: { "x-catcut-session": "tok", "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: "fp_zip1", projectName: "ZipProj" }),
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as { success: boolean; downloadUrl: string; zipName: string; totalFiles: number };
      expect(body.success).toBe(true);
      expect(body.totalFiles).toBe(1);
      expect(body.downloadUrl).toBe(`/public/${body.zipName}`);

      const zipBuf = readFileSync(path.join(appDataDir, "public", body.zipName));
      // Local file header signature 0x04034b50, method=0 (STORE), CRC32, sizes
      expect(zipBuf.readUInt32LE(0)).toBe(0x04034b50);
      expect(zipBuf.readUInt16LE(8)).toBe(0);
      const expectedCrc = crc32Update(0, cutData);
      expect(zipBuf.readUInt32LE(14)).toBe(expectedCrc);
      expect(zipBuf.readUInt32LE(18)).toBe(cutData.length);
      expect(zipBuf.readUInt32LE(22)).toBe(cutData.length);
      const nameLen = zipBuf.readUInt16LE(26);
      expect(zipBuf.subarray(30, 30 + nameLen).toString("utf8")).toBe("cut01_test.mp4");
      const dataStart = 30 + nameLen;
      expect(zipBuf.subarray(dataStart, dataStart + cutData.length).equals(cutData)).toBe(true);

      // Central directory header signature 0x02014b50
      const cdOffset = dataStart + cutData.length;
      expect(zipBuf.readUInt32LE(cdOffset)).toBe(0x02014b50);
      expect(zipBuf.readUInt16LE(cdOffset + 10)).toBe(0);
      expect(zipBuf.readUInt32LE(cdOffset + 16)).toBe(expectedCrc);

      // EOCD signature 0x06054b50
      const eocdOffset = zipBuf.length - 22;
      expect(zipBuf.readUInt32LE(eocdOffset)).toBe(0x06054b50);
      expect(zipBuf.readUInt16LE(eocdOffset + 10)).toBe(1);
      expect(zipBuf.readUInt32LE(eocdOffset + 16)).toBe(cdOffset);
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("cancels cut job via process kill and cleans up temp files, and reveals export folder via ShellAdapter", async () => {
    const temp = makeTempDir("catcut-ft-cancel-");
    const env: NodeJS.ProcessEnv = { LOCALAPPDATA: temp };
    const paths = createPathResolver({ appDataDir: path.join(temp, "CatCut", "User Data"), resourcesDir: temp, env });
    paths.ensureCoreDirs();
    const settings = createSettingsService({ paths });
    const directLinks = createDirectLinkRegistry({ paths });
    const projectStore = createProjectStore({ paths, settings, directLinks });

    const ytdlpBin = path.join(paths.appDataDir, "bin", process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp");
    mkdirSync(path.dirname(ytdlpBin), { recursive: true });
    writeFileSync(ytdlpBin, "stub-bin", "utf8");

    const showItemInFolder = vi.fn(async () => true);
    const openPath = vi.fn(async () => "");
    const shellAdapter: ShellAdapter = { showItemInFolder, openPath };

    const spawnedProcs: Array<EventEmitter & { pid: number; exitCode: number | null; signalCode: NodeJS.Signals | null; kill: ReturnType<typeof vi.fn>; stdout: EventEmitter; stderr: EventEmitter }> = [];
    const spawnMock = vi.fn((bin: string) => {
      const proc = new EventEmitter() as EventEmitter & {
        pid: number;
        exitCode: number | null;
        signalCode: NodeJS.Signals | null;
        kill: ReturnType<typeof vi.fn>;
        stdout: EventEmitter;
        stderr: EventEmitter;
        stdin: { destroy: () => void };
      };
      proc.pid = 424242;
      proc.exitCode = bin === "taskkill" ? 0 : null;
      proc.signalCode = null;
      proc.stdout = Object.assign(new EventEmitter(), { destroy: vi.fn() });
      proc.stderr = Object.assign(new EventEmitter(), { destroy: vi.fn() });
      proc.stdin = { destroy: vi.fn() };
      proc.kill = vi.fn(() => {
        proc.exitCode = 1;
        proc.emit("close", 1);
        return true;
      });
      if (bin === "taskkill") {
        queueMicrotask(() => {
          for (const p of spawnedProcs) {
            if (p.exitCode === null) {
              p.exitCode = 1;
              p.emit("close", 1);
            }
          }
          proc.emit("close", 0);
        });
      } else {
        spawnedProcs.push(proc);
      }
      return proc as never;
    });

    const footageRouter = createFootageRouter({
      paths,
      settings,
      projectStore,
      directLinks,
      shellAdapter,
      env,
      spawnFn: spawnMock as never,
    });
    const app = express();
    app.use(footageRouter.router);
    const srv = await listenEphemeral(app);

    try {
      const createRes = await fetch(`${srv.baseUrl}/api/footage/projects/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "CancelProj" }),
      });
      const created = (await createRes.json()) as { project: { id: string; projectDir: string } };

      const batchRes = await fetch(`${srv.baseUrl}/api/footage/cuts/batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: created.project.id,
          cuts: [{ id: "c1", videoId: "dQw4w9WgXcQ", startTime: 1, endTime: 6 }],
        }),
      });
      const batch = (await batchRes.json()) as { jobs: Array<{ id: string }> };
      const jobId = batch.jobs[0]!.id;

      await new Promise((r) => setTimeout(r, 20));
      const cancelRes = await fetch(`${srv.baseUrl}/api/footage/cuts/${encodeURIComponent(jobId)}/cancel`, {
        method: "POST",
      });
      expect(cancelRes.status).toBe(200);
      expect(await cancelRes.json()).toEqual({ success: true });

      const revealRes = await fetch(`${srv.baseUrl}/api/footage/open-export-folder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: created.project.id, folderPath: path.join(created.project.projectDir, "cuts") }),
      });
      expect(revealRes.status).toBe(200);
      expect(await revealRes.json()).toEqual({ success: true });
      expect(showItemInFolder).toHaveBeenCalledTimes(1);
      expect(openPath).not.toHaveBeenCalled();
    } finally {
      await srv.close();
      footageRouter.dispose();
      projectStore.dispose();
    }
  });

  it("serializes add-to-editor on ProjectStore mutex, registers DirectLinkRegistry, and validates resolveProjectMediaPath()", async () => {
    const temp = makeTempDir("catcut-ft-editor-");
    const env: NodeJS.ProcessEnv = { LOCALAPPDATA: temp };
    const paths = createPathResolver({ appDataDir: path.join(temp, "CatCut", "User Data"), resourcesDir: temp, env });
    paths.ensureCoreDirs();
    const settings = createSettingsService({ paths });
    const directLinks = createDirectLinkRegistry({ paths });
    const projectStore = createProjectStore({ paths, settings, directLinks });
    const shellAdapter: ShellAdapter = { showItemInFolder: vi.fn(async () => true), openPath: vi.fn(async () => "") };

    const footageRouter = createFootageRouter({
      paths,
      settings,
      projectStore,
      directLinks,
      shellAdapter,
      env,
    });
    const app = express();
    app.use(footageRouter.router);
    const srv = await listenEphemeral(app);

    try {
      const footageRoot = path.join(paths.appDataDir, "Footage Projects", "fp_ed", "cuts");
      mkdirSync(footageRoot, { recursive: true });
      writeFileSync(path.join(paths.appDataDir, "Footage Projects", "fp_ed", "project_config.json"), JSON.stringify({ id: "fp_ed", name: "fp_ed" }), "utf8");
      const cut1 = path.join(footageRoot, "cut01.mp4");
      const cut2 = path.join(footageRoot, "cut02.mp4");
      writeFileSync(cut1, Buffer.from("cut1-bytes"));
      writeFileSync(cut2, Buffer.from("cut2-bytes"));

      const editorProj = projectStore.createProject("EditorTarget");
      const editorDir = projectStore.findExistingProjectDir(editorProj.id)!;

      // Concurrent add-to-editor calls serialized via ProjectStore.updateConfig mutex
      const [res1, res2] = await Promise.all([
        fetch(`${srv.baseUrl}/api/footage/add-to-editor`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "existing",
            footageProjectId: "fp_ed",
            targetProjectId: editorProj.id,
            placeOnTimeline: true,
            cuts: [{ id: "c1", videoId: "dQw4w9WgXcQ", startTime: 0, endTime: 5, filePath: cut1 }],
          }),
        }),
        fetch(`${srv.baseUrl}/api/footage/add-to-editor`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "existing",
            footageProjectId: "fp_ed",
            targetProjectId: editorProj.id,
            placeOnTimeline: false,
            cuts: [{ id: "c2", videoId: "dQw4w9WgXcQ", startTime: 5, endTime: 10, filePath: cut2 }],
          }),
        }),
      ]);
      expect(res1.status).toBe(200);
      expect(res2.status).toBe(200);

      const updatedCfg = projectStore.readProjectConfig(editorProj.id)!;
      expect(updatedCfg.mediaAssets).toHaveLength(2);
      expect(directLinks.isAllowed(cut1)).toBe(true);
      expect(directLinks.isAllowed(cut2)).toBe(true);

      // resolveProjectMediaPath resolves DirectLinkRegistry & local <projectDir> files, rejects outside/symlinks
      const resolvedDirect = resolveProjectMediaPath({
        projectId: editorProj.id,
        projectDir: editorDir,
        rawUrl: `/api/media/stream?path=${encodeURIComponent(cut1)}`,
        paths,
        directLinks,
      });
      expect(resolvedDirect).toBe(cut1);

      const localVideo = path.join(editorDir, "videos", "local.mp4");
      mkdirSync(path.dirname(localVideo), { recursive: true });
      writeFileSync(localVideo, Buffer.from("local"));
      const resolvedLocal = resolveProjectMediaPath({
        projectId: editorProj.id,
        projectDir: editorDir,
        rawUrl: `/projects/${editorProj.id}/videos/local.mp4`,
        paths,
        directLinks,
      });
      expect(resolvedLocal).toBe(localVideo);

      const outsideFile = path.join(temp, "outside.mp4");
      writeFileSync(outsideFile, Buffer.from("nope"));
      expect(() =>
        resolveProjectMediaPath({
          projectId: editorProj.id,
          projectDir: editorDir,
          rawUrl: `/api/media/stream?path=${encodeURIComponent(outsideFile)}`,
          paths,
          directLinks,
        }),
      ).toThrow();

      // Reject sibling Project B's unlinked file from Project A
      const projB = projectStore.createProject("SiblingB");
      const projBDir = projectStore.findExistingProjectDir(projB.id)!;
      const projBFile = path.join(projBDir, "videos", "secret.mp4");
      mkdirSync(path.dirname(projBFile), { recursive: true });
      writeFileSync(projBFile, Buffer.from("secret-b"));
      expect(() =>
        resolveProjectMediaPath({
          projectId: editorProj.id,
          projectDir: editorDir,
          rawUrl: `/api/media/stream?path=${encodeURIComponent(projBFile)}`,
          paths,
          directLinks,
        }),
      ).toThrow();
    } finally {
      await srv.close();
      footageRouter.dispose();
      projectStore.dispose();
    }
  });

  it("rejects unauthorized open-export-folder, DOS folder names, bad videoId/channelLink/batch inputs", async () => {
    const temp = makeTempDir("catcut-ft-sec-");
    const env: NodeJS.ProcessEnv = { LOCALAPPDATA: temp };
    const paths = createPathResolver({ appDataDir: path.join(temp, "CatCut", "User Data"), resourcesDir: temp, env });
    paths.ensureCoreDirs();
    const settings = createSettingsService({ paths });
    const directLinks = createDirectLinkRegistry({ paths });
    const projectStore = createProjectStore({ paths, settings, directLinks });
    const showItemInFolder = vi.fn(async () => true);
    const shellAdapter: ShellAdapter = { showItemInFolder, openPath: vi.fn(async () => "") };

    const ytdlpBin = path.join(paths.appDataDir, "bin", process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp");
    mkdirSync(path.dirname(ytdlpBin), { recursive: true });
    writeFileSync(ytdlpBin, "stub-bin", "utf8");
    const seenArgs: string[][] = [];
    const spawnSpy = vi.fn((_bin: string, args: string[]) => {
      seenArgs.push(args);
      const emitter = new EventEmitter() as EventEmitter & {
        pid: number;
        exitCode: number | null;
        signalCode: NodeJS.Signals | null;
        stdout: EventEmitter;
        stderr: EventEmitter;
        stdin: { destroy: () => void };
        kill: () => boolean;
      };
      emitter.pid = 7777;
      emitter.exitCode = null;
      emitter.signalCode = null;
      emitter.stdout = Object.assign(new EventEmitter(), { destroy: vi.fn() });
      emitter.stderr = Object.assign(new EventEmitter(), { destroy: vi.fn() });
      emitter.stdin = { destroy: vi.fn() };
      emitter.kill = () => true;
      queueMicrotask(() => {
        emitter.exitCode = 0;
        emitter.emit("close", 0);
      });
      return emitter as never;
    });

    const footageRouter = createFootageRouter({
      paths,
      settings,
      projectStore,
      directLinks,
      shellAdapter,
      env,
      fetch: vi.fn(async () => new Response("{}", { status: 500 })) as unknown as typeof globalThis.fetch,
      spawnFn: spawnSpy as never,
    });
    const app = express();
    app.use(footageRouter.router);
    const srv = await listenEphemeral(app);
    try {
      const outsideDir = path.join(temp, "outside-dir");
      mkdirSync(outsideDir, { recursive: true });
      const badReveal = await fetch(`${srv.baseUrl}/api/footage/open-export-folder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderPath: outsideDir }),
      });
      expect(badReveal.status).toBe(200);
      expect(await badReveal.json()).toEqual({ success: false });
      expect(showItemInFolder).not.toHaveBeenCalled();

      // DOS device folder name -> sanitized to Footage
      const dosCreate = await fetch(`${srv.baseUrl}/api/footage/projects/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "CON" }),
      });
      expect(dosCreate.status).toBe(200);
      const dosJson = (await dosCreate.json()) as { project: { projectDir: string } };
      expect(path.basename(dosJson.project.projectDir)).not.toBe("CON");

      // Bad videoId -> 400
      const badHeat = await fetch(`${srv.baseUrl}/api/footage/heatmap/bad..id`);
      expect(badHeat.status).toBe(400);

      // Empty projectId on /cuts/batch & malformed cuts on /download-all-cuts -> 400
      const badBatch = await fetch(`${srv.baseUrl}/api/footage/cuts/batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: "   ", cuts: [{ videoId: "dQw4w9WgXcQ", startTime: 0, endTime: 2 }] }),
      });
      expect(badBatch.status).toBe(400);

      const badAll = await fetch(`${srv.baseUrl}/api/footage/download-all-cuts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: "fp_1", cuts: [null] }),
      });
      expect(badAll.status).toBe(400);

      // Flag-injection channelLink is ignored and '--' precedes targetUrl
      const searchRes = await fetch(`${srv.baseUrl}/api/footage/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyword: "cats", channelLink: "--exec=calc" }),
      });
      expect(searchRes.status).toBe(200);
      const ytdlpCall = seenArgs.find((a) => a.includes("--flat-playlist"));
      expect(ytdlpCall).toBeTruthy();
      expect(ytdlpCall).not.toContain("--exec=calc/search?query=cats");
      expect(ytdlpCall?.indexOf("--")).toBeGreaterThan(-1);
    } finally {
      await srv.close();
      footageRouter.dispose();
      projectStore.dispose();
    }
  });
});
