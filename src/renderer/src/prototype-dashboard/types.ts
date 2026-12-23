export type NavTab = 'video_home' | 'tts' | 'clone_voices' | 'footage_finder'

export type ProjectSort = 'modified_desc' | 'modified_asc' | 'name_asc' | 'duration_desc'

export type ProjectViewMode = 'grid' | 'list'

export interface ProjectMediaRef {
  isMissing?: boolean
  mediaLost?: boolean
}

/** Subset of the project-list contract consumed by the Dashboard screen. */
export interface DashboardProject {
  id: string
  name: string
  thumbnailUrl?: string
  duration?: number
  sizeFormatted?: string
  createdAt?: string
  updatedAt?: string
  lastOpenedAt?: string
  mediaAssets?: ProjectMediaRef[]
  overlayClips?: ProjectMediaRef[]
}

export type ProjectMenuAction = 'rename' | 'duplicate' | 'clearCache' | 'delete'
