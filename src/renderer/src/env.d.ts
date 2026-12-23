/// <reference types="vite/client" />

import type { PrototypeCatcutBridge } from '../../shared/prototype-bridge'

declare global {
  interface Window {
    catcut?: PrototypeCatcutBridge
  }
}

export {}
