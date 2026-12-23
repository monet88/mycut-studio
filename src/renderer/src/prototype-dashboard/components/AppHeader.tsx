import { useEffect, useRef, useState } from 'react'

import type { PrototypeWindowAction } from '../../../../shared/prototype-bridge'
import {
  BellIcon,
  CatCutMark,
  CloseIcon,
  CommunityIcon,
  FeedbackIcon,
  MinusIcon,
  SettingsIcon,
  SquareIcon,
} from '../icons'

interface AppHeaderProps {
  appVersion: string
  onEvent: (message: string) => void
}

export function AppHeader({ appVersion, onEvent }: AppHeaderProps) {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!settingsOpen) return

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !settingsRef.current?.contains(event.target)) {
        setSettingsOpen(false)
      }
    }

    document.addEventListener('mousedown', closeOnOutsideClick)
    return () => document.removeEventListener('mousedown', closeOnOutsideClick)
  }, [settingsOpen])

  const openSettingsItem = (label: string) => {
    setSettingsOpen(false)
    onEvent(`${label} → stub`)
  }

  const runWindowAction = async (action: PrototypeWindowAction) => {
    const bridge = window.catcut
    if (!bridge) {
      onEvent(`${action}() → stub (không có preload IPC)`)
      return
    }

    try {
      const handled = await bridge[action]()
      onEvent(`${action}() → ${handled ? 'IPC OK' : 'IPC từ chối'}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      onEvent(`${action}() → IPC lỗi: ${message}`)
    }
  }

  return (
    <header className="cd-header" onContextMenu={(event) => event.preventDefault()}>
      <div className="cd-header__brand">
        <CatCutMark className="cd-icon--brand" />
        <span>CatCut</span>
      </div>

      <div className="cd-header__actions">
        <button
          type="button"
          className="cd-icon-btn"
          title="Cộng đồng"
          aria-label="Cộng đồng"
          onClick={() => onEvent('Cộng đồng → mở link (stub)')}
        >
          <CommunityIcon />
        </button>
        <button
          type="button"
          className="cd-icon-btn"
          title="Báo lỗi"
          aria-label="Báo lỗi"
          onClick={() => onEvent('Báo lỗi → mở dialog (stub)')}
        >
          <FeedbackIcon />
        </button>
        <button
          type="button"
          className="cd-icon-btn"
          title="Thông báo"
          aria-label="Thông báo"
          onClick={() => onEvent('Thông báo → dropdown (stub)')}
        >
          <BellIcon />
        </button>

        <div className="cd-header__settings" ref={settingsRef}>
          <button
            type="button"
            className={`cd-icon-btn${settingsOpen ? ' is-active' : ''}`}
            title="Cài đặt"
            aria-label="Cài đặt"
            aria-haspopup="menu"
            aria-expanded={settingsOpen}
            onClick={() => setSettingsOpen((open) => !open)}
          >
            <SettingsIcon />
          </button>
          {settingsOpen && (
            <div className="cd-menu cd-header__menu" role="menu">
              <button
                type="button"
                role="menuitem"
                className="cd-menu__item"
                onClick={() => openSettingsItem('Cài đặt → mở modal')}
              >
                <SettingsIcon />
                <span>Cài đặt</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="cd-menu__item"
                onClick={() => openSettingsItem('Phiên bản → mở update dialog')}
              >
                <span>Phiên bản</span>
                <span className="cd-menu__value">({appVersion})</span>
              </button>
              <div className="cd-menu__divider" />
              <button
                type="button"
                role="menuitem"
                className="cd-menu__item"
                onClick={() => openSettingsItem('Điều khoản dịch vụ')}
              >
                <span>Điều khoản dịch vụ</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="cd-menu__item"
                onClick={() => openSettingsItem('Chính sách bảo mật')}
              >
                <span>Chính sách bảo mật</span>
              </button>
            </div>
          )}
        </div>

        <div className="cd-header__separator" />

        <button
          type="button"
          className="cd-icon-btn cd-window-btn"
          title="Thu nhỏ"
          aria-label="Thu nhỏ"
          onClick={() => void runWindowAction('minimize')}
        >
          <MinusIcon className="cd-icon--window" />
        </button>
        <button
          type="button"
          className="cd-icon-btn cd-window-btn"
          title="Phóng to"
          aria-label="Phóng to"
          onClick={() => void runWindowAction('maximize')}
        >
          <SquareIcon className="cd-icon--window" />
        </button>
        <button
          type="button"
          className="cd-icon-btn cd-window-btn cd-window-btn--close"
          title="Đóng"
          aria-label="Đóng"
          onClick={() => void runWindowAction('close')}
        >
          <CloseIcon className="cd-icon--window" />
        </button>
      </div>
    </header>
  )
}
