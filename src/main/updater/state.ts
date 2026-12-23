import nodeFs from "node:fs";
import { HotUpdaterStateSchema, type HotUpdaterState } from "../../shared/contracts";

export type { HotUpdaterState };

export interface UpdaterLogger {
  log: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
}

export function readUpdaterState(
  stateFilePath: string,
  fs: typeof nodeFs = nodeFs,
  logger: UpdaterLogger = console,
): HotUpdaterState {
  try {
    if (fs.existsSync(stateFilePath)) {
      const raw: unknown = JSON.parse(fs.readFileSync(stateFilePath, "utf-8"));
      const parsed = HotUpdaterStateSchema.safeParse(raw);
      if (parsed.success) {
        return parsed.data;
      }
      logger.error("[HotUpdater] Invalid state.json schema:", parsed.error);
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
