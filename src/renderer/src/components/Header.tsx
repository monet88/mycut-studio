import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiClient } from "../api/client";
import { t, type Locale } from "../i18n";
import {
  getCatCutBridge,
  isSafeExternalUrl,
  markBootVerifiedOnce,
  openSafeExternal,
} from "../platform/bridge";
import { settingsAuthStore } from "../state/settings";
import { uiStore } from "../state/ui";
import {
  BellIcon,
  CatCutMarkIcon,
  CloseIcon,
  ExternalLinkIcon,
  GlobeIcon,
  HeartIcon,
  MaximizeIcon,
  MessageIcon,
  MinimizeIcon,
  RefreshIcon,
  RestoreIcon,
  SettingsIcon,
  UsersIcon,
} from "./icons";

interface NotificationEntry {
  id: string;
  title: string;
  body: string;
  date?: string;
}

interface CommunityLink {
  id: string;
  label: string;
  url: string;
}

type UpdateBannerState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "up_to_date" }
  | { kind: "offline" }
  | { kind: "available"; version: string; requiresFullInstaller: boolean }
  | { kind: "installing"; percent: number }
  | { kind: "ready" }
  | { kind: "error"; message: string };

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function parseNotification(raw: unknown, index: number, locale: Locale): NotificationEntry | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const id = String(rec.id ?? rec.key ?? `notif-${index}`).trim();
  const title = String(
    (locale === "vi" && (rec.titleVi || rec.title_vi)) || rec.title || rec.heading || "",
  ).trim();
  const body = String(
    (locale === "vi" && (rec.messageVi || rec.message_vi || rec.bodyVi)) ||
      rec.message ||
      rec.body ||
      rec.description ||
      "",
  ).trim();
  if (!title && !body) return null;
  const dateRaw = rec.date ?? rec.createdAt ?? rec.publishedAt;
  return {
    id,
    title: title || id,
    body,
    date: typeof dateRaw === "string" && dateRaw.trim() ? dateRaw.trim() : undefined,
  };
}

function parseCommunityLink(raw: unknown, index: number, locale: Locale): CommunityLink | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const url = String(rec.url ?? rec.href ?? rec.link ?? "").trim();
  const label = String(
    (locale === "vi" && (rec.labelVi || rec.label_vi || rec.titleVi)) ||
      rec.label ||
      rec.name ||
      rec.title ||
      url,
  ).trim();
  if (!label || !url) return null;
  return { id: String(rec.id ?? `community-${index}`), label, url };
}

