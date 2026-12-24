import { afterEach, describe, expect, it } from "vitest";
import {
  getInitialLocale,
  getLocaleCatalog,
  I18N_NAMESPACES,
  resolveLocale,
  t,
  translateWithFallback,
} from "../../src/renderer/src/i18n";
import { editorEn, editorVi } from "../../src/renderer/src/i18n/namespaces/editor";

function extractPlaceholders(value: string): string[] {
  const matches = value.match(/\{([a-zA-Z0-9_]+)\}/g) ?? [];
  return [...new Set(matches)].sort();
}

describe("Renderer i18n registry (vi/en)", () => {
  afterEach(() => {
    delete window.__CATCUT_BOOT_PREFS__;
  });

  it("includes all 13 populated namespaces with exact en/vi key parity, non-empty strings, and matching placeholders", () => {
    expect([...I18N_NAMESPACES].sort()).toEqual([
      "auth",
      "catalog",
      "common",
      "editorModals",
      "errors",
      "footage",
      "header",
      "hero",
      "modal",
      "projects",
      "settings",
      "sidebar",
      "voice",
    ]);

    const en = getLocaleCatalog("en");
    const vi = getLocaleCatalog("vi");
    const enKeys = Object.keys(en).sort();
    const viKeys = Object.keys(vi).sort();

    expect(viKeys).toEqual(enKeys);
    for (const ns of I18N_NAMESPACES) {
      expect(enKeys.some((k) => k.startsWith(`${ns}.`)), `namespace ${ns} missing keys`).toBe(true);
    }

    for (const key of enKeys) {
      const enVal = en[key as keyof typeof en];
      const viVal = vi[key as keyof typeof vi];
      expect(enVal.trim().length, `en[${key}] empty`).toBeGreaterThan(0);
      expect(viVal.trim().length, `vi[${key}] empty`).toBeGreaterThan(0);
      expect(extractPlaceholders(viVal), `placeholder mismatch for ${key}`).toEqual(
        extractPlaceholders(enVal),
      );
    }
  });

  it("interpolates {placeholder} tokens and applies fallback (locale -> en -> key)", () => {
    expect(t("projects.selectedCount", { count: 3 }, "en")).toBe("3 selected");
    expect(t("projects.selectedCount", { count: 3 }, "vi")).toBe("Đã chọn 3");

    const partialCatalog = {
      en: { "demo.onlyEn": "Hello {name}" },
      vi: {},
    };
    expect(translateWithFallback(partialCatalog, "vi", "demo.onlyEn", { name: "CatCut" })).toBe(
      "Hello CatCut",
    );
    expect(translateWithFallback(partialCatalog, "vi", "demo.missing")).toBe("demo.missing");
  });

  it("initializes locale from window.__CATCUT_BOOT_PREFS__ and falls back safely to en", () => {
    expect(resolveLocale("vi")).toBe("vi");
    expect(resolveLocale("en")).toBe("en");
    expect(resolveLocale("fr")).toBe("en");
    expect(resolveLocale(undefined)).toBe("en");

    delete window.__CATCUT_BOOT_PREFS__;
    expect(getInitialLocale()).toBe("en");

    window.__CATCUT_BOOT_PREFS__ = {
      language: "vi",
      defaultFrameRate: 30,
      defaultImageDuration: 5,
      totalRamGb: 16,
      isLowRamDevice: false,
    };
    expect(getInitialLocale()).toBe("vi");

    window.__CATCUT_BOOT_PREFS__ = {
      language: "ja",
      defaultFrameRate: 30,
      defaultImageDuration: 5,
      totalRamGb: 16,
      isLowRamDevice: false,
    };
    expect(getInitialLocale()).toBe("en");
  });

  it("contains zero stale user-facing 'legacy' wording across en and vi catalogs", () => {
    const allEn = { ...getLocaleCatalog("en"), ...editorEn };
    const allVi = { ...getLocaleCatalog("vi"), ...editorVi };

    for (const [key, val] of Object.entries(allEn)) {
      expect(val, `en[${key}] contains 'legacy'`).not.toMatch(/\blegacy\b/i);
    }
    for (const [key, val] of Object.entries(allVi)) {
      expect(val, `vi[${key}] contains 'legacy'`).not.toMatch(/\blegacy\b/i);
      expect(val, `vi[${key}] contains stale 'cũ'`).not.toMatch(
        /(dashboard|trình chỉnh sửa|voice studio)\s+cũ|\b^cũ$\b/i,
      );
    }
  });

  it("uses MyCut_Export for export file name placeholder in en and vi", () => {
    expect(t("editorModals.export.namePlaceholder", undefined, "en")).toBe("MyCut_Export");
    expect(t("editorModals.export.namePlaceholder", undefined, "vi")).toBe("MyCut_Export");
  });
});
