import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";
import legacyIpcSnapshot from "../snapshots/legacy-ipc-preload.snapshot.json";
import { createCatCutBridge, exposeCatCutBridge } from "../../src/preload/bridge";
import type { CatCutBridge } from "../../src/shared/contracts";

type IpcListener = (event: unknown, payload: unknown) => void;

function createMockElectron(options?: { getPathForFile?: (file: File) => string }) {
  const listeners = new Map<string, IpcListener[]>();
  const exposed = new Map<string, CatCutBridge>();

  const ipcRenderer = {
    invoke: vi.fn(async (channel: string, ...args: unknown[]) => ({ channel, args })),
    send: vi.fn(),
    on: vi.fn((channel: string, listener: IpcListener) => {
      const list = listeners.get(channel) ?? [];
      list.push(listener);
      listeners.set(channel, list);
      return ipcRenderer;
    }),
    removeListener: vi.fn((channel: string, listener: IpcListener) => {
      const list = listeners.get(channel) ?? [];
      listeners.set(
        channel,
        list.filter((entry) => entry !== listener),
      );
      return ipcRenderer;
    }),
  };

  const webUtils = {
    getPathForFile: vi.fn(options?.getPathForFile ?? ((file: File) => `/disk/${file.name}`)),
  };

  const contextBridge = {
    exposeInMainWorld: vi.fn((name: string, api: CatCutBridge) => {
      exposed.set(name, api);
    }),
  };

  const emit = (channel: string, payload: unknown) => {
    for (const listener of listeners.get(channel) ?? []) {
      listener({}, payload);
    }
  };

  const listenerCount = (channel: string) => (listeners.get(channel) ?? []).length;

  return { electron: { contextBridge, ipcRenderer, webUtils }, exposed, emit, listenerCount };
}

function assertBridgeContract(exposed: Map<string, CatCutBridge>): CatCutBridge {
  const expectedGlobals = legacyIpcSnapshot.preload.globals;
  const expectedMembers = Object.keys(legacyIpcSnapshot.preload.members).sort();

  expect([...exposed.keys()]).toEqual(expectedGlobals);

  const catcut = exposed.get("catcut")!;
  const catcutStudio = exposed.get("catcutStudio")!;
  const foxStudio = exposed.get("foxStudio")!;
  const electronAPI = exposed.get("electronAPI")!;

  expect(catcut).toBe(catcutStudio);
  expect(catcut).toBe(foxStudio);
  expect(electronAPI).not.toBe(catcut);

  for (const name of expectedGlobals) {
    const api = exposed.get(name)!;
    expect(Object.keys(api).sort(), name).toEqual(expectedMembers);
    expect(api.isElectron, name).toBe(true);
  }

  return catcut;
}

