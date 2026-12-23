import { z } from "zod";
import { ProjectPatchSchema, ProjectSchema } from "../domain/project";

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
