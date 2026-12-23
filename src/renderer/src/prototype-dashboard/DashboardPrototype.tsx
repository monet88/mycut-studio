import { useEffect, useMemo, useState } from 'react'

import { AppHeader } from './components/AppHeader'
import { HomeHero } from './components/HomeHero'
import { ProjectsSection } from './components/ProjectsSection'
import { Sidebar } from './components/Sidebar'
import { mockProjects } from './mock-projects'
import { filterAndSortProjects } from './project-list'
import type {
  DashboardProject,
  NavTab,
  ProjectMenuAction,
  ProjectSort,
  ProjectViewMode,
} from './types'

const NAV_LABELS: Record<NavTab, string> = {
  video_home: 'Trang chủ',
  tts: 'Chuyển văn bản',
  clone_voices: 'Nhân bản giọng nói',
  footage_finder: 'Tìm kiếm Footage',
}

const PROJECT_ACTION_LABELS: Record<ProjectMenuAction, string> = {
  rename: 'Đổi tên',
  duplicate: 'Nhân bản',
  clearCache: 'Xóa bộ nhớ đệm',
  delete: 'Xóa',
}

function OutOfScopeTab({ tab, onBack }: { tab: Exclude<NavTab, 'video_home'>; onBack: () => void }) {
  return (
    <section className="cd-tab-stub" aria-label={`Prototype stub cho ${NAV_LABELS[tab]}`}>
      <div className="cd-glass-card cd-tab-stub__panel">
        <span className="cd-tab-stub__eyebrow">PROTOTYPE · NGOÀI PHẠM VI</span>
        <h2>{NAV_LABELS[tab]}</h2>
        <p>
          Màn hình này chưa được dựng TSX trong prototype Dashboard. Nút điều hướng chỉ cập nhật trạng thái để
          kiểm chứng luồng sự kiện.
        </p>
        <button type="button" onClick={onBack}>
          Quay lại Trang chủ
        </button>
      </div>
    </section>
  )
}

export function DashboardPrototype() {
  const [activeTab, setActiveTab] = useState<NavTab>('video_home')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<ProjectSort>('modified_desc')
  const [viewMode, setViewMode] = useState<ProjectViewMode>('grid')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [lastEvent, setLastEvent] = useState('Sẵn sàng')
  const [appVersion, setAppVersion] = useState('1.0.3')
  const [hasIpcBridge] = useState(() => Boolean(window.catcut))

  const visibleProjects = useMemo(
    () => filterAndSortProjects(mockProjects, searchQuery, sortBy),
    [searchQuery, sortBy],
  )

  useEffect(() => {
    const bridge = window.catcut
    if (!bridge) return

    let cancelled = false
    bridge
      .getAppVersion()
      .then((version) => {
        if (cancelled) return
        if (version) setAppVersion(version)
        setLastEvent(`Preload IPC sẵn sàng · v${version}`)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        const message = error instanceof Error ? error.message : String(error)
        setLastEvent(`Không đọc được phiên bản qua IPC: ${message}`)
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return
      }
      if (activeTab !== 'video_home') return

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
        event.preventDefault()
        const allVisibleSelected =
          visibleProjects.length > 0 &&
          visibleProjects.every((project) => selectedIds.includes(project.id))

        if (allVisibleSelected) {
          setSelectedIds([])
          setLastEvent('Bỏ chọn tất cả')
        } else {
          setSelectedIds(visibleProjects.map((project) => project.id))
          setLastEvent(`Chọn tất cả ${visibleProjects.length} dự án`)
        }
        return
      }

      if (event.key === 'Escape' && selectedIds.length > 0) {
        event.preventDefault()
        setSelectedIds([])
        setLastEvent('Bỏ chọn tất cả')
      }
    }

    window.addEventListener('keydown', handleGlobalKeyDown)
    return () => window.removeEventListener('keydown', handleGlobalKeyDown)
  }, [activeTab, selectedIds, visibleProjects])

  const selectTab = (tab: NavTab) => {
    setActiveTab(tab)
    setLastEvent(`Chọn màn "${NAV_LABELS[tab]}"`)
  }

  const handleSortChange = (sort: ProjectSort) => {
    setSortBy(sort)
    setLastEvent(`Sắp xếp dự án → ${sort}`)
  }

  const handleViewModeChange = (mode: ProjectViewMode) => {
    setViewMode(mode)
    setLastEvent(`Đổi kiểu xem → ${mode}`)
  }

  const handleToggleSelect = (projectId: string) => {
    const alreadySelected = selectedIds.includes(projectId)
    setSelectedIds((current) =>
      alreadySelected ? current.filter((id) => id !== projectId) : [...current, projectId],
    )
    const project = mockProjects.find((item) => item.id === projectId)
    setLastEvent(`${alreadySelected ? 'Bỏ chọn' : 'Chọn'} "${project?.name ?? projectId}"`)
  }

  const handleClearSelection = () => {
    setSelectedIds([])
    setLastEvent('Bỏ chọn tất cả')
  }

  const handleOpenProject = (project: DashboardProject) => {
    setLastEvent(`Mở dự án "${project.name}" → editor stub`)
  }

  const handleProjectAction = (action: ProjectMenuAction, project: DashboardProject) => {
    setLastEvent(`${PROJECT_ACTION_LABELS[action]} "${project.name}" → API stub`)
  }

  const handleBatchDelete = () => {
    setLastEvent(`Xóa ${selectedIds.length} dự án → confirm/API stub`)
  }

  const stateLine = [
    'PROTOTYPE',
    NAV_LABELS[activeTab].toLowerCase(),
    viewMode,
    `${visibleProjects.length}/${mockProjects.length}`,
    `sort=${sortBy}`,
    `selected=${selectedIds.length}`,
    `q=${JSON.stringify(searchQuery)}`,
    `ipc=${hasIpcBridge ? 'yes' : 'no'}`,
    `event=${lastEvent}`,
  ].join(' · ')

  return (
    <div className="cd-shell">
      <AppHeader appVersion={appVersion} onEvent={setLastEvent} />

      <div className="cd-body">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={selectTab}
          onSignIn={() => setLastEvent('Đăng nhập → auth/API stub')}
        />

        <div className="cd-content">
          {activeTab === 'video_home' ? (
            <>
              <HomeHero
                onCreateProject={() => setLastEvent('Tạo dự án mới → modal/API stub')}
                onOpenTts={() => selectTab('tts')}
                onOpenFootageFinder={() => selectTab('footage_finder')}
              />
              <ProjectsSection
                projects={visibleProjects}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                sortBy={sortBy}
                onSortChange={handleSortChange}
                viewMode={viewMode}
                onViewModeChange={handleViewModeChange}
                selectedIds={selectedIds}
                onToggleSelect={handleToggleSelect}
                onClearSelection={handleClearSelection}
                onOpenProject={handleOpenProject}
                onProjectAction={handleProjectAction}
                onBatchDelete={handleBatchDelete}
              />
            </>
          ) : (
            <OutOfScopeTab tab={activeTab} onBack={() => selectTab('video_home')} />
          )}
        </div>
      </div>

      <div className="cd-prototype-state" role="status" aria-live="polite" title={stateLine}>
        <span className="cd-prototype-state__dot" aria-hidden="true" />
        <span className="cd-prototype-state__text">{stateLine}</span>
      </div>
    </div>
  )
}
