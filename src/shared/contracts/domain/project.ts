import { z } from "zod";

const exportOptionsFields = {
  resolution: z.string(),
  orientation: z.string(),
  format: z.string(),
  fps: z.number(),
  aspectRatio: z.string(),
};

export const ExportOptionsSchema = z.looseObject({
  resolution: exportOptionsFields.resolution.default("1080p"),
  orientation: exportOptionsFields.orientation.default("horizontal"),
  format: exportOptionsFields.format.default("mp4"),
  fps: exportOptionsFields.fps.default(30),
  aspectRatio: exportOptionsFields.aspectRatio.default("Original"),
});
export type ExportOptions = z.infer<typeof ExportOptionsSchema>;

export const ExportOptionsPatchSchema = z.looseObject(exportOptionsFields).partial();
export type ExportOptionsPatch = z.infer<typeof ExportOptionsPatchSchema>;

export const MediaAssetSchema = z.looseObject({
  id: z.string().min(1),
  type: z.string().optional(),
  url: z.string().optional(),
  originalUrl: z.string().optional(),
  localUrl: z.string().optional(),
  proxyUrl: z.string().optional(),
  proxyStatus: z.string().optional(),
  canonicalPoster: z.string().optional(),
  thumbnailUrl: z.string().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  segments: z.array(z.looseObject({})).optional(),
  geminiAnalysis: z.unknown().optional(),
  filePath: z.string().optional(),
  isMissing: z.boolean().optional(),
  mediaLost: z.boolean().optional(),
});
export type MediaAsset = z.infer<typeof MediaAssetSchema>;

export const SegmentSchema = z.looseObject({
  id: z.string().optional(),
  type: z.string().optional(),
  assetId: z.string().optional(),
  disabled: z.boolean().optional(),
  url: z.string().optional(),
  originalUrl: z.string().optional(),
  localUrl: z.string().optional(),
  matched_video_url: z.string().optional(),
  mediaOffset: z.number().optional(),
  speed: z.number().optional(),
  duration: z.number().optional(),
  startTime: z.number().optional(),
  endTime: z.number().optional(),
  trackIndex: z.number().optional(),
});
export type Segment = z.infer<typeof SegmentSchema>;

export const OverlayClipSchema = z.looseObject({
  id: z.string().optional(),
  type: z.string().optional(),
  name: z.string().optional(),
  assetId: z.string().optional(),
  disabled: z.boolean().optional(),
  url: z.string().optional(),
  originalUrl: z.string().optional(),
  localUrl: z.string().optional(),
  proxyUrl: z.string().nullish(),
  proxyStatus: z.string().nullish(),
  mediaOffset: z.number().optional(),
  speed: z.number().optional(),
  duration: z.number().optional(),
  startTime: z.number().optional(),
  timelineStart: z.number().optional(),
  endTime: z.number().optional(),
  trackIndex: z.number().optional(),
  scale: z.number().optional(),
  scaleX: z.number().optional(),
  scaleY: z.number().optional(),
  uniformScale: z.boolean().optional(),
  positionX: z.number().optional(),
  positionY: z.number().optional(),
  rotate: z.number().optional(),
  opacity: z.number().optional(),
  blendMode: z.string().nullish(),
  blendEnabled: z.boolean().optional(),
  mirror: z.boolean().optional(),
  isMirrored: z.boolean().optional(),
  cropEnabled: z.boolean().optional(),
  cropRect: z
    .looseObject({
      x: z.number(),
      y: z.number(),
      width: z.number(),
      height: z.number(),
    })
    .nullish(),
  cropRotation: z.number().optional(),
  canvasEnabled: z.boolean().optional(),
  canvasType: z.string().nullish(),
  canvasColor: z.string().nullish(),
  canvasBlurLevel: z.number().optional(),
  volume: z.number().optional(),
  fadeIn: z.number().optional(),
  fadeOut: z.number().optional(),
  isReversed: z.boolean().optional(),
  audioExtracted: z.boolean().optional(),
  childrenClips: z.array(z.looseObject({})).optional(),
  outTransition: z
    .looseObject({
      transitionId: z.string().optional(),
      duration: z.number().optional(),
    })
    .nullish(),
  keyframes: z.array(z.looseObject({ time: z.number().optional() })).optional(),
  maskEnabled: z.boolean().optional(),
  masks: z.array(z.looseObject({})).optional(),
  activeMaskId: z.string().nullable().optional(),
  textContent: z.string().optional(),
  fontFamily: z.string().nullish(),
  fontSize: z.number().optional(),
  isCaption: z.boolean().optional(),
  words: z
    .array(
      z.looseObject({
        word: z.string().optional(),
        start: z.number().optional(),
        end: z.number().optional(),
      }),
    )
    .optional(),
  captionTemplate: z.unknown().optional(),
  textColor: z.string().optional(),
  textBgColor: z.string().nullish(),
  textBgOpacity: z.number().optional(),
  textStrokeColor: z.string().nullish(),
  textStrokeWidth: z.number().optional(),
  textAlign: z.string().optional(),
  fontWeight: z.union([z.string(), z.number()]).optional(),
  fontStyle: z.string().optional(),
  underline: z.boolean().optional(),
  lineHeight: z.number().optional(),
  letterSpacing: z.number().optional(),
  textCurve: z.number().optional(),
  textCurveEnabled: z.boolean().optional(),
  stickerId: z.string().nullish(),
  imageUrl: z.string().nullish(),
  effectId: z.string().nullish(),
  effectParams: z.record(z.string(), z.unknown()).optional(),
  filterId: z.string().nullish(),
  filterParams: z.record(z.string(), z.unknown()).optional(),
  adjustEnabled: z.boolean().optional(),
  brightness: z.number().optional(),
  contrast: z.number().optional(),
  saturation: z.number().optional(),
  exposure: z.number().optional(),
  highlights: z.number().optional(),
  shadows: z.number().optional(),
  temp: z.number().optional(),
  tint: z.number().optional(),
  sharpness: z.number().optional(),
  vignette: z.number().optional(),
  fade: z.number().optional(),
  grain: z.number().optional(),
  animationIn: z.unknown().optional(),
  animationOut: z.unknown().optional(),
  animationCombo: z.unknown().optional(),
  animationLoop: z.unknown().optional(),
  animationLoopSpeed: z.number().optional(),
  isCompound: z.boolean().optional(),
  isFreeze: z.boolean().optional(),
  isPreRenderedAnim: z.boolean().optional(),
  videoEffect: z.unknown().optional(),
  filter: z.unknown().optional(),
});
export type OverlayClip = z.infer<typeof OverlayClipSchema>;

