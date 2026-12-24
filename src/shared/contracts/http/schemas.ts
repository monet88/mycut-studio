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

// Phase 4: System & Settings
export const SystemCacheProjectEntrySchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  folderName: z.string(),
  bytes: z.number(),
  formattedSize: z.string(),
});
export type SystemCacheProjectEntry = z.infer<typeof SystemCacheProjectEntrySchema>;

export const SystemCacheInfoResponseSchema = z.looseObject({
  totalBytes: z.number(),
  formattedSize: z.string(),
  projectCount: z.number(),
  projects: z.array(SystemCacheProjectEntrySchema),
  appCache: z.looseObject({
    bytes: z.number(),
    formattedSize: z.string(),
  }),
});
export type SystemCacheInfoResponse = z.infer<typeof SystemCacheInfoResponseSchema>;

export const SystemClearCacheRequestSchema = z.looseObject({
  olderThanDays: z.number().min(0).optional(),
  scope: z.string().optional(),
});
export type SystemClearCacheRequest = z.infer<typeof SystemClearCacheRequestSchema>;

export const SystemClearCacheResponseSchema = z.looseObject({
  success: z.literal(true),
  freedBytes: z.number(),
  freedFormatted: z.string(),
});
export type SystemClearCacheResponse = z.infer<typeof SystemClearCacheResponseSchema>;

export const SettingsResetResponseSchema = z.looseObject({
  success: z.literal(true),
  // Backend POST /api/settings/reset returns { success, config }, not { success, settings }.
  config: SettingsSchema,
});
export type SettingsResetResponse = z.infer<typeof SettingsResetResponseSchema>;

export const DiagnosticInfoResponseSchema = z.looseObject({
  cpu: z.looseObject({
    model: z.string(),
    cores: z.number(),
    speedMhz: z.number(),
  }),
  ram: z.looseObject({
    totalMb: z.number(),
    freeMb: z.number(),
    usedPercent: z.number(),
  }),
  process: z.looseObject({
    rssMb: z.number(),
    heapUsedMb: z.number(),
    heapTotalMb: z.number(),
    externalMb: z.number(),
    nodeVersion: z.string(),
    platform: z.string(),
    arch: z.string(),
  }),
  encoder: z.looseObject({
    name: z.string(),
    isGpu: z.boolean(),
  }),
});
export type DiagnosticInfoResponse = z.infer<typeof DiagnosticInfoResponseSchema>;

export const VerifyModelEntrySchema = z.looseObject({
  id: z.string(),
  name: z.string(),
});
export type VerifyModelEntry = z.infer<typeof VerifyModelEntrySchema>;

export const VerifyModelsRequestSchema = z.looseObject({
  apiKey: z.string().min(1),
  provider: z.string().optional(),
  baseUrl: z.string().optional(),
});
export type VerifyModelsRequest = z.infer<typeof VerifyModelsRequestSchema>;

export const VerifyModelsResponseSchema = z.union([
  z.looseObject({
    success: z.literal(true),
    models: z.array(VerifyModelEntrySchema),
  }),
  z.looseObject({
    success: z.literal(false).optional(),
    error: z.string(),
  }),
]);
export type VerifyModelsResponse = z.infer<typeof VerifyModelsResponseSchema>;

// Phase 4: Favorites & R2 Catalogs
export const AppFavoritesSchema = z.looseObject({
  effects: z.array(z.string()).optional(),
  transitions: z.array(z.string()).optional(),
  stickers: z.array(z.string()).optional(),
  videoAnimations: z.array(z.string()).optional(),
  textAnimations: z.array(z.string()).optional(),
  textEffects: z.array(z.string()).optional(),
  textTemplates: z.array(z.string()).optional(),
  voices: z.array(z.string()).nullable().optional(),
  updatedAt: z.string().optional(),
});
export type AppFavorites = z.infer<typeof AppFavoritesSchema>;

export const AppFavoritesSaveResponseSchema = z.looseObject({
  success: z.literal(true),
  favorites: AppFavoritesSchema,
});
export type AppFavoritesSaveResponse = z.infer<typeof AppFavoritesSaveResponseSchema>;

export const FontFavoritesSchema = z.looseObject({
  favorites: z.array(z.string()),
});
export type FontFavorites = z.infer<typeof FontFavoritesSchema>;

export const FontFavoritesSaveResponseSchema = z.looseObject({
  success: z.literal(true),
  favorites: z.array(z.string()),
});
export type FontFavoritesSaveResponse = z.infer<typeof FontFavoritesSaveResponseSchema>;

export const R2CatalogResponseSchema = z.looseObject({
  source: z.string(),
  updatedAt: z.string().nullable(),
  categories: z.array(z.unknown()).optional(),
  items: z.array(z.unknown()).optional(),
  music: z.array(z.unknown()).optional(),
  sfx: z.array(z.unknown()).optional(),
  voices: z.array(z.unknown()).optional(),
  models: z.record(z.string(), z.unknown()).optional(),
});
export type R2CatalogResponse = z.infer<typeof R2CatalogResponseSchema>;

