import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export function createTempDirManager(defaultPrefix: string): {
  makeTempDir: (prefix?: string) => string;
  cleanupTempDirs: () => void;
} {
  const tempDirs: string[] = [];
  return {
    makeTempDir(prefix = defaultPrefix): string {
      const dir = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), prefix)));
      tempDirs.push(dir);
      return dir;
    },
    cleanupTempDirs(): void {
      while (tempDirs.length > 0) {
        try {
          rmSync(tempDirs.pop()!, { recursive: true, force: true, maxRetries: 15, retryDelay: 250 });
        } catch {
          // Best-effort cleanup on Windows when a child process releases handles briefly after exit.
        }
      }
    },
  };
}