function parseSemver(raw: string): [number, number, number] | null {
  const match = raw.trim().replace(/^v/i, "").match(/^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareSemver(a: string, b: string): number | null {
  const partsA = parseSemver(a);
  const partsB = parseSemver(b);
  if (!partsA || !partsB) return null;
  for (let i = 0; i < 3; i += 1) {
    const diff = (partsA[i] ?? 0) - (partsB[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export interface HeaderProps {
  api: ApiClient;
  locale: Locale;
  onVersionChange?: (version: string) => void;
}

export function Header({ api, locale, onVersionChange }: HeaderProps) {
  const [appVersion, setAppVersion] = useState<string>("");
  const [isMaximized, setIsMaximized] = useState<boolean>(false);
  const [activePopover, setActivePopover] = useState<"notifications" | "community" | null>(null);

  const [rawNotifications, setRawNotifications] = useState<unknown[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const [notifLoaded, setNotifLoaded] = useState(false);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);

  const [rawCommunity, setRawCommunity] = useState<unknown[]>([]);
  const [communityLoaded, setCommunityLoaded] = useState(false);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityError, setCommunityError] = useState<string | null>(null);

  const [langSaving, setLangSaving] = useState(false);
  const [langError, setLangError] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<UpdateBannerState>({ kind: "idle" });

  const headerActionsRef = useRef<HTMLDivElement | null>(null);
  const confirmedReadIdsRef = useRef<Set<string>>(new Set());
  const langSavingRef = useRef(false);
  const onVersionChangeRef = useRef(onVersionChange);
  onVersionChangeRef.current = onVersionChange;
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const loadNotifications = useCallback(
    async (signal?: AbortSignal) => {
      setNotifLoading(true);
      setNotifError(null);
      try {
        const res = await api.getNotifications(false, signal);
        if (signal?.aborted) return;
        const serverIds = res.readIds.map(String);
        for (const id of serverIds) confirmedReadIdsRef.current.add(id);
        setRawNotifications(res.items);
        setReadIds((curr) => {
          const next = new Set(curr);
          for (const id of serverIds) next.add(id);
          return next;
        });
        setNotifLoaded(true);
      } catch (err) {
        if (signal?.aborted) return;
        setNotifError(
          err instanceof Error && err.message
            ? err.message
            : t("header.notificationsLoadFailed", undefined, localeRef.current),
        );
      } finally {
        if (!signal?.aborted) setNotifLoading(false);
      }
    },
    [api],
  );

  const loadCommunity = useCallback(
    async (signal?: AbortSignal) => {
      setCommunityLoading(true);
      setCommunityError(null);
      try {
        const res = await api.getCommunity(false, signal);
        if (signal?.aborted) return;
        setRawCommunity(res.links);
        setCommunityLoaded(true);
      } catch (err) {
        if (signal?.aborted) return;
        setCommunityError(
          err instanceof Error && err.message
            ? err.message
            : t("header.communityLoadFailed", undefined, localeRef.current),
        );
      } finally {
        if (!signal?.aborted) setCommunityLoading(false);
      }
    },
    [api],
  );

  useEffect(() => {
    markBootVerifiedOnce();
    const bridge = getCatCutBridge();
    let cancelled = false;
    let hasMaximizedPush = false;

    if (typeof bridge?.getAppVersion === "function") {
      bridge
        .getAppVersion()
        .then((info) => {
          if (!cancelled && info?.currentVersion) {
            setAppVersion(info.currentVersion);
            onVersionChangeRef.current?.(info.currentVersion);
          }
        })
        .catch(() => {});
    }

    if (typeof bridge?.isMaximized === "function") {
      bridge
        .isMaximized()
        .then((maximized) => {
          if (!cancelled && !hasMaximizedPush) setIsMaximized(Boolean(maximized));
        })
        .catch(() => {});
    }

    const unsubscribeMax =
      typeof bridge?.onMaximizedChange === "function"
        ? bridge.onMaximizedChange((maximized) => {
            hasMaximizedPush = true;
            setIsMaximized(Boolean(maximized));
          })
        : undefined;

    const unsubscribeProgress =
      typeof bridge?.onUpdateProgress === "function"
        ? bridge.onUpdateProgress((progress) => {
            if (progress.status === "ready") {
              setUpdateState({ kind: "ready" });
            } else if (progress.status === "error") {
              setUpdateState({
                kind: "error",
                message: progress.message || t("header.updateOffline", undefined, localeRef.current),
              });
            } else {
              setUpdateState((prev) => ({
                kind: "installing",
                percent: Number.isFinite(progress.percent)
                  ? Math.max(0, Math.min(100, Math.round(progress.percent)))
                  : prev.kind === "installing"
                    ? prev.percent
                    : 0,
              }));
            }
          })
        : undefined;

    return () => {
      cancelled = true;
      if (typeof unsubscribeMax === "function") unsubscribeMax();
      if (typeof unsubscribeProgress === "function") unsubscribeProgress();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadNotifications(controller.signal);
    return () => controller.abort();
  }, [loadNotifications]);

  useEffect(() => {
    if (!activePopover) return;
    const onMouseDown = (event: MouseEvent) => {
      if (
        headerActionsRef.current &&
        event.target instanceof Node &&
        !headerActionsRef.current.contains(event.target)
      ) {
        setActivePopover(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.defaultPrevented) return;
      if (event.key === "Escape" && uiStore.getState().modals.length === 0) {
        event.preventDefault();
        event.stopImmediatePropagation();
        setActivePopover(null);
      }
    };
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [activePopover]);

  const notifications = rawNotifications
    .map((item, idx) => parseNotification(item, idx, locale))
    .filter((entry): entry is NotificationEntry => entry !== null);
  const unreadIds = notifications.filter((n) => !readIds.has(n.id)).map((n) => n.id);
  const communityLinks = rawCommunity
    .map((item, idx) => parseCommunityLink(item, idx, locale))
    .filter((entry): entry is CommunityLink => entry !== null);

  const handleMarkRead = async (ids: string[]) => {
    if (ids.length === 0) return;
    setNotifError(null);
    setReadIds((curr) => {
      const next = new Set(curr);
      for (const id of ids) next.add(id);
      return next;
    });
    try {
      const res = await api.markNotificationsRead({ ids });
      const confirmed = res.readIds.map(String);
      for (const id of confirmed) confirmedReadIdsRef.current.add(id);
      setReadIds((curr) => {
        const next = new Set(curr);
        for (const id of confirmed) next.add(id);
        return next;
      });
    } catch {
      setReadIds((curr) => {
        const next = new Set(curr);
        for (const id of ids) {
          if (!confirmedReadIdsRef.current.has(id)) {
            next.delete(id);
          }
        }
        return next;
      });
      setNotifError(t("header.notificationsMarkReadFailed", undefined, localeRef.current));
    }
  };

  const handleOpenCommunityLink = async (url: string) => {
    if (!isSafeExternalUrl(url)) {
      setCommunityError(t("errors.unsafeUrlBlocked", undefined, locale));
      return;
    }
    setCommunityError(null);
    await openSafeExternal(url);
  };

  const handleToggleNotifications = () => {
    const next = activePopover === "notifications" ? null : "notifications";
    setActivePopover(next);
    if (next === "notifications" && !notifLoaded && !notifLoading) {
      void loadNotifications();
    }
  };

  const handleToggleCommunity = () => {
    const next = activePopover === "community" ? null : "community";
    setActivePopover(next);
    if (next === "community" && !communityLoaded && !communityLoading) {
      void loadCommunity();
    }
  };

  const handleToggleLanguage = async () => {
    if (langSavingRef.current) return;
    const prevLang: Locale = locale;
    const nextLang: Locale = prevLang === "vi" ? "en" : "vi";
    langSavingRef.current = true;
    setLangError(null);
    setLangSaving(true);
    settingsAuthStore.dispatch({ type: "set_language", language: nextLang });
    try {
      await api.saveSettings({ language: nextLang });
    } catch {
      if (settingsAuthStore.getState().language === nextLang) {
        settingsAuthStore.dispatch({ type: "set_language", language: prevLang });
      }
      setLangError(t("header.languageSaveFailed", undefined, settingsAuthStore.getState().language));
    } finally {
      langSavingRef.current = false;
      setLangSaving(false);
    }
  };

  const handleCheckUpdates = async () => {
    setUpdateState({ kind: "checking" });
    const bridge = getCatCutBridge();
    if (typeof bridge?.checkForUpdates === "function") {
      try {
        const result = await bridge.checkForUpdates();
        if (result.hasUpdate && result.manifest) {
          setUpdateState({
            kind: "available",
            version: result.manifest.version,
            requiresFullInstaller: result.requiresFullInstaller,
          });
        } else if (result.manifest) {
          setUpdateState({ kind: "up_to_date" });
        } else {
          setUpdateState({ kind: "offline" });
        }
      } catch (err) {
        const message = err instanceof Error && err.message ? err.message : "";
        setUpdateState(message ? { kind: "error", message } : { kind: "offline" });
      }
      return;
    }

    try {
      const manifest = await api.getUpdateManifest();
      const manifestVersion = typeof manifest.version === "string" ? manifest.version.trim() : "";
      if (!manifestVersion) {
        setUpdateState({ kind: "offline" });
        return;
      }
      const cmp = compareSemver(manifestVersion, appVersion || "0.0.0");
      if (cmp === null) {
        setUpdateState({ kind: "offline" });
      } else if (cmp > 0) {
        setUpdateState({
          kind: "available",
          version: manifestVersion,
          requiresFullInstaller: manifest.type === "full",
        });
      } else {
        setUpdateState({ kind: "up_to_date" });
      }
    } catch {
      setUpdateState({ kind: "offline" });
    }
  };

  const handleStartUpdate = async () => {
    const bridge = getCatCutBridge();
    if (typeof bridge?.startHotUpdate !== "function") {
      setUpdateState({ kind: "offline" });
      return;
    }
    setUpdateState({ kind: "installing", percent: 0 });
    try {
      const result = await bridge.startHotUpdate();
      if (!result.success) {
        setUpdateState({
          kind: "error",
          message: result.error || t("header.updateOffline", undefined, localeRef.current),
        });
      } else {
        setUpdateState({ kind: "ready" });
      }
    } catch (err) {
      setUpdateState({
        kind: "error",
        message: err instanceof Error && err.message ? err.message : t("header.updateOffline", undefined, localeRef.current),
      });
    }
  };

  const handleRelaunch = () => {
    Promise.resolve(getCatCutBridge()?.relaunchApp?.()).catch(() => {});
  };

  const handleMinimize = () => {
    Promise.resolve(getCatCutBridge()?.minimize?.()).catch(() => {});
  };

  const handleMaximize = async () => {
    const bridge = getCatCutBridge();
    if (typeof bridge?.maximize !== "function") return;
    try {
      const next = await bridge.maximize();
      setIsMaximized(Boolean(next));
    } catch {
      // Ignore failed window IPC call.
    }
  };

  const handleClose = () => {
    Promise.resolve(getCatCutBridge()?.close?.()).catch(() => {});
  };

  const nextLangLabel = locale === "vi" ? t("header.langEn", undefined, locale) : t("header.langVi", undefined, locale);

  return (
    <>
      <header className="dash-header">
        <div className="dash-header-brand">
          <span className="dash-logo">
            <CatCutMarkIcon width={17} height={17} />
            <span>CatCut</span>
          </span>
          {appVersion ? (
            <span className="dash-version-badge" data-testid="app-version">
              {`v${appVersion}`}
            </span>
          ) : null}
        </div>

        <div className="dash-header-actions" ref={headerActionsRef}>
          <div className="dash-popover-anchor">
            <button
              type="button"
              className="dash-icon-btn"
              aria-label={
                unreadIds.length > 0
                  ? t("header.notificationsUnreadAria", { count: unreadIds.length }, locale)
                  : t("header.notifications", undefined, locale)
              }
              aria-expanded={activePopover === "notifications"}
              aria-controls="notifications-popover"
              title={t("header.notifications", undefined, locale)}
              data-testid="notifications-toggle"
              onClick={handleToggleNotifications}
            >
              <BellIcon />
              {unreadIds.length > 0 ? <span className="dash-badge-dot">{unreadIds.length}</span> : null}
            </button>
            {activePopover === "notifications" ? (
              <div id="notifications-popover" className="dash-popover" data-testid="notifications-popover">
                <div className="dash-popover-header">
                  <h3 className="dash-popover-title">{t("header.notifications", undefined, locale)}</h3>
                  {unreadIds.length > 0 ? (
                    <button
                      type="button"
                      className="btn-link"
                      data-testid="notifications-mark-all"
                      onClick={() => void handleMarkRead(unreadIds)}
                    >
                      {t("common.markAllRead", undefined, locale)}
                    </button>
                  ) : null}
                </div>
                <div className="dash-popover-body">
                  {notifLoading ? (
                    <p className="muted-text">{t("common.loading", undefined, locale)}</p>
                  ) : null}
                  {notifError ? (
                    <div className="notice-box notice-error">
                      <p className="muted-text">{notifError}</p>
                      <button type="button" className="btn-link" onClick={() => void loadNotifications()}>
                        {t("common.retry", undefined, locale)}
                      </button>
                    </div>
                  ) : null}
                  {!notifLoading && !notifError && notifications.length === 0 ? (
                    <p className="muted-text">{t("header.noNotifications", undefined, locale)}</p>
                  ) : null}
                  {notifications.map((item) => {
                    const isUnread = !readIds.has(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`dash-popover-item${isUnread ? " dash-popover-item-unread" : ""}`}
                        data-testid={`notification-item-${item.id}`}
                        onClick={() => {
                          if (isUnread) void handleMarkRead([item.id]);
                        }}
                      >
                        <span className="dash-popover-item-title">{item.title}</span>
                        {item.body ? <span className="dash-popover-item-desc">{item.body}</span> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          <div className="dash-popover-anchor">
            <button
              type="button"
              className="dash-icon-btn"
              aria-label={t("header.community", undefined, locale)}
              aria-expanded={activePopover === "community"}
              aria-controls="community-popover"
              title={t("header.community", undefined, locale)}
              data-testid="community-toggle"
              onClick={handleToggleCommunity}
            >
              <UsersIcon />
            </button>
            {activePopover === "community" ? (
              <div id="community-popover" className="dash-popover" data-testid="community-popover">
                <div className="dash-popover-header">
                  <h3 className="dash-popover-title">{t("header.joinCommunity", undefined, locale)}</h3>
                </div>
                <div className="dash-popover-body">
                  {communityLoading ? (
                    <p className="muted-text">{t("common.loading", undefined, locale)}</p>
                  ) : null}
                  {communityError ? (
                    <div className="notice-box notice-error" data-testid="community-error">
                      <p className="muted-text">{communityError}</p>
                      <button type="button" className="btn-link" onClick={() => void loadCommunity()}>
                        {t("common.retry", undefined, locale)}
                      </button>
                    </div>
                  ) : null}
                  {!communityLoading && !communityError && communityLinks.length === 0 ? (
                    <p className="muted-text">{t("header.communityEmpty", undefined, locale)}</p>
                  ) : null}
                  {communityLinks.map((link) => (
                    <button
                      key={link.id}
                      type="button"
                      className="dash-popover-link"
                      data-testid={`community-link-${link.id}`}
                      onClick={() => void handleOpenCommunityLink(link.url)}
                    >
                      <span>{link.label}</span>
                      <ExternalLinkIcon />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            className="dash-icon-btn"
            aria-label={t("header.support", undefined, locale)}
            title={t("header.support", undefined, locale)}
            data-testid="support-button"
            onClick={() => {
              setActivePopover(null);
              uiStore.dispatch({ type: "push", modal: { type: "support" } });
            }}
          >
            <HeartIcon />
          </button>

          <button
            type="button"
            className="dash-icon-btn"
            aria-label={t("header.feedback", undefined, locale)}
            title={t("header.sendFeedback", undefined, locale)}
            data-testid="feedback-button"
            onClick={() => {
              setActivePopover(null);
              uiStore.dispatch({ type: "push", modal: { type: "feedback" } });
            }}
          >
            <MessageIcon />
            <span className="sr-only">{t("header.feedback", undefined, locale)}</span>
          </button>

          <button
            type="button"
            className="dash-icon-btn"
            aria-label={t("header.checkUpdates", undefined, locale)}
            title={t("header.checkUpdates", undefined, locale)}
            data-testid="check-updates-button"
            disabled={updateState.kind === "checking" || updateState.kind === "installing"}
            onClick={() => void handleCheckUpdates()}
          >
            <RefreshIcon />
          </button>

          <button
            type="button"
            className="dash-chip-btn"
            aria-label={t("header.switchLanguageAria", { lang: nextLangLabel }, locale)}
            title={t("header.languageLabel", undefined, locale)}
            data-testid="language-toggle"
            disabled={langSaving}
            onClick={() => void handleToggleLanguage()}
          >
            <GlobeIcon />
            <span>{locale === "vi" ? t("header.langVi", undefined, locale) : t("header.langEn", undefined, locale)}</span>
          </button>

          <button
            type="button"
            className="dash-chip-btn"
            title={t("header.settings", undefined, locale)}
            data-testid="settings-button"
            onClick={() => {
              setActivePopover(null);
              uiStore.dispatch({ type: "push", modal: { type: "settings" } });
            }}
          >
            <SettingsIcon />
            <span>{t("header.settings", undefined, locale)}</span>
          </button>

          <div className="dash-window-controls">
            <button
              type="button"
              className="dash-win-btn"
              aria-label={t("header.minimize", undefined, locale)}
              data-testid="win-minimize"
              onClick={handleMinimize}
            >
              <MinimizeIcon />
            </button>
            <button
              type="button"
              className="dash-win-btn"
              aria-label={
                isMaximized
                  ? t("header.restore", undefined, locale)
                  : t("header.maximize", undefined, locale)
              }
              data-testid="win-maximize"
              onClick={() => void handleMaximize()}
            >
              {isMaximized ? <RestoreIcon /> : <MaximizeIcon />}
            </button>
            <button
              type="button"
              className="dash-win-btn dash-win-btn-close"
              aria-label={t("header.close", undefined, locale)}
              data-testid="win-close"
              onClick={handleClose}
            >
              <CloseIcon />
            </button>
          </div>
        </div>
      </header>

      {langError ? (
        <div className="dash-update-banner dash-update-banner-error" role="alert" data-testid="language-error-banner">
          <span>{langError}</span>
          <button
            type="button"
            className="dash-icon-btn"
            aria-label={t("header.updateBannerDismiss", undefined, locale)}
            onClick={() => setLangError(null)}
          >
            <CloseIcon />
          </button>
        </div>
      ) : null}

      {updateState.kind !== "idle" ? (
        <div
          className={`dash-update-banner${updateState.kind === "error" ? " dash-update-banner-error" : ""}`}
          role="status"
          data-testid="update-banner"
        >
          <span>
            {updateState.kind === "checking" && t("header.checkingUpdates", undefined, locale)}
            {updateState.kind === "up_to_date" && t("header.upToDate", undefined, locale)}
            {updateState.kind === "offline" && t("header.updateOffline", undefined, locale)}
            {updateState.kind === "error" &&
              t("header.updateError", { message: updateState.message }, locale)}
            {updateState.kind === "available" &&
              (updateState.requiresFullInstaller
                ? t("header.updateRequiresInstaller", { version: updateState.version }, locale)
                : t("header.updateAvailableVersion", { version: updateState.version }, locale))}
            {updateState.kind === "installing" &&
              t("header.updateProgress", { percent: updateState.percent }, locale)}
            {updateState.kind === "ready" && t("header.updateReady", undefined, locale)}
          </span>
          <div className="dash-update-banner-actions">
            {updateState.kind === "available" && typeof getCatCutBridge()?.startHotUpdate === "function" ? (
              <button
                type="button"
                className="btn-secondary"
                data-testid="update-install-button"
                onClick={() => void handleStartUpdate()}
              >
                {t("header.updateInstall", undefined, locale)}
              </button>
            ) : null}
            {updateState.kind === "ready" ? (
              <button
                type="button"
                className="btn-secondary"
                data-testid="update-relaunch-button"
                onClick={handleRelaunch}
              >
                {t("header.restartToUpdate", undefined, locale)}
              </button>
            ) : null}
            <button
              type="button"
              className="dash-icon-btn"
              aria-label={t("header.updateBannerDismiss", undefined, locale)}
              data-testid="update-banner-dismiss"
              onClick={() => setUpdateState({ kind: "idle" })}
            >
              <CloseIcon />
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