export const R2CatalogStatusResponseSchema = z.looseObject({
  configured: z.boolean(),
  publicBaseUrl: z.string().nullable(),
  cachedCatalogs: z.array(z.string()),
  localPublicCacheDir: z.string(),
});
export type R2CatalogStatusResponse = z.infer<typeof R2CatalogStatusResponseSchema>;

export const R2CacheStatusResponseSchema = z.looseObject({
  audio: z.array(z.string()),
  stickers: z.array(z.string()),
});
export type R2CacheStatusResponse = z.infer<typeof R2CacheStatusResponseSchema>;

export const R2PrefetchRequestSchema = z.looseObject({
  url: z.string().optional(),
  relPath: z.string().optional(),
});
export type R2PrefetchRequest = z.infer<typeof R2PrefetchRequestSchema>;

export const R2PrefetchResponseSchema = z.union([
  z.looseObject({
    ok: z.literal(true),
    cached: z.boolean(),
    fromRemote: z.boolean(),
    relPath: z.string(),
    url: z.string(),
  }),
  z.looseObject({
    ok: z.literal(false),
    error: z.string(),
  }),
]);
export type R2PrefetchResponse = z.infer<typeof R2PrefetchResponseSchema>;

// Phase 4: Media & Project Upload/Asset Helpers
export const MediaCheckFileExistsRequestSchema = z.looseObject({
  filePath: z.string().optional(),
  url: z.string().optional(),
  projectId: z.string().optional(),
});
export type MediaCheckFileExistsRequest = z.infer<typeof MediaCheckFileExistsRequestSchema>;

export const MediaCheckFileExistsResponseSchema = z.looseObject({
  exists: z.boolean(),
  path: z.string().nullable().optional(),
  error: z.string().optional(),
});
export type MediaCheckFileExistsResponse = z.infer<typeof MediaCheckFileExistsResponseSchema>;

export const MediaRevealInFolderRequestSchema = z.looseObject({
  filePath: z.string().optional(),
  url: z.string().optional(),
  projectId: z.string().optional(),
});
export type MediaRevealInFolderRequest = z.infer<typeof MediaRevealInFolderRequestSchema>;

export const MediaRevealInFolderResponseSchema = z.looseObject({
  success: z.literal(true),
  path: z.string(),
});
export type MediaRevealInFolderResponse = z.infer<typeof MediaRevealInFolderResponseSchema>;

export const ProjectUploadStreamResponseSchema = z.looseObject({
  success: z.literal(true),
  asset: z.looseObject({}),
  mediaAssets: z.array(z.unknown()),
});
export type ProjectUploadStreamResponse = z.infer<typeof ProjectUploadStreamResponseSchema>;

export const ProjectDeleteAssetResponseSchema = z.looseObject({
  success: z.literal(true),
});
export type ProjectDeleteAssetResponse = z.infer<typeof ProjectDeleteAssetResponseSchema>;

// Phase 4: Voice Studio & Voice Clone
export const VoiceEngineSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  displayName: z.string().optional(),
  description: z.string().optional(),
  badge: z.string().optional(),
  canUseCloned: z.boolean().optional(),
  isOnline: z.boolean().optional(),
  mode: z.string().optional(),
  sizeLabel: z.string().optional(),
  voiceCount: z.number().optional(),
  languageSummary: z.string().optional(),
  supportsClone: z.boolean().optional(),
  downloaded: z.boolean().optional(),
  enabled: z.boolean().optional(),
});
export type VoiceEngine = z.infer<typeof VoiceEngineSchema>;

export const VoiceEnginesResponseSchema = z.looseObject({
  engines: z.array(VoiceEngineSchema),
  modelPromptDismissed: z.boolean().optional(),
});
export type VoiceEnginesResponse = z.infer<typeof VoiceEnginesResponseSchema>;

export const VoiceModelStatusEntrySchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  state: z.string(),
  progress: z.number(),
  settingsKey: z.string().optional(),
  languageSummary: z.string().optional(),
  supportsClone: z.boolean().optional(),
  voiceCount: z.number().optional(),
  downloaded: z.boolean().optional(),
  sizeLabel: z.string().optional(),
  error: z.string().optional(),
});
export type VoiceModelStatusEntry = z.infer<typeof VoiceModelStatusEntrySchema>;

export const VoiceModelStatusResponseSchema = z.looseObject({
  models: z.record(z.string(), VoiceModelStatusEntrySchema),
  modelsList: z.array(VoiceModelStatusEntrySchema),
  edgeVoiceCount: z.number().optional(),
});
export type VoiceModelStatusResponse = z.infer<typeof VoiceModelStatusResponseSchema>;

