import nodeFs from "node:fs";

export function getOriginalFs(fallbackFs: typeof nodeFs = nodeFs): typeof nodeFs {
  try {
    // Keep require literal intact so main bundling can mark original-fs external.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("original-fs") as typeof nodeFs;
  } catch {
    return fallbackFs;
  }
}
