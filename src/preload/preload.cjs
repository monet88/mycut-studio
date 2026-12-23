var s = Object.defineProperty;
var d = Object.getOwnPropertyDescriptor;
var p = Object.getOwnPropertyNames;
var l = Object.prototype.hasOwnProperty;
var u = (o, t, a, i) => {
  if ((t && typeof t == "object") || typeof t == "function")
    for (let n of p(t))
      !l.call(o, n) && n !== a && s(o, n, { get: () => t[n], enumerable: !(i = d(t, n)) || i.enumerable });
  return o;
};
var m = (o) => u(s({}, "__esModule", { value: !0 }), o);
var g = {};
module.exports = m(g);
var e = require("electron"),
  c = {
    minimize: () => e.ipcRenderer.invoke("catcut:window-minimize"),
    maximize: () => e.ipcRenderer.invoke("catcut:window-maximize"),
    close: () => e.ipcRenderer.invoke("catcut:window-close"),
    isMaximized: () => e.ipcRenderer.invoke("catcut:window-is-maximized"),
    onMaximizedChange: (o) => {
      let t = (a, i) => {
        try {
          o(!!i);
        } catch {}
      };
      return (
        e.ipcRenderer.on("catcut:window-maximized-changed", t),
        () => {
          e.ipcRenderer.removeListener("catcut:window-maximized-changed", t);
        }
      );
    },
  },
  r = {
    isElectron: !0,
    getPathForFile: (o) => {
      try {
        return e.webUtils.getPathForFile(o) || "";
      } catch {
        return "";
      }
    },
    getAppInfo: () => e.ipcRenderer.invoke("catcut:get-app-info"),
    openFileDialog: (o) => e.ipcRenderer.invoke("catcut:open-files", o),
    openFolderDialog: (o) => e.ipcRenderer.invoke("catcut:open-folder", o),
    showItemInFolder: (o) => e.ipcRenderer.invoke("catcut:show-in-folder", o),
    openExternal: (o) => e.ipcRenderer.invoke("catcut:open-external", o),
    clearAppCache: () => e.ipcRenderer.invoke("catcut:clear-app-cache"),
    getAppCacheInfo: () => e.ipcRenderer.invoke("catcut:get-app-cache-info"),
    getAppVersion: () => e.ipcRenderer.invoke("update:get-version"),
    checkForUpdates: () => e.ipcRenderer.invoke("update:check"),
    startHotUpdate: () => e.ipcRenderer.invoke("update:start"),
    relaunchApp: () => e.ipcRenderer.invoke("update:relaunch"),
    markBootVerified: () => e.ipcRenderer.send("update:boot-verified"),
    notifyUiReady: () => e.ipcRenderer.send("catcut:ui-ready"),
    onUpdateProgress: (o) => {
      let t = (a, i) => o(i);
      return (e.ipcRenderer.on("update:progress", t), () => e.ipcRenderer.removeListener("update:progress", t));
    },
    ...c,
  };
e.contextBridge.exposeInMainWorld("catcut", r);
e.contextBridge.exposeInMainWorld("catcutStudio", r);
e.contextBridge.exposeInMainWorld("foxStudio", r);
e.contextBridge.exposeInMainWorld("electronAPI", { ...c, ...r });
