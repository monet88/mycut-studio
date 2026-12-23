import nodeFs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LOW_RAM_THRESHOLD_GB } from "../bootstrap/switches";
import type { UpdaterLogger } from "../updater/state";

export const MAIN_LOG_MAX_BYTES = 2 * 1024 * 1024;
export const PERF_LOG_MAX_BYTES = 512 * 1024;
export const SERVER_LOG_RING_SIZE = 40;

export interface CreateMainLoggerOptions {
  userDataDir: string;
  isPackaged: boolean;
  env?: NodeJS.ProcessEnv;
  totalMemBytes?: number;
  consoleLog?: (...args: unknown[]) => void;
  fs?: typeof nodeFs;
}

export interface MainLogger extends UpdaterLogger {
  logPerf: (event: string, extra?: string) => void;
  pushServerLog: (chunk: unknown) => void;
  getRecentServerLogs: (count?: number) => string[];
  getMainLogPath: () => string | null;
  getPerfLogPath: () => string | null;
  close: () => void;
}

export function createMainLogger(options: CreateMainLoggerOptions): MainLogger {
  const env = options.env ?? process.env;
  const fs = options.fs ?? nodeFs;
  const consoleLog = options.consoleLog ?? console.log;
  const totalRamGb = (options.totalMemBytes ?? os.totalmem()) / (1024 * 1024 * 1024);
  const isLowRam = totalRamGb <= LOW_RAM_THRESHOLD_GB;

  let mainLogPath: string | null = null;
  let perfLogPath: string | null = null;
  let stream: nodeFs.WriteStream | null = null;
  const serverLogs: string[] = [];

  if (!options.isPackaged || env.CATCUT_DEBUG_LOG === "1") {
    try {
      const logsDir = path.join(options.userDataDir, "logs");
      fs.mkdirSync(logsDir, { recursive: true });

      mainLogPath = path.join(logsDir, "catcut-main.log");
      if (fs.existsSync(mainLogPath) && fs.statSync(mainLogPath).size > MAIN_LOG_MAX_BYTES) {
        fs.truncateSync(mainLogPath, 0);
      }
      stream = fs.createWriteStream(mainLogPath, { flags: "a" });
      stream.on("error", () => {
        stream = null;
      });

      perfLogPath = path.join(logsDir, "catcut-perf.log");
      if (fs.existsSync(perfLogPath) && fs.statSync(perfLogPath).size > PERF_LOG_MAX_BYTES) {
        fs.truncateSync(perfLogPath, 0);
      }
    } catch {
      mainLogPath = null;
      perfLogPath = null;
      stream = null;
    }
  }

  const writeLine = (args: unknown[]): void => {
    const line = `[${new Date().toISOString()}] ${args.map(String).join(" ")}`;
    if (!options.isPackaged) {
      consoleLog(line);
    }
    if (stream) {
      try {
        stream.write(`${line}\n`);
      } catch {
        // Ignore stream write failures after unexpected handle closure.
      }
    }
  };

  return {
    log(...args: unknown[]): void {
      writeLine(args);
    },
    warn(...args: unknown[]): void {
      writeLine(["[warn]", ...args]);
    },
    error(...args: unknown[]): void {
      writeLine(["[error]", ...args]);
    },
    logPerf(event: string, extra = ""): void {
      if (!perfLogPath) return;
      try {
        const rssMb = Math.round(process.memoryUsage().rss / 1_048_576);
        const freeMb = Math.round(os.freemem() / (1024 * 1024));
        const line = `[${new Date().toISOString()}] [${event}] rss=${rssMb}MB free=${freeMb}MB/${totalRamGb.toFixed(1)}GB lowRam=${isLowRam}${extra ? ` ${extra}` : ""}\n`;
        fs.appendFile(perfLogPath, line, () => {});
      } catch {
        // Ignore best-effort perf logging errors.
      }
    },
    pushServerLog(chunk: unknown): void {
      for (const line of String(chunk).split(/\r?\n/)) {
        if (!line.trim()) continue;
        serverLogs.push(line);
        if (serverLogs.length > SERVER_LOG_RING_SIZE) {
          serverLogs.shift();
        }
        writeLine(["[server]", line]);
      }
    },
    getRecentServerLogs(count = 12): string[] {
      if (count <= 0) return [];
      return serverLogs.slice(-count);
    },
    getMainLogPath(): string | null {
      return mainLogPath;
    },
    getPerfLogPath(): string | null {
      return perfLogPath;
    },
    close(): void {
      if (!stream) return;
      const activeStream = stream;
      stream = null;
      try {
        activeStream.end();
      } catch {
        // Ignore errors while closing log stream during teardown.
      }
    },
  };
}
