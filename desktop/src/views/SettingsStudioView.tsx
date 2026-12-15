import React, { useEffect, useState } from 'react'
import { SettingsCategoryIcon } from '../components/FigmaIcons'
import { ActionResult, AppConfig, DiagnosticsInfo, LogEntry, PreflightResult } from '../types'

export type SettingsSection =
  | 'General'
  | 'Capture'
  | 'Audio'
  | 'Devices'
  | 'Shortcuts'
  | 'Diagnostics'

interface SettingsStudioViewProps {
  config: AppConfig
  device: PreflightResult | null
  logs: LogEntry[]
  sidebarOpen: boolean
  activeSection: SettingsSection
  onSelectSection: (section: SettingsSection) => void
  onClearLogs: () => void
  onUpdateConfig: (partial: Partial<AppConfig>) => Promise<void>
  onAction: (promise: Promise<ActionResult<unknown>>) => Promise<ActionResult<unknown>>
  onRefreshDevice: () => void
  onShowToast: (msg: string) => void
}

const SECTIONS: SettingsSection[] = [
  'General',
  'Capture',
  'Audio',
  'Devices',
  'Shortcuts',
  'Diagnostics',
]

function formatFolderShort(dirPath: string): string {
  if (!dirPath) return 'Videos / OmniCapture'
  const normalized = dirPath.replace(/\\/g, '/')
  const parts = normalized.split('/').filter(Boolean)
  if (parts.length <= 2) return parts.join(' / ')
  return `${parts[parts.length - 2]} / ${parts[parts.length - 1]}`
}

