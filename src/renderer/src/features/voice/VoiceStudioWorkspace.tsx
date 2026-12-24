import { apiClient, type ApiClient } from "../../api/client";
import { MicIcon, WaveformIcon } from "../../components/icons";
import { getLocale, t, type Locale } from "../../i18n";
import { uiStore } from "../../state/ui";
import { TtsPanel } from "./TtsPanel";
import { VoiceClonePanel } from "./VoiceClonePanel";
import { voiceStore, type VoiceStore } from "./voiceStore";
import "./voice.css";

export interface VoiceStudioWorkspaceProps {
  api?: ApiClient;
  locale?: Locale;
  store?: VoiceStore;
}

export function VoiceStudioWorkspace({
  api = apiClient,
  locale = getLocale(),
  store = voiceStore,
}: VoiceStudioWorkspaceProps) {
  const activeTab = uiStore.useStore((s) => s.activeTab);
  const subTab: "tts" | "clone_voices" = activeTab === "clone_voices" ? "clone_voices" : "tts";

  return (
    <section
      className="voice-workspace"
      aria-label={t("voice.workspaceAria", undefined, locale)}
      data-testid="voice-studio-workspace"
      data-subtab={subTab}
    >
      <div className="voice-subtabs-bar" hidden>
        <div className="voice-subtabs" role="tablist" aria-label={t("voice.workspaceAria", undefined, locale)}>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "tts"}
            className={`voice-subtab-btn${subTab === "tts" ? " voice-subtab-btn-active" : ""}`}
            data-testid="voice-subtab-tts"
            onClick={() => uiStore.dispatch({ type: "set_active_tab", tab: "tts" })}
          >
            <MicIcon width={14} height={14} />
            <span>{t("voice.tabTts", undefined, locale)}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "clone_voices"}
            className={`voice-subtab-btn${subTab === "clone_voices" ? " voice-subtab-btn-active" : ""}`}
            data-testid="voice-subtab-clone"
            onClick={() => uiStore.dispatch({ type: "set_active_tab", tab: "clone_voices" })}
          >
            <WaveformIcon width={14} height={14} />
            <span>{t("voice.tabClone", undefined, locale)}</span>
          </button>
        </div>
      </div>

      {subTab === "tts" ? (
        <TtsPanel api={api} locale={locale} store={store} />
      ) : (
        <VoiceClonePanel
          api={api}
          locale={locale}
          store={store}
          onUseVoiceInTts={() => uiStore.dispatch({ type: "set_active_tab", tab: "tts" })}
        />
      )}
    </section>
  );
}

export default VoiceStudioWorkspace;
