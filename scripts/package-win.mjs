import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateReleaseManifest } from "./generate-release-manifest.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const electronBuilderCli = require.resolve("electron-builder/cli.js");
const dirOnly = process.argv.includes("--dir-only");

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.TEST_RUNNER;

const args = [
  electronBuilderCli,
  "--win",
  "--x64",
  ...(dirOnly ? ["--dir"] : []),
  "--config",
  "electron-builder.yml",
  "--publish",
  "never",
];

const child = spawn(process.execPath, args, {
  cwd: ROOT,
  env,
  stdio: "inherit",
});

child.once("error", (err) => {
  console.error("[package-win] Failed to spawn electron-builder:", err);
  process.exit(1);
});

child.once("exit", async (code, signal) => {
  if (signal) {
    console.error(`[package-win] electron-builder terminated by signal ${signal}`);
    process.exit(1);
  }
  if ((code ?? 1) !== 0) {
    process.exit(code ?? 1);
  }
  if (!dirOnly) {
    try {
      const { sumsPath, versionJsonPath } = await generateReleaseManifest();
      console.log(`[package-win] Release manifests ready: ${sumsPath}, ${versionJsonPath}`);
    } catch (err) {
      console.error("[package-win] Failed to generate release manifests:", err);
      process.exit(1);
    }
  }
  process.exit(0);
});
