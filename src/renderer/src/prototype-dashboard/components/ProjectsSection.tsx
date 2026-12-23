import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from 'react'

import {
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  FootageIcon,
  GridIcon,
  ListIcon,
  MoreIcon,
  SearchIcon,
  TrashIcon,
} from '../icons'
import { formatDuration, formatUpdatedAt, hasOnlyMissingMedia } from '../project-list'
import type {
  DashboardProject,
  ProjectMenuAction,
  ProjectSort,
  ProjectViewMode,
} from '../types'

interface ProjectsSectionProps {
  projects: DashboardProject[]
  searchQuery: string
  onSearchChange: (query: string) => void
  sortBy: ProjectSort
  onSortChange: (sort: ProjectSort) => void
  viewMode: ProjectViewMode
  onViewModeChange: (mode: ProjectViewMode) => void
  selectedIds: string[]
  onToggleSelect: (projectId: string) => void
  onClearSelection: () => void
  onOpenProject: (project: DashboardProject) => void
  onProjectAction: (action: ProjectMenuAction, project: DashboardProject) => void
  onBatchDelete: () => void
}

const SORT_OPTIONS: ReadonlyArray<{ id: ProjectSort; label: string }> = [
  { id: 'modified_desc', label: 'Mới chỉnh sửa' },
  { id: 'modified_asc', label: 'Cũ nhất' },
  { id: 'name_asc', label: 'Tên (A-Z)' },
  { id: 'duration_desc', label: 'Thời lượng (Dài nhất)' },
]

function ProjectMenu({
  onAction,
  className = '',
}: {
  onAction: (action: ProjectMenuAction) => void
  className?: string
}) {
  return (
    <div
      className={`cd-menu cd-project-menu ${className}`.trim()}
      role="menu"
      data-project-menu="true"
      onClick={(event) => event.stopPropagation()}
    >
      <button type="button" role="menuitem" className="cd-menu__item" onClick={() => onAction('rename')}>
        <span>Đổi tên</span>
      </button>
      <button type="button" role="menuitem" className="cd-menu__item" onClick={() => onAction('duplicate')}>
        <span>Nhân bản</span>
      </button>
      <button type="button" role="menuitem" className="cd-menu__item" onClick={() => onAction('clearCache')}>
        <span>Xóa bộ nhớ đệm</span>
      </button>
      <div className="cd-menu__divider" />
      <button
        type="button"
        role="menuitem"
        className="cd-menu__item cd-menu__item--danger"
        onClick={() => onAction('delete')}
      >
        <span>Xóa</span>
        <kbd>Backspace</kbd>
      </button>
    </div>
  )
}

function ProjectCover({ project }: { project: DashboardProject }) {
  if (hasOnlyMissingMedia(project) || !project.thumbnailUrl) return null

  return (
    <img
      className="cd-project-cover"
      src={project.thumbnailUrl}
      alt={project.name}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={(event) => {
        event.currentTarget.style.display = 'none'
      }}
    />
  )
}

function ProjectMeta({ project }: { project: DashboardProject }) {
  return (
    <div className="cd-project-meta">
      <span>{project.sizeFormatted || '0.0M'}</span>
      <span className="cd-project-meta__divider">|</span>
      <span>{formatDuration(project.duration)}</span>
    </div>
  )
}

interface ProjectCardProps {
  project: DashboardProject
  selected: boolean
  menuOpen: boolean
  onCardClick: (event: ReactMouseEvent<HTMLDivElement>, project: DashboardProject) => void
  onCardKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>, project: DashboardProject) => void
  onToggleSelect: (projectId: string) => void
  onToggleMenu: (projectId: string) => void
  onMenuAction: (action: ProjectMenuAction, project: DashboardProject) => void
}

