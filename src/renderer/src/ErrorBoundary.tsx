import { Component, type ErrorInfo, type ReactNode } from "react";
import { t } from "./i18n";
import { dismissAppSplash } from "./splash";

interface ErrorBoundaryProps {
  children: ReactNode;
  inline?: boolean;
  onDismiss?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: unknown;
}

function buildLegacyEscapeUrl(): string {
  if (typeof window === "undefined") return "/?legacy=1";
  try {
    if (/^\/project\/[^/]+\/?$/.test(window.location.pathname)) {
      const url = new URL(window.location.href);
      url.searchParams.set("legacy", "1");
      return `${url.pathname}${url.search}`;
    }
  } catch {
    // Fall back to root legacy dashboard
  }
  return "/?legacy=1";
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, error: null };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(_error: unknown, _info: ErrorInfo): void {
    dismissAppSplash();
  }

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const message =
      this.state.error instanceof Error && this.state.error.message
        ? this.state.error.message
        : typeof this.state.error === "string" && this.state.error
          ? this.state.error
          : t("errors.unexpectedUiError");

    const alertBox = (
      <div
        role="alert"
        style={
          this.props.inline || this.props.onDismiss
            ? {
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "12px",
                padding: "24px",
                borderRadius: "12px",
                background: "var(--surface-base, #121214)",
                border: "var(--hairline, 1px) solid var(--glass-border, rgba(255, 255, 255, 0.12))",
                color: "var(--text-primary, #e2e8f0)",
                textAlign: "center",
              }
            : {
                position: "fixed",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "12px",
                padding: "24px",
                background: "var(--surface-base, #121214)",
                color: "var(--text-primary, #e2e8f0)",
                textAlign: "center",
              }
        }
      >
        <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 600 }}>
          {t("errors.renderFailedTitle")}
        </h1>
        <p style={{ margin: 0, maxWidth: "480px", color: "var(--text-secondary, #94a3b8)", fontSize: "14px" }}>
          {message}
        </p>
        <div style={{ display: "flex", gap: "8px", marginTop: "4px", alignItems: "center" }}>
          {this.props.onDismiss ? (
            <button
              type="button"
              onClick={this.props.onDismiss}
              style={{
                padding: "8px 16px",
                borderRadius: "6px",
                border: "var(--hairline, 1px) solid var(--glass-border, rgba(255, 255, 255, 0.16))",
                background: "transparent",
                color: "var(--text-primary, #e2e8f0)",
                fontSize: "14px",
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              {t("common.close")}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: "8px 16px",
              borderRadius: "6px",
              border: "var(--hairline, 1px) solid var(--glass-border, rgba(255, 255, 255, 0.16))",
              background: "transparent",
              color: "var(--text-primary, #e2e8f0)",
              fontSize: "14px",
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            {t("errors.reload")}
          </button>
          <a
            href={buildLegacyEscapeUrl()}
            style={{
              padding: "8px 16px",
              borderRadius: "6px",
              background: "var(--ui-accent, #00c8ff)",
              color: "#091316",
              textDecoration: "none",
              fontSize: "14px",
              fontWeight: 500,
            }}
          >
            {t("errors.openLegacyDashboard")}
          </a>
        </div>
      </div>
    );

    if (this.props.onDismiss) {
      return <div className="modal-backdrop">{alertBox}</div>;
    }
    return alertBox;
  }
}
