import { useEffect, useState } from "react";
import type { ExportOptions, Project } from "../../../../../shared/contracts/domain/project";
import type { ApiClient } from "../../../api/client";
import type { Locale } from "../../../i18n";
import { tEditor } from "../../../i18n/namespaces/editor";
import { editorStore } from "../editorStore";

function middleEllipsizePath(rawPath: string | undefined, maxLen = 34): string {
  if (!rawPath) return "—";
  if (rawPath.length <= maxLen) return rawPath;
  const sepIdx = Math.max(rawPath.lastIndexOf("\\"), rawPath.lastIndexOf("/"));
  const tail = sepIdx !== -1 ? rawPath.slice(sepIdx) : "";
  const keepTail = Math.min(maxLen - 11, Math.max(12, tail.length));
  const keepHead = Math.max(8, maxLen - keepTail - 3);
  return `${rawPath.slice(0, keepHead)}...${rawPath.slice(-keepTail)}`;
}

function formatResolutionLabel(resolution: string | undefined, locale: Locale): string {
  if (!resolution || resolution === "Adapted") {
    return tEditor("editor.inspector.resolutionAdapted", undefined, locale);
  }
  if (resolution === "1080p") return "1080p Full HD";
  if (resolution === "720p") return "720p HD";
  if (resolution === "2K") return "2K QHD";
  if (resolution === "4K") return "4K UHD";
  return resolution;
}

function formatAspectRatioLabel(aspectRatio: string | undefined, locale: Locale): string {
  if (!aspectRatio || aspectRatio === "Original" || aspectRatio === "Ratio") {
    return tEditor("editor.inspector.aspectOriginal", undefined, locale);
  }
  return aspectRatio;
}

export interface ProjectDetailsPanelProps {
  api: ApiClient;
  locale: Locale;
  project: Project | null;
  exportOptions: ExportOptions;
  isMissingMedia?: boolean;
  onOpenProjectSettings: () => void;
}

export function ProjectDetailsPanel({
  api,
  locale,
  project,
  exportOptions,
  isMissingMedia = false,
  onOpenProjectSettings,
}: ProjectDetailsPanelProps) {
  const [proxyEnabled, setProxyEnabled] = useState(true);

  useEffect(() => {
    let active = true;
    void api
      .getSettings?.()
      .then((res) => {
        if (!active) return;
        const val = (res as { settings?: { isProxyEnabled?: boolean }; isProxyEnabled?: boolean })
          ?.settings?.isProxyEnabled ?? (res as { isProxyEnabled?: boolean })?.isProxyEnabled;
        if (typeof val === "boolean") {
          setProxyEnabled(val);
          editorStore.setProxyEnabled(val);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [api]);

  const handleToggleProxy = () => {
    const next = !proxyEnabled;
    setProxyEnabled(next);
    editorStore.setProxyEnabled(next);
    void api.saveSettings?.({ isProxyEnabled: next }).catch(() => {});
  };

  return (
    <div className="ei-root" data-testid="inspector-project-details">
      <div className="ei-header">
        <h2 className="ei-title">{tEditor("editor.inspector.projectDetails", undefined, locale)}</h2>
      </div>

      {isMissingMedia ? (
        <div className="ei-notice-warn" data-testid="inspector-missing-media">
          {tEditor("editor.inspector.missingMedia", undefined, locale)}
        </div>
      ) : null}

      <div className="ei-section">
        <div className="ei-kv-list">
          <div className="ei-kv-item">
            <span className="ei-kv-key">{tEditor("editor.inspector.projectName", undefined, locale)}</span>
            <span className="ei-kv-val" data-testid="inspector-project-name">
              {project?.name || "—"}
            </span>
          </div>
          <div className="ei-kv-item">
            <span className="ei-kv-key">{tEditor("editor.inspector.projectPath", undefined, locale)}</span>
            <span
              className="ei-kv-val ei-kv-path"
              data-testid="inspector-project-path"
              title={project?.projectDir || undefined}
            >
              {middleEllipsizePath(project?.projectDir)}
            </span>
          </div>
          <div className="ei-kv-item">
            <span className="ei-kv-key">{tEditor("editor.inspector.aspectRatio", undefined, locale)}</span>
            <span className="ei-kv-val" data-testid="inspector-project-aspect">
              {formatAspectRatioLabel(exportOptions.aspectRatio, locale)}
            </span>
          </div>
          <div className="ei-kv-item">
            <span className="ei-kv-key">{tEditor("editor.inspector.resolution", undefined, locale)}</span>
            <span className="ei-kv-val" data-testid="inspector-project-resolution">
              {formatResolutionLabel(exportOptions.resolution, locale)}
            </span>
          </div>
          <div className="ei-kv-item">
            <span className="ei-kv-key">{tEditor("editor.inspector.colorSpace", undefined, locale)}</span>
            <span className="ei-kv-val" data-testid="inspector-project-colorspace">
              {tEditor("editor.inspector.colorSpaceValue", undefined, locale)}
            </span>
          </div>
          <div className="ei-kv-item">
            <span className="ei-kv-key">{tEditor("editor.inspector.fps", undefined, locale)}</span>
            <span className="ei-kv-val" data-testid="inspector-project-fps">
              {`${Number(exportOptions.fps ?? 30).toFixed(2)}fps`}
            </span>
          </div>
          <div className="ei-kv-item">
            <span className="ei-kv-key ei-proxy-key">
              <span>{tEditor("editor.inspector.proxyLabel", undefined, locale)}</span>
              <span
                className="ei-help-badge"
                data-testid="inspector-proxy-help"
                title={tEditor("editor.inspector.proxyTooltip", undefined, locale)}
                aria-label={tEditor("editor.inspector.proxyTooltip", undefined, locale)}
              >
                {"?"}
              </span>
            </span>
            <button
              type="button"
              className="ei-kv-val ei-proxy-status-btn"
              data-testid="inspector-proxy-toggle"
              aria-pressed={proxyEnabled}
              onClick={handleToggleProxy}
            >
              {tEditor(proxyEnabled ? "editor.inspector.proxyOn" : "editor.inspector.proxyOff", undefined, locale)}
            </button>
          </div>
        </div>
      </div>

      <div className="ei-details-footer">
        <button
          type="button"
          className="ei-btn ei-btn-dark"
          data-testid="inspector-open-project-settings"
          onClick={onOpenProjectSettings}
        >
          {tEditor("editor.inspector.editProjectSettings", undefined, locale)}
        </button>
      </div>
    </div>
  );
}
