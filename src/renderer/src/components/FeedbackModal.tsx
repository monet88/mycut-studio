import { useRef, useState, type FormEvent } from "react";
import type { ApiClient } from "../api/client";
import { t, type Locale } from "../i18n";
import { ModalDialog } from "./ModalDialog";

export interface FeedbackModalProps {
  api: ApiClient;
  locale: Locale;
  appVersion?: string;
  isTopmost?: boolean;
  onClose: () => void;
}

export function FeedbackModal({
  api,
  locale,
  appVersion,
  isTopmost = true,
  onClose,
}: FeedbackModalProps) {
  const [type, setType] = useState<"issue" | "feature">("issue");
  const [category, setCategory] = useState("General");
  const [description, setDescription] = useState("");
  const [contact, setContact] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;
    const trimmedDesc = description.trim();
    if (!trimmedDesc) {
      setError(t("header.feedbackDescriptionRequired", undefined, localeRef.current));
      setSuccessMsg(null);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const result = await api.submitFeedback({
        type,
        category,
        description: trimmedDesc,
        contact: contact.trim() || undefined,
        appVersion: appVersion || undefined,
      });
      if (!result.ok) {
        setError(result.error || t("header.feedbackFailed", undefined, localeRef.current));
        return;
      }
      setSuccessMsg(
        result.delivery === "webhook"
          ? t("header.feedbackSentWebhook", undefined, localeRef.current)
          : t("header.feedbackSavedLocal", undefined, localeRef.current),
      );
      setDescription("");
      setContact("");
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : t("header.feedbackFailed", undefined, localeRef.current),
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      id="feedback-modal"
      title={t("header.feedbackTitle", undefined, locale)}
      locale={locale}
      isTopmost={isTopmost}
      onClose={onClose}
    >
      <p className="notice-box">{t("header.feedbackPrivacyNote", undefined, locale)}</p>

      {error ? (
        <div className="notice-box notice-error" role="alert" data-testid="feedback-error">
          {error}
        </div>
      ) : null}

      {successMsg ? (
        <div className="notice-box notice-success" role="status" data-testid="feedback-success">
          {successMsg}
        </div>
      ) : null}

      <form onSubmit={(event) => void handleSubmit(event)} className="form-field">
        <label className="form-field">
          <span className="form-label">{t("header.feedbackTypeLabel", undefined, locale)}</span>
          <select
            className="form-select"
            value={type}
            data-testid="feedback-type"
            onChange={(event) => setType(event.target.value === "feature" ? "feature" : "issue")}
          >
            <option value="issue">{t("header.feedbackTypeIssue", undefined, locale)}</option>
            <option value="feature">{t("header.feedbackTypeFeature", undefined, locale)}</option>
          </select>
        </label>

        <label className="form-field">
          <span className="form-label">{t("header.feedbackCategoryLabel", undefined, locale)}</span>
          <select
            className="form-select"
            value={category}
            data-testid="feedback-category"
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="General">{t("header.feedbackCategoryGeneral", undefined, locale)}</option>
            <option value="UI">{t("header.feedbackCategoryUi", undefined, locale)}</option>
            <option value="Performance">{t("header.feedbackCategoryPerformance", undefined, locale)}</option>
            <option value="Export">{t("header.feedbackCategoryExport", undefined, locale)}</option>
          </select>
        </label>

        <label className="form-field">
          <span className="form-label">{t("header.feedbackDescriptionLabel", undefined, locale)}</span>
          <textarea
            className="form-textarea"
            value={description}
            placeholder={t("header.feedbackDescriptionPlaceholder", undefined, locale)}
            data-testid="feedback-description"
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>

        <label className="form-field">
          <span className="form-label">{t("header.feedbackContactLabel", undefined, locale)}</span>
          <input
            type="text"
            className="form-input"
            value={contact}
            placeholder={t("header.feedbackContactPlaceholder", undefined, locale)}
            data-testid="feedback-contact"
            onChange={(event) => setContact(event.target.value)}
          />
        </label>

        <div className="form-row-inline">
          <button
            type="submit"
            className="btn-primary"
            disabled={submitting}
            data-testid="feedback-submit"
          >
            {submitting
              ? t("header.feedbackSubmitting", undefined, locale)
              : t("header.feedbackSubmit", undefined, locale)}
          </button>
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t("common.close", undefined, locale)}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
