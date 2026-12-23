import "../csp-init";
import type { z } from "zod";
import { SettingsSchema } from "../../../shared/contracts/domain/settings";
import {
  AuthGoogleStartResponseSchema,
  AuthSessionResponseSchema,
  AuthSignOutResponseSchema,
  FeedbackResponseSchema,
  ProjectCacheInfoResponseSchema,
  ProjectClearCacheResponseSchema,
  ProjectCreateResponseSchema,
  ProjectDeleteResponseSchema,
  ProjectDuplicateResponseSchema,
  ProjectGetResponseSchema,
  ProjectImportZipResponseSchema,
  ProjectListResponseSchema,
  ProjectSaveResponseSchema,
  ProjectTouchOpenResponseSchema,
  R2CommunityResponseSchema,
  R2LegalResponseSchema,
  R2NotificationsReadResponseSchema,
  R2NotificationsResponseSchema,
  R2PromoResponseSchema,
  R2SupportResponseSchema,
  SettingsSaveResponseSchema,
  type FeedbackRequest,
  type ProjectCreateRequest,
  type ProjectSaveRequest,
  type R2NotificationsReadRequest,
  type SettingsSaveRequest,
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

function assertSameOriginPath(path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new ApiClientError(0, `Refused non-relative API path: ${path}`, {
      code: "INVALID_URL",
    });
  }
  return path;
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
  async function request<T>(
    path: string,
    schema: z.ZodType<T>,
    init?: RequestInit,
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
    if (!response.ok) {
      throw new ApiClientError(response.status, extractErrorMessage(rawText, response.status));
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawText);
    } catch {
      throw new ApiClientError(response.status, "Invalid JSON response", { code: "INVALID_JSON" });
    }

    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      }));
      throw new ApiClientError(response.status, "Response validation failed", {
        code: "INVALID_RESPONSE",
        issues,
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
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
export const apiClient = createApiClient();
