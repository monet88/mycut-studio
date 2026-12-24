import { useEffect } from "react";
import type { ApiClient } from "../../api/client";
import type { Locale } from "../../i18n";
import { tEditor } from "../../i18n/namespaces/editor";
import { dismissAppSplash } from "../../splash";
import { EditorWorkspace } from "./EditorWorkspace";
import { editorStore } from "./editorStore";

export interface EditorShellProps {
  projectId: string;
  api: ApiClient;
  locale: Locale;
}

export default function EditorShell({ projectId, api, locale }: EditorShellProps) {
  const state = editorStore.useStore();

  useEffect(() => {
    dismissAppSplash();
  }, []);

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

  if (state.loading) {
    return (
      <main className="editor-shell-state" data-testid="editor-v2-shell">
        <p>{tEditor("editor.loadingProject", undefined, locale)}</p>
      </main>
    );
  }

  if (state.loadError || !state.project) {
    return (
      <main className="editor-shell-state" data-testid="editor-v2-shell">
        <p role="alert">{state.loadError || tEditor("editor.loadError", undefined, locale)}</p>
      </main>
    );
  }

  return <EditorWorkspace api={api} locale={locale} />;
}
