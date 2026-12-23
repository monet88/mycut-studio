import { FootageIcon, PlusIcon, TextToSpeechIcon } from '../icons'

interface HomeHeroProps {
  onCreateProject: () => void
  onOpenTts: () => void
  onOpenFootageFinder: () => void
}

export function HomeHero({ onCreateProject, onOpenTts, onOpenFootageFinder }: HomeHeroProps) {
  return (
    <section className="cd-home-hero" aria-label="Tạo dự án và công cụ">
      <button type="button" className="cd-create-button" onClick={onCreateProject}>
        <span className="cd-create-button__icon">
          <PlusIcon />
        </span>
        <span className="cd-create-button__label">Tạo dự án mới</span>
      </button>

      <div className="cd-tools">
        <div className="cd-section-label">Công cụ khác</div>
        <div className="cd-tools__grid">
          <button type="button" className="cd-glass-card cd-tool-card" onClick={onOpenTts}>
            <span className="cd-tool-card__icon">
              <TextToSpeechIcon />
            </span>
            <span className="cd-tool-card__label">Chuyển văn bản</span>
          </button>
          <button type="button" className="cd-glass-card cd-tool-card" onClick={onOpenFootageFinder}>
            <span className="cd-tool-card__icon">
              <FootageIcon />
            </span>
            <span className="cd-tool-card__label">Tìm kiếm Footage</span>
          </button>
        </div>
      </div>
    </section>
  )
}
