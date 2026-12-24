import { z } from "zod";
import { CATCUT_IPC_CHANNELS, FOX_IPC_CHANNELS, UPDATE_IPC_CHANNELS, type CatCutIpcChannel } from "./channels";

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

export const UpdateManifestSchema = z
  .looseObject({
    version: z.string(),
    minAppVersion: z.string().optional(),
    type: z.string().optional(),
    bundleUrl: z.string().optional(),
    fullInstallerUrl: z.string().optional(),
    bundleSize: z.number().finite().nonnegative().optional(),
    installerSize: z.number().finite().nonnegative().optional(),
    sha256: z.string().optional(),
    installerSha256: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    const hasBundleUrl = Boolean(val.bundleUrl?.trim());
    const hasInstallerUrl = Boolean(val.fullInstallerUrl?.trim());
    if (hasBundleUrl && hasInstallerUrl && !val.installerSha256?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["installerSha256"],
        message: "installerSha256 is required when fullInstallerUrl is paired with bundleUrl.",
      });
    }
    if (hasBundleUrl && hasInstallerUrl && !val.sha256?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["sha256"],
        message: "sha256 is required when bundleUrl is paired with fullInstallerUrl.",
      });
    }
  });
export type UpdateManifest = z.infer<typeof UpdateManifestSchema>;