export const SettingsStudioView: React.FC<SettingsStudioViewProps> = ({
  config,
  device,
  logs,
  sidebarOpen,
  activeSection,
  onSelectSection,
  onClearLogs,
  onUpdateConfig,
  onAction,
  onRefreshDevice,
  onShowToast,
}) => {
  const [manualIp, setManualIp] = useState('')
  const [ipError, setIpError] = useState<string | null>(null)
  const [diag, setDiag] = useState<DiagnosticsInfo | null>(null)
  const [loadingDiag, setLoadingDiag] = useState(false)
  const [checkingUpdates, setCheckingUpdates] = useState(false)
  const [appInfo, setAppInfo] = useState<{ version: string; isStore: boolean }>({
    version: '3.0.0',
    isStore: false,
  })
  const [vcamStatus, setVcamStatus] = useState<{
    registered: boolean
    hklmRegistered: boolean
    obsAvailable: boolean
    active: boolean
    deviceName: string
  } | null>(null)

  const connected = device?.status === 'DEVICE CONNECTED'
  const resolvedTheme = config.theme === 'light' ? 'light' : 'dark'

  const loadDiag = async () => {
    setLoadingDiag(true)
    try {
      const res = await window.omniApi.getDiagnostics(device?.deviceId || undefined)
      setDiag(res)
    } finally {
      setLoadingDiag(false)
    }
  }

  useEffect(() => {
    window.omniApi.getAppInfo().then(setAppInfo).catch(() => {})
  }, [])

  useEffect(() => {
    if (activeSection === 'Diagnostics' || activeSection === 'Devices') {
      loadDiag()
      window.omniApi.getVirtualCamStatus().then(setVcamStatus).catch(() => {})
    }
  }, [activeSection, device?.deviceId])

  const handleBrowseFolder = async () => {
    const picked = await window.omniApi.chooseRecordingsFolder()
    if (picked) {
      await onUpdateConfig({ recordingsDir: picked })
    }
  }

  const handleConnectIp = async (e: React.FormEvent) => {
    e.preventDefault()
    const addr = manualIp.trim()
    if (!addr || !/^[\d.]+:\d+$/.test(addr)) {
      setIpError('Enter a valid IP and port, such as 192.168.1.25:5555.')
      return
    }
    setIpError(null)
    await onAction(window.omniApi.connectWirelessAddress(addr))
    onRefreshDevice()
  }

  const handleCopyDiagnostics = async () => {
    const summary = [
      `ADB: ${diag?.preflight.adbVersion || 'Unavailable'} (${diag?.preflight.adbPath || '—'})`,
      `Encoder: ${diag?.bestEncoder.displayName || '—'}`,
      `Device: ${device?.properties.model || 'Disconnected'} (${device?.status || '—'})`,
      '',
      ...logs.map(
        (l) => `[${new Date(l.timestamp).toLocaleTimeString()}] [${l.source}] ${l.message}`
      ),
    ].join('\n')
    try {
      await navigator.clipboard.writeText(summary)
      onShowToast('Details copied — you can paste diagnostics into a support request.')
    } catch {
      onShowToast('Could not copy diagnostics to clipboard.')
    }
  }

  return (
    <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
      {/* COLLAPSIBLE 288px SETTINGS NAV SIDEBAR */}
      {sidebarOpen && (
        <aside className="context-sidebar" style={{ padding: '16px 12px' }}>
          <h1
            style={{
              margin: '0 0 12px 8px',
              fontSize: 21,
              fontWeight: 700,
              letterSpacing: '-0.02em',
            }}
          >
            Settings
          </h1>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {SECTIONS.map((s) => (
              <button
                key={s}
                type="button"
                className="settings-nav-row"
                aria-current={activeSection === s ? 'true' : undefined}
                onClick={() => onSelectSection(s)}
              >
                <SettingsCategoryIcon section={s} active={activeSection === s} />
                <span>{s}</span>
              </button>
            ))}
          </div>
        </aside>
      )}

      {/* RIGHT SETTINGS CONTENT */}
      <main
        id="settings-page"
        className="scroll"
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          padding: '22px 32px 32px',
          background: 'var(--surface)',
        }}
      >
        {!sidebarOpen && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
            {SECTIONS.map((s) => (
              <button
                key={s}
                type="button"
                className={`btn ${activeSection === s ? 'primary' : ''}`}
                onClick={() => onSelectSection(s)}
                style={{ height: 30 }}
              >
                {s}
              </button>
            ))}
          </div>
        )}

        <div style={{ maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* GENERAL */}
          {activeSection === 'General' && (
            <>
              <div>
                <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
                  General
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                  Manage appearance, local storage and live preview.
                </p>
              </div>

              <div className="settings-flat-list">
                <div className="settings-row">
                  <div>
                    <h3>Appearance</h3>
                    <p>Switch between Dark and Light desktop themes.</p>
                  </div>
                  <select
                    className="sel"
                    style={{ width: 140 }}
                    aria-label="Appearance theme"
                    value={resolvedTheme}
                    onChange={(e) =>
                      onUpdateConfig({ theme: e.target.value as 'dark' | 'light' })
                    }
                  >
                    <option value="dark">Dark</option>
                    <option value="light">Light</option>
                  </select>
                </div>

                <div className="settings-row">
                  <div>
                    <h3>Recording folder</h3>
                    <p>PC and phone recordings are saved locally ({formatFolderShort(config.recordingsDir)}).</p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button type="button" className="btn" onClick={handleBrowseFolder}>
                      Browse
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => window.omniApi.openRecordingsFolder()}
                    >
                      Open
                    </button>
                  </div>
                </div>

                <div className="settings-row">
                  <div>
                    <h3>Show live window during recording</h3>
                    <p>Open the live preview alongside the recording.</p>
                  </div>
                  <input
                    type="checkbox"
                    className="sw"
                    checked={config.showPreviewDuringRecord}
                    onChange={(e) =>
                      onUpdateConfig({ showPreviewDuringRecord: e.target.checked })
                    }
                  />
                </div>

                <div className="settings-row">
                  <div>
                    <h3>Updates &amp; version</h3>
                    <p>
                      OmniCapture v{appInfo.version} ·{' '}
                      {appInfo.isStore ? 'Microsoft Store package' : 'Desktop package'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    disabled={checkingUpdates}
                    onClick={async () => {
                      setCheckingUpdates(true)
                      try {
                        const res = await window.omniApi.checkForUpdates()
                        onShowToast(res.message)
                      } finally {
                        setCheckingUpdates(false)
                      }
                    }}
                  >
                    {checkingUpdates ? 'Checking…' : 'Check for updates'}
                  </button>
                </div>

                <div className="settings-row">
                  <div>
                    <h3>Privacy &amp; permissions</h3>
                    <p>All video, camera, and audio processing stays strictly on your PC.</p>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => window.omniApi.openPrivacyPolicy()}
                  >
                    Privacy policy
                  </button>
                </div>
              </div>
            </>
          )}

          {/* CAPTURE */}
          {activeSection === 'Capture' && (
            <>
              <div>
                <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
                  Capture
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                  Set recording defaults and phone mirroring behavior.
                </p>
              </div>

              <div className="settings-flat-list">
                <div className="settings-row">
                  <div>
                    <h3>Default format</h3>
                    <p>MKV helps recover a file after an unexpected interruption.</p>
                  </div>
                  <select
                    className="sel"
                    style={{ width: 140 }}
                    value={config.defaultFormat}
                    onChange={(e) =>
                      onUpdateConfig({ defaultFormat: e.target.value as 'mp4' | 'mkv' })
                    }
                  >
                    <option value="mp4">MP4</option>
                    <option value="mkv">MKV</option>
                  </select>
                </div>

                <div className="settings-row">
                  <div>
                    <h3>Mirror max resolution</h3>
                    <p>Maximum long-edge dimension for phone mirroring.</p>
                  </div>
                  <select
                    className="sel"
                    style={{ width: 140 }}
                    value={config.maxSize}
                    onChange={(e) => onUpdateConfig({ maxSize: Number(e.target.value) })}
                  >
                    <option value={1080}>1080p</option>
                    <option value={1440}>1440p</option>
                    <option value={720}>720p</option>
                    <option value={0}>Original</option>
                  </select>
                </div>

                <div className="settings-row">
                  <div>
                    <h3>Video bitrate</h3>
                    <p>Higher bitrates improve quality and increase file size.</p>
                  </div>
                  <select
                    className="sel"
                    style={{ width: 140 }}
                    value={config.videoBitRate}
                    onChange={(e) => onUpdateConfig({ videoBitRate: e.target.value })}
                  >
                    <option value="4M">4 Mbps</option>
                    <option value="8M">8 Mbps</option>
                    <option value="12M">12 Mbps</option>
                    <option value="16M">16 Mbps</option>
                  </select>
                </div>

                <div className="settings-row">
                  <div>
                    <h3>UHID hardware mouse</h3>
                    <p>Compatibility option for remote touch and mouse input across Android phones.</p>
                  </div>
                  <input
                    type="checkbox"
                    className="sw"
                    checked={config.uhidBypass}
                    onChange={(e) => onUpdateConfig({ uhidBypass: e.target.checked })}
                  />
                </div>

                <div className="settings-row">
                  <div>
                    <h3>Phone screen off during capture</h3>
                    <p>Keep the phone display dark while capture is running.</p>
                  </div>
                  <input
                    type="checkbox"
                    className="sw"
                    checked={config.screenOffCamera}
                    onChange={(e) =>
                      onUpdateConfig({
                        screenOffCamera: e.target.checked,
                        screenOffMirror: e.target.checked,
                      })
                    }
                  />
                </div>
              </div>
            </>
          )}

          {/* AUDIO */}
          {activeSection === 'Audio' && (
            <>
              <div>
                <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
                  Audio
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                  Choose the audio sources included in PC and phone recordings.
                </p>
              </div>

              <div className="settings-flat-list">
                <div className="settings-row">
                  <div>
                    <h3>PC microphone</h3>
                    <p>Capture voice input from your default Windows microphone.</p>
                  </div>
                  <input
                    type="checkbox"
                    className="sw"
                    checked={config.capturePcMicInRecord !== false}
                    onChange={(e) =>
                      onUpdateConfig({ capturePcMicInRecord: e.target.checked })
                    }
                  />
                </div>

                <div className="settings-row">
                  <div>
                    <h3>Phone microphone</h3>
                    <p>Include live microphone audio with the phone camera feed.</p>
                  </div>
                  <input
                    type="checkbox"
                    className="sw"
                    checked={config.captureMicInCamera}
                    onChange={(e) => onUpdateConfig({ captureMicInCamera: e.target.checked })}
                  />
                </div>

                <div className="settings-row">
                  <div>
                    <h3>Device playback audio</h3>
                    <p>Include internal screen-recording audio on Android 11 or later.</p>
                  </div>
                  <input
                    type="checkbox"
                    className="sw"
                    checked={config.captureAudioInScreenRecord}
                    onChange={(e) =>
                      onUpdateConfig({ captureAudioInScreenRecord: e.target.checked })
                    }
                  />
                </div>
              </div>

              <div className="settings-callout">
                <strong>Audio routing notice</strong>
                <div style={{ marginTop: 3, color: 'var(--muted)', fontSize: 11.5 }}>
                  Audio toggles stay synced with the Capture sidebar and take effect on your next recording.
                </div>
              </div>
            </>
          )}

          {/* DEVICES */}
          {activeSection === 'Devices' && (
            <>
              <div>
                <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
                  Devices &amp; Wi-Fi ADB
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                  Connect an Android phone and manage its camera connection.
                </p>
              </div>

              <div
                className="card"
                style={{
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className={`badge-pill ${connected ? 'connected' : ''}`}>
                    {connected
                      ? `${device?.properties.model || 'Android'} Connected`
                      : 'No Phone Connected'}
                  </span>
                  <span className={`badge-pill ${vcamStatus?.hklmRegistered ? 'accent' : ''}`}>
                    {vcamStatus?.hklmRegistered
                      ? 'OmniCapture Camera Ready'
                      : vcamStatus?.obsAvailable
                      ? 'Chrome & OBS Cam Ready'
                      : 'Virtual Cam Standby'}
                  </span>
                </div>
                <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                  {device?.isWireless ? 'Wi-Fi ADB' : 'USB Debugging'}
                </span>
              </div>

              <div className="settings-flat-list">
                <div className="settings-row">
                  <div>
                    <h3>
                      {connected
                        ? `${device?.properties.model || 'Android device'} (${device?.isWireless ? 'Wi-Fi' : 'USB'})`
                        : 'No phone connected'}
                    </h3>
                    <p>
                      {connected
                        ? `Battery ${device?.battery.level || '—'} · Android ${device?.properties.androidVersion || '—'}`
                        : 'Connect via USB with USB debugging enabled, then scan.'}
                    </p>
                  </div>
                  <button type="button" className="btn primary" onClick={onRefreshDevice}>
                    Scan
                  </button>
                </div>

                <div className="settings-row">
                  <div>
                    <h3>Wireless ADB</h3>
                    <p>Switch a connected USB device to Wi-Fi or return it to USB.</p>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn"
                      disabled={!connected || device?.isWireless}
                      onClick={() => onAction(window.omniApi.enableWireless(device?.deviceId || undefined))}
                    >
                      Switch to Wi-Fi
                    </button>
                    <button
                      type="button"
                      className="btn"
                      disabled={!connected || !device?.isWireless}
                      onClick={() => onAction(window.omniApi.disableWireless(device?.deviceId || undefined))}
                    >
                      Reset to USB
                    </button>
                  </div>
                </div>

                <div className="settings-row">
                  <div>
                    <h3>Connect by IP address</h3>
                    <p>Enter an IP address and port for the Android device.</p>
                    {ipError && (
                      <p style={{ color: 'var(--danger-text)', marginTop: 4 }}>{ipError}</p>
                    )}
                  </div>
                  <form onSubmit={handleConnectIp} style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      className="input"
                      placeholder="192.168.1.25:5555"
                      value={manualIp}
                      onChange={(e) => {
                        setManualIp(e.target.value)
                        setIpError(null)
                      }}
                      style={{ width: 180 }}
                    />
                    <button type="submit" className="btn primary">
                      Connect
                    </button>
                  </form>
                </div>

                <div className="settings-row">
                  <div>
                    <h3>Release camera sensor lock</h3>
                    <p>Use when an app is holding the phone camera open.</p>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    disabled={!connected}
                    onClick={() =>
                      onAction(window.omniApi.releaseCameraLock(device?.deviceId || undefined))
                    }
                  >
                    Release camera
                  </button>
                </div>

                <div className="settings-row">
                  <div>
                    <h3>Virtual webcam (Zoom, Chrome &amp; Meet)</h3>
                    <p>
                      {vcamStatus?.hklmRegistered
                        ? 'OmniCapture Camera registered system-wide (+ OBS Virtual Camera bridge).'
                        : vcamStatus?.obsAvailable
                        ? 'Select OBS Virtual Camera in Zoom/Chrome, or enable OmniCapture Camera system-wide.'
                        : 'Enable OmniCapture Camera system-wide so Zoom and browsers list it.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn primary"
                    onClick={async () => {
                      await onAction(window.omniApi.registerVirtualCamSystem())
                      const next = await window.omniApi.getVirtualCamStatus()
                      setVcamStatus(next)
                    }}
                  >
                    {vcamStatus?.hklmRegistered ? 'Re-register' : 'Enable in Zoom'}
                  </button>
                </div>
              </div>
            </>
          )}

          {/* SHORTCUTS */}
          {activeSection === 'Shortcuts' && (
            <>
              <div>
                <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
                  Shortcuts
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                  Studio commands and live scrcpy hotkeys. Use the left Alt key.
                </p>
              </div>

              <div className="settings-flat-list">
                {[
                  { title: 'Start or stop recording', sub: '', keys: 'Ctrl + R' },
                  { title: 'Pause mirror or camera stream', sub: '', keys: 'Alt + Z' },
                  { title: 'Resume stream', sub: '', keys: 'Alt + Shift + Z' },
                  { title: 'Turn phone screen off', sub: 'Keeps recording.', keys: 'Alt + O' },
                  { title: 'Turn phone screen on', sub: '', keys: 'Alt + Shift + O' },
                  { title: 'Toggle fullscreen', sub: '', keys: 'Alt + F' },
                  { title: 'Phone Home / Back / Recents', sub: '', keys: 'Alt + H / B / S' },
                  { title: 'Rotate device screen', sub: '', keys: 'Alt + R' },
                ].map((item) => (
                  <div key={item.title} className="settings-row" style={{ minHeight: 48 }}>
                    <div>
                      <h3>{item.title}</h3>
                      {item.sub && <p>{item.sub}</p>}
                    </div>
                    <kbd>{item.keys}</kbd>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* DIAGNOSTICS */}
          {activeSection === 'Diagnostics' && (
            <>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
                    Diagnostics &amp; activity log
                  </h2>
                  <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                    Inspect capture tools, phone camera capabilities and engine output.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn"
                  disabled={loadingDiag}
                  onClick={loadDiag}
                >
                  {loadingDiag ? 'Refreshing…' : 'Refresh'}
                </button>
              </div>

              <div className="settings-flat-list">
                <div className="settings-row">
                  <div>
                    <h3>ADB &amp; scrcpy</h3>
                    <p>Android device connection and screen mirroring.</p>
                  </div>
                  <span className="badge-pill accent">
                    {diag?.preflight.adbVersion ? `ADB ${diag.preflight.adbVersion}` : 'Checking…'}
                  </span>
                </div>

                <div className="settings-row">
                  <div>
                    <h3>FFmpeg GPU encoder</h3>
                    <p>Video encoding for local recordings.</p>
                  </div>
                  <span className="badge-pill accent">
                    {diag?.bestEncoder.displayName || 'Detecting…'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div className="card" style={{ padding: 14 }}>
                  <h4 style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 700 }}>
                    Camera2 sensors
                  </h4>
                  <pre
                    className="scroll"
                    style={{
                      margin: 0,
                      fontSize: 11.5,
                      color: 'var(--muted)',
                      fontFamily: 'inherit',
                      whiteSpace: 'pre-wrap',
                      maxHeight: 130,
                    }}
                  >
                    {diag?.camerasOutput || 'Connect a phone to list sensors.'}
                  </pre>
                </div>

                <div className="card" style={{ padding: 14 }}>
                  <h4 style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 700 }}>
                    Camera resolutions
                  </h4>
                  <pre
                    className="scroll"
                    style={{
                      margin: 0,
                      fontSize: 11.5,
                      color: 'var(--muted)',
                      fontFamily: 'inherit',
                      whiteSpace: 'pre-wrap',
                      maxHeight: 130,
                    }}
                  >
                    {diag?.cameraSizesOutput || 'Connect a phone to list resolutions.'}
                  </pre>
                </div>
              </div>

              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 10,
                  }}
                >
                  <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>In-app engine log</h3>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="btn" onClick={handleCopyDiagnostics}>
                      Copy details
                    </button>
                    <button type="button" className="btn" onClick={onClearLogs}>
                      Clear log
                    </button>
                  </div>
                </div>

                <div
                  className="card scroll"
                  style={{
                    padding: 14,
                    minHeight: 100,
                    maxHeight: 180,
                    fontSize: 11.5,
                    color: 'var(--muted)',
                  }}
                >
                  {logs.length === 0 ? (
                    <span>No engine logs yet.</span>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      {logs.map((entry) => (
                        <div key={entry.id} style={{ lineHeight: 1.4 }}>
                          <span style={{ color: 'var(--muted)', marginRight: 8 }}>
                            {new Date(entry.timestamp).toLocaleTimeString()}
                          </span>
                          <span
                            style={{
                              color:
                                entry.level === 'error'
                                  ? 'var(--danger-text)'
                                  : entry.level === 'success'
                                  ? 'var(--accent)'
                                  : 'var(--text)',
                              marginRight: 8,
                              fontWeight: 600,
                            }}
                          >
                            [{entry.source}]
                          </span>
                          <span style={{ color: 'var(--text)' }}>{entry.message}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