export const ImportedSubtitleSchema = z.looseObject({
  id: z.string().optional(),
  fileName: z.string().optional(),
  rawContent: z.string().optional(),
});
export type ImportedSubtitle = z.infer<typeof ImportedSubtitleSchema>;

const timelineBaseFields = {
  id: z.string().optional(),
  name: z.string().optional(),
  pinned: z.boolean().optional(),
  duration: z.number().optional(),
  markers: z.array(z.looseObject({})).optional(),
};

export const TimelineSchema = z.looseObject({
  ...timelineBaseFields,
  segments: z.array(SegmentSchema).default([]),
  overlayClips: z.array(OverlayClipSchema).default([]),
  exportOptions: ExportOptionsSchema.optional(),
});
export type Timeline = z.infer<typeof TimelineSchema>;

export const TimelinePatchSchema = z.looseObject({
  ...timelineBaseFields,
  segments: z.array(SegmentSchema).optional(),
  overlayClips: z.array(OverlayClipSchema).optional(),
  exportOptions: ExportOptionsPatchSchema.optional(),
});
export type TimelinePatch = z.infer<typeof TimelinePatchSchema>;

const projectOptionalFields = {
  projectDir: z.string().optional(),
  draftsDir: z.string().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  lastOpenedAt: z.string().optional(),
  mediaAssets: z.array(MediaAssetSchema).optional(),
  importedSubtitles: z.array(ImportedSubtitleSchema).optional(),
  thumbnailUrl: z.string().optional(),
  coverComposited: z.boolean().optional(),
  coverUpdatedAt: z.number().optional(),
  coverSourceUrl: z.string().optional(),
  coverMediaOffset: z.number().optional(),
  coverMirrored: z.boolean().optional(),
  aspectRatio: z.string().optional(),
  importedAudio: z.array(z.looseObject({})).optional(),
  timelineZoom: z.number().optional(),
  sizeBytes: z.number().optional(),
  sizeFormatted: z.string().optional(),
  allowEmptyTimeline: z.boolean().optional(),
  schemaVersion: z.number().int().min(0).optional(),
  activeTimelineId: z.string().nullish(),
  markers: z.array(z.looseObject({})).optional(),
  videoVolume: z.number().optional(),
  videoFilter: z.string().nullish(),
  brightness: z.number().optional(),
  contrast: z.number().optional(),
  saturation: z.number().optional(),
  isMagnetic: z.boolean().optional(),
  isSnapping: z.boolean().optional(),
  isLinkage: z.boolean().optional(),
  mutedTracks: z.array(z.union([z.number(), z.string()])).optional(),
  hiddenTracks: z.array(z.union([z.number(), z.string()])).optional(),
  lockedTracks: z.array(z.union([z.number(), z.string()])).optional(),
};

export const ProjectSchema = z.looseObject({
  id: z.string().min(1),
  name: z.string().min(1),
  ...projectOptionalFields,
  duration: z.number().default(0),
  orientation: z.string().default("horizontal"),
  resolution: z.string().default("1080p"),
  exportOptions: ExportOptionsSchema.default(() => ExportOptionsSchema.parse({})),
  segments: z.array(SegmentSchema).default([]),
  overlayClips: z.array(OverlayClipSchema).default([]),
  audioName: z.string().default(""),
  audioDuration: z.number().default(0),
  customApiKey: z.string().default(""),
  timelines: z.array(TimelineSchema).optional(),
});
export type Project = z.infer<typeof ProjectSchema>;

export const ProjectPatchSchema = z.looseObject({
  id: z.string().min(1).optional(),
  name: z.string().min(1).optional(),
  ...projectOptionalFields,
  duration: z.number().optional(),
  orientation: z.string().optional(),
  resolution: z.string().optional(),
  exportOptions: ExportOptionsPatchSchema.optional(),
  segments: z.array(SegmentSchema).optional(),
  overlayClips: z.array(OverlayClipSchema).optional(),
  audioName: z.string().optional(),
  audioDuration: z.number().optional(),
  customApiKey: z.string().optional(),
  timelines: z.array(TimelinePatchSchema).optional(),
});
export type ProjectPatch = z.infer<typeof ProjectPatchSchema>;

export {
  evaluateClipAtTime,
  KEYFRAME_NUMERIC_PROPERTIES,
  type EvaluatedClipProperties,
  type KeyframeNumericProperty,
} from "./keyframe-eval";
