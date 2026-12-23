import { copyFileSync, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RUNTIME = path.join(ROOT, "out", "runtime");

const REQUIRED_PATHS = [
  path.join(ROOT, "catcut-clone", "dist", "index.html"),
  path.join(ROOT, "catcut-clone", "server"),
  path.join(ROOT, "catcut-clone", "scripts"),
  path.join(ROOT, "src", "main", "main.cjs"),
  path.join(ROOT, "src", "preload", "preload.cjs"),
  path.join(ROOT, "src", "backend", "server.cjs"),
  path.join(ROOT, "extracted", "backend", "data", "voices.dat"),
  path.join(ROOT, "extracted", "backend", "data", "preview_scripts.dat"),
];

export function stageRuntime() {
  for (const required of REQUIRED_PATHS) {
    if (!existsSync(required)) {
      throw new Error(`Missing required legacy input for staged runtime: ${required}`);
    }
  }

  rmSync(RUNTIME, { recursive: true, force: true });
  mkdirSync(path.join(RUNTIME, "dist-electron"), { recursive: true });
  mkdirSync(path.join(RUNTIME, "dist-server", "data"), { recursive: true });
  mkdirSync(path.join(RUNTIME, "server", "data"), { recursive: true });
  mkdirSync(path.join(RUNTIME, "bin"), { recursive: true });

  writeFileSync(
    path.join(RUNTIME, "package.json"),
    `${JSON.stringify(
      {
        name: "catcut",
        version: "1.0.3",
        private: true,
        main: "dist-electron/main.cjs",
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  cpSync(path.join(ROOT, "catcut-clone", "dist"), path.join(RUNTIME, "dist"), { recursive: true });
  cpSync(path.join(ROOT, "catcut-clone", "server"), path.join(RUNTIME, "server"), { recursive: true });
  cpSync(path.join(ROOT, "catcut-clone", "scripts"), path.join(RUNTIME, "scripts"), { recursive: true });

  copyFileSync(path.join(ROOT, "src", "main", "main.cjs"), path.join(RUNTIME, "dist-electron", "main.cjs"));
  copyFileSync(path.join(ROOT, "src", "preload", "preload.cjs"), path.join(RUNTIME, "dist-electron", "preload.cjs"));
  copyFileSync(path.join(ROOT, "src", "backend", "server.cjs"), path.join(RUNTIME, "dist-server", "server.cjs"));

  for (const dat of ["voices.dat", "preview_scripts.dat"]) {
    const src = path.join(ROOT, "extracted", "backend", "data", dat);
    copyFileSync(src, path.join(RUNTIME, "dist-server", "data", dat));
    copyFileSync(src, path.join(RUNTIME, "server", "data", dat));
  }

  const nativeBin = path.join(ROOT, "native", "bin");
  if (existsSync(nativeBin)) {
    cpSync(nativeBin, path.join(RUNTIME, "bin"), { recursive: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  stageRuntime();
  console.log(`Staged legacy runtime at ${RUNTIME}`);
}
