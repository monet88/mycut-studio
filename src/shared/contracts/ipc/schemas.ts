import { z } from "zod";

export const AppInfoSchema = z.looseObject({
  name: z.string(),
  version: z.string(),
  port: z.number(),
  userData: z.string(),
  resourcesDir: z.string(),
  isPackaged: z.boolean(),
  platform: z.string(),
});
export type AppInfo = z.infer<typeof AppInfoSchema>;

export const AppCacheInfoSchema = z.looseObject({
  bytes: z.number(),
  formattedSize: z.string(),
});
export type AppCacheInfo = z.infer<typeof AppCacheInfoSchema>;

export const ClearAppCacheResultSchema = z.looseObject({
  success: z.literal(true),
});
export type ClearAppCacheResult = z.infer<typeof ClearAppCacheResultSchema>;

export const AppVersionSchema = z.looseObject({
  currentVersion: z.string(),
  factoryVersion: z.string(),
});
export type AppVersion = z.infer<typeof AppVersionSchema>;

export const UpdateCheckResultSchema = z.looseObject({
  hasUpdate: z.boolean(),
  currentVersion: z.string(),
  requiresFullInstaller: z.boolean(),
  manifest: z.looseObject({}).nullable(),
});
export type UpdateCheckResult = z.infer<typeof UpdateCheckResultSchema>;

export const HotUpdateResultSchema = z.looseObject({
  success: z.boolean(),
  error: z.string().optional(),
});
export type HotUpdateResult = z.infer<typeof HotUpdateResultSchema>;

export const UpdateProgressEventSchema = z.looseObject({
  status: z.string(),
  percent: z.number(),
  downloadedBytes: z.number().optional(),
  totalBytes: z.number().optional(),
  message: z.string().optional(),
});
export type UpdateProgressEvent = z.infer<typeof UpdateProgressEventSchema>;

export const OpenFilesFilterSchema = z.looseObject({
  name: z.string(),
  extensions: z.array(z.string()),
});
export type OpenFilesFilter = z.infer<typeof OpenFilesFilterSchema>;

export const OpenFilesOptionsSchema = z.looseObject({
  title: z.string().optional(),
  multi: z.boolean().optional(),
  filters: z.array(OpenFilesFilterSchema).optional(),
});
export type OpenFilesOptions = z.infer<typeof OpenFilesOptionsSchema>;

export const OpenFolderOptionsSchema = z.looseObject({
  title: z.string().optional(),
  defaultPath: z.string().optional(),
});
export type OpenFolderOptions = z.infer<typeof OpenFolderOptionsSchema>;