export const VoiceDraftStateSchema = z.looseObject({
  success: z.boolean(),
  state: z.looseObject({}).nullable(),
  error: z.string().optional(),
});
export type VoiceDraftState = z.infer<typeof VoiceDraftStateSchema>;

export const VoiceDraftStateSaveRequestSchema = z.looseObject({
  draft: z.looseObject({}).optional(),
});
export type VoiceDraftStateSaveRequest = z.infer<typeof VoiceDraftStateSaveRequestSchema>;

export const VoiceHistoryItemSchema = z.looseObject({
  id: z.string(),
  textSnippet: z.string().optional(),
  fullText: z.string().optional(),
  voiceId: z.string().optional(),
  voiceName: z.string().optional(),
  engineId: z.string().optional(),
  modelId: z.string().optional(),
  modelTag: z.string().optional(),
  langGender: z.string().optional(),
  timestamp: z.string().optional(),
  durationSec: z.number().optional(),
  audioUrl: z.string().optional(),
  filePath: z.string().optional(),
  processingDevice: z.string().optional(),
  resolvedDevice: z.string().optional(),
  settings: z.looseObject({}).optional(),
});
export type VoiceHistoryItem = z.infer<typeof VoiceHistoryItemSchema>;

export const VoiceHistoryResponseSchema = z.looseObject({
  success: z.boolean(),
  history: z.array(VoiceHistoryItemSchema),
  error: z.string().optional(),
});
export type VoiceHistoryResponse = z.infer<typeof VoiceHistoryResponseSchema>;

export const ClonedVoiceSchema = z.looseObject({
  id: z.string().optional(),
  name: z.string().optional(),
  language: z.string().optional(),
  gender: z.string().optional(),
  age: z.string().optional(),
  category: z.string().optional(),
  description: z.string().optional(),
  engineId: z.string().optional(),
  refText: z.string().optional(),
  sampleUrl: z.string().optional(),
  previewUrl: z.string().optional(),
  createdAt: z.union([z.number(), z.string()]).optional(),
});
export type ClonedVoice = z.infer<typeof ClonedVoiceSchema>;

export const ClonedVoicesResponseSchema = z.looseObject({
  voices: z.array(ClonedVoiceSchema),
  error: z.string().optional(),
});
export type ClonedVoicesResponse = z.infer<typeof ClonedVoicesResponseSchema>;

export const ClonedVoiceMutationResponseSchema = z.looseObject({
  success: z.boolean(),
  voice: ClonedVoiceSchema.optional(),
  voices: z.array(ClonedVoiceSchema).optional(),
  error: z.string().optional(),
});
export type ClonedVoiceMutationResponse = z.infer<typeof ClonedVoiceMutationResponseSchema>;

export const ClonedVoiceCreateRequestSchema = z.looseObject({
  name: z.string().min(1),
  engineId: z.string().optional(),
  language: z.string().optional(),
  category: z.string().optional(),
  gender: z.string().optional(),
  age: z.string().optional(),
  removeNoise: z.boolean().optional(),
  audioUrl: z.string().optional(),
  refText: z.string().optional(),
  previewText: z.string().optional(),
  sampleCount: z.number().optional(),
  status: z.string().optional(),
});
export type ClonedVoiceCreateRequest = z.infer<typeof ClonedVoiceCreateRequestSchema>;

export const VoiceSampleUploadResponseSchema = z.looseObject({
  audioUrl: z.string().optional(),
  name: z.string().optional(),
  error: z.string().optional(),
});
export type VoiceSampleUploadResponse = z.infer<typeof VoiceSampleUploadResponseSchema>;

export const VoiceSampleTranscribeResponseSchema = z.looseObject({
  transcript: z.string().optional(),
  durationSec: z.number().optional(),
  detectedLanguage: z.string().optional(),
  error: z.string().optional(),
});
export type VoiceSampleTranscribeResponse = z.infer<typeof VoiceSampleTranscribeResponseSchema>;

export const VoiceTempSampleDeleteResponseSchema = z.looseObject({
  success: z.boolean().optional(),
  deleted: z.boolean().optional(),
  error: z.string().optional(),
});
export type VoiceTempSampleDeleteResponse = z.infer<typeof VoiceTempSampleDeleteResponseSchema>;

export const TtsVoiceSchema = z.looseObject({
  id: z.string().optional(),
  name: z.string().optional(),
  label: z.string().optional(),
  gender: z.string().optional(),
  lang: z.string().optional(),
  language: z.string().optional(),
  desc: z.string().optional(),
  description: z.string().optional(),
  engineId: z.string().optional(),
  previewUrl: z.string().optional(),
  audioPreviewUrl: z.string().optional(),
});
export type TtsVoice = z.infer<typeof TtsVoiceSchema>;

