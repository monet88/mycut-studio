import nodeFs from "node:fs";

export interface UpdaterLogger {
  log: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
}

export interface HotUpdaterState {
  activeVersion: string | null;
  previousStableVersion: string | null;
  verified: boolean;
  bootAttempts: number;
  lastCheckedAt?: string;
}

export function readUpdaterState(
  stateFilePath: string,
  fs: typeof nodeFs = nodeFs,
  logger: UpdaterLogger = console,
): HotUpdaterState {
  try {
    if (fs.existsSync(stateFilePath)) {
      const parsed = JSON.parse(fs.readFileSync(stateFilePath, "utf-8")) as Partial<HotUpdaterState>;
      return {
        activeVersion: parsed.activeVersion ?? null,
        previousStableVersion: parsed.previousStableVersion ?? null,
        verified: parsed.verified ?? true,
        bootAttempts: parsed.bootAttempts ?? 0,
        lastCheckedAt: parsed.lastCheckedAt,
      };
    }
  } catch (err) {
    logger.error("[HotUpdater] Failed to read state.json:", err);
  }
  return { activeVersion: null, previousStableVersion: null, verified: true, bootAttempts: 0 };
}

export function writeUpdaterState(
  stateFilePath: string,
  state: HotUpdaterState,
  fs: typeof nodeFs = nodeFs,
  logger: UpdaterLogger = console,
): void {
  try {
    const tmpPath = `${stateFilePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), "utf-8");
    fs.renameSync(tmpPath, stateFilePath);
  } catch (err) {
    logger.error("[HotUpdater] Failed to write state.json:", err);
  }
}
