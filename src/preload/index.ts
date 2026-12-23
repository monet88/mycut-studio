import { contextBridge, ipcRenderer, webUtils } from "electron";
import { exposeCatCutBridge } from "./bridge";

export type { CatCutBridge } from "./index.d";

exposeCatCutBridge({ contextBridge, ipcRenderer, webUtils });
