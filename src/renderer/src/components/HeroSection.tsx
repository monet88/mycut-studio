import { t, type Locale } from "../i18n";
import { uiStore } from "../state/ui";
import { MicIcon, PlusIcon, SearchFilmIcon } from "./icons";

export interface HeroSectionProps {
  locale: Locale;
}

export function HeroSection({ locale }: HeroSectionProps) {
  return (
    <section className="hero-section">
      <button
        type="button"
        className="hero-banner"
        data-testid="hero-create-project"
        onClick={() => uiStore.dispatch({ type: "push", modal: { type: "create_project" } })}
      >
        <span className="hero-banner-icon" aria-hidden="true">
          <PlusIcon width={15} height={15} />
        </span>
        <span className="hero-banner-label">{t("hero.createProject", undefined, locale)}</span>
      </button>

      <div className="hero-tools-section">
        <h2 className="hero-tools-heading">{t("hero.moreTools", undefined, locale)}</h2>
        <div className="hero-tools-grid">
          <button
            type="button"
            className="hero-tool-card"
            data-testid="hero-tool-tts"
            onClick={() => uiStore.dispatch({ type: "set_active_tab", tab: "tts" })}
          >
            <span className="hero-tool-icon">
              <MicIcon />
            </span>
            <span className="hero-tool-title">{t("hero.textToSpeech", undefined, locale)}</span>
          </button>

          <button
            type="button"
            className="hero-tool-card"
            data-testid="hero-tool-footage"
            onClick={() => uiStore.dispatch({ type: "set_active_tab", tab: "footage_finder" })}
          >
            <span className="hero-tool-icon">
              <SearchFilmIcon />
            </span>
            <span className="hero-tool-title">{t("hero.footageFinder", undefined, locale)}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
