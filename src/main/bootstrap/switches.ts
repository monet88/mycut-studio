import os from "node:os";
import { APP_NAME, APP_USER_MODEL_ID } from "../paths";

export const LOW_RAM_THRESHOLD_GB = 6.5;
export const REMOTE_DEBUGGING_PORT = 9223;

export type StartupSwitch = readonly [string] | readonly [string, string];

export interface ComputeStartupSwitchesOptions {
  isPackaged: boolean;
  enableRemoteDebugging?: boolean;
  totalMemBytes?: number;
}

export interface StartupSwitchesResult {
  isLowRam: boolean;
  totalRamGb: number;
  switches: StartupSwitch[];
}

export interface SwitchTargetApp {
  commandLine: {
    appendSwitch(switchName: string, value?: string): void;
  };
  setName(name: string): void;
  setAppUserModelId(id: string): void;
}

export function computeStartupSwitches(
  options: ComputeStartupSwitchesOptions,
): StartupSwitchesResult {
  const totalMemBytes = options.totalMemBytes ?? os.totalmem();
  const totalRamGb = totalMemBytes / (1024 * 1024 * 1024);
  const isLowRam = totalRamGb <= LOW_RAM_THRESHOLD_GB;
  const switches: StartupSwitch[] = [];

  if (!options.isPackaged && options.enableRemoteDebugging !== false) {
    switches.push(["remote-debugging-port", String(REMOTE_DEBUGGING_PORT)]);
  }
  if (!isLowRam) {
    switches.push(
      ["enable-gpu-rasterization"],
      ["enable-zero-copy"],
      ["ignore-gpu-blocklist"],
    );
  }
  switches.push(
    ["disable-component-update"],
    ["disable-domain-reliability"],
    ["disable-background-timer-throttling"],
    ["disable-backgrounding-occluded-windows"],
    ["disable-renderer-backgrounding"],
    ["disable-features", "CalculateNativeWinOcclusion,IntensiveWakeUpThrottling"],
    ["disk-cache-size", isLowRam ? "67108864" : "104857600"],
    ["media-cache-size", isLowRam ? "16777216" : "33554432"],
  );

  return { isLowRam, totalRamGb, switches };
}

export function applyStartupSwitches(
  app: SwitchTargetApp,
  options: ComputeStartupSwitchesOptions,
): StartupSwitchesResult {
  const result = computeStartupSwitches(options);
  for (const entry of result.switches) {
    if (entry.length === 2) {
      app.commandLine.appendSwitch(entry[0], entry[1]);
    } else {
      app.commandLine.appendSwitch(entry[0]);
    }
  }
  app.setName(APP_NAME);
  app.setAppUserModelId(APP_USER_MODEL_ID);
  return result;
}
