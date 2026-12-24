import { useCallback, useEffect, useRef, useState } from "react";
import type { TtsSettings } from "../../../../shared/contracts/domain/settings";
import type { VoiceModelStatusEntry } from "../../../../shared/contracts/http/schemas";
import { apiClient, ApiClientError, type ApiClient } from "../../api/client";
import { DownloadIcon, TrashIcon } from "../../components/icons";
import { t, type Locale } from "../../i18n";
import "./settings.css";

type ProcessingDevice = "auto" | "cpu" | "gpu";
type ToggleableEngineKey =
  | "edgeTtsEnabled"
  | "zeroTtsEnabled"
  | "vieneuTtsEnabled"
  | "audio8TtsEnabled";

type NormalizedTtsPrefs = {
  edgeTtsEnabled: boolean;
  zeroTtsEnabled: boolean;
  vieneuTtsEnabled: boolean;
  audio8TtsEnabled: boolean;
  processingDevice: ProcessingDevice;
};

function normalizeDevice(raw: unknown): ProcessingDevice {
  return raw === "cpu" || raw === "gpu" ? raw : "auto";
}

function normalizeTtsPrefs(raw?: TtsSettings): NormalizedTtsPrefs {
  return {
    edgeTtsEnabled: raw?.edgeTtsEnabled !== false,
    zeroTtsEnabled: raw?.zeroTtsEnabled !== false,
    vieneuTtsEnabled: raw?.vieneuTtsEnabled !== false,
    audio8TtsEnabled: raw?.audio8TtsEnabled !== false,
    processingDevice: normalizeDevice(raw?.processingDevice),
  };
}

function resolveToggleKey(entry: VoiceModelStatusEntry): ToggleableEngineKey | null {
  const raw = entry.settingsKey;
  if (
    raw === "edgeTtsEnabled" ||
    raw === "zeroTtsEnabled" ||
    raw === "vieneuTtsEnabled" ||
    raw === "audio8TtsEnabled"
  ) {
    return raw;
  }
  if (entry.id === "zerotts" || entry.id === "zero") return "zeroTtsEnabled";
  if (entry.id === "vieneu") return "vieneuTtsEnabled";
  if (entry.id === "audio8") return "audio8TtsEnabled";
  return null;
}

function formatVoiceActionError(err: unknown, locale: Locale): string {
  if (err instanceof ApiClientError && (err.status === 503 || err.code === "SERVICE_UNAVAILABLE")) {
    return t("settings.voiceServiceUnavailable", undefined, locale);
  }
  const message =
    err instanceof Error && err.message ? err.message : t("settings.voiceLoadFailed", undefined, locale);
  return t("settings.voiceActionFailed", { message }, locale);
}

export interface VoiceModelsTabProps {
  api?: ApiClient;
  locale: Locale;
  initialTtsSettings?: TtsSettings;
  resolvedAutoDevice?: string;
  skipFallbackSettingsFetch?: boolean;
  isActive?: boolean;
  onBusyChange?: (busy: boolean) => void;
  onTtsSettingsChange?: (next: TtsSettings) => void;
}