export const UpdateCheckResultSchema = z.looseObject({
  hasUpdate: z.boolean(),
  currentVersion: z.string(),
  requiresFullInstaller: z.boolean(),
  manifest: UpdateManifestSchema.nullable(),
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

export const HotUpdaterStateSchema = z.looseObject({
  activeVersion: z.string().nullable().default(null),
  previousStableVersion: z.string().nullable().default(null),
  baseFactoryVersion: z.string().nullable().optional(),
  verified: z.boolean().default(true),
  bootAttempts: z.number().int().min(0).default(0),
  lastCheckedAt: z.string().optional(),
});
export type HotUpdaterState = z.infer<typeof HotUpdaterStateSchema>;

export const OpenFilesArgsSchema = OpenFilesOptionsSchema.nullish();
export const OpenFilesResultSchema = z.array(z.string());
export const OpenFolderArgsSchema = OpenFolderOptionsSchema.nullish();
export const OpenFolderResultSchema = z.string().nullable();
export const ShowInFolderPathSchema = z.string();
export const OpenExternalUrlSchema = z.string().regex(/^https?:\/\//i, "Only http/https URLs are allowed");
export const OpenExternalResultSchema = z.boolean();
export const WindowMaximizedSchema = z.boolean();
export const VoidIpcSchema = z.void();

export type IpcDirection = "handle" | "on" | "send" | "preload-only";

export interface IpcChannelContract {
  readonly direction: IpcDirection;
  readonly input: z.ZodType;
  readonly output: z.ZodType;
}

const APP_CACHE_CLEAR_CONTRACT = {
  direction: "handle",
  input: VoidIpcSchema,
  output: ClearAppCacheResultSchema,
} as const satisfies IpcChannelContract;

const APP_CACHE_INFO_CONTRACT = {
  direction: "handle",
  input: VoidIpcSchema,
  output: AppCacheInfoSchema,
} as const satisfies IpcChannelContract;

const APP_INFO_CONTRACT = {
  direction: "handle",
  input: VoidIpcSchema,
  output: AppInfoSchema,
} as const satisfies IpcChannelContract;

const OPEN_EXTERNAL_CONTRACT = {
  direction: "handle",
  input: OpenExternalUrlSchema,
  output: OpenExternalResultSchema,
} as const satisfies IpcChannelContract;

const OPEN_FILES_CONTRACT = {
  direction: "handle",
  input: OpenFilesArgsSchema,
  output: OpenFilesResultSchema,
} as const satisfies IpcChannelContract;

const OPEN_FOLDER_CONTRACT = {
  direction: "handle",
  input: OpenFolderArgsSchema,
  output: OpenFolderResultSchema,
} as const satisfies IpcChannelContract;

const SHOW_IN_FOLDER_CONTRACT = {
  direction: "handle",
  input: ShowInFolderPathSchema,
  output: VoidIpcSchema,
} as const satisfies IpcChannelContract;

const WINDOW_CLOSE_CONTRACT = {
  direction: "handle",
  input: VoidIpcSchema,
  output: VoidIpcSchema,
} as const satisfies IpcChannelContract;

const WINDOW_IS_MAXIMIZED_CONTRACT = {
  direction: "handle",
  input: VoidIpcSchema,
  output: WindowMaximizedSchema,
} as const satisfies IpcChannelContract;

const WINDOW_MAXIMIZE_CONTRACT = {
  direction: "handle",
  input: VoidIpcSchema,
  output: WindowMaximizedSchema,
} as const satisfies IpcChannelContract;

const WINDOW_MINIMIZE_CONTRACT = {
  direction: "handle",
  input: VoidIpcSchema,
  output: VoidIpcSchema,
} as const satisfies IpcChannelContract;

// Direction convention: `input` is renderer -> main, `output` is main -> renderer.
export const IPC_CHANNEL_CONTRACTS = {
  [CATCUT_IPC_CHANNELS.CLEAR_APP_CACHE]: APP_CACHE_CLEAR_CONTRACT,
  [CATCUT_IPC_CHANNELS.GET_APP_CACHE_INFO]: APP_CACHE_INFO_CONTRACT,
  [CATCUT_IPC_CHANNELS.GET_APP_INFO]: APP_INFO_CONTRACT,
  [CATCUT_IPC_CHANNELS.OPEN_EXTERNAL]: OPEN_EXTERNAL_CONTRACT,
  [CATCUT_IPC_CHANNELS.OPEN_FILES]: OPEN_FILES_CONTRACT,
  [CATCUT_IPC_CHANNELS.OPEN_FOLDER]: OPEN_FOLDER_CONTRACT,
  [CATCUT_IPC_CHANNELS.SHOW_IN_FOLDER]: SHOW_IN_FOLDER_CONTRACT,
  [CATCUT_IPC_CHANNELS.UI_READY]: {
    direction: "preload-only",
    input: VoidIpcSchema,
    output: VoidIpcSchema,
  },
  [CATCUT_IPC_CHANNELS.WINDOW_CLOSE]: WINDOW_CLOSE_CONTRACT,
  [CATCUT_IPC_CHANNELS.WINDOW_IS_MAXIMIZED]: WINDOW_IS_MAXIMIZED_CONTRACT,
  [CATCUT_IPC_CHANNELS.WINDOW_MAXIMIZE]: WINDOW_MAXIMIZE_CONTRACT,
  [CATCUT_IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED]: {
    direction: "send",
    input: VoidIpcSchema,
    output: WindowMaximizedSchema,
  },
  [CATCUT_IPC_CHANNELS.WINDOW_MINIMIZE]: WINDOW_MINIMIZE_CONTRACT,
  [FOX_IPC_CHANNELS.CLEAR_APP_CACHE]: APP_CACHE_CLEAR_CONTRACT,
  [FOX_IPC_CHANNELS.GET_APP_CACHE_INFO]: APP_CACHE_INFO_CONTRACT,
  [FOX_IPC_CHANNELS.GET_APP_INFO]: APP_INFO_CONTRACT,
  [FOX_IPC_CHANNELS.OPEN_EXTERNAL]: OPEN_EXTERNAL_CONTRACT,
  [FOX_IPC_CHANNELS.OPEN_FILES]: OPEN_FILES_CONTRACT,
  [FOX_IPC_CHANNELS.OPEN_FOLDER]: OPEN_FOLDER_CONTRACT,
  [FOX_IPC_CHANNELS.SHOW_IN_FOLDER]: SHOW_IN_FOLDER_CONTRACT,
  [FOX_IPC_CHANNELS.WINDOW_CLOSE]: WINDOW_CLOSE_CONTRACT,
  [FOX_IPC_CHANNELS.WINDOW_IS_MAXIMIZED]: WINDOW_IS_MAXIMIZED_CONTRACT,
  [FOX_IPC_CHANNELS.WINDOW_MAXIMIZE]: WINDOW_MAXIMIZE_CONTRACT,
  [FOX_IPC_CHANNELS.WINDOW_MINIMIZE]: WINDOW_MINIMIZE_CONTRACT,
  [UPDATE_IPC_CHANNELS.BOOT_VERIFIED]: {
    direction: "on",
    input: VoidIpcSchema,
    output: VoidIpcSchema,
  },
  [UPDATE_IPC_CHANNELS.CHECK]: {
    direction: "handle",
    input: VoidIpcSchema,
    output: UpdateCheckResultSchema,
  },
  [UPDATE_IPC_CHANNELS.GET_VERSION]: {
    direction: "handle",
    input: VoidIpcSchema,
    output: AppVersionSchema,
  },
  [UPDATE_IPC_CHANNELS.PROGRESS]: {
    direction: "send",
    input: VoidIpcSchema,
    output: UpdateProgressEventSchema,
  },
  [UPDATE_IPC_CHANNELS.RELAUNCH]: {
    direction: "handle",
    input: VoidIpcSchema,
    output: VoidIpcSchema,
  },
  [UPDATE_IPC_CHANNELS.START]: {
    direction: "handle",
    input: VoidIpcSchema,
    output: HotUpdateResultSchema,
  },
} as const satisfies Record<CatCutIpcChannel, IpcChannelContract>;