export const TtsVoicesResponseSchema = z.looseObject({
  voices: z.array(TtsVoiceSchema),
  isPreset: z.boolean().optional(),
  error: z.string().optional(),
});
export type TtsVoicesResponse = z.infer<typeof TtsVoicesResponseSchema>;

export const VoiceGenerateRequestSchema = z.looseObject({
  text: z.string().min(1),
  engine: z.string().optional(),
  engineName: z.string().optional(),
  voice: z.string().optional(),
  voiceName: z.string().optional(),
  speed: z.number().optional(),
  pauseMs: z.number().optional(),
  pitch: z.number().optional(),
  speakerDb: z.number().optional(),
  stability: z.number().optional(),
  similarity: z.number().optional(),
  styleExaggeration: z.number().optional(),
  speakerBoost: z.boolean().optional(),
  modelId: z.string().optional(),
});
export type VoiceGenerateRequest = z.infer<typeof VoiceGenerateRequestSchema>;

export const VoiceGenerateResponseSchema = z.union([
  z.looseObject({
    success: z.literal(true),
    audioUrl: z.string(),
    duration: z.number(),
    voiceName: z.string().optional(),
    engine: z.string().optional(),
    textSnippet: z.string().optional(),
    historyItem: VoiceHistoryItemSchema.optional(),
  }),
  z.looseObject({
    success: z.literal(false),
    error: z.string(),
  }),
]);
export type VoiceGenerateResponse = z.infer<typeof VoiceGenerateResponseSchema>;

export const VoiceSimpleSuccessResponseSchema = z.looseObject({
  success: z.boolean(),
  started: z.boolean().optional(),
  alreadyInProgress: z.boolean().optional(),
  source: z.string().optional(),
  error: z.string().optional(),
});
export type VoiceSimpleSuccessResponse = z.infer<typeof VoiceSimpleSuccessResponseSchema>;

export const VoiceAddToEditorRequestSchema = z.looseObject({
  mode: z.enum(["new", "existing"]).optional(),
  targetProjectId: z.string().optional(),
  newProjectName: z.string().optional(),
  placeOnTimeline: z.boolean().optional(),
  item: VoiceHistoryItemSchema.optional(),
});
export type VoiceAddToEditorRequest = z.infer<typeof VoiceAddToEditorRequestSchema>;

export const VoiceAddToEditorResponseSchema = z.looseObject({
  success: z.literal(true),
  projectId: z.string(),
  placedOnTimeline: z.boolean(),
});
export type VoiceAddToEditorResponse = z.infer<typeof VoiceAddToEditorResponseSchema>;

export const VoicePreviewScriptResponseSchema = z.looseObject({
  text: z.string(),
  poolSize: z.number(),
});
export type VoicePreviewScriptResponse = z.infer<typeof VoicePreviewScriptResponseSchema>;

export const VoicePreviewPoolsResponseSchema = z.looseObject({
  pools: z.record(z.string(), z.record(z.string(), z.array(z.string()))),
});
export type VoicePreviewPoolsResponse = z.infer<typeof VoicePreviewPoolsResponseSchema>;

// Phase 4: Footage Finder
export const FootageProjectSummarySchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  projectDir: z.string().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  clipCount: z.number().optional(),
  cutsCount: z.number().optional(),
  duration: z.number().optional(),
  thumbnail: z.string().optional(),
  sizeBytes: z.number().optional(),
});
export type FootageProjectSummary = z.infer<typeof FootageProjectSummarySchema>;

export const FootageProjectsResponseSchema = z.looseObject({
  success: z.literal(true),
  projects: z.array(FootageProjectSummarySchema),
});
export type FootageProjectsResponse = z.infer<typeof FootageProjectsResponseSchema>;

export const FootageProjectDetailSchema = z.looseObject({
  id: z.string(),
  name: z.string().optional(),
  projectDir: z.string().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  searchHistory: z.array(z.unknown()).optional(),
  videos: z.array(z.unknown()).optional(),
  cuts: z.array(z.unknown()).optional(),
  extractedKeywords: z.array(z.unknown()).optional(),
});
export type FootageProjectDetail = z.infer<typeof FootageProjectDetailSchema>;

export const FootageProjectDetailResponseSchema = z.looseObject({
  success: z.literal(true),
  project: FootageProjectDetailSchema,
});
export type FootageProjectDetailResponse = z.infer<typeof FootageProjectDetailResponseSchema>;

export const FootageProjectSaveRequestSchema = z.looseObject({
  name: z.string().optional(),
  cuts: z.array(z.unknown()).optional(),
  searchHistory: z.array(z.unknown()).optional(),
  videos: z.array(z.unknown()).optional(),
  extractedKeywords: z.array(z.unknown()).optional(),
});
export type FootageProjectSaveRequest = z.infer<typeof FootageProjectSaveRequestSchema>;

export const FootageDeleteResponseSchema = z.looseObject({
  success: z.boolean(),
  error: z.string().optional(),
});
export type FootageDeleteResponse = z.infer<typeof FootageDeleteResponseSchema>;

