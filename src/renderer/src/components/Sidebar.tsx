import { useEffect, useRef, useState } from "react";
import type { ApiClient } from "../api/client";
import type { R2PromoResponse } from "../../../shared/contracts/http/schemas";
import { t, type Locale } from "../i18n";
import {
  isSafeExternalUrl,
  isSafeHttpsUrl,
  isSafeLocalImageUrl,
  openSafeExternal,
} from "../platform/bridge";
import { settingsAuthStore } from "../state/settings";
import { uiStore } from "../state/ui";
import {
  HomeIcon,
  LogOutIcon,
  MicIcon,
  SearchFilmIcon,
  UserIcon,
  WaveformIcon,
} from "./icons";

function resolveGreetingKey(hour: number) {
  if (hour >= 5 && hour < 12) return "sidebar.goodMorning" as const;
  if (hour >= 12 && hour < 18) return "sidebar.goodAfternoon" as const;
  return "sidebar.goodEvening" as const;
}

export interface SidebarProps {
  api: ApiClient;
  locale: Locale;
  onNavigateLegacy: () => void;
}

export function Sidebar({ api, locale, onNavigateLegacy }: SidebarProps) {
  const authStatus = settingsAuthStore.useStore((s) => s.authStatus);
  const authUser = settingsAuthStore.useStore((s) => s.authUser);
  const authError = settingsAuthStore.useStore((s) => s.authError);
  const activeTab = uiStore.useStore((s) => s.activeTab);

  const [hour, setHour] = useState(() => new Date().getHours());
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [promo, setPromo] = useState<R2PromoResponse | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  useEffect(() => {
    const interval = window.setInterval(() => {
      const next = new Date().getHours();
      setHour((prev) => (prev === next ? prev : next));
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    setAvatarFailed(false);
  }, [authUser?.avatarUrl]);

  useEffect(() => {
    const controller = new AbortController();
    api
      .getAuthSession(controller.signal)
      .then((session) => {
        if (controller.signal.aborted) return;
        if (settingsAuthStore.getState().authStatus !== "loading") return;
        settingsAuthStore.dispatch({
          type: "set_auth_session",
          configured: session.configured,
          authenticated: session.authenticated,
          user: session.user,
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        if (settingsAuthStore.getState().authStatus !== "loading") return;
        settingsAuthStore.dispatch({ type: "set_auth_status", status: "signed_out" });
      });

    api
      .getPromo(false, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        if (res.enabled && (res.title || res.imageUrl)) {
          setPromo(res);
        } else {
          setPromo(null);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setPromo(null);
      });

    return () => {
      controller.abort();
    };
  }, [api]);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await api.signOut();
      settingsAuthStore.dispatch({
        type: "set_auth_session",
        configured: true,
        authenticated: false,
        user: null,
      });
    } catch {
      settingsAuthStore.dispatch({
        type: "set_auth_status",
        status: "signed_in",
        error: t("auth.signOutFailed", undefined, localeRef.current),
      });
    } finally {
      setSigningOut(false);
    }
  };

  const canRenderAvatar =
    authStatus === "signed_in" &&
    Boolean(authUser?.avatarUrl) &&
    !avatarFailed &&
    isSafeHttpsUrl(authUser?.avatarUrl);
  const avatarInitial = authUser?.fullName?.trim().charAt(0).toUpperCase() ?? "";

  const promoImageUrl = promo?.imageUrl?.trim() ?? "";
  // ADR 0009: allow external promo images only from live R2 responses, never stale cache/local JSON.
  const canRenderPromoImage =
    Boolean(promoImageUrl) &&
    (isSafeLocalImageUrl(promoImageUrl) ||
      (promo?.source === "r2" && isSafeHttpsUrl(promoImageUrl)));

  return (
    <aside className="dash-sidebar" aria-label={t("sidebar.navigationAria", undefined, locale)}>
      <p className="dash-greeting" data-testid="sidebar-greeting">
        {t(resolveGreetingKey(hour), undefined, locale)}
      </p>

      <div className="dash-auth-card" data-testid="sidebar-auth-card">
        {authStatus === "signed_in" && authUser ? (
          <>
            <div className="dash-auth-row">
              {canRenderAvatar ? (
                <img
                  src={authUser.avatarUrl}
                  alt={t("auth.avatarAlt", undefined, locale)}
                  referrerPolicy="no-referrer"
                  className="dash-avatar"
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <span className="dash-avatar" aria-hidden="true">
                  {avatarInitial || <UserIcon />}
                </span>
              )}
              <div className="dash-auth-meta">
                <span className="dash-auth-name">{authUser.fullName}</span>
                <span className="dash-auth-sub">{authUser.email}</span>
              </div>
            </div>
            {authError ? <p className="muted-text">{authError}</p> : null}
            <button
              type="button"
              className="btn-secondary"
              disabled={signingOut}
              data-testid="sidebar-signout-button"
              onClick={() => void handleSignOut()}
            >
              <LogOutIcon />
              <span>{t("sidebar.signOut", undefined, locale)}</span>
            </button>
          </>
        ) : (
          <>
            <div className="dash-auth-row">
              <span className="dash-avatar" aria-hidden="true">
                <UserIcon />
              </span>
              <div className="dash-auth-meta">
                <span className="dash-auth-name">
                  {authStatus === "loading" && t("sidebar.accountLoading", undefined, locale)}
                  {authStatus === "unconfigured" && t("common.inDevelopment", undefined, locale)}
                  {(authStatus === "signed_out" || authStatus === "polling") &&
                    t("sidebar.signIn", undefined, locale)}
                </span>
                <span className="dash-auth-sub">
                  {authStatus === "unconfigured"
                    ? t("sidebar.accountUnconfigured", undefined, locale)
                    : t("sidebar.signedOutHint", undefined, locale)}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="btn-secondary"
              data-testid="sidebar-signin-button"
              onClick={() => uiStore.dispatch({ type: "push", modal: { type: "auth_login" } })}
            >
              <span>{t("sidebar.signIn", undefined, locale)}</span>
            </button>
          </>
        )}
      </div>

      <nav className="dash-nav-group">
        <p className="dash-nav-heading">{t("sidebar.videoEditing", undefined, locale)}</p>
        <button
          type="button"
          className={activeTab === "video_home" ? "dash-nav-item dash-nav-item-active" : "dash-nav-item"}
          aria-current={activeTab === "video_home" ? "page" : undefined}
          data-testid="nav-video-home"
          onClick={() => uiStore.dispatch({ type: "set_active_tab", tab: "video_home" })}
        >
          <span className="dash-nav-item-main">
            <HomeIcon />
            <span>{t("sidebar.home", undefined, locale)}</span>
          </span>
        </button>
      </nav>

      <nav className="dash-nav-group">
        <p className="dash-nav-heading">{t("sidebar.voiceStudio", undefined, locale)}</p>
        <button
          type="button"
          className={activeTab === "tts" ? "dash-nav-item dash-nav-item-active" : "dash-nav-item"}
          aria-current={activeTab === "tts" ? "page" : undefined}
          data-testid="nav-tts"
          onClick={onNavigateLegacy}
        >
          <span className="dash-nav-item-main">
            <MicIcon />
            <span>{t("sidebar.textToSpeech", undefined, locale)}</span>
          </span>
          <span className="dash-legacy-pill">{t("sidebar.legacyBadge", undefined, locale)}</span>
        </button>
        <button
          type="button"
          className={activeTab === "clone_voices" ? "dash-nav-item dash-nav-item-active" : "dash-nav-item"}
          aria-current={activeTab === "clone_voices" ? "page" : undefined}
          data-testid="nav-clone-voices"
          onClick={onNavigateLegacy}
        >
          <span className="dash-nav-item-main">
            <WaveformIcon />
            <span>{t("sidebar.voiceClone", undefined, locale)}</span>
          </span>
          <span className="dash-legacy-pill">{t("sidebar.legacyBadge", undefined, locale)}</span>
        </button>
      </nav>

      <nav className="dash-nav-group">
        <p className="dash-nav-heading">{t("sidebar.otherTools", undefined, locale)}</p>
        <button
          type="button"
          className={activeTab === "footage_finder" ? "dash-nav-item dash-nav-item-active" : "dash-nav-item"}
          aria-current={activeTab === "footage_finder" ? "page" : undefined}
          data-testid="nav-footage-finder"
          onClick={onNavigateLegacy}
        >
          <span className="dash-nav-item-main">
            <SearchFilmIcon />
            <span>{t("sidebar.footageFinder", undefined, locale)}</span>
          </span>
          <span className="dash-legacy-pill">{t("sidebar.legacyBadge", undefined, locale)}</span>
        </button>
      </nav>

      {promo ? (
        <button
          type="button"
          className="dash-promo-card"
          data-testid="sidebar-promo-banner"
          onClick={() => {
            if (isSafeExternalUrl(promo.linkUrl)) {
              void openSafeExternal(promo.linkUrl);
            }
          }}
        >
          <span className="dash-promo-badge">
            {promo.badge || t("sidebar.promoBadgeDefault", undefined, locale)}
          </span>
          {canRenderPromoImage ? (
            <img
              src={promoImageUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="dash-promo-image"
            />
          ) : null}
          {promo.title ? <span className="dash-promo-title">{promo.title}</span> : null}
          {promo.subtitle ? <span className="dash-promo-sub">{promo.subtitle}</span> : null}
        </button>
      ) : null}
    </aside>
  );
}
