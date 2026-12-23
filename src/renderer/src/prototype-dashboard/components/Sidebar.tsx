import { useEffect, useState } from 'react'

import {
  CatCutMark,
  FootageIcon,
  HomeIcon,
  MoonIcon,
  SunIcon,
  TextToSpeechIcon,
  VoiceCloneIcon,
} from '../icons'
import type { NavTab } from '../types'

interface SidebarProps {
  activeTab: NavTab
  onSelectTab: (tab: NavTab) => void
  onSignIn: () => void
}

function greetingForHour(hour: number): { label: string; useMoon: boolean } {
  if (hour >= 5 && hour < 12) return { label: 'Chào buổi sáng', useMoon: false }
  if (hour >= 12 && hour < 18) return { label: 'Chào buổi chiều', useMoon: false }
  if (hour >= 18 && hour < 22) return { label: 'Chào buổi tối', useMoon: true }
  return { label: 'Chào buổi tối', useMoon: true }
}

export function Sidebar({ activeTab, onSelectTab, onSignIn }: SidebarProps) {
  const [hour, setHour] = useState(() => new Date().getHours())

  useEffect(() => {
    const timer = window.setInterval(() => setHour(new Date().getHours()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const greeting = greetingForHour(hour)
  const GreetingIcon = greeting.useMoon ? MoonIcon : SunIcon
  const itemClass = (tab: NavTab) => `cd-nav-item${activeTab === tab ? ' is-active' : ''}`

  return (
    <aside className="cd-sidebar">
      <div
        className="cd-glass-card cd-account"
        role="button"
        tabIndex={0}
        aria-label="Đăng nhập (stub)"
        onClick={onSignIn}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSignIn()
          }
        }}
      >
        <div className="cd-account__top">
          <div className="cd-account__logo">
            <CatCutMark />
          </div>
          <span className="cd-account__signin">Đăng nhập</span>
        </div>
        <div className="cd-greeting">
          <GreetingIcon className="cd-icon--greeting" />
          <span>{greeting.label}</span>
        </div>
      </div>

      <nav aria-label="Điều hướng CatCut">
        <div className="cd-nav-group">
          <div className="cd-nav-label">Chỉnh sửa video</div>
          <button type="button" className={itemClass('video_home')} onClick={() => onSelectTab('video_home')}>
            <HomeIcon />
            <span>Trang chủ</span>
          </button>
        </div>

        <div className="cd-nav-group cd-nav-group--spaced">
          <div className="cd-nav-label">Voice Studio</div>
          <button type="button" className={itemClass('tts')} onClick={() => onSelectTab('tts')}>
            <TextToSpeechIcon />
            <span>Chuyển văn bản</span>
          </button>
          <button type="button" className={itemClass('clone_voices')} onClick={() => onSelectTab('clone_voices')}>
            <VoiceCloneIcon />
            <span>Nhân bản giọng nói</span>
          </button>
        </div>

        <div className="cd-nav-group cd-nav-group--spaced">
          <div className="cd-nav-label">Công cụ khác</div>
          <button type="button" className={itemClass('footage_finder')} onClick={() => onSelectTab('footage_finder')}>
            <FootageIcon />
            <span>Tìm kiếm Footage</span>
          </button>
        </div>
      </nav>
    </aside>
  )
}