export const FootageBatchDeleteResponseSchema = z.looseObject({
  success: z.boolean(),
  deletedIds: z.array(z.string()),
  failedIds: z.array(z.string()),
  error: z.string().optional(),
});
export type FootageBatchDeleteResponse = z.infer<typeof FootageBatchDeleteResponseSchema>;

export const FootageSearchRequestSchema = z.looseObject({
  keyword: z.string(),
  videoType: z.string().optional(),
  limit: z.number().optional(),
  videoCount: z.number().optional(),
  shortsCount: z.number().optional(),
  offset: z.number().optional(),
  existingIds: z.array(z.string()).optional(),
  filterLatest: z.boolean().optional(),
  filterMostViewed: z.boolean().optional(),
  filterLongVideo: z.boolean().optional(),
  filterDurationActive: z.boolean().optional(),
  durationRange: z.string().optional(),
  durationMin: z.union([z.number(), z.string()]).optional(),
  durationMax: z.union([z.number(), z.string()]).optional(),
  timeRange: z.string().optional(),
  yearFrom: z.string().optional(),
  yearTo: z.string().optional(),
  channelLink: z.string().optional(),
});
export type FootageSearchRequest = z.infer<typeof FootageSearchRequestSchema>;

export const FootageSearchResultItemSchema = z.looseObject({
  id: z.string().optional(),
  videoId: z.string().optional(),
  title: z.string().optional(),
  channelTitle: z.string().optional(),
  duration: z.union([z.string(), z.number()]).optional(),
  durationSec: z.number().optional(),
  thumbnail: z.string().optional(),
  viewCount: z.union([z.number(), z.string()]).optional(),
  publishedAt: z.union([z.number(), z.string()]).nullable().optional(),
  resolutionBadge: z.string().optional(),
  isShort: z.boolean().optional(),
  viralScore: z.number().optional(),
  selected: z.boolean().optional(),
  cutScenes: z.array(z.unknown()).optional(),
});
export type FootageSearchResultItem = z.infer<typeof FootageSearchResultItemSchema>;

export const FootageSearchResponseSchema = z.looseObject({
  success: z.literal(true),
  results: z.array(FootageSearchResultItemSchema),
});
export type FootageSearchResponse = z.infer<typeof FootageSearchResponseSchema>;

export const FootageCutJobSchema = z.looseObject({
  id: z.string(),
  cutId: z.string().optional(),
  cutIndex: z.number().optional(),
  videoId: z.string().optional(),
  videoTitle: z.string().optional(),
  projectId: z.string().optional(),
  startTime: z.number().optional(),
  endTime: z.number().optional(),
  duration: z.number().optional(),
  qualityHeight: z.number().optional(),
  status: z.string(),
  progress: z.number(),
  stage: z.string().optional(),
  filePath: z.string().optional(),
  error: z.string().optional(),
  createdAt: z.number().optional(),
  updatedAt: z.number().optional(),
});
export type FootageCutJob = z.infer<typeof FootageCutJobSchema>;

export const FootageCutJobsResponseSchema = z.looseObject({
  success: z.literal(true),
  jobs: z.array(FootageCutJobSchema),
});
export type FootageCutJobsResponse = z.infer<typeof FootageCutJobsResponseSchema>;

export const FootageCutJobEventSchema = z.union([
  z.looseObject({
    type: z.literal("initial"),
    jobs: z.array(FootageCutJobSchema),
  }),
  z.looseObject({
    type: z.literal("update"),
    job: FootageCutJobSchema,
  }),
]);
export type FootageCutJobEvent = z.infer<typeof FootageCutJobEventSchema>;

export const FootageHeatmapPointSchema = z.looseObject({
  start_time: z.number().optional(),
  end_time: z.number().optional(),
  value: z.number().optional(),
});
export type FootageHeatmapPoint = z.infer<typeof FootageHeatmapPointSchema>;

export const FootageHeatmapResponseSchema = z.looseObject({
  success: z.literal(true),
  heatmap: z.array(FootageHeatmapPointSchema),
});
export type FootageHeatmapResponse = z.infer<typeof FootageHeatmapResponseSchema>;

export const FootageFormatSchema = z.looseObject({
  height: z.number(),
  width: z.number(),
  label: z.string(),
  qualityBadge: z.string().optional(),
  resolution: z.string().optional(),
  formatId: z.string().optional(),
  fps: z.number().optional(),
});
export type FootageFormat = z.infer<typeof FootageFormatSchema>;

export const FootageFormatsResponseSchema = z.looseObject({
  success: z.literal(true),
  formats: z.array(FootageFormatSchema),
});
export type FootageFormatsResponse = z.infer<typeof FootageFormatsResponseSchema>;

