/// <reference types="vite/client" />
import "../../preload/index";
import type { BootPrefs } from "../../shared/contracts";

declare global {
  interface Window {
    __CATCUT_BOOT_PREFS__?: BootPrefs;
    __catcutBootProjectsPromise?: Promise<unknown>;
    __dismissAppSplash?: () => void;
  }
}
