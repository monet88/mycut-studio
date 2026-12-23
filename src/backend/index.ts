import { startServer } from "./app/startServer";

export { runStartupCleanup, scheduleStartupCleanup } from "./app/cleanup";
export { createApp, resolveAppDataDir, type AppInstance, type CreateAppDeps, type RouteEntry } from "./app/createApp";
export {
  createLegacyBridge,
  isLegacyRoutePath,
  LEGACY_PREFIXES,
  type ExpressAppLike,
  type LegacyBridge,
  type LegacyBridgeOptions,
} from "./app/legacy-bridge";
export { startServer, type StartedServer, type StartServerOptions } from "./app/startServer";
export {
  createHttpAuthMiddleware,
  isProtectedPath,
  isValidSessionToken,
  normalizeRequestPath,
  PROTECTED_PREFIXES,
} from "./core/http-auth";

const shouldAutoStart =
  process.env.CATCUT_EMBEDDED === "1" ||
  (process.env.NODE_ENV !== "test" &&
    !process.env.TEST_RUNNER &&
    !process.argv.some((arg) => arg.includes("test_") || arg.includes("scratch")));

if (shouldAutoStart) {
  void startServer({ exitOnBindError: true }).catch((err) => {
    console.error("[Server] Fatal startup error:", err);
    process.exit(1);
  });
}