export function VoiceModelsTab({
  api = apiClient,
  locale,
  initialTtsSettings,
  resolvedAutoDevice,
  skipFallbackSettingsFetch = false,
  isActive = true,
  onBusyChange,
  onTtsSettingsChange,
}: VoiceModelsTabProps) {
  const [prefs, setPrefs] = useState<NormalizedTtsPrefs>(() => normalizeTtsPrefs(initialTtsSettings));
  const [autoDevice, setAutoDevice] = useState<string>(resolvedAutoDevice ?? "");
  const [models, setModels] = useState<VoiceModelStatusEntry[]>([]);
  const [edgeVoiceCount, setEdgeVoiceCount] = useState<number>(41);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyEngineId, setBusyEngineId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const actionRef = useRef(false);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const prefsSeqRef = useRef(0);
  const hasInitialTtsRef = useRef(initialTtsSettings !== undefined);
  const skipFallbackRef = useRef(skipFallbackSettingsFetch);
  skipFallbackRef.current = skipFallbackSettingsFetch;
  const onBusyChangeRef = useRef(onBusyChange);
  onBusyChangeRef.current = onBusyChange;
  const localeRef = useRef(locale);
  localeRef.current = locale;

  useEffect(() => {
    const next = normalizeTtsPrefs(initialTtsSettings);
    prefsSeqRef.current += 1;
    prefsRef.current = next;
    setPrefs(next);
  }, [initialTtsSettings]);

  useEffect(() => {
    if (resolvedAutoDevice !== undefined) {
      setAutoDevice(resolvedAutoDevice);
    }
  }, [resolvedAutoDevice]);

  useEffect(() => {
    if (!isActive || deleteConfirmId === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!actionRef.current) setDeleteConfirmId(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [deleteConfirmId, isActive]);

  const applyStatusResponse = useCallback(
    (res: Awaited<ReturnType<ApiClient["getVoiceModelsStatus"]>>) => {
      if (Array.isArray(res.modelsList) && res.modelsList.length > 0) {
        setModels(res.modelsList);
      } else {
        setModels(Object.values(res.models ?? {}));
      }
      if (typeof res.edgeVoiceCount === "number" && res.edgeVoiceCount > 0) {
        setEdgeVoiceCount(res.edgeVoiceCount);
      }
    },
    [],
  );

  // Fetch model status once on mount with zero idle polling.
  useEffect(() => {
    mountedRef.current = true;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    api
      .getVoiceModelsStatus(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted && mountedRef.current) {
          applyStatusResponse(res);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted && mountedRef.current) {
          setError(formatVoiceActionError(err, localeRef.current));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && mountedRef.current) {
          setLoading(false);
        }
      });

    if (!hasInitialTtsRef.current && !skipFallbackRef.current) {
      const seqAtMount = prefsSeqRef.current;
      api
        .getSettings(controller.signal)
        .then((settings) => {
          if (controller.signal.aborted || !mountedRef.current) return;
          if (settings.ttsSettings && prefsSeqRef.current === seqAtMount) {
            const next = normalizeTtsPrefs(settings.ttsSettings);
            prefsRef.current = next;
            setPrefs(next);
          }
          if (settings.resolvedAutoDevice) setAutoDevice(settings.resolvedAutoDevice);
        })
        .catch(() => {
          // Keep default voice preferences if settings cannot be loaded.
        });
    }

    return () => {
      mountedRef.current = false;
      onBusyChangeRef.current?.(false);
      controller.abort();
    };
  }, [api, applyStatusResponse]);

  const refreshStatusOnce = useCallback(async () => {
    try {
      const res = await api.getVoiceModelsStatus();
      if (mountedRef.current) applyStatusResponse(res);
    } catch {
      // Preserve current state if status refresh fails after a mutation.
    }
  }, [api, applyStatusResponse]);

  const persistPrefs = async (next: NormalizedTtsPrefs) => {
    const prev = prefsRef.current;
    const reqSeq = ++prefsSeqRef.current;
    prefsRef.current = next;
    setPrefs(next);
    setError(null);
    onTtsSettingsChange?.(next);
    try {
      // Omit `providers` so backend merges toggles/device without touching masked provider keys.
      await api.saveSettings({ ttsSettings: next });
    } catch (err) {
      if (!mountedRef.current || reqSeq !== prefsSeqRef.current) return;
      prefsRef.current = prev;
      setPrefs(prev);
      onTtsSettingsChange?.(prev);
      setError(
        err instanceof Error && err.message
          ? err.message
          : t("settings.saveFailed", undefined, localeRef.current),
      );
    }
  };

  const handleDeviceChange = (device: ProcessingDevice) => {
    if (device === prefsRef.current.processingDevice) return;
    void persistPrefs({ ...prefsRef.current, processingDevice: device });
  };

  const handleToggleEngine = (key: ToggleableEngineKey) => {
    void persistPrefs({ ...prefsRef.current, [key]: !prefsRef.current[key] });
  };

  const handleDownload = async (engineId: string) => {
    if (actionRef.current) return;
    actionRef.current = true;
    onBusyChangeRef.current?.(true);
    setBusyEngineId(engineId);
    setError(null);
    try {
      const res = await api.downloadVoiceModel(engineId);
      if (!res.success) {
        if (mountedRef.current) {
          setError(
            t(
              "settings.voiceActionFailed",
              { message: res.error || t("settings.voiceLoadFailed", undefined, localeRef.current) },
              localeRef.current,
            ),
          );
        }
        return;
      }
      if (mountedRef.current) await refreshStatusOnce();
    } catch (err) {
      if (mountedRef.current) {
        setError(formatVoiceActionError(err, localeRef.current));
      }
    } finally {
      actionRef.current = false;
      onBusyChangeRef.current?.(false);
      if (mountedRef.current) setBusyEngineId(null);
    }
  };

  const handleCancel = async (engineId: string) => {
    if (actionRef.current) return;
    actionRef.current = true;
    onBusyChangeRef.current?.(true);
    setBusyEngineId(engineId);
    setError(null);
    try {
      const res = await api.cancelVoiceModelDownload(engineId);
      if (!res.success) {
        if (mountedRef.current) {
          setError(
            t(
              "settings.voiceActionFailed",
              { message: res.error || t("settings.voiceLoadFailed", undefined, localeRef.current) },
              localeRef.current,
            ),
          );
        }
        return;
      }
      if (mountedRef.current) await refreshStatusOnce();
    } catch (err) {
      if (mountedRef.current) {
        setError(formatVoiceActionError(err, localeRef.current));
      }
    } finally {
      actionRef.current = false;
      onBusyChangeRef.current?.(false);
      if (mountedRef.current) setBusyEngineId(null);
    }
  };

  const handleDeleteConfirm = async (engineId: string) => {
    if (actionRef.current) return;
    actionRef.current = true;
    onBusyChangeRef.current?.(true);
    setBusyEngineId(engineId);
    setError(null);
    try {
      const res = await api.deleteVoiceModel(engineId);
      if (!res.success) {
        if (mountedRef.current) {
          setDeleteConfirmId(null);
          setError(
            t(
              "settings.voiceActionFailed",
              { message: res.error || t("settings.voiceLoadFailed", undefined, localeRef.current) },
              localeRef.current,
            ),
          );
        }
        return;
      }
      if (mountedRef.current) {
        setDeleteConfirmId(null);
        await refreshStatusOnce();
      }
    } catch (err) {
      if (mountedRef.current) {
        setDeleteConfirmId(null);
        setError(formatVoiceActionError(err, localeRef.current));
      }
    } finally {
      actionRef.current = false;
      onBusyChangeRef.current?.(false);
      if (mountedRef.current) setBusyEngineId(null);
    }
  };

  const deviceDescKey =
    prefs.processingDevice === "gpu"
      ? "settings.voiceDeviceGpuDesc"
      : prefs.processingDevice === "cpu"
        ? "settings.voiceDeviceCpuDesc"
        : "settings.voiceDeviceAutoDesc";

  return (
    <div className="settings-panel" data-testid="voice-models-tab">
      {error ? (
        <div className="notice-box notice-error" role="alert" data-testid="voice-error-banner">
          {error}
        </div>
      ) : null}

      <div className="settings-row">
        <label htmlFor="voice-device-select" className="settings-label">
          {t("settings.voiceDeviceLabel", undefined, locale)}
        </label>
        <div className="settings-field-stack">
          <select
            id="voice-device-select"
            className="form-select settings-compact-select"
            value={prefs.processingDevice}
            data-testid="voice-device-select"
            onChange={(event) => handleDeviceChange(normalizeDevice(event.target.value))}
          >
            <option value="auto">
              {autoDevice
                ? t("settings.voiceDeviceAutoResolved", { device: autoDevice.toUpperCase() }, locale)
                : t("settings.voiceDeviceAuto", undefined, locale)}
            </option>
            <option value="cpu">{t("settings.voiceDeviceCpu", undefined, locale)}</option>
            <option value="gpu">{t("settings.voiceDeviceGpu", undefined, locale)}</option>
          </select>
          <p className="settings-help">{t(deviceDescKey, undefined, locale)}</p>
        </div>
      </div>

      <div className="settings-field-stack">
        <span className="settings-label">{t("settings.voiceModelsTitle", undefined, locale)}</span>
        <div className="settings-voice-list">
          <div className="settings-voice-row" data-testid="voice-engine-edge">
            <div className="settings-voice-main">
              <div className="settings-voice-info">
                <div className="settings-voice-title-row">
                  <span className="settings-voice-name">{t("settings.voiceEdgeTts", undefined, locale)}</span>
                  <span className="settings-tag">{t("settings.voiceOnline", undefined, locale)}</span>
                </div>
                <span className="settings-help">
                  {t("settings.voiceEdgeMeta", { count: edgeVoiceCount }, locale)}
                </span>
              </div>
              <div className="settings-voice-actions">
                <span
                  className={`settings-switch-state${prefs.edgeTtsEnabled ? " settings-switch-state-on" : ""}`}
                >
                  {t(prefs.edgeTtsEnabled ? "common.on" : "common.off", undefined, locale)}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.edgeTtsEnabled}
                  aria-label={t(
                    "settings.voiceToggleAria",
                    { name: t("settings.voiceEdgeTts", undefined, locale) },
                    locale,
                  )}
                  className={`settings-switch${prefs.edgeTtsEnabled ? " settings-switch-on" : ""}`}
                  data-testid="voice-toggle-edge"
                  onClick={() => handleToggleEngine("edgeTtsEnabled")}
                >
                  <span className="settings-switch-thumb" />
                </button>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="settings-voice-row">
              <p className="muted-text">{t("common.loading", undefined, locale)}</p>
            </div>
          ) : null}

          {models.map((model) => {
            const toggleKey = resolveToggleKey(model);
            const isEnabled = toggleKey ? prefs[toggleKey] : true;
            const isDownloading = model.state === "downloading" || model.state === "extracting";
            const isDownloaded = model.downloaded === true;
            const progress = Math.max(0, Math.min(100, Math.round(model.progress || 0)));
            const isBusy = busyEngineId !== null;
            const confirmOpen = deleteConfirmId === model.id;

            const metaParts: string[] = [];
            if (typeof model.voiceCount === "number" && model.voiceCount > 0) {
              metaParts.push(t("settings.voiceCountMeta", { count: model.voiceCount }, locale));
            }
            if (model.languageSummary) metaParts.push(model.languageSummary);
            if (model.supportsClone) metaParts.push(t("settings.voiceCloneTag", undefined, locale));
            if (model.sizeLabel) metaParts.push(model.sizeLabel);

            return (
              <div key={model.id} className="settings-voice-row" data-testid={`voice-engine-${model.id}`}>
                <div className="settings-voice-main">
                  <div className="settings-voice-info">
                    <div className="settings-voice-title-row">
                      <span className="settings-voice-name">{model.name}</span>
                      <span className="settings-tag">{t("settings.voiceOffline", undefined, locale)}</span>
                      {isDownloaded ? (
                        <span className="settings-tag settings-tag-ok">
                          {t("settings.voiceInstalled", undefined, locale)}
                        </span>
                      ) : null}
                    </div>
                    {metaParts.length > 0 ? (
                      <span className="settings-help">{metaParts.join(" · ")}</span>
                    ) : null}
                    {model.state === "error" && model.error ? (
                      <span className="settings-help">
                        {t("settings.voiceStatusError", { message: model.error }, locale)}
                      </span>
                    ) : null}
                  </div>

                  <div className="settings-voice-actions">
                    {isDownloading ? (
                      <>
                        <span className="settings-tag">
                          {model.state === "extracting"
                            ? t("settings.voiceExtracting", undefined, locale)
                            : t("settings.voiceDownloading", { progress }, locale)}
                        </span>
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={isBusy}
                          data-testid={`voice-cancel-${model.id}`}
                          onClick={() => void handleCancel(model.id)}
                        >
                          {t("settings.voiceCancelDownload", undefined, locale)}
                        </button>
                      </>
                    ) : isDownloaded ? (
                      <>
                        {toggleKey ? (
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isEnabled}
                            aria-label={t("settings.voiceToggleAria", { name: model.name }, locale)}
                            className={`settings-switch${isEnabled ? " settings-switch-on" : ""}`}
                            data-testid={`voice-toggle-${model.id}`}
                            onClick={() => handleToggleEngine(toggleKey)}
                          >
                            <span className="settings-switch-thumb" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="dash-icon-btn"
                          disabled={isBusy}
                          aria-label={t("settings.voiceDeleteModel", undefined, locale)}
                          title={t("settings.voiceDeleteModel", undefined, locale)}
                          data-testid={`voice-delete-${model.id}`}
                          onClick={() => setDeleteConfirmId(model.id)}
                        >
                          <TrashIcon />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={isBusy}
                        data-testid={`voice-download-${model.id}`}
                        onClick={() => void handleDownload(model.id)}
                      >
                        <DownloadIcon />
                        <span>{t("settings.voiceDownload", undefined, locale)}</span>
                      </button>
                    )}
                  </div>
                </div>

                {confirmOpen ? (
                  <div className="settings-inline-confirm" role="alertdialog" aria-label={model.name}>
                    <span>{t("settings.voiceDeleteConfirm", { name: model.name }, locale)}</span>
                    <div className="settings-voice-actions">
                      <button
                        type="button"
                        className="btn-danger"
                        disabled={isBusy}
                        data-testid={`voice-delete-confirm-${model.id}`}
                        onClick={() => void handleDeleteConfirm(model.id)}
                      >
                        {t("settings.voiceDeleteBtn", undefined, locale)}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={isBusy}
                        onClick={() => setDeleteConfirmId(null)}
                      >
                        {t("common.cancel", undefined, locale)}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default VoiceModelsTab;
