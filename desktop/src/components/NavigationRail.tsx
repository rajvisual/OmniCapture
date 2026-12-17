import React from 'react'
import { NavTab } from '../types'
import { CaptureRailIcon, HelpRailIcon, LibraryRailIcon, SettingsRailIcon } from './FigmaIcons'

interface NavigationRailProps {
  activeTab: NavTab
  onSelectTab: (tab: NavTab) => void
  onOpenHelp: () => void
}

export const NavigationRail: React.FC<NavigationRailProps> = ({
  activeTab,
  onSelectTab,
  onOpenHelp,
}) => {
  return (
    <nav className="nav-rail" aria-label="Workspace navigation">
      <div data-tour="nav-rail-main" style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
        <button
          type="button"
          className="rail-btn"
          aria-label="Capture"
          title="Capture"
          aria-current={activeTab === 'capture' ? 'page' : undefined}
          onClick={() => onSelectTab('capture')}
        >
          <span className="rail-pill">
            <CaptureRailIcon active={activeTab === 'capture'} />
          </span>
        </button>

        <button
          type="button"
          className="rail-btn"
          aria-label="Library"
          title="Recording Library"
          aria-current={activeTab === 'library' ? 'page' : undefined}
          onClick={() => onSelectTab('library')}
        >
          <span className="rail-pill">
            <LibraryRailIcon active={activeTab === 'library'} />
          </span>
        </button>

        <button
          type="button"
          className="rail-btn"
          aria-label="Settings"
          title="Settings"
          aria-current={activeTab === 'settings' ? 'page' : undefined}
          onClick={() => onSelectTab('settings')}
        >
          <span className="rail-pill">
            <SettingsRailIcon active={activeTab === 'settings'} />
          </span>
        </button>
      </div>

      <button
        type="button"
        className="rail-btn"
        aria-label="Phone connection help"
        title="Connection help & shortcuts"
        onClick={onOpenHelp}
        style={{ height: 36 }}
      >
        <span className="rail-pill" style={{ width: 32, height: 32 }}>
          <HelpRailIcon />
        </span>
      </button>
    </nav>
  )
}
