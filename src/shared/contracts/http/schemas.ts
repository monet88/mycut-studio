import { z } from "zod";
import { ProjectPatchSchema, ProjectSchema } from "../domain/project";
import {
  AiKeySummarySchema,
  SettingsSchema,
  TtsProviderSummarySchema,
  TtsSettingsSchema,
} from "../domain/settings";

export const ApiErrorSchema = z.looseObject({
  error: z.string(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const BootPrefsSchema = z.looseObject({
  language: z.string(),
  defaultFrameRate: z.number(),
  defaultImageDuration: z.number(),
  totalRamGb: z.number(),
  isLowRamDevice: z.boolean(),
});
export type BootPrefs = z.infer<typeof BootPrefsSchema>;

export const SystemPathsResponseSchema = z.looseObject({
  home: z.string(),
  downloads: z.string(),
});
export type SystemPathsResponse = z.infer<typeof SystemPathsResponseSchema>;

export const ProjectCreateRequestSchema = z.looseObject({
  name: z.string().optional(),
});
export type ProjectCreateRequest = z.infer<typeof ProjectCreateRequestSchema>;

export const ProjectCreateResponseSchema = z.looseObject({
  success: z.literal(true),
  project: ProjectSchema,
});
export type ProjectCreateResponse = z.infer<typeof ProjectCreateResponseSchema>;

export const ProjectGetResponseSchema = z.looseObject({
  project: ProjectSchema,
  files: z
    .looseObject({
      videos: z.array(z.unknown()),
      audio: z.array(z.unknown()),
      images: z.array(z.unknown()),
    })
    .optional(),
  cache: z.looseObject({}).optional(),
});
export type ProjectGetResponse = z.infer<typeof ProjectGetResponseSchema>;

export const ProjectSaveRequestSchema = ProjectPatchSchema;
export type ProjectSaveRequest = z.infer<typeof ProjectSaveRequestSchema>;

export const ProjectSaveResponseSchema = z.looseObject({
  success: z.literal(true),
  project: ProjectSchema,
});
export type ProjectSaveResponse = z.infer<typeof ProjectSaveResponseSchema>;

export const ProjectListResponseSchema = z.looseObject({
  projects: z.array(ProjectSchema),
});
export type ProjectListResponse = z.infer<typeof ProjectListResponseSchema>;

export const ProjectHistoryItemSchema = z.looseObject({
  id: z.string().min(1),
  timestamp: z.number().optional(),
  dateFormatted: z.string().optional(),
  cutsCount: z.number().optional(),
  uniqueAssetsCount: z.number().optional(),
  totalDuration: z.number().optional(),
  title: z.string().optional(),
});
export type ProjectHistoryItem = z.infer<typeof ProjectHistoryItemSchema>;

export const ProjectHistoryListResponseSchema = z.looseObject({
  history: z.array(ProjectHistoryItemSchema),
});
export type ProjectHistoryListResponse = z.infer<typeof ProjectHistoryListResponseSchema>;

export const ProjectTimelineZoomRequestSchema = z.looseObject({
  timelineZoom: z.number().positive(),
});
export type ProjectTimelineZoomRequest = z.infer<typeof ProjectTimelineZoomRequestSchema>;

export const ProjectDeleteAssetRequestSchema = z.looseObject({
  assetId: z.string().optional(),
  url: z.string().optional(),
});
export type ProjectDeleteAssetRequest = z.infer<typeof ProjectDeleteAssetRequestSchema>;

export const ProjectLinkMediaRequestSchema = z.looseObject({
  filePath: z.string().min(1),
  name: z.string().optional(),
  type: z.string().optional(),
  duration: z.union([z.number(), z.string()]).optional(),
  width: z.union([z.number(), z.string()]).optional(),
  height: z.union([z.number(), z.string()]).optional(),
  projectName: z.string().optional(),
  resolution: z.string().optional(),
  isProxyEnabled: z.boolean().optional(),
  relinkAssetId: z.string().optional(),
});
export type ProjectLinkMediaRequest = z.infer<typeof ProjectLinkMediaRequestSchema>;

export const ProjectImportZipResponseSchema = z.looseObject({
  success: z.literal(true),
  projectId: z.string().min(1),
  projectName: z.string().min(1),
  project: ProjectSchema,
  totalClips: z.number(),
  importedMediaCount: z.number(),
  orientation: z.string().optional(),
  aspectRatio: z.string().optional(),
});
export type ProjectImportZipResponse = z.infer<typeof ProjectImportZipResponseSchema>;

export const ExportStillFrameRequestSchema = z.looseObject({
  base64: z.string().min(1),
  fileName: z.string().min(1),
  targetPath: z.string().optional(),
  projectId: z.string().optional(),
  importProject: z.boolean().optional(),
  width: z.union([z.number(), z.string()]).optional(),
  height: z.union([z.number(), z.string()]).optional(),
});
export type ExportStillFrameRequest = z.infer<typeof ExportStillFrameRequestSchema>;

export const ExportStillFrameResponseSchema = z.looseObject({
  success: z.literal(true),
  filePath: z.string(),
  fileName: z.string(),
  projectUrl: z.string().nullable(),
  asset: z.looseObject({}).nullable(),
});
export type ExportStillFrameResponse = z.infer<typeof ExportStillFrameResponseSchema>;

export const ProjectDeleteResponseSchema = z.looseObject({
  success: z.literal(true),
});
export type ProjectDeleteResponse = z.infer<typeof ProjectDeleteResponseSchema>;

export const ProjectDuplicateResponseSchema = z.looseObject({
  success: z.literal(true),
  project: ProjectSchema,
});
export type ProjectDuplicateResponse = z.infer<typeof ProjectDuplicateResponseSchema>;

export const ProjectTouchOpenResponseSchema = z.looseObject({
  success: z.literal(true),
  lastOpenedAt: z.string(),
});
export type ProjectTouchOpenResponse = z.infer<typeof ProjectTouchOpenResponseSchema>;

export const ProjectCacheInfoResponseSchema = z.looseObject({
  bytes: z.number(),
  formattedSize: z.string(),
});
export type ProjectCacheInfoResponse = z.infer<typeof ProjectCacheInfoResponseSchema>;

export const ProjectClearCacheResponseSchema = z.looseObject({
  success: z.literal(true),
  freedBytes: z.number(),
  freedFormatted: z.string(),
});
export type ProjectClearCacheResponse = z.infer<typeof ProjectClearCacheResponseSchema>;

export const AuthUserSchema = z.looseObject({
  id: z.string(),
  email: z.string(),
  fullName: z.string(),
  avatarUrl: z.string().optional(),
  provider: z.literal("google"),
  lastSignInAt: z.string(),
});
export type AuthUser = z.infer<typeof AuthUserSchema>;

export const AuthSessionResponseSchema = z.looseObject({
  configured: z.boolean(),
  authenticated: z.boolean(),
  user: AuthUserSchema.nullable(),
});
export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;

export const AuthGoogleStartResponseSchema = z.union([
  z.looseObject({
    ok: z.literal(true),
    configured: z.literal(true),
    authUrl: z.string(),
    state: z.string(),
  }),
  z.looseObject({
    ok: z.literal(false),
    configured: z.boolean().optional(),
    error: z.string(),
  }),
]);
export type AuthGoogleStartResponse = z.infer<typeof AuthGoogleStartResponseSchema>;

export const AuthSignOutResponseSchema = z.looseObject({
  ok: z.literal(true),
});
export type AuthSignOutResponse = z.infer<typeof AuthSignOutResponseSchema>;

const AiKeySaveItemSchema = AiKeySummarySchema.extend({
  key: z.string().optional(),
});

const TtsProviderSaveItemSchema = TtsProviderSummarySchema.extend({
  apiKey: z.string().optional(),
  savedApiKey: z.string().optional(),
  clearApiKey: z.boolean().optional(),
});

export const SettingsSaveRequestSchema = SettingsSchema.extend({
  apiKey: z.string().optional(),
  model: z.string().optional(),
  captionModel: z.string().optional(),
  isDeleteAction: z.boolean().optional(),
  aiKeys: z.array(AiKeySaveItemSchema).optional(),
  ttsSettings: TtsSettingsSchema.extend({
    providers: z.array(TtsProviderSaveItemSchema).optional(),
  }).optional(),
  voiceAiKeys: z.record(z.string(), z.unknown()).optional(),
});
export type SettingsSaveRequest = z.input<typeof SettingsSaveRequestSchema>;

export const SettingsSaveResponseSchema = z.looseObject({
  success: z.literal(true),
  settings: SettingsSchema,
});
export type SettingsSaveResponse = z.infer<typeof SettingsSaveResponseSchema>;

export const FeedbackRequestSchema = z.looseObject({
  type: z.enum(["issue", "feature"]).optional(),
  category: z.string().optional(),
  description: z.string().min(1),
  contact: z.string().optional(),
  appVersion: z.string().optional(),
  gpu: z.string().optional(),
  media: z
    .looseObject({
      base64: z.string(),
      name: z.string().optional(),
      mimeType: z.string().optional(),
    })
    .optional(),
  projectConfig: z
    .looseObject({
      content: z.string(),
      name: z.string().optional(),
    })
    .optional(),
});
export type FeedbackRequest = z.infer<typeof FeedbackRequestSchema>;

export const FeedbackResponseSchema = z.union([
  z.looseObject({
    ok: z.literal(true),
    delivery: z.string().optional(),
  }),
  z.looseObject({
    ok: z.literal(false),
    error: z.string(),
  }),
]);
export type FeedbackResponse = z.infer<typeof FeedbackResponseSchema>;

export const R2NotificationsResponseSchema = z.looseObject({
  source: z.string(),
  updatedAt: z.string().nullable(),
  items: z.array(z.unknown()),
  readIds: z.array(z.string()),
});
export type R2NotificationsResponse = z.infer<typeof R2NotificationsResponseSchema>;

export const R2NotificationsReadRequestSchema = z.looseObject({
  ids: z.array(z.string()).optional(),
  id: z.string().optional(),
});
export type R2NotificationsReadRequest = z.infer<typeof R2NotificationsReadRequestSchema>;

export const R2NotificationsReadResponseSchema = z.looseObject({
  ok: z.literal(true),
  readIds: z.array(z.string()),
});
export type R2NotificationsReadResponse = z.infer<typeof R2NotificationsReadResponseSchema>;

export const R2CommunityResponseSchema = z.looseObject({
  source: z.string(),
  updatedAt: z.string().nullable(),
  links: z.array(z.unknown()),
});
export type R2CommunityResponse = z.infer<typeof R2CommunityResponseSchema>;

export const R2SupportResponseSchema = z.looseObject({
  source: z.string(),
  updatedAt: z.string().nullable(),
  enabled: z.boolean(),
  buttonLabel: z.string(),
  buttonLabelVi: z.string(),
  title: z.string(),
  titleVi: z.string(),
  message: z.string(),
  messageVi: z.string(),
  vietqr: z.unknown(),
  international: z.unknown(),
  machineCode: z.string(),
});
export type R2SupportResponse = z.infer<typeof R2SupportResponseSchema>;

export const R2LegalResponseSchema = z.looseObject({
  source: z.string(),
  updatedAt: z.string().nullable(),
  en: z.unknown(),
  vi: z.unknown(),
});
export type R2LegalResponse = z.infer<typeof R2LegalResponseSchema>;

export const R2PromoResponseSchema = z.looseObject({
  source: z.string(),
  enabled: z.boolean(),
  title: z.string(),
  subtitle: z.string(),
  badge: z.string(),
  imageUrl: z.string(),
  linkUrl: z.string(),
  intervalMs: z.number().optional(),
  items: z.array(z.unknown()).optional(),
  updatedAt: z.string().nullable(),
});
export type R2PromoResponse = z.infer<typeof R2PromoResponseSchema>;
