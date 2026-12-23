import { contextBridge, ipcRenderer } from 'electron'

import type { PrototypeCatcutBridge, PrototypeWindowAction } from '../shared/prototype-bridge'

const action = (type: PrototypeWindowAction): Promise<boolean> =>
  ipcRenderer.invoke('prototype:window-action', type) as Promise<boolean>

const bridge: PrototypeCatcutBridge = {
  minimize: () => action('minimize'),
  maximize: () => action('maximize'),
  close: () => action('close'),
  getAppVersion: () => ipcRenderer.invoke('prototype:version') as Promise<string>,
}

contextBridge.exposeInMainWorld('catcut', bridge)
