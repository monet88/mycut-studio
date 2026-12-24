import { startServer, type StartedServer, type StartServerOptions } from "./app/startServer";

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
export { errorMessage, HttpError, scrubSecret, sendError, sendOkError } from "./core/errors";
export {
  createPathResolver,
  isPathInsideRoot,
  normalizeAudioDraftsDir,
  normalizeDraftsDir,
  resolveContainedPath,
  type BackendPaths,
  type BackendPathsOptions,
} from "./core/paths";
export {
  createSettingsService,
  DEFAULT_APP_FAVORITES,
  DEFAULT_FONT_FAVORITES,
  DEFAULT_GEMINI_MODELS,
  isAllowedServiceUrl,
  isMaskedSecret,
  maskSettings,
  resolveExternalEndpoints,
  type AppFavorites,
  type ExternalServiceEndpoints,
  type SettingsService,
  type SettingsServiceOptions,
  type StoredSettings,
} from "./core/settings";
export {
  APPROVE_EXPORT_DIR_MESSAGE_TYPE,
  createApprovedExportDirStore,
  type ApprovedExportDirStore,
  type ApprovedExportDirStoreOptions,
  type ParentPortLike,
} from "./export/approved-dirs";
export { createExportCacheRouter, type ExportCacheRouterDeps } from "./export/cache-router";
export { CLEANUP_EXPORT_EXTENSIONS, createExportCleanupRouter } from "./export/cleanup-router";
export { createExportJobManager, type ExportJobManager, type ExportProgressState } from "./export/jobs";
export { createExportProgressRouter } from "./export/progress-router";
export { createExportStillFrameRouter, type ExportStillFrameRouterDeps } from "./export/still-frame-router";
export { createExportTimelineZipRouter, type TimelineZipRouterDeps } from "./export/timeline-zip-router";
export {
  createProjectHistoryRouter,
  type ProjectHistoryRouterDeps,
} from "./projects/history-router";
export {
  collectAndVerifyExtractedFiles,
  handleImportZip,
  inspectZipEntries,
  type ImportZipDeps,
} from "./projects/import-zip";
export {
  createProjectsRouter,
  type ProjectsRouterDeps,
  type ProjectsRouterHandle,
} from "./projects/router";
export {
  createProjectsStaticRouter,
  type ProjectsStaticRouterDeps,
} from "./projects/static-routes";
export {
  createProjectStore,
  estimateProjectSize,
  formatCacheBytes,
  type ProjectConfigRecord,
  type ProjectSizeEstimate,
  type ProjectStore,
  type ProjectStoreDeps,
} from "./projects/store";
export {
  createExportReportStore,
  ExportProfiler,
  runFfmpeg,
  type ExportPerformanceReport,
  type ExportReportStore,
  type FfmpegProcessProfile,
  type RunFfmpegOptions,
} from "./export/runner";
export {
  ChildProcessRegistry,
  defaultKillProcessTree,
  JobRegistry,
  type ChildProcessLike,
  type KillTreeFn,
  type RegisteredJob,
} from "./jobs/registry";
export {
  createR2CatalogService,
  DEFAULT_MODELS_CATALOG,
  type CatalogResult,
  type CatalogSource,
  type PrefetchResult,
  type R2CatalogService,
  type R2CatalogServiceOptions,
  type R2Status,
} from "./catalog/r2";
export { createCatalogRouter, type CatalogRouterDeps } from "./catalog/router";
export {
  createSealedCatalogLoader,
  decryptSealedCatalog,
  normalizePreviewCategory,
  normalizePreviewLanguage,
  selectPreviewScript,
  type PreviewScriptPools,
  type PreviewScriptRequest,
  type SealedCatalogLoader,
  type SealedCatalogLoaderOptions,
  type SealedVoiceEntry,
} from "./catalog/sealed";
export { createDirectLinkRegistry, type DirectLinkRegistry, type DirectLinkRegistryOptions } from "./media/direct-links";
export {
  createMediaProbeService,
  getColorFlags,
  parseFfprobeAudioJson,
  parseFfprobeVideoJson,
  type AudioProbeMetadata,
  type MediaProbeService,
  type MediaProbeServiceOptions,
  type VideoProbeMetadata,
  type VideoTimingMetadata,
} from "./media/ffprobe";
export {
  buildProxyFfmpegArgs,
  createProxyJobQueue,
  getProxyPreset,
  isLegacyContainerFormat,
  type ProxyEncodeContext,
  type ProxyEncodeResult,
  type ProxyJobProgress,
  type ProxyJobQueue,
  type ProxyJobQueueOptions,
  type ProxyPreset,
  type ProxyTask,
} from "./media/proxy";
export { createMediaRouter, getMediaAllowedRoots, type MediaRouterDeps } from "./media/router";
export { createMediaStaticRouter, type MediaStaticRouterDeps } from "./media/static-routes";
export {
  buildMediaStreamUrl,
  parseMediaStreamPath,
  resolveExistingProjectDir,
  resolveMediaFilePath,
  type MediaAssetLike,
  type ResolveMediaOptions,
} from "./media/url";
export {
  createElectronShellAdapter,
  createSecretStore,
  type ElectronShellLike,
  type SafeStorageLike,
  type SafeStoragePortLike,
  type SecretStore,
  type ShellAdapter,
} from "./platform/adapters";
export { createAuthRouter, type AuthRouterDeps } from "./auth/router";
export { createBrollRouter, type BrollRouterDeps } from "./broll/router";
export {
  createDashboardReadsRouter,
  type DashboardReadsRouterDeps,
} from "./dashboard-reads/router";
export { createDebugLogRouter, type DebugLogRouterDeps } from "./debug-log/router";
export { createFeedbackRouter, type FeedbackRouterDeps } from "./feedback/router";
export { createSystemRouter, sortGeminiModels, type SystemRouterDeps } from "./system/router";
export {
  createFilmstripTelemetryStore,
  createTelemetryRouter,
  type FilmstripStatsSnapshot,
  type FilmstripTelemetryStore,
  type TelemetryRouterDeps,
} from "./telemetry/router";
export { createUpdateRouter, type UpdateRouterDeps } from "./update/router";
export {
  CPU_FAST_ENCODER,
  createRuntimeService,
  normalizeTtsDevice,
  PORTABLE_PYTHON_MARKER,
  STANDARD_BT709_COLOR_FLAGS,
  type EncoderSpec,
  type RuntimeDiscoveryOptions,
  type RuntimeService,
  type TtsDevice,
} from "./platform/runtime";

