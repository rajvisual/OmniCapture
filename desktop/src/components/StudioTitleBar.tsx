import React, { useEffect, useRef, useState } from 'react'
import { NavTab } from '../types'
import { AppBrandMark, SidebarToggleIcon } from './FigmaIcons'

export type DesktopMenuAction =
  | 'go-capture'
  | 'toggle-record'
  | 'go-library'
  | 'open-folder'
  | 'change-folder'
  | 'exit-app'
  | 'rename-selected'
  | 'delete-selected'
  | 'settings-capture'
  | 'settings-audio'
  | 'settings-general'
  | 'toggle-sidebar'
  | 'go-settings'
  | 'fullscreen-preview'
  | 'library-list'
  | 'library-grid'
  | 'help-shortcuts'
  | 'help-connection'
  | 'help-diagnostics'
  | 'check-updates'
  | 'open-privacy'
  | 'about'

interface StudioTitleBarProps {
  activeTab: NavTab
  sidebarOpen: boolean
  isMaximized: boolean
  isRecording: boolean
  canRecord: boolean
  hasSelectedRecording: boolean
  libraryViewMode: 'list' | 'grid'
  onToggleSidebar: () => void
  onMenuAction: (action: DesktopMenuAction) => void
}

type OpenMenuKey = 'main' | null

