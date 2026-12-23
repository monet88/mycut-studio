import { Component, type ErrorInfo, type ReactNode } from "react";
import { t } from "./i18n";
import { dismissAppSplash } from "./splash";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: unknown;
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

    return (
      <div
        role="alert"
        style={{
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
        }}
      >
        <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 600 }}>
          {t("errors.renderFailedTitle")}
        </h1>
        <p style={{ margin: 0, maxWidth: "480px", color: "var(--text-secondary, #94a3b8)", fontSize: "14px" }}>
          {message}
        </p>
        <a
          href="/?legacy=1"
          style={{
            marginTop: "4px",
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
    );
  }
}
