import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export function createTempDirManager(defaultPrefix: string): {
  makeTempDir: (prefix?: string) => string;
  cleanupTempDirs: () => void;
} {
  const tempDirs: string[] = [];
  return {
    makeTempDir(prefix = defaultPrefix): string {
      const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
      tempDirs.push(dir);
      return dir;
    },
    cleanupTempDirs(): void {
      while (tempDirs.length > 0) {
        rmSync(tempDirs.pop()!, { recursive: true, force: true });
      }
    },
  };
}
