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
import { uiStore } from "../state/ui";
import {
  HomeIcon,
  MicIcon,
  SearchFilmIcon,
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
}

export function Sidebar({ api, locale }: SidebarProps) {
  const activeTab = uiStore.useStore((s) => s.activeTab);

  const [hour, setHour] = useState(() => new Date().getHours());
  const [promo, setPromo] = useState<R2PromoResponse | null>(null);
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
    const controller = new AbortController();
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
          onClick={() => uiStore.dispatch({ type: "set_active_tab", tab: "tts" })}
        >
          <span className="dash-nav-item-main">
            <MicIcon />
            <span>{t("sidebar.textToSpeech", undefined, locale)}</span>
          </span>
        </button>
        <button
          type="button"
          className={activeTab === "clone_voices" ? "dash-nav-item dash-nav-item-active" : "dash-nav-item"}
          aria-current={activeTab === "clone_voices" ? "page" : undefined}
          data-testid="nav-clone-voices"
          onClick={() => uiStore.dispatch({ type: "set_active_tab", tab: "clone_voices" })}
        >
          <span className="dash-nav-item-main">
            <WaveformIcon />
            <span>{t("sidebar.voiceClone", undefined, locale)}</span>
          </span>
        </button>
      </nav>

      <nav className="dash-nav-group">
        <p className="dash-nav-heading">{t("sidebar.otherTools", undefined, locale)}</p>
        <button
          type="button"
          className={activeTab === "footage_finder" ? "dash-nav-item dash-nav-item-active" : "dash-nav-item"}
          aria-current={activeTab === "footage_finder" ? "page" : undefined}
          data-testid="nav-footage-finder"
          onClick={() => uiStore.dispatch({ type: "set_active_tab", tab: "footage_finder" })}
        >
          <span className="dash-nav-item-main">
            <SearchFilmIcon />
            <span>{t("sidebar.footageFinder", undefined, locale)}</span>
          </span>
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