export const StudioTitleBar: React.FC<StudioTitleBarProps> = ({
  activeTab,
  sidebarOpen,
  isMaximized,
  isRecording,
  canRecord,
  hasSelectedRecording,
  libraryViewMode,
  onToggleSidebar,
  onMenuAction,
}) => {
  const [openMenu, setOpenMenu] = useState<OpenMenuKey>(null)
  const barRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null)
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  const runAction = (action: DesktopMenuAction) => {
    setOpenMenu(null)
    onMenuAction(action)
  }

  return (
    <header ref={barRef} className="menu-bar drag-region">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button
          type="button"
          className="no-drag"
          onClick={() => runAction('go-capture')}
          title="OmniCapture"
          style={{
            background: 'transparent',
            border: 0,
            padding: '0 4px 0 0',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            cursor: 'pointer',
          }}
        >
          <AppBrandMark />
          <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)', letterSpacing: '-0.01em' }}>
            OmniCapture
          </span>
        </button>

        <button
          type="button"
          className="ib no-drag"
          onClick={() => {
            setOpenMenu(null)
            onToggleSidebar()
          }}
          aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          aria-pressed={sidebarOpen}
          title={sidebarOpen ? 'Hide sidebar (Ctrl+B)' : 'Show sidebar (Ctrl+B)'}
          style={{
            width: 26,
            height: 24,
            background: sidebarOpen ? 'var(--raised)' : 'transparent',
          }}
        >
          <SidebarToggleIcon />
        </button>

        <nav className="no-drag" style={{ display: 'flex', alignItems: 'center', position: 'relative' }}>
          <button
            type="button"
            className="menu-trigger"
            aria-expanded={openMenu === 'main'}
            onClick={() => setOpenMenu((m) => (m === 'main' ? null : 'main'))}
            style={{ gap: 5 }}
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M2.5 4.5H13.5M2.5 8H13.5M2.5 11.5H13.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <span>Menu</span>
          </button>

          {openMenu === 'main' && (
            <div className="menu-dropdown" style={{ left: 0, minWidth: 236 }}>
              <div className="menu-group-label">Capture &amp; Library</div>
              <button type="button" className="menu-item" onClick={() => runAction('go-capture')}>
                <span>Capture studio</span>
                <span style={{ color: 'var(--muted)' }}>1</span>
              </button>
              <button
                type="button"
                className="menu-item"
                disabled={!isRecording && !canRecord}
                onClick={() => runAction('toggle-record')}
              >
                <span>{isRecording ? 'Stop recording' : 'Start recording'}</span>
                <span style={{ color: 'var(--muted)' }}>Ctrl+R</span>
              </button>
              <button type="button" className="menu-item" onClick={() => runAction('go-library')}>
                <span>Recording library</span>
                <span style={{ color: 'var(--muted)' }}>2</span>
              </button>
              <button type="button" className="menu-item" onClick={() => runAction('open-folder')}>
                <span>Open recordings folder</span>
              </button>
              <button type="button" className="menu-item" onClick={() => runAction('change-folder')}>
                <span>Change save folder…</span>
              </button>
              <div className="menu-divider" />
              <div className="menu-group-label">View</div>
              <button type="button" className="menu-item" onClick={() => runAction('toggle-sidebar')}>
                <span>{sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}</span>
                <span style={{ color: 'var(--muted)' }}>Ctrl+B</span>
              </button>
              {activeTab === 'capture' && (
                <button type="button" className="menu-item" onClick={() => runAction('fullscreen-preview')}>
                  <span>Toggle fullscreen preview</span>
                  <span style={{ color: 'var(--muted)' }}>Alt+F</span>
                </button>
              )}
              {activeTab === 'library' && (
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => runAction(libraryViewMode === 'list' ? 'library-grid' : 'library-list')}
                >
                  <span>Switch to {libraryViewMode === 'list' ? 'Grid' : 'List'} view</span>
                </button>
              )}
              {hasSelectedRecording && (
                <>
                  <button type="button" className="menu-item" onClick={() => runAction('rename-selected')}>
                    <span>Rename selected</span>
                    <span style={{ color: 'var(--muted)' }}>F2</span>
                  </button>
                  <button type="button" className="menu-item" onClick={() => runAction('delete-selected')}>
                    <span style={{ color: 'var(--danger-text)' }}>Delete selected</span>
                    <span style={{ color: 'var(--muted)' }}>Del</span>
                  </button>
                </>
              )}
              <div className="menu-divider" />
              <div className="menu-group-label">Settings &amp; Help</div>
              <button type="button" className="menu-item" onClick={() => runAction('go-settings')}>
                <span>Settings</span>
                <span style={{ color: 'var(--muted)' }}>3</span>
              </button>
              <button type="button" className="menu-item" onClick={() => runAction('help-connection')}>
                <span>USB debugging guide</span>
              </button>
              <button type="button" className="menu-item" onClick={() => runAction('help-diagnostics')}>
                <span>Diagnostics</span>
              </button>
              <button type="button" className="menu-item" onClick={() => runAction('help-shortcuts')}>
                <span>Keyboard shortcuts</span>
              </button>
              <button type="button" className="menu-item" onClick={() => runAction('check-updates')}>
                <span>Check for updates</span>
              </button>
              <button type="button" className="menu-item" onClick={() => runAction('open-privacy')}>
                <span>Privacy policy</span>
              </button>
              <button type="button" className="menu-item" onClick={() => runAction('about')}>
                <span>About OmniCapture</span>
              </button>
              <div className="menu-divider" />
              <button type="button" className="menu-item" onClick={() => runAction('exit-app')}>
                <span>Exit</span>
                <span style={{ color: 'var(--muted)' }}>Alt+F4</span>
              </button>
            </div>
          )}
        </nav>
      </div>

      {/* Windows Caption Controls */}
      <div className="no-drag" style={{ display: 'flex', alignItems: 'center', height: '100%' }}>
        <button
          type="button"
          className="win-btn"
          aria-label="Minimize"
          title="Minimize"
          onClick={() => window.omniApi.minimizeWindow()}
        >
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <line x1="1" y1="6" x2="11" y2="6" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
          </svg>
        </button>
        <button
          type="button"
          className="win-btn"
          aria-label={isMaximized ? 'Restore' : 'Maximize'}
          title={isMaximized ? 'Restore' : 'Maximize'}
          onClick={() => window.omniApi.maximizeWindow()}
        >
          {isMaximized ? (
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M3.5 3.5V1.5H10.5V8.5H8.5" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
              <rect x="1.5" y="3.5" width="7" height="7" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <rect x="1.5" y="1.5" width="9" height="9" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
          )}
        </button>
        <button
          type="button"
          className="win-btn close"
          aria-label="Close"
          title="Close"
          onClick={() => window.omniApi.closeWindow()}
        >
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M2 2L10 10M10 2L2 10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </header>
  )
}
