import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "out", "backend");
const ENTRY = path.join(ROOT, "src", "backend", "index.ts");
const LEGACY_SRC = path.join(ROOT, "src", "backend", "server.cjs");
const LEGACY_OUT = path.join(OUT_DIR, "legacy-server.cjs");
const SERVER_OUT = path.join(OUT_DIR, "server.cjs");

export async function buildBackend() {
  if (!existsSync(LEGACY_SRC)) {
    throw new Error(`Missing legacy backend bundle: ${LEGACY_SRC}`);
  }
  mkdirSync(OUT_DIR, { recursive: true });
  await esbuild.build({
    entryPoints: [ENTRY],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node24",
    outfile: SERVER_OUT,
    external: ["electron", "./legacy-server.cjs"],
    logLevel: "silent",
  });
  copyFileSync(LEGACY_SRC, LEGACY_OUT);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildBackend();
  console.log(`Built backend bundle at ${SERVER_OUT}`);
}
