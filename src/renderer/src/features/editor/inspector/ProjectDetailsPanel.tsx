import { useEffect, useState } from "react";
import type { ExportOptions, Project } from "../../../../../shared/contracts/domain/project";
import type { ApiClient } from "../../../api/client";
import type { Locale } from "../../../i18n";
import { tEditor } from "../../../i18n/namespaces/editor";
import { editorStore } from "../editorStore";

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
            <span className="ei-kv-val" data-testid="inspector-project-path">
              {project?.projectDir || "—"}
            </span>
          </div>
          <div className="ei-kv-item">
            <span className="ei-kv-key">{tEditor("editor.inspector.aspectRatio", undefined, locale)}</span>
            <span className="ei-kv-val" data-testid="inspector-project-aspect">
              {exportOptions.aspectRatio || "—"}
            </span>
          </div>
          <div className="ei-kv-item">
            <span className="ei-kv-key">{tEditor("editor.inspector.resolution", undefined, locale)}</span>
            <span className="ei-kv-val" data-testid="inspector-project-resolution">
              {exportOptions.resolution || "—"}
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
              {String(exportOptions.fps ?? 30)}
            </span>
          </div>
        </div>
      </div>

      <div className="ei-section">
        <label className="ei-row-inline">
          <span className="ei-field-label">{tEditor("editor.inspector.proxyToggle", undefined, locale)}</span>
          <input
            type="checkbox"
            data-testid="inspector-proxy-toggle"
            checked={proxyEnabled}
            onChange={handleToggleProxy}
          />
        </label>
        <button
          type="button"
          className="ei-btn ei-active"
          data-testid="inspector-open-project-settings"
          onClick={onOpenProjectSettings}
        >
          {tEditor("editor.inspector.openProjectSettings", undefined, locale)}
        </button>
      </div>
    </div>
  );
}
