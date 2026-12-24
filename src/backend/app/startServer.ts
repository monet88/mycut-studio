import http from "node:http";
import net from "node:net";
import { scheduleStartupCleanup } from "./cleanup";
import { createApp, resolveAppDataDir, type AppInstance, type CreateAppDeps } from "./createApp";

const DEFAULT_BACKEND_PORT = 6500;
const BACKEND_PORT_RANGE = 100;

export interface StartServerOptions extends CreateAppDeps {
  port?: number;
  startupCleanupDelayMs?: number;
  projectConsolidationDelayMs?: number;
  exitOnBindError?: boolean;
  onBeforeReady?: (instance: AppInstance) => void;
}

export interface StartedServer {
  server: http.Server;
  port: number;
  baseUrl: string;
  app: AppInstance["app"];
  isLegacyLoaded: AppInstance["isLegacyLoaded"];
  approveExportDir: AppInstance["approveExportDir"];
  getRegisteredRoutes: AppInstance["getRegisteredRoutes"];
  close: () => Promise<void>;
}

function isLoopbackPortFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.listen(port, "127.0.0.1", () => {
      probe.close(() => resolve(true));
    });
  });
}

async function resolveListenPort(options: StartServerOptions): Promise<number> {
  if (options.port !== undefined) {
    return options.port;
  }
  const envPort = (options.env ?? process.env).PORT;
  if (envPort) {
    const parsed = Number.parseInt(envPort, 10);
    if (Number.isInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }
  for (let offset = 0; offset < BACKEND_PORT_RANGE; offset += 1) {
    const candidate = DEFAULT_BACKEND_PORT + offset;
    if (await isLoopbackPortFree(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    `Could not find an available port in range ${DEFAULT_BACKEND_PORT}-${DEFAULT_BACKEND_PORT + BACKEND_PORT_RANGE - 1}.`,
  );
}

export async function startServer(options: StartServerOptions = {}): Promise<StartedServer> {
  const port = await resolveListenPort(options);
  const parentPort =
    options.parentPort !== undefined
      ? options.parentPort
      : ((process as NodeJS.Process & {
          parentPort?: StartServerOptions["parentPort"];
        }).parentPort ?? null);
  const instance = createApp({ ...options, parentPort });
  const server = http.createServer(instance.app);
  server.requestTimeout = 0;
  server.timeout = 0;

  let cancelCleanup: (() => void) | null = null;
  let consolidationTimer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;

  const onSignal = () => {
    void close();
  };

  const close = async (): Promise<void> => {
    if (closed) return;
    closed = true;
    process.removeListener("SIGTERM", onSignal);
    process.removeListener("SIGINT", onSignal);
    if (consolidationTimer) {
      clearTimeout(consolidationTimer);
      consolidationTimer = null;
    }
    cancelCleanup?.();
    cancelCleanup = null;
    instance.dispose();
    await new Promise<void>((resolve) => {
      server.closeAllConnections?.();
      server.close(() => resolve());
    });
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const onError = (err: NodeJS.ErrnoException) => {
        console.error("[Server] HTTP server error:", err);
        if (err.code === "EADDRINUSE") {
          console.error(
            `[Server] Port ${port} is busy (EADDRINUSE). Exiting so it can be cleanly restarted.`,
          );
          if (options.exitOnBindError) {
            process.exit(1);
          }
        }
        reject(err);
      };
      server.once("error", onError);
      server.listen(port, "127.0.0.1", () => {
        server.removeListener("error", onError);
        resolve();
      });
    });
  } catch (err) {
    instance.dispose();
    throw err;
  }

  const addr = server.address();
  const boundPort = addr && typeof addr !== "string" ? addr.port : port;
  const baseUrl = `http://127.0.0.1:${boundPort}`;

  console.log(`CatCut Server running directly on ${baseUrl}`);

  if (options.onBeforeReady) {
    options.onBeforeReady(instance);
  }
  const readyHook = (globalThis as { __catcutServerReady?: () => void }).__catcutServerReady;
  if (typeof readyHook === "function") {
    try {
      readyHook();
    } catch {
      // Ignore ready hook errors to keep HTTP server running.
    }
  }
  try {
    (process as { parentPort?: { postMessage?: (msg: unknown) => void } }).parentPort?.postMessage?.({
      type: "ready",
      port: boundPort,
    });
  } catch {
    // Ignore parentPort errors outside Electron utilityProcess.
  }

  // o8() telemetry stays intentionally suppressed per ADR 0009.
  const consolidationDelayMs = options.projectConsolidationDelayMs ?? 1_500;
  consolidationTimer = setTimeout(() => {
    consolidationTimer = null;
    try {
      instance.projectStore.consolidateDuplicateProjects();
    } catch {
      // Ignore consolidation sweep failures during startup.
    }
  }, consolidationDelayMs);
  consolidationTimer.unref?.();
  cancelCleanup = scheduleStartupCleanup(
    resolveAppDataDir(options),
    options.startupCleanupDelayMs,
    (dirPath) => instance.exportJobs.isDirPinned(dirPath),
  );
  process.once("SIGTERM", onSignal);
  process.once("SIGINT", onSignal);

  return {
    server,
    port: boundPort,
    baseUrl,
    app: instance.app,
    isLegacyLoaded: instance.isLegacyLoaded,
    approveExportDir: instance.approveExportDir,
    getRegisteredRoutes: instance.getRegisteredRoutes,
    close,
  };
}
