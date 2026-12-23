import { useEffect, useRef, useState } from "react";
import type { ApiClient } from "../api/client";
import type { R2LegalResponse } from "../../../shared/contracts/http/schemas";
import { t, type Locale } from "../i18n";
import { ModalDialog } from "./ModalDialog";

interface LegalSection {
  id: string;
  title: string;
  paragraphs: string[];
}

function parseSections(raw: unknown): LegalSection[] {
  if (!Array.isArray(raw)) return [];
  const out: LegalSection[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const entry = raw[i];
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const title = String(rec.title ?? "").trim();
    const paragraphs = Array.isArray(rec.paragraphs)
      ? rec.paragraphs.filter((p): p is string => typeof p === "string" && p.trim().length > 0)
      : [];
    if (title || paragraphs.length > 0) {
      out.push({ id: String(rec.id ?? `sec-${i}`), title, paragraphs });
    }
  }
  return out;
}

export interface LegalModalProps {
  api: ApiClient;
  locale: Locale;
  initialTab?: "terms" | "privacy";
  isTopmost?: boolean;
  onClose: () => void;
}

export function LegalModal({
  api,
  locale,
  initialTab = "terms",
  isTopmost = true,
  onClose,
}: LegalModalProps) {
  const [tab, setTab] = useState<"terms" | "privacy">(initialTab);
  const [legal, setLegal] = useState<R2LegalResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api
      .getLegal(false, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setLegal(res);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error && err.message
              ? err.message
              : t("auth.legalLoadFailed", undefined, localeRef.current),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [api]);

  const docCandidate = (locale === "vi" && legal?.vi ? legal.vi : legal?.en) ?? null;
  const docRecord =
    docCandidate && typeof docCandidate === "object"
      ? (docCandidate as Record<string, unknown>)
      : null;
  const sections = parseSections(
    tab === "terms" ? docRecord?.termsSections : docRecord?.privacySections,
  );

  return (
    <ModalDialog
      id="legal-modal"
      title={t("auth.legalTitle", undefined, locale)}
      locale={locale}
      isTopmost={isTopmost}
      onClose={onClose}
      maxWidth={600}
    >
      <div className="form-row-inline" role="tablist" aria-label={t("auth.legalTitle", undefined, locale)}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "terms"}
          className={tab === "terms" ? "btn-primary" : "btn-secondary"}
          data-testid="legal-tab-terms"
          onClick={() => setTab("terms")}
        >
          {t("auth.legalTermsTab", undefined, locale)}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "privacy"}
          className={tab === "privacy" ? "btn-primary" : "btn-secondary"}
          data-testid="legal-tab-privacy"
          onClick={() => setTab("privacy")}
        >
          {t("auth.legalPrivacyTab", undefined, locale)}
        </button>
      </div>

      {loading ? <p className="muted-text">{t("common.loading", undefined, locale)}</p> : null}

      {error ? (
        <div className="notice-box notice-error" role="alert">
          {error}
        </div>
      ) : null}

      {!loading && !error && sections.length === 0 ? (
        <div className="notice-box" data-testid="legal-empty">
          {t("auth.legalEmpty", undefined, locale)}
        </div>
      ) : null}

      {sections.map((section) => (
        <section key={section.id}>
          {section.title ? <h3 className="legal-section-title">{section.title}</h3> : null}
          {section.paragraphs.map((paragraph, idx) => (
            <p key={idx} className="muted-text">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
    </ModalDialog>
  );
}