let activeStartedServer: StartedServer | null = null;
let inprocessStartPromise: Promise<StartedServer> | null = null;
let inprocessStartGen = 0;
let activeApproveExportDir: ((dir: string) => void) | null = null;
const pendingInprocessApprovals = new Set<string>();

function flushPendingApprovals(approve: (dir: string) => void): void {
  for (const dir of pendingInprocessApprovals) {
    approve(dir);
  }
  pendingInprocessApprovals.clear();
}

export function approveExportDir(dir: string): void {
  const trimmed = String(dir ?? "").trim();
  if (!trimmed) return;
  if (activeApproveExportDir) {
    activeApproveExportDir(trimmed);
  } else {
    pendingInprocessApprovals.add(trimmed);
  }
}

export async function startInprocessBackend(options: StartServerOptions = {}): Promise<StartedServer> {
  if (activeStartedServer) return activeStartedServer;
  if (inprocessStartPromise) return inprocessStartPromise;

  const gen = ++inprocessStartGen;
  const startPromise = startServer({
    ...options,
    exitOnBindError: options.exitOnBindError ?? false,
    onBeforeReady: (instance) => {
      if (gen === inprocessStartGen) {
        activeApproveExportDir = instance.approveExportDir;
        flushPendingApprovals(instance.approveExportDir);
      }
      options.onBeforeReady?.(instance);
    },
  });
  inprocessStartPromise = startPromise;

  try {
    const started = await startPromise;
    if (gen !== inprocessStartGen) {
      await started.close();
      throw new Error("In-process backend start aborted by shutdown.");
    }
    activeStartedServer = started;
    return started;
  } finally {
    if (inprocessStartPromise === startPromise) {
      inprocessStartPromise = null;
    }
  }
}

export async function stopInprocessBackend(): Promise<void> {
  inprocessStartGen += 1;
  activeApproveExportDir = null;
  pendingInprocessApprovals.clear();
  const started = activeStartedServer;
  activeStartedServer = null;
  const inflight = inprocessStartPromise;
  inprocessStartPromise = null;
  if (started) {
    await started.close();
  }
  if (inflight) {
    try {
      const resolved = await inflight;
      await resolved.close();
    } catch {
      // Ignore failures from an aborted in-flight start.
    }
  }
}

const isElectronMainProcess =
  Boolean(process.versions?.electron) && !(process as NodeJS.Process & { parentPort?: unknown }).parentPort;

const shouldAutoStart =
  process.env.CATCUT_INPROCESS_MANUAL !== "1" &&
  (process.env.CATCUT_EMBEDDED === "1" ||
    (process.env.NODE_ENV !== "test" &&
      !process.env.TEST_RUNNER &&
      !process.argv.some((arg) => arg.includes("test_") || arg.includes("scratch"))));

if (shouldAutoStart) {
  void startServer({
    exitOnBindError: !isElectronMainProcess,
    onBeforeReady: (instance) => {
      activeApproveExportDir = instance.approveExportDir;
      flushPendingApprovals(instance.approveExportDir);
    },
  })
    .then((started) => {
      activeStartedServer = started;
    })
    .catch((err) => {
      console.error("[Server] Fatal startup error:", err);
      if (!isElectronMainProcess) {
        process.exit(1);
      }
    });
}
