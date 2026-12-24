import "../csp-init";
import { z } from "zod";
import {
  ExportProgressSchema,
  ExportResponseSchema,
  type ExportCancelRequest,
  type ExportRequest,
} from "../../../shared/contracts/domain/export";
import { SettingsSchema } from "../../../shared/contracts/domain/settings";
import {
  AppFavoritesSaveResponseSchema,
  AppFavoritesSchema,
  AuthGoogleStartResponseSchema,
  AuthSessionResponseSchema,
  AuthSignOutResponseSchema,
  AutoCaptionsCancelResponseSchema,
  AutoCaptionsProgressResponseSchema,
  AutoCaptionsStartResponseSchema,
  BrollDeleteResponseSchema,
  BrollFilesResponseSchema,
  BrollUploadResponseSchema,
  ClonedVoiceCreateRequestSchema,
  ClonedVoiceMutationResponseSchema,
  ClonedVoicesResponseSchema,
  DiagnosticInfoResponseSchema,
  ExportCaptionsResponseSchema,
  ExportCheckUniqueNameResponseSchema,
  ExportBenchmarkResponseSchema,
  ExportCancelResponseSchema,
  ExportStillFrameResponseSchema,
  ExportTimelineZipResponseSchema,
  FeedbackResponseSchema,
  FontFavoritesSaveResponseSchema,
  FontFavoritesSchema,
  FootageAddToEditorResponseSchema,
  FootageBatchDeleteResponseSchema,
  FootageCutJobsResponseSchema,
  FootageDeleteResponseSchema,
  FootageDownloadCutResponseSchema,
  FootageExportZipResponseSchema,
  FootageFormatsResponseSchema,
  FootageHeatmapResponseSchema,
  FootageProjectDetailResponseSchema,
  FootageProjectSaveRequestSchema,
  FootageProjectsResponseSchema,
  FootageSearchResponseSchema,
  GenerateProxyResponseSchema,
  MediaCheckFileExistsResponseSchema,
  MediaRevealInFolderResponseSchema,
  ProjectAuditMediaResponseSchema,
  ProjectCacheInfoResponseSchema,
  ProjectCacheManifestResponseSchema,
  ProjectClearCacheResponseSchema,
  ProjectCreateResponseSchema,
  ProjectDeleteAssetResponseSchema,
  ProjectDeleteResponseSchema,
  ProjectDuplicateResponseSchema,
  ProjectExtractFilmstripResponseSchema,
  ProjectGenerateWaveformResponseSchema,
  ProjectGetResponseSchema,
  ProjectImportZipResponseSchema,
  ProjectLinkMediaResponseSchema,
  ProjectListResponseSchema,
  ProjectMediaTimingResponseSchema,
  ProjectProxyStatusResponseSchema,
  ProjectSaveResponseSchema,
  ProjectTimelineZoomResponseSchema,
  ProjectTouchOpenResponseSchema,
  ProjectUploadStreamResponseSchema,
  R2CacheStatusResponseSchema,
  R2CatalogResponseSchema,
  R2CatalogStatusResponseSchema,
  R2CommunityResponseSchema,
  R2LegalResponseSchema,
  R2NotificationsReadResponseSchema,
  R2NotificationsResponseSchema,
  R2PrefetchResponseSchema,
  R2PromoResponseSchema,
  R2SupportResponseSchema,
  ReverseProgressResponseSchema,
  SettingsResetResponseSchema,
  SettingsSaveResponseSchema,
  SystemCacheInfoResponseSchema,
  SystemClearCacheResponseSchema,
  SystemPathsResponseSchema,
  TtsVoicesResponseSchema,
  VerifyModelsResponseSchema,
  VideoReverseCancelResponseSchema,
  VideoReverseStartResponseSchema,
  VoiceAddToEditorRequestSchema,
  VoiceAddToEditorResponseSchema,
  VoiceDraftStateSaveRequestSchema,
  VoiceDraftStateSchema,
  VoiceEnginesResponseSchema,
  VoiceGenerateResponseSchema,
  VoiceHistoryResponseSchema,
  VoiceModelStatusResponseSchema,
  VoicePreviewPoolsResponseSchema,
  VoicePreviewScriptResponseSchema,
  VoiceSampleTranscribeResponseSchema,
  VoiceSampleUploadResponseSchema,
  VoiceSimpleSuccessResponseSchema,
  VoiceTempSampleDeleteResponseSchema,
  WhisperModelsResponseSchema,
  type AppFavorites,
  type AutoCaptionsStartRequest,
  type BrollUploadRequest,
  type ExportCaptionsRequest,
  type ExportCheckUniqueNameRequest,
  type ExportStillFrameRequest,
  type FeedbackRequest,
  type FootageAddToEditorRequest,
  type FootageCutsBatchRequest,
  type FootageDownloadCutRequest,
  type FootageExportZipRequest,
  type FootageOpenExportFolderRequest,
  type FootageSearchRequest,
  type GenerateProxyRequest,
  type MediaCheckFileExistsRequest,
  type MediaRevealInFolderRequest,
  type ProjectCreateRequest,
  type ProjectDeleteAssetRequest,
  type ProjectExtractFilmstripRequest,
  type ProjectGenerateWaveformRequest,
  type ProjectLinkMediaRequest,
  type ProjectSaveRequest,
  type R2NotificationsReadRequest,
  type R2PrefetchRequest,
  type SettingsSaveRequest,
  type SystemClearCacheRequest,
  type VerifyModelsRequest,
  type VideoReverseStartRequest,
  type VoiceGenerateRequest,
} from "../../../shared/contracts/http/schemas";
import { UpdateManifestSchema } from "../../../shared/contracts/ipc/schemas";

