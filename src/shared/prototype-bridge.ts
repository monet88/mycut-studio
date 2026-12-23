export type PrototypeWindowAction = 'minimize' | 'maximize' | 'close'

export interface PrototypeCatcutBridge {
  minimize: () => Promise<boolean>
  maximize: () => Promise<boolean>
  close: () => Promise<boolean>
  getAppVersion: () => Promise<string>
}
