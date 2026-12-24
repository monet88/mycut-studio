import { useEffect } from "react";
import type { ApiClient } from "../../api/client";
import type { Locale } from "../../i18n";
import { tEditor } from "../../i18n/namespaces/editor";
import { navigateToLegacyEditor } from "../../platform/bridge";
import { editorStore } from "./editorStore";

export interface EditorShellProps {
  projectId: string;
  api: ApiClient;
  locale: Locale;
}

export default function EditorShell({ projectId, locale }: EditorShellProps) {
  const state = editorStore.useStore();

  useEffect(() => {
    const controller = new AbortController();
    void editorStore.fetchProject(projectId, controller.signal).catch(() => {
      // Error is stored in editorStore.loadError
    });
    return () => {
      controller.abort();
      void editorStore.flushAutosave();
    };
  }, [projectId]);

  return (
    <main className="editor-shell" data-testid="editor-v2-shell">
      <header className="editor-shell-header">
        <h1>{state.project?.name || tEditor("editor.title", undefined, locale)}</h1>
        <div className="editor-shell-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => navigateToLegacyEditor(projectId)}
          >
            {tEditor("editor.openLegacyEditor", undefined, locale)}
          </button>
        </div>
      </header>
      <section className="editor-shell-body">
        {state.loading ? (
          <p>{tEditor("editor.loadingProject", undefined, locale)}</p>
        ) : state.loadError ? (
          <p role="alert">{state.loadError}</p>
        ) : (
          <p>{tEditor("editor.shellPlaceholder", { projectId }, locale)}</p>
        )}
      </section>
    </main>
  );
}
