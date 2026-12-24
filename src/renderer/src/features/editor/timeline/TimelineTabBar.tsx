import { useRef, useState } from "react";
import type { Timeline } from "../../../../../shared/contracts/domain/project";
import { CloseIcon, EditIcon, PlusIcon, SettingsIcon } from "../../../components/icons";
import type { Locale } from "../../../i18n";
import { tEditor } from "../../../i18n/namespaces/editor";
import {
  createTimeline,
  deleteTimeline,
  deleteUnpinnedTimelines,
  renameTimeline,
  reorderTimelineToIndex,
  switchTimeline,
  togglePinTimeline,
} from "./timelineOps";

export interface TimelineTabBarProps {
  timelines: Timeline[];
  activeTimelineId: string;
  locale: Locale;
  onOpenSettings?: () => void;
}

export function TimelineTabBar({
  timelines,
  activeTimelineId,
  locale,
  onOpenSettings,
}: TimelineTabBarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  const commitRename = (timelineId: string) => {
    setEditingId(null);
    renameTimeline(timelineId, draftName);
  };

  if (timelines.length <= 1) return null;

  return (
    <div
      className="tl-tabbar"
      role="tablist"
      aria-label={tEditor("editor.timeline.tabs.aria", undefined, locale)}
      data-testid="timeline-tabbar"
    >
      <div className="tl-tabbar-list">
        {timelines.map((tl, idx) => {
          const id = tl.id || `tl_${idx + 1}`;
          const active = id === activeTimelineId;
          const label = tl.name || tEditor("editor.timeline.tabs.defaultName", { index: idx + 1 }, locale);
          const isEditing = editingId === id;

          return (
            <div
              key={id}
              className={`tl-tab-item${active ? " tl-tab-item-active" : ""}`}
              data-testid={`timeline-tab-item-${id}`}
              draggable={!isEditing}
              onDragStart={(e) => {
                e.dataTransfer?.setData("application/x-catcut-timeline-tab", id);
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const fromId = e.dataTransfer?.getData("application/x-catcut-timeline-tab");
                if (!fromId || fromId === id) return;
                const fromIdx = timelines.findIndex((t) => t.id === fromId);
                if (fromIdx >= 0 && fromIdx !== idx) {
                  reorderTimelineToIndex(fromId, idx);
                }
              }}
            >
              {isEditing ? (
                <input
                  ref={inputRef}
                  type="text"
                  className="tl-tab-rename-input"
                  data-testid={`timeline-tab-rename-input-${id}`}
                  aria-label={tEditor("editor.timeline.tabs.rename", undefined, locale)}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onBlur={() => commitRename(id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) commitRename(id);
                    if (e.key === "Escape") setEditingId(null);
                  }}
                />
              ) : (
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className="tl-tab-select-btn"
                  data-testid={`timeline-tab-select-${id}`}
                  onClick={() => switchTimeline(id)}
                  onDoubleClick={() => {
                    setEditingId(id);
                    setDraftName(label);
                    queueMicrotask(() => inputRef.current?.focus());
                  }}
                >
                  <span>{label}</span>
                </button>
              )}

              <button
                type="button"
                className={`tl-tab-icon-btn${tl.pinned ? " tl-tab-icon-active" : ""}`}
                data-testid={`timeline-tab-pin-${id}`}
                aria-label={
                  tl.pinned
                    ? tEditor("editor.timeline.tabs.unpin", undefined, locale)
                    : tEditor("editor.timeline.tabs.pin", undefined, locale)
                }
                title={
                  tl.pinned
                    ? tEditor("editor.timeline.tabs.unpin", undefined, locale)
                    : tEditor("editor.timeline.tabs.pin", undefined, locale)
                }
                aria-pressed={Boolean(tl.pinned)}
                onClick={() => togglePinTimeline(id)}
              >
                <span aria-hidden="true">{"\u2605"}</span>
              </button>

              <button
                type="button"
                className="tl-tab-icon-btn"
                data-testid={`timeline-tab-rename-${id}`}
                aria-label={tEditor("editor.timeline.tabs.rename", undefined, locale)}
                title={tEditor("editor.timeline.tabs.rename", undefined, locale)}
                onClick={() => {
                  setEditingId(id);
                  setDraftName(label);
                  queueMicrotask(() => inputRef.current?.focus());
                }}
              >
                <EditIcon width={11} height={11} />
              </button>

              {timelines.length > 1 ? (
                <button
                  type="button"
                  className="tl-tab-icon-btn"
                  data-testid={`timeline-tab-delete-${id}`}
                  aria-label={tEditor("editor.timeline.tabs.delete", undefined, locale)}
                  title={tEditor("editor.timeline.tabs.delete", undefined, locale)}
                  onClick={() => deleteTimeline(id)}
                >
                  <CloseIcon width={11} height={11} />
                </button>
              ) : null}
            </div>
          );
        })}

        <button
          type="button"
          className="tl-tab-add-btn"
          data-testid="timeline-tab-create"
          aria-label={tEditor("editor.timeline.tabs.create", undefined, locale)}
          title={tEditor("editor.timeline.tabs.create", undefined, locale)}
          onClick={() =>
            createTimeline(
              tEditor("editor.timeline.tabs.defaultName", { index: timelines.length + 1 }, locale),
            )
          }
        >
          <PlusIcon width={12} height={12} />
        </button>
      </div>

      <div className="tl-tabbar-actions">
        {timelines.some((tl) => !tl.pinned) && timelines.length > 1 ? (
          <button
            type="button"
            className="tl-tab-text-btn"
            data-testid="timeline-tab-close-unpinned"
            onClick={() => deleteUnpinnedTimelines()}
          >
            {tEditor("editor.timeline.tabs.closeUnpinned", undefined, locale)}
          </button>
        ) : null}
        {onOpenSettings ? (
          <button
            type="button"
            className="tl-tab-icon-btn"
            data-testid="timeline-tab-settings"
            aria-label={tEditor("editor.timeline.tabs.settings", undefined, locale)}
            title={tEditor("editor.timeline.tabs.settings", undefined, locale)}
            onClick={onOpenSettings}
          >
            <SettingsIcon width={12} height={12} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
