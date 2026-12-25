import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ExportOptions,
  Project,
  Timeline,
} from "../../../../shared/contracts/domain/project";
import { apiClient, type ApiClient } from "../../api/client";
import { FolderOpenIcon, TrashIcon } from "../../components/icons";
import { ModalDialog } from "../../components/ModalDialog";
import { t, type Locale } from "../../i18n";
import { clearWaveformCache } from "../editor/timeline/mediaCacheHooks";
import "./settings.css";

const ASPECT_OPTIONS = [
  "Original",
  "16:9",
  "4:3",
  "2.35:1",
  "2:1",
  "1.85:1",
  "9:16",
  "3:4",
  "5.8-inch",
  "1:1",
] as const;

const VERTICAL_RATIOS = new Set<string>(["9:16", "3:4", "5.8-inch"]);
const EMPTY_TIMELINES: readonly Timeline[] = [];

function getTimelineExportOptions(
  project: Project,
  timelines: readonly Timeline[],
  timelineId: string,
): ExportOptions {
  const target = timelines.find((item) => item.id === timelineId);
  return target?.exportOptions ?? project.exportOptions;
}

export interface ProjectSettingsSavePayload {
  name: string;
  timelineId?: string;
  exportOptions: ExportOptions;
  clearCache: boolean;
}

export interface UpdateProjectSettingsCommand {
  type: "UPDATE_PROJECT_SETTINGS";
  payload: ProjectSettingsSavePayload;
}

export interface ProjectSettingsModalProps {
  isOpen?: boolean;
  isTopmost?: boolean;
  locale: Locale;
  project: Project;
  timelines?: Timeline[];
  activeTimelineId?: string;
  api?: ApiClient;
  onSave?: (payload: ProjectSettingsSavePayload) => void | Promise<void>;
  onApplySettings?: (command: UpdateProjectSettingsCommand) => void | Promise<void>;
  onClearCache?: (
    projectId: string,
  ) => Promise<{ freedBytes: number; freedFormatted: string } | void>;
  onRevealFolder?: (projectId: string) => void | Promise<void>;
  onClose: () => void;
}

