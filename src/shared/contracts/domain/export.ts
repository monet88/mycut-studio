import { z } from "zod";
import { ExportOptionsSchema, MediaAssetSchema, OverlayClipSchema, SegmentSchema } from "./project";

export const ExportJobSchema = z.looseObject({
  jobId: z.string().optional(),
  projectId: z.string().optional(),
  status: z.string().optional(),
  progress: z.number().optional(),
  stage: z.string().optional(),
  downloadUrl: z.string().optional(),
  savedPath: z.string().optional(),
  error: z.string().optional(),
  updatedAt: z.number().optional(),
});
export type ExportJob = z.infer<typeof ExportJobSchema>;

export const ExportProgressSchema = z.looseObject({
  progress: z.number().default(0),
  stage: z.string().default("idle"),
  jobId: z.string().optional(),
  message: z.string().optional(),
  updatedAt: z.number().optional(),
});
export type ExportProgress = z.infer<typeof ExportProgressSchema>;

export const ExportRequestSchema = z.looseObject({
  projectId: z.string().optional(),
  jobId: z.string().optional(),
  overlayClips: z.array(OverlayClipSchema).optional(),
  projectMediaAssets: z.array(MediaAssetSchema).optional(),
  segments: z.array(SegmentSchema).optional(),
  videos: z.array(z.unknown()).optional(),
  options: ExportOptionsSchema.optional(),
  mutedTracks: z.array(z.unknown()).optional(),
  hiddenTracks: z.array(z.unknown()).optional(),
  glTransitionSeams: z.unknown().optional(),
  stickerMediaMap: z.unknown().optional(),
  videoEffectOverlays: z.unknown().optional(),
  preRenderedAnimClips: z.unknown().optional(),
  filterTintOverlays: z.unknown().optional(),
  textPngOverlays: z.unknown().optional(),
  handledTextClipIds: z.array(z.string()).optional(),
});
export type ExportRequest = z.infer<typeof ExportRequestSchema>;

export const ExportResponseSchema = z.looseObject({
  status: z.string(),
  message: z.string().optional(),
  downloadUrl: z.string().optional(),
  savedPath: z.string().optional(),
  details: z.unknown().optional(),
});
export type ExportResponse = z.infer<typeof ExportResponseSchema>;

export const ExportCancelRequestSchema = z.looseObject({
  projectId: z.string().optional(),
  jobId: z.string().optional(),
  audioJobId: z.string().optional(),
});
export type ExportCancelRequest = z.infer<typeof ExportCancelRequestSchema>;