export interface ApiErrorIssue {
  path: string;
  message: string;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly error: string;
  readonly code?: string;
  readonly issues?: ReadonlyArray<ApiErrorIssue>;

  constructor(
    status: number,
    error: string,
    options?: { code?: string; issues?: ReadonlyArray<ApiErrorIssue> },
  ) {
    super(error);
    this.name = "ApiClientError";
    this.status = status;
    this.error = error;
    this.code = options?.code;
    this.issues = options?.issues;
  }
}

export interface ImportProjectZipOptions {
  projectName?: string;
  fileName?: string;
  signal?: AbortSignal;
}

export interface UploadProjectStreamOptions {
  fileName: string;
  type?: string;
  source?: string;
  duration?: number;
  projectName?: string;
  resolution?: string;
  isProxyEnabled?: boolean;
  signal?: AbortSignal;
}

export interface PreviewScriptParams {
  language?: string;
  description?: string;
  category?: string;
  exclude?: string;
}

export type R2AssetCatalogName =
  | "audio"
  | "models"
  | "stickers"
  | "filters"
  | "transitions"
  | "effects"
  | "text-effects"
  | "text-animations"
  | "animations"
  | "voices";

function assertSameOriginPath(path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new ApiClientError(0, `Refused non-relative API path: ${path}`, {
      code: "INVALID_URL",
    });
  }
  return path;
}

function assertSafeHeaderValue(name: string, value: string): string {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 32 || code === 127) {
      throw new ApiClientError(0, `Invalid control character in header ${name}`, {
        code: "INVALID_HEADER",
      });
    }
  }
  return value;
}

function extractErrorMessage(rawText: string, status: number): string {
  const trimmed = rawText.trim();
  if (trimmed) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: unknown; message?: unknown };
      if (typeof parsed.error === "string" && parsed.error.trim()) return parsed.error;
      // /api/update/manifest returns { ok: false, message } on 400/404.
      if (typeof parsed.message === "string" && parsed.message.trim()) return parsed.message;
    } catch {
      return trimmed;
    }
  }
  return `HTTP ${status}`;
}

