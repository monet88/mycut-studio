import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stageRuntime } from "./stage-runtime.mjs";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RUNTIME = path.join(ROOT, "out", "runtime");

stageRuntime();

const dataRoot = process.env.CATCUT_DATA_ROOT
  ? path.resolve(process.env.CATCUT_DATA_ROOT)
  : path.join(ROOT, ".cache", "dev-data");
const localAppData = path.join(dataRoot, "LocalAppData");
const appData = path.join(dataRoot, "Roaming");
mkdirSync(localAppData, { recursive: true });
mkdirSync(appData, { recursive: true });

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.TEST_RUNNER;
env.LOCALAPPDATA = localAppData;
env.APPDATA = appData;

const electronExe = require("electron");
const child = spawn(electronExe, [RUNTIME, ...process.argv.slice(2)], {
  cwd: RUNTIME,
  env,
  stdio: "inherit",
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
