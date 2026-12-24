import fs from "node:fs";
import path from "node:path";

const EXPORT_ARTIFACT_EXTS = new Set([".mp4", ".mov", ".mkv", ".webm", ".mp3", ".wav", ".zip"]);
const MAX_PUBLIC_EXPORT_AGE_MS = 3_600_000;
const DEFAULT_CLEANUP_DELAY_MS = 1_500;

export function runStartupCleanup(
  appDataDir: string,
  now: () => number = Date.now,
  isDirProtected?: (dirPath: string) => boolean,
): void {
  try {
    const jobsDir = path.join(appDataDir, "jobs");
    if (fs.existsSync(jobsDir)) {
      for (const entry of fs.readdirSync(jobsDir, { withFileTypes: true })) {
        if (entry.isDirectory() && entry.name.startsWith("job_")) {
          const entryPath = path.join(jobsDir, entry.name);
          if (isDirProtected?.(entryPath)) continue;
          try {
            fs.rmSync(entryPath, { recursive: true, force: true });
          } catch {
            // Ignore locked or already removed job directories.
          }
        }
      }
      const seamsDir = path.join(jobsDir, "gl_seams");
      if (fs.existsSync(seamsDir)) {
        for (const entry of fs.readdirSync(seamsDir, { withFileTypes: true })) {
          const entryPath = path.join(seamsDir, entry.name);
          if (isDirProtected?.(entryPath)) continue;
          try {
            fs.rmSync(entryPath, { recursive: true, force: true });
          } catch {
            // Ignore locked or already removed seam artifacts.
          }
        }
      }
    }

    const publicDir = path.join(appDataDir, "public");
    if (fs.existsSync(publicDir)) {
      const cutoff = now() - MAX_PUBLIC_EXPORT_AGE_MS;
      for (const entry of fs.readdirSync(publicDir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        if (!EXPORT_ARTIFACT_EXTS.has(path.extname(entry.name).toLowerCase())) continue;
        const filePath = path.join(publicDir, entry.name);
        try {
          if (fs.statSync(filePath).mtimeMs < cutoff) {
            fs.unlinkSync(filePath);
          }
        } catch {
          // Ignore transient file access errors during background cleanup.
        }
      }
    }
  } catch (err) {
    console.warn("[ServerStart] Export artifact cleanup warning:", err);
  }
}

export function scheduleStartupCleanup(
  appDataDir: string,
  delayMs = DEFAULT_CLEANUP_DELAY_MS,
  isDirProtected?: (dirPath: string) => boolean,
): () => void {
  const timer = setTimeout(() => {
    runStartupCleanup(appDataDir, Date.now, isDirProtected);
  }, delayMs);
  timer.unref?.();
  return () => {
    clearTimeout(timer);
  };
}