export function createApiClient(fetchImpl?: typeof globalThis.fetch) {
  function errorCodeForStatus(status: number): string | undefined {
    return status === 503 ? "SERVICE_UNAVAILABLE" : undefined;
  }

  async function request<T>(
    path: string,
    schema: z.ZodType<T>,
    init?: RequestInit,
    options?: { allowOkFalseStatuses?: readonly number[] },
  ): Promise<T> {
    const safePath = assertSameOriginPath(path);
    let response: Response;
    try {
      response = await (fetchImpl ? fetchImpl(safePath, init) : globalThis.fetch(safePath, init));
    } catch (err) {
      const isAbort =
        Boolean(init?.signal?.aborted) || (err as { name?: unknown } | null)?.name === "AbortError";
      const message =
        err instanceof Error && err.message
          ? err.message
          : isAbort
            ? "Request aborted"
            : "Network request failed";
      throw new ApiClientError(0, message, { code: isAbort ? "ABORT_ERROR" : "NETWORK_ERROR" });
    }

    const rawText = await response.text();
    const canInspectBody =
      response.ok || Boolean(options?.allowOkFalseStatuses?.includes(response.status));
    if (!canInspectBody) {
      throw new ApiClientError(response.status, extractErrorMessage(rawText, response.status), {
        code: errorCodeForStatus(response.status),
      });
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawText);
    } catch {
      if (!response.ok) {
        throw new ApiClientError(response.status, extractErrorMessage(rawText, response.status), {
          code: errorCodeForStatus(response.status),
        });
      }
      throw new ApiClientError(response.status, "Invalid JSON response", { code: "INVALID_JSON" });
    }

    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      if (!response.ok) {
        throw new ApiClientError(response.status, extractErrorMessage(rawText, response.status), {
          code: errorCodeForStatus(response.status),
        });
      }
      const issues = parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      }));
      throw new ApiClientError(response.status, "Response validation failed", {
        code: "INVALID_RESPONSE",
        issues,
      });
    }
    const envelope = parsed.data as { ok?: unknown; success?: unknown };
    if (!response.ok && envelope?.ok !== false && envelope?.success !== false) {
      throw new ApiClientError(response.status, extractErrorMessage(rawText, response.status), {
        code: errorCodeForStatus(response.status),
      });
    }
    return parsed.data;
  }

  function jsonPostInit(body: unknown, signal?: AbortSignal): RequestInit {
    return {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
      signal,
    };
  }

  function withRefresh(basePath: string, refresh?: boolean): string {
    return refresh ? `${basePath}?refresh=1` : basePath;
  }

  return {
    listProjects: (signal?: AbortSignal) =>
      request("/api/projects", ProjectListResponseSchema, { signal }),
    getProject: (id: string, signal?: AbortSignal) =>
      request(`/api/projects/${encodeURIComponent(id)}`, ProjectGetResponseSchema, { signal }),
    createProject: (input?: ProjectCreateRequest, signal?: AbortSignal) =>
      request("/api/projects/create", ProjectCreateResponseSchema, jsonPostInit(input ?? {}, signal)),
    saveProject: (id: string, patch: ProjectSaveRequest, signal?: AbortSignal) =>
      request(
        `/api/projects/${encodeURIComponent(id)}/save`,
        ProjectSaveResponseSchema,
        jsonPostInit(patch, signal),
      ),
    deleteProject: (id: string, signal?: AbortSignal) =>
      request(`/api/projects/${encodeURIComponent(id)}`, ProjectDeleteResponseSchema, {
        method: "DELETE",
        signal,
      }),
    duplicateProject: (id: string, signal?: AbortSignal) =>
      request(`/api/projects/${encodeURIComponent(id)}/duplicate`, ProjectDuplicateResponseSchema, {
        method: "POST",
        cache: "no-store",
        signal,
      }),
    touchOpenProject: (id: string, signal?: AbortSignal) =>
      request(
        `/api/projects/${encodeURIComponent(id)}/touch-open`,
        ProjectTouchOpenResponseSchema,
        jsonPostInit({}, signal),
      ),
    getProjectCacheInfo: (id: string, signal?: AbortSignal) =>
      request(`/api/projects/${encodeURIComponent(id)}/cache-info`, ProjectCacheInfoResponseSchema, {
        signal,
      }),
    clearProjectCache: (id: string, signal?: AbortSignal) =>
      request(`/api/projects/${encodeURIComponent(id)}/clear-cache`, ProjectClearCacheResponseSchema, {
        method: "POST",
        signal,
      }),
    importProjectZip: (body: BodyInit, options?: ImportProjectZipOptions) => {
      const headers: Record<string, string> = { "Content-Type": "application/zip" };
      if (options?.projectName) headers["x-project-name"] = encodeURIComponent(options.projectName);
      if (options?.fileName) headers["x-file-name"] = encodeURIComponent(options.fileName);
      return request("/api/projects/import-zip", ProjectImportZipResponseSchema, {
        method: "POST",
        headers,
        body,
        signal: options?.signal,
      });
    },

    getSettings: (signal?: AbortSignal) => request("/api/settings", SettingsSchema, { signal }),
    saveSettings: (patch: SettingsSaveRequest, signal?: AbortSignal) =>
      request("/api/settings", SettingsSaveResponseSchema, jsonPostInit(patch, signal)),

    getAuthSession: (signal?: AbortSignal) =>
      request("/api/auth/session", AuthSessionResponseSchema, { cache: "no-store", signal }),
    startGoogleAuth: (signal?: AbortSignal) =>
      request("/api/auth/google/start", AuthGoogleStartResponseSchema, jsonPostInit({}, signal)),
    signOut: (signal?: AbortSignal) =>
      request("/api/auth/signout", AuthSignOutResponseSchema, jsonPostInit({}, signal)),

    submitFeedback: (payload: FeedbackRequest, signal?: AbortSignal) =>
      request("/api/feedback", FeedbackResponseSchema, jsonPostInit(payload, signal)),

    getNotifications: (refresh?: boolean, signal?: AbortSignal) =>
      request(withRefresh("/api/r2/catalog/notifications", refresh), R2NotificationsResponseSchema, {
        cache: "no-store",
        signal,
      }),
    markNotificationsRead: (payload: R2NotificationsReadRequest, signal?: AbortSignal) =>
      request("/api/r2/notifications/read", R2NotificationsReadResponseSchema, jsonPostInit(payload, signal)),
    getCommunity: (refresh?: boolean, signal?: AbortSignal) =>
      request(withRefresh("/api/r2/catalog/community", refresh), R2CommunityResponseSchema, {
        cache: "no-store",
        signal,
      }),
    getSupport: (refresh?: boolean, signal?: AbortSignal) =>
      request(withRefresh("/api/r2/catalog/support", refresh), R2SupportResponseSchema, {
        cache: "no-store",
        signal,
      }),
    getLegal: (refresh?: boolean, signal?: AbortSignal) =>
      request(withRefresh("/api/r2/catalog/legal", refresh), R2LegalResponseSchema, {
        cache: "no-store",
        signal,
      }),
    getPromo: (refresh?: boolean, signal?: AbortSignal) =>
      request(withRefresh("/api/r2/catalog/promo", refresh), R2PromoResponseSchema, {
        cache: "no-store",
        signal,
      }),

    getUpdateManifest: (signal?: AbortSignal) =>
      request("/api/update/manifest", UpdateManifestSchema, { cache: "no-store", signal }),

    // Phase 4: System & Settings
    getSystemPaths: (signal?: AbortSignal) =>
      request("/api/system/paths", SystemPathsResponseSchema, { signal }),
    getSystemCacheInfo: (signal?: AbortSignal) =>
      request("/api/system/cache-info", SystemCacheInfoResponseSchema, { cache: "no-store", signal }),
    clearSystemCache: (options?: SystemClearCacheRequest, signal?: AbortSignal) =>
      request("/api/system/clear-cache", SystemClearCacheResponseSchema, jsonPostInit(options ?? {}, signal)),
    clearAppCache: (signal?: AbortSignal) =>
      request("/api/system/clear-app-cache", SystemClearCacheResponseSchema, jsonPostInit({}, signal)),
    resetSettings: (signal?: AbortSignal) =>
      request("/api/settings/reset", SettingsResetResponseSchema, jsonPostInit({}, signal)),
    getDiagnosticInfo: (signal?: AbortSignal) =>
      request("/api/system/diagnostic-info", DiagnosticInfoResponseSchema, { cache: "no-store", signal }),
    verifyAndListModels: (payload: VerifyModelsRequest, signal?: AbortSignal) =>
      request(
        "/api/verify-and-list-models",
        VerifyModelsResponseSchema,
        jsonPostInit(payload, signal),
        { allowOkFalseStatuses: [400] },
      ),

    // Phase 4: Favorites & R2 Catalogs
    getFavorites: (signal?: AbortSignal) =>
      request("/api/favorites", AppFavoritesSchema, { cache: "no-store", signal }),
    saveFavorites: (patch: AppFavorites, signal?: AbortSignal) =>
      request("/api/favorites", AppFavoritesSaveResponseSchema, jsonPostInit(patch, signal)),
    getFontFavorites: (signal?: AbortSignal) =>
      request("/api/font-favorites", FontFavoritesSchema, { cache: "no-store", signal }),
    saveFontFavorites: (favorites: string[], signal?: AbortSignal) =>
      request("/api/font-favorites", FontFavoritesSaveResponseSchema, jsonPostInit({ favorites }, signal)),
    getR2Catalog: (catalog: R2AssetCatalogName, refresh?: boolean, signal?: AbortSignal) =>
      request(withRefresh(`/api/r2/catalog/${catalog}`, refresh), R2CatalogResponseSchema, {
        cache: "no-store",
        signal,
      }),
    getR2CatalogStatus: (signal?: AbortSignal) =>
      request("/api/r2/catalog/status", R2CatalogStatusResponseSchema, { cache: "no-store", signal }),
    getR2CacheStatus: (signal?: AbortSignal) =>
      request("/api/r2/cache-status", R2CacheStatusResponseSchema, { cache: "no-store", signal }),
    r2Prefetch: (payload: R2PrefetchRequest, signal?: AbortSignal) =>
      request(
        "/api/r2/prefetch",
        R2PrefetchResponseSchema,
        jsonPostInit(payload, signal),
        { allowOkFalseStatuses: [400, 404] },
      ),

    // Phase 4: Media, Upload/Delete Asset & Action Modals
    exportStillFrame: (payload: ExportStillFrameRequest, signal?: AbortSignal) =>
      request("/api/export-still-frame", ExportStillFrameResponseSchema, jsonPostInit(payload, signal)),
    revealInFolder: (payload: MediaRevealInFolderRequest, signal?: AbortSignal) =>
      request("/api/media/reveal-in-folder", MediaRevealInFolderResponseSchema, jsonPostInit(payload, signal)),
    checkFileExists: (payload: MediaCheckFileExistsRequest, signal?: AbortSignal) =>
      request("/api/media/check-file-exists", MediaCheckFileExistsResponseSchema, jsonPostInit(payload, signal)),
    uploadProjectStream: async (projectId: string, body: BodyInit, options: UploadProjectStreamOptions) => {
      const headers: Record<string, string> = {
        "x-file-name": encodeURIComponent(options.fileName),
      };
      if (options.type) headers["x-file-type"] = assertSafeHeaderValue("x-file-type", options.type);
      if (options.source) headers["x-file-source"] = assertSafeHeaderValue("x-file-source", options.source);
      if (Number.isFinite(options.duration)) {
        headers["x-file-duration"] = String(options.duration);
      }
      if (options.resolution) {
        headers["x-proxy-resolution"] = assertSafeHeaderValue("x-proxy-resolution", options.resolution);
      }
      const params = new URLSearchParams();
      if (options.projectName) params.set("projectName", options.projectName);
      if (options.isProxyEnabled !== undefined) {
        params.set("isProxyEnabled", options.isProxyEnabled ? "true" : "false");
      }
      const query = params.toString();
      return request(
        `/api/projects/${encodeURIComponent(projectId)}/upload-stream${query ? `?${query}` : ""}`,
        ProjectUploadStreamResponseSchema,
        { method: "POST", headers, body, signal: options.signal },
      );
    },
    deleteProjectAsset: (projectId: string, payload: ProjectDeleteAssetRequest, signal?: AbortSignal) =>
      request(`/api/projects/${encodeURIComponent(projectId)}/delete-asset`, ProjectDeleteAssetResponseSchema, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal,
      }),
    checkUniqueExportName: (payload: ExportCheckUniqueNameRequest, signal?: AbortSignal) =>
      request("/api/export/check-unique-name", ExportCheckUniqueNameResponseSchema, jsonPostInit(payload, signal)),
    exportCaptions: (payload: ExportCaptionsRequest, signal?: AbortSignal) =>
      request("/api/export/captions", ExportCaptionsResponseSchema, jsonPostInit(payload, signal)),
    getReverseProgress: (jobId: string, signal?: AbortSignal) =>
      request(`/api/video/reverse/progress/${encodeURIComponent(jobId)}`, ReverseProgressResponseSchema, {
        cache: "no-store",
        signal,
      }),
    getAutoCaptionsProgress: (signal?: AbortSignal) =>
      request("/api/auto-captions/progress", AutoCaptionsProgressResponseSchema, {
        cache: "no-store",
        signal,
      }),
    linkProjectMedia: (projectId: string, payload: ProjectLinkMediaRequest, signal?: AbortSignal) =>
      request(
        `/api/projects/${encodeURIComponent(projectId)}/link-media`,
        ProjectLinkMediaResponseSchema,
        jsonPostInit(payload, signal),
      ),
    saveTimelineZoom: (projectId: string, timelineZoom: number, signal?: AbortSignal) =>
      request(
        `/api/projects/${encodeURIComponent(projectId)}/timeline-zoom`,
        ProjectTimelineZoomResponseSchema,
        jsonPostInit({ timelineZoom }, signal),
      ),
    auditProjectMedia: (projectId: string, isProxyEnabled?: boolean, signal?: AbortSignal) => {
      const qs =
        isProxyEnabled !== undefined ? `?isProxyEnabled=${isProxyEnabled ? "true" : "false"}` : "";
      return request(
        `/api/projects/${encodeURIComponent(projectId)}/audit-media${qs}`,
        ProjectAuditMediaResponseSchema,
        { cache: "no-store", signal },
      );
    },
    getProxyStatus: (projectId: string, signal?: AbortSignal) =>
      request(
        `/api/projects/${encodeURIComponent(projectId)}/proxy-status`,
        ProjectProxyStatusResponseSchema,
        { cache: "no-store", signal },
      ),
    generateWaveform: (
      projectId: string,
      payload: ProjectGenerateWaveformRequest,
      signal?: AbortSignal,
    ) =>
      request(
        `/api/projects/${encodeURIComponent(projectId)}/cache/generate-waveform`,
        ProjectGenerateWaveformResponseSchema,
        jsonPostInit(payload, signal),
      ),
    extractFilmstrip: (
      projectId: string,
      payload: ProjectExtractFilmstripRequest,
      signal?: AbortSignal,
    ) =>
      request(
        `/api/projects/${encodeURIComponent(projectId)}/filmstrip-extract`,
        ProjectExtractFilmstripResponseSchema,
        jsonPostInit(payload, signal),
      ),
    getMediaTiming: (projectId: string, videoUrl: string, assetId?: string, signal?: AbortSignal) => {
      const params = new URLSearchParams({ videoUrl });
      if (assetId) params.set("assetId", assetId);
      return request(
        `/api/projects/${encodeURIComponent(projectId)}/media-timing?${params.toString()}`,
        ProjectMediaTimingResponseSchema,
        { cache: "no-store", signal },
      );
    },
    getCacheManifest: (projectId: string, signal?: AbortSignal) =>
      request(
        `/api/projects/${encodeURIComponent(projectId)}/cache/manifest`,
        ProjectCacheManifestResponseSchema,
        { cache: "no-store", signal },
      ),
    generateProxy: (payload: GenerateProxyRequest, signal?: AbortSignal) =>
      request("/api/generate-proxy", GenerateProxyResponseSchema, jsonPostInit(payload, signal)),
    getBrollFiles: (signal?: AbortSignal) =>
      request("/api/broll-files", BrollFilesResponseSchema, { cache: "no-store", signal }),
    uploadBroll: (payload: BrollUploadRequest, signal?: AbortSignal) =>
      request("/api/upload-broll", BrollUploadResponseSchema, jsonPostInit(payload, signal)),
    deleteBroll: (name: string, signal?: AbortSignal) =>
      request(`/api/delete-broll/${encodeURIComponent(name)}`, BrollDeleteResponseSchema, {
        method: "DELETE",
        signal,
      }),
    startVideoExport: (payload: ExportRequest, signal?: AbortSignal) =>
      request("/api/export-video", ExportResponseSchema, jsonPostInit(payload, signal)),
    stickerCacheCheck: (
      payload: {
        stickerId: string;
        animated?: boolean;
        loopDuration?: number;
        animationLoop?: string;
        animationLoopSpeed?: number;
        fps?: number;
        size?: number;
      },
      signal?: AbortSignal,
    ) =>
      request(
        "/api/export/sticker-cache-check",
        z.looseObject({
          hit: z.boolean(),
          cacheKey: z.string(),
          path: z.string().optional(),
          isVideo: z.boolean().optional(),
        }),
        jsonPostInit(payload, signal),
      ),
    stickerUpload: (
      cacheKey: string,
      body: Blob | ArrayBuffer | Uint8Array,
      options?: { animated?: boolean; fps?: number; signal?: AbortSignal },
    ) =>
      request(
        "/api/export/sticker-upload",
        z.looseObject({
          path: z.string(),
          isVideo: z.boolean().optional(),
        }),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            "x-cache-key": assertSafeHeaderValue("x-cache-key", cacheKey),
            "x-animated": options?.animated ? "1" : "0",
            ...(options?.fps ? { "x-fps": String(options.fps) } : {}),
          },
          body: body as BodyInit,
          signal: options?.signal,
        },
      ),
    getExportProgress: (jobId: string, signal?: AbortSignal) =>
      request(`/api/export-progress/${encodeURIComponent(jobId)}`, ExportProgressSchema, {
        cache: "no-store",
        signal,
      }),
    cancelExport: (payload: ExportCancelRequest, signal?: AbortSignal) =>
      request("/api/export-cancel", ExportCancelResponseSchema, jsonPostInit(payload, signal)),
    exportTimelineZip: (payload: Record<string, unknown>, signal?: AbortSignal) =>
      request("/api/export-timeline-zip", ExportTimelineZipResponseSchema, jsonPostInit(payload, signal)),
    exportBenchmark10s: (payload: { mediaPath?: string } = {}, signal?: AbortSignal) =>
      request("/api/export-benchmark-10s", ExportBenchmarkResponseSchema, jsonPostInit(payload, signal)),
    startVideoReverse: (payload: VideoReverseStartRequest, signal?: AbortSignal) =>
      request("/api/video/reverse", VideoReverseStartResponseSchema, jsonPostInit(payload, signal)),
    cancelVideoReverse: (jobId?: string, signal?: AbortSignal) =>
      request(
        "/api/video/reverse/cancel",
        VideoReverseCancelResponseSchema,
        jsonPostInit(jobId ? { jobId } : {}, signal),
      ),
    startAutoCaptions: (payload: AutoCaptionsStartRequest, signal?: AbortSignal) =>
      request("/api/auto-captions", AutoCaptionsStartResponseSchema, jsonPostInit(payload, signal)),
    cancelAutoCaptions: (signal?: AbortSignal) =>
      request("/api/auto-captions/cancel", AutoCaptionsCancelResponseSchema, jsonPostInit({}, signal)),
    getWhisperModels: (signal?: AbortSignal) =>
      request("/api/auto-captions/whisper-models", WhisperModelsResponseSchema, {
        cache: "no-store",
        signal,
      }),

    // Phase 4: Voice Studio & Voice Clone
    getVoiceEngines: (signal?: AbortSignal) =>
      request("/api/voice-studio/engines", VoiceEnginesResponseSchema, { cache: "no-store", signal }),
    getVoiceModelsStatus: (signal?: AbortSignal) =>
      request("/api/voice-studio/models/status", VoiceModelStatusResponseSchema, { cache: "no-store", signal }),
    dismissVoiceModelPrompt: (signal?: AbortSignal) =>
      request("/api/voice-studio/dismiss-model-prompt", VoiceSimpleSuccessResponseSchema, jsonPostInit({}, signal)),
    downloadVoiceModel: (engineId: string, signal?: AbortSignal) =>
      request("/api/voice-studio/models/download", VoiceSimpleSuccessResponseSchema, jsonPostInit({ engineId }, signal)),
    cancelVoiceModelDownload: (engineId: string, signal?: AbortSignal) =>
      request("/api/voice-studio/models/cancel", VoiceSimpleSuccessResponseSchema, jsonPostInit({ engineId }, signal)),
    deleteVoiceModel: (engineId: string, signal?: AbortSignal) =>
      request(`/api/voice-studio/models/${encodeURIComponent(engineId)}`, VoiceSimpleSuccessResponseSchema, {
        method: "DELETE",
        signal,
      }),
    getVoiceDraftState: (signal?: AbortSignal) =>
      request("/api/voice-studio/draft-state", VoiceDraftStateSchema, { cache: "no-store", signal }),
    saveVoiceDraftState: (state: z.input<typeof VoiceDraftStateSaveRequestSchema>, signal?: AbortSignal) =>
      request("/api/voice-studio/draft-state", VoiceDraftStateSchema, jsonPostInit(state, signal)),
    getVoiceHistory: (signal?: AbortSignal) =>
      request("/api/voice-studio/history", VoiceHistoryResponseSchema, { cache: "no-store", signal }),
    deleteVoiceHistoryItem: (id: string, signal?: AbortSignal) =>
      request(`/api/voice-studio/history/${encodeURIComponent(id)}`, VoiceHistoryResponseSchema, {
        method: "DELETE",
        signal,
      }),
    clearVoiceHistory: (signal?: AbortSignal) =>
      request("/api/voice-studio/history", VoiceHistoryResponseSchema, { method: "DELETE", signal }),
    generateVoice: (payload: VoiceGenerateRequest, signal?: AbortSignal) =>
      request("/api/voice-studio/generate", VoiceGenerateResponseSchema, jsonPostInit(payload, signal)),
    addVoiceToEditor: (payload: z.input<typeof VoiceAddToEditorRequestSchema>, signal?: AbortSignal) =>
      request("/api/voice-studio/add-to-editor", VoiceAddToEditorResponseSchema, jsonPostInit(payload, signal)),
    getTtsVoices: (engine?: string, signal?: AbortSignal) =>
      request(
        engine ? `/api/tts/voices?engine=${encodeURIComponent(engine)}` : "/api/tts/voices",
        TtsVoicesResponseSchema,
        { cache: "no-store", signal },
      ),
    getClonedVoices: (signal?: AbortSignal) =>
      request("/api/cloned-voices", ClonedVoicesResponseSchema, { cache: "no-store", signal }),
    createClonedVoice: (payload: z.input<typeof ClonedVoiceCreateRequestSchema>, signal?: AbortSignal) =>
      request("/api/cloned-voices", ClonedVoiceMutationResponseSchema, jsonPostInit(payload, signal)),
    uploadVoiceSample: (file: File, signal?: AbortSignal) =>
      request("/api/cloned-voices/upload-sample", VoiceSampleUploadResponseSchema, {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "x-file-name": encodeURIComponent(file.name),
        },
        body: file,
        signal,
      }),
    linkVoiceSample: (filePath: string, signal?: AbortSignal) =>
      request(
        "/api/cloned-voices/link-sample",
        VoiceSampleUploadResponseSchema,
        jsonPostInit({ filePath }, signal),
      ),
    transcribeVoiceSample: (audioUrl: string, signal?: AbortSignal) =>
      request(
        "/api/cloned-voices/transcribe-sample",
        VoiceSampleTranscribeResponseSchema,
        jsonPostInit({ audioUrl }, signal),
      ),
    deleteTempVoiceSample: (audioUrl: string, signal?: AbortSignal) =>
      request(
        `/api/cloned-voices/temp-sample?audioUrl=${encodeURIComponent(audioUrl)}`,
        VoiceTempSampleDeleteResponseSchema,
        { method: "DELETE", signal },
      ),
    deleteClonedVoice: (id: string, signal?: AbortSignal) =>
      request(`/api/cloned-voices/${encodeURIComponent(id)}`, ClonedVoiceMutationResponseSchema, {
        method: "DELETE",
        signal,
      }),
    getPreviewPools: (signal?: AbortSignal) =>
      request("/api/cloned-voices/preview-pools", VoicePreviewPoolsResponseSchema, { signal }),
    getPreviewScript: (params?: PreviewScriptParams, signal?: AbortSignal) => {
      const search = new URLSearchParams();
      if (params?.language) search.set("language", params.language);
      if (params?.description) search.set("description", params.description);
      if (params?.category) search.set("category", params.category);
      if (params?.exclude) search.set("exclude", params.exclude);
      const qs = search.toString();
      return request(
        qs ? `/api/cloned-voices/preview-script?${qs}` : "/api/cloned-voices/preview-script",
        VoicePreviewScriptResponseSchema,
        { signal },
      );
    },

    // Phase 4: Footage Finder
    listFootageProjects: (signal?: AbortSignal) =>
      request("/api/footage/projects", FootageProjectsResponseSchema, { cache: "no-store", signal }),
    getFootageProject: (id: string, signal?: AbortSignal) =>
      request(`/api/footage/projects/${encodeURIComponent(id)}`, FootageProjectDetailResponseSchema, {
        cache: "no-store",
        signal,
      }),
    createFootageProject: (name?: string, signal?: AbortSignal) =>
      request("/api/footage/projects/create", FootageProjectDetailResponseSchema, jsonPostInit({ name }, signal)),
    saveFootageProject: (id: string, patch: z.input<typeof FootageProjectSaveRequestSchema>, signal?: AbortSignal) =>
      request(
        `/api/footage/projects/${encodeURIComponent(id)}/save`,
        FootageProjectDetailResponseSchema,
        jsonPostInit(patch, signal),
      ),
    renameFootageProject: (id: string, name: string, signal?: AbortSignal) =>
      request(
        `/api/footage/projects/${encodeURIComponent(id)}/rename`,
        FootageProjectDetailResponseSchema,
        jsonPostInit({ name }, signal),
      ),
    deleteFootageProject: (id: string, signal?: AbortSignal) =>
      request(`/api/footage/projects/${encodeURIComponent(id)}`, FootageDeleteResponseSchema, {
        method: "DELETE",
        signal,
      }),
    duplicateFootageProject: (id: string, signal?: AbortSignal) =>
      request(
        `/api/footage/projects/${encodeURIComponent(id)}/duplicate`,
        FootageProjectDetailResponseSchema,
        jsonPostInit({}, signal),
      ),
    batchDeleteFootageProjects: (projectIds: string[], signal?: AbortSignal) =>
      request("/api/footage/projects/batch-delete", FootageBatchDeleteResponseSchema, jsonPostInit({ projectIds }, signal)),
    searchFootage: (payload: FootageSearchRequest, signal?: AbortSignal) =>
      request("/api/footage/search", FootageSearchResponseSchema, jsonPostInit(payload, signal)),
    getFootageHeatmap: (videoId: string, refresh?: boolean, signal?: AbortSignal) =>
      request(
        withRefresh(`/api/footage/heatmap/${encodeURIComponent(videoId)}`, refresh),
        FootageHeatmapResponseSchema,
        { cache: "no-store", signal },
      ),
    getFootageFormats: (videoId: string, signal?: AbortSignal) =>
      request(`/api/footage/formats/${encodeURIComponent(videoId)}`, FootageFormatsResponseSchema, {
        cache: "no-store",
        signal,
      }),
    startFootageCutsBatch: (payload: FootageCutsBatchRequest, signal?: AbortSignal) =>
      request("/api/footage/cuts/batch", FootageCutJobsResponseSchema, jsonPostInit(payload, signal)),
    downloadFootageCut: (payload: FootageDownloadCutRequest, signal?: AbortSignal) =>
      request("/api/footage/download-cut", FootageDownloadCutResponseSchema, jsonPostInit(payload, signal)),
    downloadAllFootageCuts: (payload: FootageCutsBatchRequest, signal?: AbortSignal) =>
      request("/api/footage/download-all-cuts", FootageCutJobsResponseSchema, jsonPostInit(payload, signal)),
    openFootageExportFolder: (payload: FootageOpenExportFolderRequest, signal?: AbortSignal) =>
      request("/api/footage/open-export-folder", FootageDeleteResponseSchema, jsonPostInit(payload, signal)),
    exportFootageCutsZip: (payload: FootageExportZipRequest, signal?: AbortSignal) =>
      request("/api/footage/cuts/export-zip", FootageExportZipResponseSchema, jsonPostInit(payload, signal)),
    addFootageToEditor: (payload: FootageAddToEditorRequest, signal?: AbortSignal) =>
      request("/api/footage/add-to-editor", FootageAddToEditorResponseSchema, jsonPostInit(payload, signal)),
    getFootageProjectCutJobs: (projectId: string, signal?: AbortSignal) =>
      request(`/api/footage/cuts/project/${encodeURIComponent(projectId)}`, FootageCutJobsResponseSchema, {
        cache: "no-store",
        signal,
      }),
    cancelFootageCutJob: (jobId: string, signal?: AbortSignal) =>
      request(`/api/footage/cuts/${encodeURIComponent(jobId)}/cancel`, FootageDeleteResponseSchema, jsonPostInit({}, signal)),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
export const apiClient = createApiClient();
