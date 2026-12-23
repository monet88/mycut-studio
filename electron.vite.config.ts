import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import type { Plugin } from "vite";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const BOOT_SCRIPT_PATH = path.resolve(ROOT, "src", "renderer", "src", "boot.js");

function catcutBootScriptPlugin(): Plugin {
  let isServe = false;
  let emittedSrc = "/v2-assets/boot.js";

  return {
    name: "catcut-boot-script",
    config() {
      return { base: "/" };
    },
    configResolved(config) {
      isServe = config.command === "serve";
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url ?? "";
        const qIndex = rawUrl.indexOf("?");
        const rawPath = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex);
        const search = qIndex === -1 ? "" : rawUrl.slice(qIndex);
        if (rawPath === "/v2-assets/boot.js") {
          res.setHeader("Content-Type", "application/javascript; charset=utf-8");
          res.setHeader("Cache-Control", "no-cache");
          res.end(readFileSync(BOOT_SCRIPT_PATH, "utf8"));
          return;
        }
        let decodedPath = rawPath;
        try {
          decodedPath = decodeURIComponent(rawPath);
        } catch {
          // Leave malformed paths untouched for downstream middleware.
        }
        if (/^\/index\.html[. ]*$/.test(decodedPath.replace(/\/+/g, "/").toLowerCase())) {
          req.url = `/${search}`;
        }
        next();
      });
    },
    buildStart() {
      if (isServe) {
        emittedSrc = "/v2-assets/boot.js";
        return;
      }
      this.addWatchFile(BOOT_SCRIPT_PATH);
      const source = readFileSync(BOOT_SCRIPT_PATH, "utf8");
      const hash = createHash("sha256").update(source).digest("hex").slice(0, 8);
      const fileName = `v2-assets/boot-${hash}.js`;
      emittedSrc = `/${fileName}`;
      this.emitFile({ type: "asset", fileName, source });
    },
    transformIndexHtml() {
      return [
        {
          tag: "script",
          attrs: { src: emittedSrc },
          injectTo: "body-prepend",
        },
      ];
    },
  };
}

export default defineConfig({
  main: {
    build: {
      externalizeDeps: false,
      rolldownOptions: {
        external: ["original-fs"],
      },
    },
  },
  preload: {
    build: {
      externalizeDeps: false,
      isolatedEntries: true,
    },
  },
  renderer: {
    publicDir: path.resolve(ROOT, "catcut-clone", "dist"),
    plugins: [react(), catcutBootScriptPlugin()],
    build: {
      assetsDir: "v2-assets",
      copyPublicDir: false,
    },
  },
});
