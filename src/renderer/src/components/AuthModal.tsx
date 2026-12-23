import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiClient } from "../api/client";
import { t, type Locale } from "../i18n";
import { isSafeAuthUrl, openSafeExternal } from "../platform/bridge";
import { settingsAuthStore } from "../state/settings";
import { uiStore } from "../state/ui";
import { ModalDialog } from "./ModalDialog";

const POLL_INTERVAL_MS = 1_200;
const POLL_TIMEOUT_MS = 300_000;

export interface AuthModalProps {
  api: ApiClient;
  locale: Locale;
  isTopmost?: boolean;
  onClose: () => void;
}

export function AuthModal({ api, locale, isTopmost = true, onClose }: AuthModalProps) {
  const authStatus = settingsAuthStore.useStore((s) => s.authStatus);
  const authUser = settingsAuthStore.useStore((s) => s.authUser);

  const [checking, setChecking] = useState(true);
  const [starting, setStarting] = useState(false);
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authUrl, setAuthUrl] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const pollTimerRef = useRef<number | null>(null);
  const pollDeadlineTimerRef = useRef<number | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);
  const startAbortRef = useRef<AbortController | null>(null);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (pollDeadlineTimerRef.current !== null) {
      window.clearTimeout(pollDeadlineTimerRef.current);
      pollDeadlineTimerRef.current = null;
    }
    if (pollAbortRef.current) {
      pollAbortRef.current.abort();
      pollAbortRef.current = null;
    }
    if (mountedRef.current) {
      setPolling(false);
    }
    if (settingsAuthStore.getState().authStatus === "polling") {
      settingsAuthStore.dispatch({ type: "set_auth_status", status: "signed_out" });
    }
  }, []);

  const handleClose = useCallback(() => {
    stopPolling();
    startAbortRef.current?.abort();
    startAbortRef.current = null;
    onClose();
  }, [onClose, stopPolling]);

  useEffect(() => {
    mountedRef.current = true;
    const sessionController = new AbortController();

    setChecking(true);
    setError(null);
    api
      .getAuthSession(sessionController.signal)
      .then((session) => {
        if (sessionController.signal.aborted || !mountedRef.current) return;
        settingsAuthStore.dispatch({
          type: "set_auth_session",
          configured: session.configured,
          authenticated: session.authenticated,
          user: session.user,
        });
      })
      .catch((err) => {
        if (sessionController.signal.aborted || !mountedRef.current) return;
        if (settingsAuthStore.getState().authStatus === "loading") {
          settingsAuthStore.dispatch({ type: "set_auth_status", status: "signed_out" });
        }
        setError(err instanceof Error && err.message ? err.message : t("errors.network", undefined, localeRef.current));
      })
      .finally(() => {
        if (!sessionController.signal.aborted && mountedRef.current) {
          setChecking(false);
        }
      });

    return () => {
      mountedRef.current = false;
      sessionController.abort();
      startAbortRef.current?.abort();
      startAbortRef.current = null;
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      if (pollDeadlineTimerRef.current !== null) {
        window.clearTimeout(pollDeadlineTimerRef.current);
        pollDeadlineTimerRef.current = null;
      }
      if (pollAbortRef.current) {
        pollAbortRef.current.abort();
        pollAbortRef.current = null;
      }
      if (settingsAuthStore.getState().authStatus === "polling") {
        settingsAuthStore.dispatch({ type: "set_auth_status", status: "signed_out" });
      }
    };
  }, [api]);

  const scheduleNextPoll = useCallback(
    (deadlineMs: number) => {
      pollTimerRef.current = window.setTimeout(async () => {
        pollTimerRef.current = null;
        if (!mountedRef.current) return;
        if (Date.now() >= deadlineMs) {
          stopPolling();
          if (mountedRef.current) {
            setError(t("auth.sessionExpiredOrTimeout", undefined, localeRef.current));
          }
          return;
        }

        const controller = new AbortController();
        pollAbortRef.current = controller;
        try {
          const session = await api.getAuthSession(controller.signal);
          if (controller.signal.aborted || !mountedRef.current) return;
          if (!session.configured) {
            settingsAuthStore.dispatch({
              type: "set_auth_session",
              configured: false,
              authenticated: false,
              user: null,
            });
            stopPolling();
            return;
          }
          if (session.authenticated && session.user) {
            settingsAuthStore.dispatch({
              type: "set_auth_session",
              configured: true,
              authenticated: true,
              user: session.user,
            });
            stopPolling();
            handleClose();
            return;
          }
        } catch {
          if (controller.signal.aborted || !mountedRef.current) return;
        } finally {
          if (pollAbortRef.current === controller) {
            pollAbortRef.current = null;
          }
        }

        if (!mountedRef.current) return;
        if (Date.now() >= deadlineMs) {
          stopPolling();
          setError(t("auth.sessionExpiredOrTimeout", undefined, localeRef.current));
          return;
        }
        scheduleNextPoll(deadlineMs);
      }, POLL_INTERVAL_MS);
    },
    [api, handleClose, stopPolling],
  );

  const handleStartGoogle = async () => {
    if (startingRef.current || starting || polling || authStatus === "unconfigured") return;
    startingRef.current = true;
    setStarting(true);
    setError(null);
    startAbortRef.current?.abort();
    const controller = new AbortController();
    startAbortRef.current = controller;

    try {
      const result = await api.startGoogleAuth(controller.signal);
      if (controller.signal.aborted || !mountedRef.current) return;
      if (!result.ok) {
        if (result.configured === false) {
          settingsAuthStore.dispatch({
            type: "set_auth_session",
            configured: false,
            authenticated: false,
            user: null,
          });
        }
        setError(result.error || t("auth.startFailed", undefined, localeRef.current));
        return;
      }

      if (!isSafeAuthUrl(result.authUrl)) {
        setError(t("errors.unsafeUrlBlocked", undefined, localeRef.current));
        return;
      }

      const opened = await openSafeExternal(result.authUrl);
      if (controller.signal.aborted || !mountedRef.current) return;
      if (!opened) {
        setError(t("auth.startFailed", undefined, localeRef.current));
        return;
      }

      setAuthUrl(result.authUrl);
      settingsAuthStore.dispatch({ type: "set_auth_status", status: "polling" });
      setPolling(true);
      const deadlineMs = Date.now() + POLL_TIMEOUT_MS;
      pollDeadlineTimerRef.current = window.setTimeout(() => {
        pollDeadlineTimerRef.current = null;
        stopPolling();
        if (mountedRef.current) {
          setError(t("auth.sessionExpiredOrTimeout", undefined, localeRef.current));
        }
      }, POLL_TIMEOUT_MS);
      scheduleNextPoll(deadlineMs);
    } catch (err) {
      if (controller.signal.aborted || !mountedRef.current) return;
      setError(err instanceof Error && err.message ? err.message : t("auth.startFailed", undefined, localeRef.current));
    } finally {
      startingRef.current = false;
      if (startAbortRef.current === controller) {
        startAbortRef.current = null;
      }
      if (mountedRef.current) setStarting(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setError(null);
    try {
      await api.signOut();
      settingsAuthStore.dispatch({
        type: "set_auth_session",
        configured: true,
        authenticated: false,
        user: null,
      });
    } catch {
      setError(t("auth.signOutFailed", undefined, localeRef.current));
    } finally {
      if (mountedRef.current) setSigningOut(false);
    }
  };

  return (
    <ModalDialog
      id="auth-modal"
      title={t("auth.title", undefined, locale)}
      locale={locale}
      isTopmost={isTopmost}
      onClose={handleClose}
    >
      <p className="muted-text">{t("auth.subtitle", undefined, locale)}</p>

      {checking ? <p className="muted-text">{t("auth.checkingSession", undefined, locale)}</p> : null}

      {error ? (
        <div className="notice-box notice-error" role="alert" data-testid="auth-error">
          {error}
        </div>
      ) : null}

      {!checking && authStatus === "unconfigured" ? (
        <div className="notice-box" data-testid="auth-unconfigured">
          <strong>{t("auth.unconfiguredTitle", undefined, locale)}</strong>
          <p className="muted-text">{t("auth.unconfiguredDesc", undefined, locale)}</p>
          <p className="muted-text">{t("auth.inDevelopmentNotice", undefined, locale)}</p>
        </div>
      ) : null}

      {!checking && authStatus === "signed_in" && authUser ? (
        <div className="notice-box" data-testid="auth-signed-in">
          <p className="muted-text">{t("auth.signedInAs", { email: authUser.email }, locale)}</p>
          <button
            type="button"
            className="btn-secondary"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
          >
            {t("sidebar.signOut", undefined, locale)}
          </button>
        </div>
      ) : null}

      {!checking && (authStatus === "signed_out" || authStatus === "polling") ? (
        <div className="form-field">
          {polling ? (
            <div className="notice-box" data-testid="auth-polling">
              <strong>{t("auth.waitingGoogle", undefined, locale)}</strong>
              <p className="muted-text">{t("auth.completeInBrowser", undefined, locale)}</p>
              <div className="form-row-inline">
                {authUrl ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      if (isSafeAuthUrl(authUrl)) void openSafeExternal(authUrl);
                    }}
                  >
                    {t("auth.openBrowserAgain", undefined, locale)}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn-secondary"
                  data-testid="auth-cancel-polling"
                  onClick={() => {
                    stopPolling();
                  }}
                >
                  {t("auth.cancelWaiting", undefined, locale)}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="btn-primary"
              disabled={starting}
              data-testid="auth-google-start"
              onClick={() => void handleStartGoogle()}
            >
              {starting
                ? t("auth.openingBrowser", undefined, locale)
                : t("auth.signInWithGoogle", undefined, locale)}
            </button>
          )}
        </div>
      ) : null}

      <p className="muted-text">
        {t("auth.agreePrefix", undefined, locale)}
        <button
          type="button"
          className="btn-link"
          data-testid="auth-open-terms"
          onClick={() => uiStore.dispatch({ type: "push", modal: { type: "legal", tab: "terms" } })}
        >
          {t("header.termsOfService", undefined, locale)}
        </button>
        {t("auth.agreeMiddle", undefined, locale)}
        <button
          type="button"
          className="btn-link"
          data-testid="auth-open-privacy"
          onClick={() => uiStore.dispatch({ type: "push", modal: { type: "legal", tab: "privacy" } })}
        >
          {t("header.privacyPolicy", undefined, locale)}
        </button>
        {t("auth.agreeSuffix", undefined, locale)}
      </p>
    </ModalDialog>
  );
}
