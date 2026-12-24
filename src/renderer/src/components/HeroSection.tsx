import { t, type Locale } from "../i18n";
import { uiStore } from "../state/ui";
import { MicIcon, PlusIcon, SearchFilmIcon } from "./icons";

export interface HeroSectionProps {
  locale: Locale;
}

export function HeroSection({ locale }: HeroSectionProps) {
  return (
    <section className="hero-section">
      <div className="hero-banner">
        <div className="hero-copy">
          <h1 className="hero-title">{t("hero.title", undefined, locale)}</h1>
          <p className="hero-subtitle">{t("hero.subtitle", undefined, locale)}</p>
        </div>
        <button
          type="button"
          className="btn-primary"
          data-testid="hero-create-project"
          onClick={() => uiStore.dispatch({ type: "push", modal: { type: "create_project" } })}
        >
          <PlusIcon />
          <span>{t("hero.createProject", undefined, locale)}</span>
        </button>
      </div>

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
            <span>
              <span className="hero-tool-title">{t("hero.textToSpeech", undefined, locale)}</span>
              <span className="hero-tool-desc">{t("hero.textToSpeechDesc", undefined, locale)}</span>
            </span>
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
            <span>
              <span className="hero-tool-title">{t("hero.footageFinder", undefined, locale)}</span>
              <span className="hero-tool-desc">{t("hero.footageFinderDesc", undefined, locale)}</span>
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