export function ProjectSettingsModal({
  isOpen = true,
  isTopmost = true,
  locale,
  project,
  timelines,
  activeTimelineId,
  api = apiClient,
  onSave,
  onApplySettings,
  onClearCache,
  onRevealFolder,
  onClose,
}: ProjectSettingsModalProps) {
  const effectiveTimelines = timelines ?? EMPTY_TIMELINES;
  const initialTimelineId = activeTimelineId || effectiveTimelines[0]?.id || "";
  const initialOpts = getTimelineExportOptions(project, effectiveTimelines, initialTimelineId);

  const [selectedTimelineId, setSelectedTimelineId] = useState(initialTimelineId);
  const [name, setName] = useState(project.name);
  const [draftsDir, setDraftsDir] = useState(project.draftsDir ?? "");
  const [aspectRatio, setAspectRatio] = useState(initialOpts.aspectRatio || "Original");
  const [resolution, setResolution] = useState(initialOpts.resolution || "1080p");
  const [fps, setFps] = useState<30 | 60>(Number(initialOpts.fps) === 60 ? 60 : 30);
  const [cacheBytes, setCacheBytes] = useState(0);
  const [cacheSizeLabel, setCacheSizeLabel] = useState<string | null>(null);
  const [cacheLoading, setCacheLoading] = useState(false);
  const [clearCachePending, setClearCachePending] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const savingRef = useRef(false);
  const revealingRef = useRef(false);
  const mountedRef = useRef(true);
  const projectRef = useRef(project);
  projectRef.current = project;
  const timelinesRef = useRef<readonly Timeline[]>(effectiveTimelines);
  timelinesRef.current = effectiveTimelines;
  const localeRef = useRef(locale);
  localeRef.current = locale;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const currentProject = projectRef.current;
    const currentTimelines = timelinesRef.current;
    const nextTimelineId = activeTimelineId || currentTimelines[0]?.id || "";
    const opts = getTimelineExportOptions(currentProject, currentTimelines, nextTimelineId);
    setSelectedTimelineId(nextTimelineId);
    setName(currentProject.name);
    setAspectRatio(opts.aspectRatio || "Original");
    setResolution(opts.resolution || "1080p");
    setFps(Number(opts.fps) === 60 ? 60 : 30);
    setClearCachePending(false);
    setError(null);
  }, [isOpen, project.id, activeTimelineId]);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    setDraftsDir(projectRef.current.draftsDir ?? "");
    setCacheBytes(0);
    setCacheSizeLabel(null);
    api
      .getSettings(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted && mountedRef.current && res.draftsDir) {
          setDraftsDir(res.draftsDir);
        }
      })
      .catch(() => {
        // Keep project.draftsDir fallback if settings cannot be fetched.
      });

    setCacheLoading(true);
    api
      .getProjectCacheInfo(project.id, controller.signal)
      .then((info) => {
        if (!controller.signal.aborted && mountedRef.current) {
          setCacheBytes(info.bytes);
          setCacheSizeLabel(info.formattedSize);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted && mountedRef.current) {
          setCacheBytes(0);
          setCacheSizeLabel(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && mountedRef.current) {
          setCacheLoading(false);
        }
      });

    return () => controller.abort();
  }, [api, isOpen, project.id]);

  const safeClose = useCallback(() => {
    if (!savingRef.current) onClose();
  }, [onClose]);

  if (!isOpen) return null;

  const handleTimelineChange = (nextId: string) => {
    setSelectedTimelineId(nextId);
    const opts = getTimelineExportOptions(projectRef.current, timelinesRef.current, nextId);
    setAspectRatio(opts.aspectRatio || "Original");
    setResolution(opts.resolution || "1080p");
    setFps(Number(opts.fps) === 60 ? 60 : 30);
  };

  const handleRevealFolder = async () => {
    if (savingRef.current || revealingRef.current || !project.id) return;
    revealingRef.current = true;
    setRevealing(true);
    setError(null);
    try {
      if (onRevealFolder) {
        await onRevealFolder(project.id);
      } else {
        await api.revealInFolder({ projectId: project.id });
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error && err.message
            ? err.message
            : t("settings.projectRevealFailed", undefined, localeRef.current),
        );
      }
    } finally {
      revealingRef.current = false;
      if (mountedRef.current) setRevealing(false);
    }
  };

  const handleSave = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError(null);

    const baseOpts = getTimelineExportOptions(
      projectRef.current,
      timelinesRef.current,
      selectedTimelineId,
    );
    const orientation =
      aspectRatio === "Original"
        ? baseOpts.orientation
        : VERTICAL_RATIOS.has(aspectRatio)
          ? "vertical"
          : "horizontal";
    const exportOptions: ExportOptions = {
      ...baseOpts,
      aspectRatio,
      orientation,
      resolution,
      fps,
    };
    const finalName = name.trim() || project.name;
    const shouldClearCache = clearCachePending;

    try {
      const payload: ProjectSettingsSavePayload = {
        name: finalName,
        ...(selectedTimelineId ? { timelineId: selectedTimelineId } : {}),
        exportOptions,
        clearCache: shouldClearCache,
      };
      try {
        if (onApplySettings) {
          await onApplySettings({ type: "UPDATE_PROJECT_SETTINGS", payload });
        } else if (onSave) {
          await onSave(payload);
        }
      } catch (err) {
        if (mountedRef.current) {
          setError(
            err instanceof Error && err.message
              ? err.message
              : t("settings.projectSaveFailed", undefined, localeRef.current),
          );
        }
        return;
      }

      if (shouldClearCache) {
        try {
          if (onClearCache) {
            await onClearCache(project.id);
          } else {
            await api.clearProjectCache(project.id);
          }
          clearWaveformCache(project.id);
          if (mountedRef.current) {
            setCacheBytes(0);
            setCacheSizeLabel(null);
            setClearCachePending(false);
          }
        } catch (err) {
          if (mountedRef.current) {
            const base = t("settings.cacheClearFailed", undefined, localeRef.current);
            setError(err instanceof Error && err.message ? `${base} ${err.message}` : base);
          }
        }
      }
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
  };

  const pathSep = draftsDir.includes("\\") ? "\\" : "/";
  const projectLabel = name.trim() || project.name || project.id;
  const displayPath = draftsDir
    ? draftsDir.endsWith(pathSep)
      ? `${draftsDir}${projectLabel}`
      : `${draftsDir}${pathSep}${projectLabel}`
    : projectLabel;

  const zeroBytesLabel = t("settings.zeroBytes", undefined, locale);
  const effectiveCacheBytes = clearCachePending ? 0 : cacheBytes;
  const effectiveCacheLabel = clearCachePending ? zeroBytesLabel : (cacheSizeLabel ?? zeroBytesLabel);

  return (
    <ModalDialog
      id="project-settings-modal"
      title={t("settings.projectSettingsTitle", undefined, locale)}
      locale={locale}
      isTopmost={isTopmost}
      onClose={safeClose}
      maxWidth={520}
    >
      {error ? (
        <div className="notice-box notice-error" role="alert" data-testid="project-settings-error">
          {error}
        </div>
      ) : null}

      <div className="settings-project-panel">
        <div className="settings-row">
          <label htmlFor="project-settings-name" className="settings-label">
            {t("settings.projectName", undefined, locale)}
          </label>
          <input
            id="project-settings-name"
            type="text"
            className="form-input"
            value={name}
            disabled={saving}
            data-testid="project-settings-name"
            onChange={(event) => setName(event.target.value)}
          />
        </div>

        <div className="settings-row">
          <span className="settings-label">{t("settings.projectSaveTo", undefined, locale)}</span>
          <div className="settings-project-path-box">
            <span className="settings-project-path-text" title={displayPath}>
              {displayPath || project.id}
            </span>
            <button
              type="button"
              className="dash-icon-btn"
              disabled={saving || revealing || !project.id}
              aria-label={t("settings.openProjectFolder", undefined, locale)}
              title={t("settings.openProjectFolder", undefined, locale)}
              data-testid="project-settings-reveal-folder"
              onClick={() => void handleRevealFolder()}
            >
              <FolderOpenIcon />
            </button>
          </div>
        </div>

        <hr className="settings-divider" />

        {effectiveTimelines.length > 1 ? (
          <div className="settings-row">
            <label htmlFor="project-settings-timeline" className="settings-label">
              {t("settings.applyToTimeline", undefined, locale)}
            </label>
            <select
              id="project-settings-timeline"
              className="form-select"
              value={selectedTimelineId}
              disabled={saving}
              data-testid="project-settings-timeline"
              onChange={(event) => handleTimelineChange(event.target.value)}
            >
              {effectiveTimelines.map((tl, idx) => (
                <option key={tl.id ?? `tl-${idx}`} value={tl.id ?? ""}>
                  {tl.name || String(idx + 1)}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="settings-row">
          <label htmlFor="project-settings-aspect" className="settings-label">
            {t("settings.aspectRatio", undefined, locale)}
          </label>
          <select
            id="project-settings-aspect"
            className="form-select"
            value={aspectRatio}
            disabled={saving}
            data-testid="project-settings-aspect"
            onChange={(event) => setAspectRatio(event.target.value)}
          >
            {ASPECT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === "Original"
                  ? t("settings.aspectOriginal", undefined, locale)
                  : opt === "5.8-inch"
                    ? t("settings.aspect58Inch", undefined, locale)
                    : opt}
              </option>
            ))}
          </select>
        </div>

        <div className="settings-row">
          <label htmlFor="project-settings-resolution" className="settings-label">
            {t("settings.projectResolution", undefined, locale)}
          </label>
          <select
            id="project-settings-resolution"
            className="form-select"
            value={resolution}
            disabled={saving}
            data-testid="project-settings-resolution"
            onChange={(event) => setResolution(event.target.value)}
          >
            <option value="Adapted">{t("settings.resAdapted", undefined, locale)}</option>
            <option value="1080p">{t("settings.res1080p", undefined, locale)}</option>
            <option value="2K">{t("settings.res2k", undefined, locale)}</option>
            <option value="4K">{t("settings.res4k", undefined, locale)}</option>
            <option value="720p">{t("settings.res720p", undefined, locale)}</option>
            <option value="480p">{t("settings.res480p", undefined, locale)}</option>
          </select>
        </div>

        <div className="settings-row">
          <label htmlFor="project-settings-fps" className="settings-label">
            {t("settings.defaultFrameRate", undefined, locale)}
          </label>
          <select
            id="project-settings-fps"
            className="form-select"
            value={fps}
            disabled={saving}
            data-testid="project-settings-fps"
            onChange={(event) => setFps(Number(event.target.value) === 60 ? 60 : 30)}
          >
            <option value={30}>{t("settings.fps30", undefined, locale)}</option>
            <option value={60}>{t("settings.fps60", undefined, locale)}</option>
          </select>
        </div>

        <div className="settings-row">
          <label htmlFor="project-settings-color-space" className="settings-label">
            {t("settings.colorSpace", undefined, locale)}
          </label>
          <select
            id="project-settings-color-space"
            className="form-select"
            value="Rec. 709 SDR"
            disabled
            data-testid="project-settings-color-space"
            onChange={() => {}}
          >
            <option value="Rec. 709 SDR">{t("settings.colorSdr709", undefined, locale)}</option>
            <option value="HDR">{t("settings.colorHdr2020", undefined, locale)}</option>
          </select>
        </div>

        <div className="settings-row settings-row-top">
          <span className="settings-label">{t("settings.projectCacheSize", undefined, locale)}</span>
          <div className="settings-field-stack">
            <div className="settings-cache-item-actions">
              <span className="settings-cache-bytes" data-testid="project-settings-cache-size">
                {cacheLoading
                  ? t("settings.calculating", undefined, locale)
                  : effectiveCacheLabel}
              </span>
              <button
                type="button"
                className="dash-icon-btn"
                disabled={saving || cacheLoading || effectiveCacheBytes <= 0}
                aria-label={t("settings.clearProjectCache", undefined, locale)}
                title={
                  effectiveCacheBytes > 0
                    ? t("settings.clearProjectCache", undefined, locale)
                    : t("settings.cacheEmpty", undefined, locale)
                }
                data-testid="project-settings-clear-cache"
                onClick={() => setClearCachePending(true)}
              >
                <TrashIcon />
              </button>
              {clearCachePending ? (
                <button
                  type="button"
                  className="btn-link"
                  disabled={saving}
                  onClick={() => setClearCachePending(false)}
                >
                  {t("settings.undoClearCache", undefined, locale)}
                </button>
              ) : null}
            </div>
            {clearCachePending ? (
              <p className="settings-help">{t("settings.clearCacheOnSaveHint", undefined, locale)}</p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="settings-project-footer">
        <button
          type="button"
          className="btn-secondary"
          disabled={saving}
          data-testid="project-settings-cancel"
          onClick={safeClose}
        >
          {t("common.cancel", undefined, locale)}
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={saving}
          data-testid="project-settings-save"
          onClick={() => void handleSave()}
        >
          {saving ? t("settings.saving", undefined, locale) : t("common.save", undefined, locale)}
        </button>
      </div>
    </ModalDialog>
  );
}

export default ProjectSettingsModal;
