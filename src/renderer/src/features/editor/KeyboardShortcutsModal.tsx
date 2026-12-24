import { ModalDialog } from "../../components/ModalDialog";
import type { Locale } from "../../i18n";
import { tEditor, type EditorTranslationKey } from "../../i18n/namespaces/editor";

export interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  isTopmost?: boolean;
  locale: Locale;
  onClose: () => void;
}

interface ShortcutRow {
  labelKey: EditorTranslationKey;
  keys: string;
}

const GENERAL_SHORTCUTS: readonly ShortcutRow[] = [
  { labelKey: "editor.shortcuts.newProject", keys: "Ctrl+N" },
  { labelKey: "editor.shortcuts.importMedia", keys: "Ctrl+I" },
  { labelKey: "editor.shortcuts.exportVideo", keys: "Ctrl+E" },
  { labelKey: "editor.shortcuts.backHome", keys: "Ctrl+Q" },
  { labelKey: "editor.shortcuts.undo", keys: "Ctrl+Z" },
  { labelKey: "editor.shortcuts.redo", keys: "Ctrl+Y" },
];

const PLAYBACK_SHORTCUTS: readonly ShortcutRow[] = [
  { labelKey: "editor.shortcuts.playPause", keys: "Space" },
  { labelKey: "editor.shortcuts.deleteSelected", keys: "Delete" },
];

export function KeyboardShortcutsModal({
  isOpen,
  isTopmost = true,
  locale,
  onClose,
}: KeyboardShortcutsModalProps) {
  if (!isOpen) return null;

  return (
    <ModalDialog
      id="editor-shortcuts-modal"
      title={tEditor("editor.shortcuts.title", undefined, locale)}
      locale={locale}
      onClose={onClose}
      maxWidth={480}
      isTopmost={isTopmost}
    >
      <div className="editor-shortcuts-list" data-testid="keyboard-shortcuts-modal">
        <div className="editor-shortcuts-group">
          <h3 className="editor-shortcuts-group-title">
            {tEditor("editor.shortcuts.catGeneral", undefined, locale)}
          </h3>
          {GENERAL_SHORTCUTS.map((row) => (
            <div key={row.labelKey} className="editor-shortcut-row">
              <span>{tEditor(row.labelKey, undefined, locale)}</span>
              <kbd className="editor-shortcut-kbd">{row.keys}</kbd>
            </div>
          ))}
        </div>
        <div className="editor-shortcuts-group">
          <h3 className="editor-shortcuts-group-title">
            {tEditor("editor.shortcuts.catPlayback", undefined, locale)}
          </h3>
          {PLAYBACK_SHORTCUTS.map((row) => (
            <div key={row.labelKey} className="editor-shortcut-row">
              <span>{tEditor(row.labelKey, undefined, locale)}</span>
              <kbd className="editor-shortcut-kbd">{row.keys}</kbd>
            </div>
          ))}
        </div>
        <div className="em-footer">
          <div className="em-footer-end">
            <button
              type="button"
              className="btn-primary"
              data-testid="shortcuts-close"
              onClick={onClose}
            >
              {tEditor("editor.shortcuts.close", undefined, locale)}
            </button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