export const FootageCutInputSchema = z.looseObject({
  id: z.string().optional(),
  videoId: z.string(),
  videoTitle: z.string().optional(),
  title: z.string().optional(),
  startTime: z.number(),
  endTime: z.number(),
  duration: z.number().optional(),
  cutIndex: z.number().optional(),
  qualityHeight: z.number().optional(),
  filePath: z.string().optional(),
  thumbnail: z.string().optional(),
});
export type FootageCutInput = z.infer<typeof FootageCutInputSchema>;

export const FootageCutsBatchRequestSchema = z.looseObject({
  projectId: z.string(),
  cuts: z.array(FootageCutInputSchema),
  qualityHeight: z.number().optional(),
});
export type FootageCutsBatchRequest = z.infer<typeof FootageCutsBatchRequestSchema>;

export const FootageDownloadCutRequestSchema = z.looseObject({
  projectId: z.string(),
  cut: FootageCutInputSchema,
  qualityHeight: z.number().optional(),
});
export type FootageDownloadCutRequest = z.infer<typeof FootageDownloadCutRequestSchema>;

export const FootageDownloadCutResponseSchema = z.looseObject({
  success: z.boolean(),
  filePath: z.string().optional(),
  error: z.string().optional(),
  jobId: z.string().optional(),
});
export type FootageDownloadCutResponse = z.infer<typeof FootageDownloadCutResponseSchema>;

export const FootageOpenExportFolderRequestSchema = z.looseObject({
  folderPath: z.string().optional(),
  projectId: z.string().optional(),
});
export type FootageOpenExportFolderRequest = z.infer<typeof FootageOpenExportFolderRequestSchema>;

export const FootageExportZipRequestSchema = z.looseObject({
  projectId: z.string(),
  projectName: z.string().optional(),
});
export type FootageExportZipRequest = z.infer<typeof FootageExportZipRequestSchema>;

export const FootageExportZipResponseSchema = z.looseObject({
  success: z.literal(true),
  downloadUrl: z.string(),
  zipName: z.string(),
  totalFiles: z.number(),
});
export type FootageExportZipResponse = z.infer<typeof FootageExportZipResponseSchema>;

export const FootageAddToEditorRequestSchema = z.looseObject({
  mode: z.enum(["new", "existing"]),
  footageProjectId: z.string().optional(),
  newProjectName: z.string().optional(),
  targetProjectId: z.string().optional(),
  placeOnTimeline: z.boolean().optional(),
  cuts: z.array(FootageCutInputSchema),
});
export type FootageAddToEditorRequest = z.infer<typeof FootageAddToEditorRequestSchema>;

export const FootageAddToEditorResponseSchema = z.looseObject({
  success: z.literal(true),
  projectId: z.string(),
  addedAssetsCount: z.number(),
  placedOnTimeline: z.boolean(),
});
export type FootageAddToEditorResponse = z.infer<typeof FootageAddToEditorResponseSchema>;

// Phase 4: Action Modals (Export / Reverse / Auto-Captions)
export const ExportCheckUniqueNameRequestSchema = z.looseObject({
  dir: z.string().optional(),
  name: z.string().optional(),
  format: z.string().optional(),
});
export type ExportCheckUniqueNameRequest = z.infer<typeof ExportCheckUniqueNameRequestSchema>;

export const ExportCheckUniqueNameResponseSchema = z.looseObject({
  exists: z.boolean(),
  suggestedName: z.string(),
  fullPath: z.string(),
});
export type ExportCheckUniqueNameResponse = z.infer<typeof ExportCheckUniqueNameResponseSchema>;

export const ExportCaptionsRequestSchema = z.looseObject({
  dir: z.string().optional(),
  name: z.string().optional(),
  format: z.enum(["srt", "txt"]).optional(),
  content: z.string().min(1),
});
export type ExportCaptionsRequest = z.infer<typeof ExportCaptionsRequestSchema>;

export const ExportCaptionsResponseSchema = z.looseObject({
  success: z.literal(true),
  savedPath: z.string(),
  fileName: z.string(),
});
export type ExportCaptionsResponse = z.infer<typeof ExportCaptionsResponseSchema>;

export const ReverseProgressResponseSchema = z.looseObject({
  progress: z.number(),
  stage: z.string(),
  updatedAt: z.number().optional(),
});
export type ReverseProgressResponse = z.infer<typeof ReverseProgressResponseSchema>;

export const AutoCaptionsProgressResponseSchema = z.looseObject({
  success: z.literal(true),
  active: z.boolean(),
  phase: z.string(),
  progress: z.number(),
  message: z.string(),
  modelTier: z.string().optional(),
  device: z.string().optional(),
  updatedAt: z.number().optional(),
});
export type AutoCaptionsProgressResponse = z.infer<typeof AutoCaptionsProgressResponseSchema>;

