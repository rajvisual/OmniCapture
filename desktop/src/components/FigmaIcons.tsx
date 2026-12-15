import React from 'react'
import { Settings } from 'lucide-react'

export const AppBrandMark: React.FC = () => (
  <svg width="20" height="20" viewBox="0 0 1024 1024" fill="none" aria-hidden="true">
    <g transform="translate(512 512) scale(1.00634) translate(-512 -460)">
      <path
        fill="var(--brand-ring)"
        stroke="var(--brand-ring)"
        strokeWidth="24"
        strokeLinejoin="round"
        d="M249.265 560.852 A278.000 278.000 0 0 1 270.800 331.773 A86.000 86.000 0 0 0 391.812 219.323 A278.000 278.000 0 0 1 774.735 560.852 A318.000 318.000 0 0 0 663.704 460.519 A152.000 152.000 0 0 0 360.296 460.519 A318.000 318.000 0 0 0 249.265 560.852 Z"
      />
      <circle cx="315" cy="258" r="58" fill="var(--brand-ring)" />
      <path
        fill="var(--primary-button)"
        d="M251.5 740 A28 28 0 0 1 223.65 709 A290 290 0 0 1 800.35 709 A28 28 0 0 1 772.5 740 L677.65 740 A28 28 0 0 1 650.04 716.67 A140 140 0 0 0 373.96 716.67 A28 28 0 0 1 346.35 740 Z"
      />
    </g>
  </svg>
)