async function assertAllChannelsAndCallbacks(
  api: CatCutBridge,
  mock: ReturnType<typeof createMockElectron>,
) {
  const sampleFile = { name: "clip.mp4" } as File;
  expect(api.getPathForFile(sampleFile)).toBe("/disk/clip.mp4");

  mock.electron.webUtils.getPathForFile.mockReturnValueOnce("");
  expect(api.getPathForFile(sampleFile)).toBe("");

  mock.electron.webUtils.getPathForFile.mockImplementationOnce(() => {
    throw new Error("not a file");
  });
  expect(api.getPathForFile(sampleFile)).toBe("");

  const invokeArgs: Record<string, unknown[]> = {
    openFileDialog: [{ title: "Select media", multi: false }],
    openFolderDialog: [{ title: "Select folder", defaultPath: "C:\\exports" }],
    showItemInFolder: ["C:\\exports\\out.mp4"],
    openExternal: ["https://example.com"],
  };

  for (const [member, spec] of Object.entries(legacyIpcSnapshot.preload.members)) {
    if (!("channel" in spec)) continue;
    if (spec.kind === "invoke") {
      mock.electron.ipcRenderer.invoke.mockClear();
      const args = invokeArgs[member] ?? [];
      await (api as unknown as Record<string, (...a: unknown[]) => unknown>)[member](...args);
      expect(mock.electron.ipcRenderer.invoke, member).toHaveBeenCalledTimes(1);
      expect(mock.electron.ipcRenderer.invoke, member).toHaveBeenCalledWith(spec.channel, ...args);
    } else if (spec.kind === "send") {
      mock.electron.ipcRenderer.send.mockClear();
      (api as unknown as Record<string, () => void>)[member]();
      expect(mock.electron.ipcRenderer.send, member).toHaveBeenCalledTimes(1);
      expect(mock.electron.ipcRenderer.send, member).toHaveBeenCalledWith(spec.channel);
    }
  }

  const maxStates: boolean[] = [];
  const unsubMax = api.onMaximizedChange((state) => {
    maxStates.push(state);
    if (state) throw new Error("renderer listener failure");
  });
  expect(mock.listenerCount("catcut:window-maximized-changed")).toBe(1);
  expect(() => mock.emit("catcut:window-maximized-changed", 1)).not.toThrow();
  mock.emit("catcut:window-maximized-changed", 0);
  expect(maxStates).toEqual([true, false]);

  const registeredMaxListener = mock.electron.ipcRenderer.on.mock.calls.find(
    ([ch]) => ch === "catcut:window-maximized-changed",
  )?.[1];
  unsubMax();
  expect(mock.electron.ipcRenderer.removeListener).toHaveBeenCalledWith(
    "catcut:window-maximized-changed",
    registeredMaxListener,
  );
  expect(mock.listenerCount("catcut:window-maximized-changed")).toBe(0);
  mock.emit("catcut:window-maximized-changed", true);
  expect(maxStates).toEqual([true, false]);

  const progressEvents: unknown[] = [];
  const unsubProgress = api.onUpdateProgress((progress) => {
    progressEvents.push(progress);
  });
  expect(mock.listenerCount("update:progress")).toBe(1);
  const sampleProgress = { status: "downloading", percent: 55 };
  mock.emit("update:progress", sampleProgress);
  expect(progressEvents).toEqual([sampleProgress]);

  const registeredProgressListener = mock.electron.ipcRenderer.on.mock.calls.find(
    ([ch]) => ch === "update:progress",
  )?.[1];
  unsubProgress();
  expect(mock.electron.ipcRenderer.removeListener).toHaveBeenCalledWith(
    "update:progress",
    registeredProgressListener,
  );
  expect(mock.listenerCount("update:progress")).toBe(0);
  mock.emit("update:progress", { status: "done", percent: 100 });
  expect(progressEvents).toEqual([sampleProgress]);
}

describe("Modular preload bridge", () => {
  it("builds and exposes all 4 globals and 21 members with exact runtime semantics", async () => {
    const mock = createMockElectron();
    const { bridge, electronAPI } = createCatCutBridge(mock.electron);

    expect(bridge.isElectron).toBe(true);
    expect(electronAPI).not.toBe(bridge);

    exposeCatCutBridge(mock.electron);
    const catcut = assertBridgeContract(mock.exposed);
    await assertAllChannelsAndCallbacks(catcut, mock);
  });

  it("executes compiled out/preload/index.js inside a sandboxed VM requiring only electron", async () => {
    const bundlePath = path.resolve("out", "preload", "index.js");
    const code = readFileSync(bundlePath, "utf8");
    const mock = createMockElectron();
    const requiredModules: string[] = [];

    const sandboxRequire = (id: string) => {
      requiredModules.push(id);
      if (id !== "electron") {
        throw new Error(`Disallowed require in sandboxed preload bundle: ${id}`);
      }
      return mock.electron;
    };

    const moduleObj = { exports: {} };
    const context = vm.createContext({
      require: sandboxRequire,
      module: moduleObj,
      exports: moduleObj.exports,
    });

    vm.runInContext(code, context, { filename: bundlePath });

    expect(requiredModules).toEqual(["electron"]);
    const catcut = assertBridgeContract(mock.exposed);
    await assertAllChannelsAndCallbacks(catcut, mock);
  });
});