// Phase 5.4: Export Cache, Benchmark & Timeline ZIP
export const ExportBenchmarkResultSchema = z.looseObject({
  variant: z.string(),
  wallMs: z.number(),
  fps: z.number().nullable(),
  speedX: z.number().nullable(),
  hwNotes: z.array(z.string()),
});
export type ExportBenchmarkResult = z.infer<typeof ExportBenchmarkResultSchema>;

export const ExportBenchmarkResponseSchema = z.looseObject({
  status: z.literal("success"),
  sourceFile: z.string(),
  testedDurationSec: z.number(),
  detectedEncoder: z.string(),
  results: z.array(ExportBenchmarkResultSchema),
  summary: z.looseObject({
    padSpeedupOverOverlay: z.string(),
    gpuSpeedupOverCpu: z.string(),
    recommendation: z.string(),
  }),
});
export type ExportBenchmarkResponse = z.infer<typeof ExportBenchmarkResponseSchema>;

export const ExportTimelineZipResponseSchema = z.looseObject({
  status: z.literal("success"),
  message: z.string(),
  downloadUrl: z.string(),
  zipName: z.string(),
  totalFiles: z.number(),
});
export type ExportTimelineZipResponse = z.infer<typeof ExportTimelineZipResponseSchema>;

// Phase 5.1-5.5: Editor Media, Cache, B-roll, Export, Reverse & Auto-Captions
export const ProjectLinkMediaResponseSchema = z.looseObject({
  success: z.literal(true),
  asset: z.looseObject({
    id: z.string(),
    type: z.string(),
    url: z.string(),
    filePath: z.string().optional(),
    proxyUrl: z.string().optional(),
  }),
  proxyQueued: z.boolean().optional(),
});
export type ProjectLinkMediaResponse = z.infer<typeof ProjectLinkMediaResponseSchema>;

export const ProjectTimelineZoomResponseSchema = z.looseObject({
  success: z.literal(true),
  timelineZoom: z.number().optional(),
});
export type ProjectTimelineZoomResponse = z.infer<typeof ProjectTimelineZoomResponseSchema>;

export const ProjectAuditMediaResponseSchema = z.looseObject({
  success: z.literal(true),
  hasChanges: z.boolean(),
  mediaAssets: z.array(z.looseObject({})),
  overlayClips: z.array(z.looseObject({})),
  segments: z.array(z.looseObject({})),
});
export type ProjectAuditMediaResponse = z.infer<typeof ProjectAuditMediaResponseSchema>;

export const ProjectProxyStatusResponseSchema = z.looseObject({
  mediaAssets: z.array(z.looseObject({})),
});
export type ProjectProxyStatusResponse = z.infer<typeof ProjectProxyStatusResponseSchema>;

export const ProjectGenerateWaveformRequestSchema = z.looseObject({
  mediaUrl: z.string().min(1),
  key: z.string().optional(),
  assetId: z.string().optional(),
});
export type ProjectGenerateWaveformRequest = z.infer<typeof ProjectGenerateWaveformRequestSchema>;

export const ProjectGenerateWaveformResponseSchema = z.looseObject({
  success: z.literal(true),
  key: z.string(),
  url: z.string(),
  peaks: z.array(z.number()).optional(),
  duration: z.number().optional(),
});
export type ProjectGenerateWaveformResponse = z.infer<typeof ProjectGenerateWaveformResponseSchema>;

export const ProjectExtractFilmstripRequestSchema = z.looseObject({
  videoUrl: z.string().min(1),
  items: z.array(z.looseObject({})),
  assetId: z.string().optional(),
  fpsNum: z.number().optional(),
  fpsDen: z.number().optional(),
  fps: z.number().optional(),
  inlineData: z.boolean().optional(),
});
export type ProjectExtractFilmstripRequest = z.infer<typeof ProjectExtractFilmstripRequestSchema>;

export const ProjectExtractFilmstripResponseSchema = z.looseObject({
  success: z.literal(true),
  results: z.array(z.looseObject({})).optional(),
  generatedKeys: z.array(z.string()).optional(),
  extractedCount: z.number().optional(),
  elapsedMs: z.number().optional(),
  timing: z.looseObject({}).nullable().optional(),
  items: z.array(z.looseObject({})).optional(),
  urls: z.array(z.string()).optional(),
});
export type ProjectExtractFilmstripResponse = z.infer<typeof ProjectExtractFilmstripResponseSchema>;

export const ProjectMediaTimingResponseSchema = z.looseObject({
  success: z.literal(true),
  timing: z.looseObject({}).nullable(),
  cached: z.boolean().optional(),
});
export type ProjectMediaTimingResponse = z.infer<typeof ProjectMediaTimingResponseSchema>;

export const ProjectCacheManifestResponseSchema = z.looseObject({
  filmstrips: z.array(z.string()),
  waveforms: z.array(z.string()),
  bootstraps: z.array(z.string()),
  timings: z.record(z.string(), z.unknown()),
});
export type ProjectCacheManifestResponse = z.infer<typeof ProjectCacheManifestResponseSchema>;

