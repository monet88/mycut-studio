import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Settings, TtsSettings } from "../../../../shared/contracts/domain/settings";
import type {
  DiagnosticInfoResponse,
  SystemCacheInfoResponse,
} from "../../../../shared/contracts/http/schemas";
import type { AppCacheInfo } from "../../../../shared/contracts/ipc/schemas";
import { apiClient, type ApiClient } from "../../api/client";
import { clearWaveformCache } from "../editor/timeline/mediaCacheHooks";
import {
  CpuIcon,
  FolderIcon,
  FolderOpenIcon,
  GlobeIcon,
  HardDriveIcon,
  MicIcon,
  RotateCcwIcon,
  SearchFilmIcon,
  TrashIcon,
  WrenchIcon,
} from "../../components/icons";
import { ModalDialog } from "../../components/ModalDialog";
import { resolveLocale, t, type Locale } from "../../i18n";
import { getCatCutBridge } from "../../platform/bridge";
import { projectsStore } from "../../state/projects";
import { settingsAuthStore } from "../../state/settings";
import { VoiceModelsTab } from "./VoiceModelsTab";
import "./settings.css";

export type SettingsSection =
  | "general"
  | "draft"
  | "ai"
  | "performance"
  | "cache"
  | "voice_draft"
  | "voice"
  | "footage_finder";

const VALID_SECTIONS: readonly SettingsSection[] = [
  "general",
  "draft",
  "ai",
  "performance",
  "cache",
  "voice_draft",
  "voice",
  "footage_finder",
];

const CACHE_DAYS_OPTIONS = [7, 15, 30, 60, 90] as const;

function parseSection(raw?: string): SettingsSection {
  return VALID_SECTIONS.includes(raw as SettingsSection) ? (raw as SettingsSection) : "general";
}

function clampImageDuration(raw: unknown): number {
  if (typeof raw === "string" && raw.trim() === "") return 5;
  const num = Number(raw);
  return Number.isFinite(num) ? Math.max(0.5, Math.min(30, Number.parseFloat(num.toFixed(1)))) : 5;
}

function normalizeFrameRate(raw: unknown): 30 | 60 {
  return Number(raw) === 60 ? 60 : 30;
}

function normalizeCacheDays(raw: unknown): number {
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : 30;
}

interface SettingsFormState {
  language: Locale;
  telemetryEnabled: boolean;
  draftsDir: string;
  downloadDir: string;
  defaultFrameRate: 30 | 60;
  defaultImageDuration: string;
  isProxyEnabled: boolean;
  cachePolicy: "never" | "days";
  cacheDays: number;
  audioDraftsDir: string;
  footageDraftsDir: string;
  footageExportDir: string;
  r2PublicDomain: string;
}

function formFromSettings(raw: Settings, fallbackLocale: Locale): SettingsFormState {
  return {
    language: resolveLocale(raw.language, fallbackLocale),
    telemetryEnabled: raw.telemetryEnabled === true,
    draftsDir: typeof raw.draftsDir === "string" ? raw.draftsDir : "",
    downloadDir: typeof raw.downloadDir === "string" ? raw.downloadDir : "",
    defaultFrameRate: normalizeFrameRate(raw.defaultFrameRate),
    defaultImageDuration: String(clampImageDuration(raw.defaultImageDuration)),
    isProxyEnabled: raw.isProxyEnabled !== undefined ? Boolean(raw.isProxyEnabled) : true,
    cachePolicy: raw.cachePolicy === "days" ? "days" : "never",
    cacheDays: normalizeCacheDays(raw.cacheDays),
    audioDraftsDir: typeof raw.audioDraftsDir === "string" ? raw.audioDraftsDir : "",
    footageDraftsDir: typeof raw.footageDraftsDir === "string" ? raw.footageDraftsDir : "",
    footageExportDir: typeof raw.footageExportDir === "string" ? raw.footageExportDir : "",
    r2PublicDomain: typeof raw.r2PublicDomain === "string" ? raw.r2PublicDomain : "",
  };
}

export interface SettingsModalProps {
  api?: ApiClient;
  locale: Locale;
  initialSection?: string;
  isTopmost?: boolean;
  onClose: () => void;
  onCacheCleared?: () => void;
}

