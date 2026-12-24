import { useCallback, useMemo } from "react";
import { evaluateClipAtTime } from "../../../../../shared/contracts/domain/keyframe-eval";
import type { OverlayClip } from "../../../../../shared/contracts/domain/project";
import type { ApiClient } from "../../../api/client";
import type { Locale } from "../../../i18n";
import { editorStore } from "../editorStore";
import {
  AudioInspectorPanel,
  EffectInspectorPanel,
  FilterInspectorPanel,
  StickerInspectorPanel,
  TransitionInspectorPanel,
} from "./ContextSubPanels";
import { getClipLocalTimeSec } from "./keyframeHelpers";
import { ProjectDetailsPanel } from "./ProjectDetailsPanel";
import { TextInspectorPanel } from "./TextInspectorPanel";
import { VideoInspectorPanel } from "./VideoInspectorPanel";
import "./inspector.css";

export interface EditorInspectorProps {
  api: ApiClient;
  locale: Locale;
  onOpenProjectSettings: () => void;
}

export function EditorInspector({ api, locale, onOpenProjectSettings }: EditorInspectorProps) {
  const state = editorStore.useStore();

  const selectedClip = useMemo(() => {
    if (state.selectedClipIds.length === 0) return null;
    const targetId = state.selectedClipIds[0];
    return state.overlayClips.find((c) => c.id === targetId) ?? null;
  }, [state.overlayClips, state.selectedClipIds]);

  const isMissingMedia = useMemo(() => {
    if (!selectedClip) return false;
    const clipRec = selectedClip as Record<string, unknown>;
    if (clipRec.isMissing === true || clipRec.mediaLost === true) return true;
    if (selectedClip.assetId) {
      const asset = (state.project?.mediaAssets ?? []).find((a) => a.id === selectedClip.assetId);
      if (asset && (asset.isMissing || asset.mediaLost)) return true;
    }
    return false;
  }, [selectedClip, state.project?.mediaAssets]);

  const handleUpdateClip = useCallback(
    (clipId: string, updater: (prev: OverlayClip) => OverlayClip) => {
      editorStore.applyCommand((curr) => ({
        overlayClips: curr.overlayClips.map((c) => (c.id === clipId ? updater(c) : c)),
      }));
    },
    [],
  );

  const handleUpdateAllCaptions = useCallback((updater: (prev: OverlayClip) => OverlayClip) => {
    editorStore.applyCommand((curr) => ({
      overlayClips: curr.overlayClips.map((c) => (c.type === "text" && c.isCaption ? updater(c) : c)),
    }));
  }, []);

  if (!selectedClip || isMissingMedia) {
    return (
      <ProjectDetailsPanel
        api={api}
        locale={locale}
        project={state.project}
        exportOptions={state.exportOptions}
        isMissingMedia={isMissingMedia}
        onOpenProjectSettings={onOpenProjectSettings}
      />
    );
  }

  const localTimeSec = getClipLocalTimeSec(selectedClip, state.playheadSec);
  const evaluated = evaluateClipAtTime(selectedClip, localTimeSec);

  if (selectedClip.type === "audio") {
    return (
      <AudioInspectorPanel
        clip={selectedClip}
        evaluated={evaluated}
        localTimeSec={localTimeSec}
        locale={locale}
        onUpdateClip={handleUpdateClip}
      />
    );
  }

  if (selectedClip.type === "text") {
    return (
      <TextInspectorPanel
        api={api}
        clip={selectedClip}
        evaluated={evaluated}
        localTimeSec={localTimeSec}
        locale={locale}
        onUpdateClip={handleUpdateClip}
        onUpdateAllCaptions={handleUpdateAllCaptions}
      />
    );
  }

  if (selectedClip.type === "sticker") {
    return (
      <StickerInspectorPanel
        clip={selectedClip}
        evaluated={evaluated}
        localTimeSec={localTimeSec}
        locale={locale}
        onUpdateClip={handleUpdateClip}
      />
    );
  }

  if (selectedClip.type === "filter") {
    return (
      <FilterInspectorPanel
        clip={selectedClip}
        evaluated={evaluated}
        localTimeSec={localTimeSec}
        locale={locale}
        onUpdateClip={handleUpdateClip}
      />
    );
  }

  if (selectedClip.type === "effect") {
    return (
      <EffectInspectorPanel
        clip={selectedClip}
        evaluated={evaluated}
        localTimeSec={localTimeSec}
        locale={locale}
        onUpdateClip={handleUpdateClip}
      />
    );
  }

  if (selectedClip.type === "transition") {
    return (
      <TransitionInspectorPanel
        clip={selectedClip}
        evaluated={evaluated}
        localTimeSec={localTimeSec}
        locale={locale}
        onUpdateClip={handleUpdateClip}
      />
    );
  }

  return (
    <VideoInspectorPanel
      clip={selectedClip}
      evaluated={evaluated}
      localTimeSec={localTimeSec}
      locale={locale}
      onUpdateClip={handleUpdateClip}
    />
  );
}
