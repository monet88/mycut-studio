import { z } from "zod";

export const AiKeySummarySchema = z.looseObject({
  id: z.string().optional(),
  provider: z.string().optional(),
  customProviderName: z.string().optional(),
  customModel: z.string().optional(),
  label: z.string().optional(),
  baseUrl: z.string().optional(),
  enabled: z.boolean().optional(),
  isPrimary: z.boolean().optional(),
  status: z.string().optional(),
  createdAt: z.string().optional(),
  hasKey: z.boolean().optional(),
});
export type AiKeySummary = z.infer<typeof AiKeySummarySchema>;

export const TtsProviderSummarySchema = z.looseObject({
  id: z.string().optional(),
  name: z.string().default(""),
  enabled: z.boolean().optional(),
  hasApiKey: z.boolean().optional(),
});
export type TtsProviderSummary = z.infer<typeof TtsProviderSummarySchema>;

export const TtsSettingsSchema = z.looseObject({
  edgeTtsEnabled: z.boolean().optional(),
  zeroTtsEnabled: z.boolean().optional(),
  vieneuTtsEnabled: z.boolean().optional(),
  audio8TtsEnabled: z.boolean().optional(),
  processingDevice: z.string().optional(),
  providerMasterEnabled: z.boolean().optional(),
  modelPromptDismissed: z.boolean().optional(),
  draft: z.unknown().optional(),
  providers: z.array(TtsProviderSummarySchema).optional(),
});
export type TtsSettings = z.infer<typeof TtsSettingsSchema>;

export const SettingsSchema = z.looseObject({
  draftsDir: z.string().optional(),
  downloadDir: z.string().optional(),
  audioDraftsDir: z.string().optional(),
  footageDraftsDir: z.string().optional(),
  footageExportDir: z.string().optional(),
  materialsDir: z.string().optional(),
  videoRecordDir: z.string().optional(),
  selectedModel: z.string().optional(),
  selectedCaptionModel: z.string().optional(),
  models: z.array(z.unknown()).optional(),
  isProxyEnabled: z.boolean().optional(),
  proxyResolution: z.string().optional(),
  cachePolicy: z.string().optional(),
  cacheDays: z.number().optional(),
  isAutoRotationEnabled: z.boolean().optional(),
  rotationStrategy: z.string().optional(),
  language: z.string().optional(),
  defaultFrameRate: z.number().optional(),
  defaultImageDuration: z.number().optional(),
  telemetryEnabled: z.boolean().optional(),
  importedAudio: z.unknown().optional(),
  shortcutsConfig: z.looseObject({}).optional(),
  updatedAt: z.string().optional(),
  hasApiKey: z.boolean().optional(),
  aiKeys: z.array(AiKeySummarySchema).optional(),
  r2PublicDomain: z.string().optional(),
  ttsSettings: TtsSettingsSchema.optional(),
  audioCount: z.number().optional(),
  footageProjectCount: z.number().optional(),
  resolvedAutoDevice: z.string().optional(),
  favoriteFilters: z.array(z.string()).optional(),
});
export type Settings = z.infer<typeof SettingsSchema>;
