import { useEffect, useRef, useState } from "react";
import type { ApiClient } from "../api/client";
import type { R2SupportResponse } from "../../../shared/contracts/http/schemas";
import { t, type Locale } from "../i18n";
import { isSafeExternalUrl, openSafeExternal } from "../platform/bridge";
import { ExternalLinkIcon } from "./icons";
import { ModalDialog } from "./ModalDialog";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

export interface SupportModalProps {
  api: ApiClient;
  locale: Locale;
  isTopmost?: boolean;
  onClose: () => void;
}

export function SupportModal({ api, locale, isTopmost = true, onClose }: SupportModalProps) {
  const [data, setData] = useState<R2SupportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api
      .getSupport(false, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setData(res);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error && err.message
              ? err.message
              : t("header.supportLoadFailed", undefined, localeRef.current),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [api]);

  const title = data
    ? (locale === "vi" ? data.titleVi || data.title : data.title || data.titleVi) ||
      t("header.supportTitle", undefined, locale)
    : t("header.supportTitle", undefined, locale);

  const message = data
    ? locale === "vi"
      ? data.messageVi || data.message
      : data.message || data.messageVi
    : "";

  const vietqr = asRecord(data?.vietqr);
  const intl = asRecord(data?.international);
  const kofiUrl = typeof intl?.kofiUrl === "string" ? intl.kofiUrl : "";
  const paypalUrl = typeof intl?.paypalUrl === "string" ? intl.paypalUrl : "";
  const hasBankInfo = Boolean(vietqr?.bankCode || vietqr?.accountNumber);

  return (
    <ModalDialog id="support-modal" title={title} locale={locale} isTopmost={isTopmost} onClose={onClose}>
      {loading ? <p className="muted-text">{t("common.loading", undefined, locale)}</p> : null}

      {error ? (
        <div className="notice-box notice-error" role="alert">
          {error}
        </div>
      ) : null}

      {!loading && !error && data && !data.enabled ? (
        <div className="notice-box" data-testid="support-disabled">
          {t("header.supportDisabled", undefined, locale)}
        </div>
      ) : null}

      {!loading && !error && data && data.enabled ? (
        <>
          {message ? <p className="muted-text">{message}</p> : null}
          {data.machineCode ? (
            <div className="notice-box">
              {t("header.supportMachineCode", { code: data.machineCode }, locale)}
            </div>
          ) : null}
          {hasBankInfo ? (
            <div className="notice-box">
              <strong>{t("header.supportBankTransfer", undefined, locale)}</strong>
              <p className="muted-text">
                {[vietqr?.bankCode, vietqr?.accountNumber, vietqr?.accountName]
                  .filter(Boolean)
                  .map(String)
                  .join(" · ")}
              </p>
            </div>
          ) : null}
          {(isSafeExternalUrl(kofiUrl) || isSafeExternalUrl(paypalUrl)) ? (
            <div className="form-field">
              <span className="form-label">{t("header.supportInternational", undefined, locale)}</span>
              <div className="form-row-inline">
                {isSafeExternalUrl(kofiUrl) ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => void openSafeExternal(kofiUrl)}
                  >
                    <span>{t("header.supportKofi", undefined, locale)}</span>
                    <ExternalLinkIcon />
                  </button>
                ) : null}
                {isSafeExternalUrl(paypalUrl) ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => void openSafeExternal(paypalUrl)}
                  >
                    <span>{t("header.supportPaypal", undefined, locale)}</span>
                    <ExternalLinkIcon />
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </ModalDialog>
  );
}