function ProjectGridCard({
  project,
  selected,
  menuOpen,
  onCardClick,
  onCardKeyDown,
  onToggleSelect,
  onToggleMenu,
  onMenuAction,
}: ProjectCardProps) {
  return (
    <div
      className={`cd-project-card${selected ? ' is-selected' : ''}`}
      data-project-id={project.id}
      data-project-card="true"
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${project.name}. Ctrl hoặc Cmd + click để chọn dự án.`}
      onClick={(event) => onCardClick(event, project)}
      onKeyDown={(event) => onCardKeyDown(event, project)}
    >
      <div className="cd-project-card__thumb">
        <div className="cd-project-card__media">
          <ProjectCover project={project} />
          {project.thumbnailUrl && !hasOnlyMissingMedia(project) && (
            <div className="cd-project-card__shade" aria-hidden="true" />
          )}
        </div>

        <div className="cd-project-card__corner" data-project-menu="true">
          {selected ? (
            <button
              type="button"
              className="cd-project-card__check"
              aria-label={`Bỏ chọn ${project.name}`}
              onClick={(event) => {
                event.stopPropagation()
                onToggleSelect(project.id)
              }}
            >
              <CheckIcon />
            </button>
          ) : (
            <div className="cd-project-card__menu-anchor">
              <button
                type="button"
                className={`cd-project-card__more${menuOpen ? ' is-open' : ''}`}
                aria-label={`Tùy chọn cho ${project.name}`}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={(event) => {
                  event.stopPropagation()
                  onToggleMenu(project.id)
                }}
              >
                <MoreIcon />
              </button>
              {menuOpen && <ProjectMenu onAction={(action) => onMenuAction(action, project)} />}
            </div>
          )}
        </div>
      </div>

      <div className="cd-project-card__info">
        <h4 title={project.name}>{project.name}</h4>
        <ProjectMeta project={project} />
      </div>
    </div>
  )
}

function ProjectListRow({
  project,
  selected,
  menuOpen,
  onCardClick,
  onCardKeyDown,
  onToggleSelect,
  onToggleMenu,
  onMenuAction,
}: ProjectCardProps) {
  return (
    <div
      className={`cd-glass-card cd-project-row${selected ? ' is-selected' : ''}`}
      data-project-id={project.id}
      data-project-card="true"
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${project.name}. Ctrl hoặc Cmd + click để chọn dự án.`}
      onClick={(event) => onCardClick(event, project)}
      onKeyDown={(event) => onCardKeyDown(event, project)}
    >
      <div className="cd-project-row__main">
        <div className="cd-project-row__thumb">
          <ProjectCover project={project} />
          {selected && (
            <button
              type="button"
              className="cd-project-card__check cd-project-row__check"
              aria-label={`Bỏ chọn ${project.name}`}
              onClick={(event) => {
                event.stopPropagation()
                onToggleSelect(project.id)
              }}
            >
              <CheckIcon />
            </button>
          )}
        </div>
        <div className="cd-project-row__copy">
          <h4>{project.name}</h4>
          <div className="cd-project-row__meta">
            <ProjectMeta project={project} />
            <span className="cd-project-meta__divider">|</span>
            <span>{formatUpdatedAt(project.updatedAt || project.createdAt)}</span>
          </div>
        </div>
      </div>

      <div className="cd-project-row__actions" data-project-menu="true">
        <button
          type="button"
          className={`cd-icon-btn cd-project-row__more${menuOpen ? ' is-active' : ''}`}
          aria-label={`Tùy chọn cho ${project.name}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={(event) => {
            event.stopPropagation()
            onToggleMenu(project.id)
          }}
        >
          <MoreIcon />
        </button>
        <ArrowRightIcon className="cd-project-row__arrow" />
        {menuOpen && (
          <ProjectMenu
            className="cd-project-menu--list"
            onAction={(action) => onMenuAction(action, project)}
          />
        )}
      </div>
    </div>
  )
}

export function ProjectsSection({
  projects,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  viewMode,
  onViewModeChange,
  selectedIds,
  onToggleSelect,
  onClearSelection,
  onOpenProject,
  onProjectAction,
  onBatchDelete,
}: ProjectsSectionProps) {
  const [sortOpen, setSortOpen] = useState(false)
  const [menuProjectId, setMenuProjectId] = useState<string | null>(null)
  const sortRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return

      if (sortRef.current && !sortRef.current.contains(target)) setSortOpen(false)
      if (!target.closest('[data-project-menu="true"]')) setMenuProjectId(null)
    }

    document.addEventListener('mousedown', closeOnOutsideClick)
    return () => document.removeEventListener('mousedown', closeOnOutsideClick)
  }, [])

  const activeSort = SORT_OPTIONS.find((option) => option.id === sortBy) ?? SORT_OPTIONS[0]!

  const chooseSort = (nextSort: ProjectSort) => {
    setSortOpen(false)
    onSortChange(nextSort)
  }

  const handleCardClick = (event: ReactMouseEvent<HTMLDivElement>, project: DashboardProject) => {
    if (selectedIds.length > 0 || event.ctrlKey || event.metaKey || event.shiftKey) {
      event.stopPropagation()
      onToggleSelect(project.id)
      return
    }
    onOpenProject(project)
  }

  const handleCardKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>, project: DashboardProject) => {
    if (event.target !== event.currentTarget) return
    if (event.key !== 'Enter' && event.key !== ' ') return

    event.preventDefault()
    if (selectedIds.length > 0 || event.ctrlKey || event.metaKey || event.shiftKey) {
      onToggleSelect(project.id)
    } else {
      onOpenProject(project)
    }
  }

  const handleMenuAction = (action: ProjectMenuAction, project: DashboardProject) => {
    setMenuProjectId(null)
    onProjectAction(action, project)
  }

  const toggleMenu = (projectId: string) => {
    setSortOpen(false)
    setMenuProjectId((current) => (current === projectId ? null : projectId))
  }

  return (
    <section className="cd-projects" aria-label="Danh sách dự án">
      <div className="cd-projects__toolbar">
        <div className="cd-projects__heading">
          <span className="cd-projects__title">Dự án ({projects.length})</span>
          {selectedIds.length > 0 && (
            <div className="cd-selection-bar">
              <span className="cd-selection-bar__count">{selectedIds.length} đã chọn</span>
              <button type="button" className="cd-selection-bar__delete" onClick={onBatchDelete}>
                <TrashIcon />
                <span>Xóa</span>
              </button>
              <button type="button" className="cd-selection-bar__clear" onClick={onClearSelection}>
                Bỏ chọn
              </button>
            </div>
          )}
        </div>

        <div className="cd-projects__controls">
          <div className="cd-search">
            <SearchIcon className="cd-search__icon" />
            <input
              type="text"
              className="cd-glass-control cd-search__input"
              placeholder="Tìm kiếm dự án..."
              aria-label="Tìm kiếm dự án"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="cd-search__clear"
                aria-label="Xóa tìm kiếm"
                onClick={() => onSearchChange('')}
              >
                <CloseIcon />
              </button>
            )}
          </div>

          <div className="cd-sort" ref={sortRef}>
            <span className="cd-sort__label">Sắp xếp:</span>
            <div className="cd-sort__control">
              <button
                type="button"
                className={`cd-glass-control cd-sort__button${sortOpen ? ' is-open' : ''}`}
                aria-haspopup="listbox"
                aria-expanded={sortOpen}
                onClick={() => {
                  setMenuProjectId(null)
                  setSortOpen((open) => !open)
                }}
              >
                <span>{activeSort.label}</span>
                <ChevronDownIcon className={`cd-sort__chevron${sortOpen ? ' is-rotated' : ''}`} />
              </button>
              {sortOpen && (
                <div className="cd-menu cd-sort__menu" role="listbox" aria-label="Sắp xếp dự án">
                  {SORT_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="option"
                      aria-selected={option.id === sortBy}
                      className="cd-menu__item"
                      onClick={() => chooseSort(option.id)}
                    >
                      <span>{option.label}</span>
                      {option.id === sortBy && <CheckIcon className="cd-menu__check" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="cd-glass-control cd-view-toggle" role="group" aria-label="Kiểu hiển thị dự án">
            <button
              type="button"
              className={viewMode === 'grid' ? 'is-active' : ''}
              aria-label="Dạng lưới"
              aria-pressed={viewMode === 'grid'}
              onClick={() => onViewModeChange('grid')}
            >
              <GridIcon />
            </button>
            <button
              type="button"
              className={viewMode === 'list' ? 'is-active' : ''}
              aria-label="Dạng danh sách"
              aria-pressed={viewMode === 'list'}
              onClick={() => onViewModeChange('list')}
            >
              <ListIcon />
            </button>
          </div>
        </div>
      </div>

      <main className="cd-projects__scroll">
        {projects.length > 0 ? (
          viewMode === 'grid' ? (
            <div className="cd-project-grid">
              {projects.map((project) => (
                <ProjectGridCard
                  key={project.id}
                  project={project}
                  selected={selectedIds.includes(project.id)}
                  menuOpen={menuProjectId === project.id}
                  onCardClick={handleCardClick}
                  onCardKeyDown={handleCardKeyDown}
                  onToggleSelect={onToggleSelect}
                  onToggleMenu={toggleMenu}
                  onMenuAction={handleMenuAction}
                />
              ))}
            </div>
          ) : (
            <div className="cd-project-list">
              {projects.map((project) => (
                <ProjectListRow
                  key={project.id}
                  project={project}
                  selected={selectedIds.includes(project.id)}
                  menuOpen={menuProjectId === project.id}
                  onCardClick={handleCardClick}
                  onCardKeyDown={handleCardKeyDown}
                  onToggleSelect={onToggleSelect}
                  onToggleMenu={toggleMenu}
                  onMenuAction={handleMenuAction}
                />
              ))}
            </div>
          )
        ) : (
          <div className="cd-projects__empty">
            <FootageIcon className="cd-projects__empty-icon" />
            <p>Chưa có dự án nào</p>
          </div>
        )}
      </main>
    </section>
  )
}
