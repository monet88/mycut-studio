import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const electronBuilderCli = require.resolve("electron-builder/cli.js");

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.TEST_RUNNER;

const args = [
  electronBuilderCli,
  "--win",
  "--x64",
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

child.once("exit", (code, signal) => {
  if (signal) {
    console.error(`[package-win] electron-builder terminated by signal ${signal}`);
    process.exit(1);
  }
  process.exit(code ?? 1);
});
