import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";

const DEFAULT_ROOT = path.resolve(import.meta.dirname, "..");

function collectExpressRoutes(stack, prefix = "", out = []) {
  for (const layer of stack) {
    if (layer.route) {
      const routePaths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
      const methods = Object.entries(layer.route.methods || {})
        .filter(([, enabled]) => Boolean(enabled))
        .map(([m]) => m.toUpperCase());
      for (const routePath of routePaths) {
        const fullPath = prefix ? `${prefix}${routePath === "/" ? "" : routePath}` : routePath;
        for (const method of methods) {
          out.push({ method, path: fullPath });
        }
      }
    } else if (layer.handle && Array.isArray(layer.handle.stack)) {
      collectExpressRoutes(layer.handle.stack, prefix, out);
    }
  }
  return out;
}

export function extractRoutes(rootDir = DEFAULT_ROOT) {
  const serverPath = path.join(rootDir, "src", "backend", "server.cjs");
  const serverCode = readFileSync(serverPath, "utf8");

  const tempDir = mkdtempSync(path.join(os.tmpdir(), "catcut-surface-routes-"));
  writeFileSync(path.join(tempDir, "server_config.json"), JSON.stringify({ telemetryEnabled: false }), "utf8");

  const activeTimeouts = new Set();
  const activeIntervals = new Set();

  const isolatedEnv = {
    ...process.env,
    NODE_ENV: "test",
    APP_DATA_DIR: tempDir,
    LOCALAPPDATA: tempDir,
    APPDATA: tempDir,
    ELECTRON_USER_DATA: tempDir,
    RESOURCES_DIR: path.join(rootDir, "out", "runtime"),
    R2_PUBLIC_DOMAIN: "off",
    VOICE_PREVIEWS_CDN_URL: "off",
    CATCUT_UPDATE_URL: "http://127.0.0.1:0/disabled",
  };
  delete isolatedEnv.CATCUT_EMBEDDED;
  delete isolatedEnv.TEST_RUNNER;
  delete isolatedEnv.ELECTRON_RUN_AS_NODE;

  const processProxy = new Proxy(process, {
    get(target, prop) {
      if (prop === "env") return isolatedEnv;
      if (prop === "on" || prop === "once" || prop === "addListener") {
        return () => processProxy;
      }
      const val = Reflect.get(target, prop, target);
      return typeof val === "function" ? val.bind(target) : val;
    },
  });

  const vmGlobals = {};
  for (const key of Object.getOwnPropertyNames(globalThis)) {
    if (key === "global" || key === "globalThis" || key === "process") continue;
    vmGlobals[key] = globalThis[key];
  }

  const mod = { exports: {} };
  const context = vm.createContext({
    ...vmGlobals,
    require: createRequire(serverPath),
    module: mod,
    exports: mod.exports,
    __filename: serverPath,
    __dirname: path.dirname(serverPath),
    process: processProxy,
    setTimeout: (fn, ms, ...args) => {
      const id = globalThis.setTimeout(fn, ms, ...args);
      id.unref?.();
      activeTimeouts.add(id);
      return id;
    },
    clearTimeout: (id) => {
      activeTimeouts.delete(id);
      return globalThis.clearTimeout(id);
    },
    setInterval: (fn, ms, ...args) => {
      const id = globalThis.setInterval(fn, ms, ...args);
      id.unref?.();
      activeIntervals.add(id);
      return id;
    },
    clearInterval: (id) => {
      activeIntervals.delete(id);
      return globalThis.clearInterval(id);
    },
  });
  context.global = context;
  context.globalThis = context;

  try {
    vm.runInContext(serverCode, context, { filename: serverPath });
    const app = context.du;
    const router = app?._router || app?.router;
    if (!router || !Array.isArray(router.stack)) {
      throw new Error("Failed to locate Express router stack on `du` in src/backend/server.cjs");
    }

    const routes = collectExpressRoutes(router.stack);
    const apiRoutes = routes.filter((r) => r.path.startsWith("/api"));
    const staticGetRoutes = routes.filter((r) => !r.path.startsWith("/api") && r.method === "GET");
    const uniqueApiPaths = [...new Set(apiRoutes.map((r) => r.path))];

    return {
      note: "Runtime baseline from Express router stack (177 registrations: 165 /api + 12 static GET, 155 unique /api paths). API-MAP.md's 156 is a static-string rough count, not the runtime baseline.",
      summary: {
        totalRegistrations: routes.length,
        apiRegistrations: apiRoutes.length,
        staticGetRegistrations: staticGetRoutes.length,
        uniqueApiPaths: uniqueApiPaths.length,
      },
      routes,
    };
  } finally {
    for (const id of activeTimeouts) globalThis.clearTimeout(id);
    for (const id of activeIntervals) globalThis.clearInterval(id);
    rmSync(tempDir, { recursive: true, force: true });
  }
}