export const SidebarToggleIcon: React.FC = () => (
  <svg width="14" height="13" viewBox="0 0 15.5 14.5" fill="none" aria-hidden="true">
    <path
      d="M5.75 0.75V13.75M0.75 0.75H14.75V13.75H0.75V0.75Z"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

export const CaptureRailIcon: React.FC<{ active?: boolean }> = ({ active }) =>
  active ? (
    <svg width="16" height="14" viewBox="0 0 18 16.3333" fill="none" aria-hidden="true">
      <path
        d="M0.666667 3.16667H4L5.66667 0.666667H12.3333L14 3.16667H17.3333V15.6667H0.666667V3.16667ZM9 5.66667C7.15905 5.66667 5.66667 7.15905 5.66667 9C5.66667 10.8409 7.15905 12.3333 9 12.3333C10.8409 12.3333 12.3333 10.8409 12.3333 9C12.3333 7.15905 10.8409 5.66667 9 5.66667Z"
        fill="var(--accent)"
        fillRule="evenodd"
        clipRule="evenodd"
      />
    </svg>
  ) : (
    <svg width="16" height="14" viewBox="0 0 18 16.3333" fill="none" aria-hidden="true">
      <path
        d="M0.666667 3.16667H4L5.66667 0.666667H12.3333L14 3.16667H17.3333V15.6667H0.666667V3.16667ZM9 5.66667C7.15905 5.66667 5.66667 7.15905 5.66667 9C5.66667 10.8409 7.15905 12.3333 9 12.3333C10.8409 12.3333 12.3333 10.8409 12.3333 9C12.3333 7.15905 10.8409 5.66667 9 5.66667Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )

export const LibraryRailIcon: React.FC<{ active?: boolean }> = ({ active }) =>
  active ? (
    <svg width="16" height="12" viewBox="0 0 18 13" fill="none" aria-hidden="true">
      <path
        d="M0 0.5H6L7.8 2.2H18V12.5H0V0.5Z"
        fill="var(--accent)"
        fillRule="evenodd"
        clipRule="evenodd"
      />
    </svg>
  ) : (
    <svg width="16" height="12" viewBox="0 0 18 13" fill="none" aria-hidden="true">
      <path
        d="M0.666667 0.666667H6.5L8.16667 2.33333H17.3333V12.3333H0.666667V0.666667Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )

export const SettingsRailIcon: React.FC<{ active?: boolean }> = ({ active }) => (
  <Settings
    size={17}
    strokeWidth={active ? 2.15 : 1.75}
    style={{ color: active ? 'var(--accent)' : 'currentColor' }}
    aria-hidden="true"
  />
)

export const HelpRailIcon: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden="true">
    <path
      d="M6.5 6.5C6.5 5.1 7.6 3.8 9 3.8C10.4 3.8 11.5 4.9 11.5 6.3C11.5 7.2 11 7.9 10.3 8.3C9 9 9 9.8 9 10.7M9 13.2H9.08M17.3333 9C17.3333 13.6024 13.6024 17.3333 9 17.3333C4.39763 17.3333 0.666667 13.6024 0.666667 9C0.666667 4.39763 4.39763 0.666667 9 0.666667C13.6024 0.666667 17.3333 4.39763 17.3333 9Z"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

export const SearchIcon: React.FC = () => (
  <svg width="13" height="13" viewBox="0 0 13.5 13.5" fill="none" aria-hidden="true" style={{ color: 'var(--muted)' }}>
    <path
      d="M9.25 9.25L12.75 12.75M10.75 5.75C10.75 8.51142 8.51142 10.75 5.75 10.75C2.98858 10.75 0.75 8.51142 0.75 5.75C0.75 2.98858 2.98858 0.75 5.75 0.75C8.51142 0.75 10.75 2.98858 10.75 5.75Z"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

export const FolderLavenderIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={Math.round(size * 0.72)}
    viewBox="0 0 15.8333 11.0833"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M0 0H5.54167L7.125 1.58333H15.8333V11.0833H0V0Z"
      fillRule="evenodd"
      clipRule="evenodd"
      fill="var(--accent)"
    />
  </svg>
)

export const PcMonitorIcon: React.FC = () => (
  <svg width="15" height="14" viewBox="0 0 18 16" fill="none" aria-hidden="true">
    <rect
      x="1.25"
      y="1.25"
      width="15.5"
      height="10.5"
      rx="1.75"
      stroke="currentColor"
      strokeWidth="1.4"
    />
    <path
      d="M6.25 14.75H11.75M9 11.75V14.75"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </svg>
)

export const PhoneOutlineIcon: React.FC<{ width?: number; height?: number }> = ({
  width = 11,
  height = 17,
}) => (
  <svg width={width} height={height} viewBox="0 0 10.7667 17.1" fill="none" aria-hidden="true">
    <path
      d="M3.8 13.3H6.96667M0.633333 0.633333H10.1333V16.4667H0.633333V0.633333Z"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

export const MicIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={Math.round(size * 0.7)} height={size} viewBox="0 0 11.3333 18" fill="none" aria-hidden="true">
    <path
      d="M0.666667 8.16667V9C0.666667 11.7614 2.90524 14 5.66667 14M5.66667 14C8.42809 14 10.6667 11.7614 10.6667 9V8.16667M5.66667 14V17.3333M5.66667 17.3333H3.16667M5.66667 17.3333H8.16667M3.16667 3.16667C3.16667 1.78595 4.28595 0.666667 5.66667 0.666667C7.04738 0.666667 8.16667 1.78595 8.16667 3.16667V9C8.16667 10.3807 7.04738 11.5 5.66667 11.5C4.28595 11.5 3.16667 10.3807 3.16667 9V3.16667Z"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

export const SpeakerIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M2.5 6.2H5.4L9.2 3.1V12.9L5.4 9.8H2.5V6.2ZM11.7 5.2C12.6 6 13 7 13 8C13 9 12.6 10 11.7 10.8"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

export const ListIcon: React.FC = () => (
  <svg width="13" height="9" viewBox="0 0 14.5 9.5" fill="none" aria-hidden="true">
    <path
      d="M3.75 0.75H13.75M3.75 4.75H13.75M3.75 8.75H13.75M0.75 0.75H0.85M0.75 4.75H0.85M0.75 8.75H0.85"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

export const GridIcon: React.FC = () => (
  <svg width="12" height="12" viewBox="0 0 13.5 13.5" fill="none" aria-hidden="true">
    <path
      d="M0.75 0.75H5.75V5.75H0.75V0.75ZM7.75 0.75H12.75V5.75H7.75V0.75ZM0.75 7.75H5.75V12.75H0.75V7.75ZM7.75 7.75H12.75V12.75H7.75V7.75Z"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

export const RefreshIcon: React.FC = () => (
  <svg width="13" height="13" viewBox="0 0 12.6963 13.5" fill="none" aria-hidden="true">
    <path
      d="M11.9462 3.75C10.9 1.9 8.9 0.75 6.65 0.75C3.4 0.75 0.75 3.4 0.75 6.75C0.75 10.1 3.4 12.75 6.65 12.75C8.9 12.75 10.9 11.6 11.9462 9.75M11.9462 0.75V4.75H7.94615"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

export const FullscreenIcon: React.FC = () => (
  <svg width="13" height="13" viewBox="0 0 14.35 14.35" fill="none" aria-hidden="true">
    <path
      d="M4.35 0.8H0.8V4.34M10.01 0.8H13.55V4.34M0.8 10.01V13.55H4.35M13.55 10.01V13.55H10.01"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

export const PlayBadgeIcon: React.FC = () => (
  <span
    style={{
      width: 40,
      height: 40,
      borderRadius: '50%',
      background: 'var(--accent)',
      color: 'var(--accent-ink)',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <svg width="12" height="14" viewBox="0 0 12 14" fill="none" aria-hidden="true" style={{ marginLeft: 2 }}>
      <path d="M1 1L11 7L1 13V1Z" fill="currentColor" />
    </svg>
  </span>
)

export const SettingsCategoryIcon: React.FC<{
  section: 'General' | 'Capture' | 'Audio' | 'Devices' | 'Shortcuts' | 'Diagnostics'
  active?: boolean
}> = ({ section, active }) => {
  if (section === 'General') {
    return <SettingsRailIcon active={active} />
  }
  if (section === 'Capture') {
    return <CaptureRailIcon active={active} />
  }
  if (section === 'Audio') {
    return <MicIcon size={15} />
  }
  if (section === 'Devices') {
    return <PhoneOutlineIcon width={10} height={15} />
  }
  if (section === 'Shortcuts') {
    return (
      <svg width="16" height="12" viewBox="0 0 18 13" fill="none" aria-hidden="true">
        <path
          d="M4 4H4.83333M8.16667 4H9M12.3333 4H13.1667M4.83333 9H13.1667M0.666667 0.666667H17.3333V12.3333H0.666667V0.666667Z"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  return (
    <svg width="16" height="11" viewBox="0 0 18 11.3333" fill="none" aria-hidden="true">
      <path
        d="M2.33333 6.5H5.66667L7.33333 3.16667L9.83333 9L11.5 4.83333H15.6667M0.666667 10.6667V0.666667H17.3333V10.6667H0.666667Z"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