export const GenerateProxyRequestSchema = z.looseObject({
  projectId: z.string().optional(),
  assetId: z.string().optional(),
  url: z.string().optional(),
  filePath: z.string().optional(),
  resolution: z.string().optional(),
});
export type GenerateProxyRequest = z.infer<typeof GenerateProxyRequestSchema>;

export const GenerateProxyResponseSchema = z.looseObject({
  success: z.boolean(),
  proxyUrl: z.string().optional(),
  proxyStatus: z.string().optional(),
  queued: z.boolean().optional(),
});
export type GenerateProxyResponse = z.infer<typeof GenerateProxyResponseSchema>;

export const BrollFileSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  url: z.string(),
  duration: z.number(),
});
export type BrollFile = z.infer<typeof BrollFileSchema>;

export const BrollFilesResponseSchema = z.looseObject({
  files: z.array(BrollFileSchema),
});
export type BrollFilesResponse = z.infer<typeof BrollFilesResponseSchema>;

export const BrollUploadRequestSchema = z.looseObject({
  name: z.string().min(1),
  base64: z.string().min(1),
});
export type BrollUploadRequest = z.infer<typeof BrollUploadRequestSchema>;

export const BrollUploadResponseSchema = z.looseObject({
  success: z.literal(true),
  file: BrollFileSchema,
});
export type BrollUploadResponse = z.infer<typeof BrollUploadResponseSchema>;

export const BrollDeleteResponseSchema = z.looseObject({
  success: z.literal(true),
});
export type BrollDeleteResponse = z.infer<typeof BrollDeleteResponseSchema>;

export const VideoReverseStartRequestSchema = z.looseObject({
  videoUrl: z.string().min(1),
  projectId: z.string().optional(),
  jobId: z.string().optional(),
  clipStart: z.number().optional(),
  clipDuration: z.number().optional(),
  reverseAudio: z.boolean().optional(),
});
export type VideoReverseStartRequest = z.infer<typeof VideoReverseStartRequestSchema>;

export const VideoReverseStartResponseSchema = z.looseObject({
  success: z.literal(true),
  jobId: z.string().optional(),
  reversedUrl: z.string().optional(),
  filePath: z.string().optional(),
});
export type VideoReverseStartResponse = z.infer<typeof VideoReverseStartResponseSchema>;

export const VideoReverseCancelResponseSchema = z.looseObject({
  success: z.literal(true),
  killed: z.number(),
});
export type VideoReverseCancelResponse = z.infer<typeof VideoReverseCancelResponseSchema>;

export const AutoCaptionsStartRequestSchema = z.looseObject({
  audioClips: z.array(z.looseObject({})),
  language: z.string().optional(),
  apiKey: z.string().optional(),
  captionModel: z.string().optional(),
  whisperModel: z.string().optional(),
  projectId: z.string().optional(),
});
export type AutoCaptionsStartRequest = z.infer<typeof AutoCaptionsStartRequestSchema>;

export const AutoCaptionsStartResponseSchema = z.looseObject({
  success: z.literal(true),
  captions: z.array(z.looseObject({})),
  usedModel: z.string().optional(),
  device: z.string().optional(),
});
export type AutoCaptionsStartResponse = z.infer<typeof AutoCaptionsStartResponseSchema>;

export const AutoCaptionsCancelResponseSchema = z.looseObject({
  success: z.literal(true),
  killed: z.number(),
});
export type AutoCaptionsCancelResponse = z.infer<typeof AutoCaptionsCancelResponseSchema>;

export const WhisperModelsResponseSchema = z.looseObject({
  success: z.literal(true),
  cacheDir: z.string().optional(),
  defaultTier: z.string(),
  activeDevice: z.string(),
  tiers: z.array(
    z.looseObject({
      id: z.string(),
      label: z.string(),
      description: z.string().optional(),
      approxSizeMb: z.number().optional(),
      recommended: z.boolean().optional(),
      cached: z.boolean(),
    }),
  ),
});
export type WhisperModelsResponse = z.infer<typeof WhisperModelsResponseSchema>;

export const ExportCancelResponseSchema = z.looseObject({
  status: z.string().optional(),
  success: z.boolean().optional(),
  cancelled: z.boolean().optional(),
});
export type ExportCancelResponse = z.infer<typeof ExportCancelResponseSchema>;

export const StickerCacheCheckResponseSchema = z.looseObject({
  hit: z.boolean(),
  cacheKey: z.string(),
  path: z.string().optional(),
  isVideo: z.boolean().optional(),
});
export type StickerCacheCheckResponse = z.infer<typeof StickerCacheCheckResponseSchema>;

export const StickerUploadResponseSchema = z.looseObject({
  path: z.string(),
  isVideo: z.boolean().optional(),
});
export type StickerUploadResponse = z.infer<typeof StickerUploadResponseSchema>;
