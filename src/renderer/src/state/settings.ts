import type { AuthUser, BootPrefs } from "../../../shared/contracts/http/schemas";
import { resolveLocale, setLocale, type Locale } from "../i18n";
import { createReducerStore } from "./store";

export type AuthStatus = "loading" | "signed_out" | "signed_in" | "unconfigured" | "polling";

export interface SettingsAuthState {
  language: Locale;
  defaultFrameRate: 30 | 60;
  defaultImageDuration: number;
  totalRamGb: number;
  isLowRamDevice: boolean;
  hydrated: boolean;
  authStatus: AuthStatus;
  authUser: AuthUser | null;
  authError: string | null;
}

export type SettingsAuthAction =
  | { type: "hydrate_prefs"; prefs: Partial<BootPrefs> }
  | { type: "set_language"; language: Locale }
  | { type: "set_auth_status"; status: AuthStatus; error?: string | null }
  | {
      type: "set_auth_session";
      configured: boolean;
      authenticated: boolean;
      user: AuthUser | null;
    };

function normalizeFrameRate(raw: unknown): 30 | 60 {
  return Number(raw) === 60 ? 60 : 30;
}

function normalizeImageDuration(raw: unknown): number {
  const num = Number(raw);
  return Number.isFinite(num) ? Math.max(0.5, Math.min(30, Number.parseFloat(num.toFixed(1)))) : 5;
}

export function readInitialBootPrefs(
  bootPrefs: BootPrefs | undefined = typeof window !== "undefined"
    ? window.__CATCUT_BOOT_PREFS__
    : undefined,
): Pick<
  SettingsAuthState,
  "language" | "defaultFrameRate" | "defaultImageDuration" | "totalRamGb" | "isLowRamDevice" | "hydrated"
> {
  if (bootPrefs && typeof bootPrefs === "object") {
    return {
      language: resolveLocale(bootPrefs.language, "en"),
      defaultFrameRate: normalizeFrameRate(bootPrefs.defaultFrameRate),
      defaultImageDuration: normalizeImageDuration(bootPrefs.defaultImageDuration),
      totalRamGb: Number.isFinite(bootPrefs.totalRamGb) ? bootPrefs.totalRamGb : 0,
      isLowRamDevice: Boolean(bootPrefs.isLowRamDevice),
      hydrated: true,
    };
  }
  return {
    language: "en",
    defaultFrameRate: 30,
    defaultImageDuration: 5,
    totalRamGb: 0,
    isLowRamDevice: false,
    hydrated: false,
  };
}

export function createInitialSettingsAuthState(bootPrefs?: BootPrefs): SettingsAuthState {
  return {
    ...readInitialBootPrefs(bootPrefs),
    authStatus: "loading",
    authUser: null,
    authError: null,
  };
}

export function settingsAuthReducer(
  state: SettingsAuthState,
  action: SettingsAuthAction,
): SettingsAuthState {
  switch (action.type) {
    case "hydrate_prefs": {
      const prefs = action.prefs;
      return {
        ...state,
        language:
          prefs.language !== undefined ? resolveLocale(prefs.language, "en") : state.language,
        defaultFrameRate:
          prefs.defaultFrameRate !== undefined
            ? normalizeFrameRate(prefs.defaultFrameRate)
            : state.defaultFrameRate,
        defaultImageDuration:
          prefs.defaultImageDuration !== undefined
            ? normalizeImageDuration(prefs.defaultImageDuration)
            : state.defaultImageDuration,
        totalRamGb:
          prefs.totalRamGb !== undefined && Number.isFinite(prefs.totalRamGb)
            ? prefs.totalRamGb
            : state.totalRamGb,
        isLowRamDevice:
          prefs.isLowRamDevice !== undefined
            ? Boolean(prefs.isLowRamDevice)
            : state.isLowRamDevice,
        hydrated: true,
      };
    }
    case "set_language":
      return state.language === action.language
        ? state
        : { ...state, language: action.language, hydrated: true };
    case "set_auth_status":
      return {
        ...state,
        authStatus: action.status,
        authUser: action.status === "signed_in" ? state.authUser : null,
        authError: action.error ?? null,
      };
    case "set_auth_session":
      if (!action.configured) {
        return { ...state, authStatus: "unconfigured", authUser: null, authError: null };
      }
      if (action.authenticated && action.user) {
        return { ...state, authStatus: "signed_in", authUser: action.user, authError: null };
      }
      return { ...state, authStatus: "signed_out", authUser: null, authError: null };
  }
}

export function createSettingsAuthStore(bootPrefs?: BootPrefs) {
  return createReducerStore(createInitialSettingsAuthState(bootPrefs), settingsAuthReducer);
}

export const settingsAuthStore = createSettingsAuthStore();

let lastSyncedLocale = settingsAuthStore.getState().language;
settingsAuthStore.subscribe(() => {
  const nextLocale = settingsAuthStore.getState().language;
  if (nextLocale !== lastSyncedLocale) {
    lastSyncedLocale = nextLocale;
    setLocale(nextLocale);
  }
});
