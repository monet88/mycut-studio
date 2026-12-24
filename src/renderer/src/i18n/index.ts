import { authEn, authVi } from "./namespaces/auth";
import { catalogEn, catalogVi } from "./namespaces/catalog";
import { commonEn, commonVi } from "./namespaces/common";
import { editorModalsEn, editorModalsVi } from "./namespaces/editorModals";
import { errorsEn, errorsVi } from "./namespaces/errors";
import { footageEn, footageVi } from "./namespaces/footage";
import { headerEn, headerVi } from "./namespaces/header";
import { heroEn, heroVi } from "./namespaces/hero";
import { modalEn, modalVi } from "./namespaces/modal";
import { projectsEn, projectsVi } from "./namespaces/projects";
import { settingsEn, settingsVi } from "./namespaces/settings";
import { sidebarEn, sidebarVi } from "./namespaces/sidebar";
import { voiceEn, voiceVi } from "./namespaces/voice";

export const I18N_NAMESPACES = [
  "auth",
  "sidebar",
  "header",
  "hero",
  "projects",
  "modal",
  "common",
  "errors",
  "settings",
  "catalog",
  "editorModals",
  "voice",
  "footage",
] as const;

export type I18nNamespace = (typeof I18N_NAMESPACES)[number];
export type Locale = "vi" | "en";
export type TranslationParams = Record<string, string | number>;

const enCatalog = {
  ...authEn,
  ...sidebarEn,
  ...headerEn,
  ...heroEn,
  ...projectsEn,
  ...modalEn,
  ...commonEn,
  ...errorsEn,
  ...settingsEn,
  ...catalogEn,
  ...editorModalsEn,
  ...voiceEn,
  ...footageEn,
} as const;

export type TranslationKey = keyof typeof enCatalog;

const viCatalog: Record<TranslationKey, string> = {
  ...authVi,
  ...sidebarVi,
  ...headerVi,
  ...heroVi,
  ...projectsVi,
  ...modalVi,
  ...commonVi,
  ...errorsVi,
  ...settingsVi,
  ...catalogVi,
  ...editorModalsVi,
  ...voiceVi,
  ...footageVi,
};

const LOCALE_CATALOGS: Record<Locale, Record<TranslationKey, string>> = {
  en: enCatalog,
  vi: viCatalog,
};

let currentLocale: Locale | null = null;

export function resolveLocale(raw: unknown, fallback: Locale = "en"): Locale {
  return raw === "vi" || raw === "en" ? raw : fallback;
}

export function getInitialLocale(): Locale {
  if (typeof window === "undefined") return "en";
  return resolveLocale(window.__CATCUT_BOOT_PREFS__?.language, "en");
}

export function getLocale(): Locale {
  return currentLocale ?? getInitialLocale();
}

export function setLocale(locale: Locale): void {
  currentLocale = resolveLocale(locale, "en");
}

export function getLocaleCatalog(locale: Locale): Readonly<Record<TranslationKey, string>> {
  return LOCALE_CATALOGS[locale];
}

export function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, token: string) =>
    Object.prototype.hasOwnProperty.call(params, token) ? String(params[token]) : match,
  );
}

export function translateWithFallback(
  catalogs: Readonly<Record<Locale, Readonly<Record<string, string>>>>,
  locale: Locale,
  key: string,
  params?: TranslationParams,
): string {
  const template = catalogs[locale][key] ?? catalogs.en[key] ?? key;
  return interpolate(template, params);
}

export function t(
  key: TranslationKey,
  params?: TranslationParams,
  locale: Locale = getLocale(),
): string {
  return translateWithFallback(LOCALE_CATALOGS, locale, key, params);
}