export function SettingsModal({
  api = apiClient,
  locale,
  initialSection,
  isTopmost = true,
  onClose,
  onCacheCleared,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsSection>(() => parseSection(initialSection));
  const [voiceVisited, setVoiceVisited] = useState(() => parseSection(initialSection) === "voice");
  const [form, setForm] = useState<SettingsFormState>(() => formFromSettings({}, locale));
  const [ttsSettings, setTtsSettings] = useState<TtsSettings | undefined>(undefined);
  const [resolvedAutoDevice, setResolvedAutoDevice] = useState<string>("");
  const [audioCount, setAudioCount] = useState<number>(0);
  const [footageCount, setFootageCount] = useState<number>(0);
  const storeProjectCount = projectsStore.useStore((s) => s.projects.length);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<"reset" | "clear_cache" | null>(null);

  const [diagnostics, setDiagnostics] = useState<DiagnosticInfoResponse | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagError, setDiagError] = useState(false);

  const [cacheInfo, setCacheInfo] = useState<SystemCacheInfoResponse | null>(null);
  const [appCacheInfo, setAppCacheInfo] = useState<AppCacheInfo | null>(null);
  const [cacheLoading, setCacheLoading] = useState(false);
  const [cacheError, setCacheError] = useState<string | null>(null);
  const [clearingProjectId, setClearingProjectId] = useState<string | null>(null);

  const busyRef = useRef(false);
  const voiceBusyRef = useRef(false);
  const loadingRef = useRef(true);
  loadingRef.current = loading;
  const mountedRef = useRef(true);
  const diagLoadedRef = useRef(false);
  const cacheLoadedRef = useRef(false);
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const isAnyBusy = busy || voiceBusy;

  const handleVoiceBusyChange = useCallback((nextBusy: boolean) => {
    voiceBusyRef.current = nextBusy;
    if (mountedRef.current) setVoiceBusy(nextBusy);
  }, []);

  useEffect(() => {
    if (initialSection) {
      const next = parseSection(initialSection);
      setActiveTab(next);
      if (next === "voice") setVoiceVisited(true);
    }
  }, [initialSection]);

  useEffect(() => {
    mountedRef.current = true;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    api
      .getSettings(controller.signal)
      .then((res) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        setForm(formFromSettings(res, localeRef.current));
        setTtsSettings(res.ttsSettings);
        if (typeof res.resolvedAutoDevice === "string") setResolvedAutoDevice(res.resolvedAutoDevice);
        if (typeof res.audioCount === "number") setAudioCount(res.audioCount);
        if (typeof res.footageProjectCount === "number") setFootageCount(res.footageProjectCount);
      })
      .catch((err) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        setError(
          err instanceof Error && err.message
            ? err.message
            : t("settings.loadFailed", undefined, localeRef.current),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted && mountedRef.current) setLoading(false);
      });

    return () => {
      mountedRef.current = false;
      controller.abort();
    };
  }, [api]);

  const loadCacheInfo = useCallback(
    async (signal?: AbortSignal): Promise<boolean> => {
      setCacheLoading(true);
      setCacheError(null);
      let completed = false;
      try {
        const res = await api.getSystemCacheInfo(signal);
        if (!signal?.aborted && mountedRef.current) {
          setCacheInfo(res);
          completed = true;
        }
      } catch (err) {
        if (!signal?.aborted && mountedRef.current) {
          setCacheError(
            err instanceof Error && err.message
              ? err.message
              : t("settings.cacheLoadFailed", undefined, localeRef.current),
          );
          completed = true;
        }
      } finally {
        if (!signal?.aborted && mountedRef.current) setCacheLoading(false);
      }

      if (signal?.aborted) return false;
      const bridge = getCatCutBridge();
      if (typeof bridge?.getAppCacheInfo === "function") {
        try {
          const info = await bridge.getAppCacheInfo();
          if (!signal?.aborted && mountedRef.current) setAppCacheInfo(info);
        } catch {
          // Ignore unavailable session cache info in non-desktop environments.
        }
      }
      return completed;
    },
    [api],
  );

  useEffect(() => {
    if (activeTab !== "performance" || diagLoadedRef.current) return;
    const controller = new AbortController();
    setDiagLoading(true);
    setDiagError(false);

    api
      .getDiagnosticInfo(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted && mountedRef.current) {
          setDiagnostics(res);
          diagLoadedRef.current = true;
        }
      })
      .catch(() => {
        if (!controller.signal.aborted && mountedRef.current) {
          setDiagError(true);
          diagLoadedRef.current = true;
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && mountedRef.current) setDiagLoading(false);
      });

    return () => {
      controller.abort();
      setDiagLoading(false);
    };
  }, [activeTab, api]);

  useEffect(() => {
    if (activeTab !== "cache" || cacheLoadedRef.current) return;
    const controller = new AbortController();
    void loadCacheInfo(controller.signal).then((completed) => {
      if (completed && !controller.signal.aborted && mountedRef.current) {
        cacheLoadedRef.current = true;
      }
    });
    return () => {
      controller.abort();
      setCacheLoading(false);
    };
  }, [activeTab, loadCacheInfo]);

  const safeClose = useCallback(() => {
    if (busyRef.current || voiceBusyRef.current) return;
    if (confirmAction) {
      setConfirmAction(null);
      return;
    }
    onClose();
  }, [confirmAction, onClose]);

  const handlePickFolder = async (
    field: "draftsDir" | "downloadDir" | "audioDraftsDir" | "footageDraftsDir" | "footageExportDir",
    titleKey:
      | "settings.changeLocation"
      | "settings.changeAudioDraftsFolder"
      | "settings.changeFootageDraftsFolder"
      | "settings.changeFootageExportFolder",
  ) => {
    if (busyRef.current || voiceBusyRef.current || loadingRef.current) return;
    const bridge = getCatCutBridge();
    if (typeof bridge?.openFolderDialog !== "function") {
      setError(t("settings.browseUnavailable", undefined, locale));
      return;
    }
    setError(null);
    try {
      const picked = await bridge.openFolderDialog({
        title: t(titleKey, undefined, locale),
        defaultPath: form[field] || undefined,
      });
      if (picked && mountedRef.current) {
        setForm((prev) => ({ ...prev, [field]: picked }));
      }
    } catch {
      if (mountedRef.current) {
        setError(t("settings.browseUnavailable", undefined, locale));
      }
    }
  };

  const handleSave = async () => {
    if (busyRef.current || voiceBusyRef.current || loadingRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setFeedback(null);

    const payload = {
      language: form.language,
      telemetryEnabled: form.telemetryEnabled,
      draftsDir: form.draftsDir,
      downloadDir: form.downloadDir,
      defaultFrameRate: normalizeFrameRate(form.defaultFrameRate),
      defaultImageDuration: clampImageDuration(form.defaultImageDuration),
      isProxyEnabled: form.isProxyEnabled,
      cachePolicy: form.cachePolicy,
      cacheDays: normalizeCacheDays(form.cacheDays),
      audioDraftsDir: form.audioDraftsDir,
      footageDraftsDir: form.footageDraftsDir,
      footageExportDir: form.footageExportDir,
      r2PublicDomain: form.r2PublicDomain.trim().replace(/\/+$/, ""),
    };

    try {
      // Omit apiKey, aiKeys, voiceAiKeys, ttsSettings, and proxyResolution so server values stay intact.
      const res = await api.saveSettings(payload);
      if (!mountedRef.current) return;
      const hydrated = formFromSettings(res.settings, payload.language);
      setForm(hydrated);
      settingsAuthStore.dispatch({
        type: "hydrate_prefs",
        prefs: {
          language: hydrated.language,
          defaultFrameRate: hydrated.defaultFrameRate,
          defaultImageDuration: Number(hydrated.defaultImageDuration),
        },
      });
      setFeedback(t("settings.saved", undefined, hydrated.language));
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error && err.message
            ? err.message
            : t("settings.saveFailed", undefined, localeRef.current),
        );
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  };

  const handleResetConfirm = async () => {
    if (busyRef.current || voiceBusyRef.current || loadingRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setFeedback(null);

    try {
      const res = await api.resetSettings();
      if (!mountedRef.current) return;
      // Backend POST /api/settings/reset returns { success, config }, not { success, settings }.
      const nextForm = formFromSettings(res.config, localeRef.current);
      setForm(nextForm);
      setTtsSettings(res.config.ttsSettings);
      if (typeof res.config.resolvedAutoDevice === "string") {
        setResolvedAutoDevice(res.config.resolvedAutoDevice);
      }
      if (typeof res.config.audioCount === "number") setAudioCount(res.config.audioCount);
      if (typeof res.config.footageProjectCount === "number") {
        setFootageCount(res.config.footageProjectCount);
      }
      settingsAuthStore.dispatch({
        type: "hydrate_prefs",
        prefs: {
          language: nextForm.language,
          defaultFrameRate: nextForm.defaultFrameRate,
          defaultImageDuration: Number(nextForm.defaultImageDuration),
        },
      });
      setConfirmAction(null);
      setFeedback(t("settings.resetDefaultsDone", undefined, nextForm.language));
    } catch (err) {
      if (mountedRef.current) {
        setConfirmAction(null);
        setError(
          err instanceof Error && err.message
            ? err.message
            : t("settings.resetDefaultsFailed", undefined, localeRef.current),
        );
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  };

  const handleClearProjectCache = async (projectId: string) => {
    if (busyRef.current || voiceBusyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setClearingProjectId(projectId);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.clearProjectCache(projectId);
      clearWaveformCache(projectId);
      if (!mountedRef.current) return;
      onCacheCleared?.();
      setFeedback(t("settings.cacheCleared", { size: res.freedFormatted }, localeRef.current));
      await loadCacheInfo();
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error && err.message
            ? err.message
            : t("settings.cacheClearFailed", undefined, localeRef.current),
        );
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
        setClearingProjectId(null);
      }
    }
  };

  const runCombinedCacheClear = async (
    httpClear: () => Promise<{ freedFormatted: string }>,
    closeConfirm: boolean,
  ) => {
    if (busyRef.current || voiceBusyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const bridge = getCatCutBridge();
      const hasBridgeClear = typeof bridge?.clearAppCache === "function";
      const [bridgeResult, httpResult] = await Promise.allSettled([
        bridge && typeof bridge.clearAppCache === "function"
          ? bridge.clearAppCache()
          : Promise.resolve(null),
        httpClear(),
      ]);
      if (!mountedRef.current) return;
      if (closeConfirm) setConfirmAction(null);
      const failures: string[] = [];
      if (bridgeResult.status === "rejected") {
        failures.push(
          bridgeResult.reason instanceof Error && bridgeResult.reason.message
            ? bridgeResult.reason.message
            : t("settings.cacheClearFailed", undefined, localeRef.current),
        );
      }
      if (httpResult.status === "rejected") {
        failures.push(
          httpResult.reason instanceof Error && httpResult.reason.message
            ? httpResult.reason.message
            : t("settings.cacheClearFailed", undefined, localeRef.current),
        );
      }
      if (
        (hasBridgeClear && bridgeResult.status === "fulfilled") ||
        httpResult.status === "fulfilled"
      ) {
        onCacheCleared?.();
      }
      await loadCacheInfo();
      if (!mountedRef.current) return;
      if (failures.length > 0) {
        setError(
          `${t("settings.cacheClearFailed", undefined, localeRef.current)} (${failures.join("; ")})`,
        );
      } else if (httpResult.status === "fulfilled") {
        setFeedback(
          t("settings.cacheCleared", { size: httpResult.value.freedFormatted }, localeRef.current),
        );
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  };

  const handleClearAppCache = () => runCombinedCacheClear(() => api.clearAppCache(), false);

  const handleClearAllCacheConfirm = () =>
    runCombinedCacheClear(() => api.clearSystemCache({ scope: "all" }), true);

  const totalProjectsCount = cacheInfo?.projectCount ?? storeProjectCount;

  const renderNavButton = (
    id: SettingsSection,
    labelKey:
      | "settings.tabGeneral"
      | "settings.tabDraft"
      | "settings.tabAi"
      | "settings.tabPerformance"
      | "settings.tabCache"
      | "settings.tabVoiceDraft"
      | "settings.tabVoice"
      | "settings.tabFootageFinder",
    icon: ReactNode,
  ) => (
    <button
      key={id}
      id={`settings-tab-${id}`}
      type="button"
      role="tab"
      aria-selected={activeTab === id}
      aria-controls={`settings-panel-${id}`}
      className={`settings-nav-btn${activeTab === id ? " settings-nav-btn-active" : ""}`}
      data-testid={`settings-tab-${id}`}
      onClick={() => {
        setActiveTab(id);
        if (id === "voice") setVoiceVisited(true);
      }}
    >
      {icon}
      <span>{t(labelKey, undefined, locale)}</span>
    </button>
  );

  return (
    <>
      <ModalDialog
        id="settings-modal"
        title={t("settings.title", undefined, locale)}
        locale={locale}
        isTopmost={isTopmost && confirmAction === null}
        onClose={safeClose}
        maxWidth={680}
      >
        <div className="settings-layout">
          <nav
            className="settings-nav"
            role="tablist"
            aria-label={t("settings.navAria", undefined, locale)}
          >
            <div className="settings-nav-group">
              {renderNavButton("general", "settings.tabGeneral", <GlobeIcon />)}
            </div>

            <div className="settings-nav-group">
              <p className="settings-nav-heading">{t("settings.groupVideoEditing", undefined, locale)}</p>
              {renderNavButton("draft", "settings.tabDraft", <FolderIcon />)}
              {renderNavButton("ai", "settings.tabAi", <WrenchIcon width={14} height={14} />)}
              {renderNavButton("performance", "settings.tabPerformance", <CpuIcon />)}
              {renderNavButton("cache", "settings.tabCache", <HardDriveIcon />)}
            </div>

            <div className="settings-nav-group">
              <p className="settings-nav-heading">{t("settings.groupVoiceStudio", undefined, locale)}</p>
              {renderNavButton("voice_draft", "settings.tabVoiceDraft", <FolderOpenIcon />)}
              {renderNavButton("voice", "settings.tabVoice", <MicIcon width={14} height={14} />)}
            </div>

            <div className="settings-nav-group">
              <p className="settings-nav-heading">{t("settings.groupOtherTools", undefined, locale)}</p>
              {renderNavButton("footage_finder", "settings.tabFootageFinder", <SearchFilmIcon width={14} height={14} />)}
            </div>
          </nav>

          <div className="settings-content">
            {loading ? <p className="muted-text">{t("settings.loading", undefined, locale)}</p> : null}

            {error ? (
              <div className="notice-box notice-error" role="alert" data-testid="settings-error">
                {error}
              </div>
            ) : null}

            {feedback ? (
              <div className="notice-box notice-success" role="status" data-testid="settings-feedback">
                {feedback}
              </div>
            ) : null}

            <fieldset disabled={loading || isAnyBusy} className="settings-fieldset">
            {activeTab === "general" ? (
              <div
                id="settings-panel-general"
                className="settings-panel"
                role="tabpanel"
                aria-labelledby="settings-tab-general"
                data-testid="settings-panel-general"
              >
                <div className="settings-row">
                  <label htmlFor="settings-language-select" className="settings-label">
                    {t("settings.language", undefined, locale)}
                  </label>
                  <div className="settings-field-stack">
                    <select
                      id="settings-language-select"
                      className="form-select settings-compact-select"
                      value={form.language}
                      data-testid="settings-language-select"
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          language: resolveLocale(event.target.value, prev.language),
                        }))
                      }
                    >
                      <option value="en">{t("settings.langOptionEn", undefined, locale)}</option>
                      <option value="vi">{t("settings.langOptionVi", undefined, locale)}</option>
                    </select>
                    <p className="settings-help">{t("settings.languageDesc", undefined, locale)}</p>
                  </div>
                </div>

                <hr className="settings-divider" />

                <div className="settings-row settings-row-top">
                  <span className="settings-label">{t("settings.telemetry", undefined, locale)}</span>
                  <div className="settings-field-stack">
                    <label className="settings-checkbox-label">
                      <input
                        type="checkbox"
                        checked={form.telemetryEnabled}
                        data-testid="settings-telemetry-toggle"
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, telemetryEnabled: event.target.checked }))
                        }
                      />
                      <span>{t("settings.telemetryToggleLabel", undefined, locale)}</span>
                    </label>
                    <div className="notice-box" data-testid="settings-telemetry-notice">
                      {t("settings.telemetryNotice", undefined, locale)}
                    </div>
                  </div>
                </div>

                <hr className="settings-divider" />

                <div className="settings-row settings-row-top">
                  <label htmlFor="settings-r2-domain-input" className="settings-label">
                    {t("settings.r2PublicDomainLabel", undefined, locale)}
                  </label>
                  <div className="settings-field-stack">
                    <input
                      id="settings-r2-domain-input"
                      type="url"
                      className="form-input"
                      value={form.r2PublicDomain}
                      placeholder={t("settings.r2PublicDomainPlaceholder", undefined, locale)}
                      data-testid="settings-r2-domain-input"
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, r2PublicDomain: event.target.value }))
                      }
                    />
                    <p className="settings-help">
                      {t("settings.r2PublicDomainDesc", undefined, locale)}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === "draft" ? (
              <div
                id="settings-panel-draft"
                className="settings-panel"
                role="tabpanel"
                aria-labelledby="settings-tab-draft"
                data-testid="settings-panel-draft"
              >
                <div className="settings-row settings-row-top">
                  <label htmlFor="settings-drafts-dir-input" className="settings-label">
                    {t("settings.saveTo", undefined, locale)}
                  </label>
                  <div className="settings-field-stack">
                    <div className="settings-path-control">
                      <input
                        id="settings-drafts-dir-input"
                        type="text"
                        className="form-input"
                        value={form.draftsDir}
                        data-testid="settings-drafts-dir-input"
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, draftsDir: event.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="btn-secondary"
                        data-testid="settings-pick-drafts-dir"
                        onClick={() => void handlePickFolder("draftsDir", "settings.changeLocation")}
                      >
                        <FolderOpenIcon />
                        <span>{t("settings.browse", undefined, locale)}</span>
                      </button>
                    </div>
                    <p className="settings-help">{t("settings.saveToDesc", undefined, locale)}</p>
                  </div>
                </div>

                <div className="settings-row settings-row-top">
                  <label htmlFor="settings-download-dir-input" className="settings-label">
                    {t("settings.exportTo", undefined, locale)}
                  </label>
                  <div className="settings-field-stack">
                    <div className="settings-path-control">
                      <input
                        id="settings-download-dir-input"
                        type="text"
                        className="form-input"
                        value={form.downloadDir}
                        data-testid="settings-download-dir-input"
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, downloadDir: event.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="btn-secondary"
                        data-testid="settings-pick-download-dir"
                        onClick={() => void handlePickFolder("downloadDir", "settings.changeLocation")}
                      >
                        <FolderOpenIcon />
                        <span>{t("settings.browse", undefined, locale)}</span>
                      </button>
                    </div>
                    <p className="settings-help">{t("settings.exportToDesc", undefined, locale)}</p>
                  </div>
                </div>

                <hr className="settings-divider" />

                <div className="settings-row">
                  <label htmlFor="settings-frame-rate" className="settings-label">
                    {t("settings.defaultFrameRate", undefined, locale)}
                  </label>
                  <div className="settings-field-stack">
                    <select
                      id="settings-frame-rate"
                      className="form-select settings-compact-select"
                      value={form.defaultFrameRate}
                      data-testid="settings-frame-rate"
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          defaultFrameRate: normalizeFrameRate(event.target.value),
                        }))
                      }
                    >
                      <option value={30}>{t("settings.fps30", undefined, locale)}</option>
                      <option value={60}>{t("settings.fps60", undefined, locale)}</option>
                    </select>
                    <p className="settings-help">
                      {t("settings.defaultFrameRateDesc", undefined, locale)}
                    </p>
                  </div>
                </div>

                <div className="settings-row">
                  <label htmlFor="settings-image-duration" className="settings-label">
                    {t("settings.imageDuration", undefined, locale)}
                  </label>
                  <div className="settings-field-stack">
                    <input
                      id="settings-image-duration"
                      type="number"
                      min={0.5}
                      max={30}
                      step={0.5}
                      className="form-input settings-compact-select"
                      value={form.defaultImageDuration}
                      data-testid="settings-image-duration"
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          defaultImageDuration: event.target.value,
                        }))
                      }
                      onBlur={() =>
                        setForm((prev) => ({
                          ...prev,
                          defaultImageDuration: String(clampImageDuration(prev.defaultImageDuration)),
                        }))
                      }
                    />
                    <p className="settings-help">
                      {t("settings.imageDurationDesc", undefined, locale)}
                    </p>
                  </div>
                </div>

                <div className="settings-stat-row">
                  {t("settings.totalProjects", { count: totalProjectsCount }, locale)}
                </div>
              </div>
            ) : null}

            {activeTab === "ai" ? (
              <div
                id="settings-panel-ai"
                className="settings-panel"
                role="tabpanel"
                aria-labelledby="settings-tab-ai"
                data-testid="settings-panel-ai"
              >
                <div className="settings-placeholder">
                  <div className="settings-placeholder-icon">
                    <WrenchIcon />
                  </div>
                  <h3 className="settings-placeholder-title">
                    {t("common.inDevelopment", undefined, locale)}
                  </h3>
                  <p className="settings-help">{t("settings.mcpInDevDesc", undefined, locale)}</p>
                </div>
              </div>
            ) : null}

            {activeTab === "performance" ? (
              <div
                id="settings-panel-performance"
                className="settings-panel"
                role="tabpanel"
                aria-labelledby="settings-tab-performance"
                data-testid="settings-panel-performance"
              >
                <div className="settings-row settings-row-top">
                  <span className="settings-label">{t("settings.proxy", undefined, locale)}</span>
                  <div className="settings-field-stack">
                    <div className="settings-switch-row">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={form.isProxyEnabled}
                        aria-label={t("settings.proxy", undefined, locale)}
                        className={`settings-switch${form.isProxyEnabled ? " settings-switch-on" : ""}`}
                        data-testid="settings-proxy-toggle"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, isProxyEnabled: !prev.isProxyEnabled }))
                        }
                      >
                        <span className="settings-switch-thumb" />
                      </button>
                      <span
                        className={`settings-switch-state${form.isProxyEnabled ? " settings-switch-state-on" : ""}`}
                      >
                        {t(form.isProxyEnabled ? "common.on" : "common.off", undefined, locale)}
                      </span>
                    </div>
                    <p className="settings-help">{t("settings.proxyDesc", undefined, locale)}</p>
                  </div>
                </div>

                <div className="settings-row">
                  <label htmlFor="settings-proxy-resolution" className="settings-label">
                    {t("settings.resolution", undefined, locale)}
                  </label>
                  <div className="settings-field-stack">
                    <select
                      id="settings-proxy-resolution"
                      className="form-select settings-compact-select"
                      value="720P"
                      disabled={!form.isProxyEnabled}
                      data-testid="settings-proxy-resolution"
                      onChange={() => {}}
                    >
                      <option value="720P">{t("settings.resolution720p", undefined, locale)}</option>
                    </select>
                    <p className="settings-help">{t("settings.resolutionDesc", undefined, locale)}</p>
                  </div>
                </div>

                <div className="settings-diag-card" data-testid="settings-diagnostics">
                  <h3 className="settings-diag-title">
                    {t("settings.diagnosticsTitle", undefined, locale)}
                  </h3>
                  {diagLoading ? (
                    <p className="muted-text">{t("settings.diagnosticsLoading", undefined, locale)}</p>
                  ) : diagError || !diagnostics ? (
                    <p className="muted-text">
                      {t("settings.diagnosticsUnavailable", undefined, locale)}
                    </p>
                  ) : (
                    <dl className="settings-diag-grid">
                      <dt>{t("settings.diagCpu", undefined, locale)}</dt>
                      <dd>
                        {t(
                          "settings.diagCpuValue",
                          {
                            model: diagnostics.cpu.model,
                            cores: diagnostics.cpu.cores,
                            speed: diagnostics.cpu.speedMhz,
                          },
                          locale,
                        )}
                      </dd>
                      <dt>{t("settings.diagRam", undefined, locale)}</dt>
                      <dd>
                        {t(
                          "settings.diagRamValue",
                          {
                            usedPercent: diagnostics.ram.usedPercent,
                            freeMb: diagnostics.ram.freeMb,
                            totalMb: diagnostics.ram.totalMb,
                          },
                          locale,
                        )}
                      </dd>
                      <dt>{t("settings.diagEncoder", undefined, locale)}</dt>
                      <dd>
                        {t(
                          diagnostics.encoder.isGpu
                            ? "settings.diagEncoderGpu"
                            : "settings.diagEncoderCpu",
                          { name: diagnostics.encoder.name },
                          locale,
                        )}
                      </dd>
                      <dt>{t("settings.diagRuntime", undefined, locale)}</dt>
                      <dd>
                        {t(
                          "settings.diagRuntimeValue",
                          {
                            nodeVersion: diagnostics.process.nodeVersion,
                            platform: diagnostics.process.platform,
                            arch: diagnostics.process.arch,
                          },
                          locale,
                        )}
                      </dd>
                    </dl>
                  )}
                </div>
              </div>
            ) : null}

            {activeTab === "cache" ? (
              <div
                id="settings-panel-cache"
                className="settings-panel"
                role="tabpanel"
                aria-labelledby="settings-tab-cache"
                data-testid="settings-panel-cache"
              >
                <div className="settings-row settings-row-top">
                  <span className="settings-label">{t("settings.cachePolicy", undefined, locale)}</span>
                  <div className="settings-radio-group">
                    <label className="settings-radio-row">
                      <input
                        type="radio"
                        name="cachePolicy"
                        checked={form.cachePolicy === "never"}
                        data-testid="settings-cache-policy-never"
                        onChange={() => setForm((prev) => ({ ...prev, cachePolicy: "never" }))}
                      />
                      <span>{t("settings.cacheDontDelete", undefined, locale)}</span>
                    </label>
                    <div className="settings-radio-row">
                      <label className="settings-radio-row">
                        <input
                          type="radio"
                          name="cachePolicy"
                          checked={form.cachePolicy === "days"}
                          data-testid="settings-cache-policy-days"
                          onChange={() => setForm((prev) => ({ ...prev, cachePolicy: "days" }))}
                        />
                        <span>{t("settings.cacheAutoDeletePrefix", undefined, locale)}</span>
                      </label>
                      <select
                        className="form-select settings-compact-select"
                        aria-label={t("settings.cachePolicy", undefined, locale)}
                        value={form.cacheDays}
                        disabled={form.cachePolicy !== "days"}
                        data-testid="settings-cache-days"
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            cacheDays: normalizeCacheDays(event.target.value),
                          }))
                        }
                      >
                        {CACHE_DAYS_OPTIONS.map((days) => (
                          <option key={days} value={days}>
                            {t("settings.cacheDaysOption", { days }, locale)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {cacheError ? (
                  <div className="notice-box notice-error" role="alert">
                    {cacheError}
                  </div>
                ) : null}

                <div className="settings-cache-summary">
                  <div className="settings-field-stack">
                    <span className="settings-help">{t("settings.cacheSize", undefined, locale)}</span>
                    <span className="settings-cache-size" data-testid="settings-cache-total">
                      {cacheLoading
                        ? t("settings.calculating", undefined, locale)
                        : cacheInfo?.formattedSize ?? t("settings.zeroBytes", undefined, locale)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-danger"
                    disabled={
                      isAnyBusy ||
                      ((cacheInfo?.totalBytes ?? 0) <= 0 && (appCacheInfo?.bytes ?? 0) <= 0)
                    }
                    data-testid="settings-clear-all-cache"
                    onClick={() => setConfirmAction("clear_cache")}
                  >
                    <TrashIcon />
                    <span>{t("settings.clearAllCache", undefined, locale)}</span>
                  </button>
                </div>

                <div className="settings-table-wrap">
                  <div className="settings-table-header">
                    <span>
                      {t("settings.projectsCache", { count: cacheInfo?.projects.length ?? 0 }, locale)}
                    </span>
                    <span>{t("settings.sizeLabel", undefined, locale)}</span>
                  </div>
                  <div className="settings-cache-list">
                    {!cacheInfo || cacheInfo.projects.length === 0 ? (
                      <div className="settings-cache-item">
                        <span className="settings-help">
                          {cacheLoading
                            ? t("settings.calculating", undefined, locale)
                            : t("settings.noProjectsFound", undefined, locale)}
                        </span>
                      </div>
                    ) : (
                      cacheInfo.projects.map((proj) => (
                        <div key={proj.id} className="settings-cache-item">
                          <span className="settings-cache-item-name">
                            <FolderIcon />
                            <span>{proj.name}</span>
                          </span>
                          <div className="settings-cache-item-actions">
                            <span
                              className={`settings-cache-bytes${proj.bytes > 0 ? " settings-cache-bytes-nonzero" : ""}`}
                            >
                              {proj.formattedSize}
                            </span>
                            <button
                              type="button"
                              className="dash-icon-btn"
                              disabled={isAnyBusy || clearingProjectId === proj.id || proj.bytes <= 0}
                              aria-label={t("settings.clearProjectCacheTitle", { name: proj.name }, locale)}
                              title={
                                proj.bytes > 0
                                  ? t("settings.clearProjectCacheTitle", { name: proj.name }, locale)
                                  : t("settings.cacheEmpty", undefined, locale)
                              }
                              data-testid={`settings-clear-project-${proj.id}`}
                              onClick={() => void handleClearProjectCache(proj.id)}
                            >
                              <TrashIcon />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="settings-table-wrap">
                  <div className="settings-table-header">
                    <span>{t("settings.systemCache", undefined, locale)}</span>
                    <span>{t("settings.sizeLabel", undefined, locale)}</span>
                  </div>
                  <div className="settings-cache-item">
                    <div className="settings-field-stack">
                      <span className="settings-cache-item-name">
                        <HardDriveIcon />
                        <span>{t("settings.systemCache", undefined, locale)}</span>
                      </span>
                      {appCacheInfo ? (
                        <span className="settings-help">
                          {t("settings.browserCacheNote", { size: appCacheInfo.formattedSize }, locale)}
                        </span>
                      ) : null}
                    </div>
                    <div className="settings-cache-item-actions">
                      <span
                        className={`settings-cache-bytes${(cacheInfo?.appCache.bytes ?? 0) > 0 ? " settings-cache-bytes-nonzero" : ""}`}
                      >
                        {cacheLoading
                          ? t("settings.calculating", undefined, locale)
                          : cacheInfo?.appCache.formattedSize ?? t("settings.zeroBytes", undefined, locale)}
                      </span>
                      <button
                        type="button"
                        className="dash-icon-btn"
                        disabled={
                          isAnyBusy ||
                          ((cacheInfo?.appCache.bytes ?? 0) <= 0 && (appCacheInfo?.bytes ?? 0) <= 0)
                        }
                        aria-label={t("settings.clearSystemCache", undefined, locale)}
                        title={t("settings.clearSystemCache", undefined, locale)}
                        data-testid="settings-clear-app-cache"
                        onClick={() => void handleClearAppCache()}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === "voice_draft" ? (
              <div
                id="settings-panel-voice_draft"
                className="settings-panel"
                role="tabpanel"
                aria-labelledby="settings-tab-voice_draft"
                data-testid="settings-panel-voice_draft"
              >
                <div className="settings-row settings-row-top">
                  <label htmlFor="settings-audio-drafts-dir-input" className="settings-label">
                    {t("settings.saveTo", undefined, locale)}
                  </label>
                  <div className="settings-field-stack">
                    <div className="settings-path-control">
                      <input
                        id="settings-audio-drafts-dir-input"
                        type="text"
                        className="form-input"
                        value={form.audioDraftsDir}
                        data-testid="settings-audio-drafts-dir-input"
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, audioDraftsDir: event.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="btn-secondary"
                        data-testid="settings-pick-audio-drafts-dir"
                        onClick={() =>
                          void handlePickFolder("audioDraftsDir", "settings.changeAudioDraftsFolder")
                        }
                      >
                        <FolderOpenIcon />
                        <span>{t("settings.browse", undefined, locale)}</span>
                      </button>
                    </div>
                    <p className="settings-help">{t("settings.audioDraftNote", undefined, locale)}</p>
                  </div>
                </div>
                <div className="settings-stat-row">
                  {t("settings.totalAudios", { count: audioCount }, locale)}
                </div>
              </div>
            ) : null}

            {voiceVisited ? (
              <div
                id="settings-panel-voice"
                className="settings-panel"
                role="tabpanel"
                aria-labelledby="settings-tab-voice"
                hidden={activeTab !== "voice"}
                data-testid="settings-panel-voice"
              >
                <VoiceModelsTab
                  api={api}
                  locale={locale}
                  initialTtsSettings={ttsSettings}
                  resolvedAutoDevice={resolvedAutoDevice}
                  skipFallbackSettingsFetch
                  isActive={activeTab === "voice"}
                  onBusyChange={handleVoiceBusyChange}
                  onTtsSettingsChange={(next) =>
                    setTtsSettings((prev) => ({ ...prev, ...next }))
                  }
                />
              </div>
            ) : null}

            {activeTab === "footage_finder" ? (
              <div
                id="settings-panel-footage_finder"
                className="settings-panel"
                role="tabpanel"
                aria-labelledby="settings-tab-footage_finder"
                data-testid="settings-panel-footage_finder"
              >
                <div className="settings-row settings-row-top">
                  <label htmlFor="settings-footage-drafts-dir-input" className="settings-label">
                    {t("settings.footageDraftDir", undefined, locale)}
                  </label>
                  <div className="settings-field-stack">
                    <div className="settings-path-control">
                      <input
                        id="settings-footage-drafts-dir-input"
                        type="text"
                        className="form-input"
                        value={form.footageDraftsDir}
                        data-testid="settings-footage-drafts-dir-input"
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, footageDraftsDir: event.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="btn-secondary"
                        data-testid="settings-pick-footage-drafts-dir"
                        onClick={() =>
                          void handlePickFolder("footageDraftsDir", "settings.changeFootageDraftsFolder")
                        }
                      >
                        <FolderOpenIcon />
                        <span>{t("settings.browse", undefined, locale)}</span>
                      </button>
                    </div>
                    <p className="settings-help">{t("settings.footageDraftNote", undefined, locale)}</p>
                  </div>
                </div>

                <div className="settings-row settings-row-top">
                  <label htmlFor="settings-footage-export-dir-input" className="settings-label">
                    {t("settings.footageExportDir", undefined, locale)}
                  </label>
                  <div className="settings-field-stack">
                    <div className="settings-path-control">
                      <input
                        id="settings-footage-export-dir-input"
                        type="text"
                        className="form-input"
                        value={form.footageExportDir}
                        data-testid="settings-footage-export-dir-input"
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, footageExportDir: event.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="btn-secondary"
                        data-testid="settings-pick-footage-export-dir"
                        onClick={() =>
                          void handlePickFolder("footageExportDir", "settings.changeFootageExportFolder")
                        }
                      >
                        <FolderOpenIcon />
                        <span>{t("settings.browse", undefined, locale)}</span>
                      </button>
                    </div>
                    <p className="settings-help">{t("settings.footageExportNote", undefined, locale)}</p>
                  </div>
                </div>

                <div className="settings-stat-row">
                  {t("settings.totalFootage", { count: footageCount }, locale)}
                </div>
              </div>
            ) : null}
            </fieldset>
          </div>
        </div>

        <div className="settings-footer">
          <button
            type="button"
            className="btn-secondary"
            disabled={isAnyBusy || loading}
            data-testid="settings-reset-button"
            onClick={() => setConfirmAction("reset")}
          >
            <RotateCcwIcon />
            <span>{t("settings.resetDefaults", undefined, locale)}</span>
          </button>

          <div className="settings-footer-actions">
            <button
              type="button"
              className="btn-secondary"
              disabled={isAnyBusy}
              onClick={safeClose}
            >
              {t("common.cancel", undefined, locale)}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={isAnyBusy || loading}
              data-testid="settings-save-button"
              onClick={() => void handleSave()}
            >
              {isAnyBusy
                ? t("settings.saving", undefined, locale)
                : t("common.save", undefined, locale)}
            </button>
          </div>
        </div>
      </ModalDialog>

      {confirmAction === "reset" ? (
        <ModalDialog
          id="settings-reset-confirm"
          title={t("settings.resetDefaultsTitle", undefined, locale)}
          locale={locale}
          isTopmost={isTopmost}
          onClose={() => {
            if (!busyRef.current && !voiceBusyRef.current) setConfirmAction(null);
          }}
          maxWidth={420}
        >
          <p className="muted-text">{t("settings.resetDefaultsDesc", undefined, locale)}</p>
          <div className="form-row-inline">
            <button
              type="button"
              className="btn-danger"
              disabled={isAnyBusy}
              data-testid="settings-reset-confirm-submit"
              onClick={() => void handleResetConfirm()}
            >
              {busy
                ? t("settings.resettingDefaults", undefined, locale)
                : t("settings.resetDefaultsConfirm", undefined, locale)}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={isAnyBusy}
              onClick={() => setConfirmAction(null)}
            >
              {t("common.cancel", undefined, locale)}
            </button>
          </div>
        </ModalDialog>
      ) : null}

      {confirmAction === "clear_cache" ? (
        <ModalDialog
          id="settings-clear-cache-confirm"
          title={t("settings.clearAllConfirmTitle", undefined, locale)}
          locale={locale}
          isTopmost={isTopmost}
          onClose={() => {
            if (!busyRef.current && !voiceBusyRef.current) setConfirmAction(null);
          }}
          maxWidth={420}
        >
          <p className="muted-text">{t("settings.clearAllConfirmDesc", undefined, locale)}</p>
          <div className="form-row-inline">
            <button
              type="button"
              className="btn-danger"
              disabled={isAnyBusy}
              data-testid="settings-clear-cache-confirm-submit"
              onClick={() => void handleClearAllCacheConfirm()}
            >
              {busy
                ? t("settings.clearingCache", undefined, locale)
                : t("settings.clearAllConfirmBtn", undefined, locale)}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={isAnyBusy}
              onClick={() => setConfirmAction(null)}
            >
              {t("common.cancel", undefined, locale)}
            </button>
          </div>
        </ModalDialog>
      ) : null}
    </>
  );
}

export default SettingsModal;
