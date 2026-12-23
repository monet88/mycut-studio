import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";
import legacyIpcSnapshot from "../snapshots/legacy-ipc-preload.snapshot.json";
import { registerIpcHandlers } from "../../src/main/ipc";

const ROOT = path.resolve(__dirname, "../..");

function inspectCompiledPreload(bundlePath: string) {
  const code = readFileSync(bundlePath, "utf8");
  const exposedGlobals: Record<string, Record<string, unknown>> = {};
  const requiredModules: string[] = [];

  const spyElectron = {
    contextBridge: {
      exposeInMainWorld(name: string, api: Record<string, unknown>) {
        exposedGlobals[name] = api;
      },
    },
    ipcRenderer: {
      invoke: (_ch: string) => Promise.resolve(),
      send: (_ch: string) => {},
      on: (_ch: string) => {},
      removeListener: () => {},
    },
    webUtils: {
      getPathForFile: () => "mock-path",
    },
  };

  const mod = { exports: {} };
  const context = vm.createContext({
    module: mod,
    exports: mod.exports,
    require: (id: string) => {
      requiredModules.push(id);
      if (id !== "electron") {
        throw new Error(`Unexpected require in compiled preload: ${id}`);
      }
      return spyElectron;
    },
    __filename: bundlePath,
    __dirname: path.dirname(bundlePath),
  });
  vm.runInContext(code, context, { filename: bundlePath });

  const primaryApi = exposedGlobals.catcut ?? {};
  const members: Record<string, unknown> = {};
  const preloadChannels = new Set<string>();

  for (const [key, val] of Object.entries(primaryApi)) {
    if (typeof val === "boolean") {
      members[key] = { kind: "boolean", value: val };
      continue;
    }
    if (typeof val !== "function") continue;

    let capturedKind: string | null = null;
    let capturedChannel: string | null = null;
    const origOn = spyElectron.ipcRenderer.on;
    const origInvoke = spyElectron.ipcRenderer.invoke;
    const origSend = spyElectron.ipcRenderer.send;
    spyElectron.ipcRenderer.on = (ch: string) => {
      capturedKind = "subscribe";
      capturedChannel = ch;
    };
    spyElectron.ipcRenderer.invoke = (ch: string) => {
      capturedKind = "invoke";
      capturedChannel = ch;
      return Promise.resolve();
    };
    spyElectron.ipcRenderer.send = (ch: string) => {
      capturedKind = "send";
      capturedChannel = ch;
    };

    try {
      const res = (val as (cb: () => void) => unknown)(() => {});
      if (capturedKind && capturedChannel) {
        members[key] = { kind: capturedKind, channel: capturedChannel };
        preloadChannels.add(capturedChannel);
        if (typeof res === "function") res();
      } else {
        members[key] = { kind: "syncFn" };
      }
    } finally {
      spyElectron.ipcRenderer.on = origOn;
      spyElectron.ipcRenderer.invoke = origInvoke;
      spyElectron.ipcRenderer.send = origSend;
    }
  }

  return { requiredModules, globals: Object.keys(exposedGlobals), members, preloadChannels };
}

describe("Compiled TS main/preload surface parity", () => {
  it("matches the 30-channel / 4-global / 21-member legacy surface snapshot and bundle hygiene rules", () => {
    const preloadPath = path.join(ROOT, "out", "preload", "index.js");
    const mainPath = path.join(ROOT, "out", "main", "index.js");

    const preloadBundle = readFileSync(preloadPath, "utf8");
    expect(Buffer.byteLength(preloadBundle, "utf8")).toBeLessThan(20_000);
    expect(preloadBundle).not.toMatch(/\bZodError\b|\b_zod\b|require\(\s*["']zod(?:\/[^"']*)?["']\s*\)/);

    const preload = inspectCompiledPreload(preloadPath);
    expect(preload.requiredModules).toEqual(["electron"]);
    expect(preload.globals).toEqual(legacyIpcSnapshot.preload.globals);
    expect(Object.keys(preload.members)).toHaveLength(legacyIpcSnapshot.summary.preloadMembersCount);
    expect(preload.members).toEqual(legacyIpcSnapshot.preload.members);

    const handleChannels: string[] = [];
    const onChannels: string[] = [];
    registerIpcHandlers({
      ipcMain: {
        handle: (channel) => {
          handleChannels.push(channel);
        },
        on: (channel) => {
          onChannels.push(channel);
        },
      },
      app: { getVersion: () => "1.0.3", getPath: () => "" },
      BrowserWindow: { fromWebContents: () => null },
      dialog: { showOpenDialog: vi.fn(async () => ({ canceled: true, filePaths: [] })) },
      shell: { showItemInFolder: vi.fn(), openPath: vi.fn(async () => ""), openExternal: vi.fn(async () => {}) },
      getMainWindow: () => null,
      getTrustedOrigin: () => null,
      getBackendPort: () => 6500,
      paths: { resourcesDir: "" },
      isPackaged: false,
      platform: "win32",
      currentVersion: "1.0.3",
      factoryVersion: "1.0.3",
      updater: {
        checkForUpdates: vi.fn(async () => ({
          hasUpdate: false,
          currentVersion: "1.0.3",
          requiresFullInstaller: false,
          manifest: null,
        })),
        performHotUpdate: vi.fn(async () => ({ success: true })),
        markBootVerified: vi.fn(),
        relaunchApp: vi.fn(),
      },
      logger: { log: vi.fn() },
    });

    const sortedHandle = [...handleChannels].sort();
    const sortedOn = [...onChannels].sort();
    expect(sortedHandle).toEqual(legacyIpcSnapshot.main.handle);
    expect(sortedOn).toEqual(legacyIpcSnapshot.main.on);

    const mainBundle = readFileSync(mainPath, "utf8");
    expect(mainBundle).not.toMatch(/require\(\s*["']zod["']\s*\)/);
    expect(mainBundle).toMatch(/require\(\s*["']original-fs["']\s*\)/);
    expect(mainBundle).not.toContain("main.cjs");
    expect(mainBundle).not.toContain("preload.cjs");
    expect(mainBundle).not.toContain("process.chdir");

    const sendChannels = legacyIpcSnapshot.main.webContentsSend.filter((ch) =>
      mainBundle.includes(`"${ch}"`) || mainBundle.includes(`'${ch}'`),
    );
    expect(sendChannels.sort()).toEqual(legacyIpcSnapshot.main.webContentsSend);

    for (const ch of [...legacyIpcSnapshot.main.handle, ...legacyIpcSnapshot.main.on]) {
      expect(mainBundle.includes(`"${ch}"`) || mainBundle.includes(`'${ch}'`), `Missing in out/main/index.js: ${ch}`).toBe(
        true,
      );
    }

    const mainAllChannels = [...new Set([...sortedHandle, ...sortedOn, ...sendChannels])].sort();
    const preloadOnlyChannels = [...preload.preloadChannels]
      .filter((ch) => !mainAllChannels.includes(ch))
      .sort();
    const allChannels = [...new Set([...mainAllChannels, ...preloadOnlyChannels])].sort();

    expect(mainAllChannels).toHaveLength(legacyIpcSnapshot.summary.mainChannelsTotal);
    expect(preloadOnlyChannels).toEqual(legacyIpcSnapshot.preload.preloadOnlyChannels);
    expect(allChannels).toEqual(legacyIpcSnapshot.allChannels);
  });
});
