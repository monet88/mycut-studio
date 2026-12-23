import type { DashboardProject, ProjectSort } from './types'

export function lastActivityTimestamp(project: DashboardProject): number {
  const timestamp = (value?: string): number => {
    if (!value) return 0
    const parsed = new Date(value).getTime()
    return Number.isFinite(parsed) ? parsed : 0
  }

  return Math.max(
    timestamp(project.lastOpenedAt),
    timestamp(project.updatedAt),
    timestamp(project.createdAt),
  )
}

export function filterAndSortProjects(
  projects: DashboardProject[],
  searchQuery: string,
  sortBy: ProjectSort,
): DashboardProject[] {
  const query = searchQuery.toLowerCase()
  const filtered = projects.filter((project) => project.name.toLowerCase().includes(query))

  return [...filtered].sort((left, right) => {
    switch (sortBy) {
      case 'modified_desc':
        return lastActivityTimestamp(right) - lastActivityTimestamp(left)
      case 'modified_asc':
        return lastActivityTimestamp(left) - lastActivityTimestamp(right)
      case 'name_asc':
        return left.name.localeCompare(right.name)
      case 'duration_desc':
        return (right.duration ?? 0) - (left.duration ?? 0)
    }
  })
}

export function formatDuration(duration = 0): string {
  const safeDuration = Math.max(0, duration)
  const minutes = Math.floor(safeDuration / 60)
  const seconds = Math.floor(safeDuration % 60)
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function formatUpdatedAt(value?: string): string {
  if (!value) return 'Vừa xong'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Vừa xong'

  return date.toLocaleDateString('vi-VN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

export function hasOnlyMissingMedia(project: DashboardProject): boolean {
  const allMissing = (items: DashboardProject['mediaAssets']): boolean =>
    Array.isArray(items) && items.length > 0 && items.every((item) => item.isMissing || item.mediaLost)

  return allMissing(project.mediaAssets) || allMissing(project.overlayClips)
}
