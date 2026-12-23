import { existsSync, statSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

let electronPath;
try {
  electronPath = require("electron");
} catch (err) {
  console.error("Failed to resolve 'electron' package:", err instanceof Error ? err.message : err);
  console.error('Remediation: run "pnpm install" (ensure allowBuilds.electron=true and postinstall runs install-electron).');
  process.exit(1);
}

if (typeof electronPath !== "string" || !existsSync(electronPath) || statSync(electronPath).size === 0) {
  console.error(`Electron binary missing or empty at: ${String(electronPath)}`);
  console.error('Remediation: run "pnpm exec install-electron" or "pnpm install --force".');
  process.exit(1);
}

console.log(`Electron binary verified: ${electronPath}`);
