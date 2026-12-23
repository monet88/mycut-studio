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
