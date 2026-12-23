import { existsSync } from "node:fs";
import path from "node:path";

const runtimeDir = path.resolve(__dirname, "../runtime");
const legacyMain = path.join(runtimeDir, "dist-electron", "main.cjs");

if (!existsSync(legacyMain)) {
  throw new Error(
    `Missing staged legacy main at ${legacyMain}. Run "pnpm build" to assemble out/runtime before launching.`,
  );
}

process.chdir(runtimeDir);
// eslint-disable-next-line @typescript-eslint/no-require-imports
require(legacyMain);