export function extractIpcAndPreload(rootDir = DEFAULT_ROOT) {
  const mainPath = path.join(rootDir, "src", "main", "main.cjs");
  const preloadPath = path.join(rootDir, "src", "preload", "preload.cjs");

  const mainSource = readFileSync(mainPath, "utf8");
  const preloadSource = readFileSync(preloadPath, "utf8");

  const collectMatches = (regex) => {
    const set = new Set();
    for (const m of mainSource.matchAll(regex)) {
      set.add(m[1]);
    }
    return [...set].sort();
  };

  const mainHandle = collectMatches(/(?:ipcMain|\["ipcMain"\])(?:\["handle"\]|\.handle)\(\s*["']([^"']+)["']/g);
  const mainOn = collectMatches(/(?:ipcMain|\["ipcMain"\])(?:\["on"\]|\.on)\(\s*["']([^"']+)["']/g);
  const mainWebContentsSend = collectMatches(
    /(?:webContents|\["webContents"\])(?:\["send"\]|\.send)\(\s*["']([^"']+)["']/g,
  );

  const mainAllChannels = [...new Set([...mainHandle, ...mainOn, ...mainWebContentsSend])].sort();

  const exposedGlobals = {};
  const spyElectron = {
    contextBridge: {
      exposeInMainWorld(name, api) {
        exposedGlobals[name] = api;
      },
    },
    ipcRenderer: {
      invoke: (channel) => ({ __kind: "invoke", channel }),
      send: (channel) => ({ __kind: "send", channel }),
      on: (channel) => ({ __kind: "on", channel }),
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
    require: (id) => {
      if (id === "electron") return spyElectron;
      throw new Error(`Unexpected require in preload.cjs: ${id}`);
    },
    __filename: preloadPath,
    __dirname: path.dirname(preloadPath),
  });
  vm.runInContext(preloadSource, context, { filename: preloadPath });

  const globalNames = Object.keys(exposedGlobals);
  const primaryApi = exposedGlobals.catcut || {};
  const members = {};
  const countsByKind = { invoke: 0, send: 0, subscribe: 0, syncFn: 0, boolean: 0 };
  const preloadChannels = new Set();

  for (const [key, val] of Object.entries(primaryApi)) {
    if (typeof val === "boolean") {
      members[key] = { kind: "boolean", value: val };
      countsByKind.boolean += 1;
      continue;
    }
    if (typeof val !== "function") continue;

    // Probe the spy to classify invoke / send / subscribe / syncFn
    let capturedEvent = null;
    const origOn = spyElectron.ipcRenderer.on;
    const origInvoke = spyElectron.ipcRenderer.invoke;
    const origSend = spyElectron.ipcRenderer.send;
    spyElectron.ipcRenderer.on = (ch) => {
      capturedEvent = { kind: "subscribe", channel: ch };
    };
    spyElectron.ipcRenderer.invoke = (ch) => {
      capturedEvent = { kind: "invoke", channel: ch };
      return Promise.resolve();
    };
    spyElectron.ipcRenderer.send = (ch) => {
      capturedEvent = { kind: "send", channel: ch };
    };

    try {
      const res = val(() => {});
      if (capturedEvent) {
        members[key] = capturedEvent;
        countsByKind[capturedEvent.kind] += 1;
        preloadChannels.add(capturedEvent.channel);
        if (typeof res === "function") res();
      } else {
        members[key] = { kind: "syncFn" };
        countsByKind.syncFn += 1;
      }
    } finally {
      spyElectron.ipcRenderer.on = origOn;
      spyElectron.ipcRenderer.invoke = origInvoke;
      spyElectron.ipcRenderer.send = origSend;
    }
  }

  const preloadOnlyChannels = [...preloadChannels].filter((ch) => !mainAllChannels.includes(ch)).sort();
  const allChannels = [...new Set([...mainAllChannels, ...preloadOnlyChannels])].sort();

  return {
    summary: {
      mainChannelsTotal: mainAllChannels.length,
      mainHandleTotal: mainHandle.length,
      mainOnTotal: mainOn.length,
      mainWebContentsSendTotal: mainWebContentsSend.length,
      preloadOnlyChannelsTotal: preloadOnlyChannels.length,
      allChannelsTotal: allChannels.length,
      preloadGlobalsCount: globalNames.length,
      preloadMembersCount: Object.keys(members).length,
      preloadMembersByKind: countsByKind,
    },
    main: {
      handle: mainHandle,
      on: mainOn,
      webContentsSend: mainWebContentsSend,
    },
    preload: {
      globals: globalNames,
      members,
      preloadOnlyChannels,
    },
    allChannels,
  };
}

export function extractLegacySurface(rootDir = DEFAULT_ROOT) {
  return {
    routes: extractRoutes(rootDir),
    ipcPreload: extractIpcAndPreload(rootDir),
  };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}`) {
  const write = process.argv.includes("--write");
  const surface = extractLegacySurface(DEFAULT_ROOT);
  if (write) {
    const snapshotsDir = path.join(DEFAULT_ROOT, "tests", "snapshots");
    mkdirSync(snapshotsDir, { recursive: true });
    writeFileSync(
      path.join(snapshotsDir, "legacy-routes.snapshot.json"),
      `${JSON.stringify(surface.routes, null, 2)}\n`,
      "utf8",
    );
    writeFileSync(
      path.join(snapshotsDir, "legacy-ipc-preload.snapshot.json"),
      `${JSON.stringify(surface.ipcPreload, null, 2)}\n`,
      "utf8",
    );
    console.log("Wrote snapshots:", {
      routes: surface.routes.summary,
      ipcPreload: surface.ipcPreload.summary,
    });
  } else {
    console.log(JSON.stringify({ routes: surface.routes.summary, ipcPreload: surface.ipcPreload.summary }, null, 2));
  }
}
