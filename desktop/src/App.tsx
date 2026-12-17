import React, { useCallback, useEffect, useState } from 'react'
import { NavigationRail } from './components/NavigationRail'
import { DesktopMenuAction, StudioTitleBar } from './components/StudioTitleBar'
import {
  ActionResult,
  ActiveSessionInfo,
  AppConfig,
  LogEntry,
  NavTab,
  PreflightResult,
  RecordingItem,
} from './types'
import { CaptureStudioView } from './views/CaptureStudioView'
import { LibraryStudioView } from './views/LibraryStudioView'
import { SettingsSection, SettingsStudioView } from './views/SettingsStudioView'

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('capture')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('General')
  const [libraryViewMode, setLibraryViewMode] = useState<'list' | 'grid'>('list')
  const [selectedRecordingPath, setSelectedRecordingPath] = useState('')

  const [config, setConfig] = useState<AppConfig | null>(null)
  const [device, setDevice] = useState<PreflightResult | null>(null)
  const [sessions, setSessions] = useState<ActiveSessionInfo[]>([])
  const [recordings, setRecordings] = useState<RecordingItem[]>([])
  const [diskFreeBytes, setDiskFreeBytes] = useState(0)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [isScanning, setIsScanning] = useState(false)
  const [isMaximized, setIsMaximized] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  // Shared Modals
  const [wifiModalOpen, setWifiModalOpen] = useState(false)
  const [wifiIpInput, setWifiIpInput] = useState('')
  const [wifiIpError, setWifiIpError] = useState<string | null>(null)
  const [helpModalOpen, setHelpModalOpen] = useState(false)
  const [aboutModalOpen, setAboutModalOpen] = useState(false)
  const [onboardingOpen, setOnboardingOpen] = useState(false)
  const [onboardingStep, setOnboardingStep] = useState(0)
  const [appInfo, setAppInfo] = useState<{ version: string; isStore: boolean }>({
    version: '3.0.0',
    isStore: false,
  })

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg)
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev))
    }, 3200)
  }, [])

  const refreshDevice = useCallback(async (silent = false) => {
    if (!silent) setIsScanning(true)
    try {
      const res = await window.omniApi.getDeviceStatus()
      setDevice(res)
    } finally {
      if (!silent) setIsScanning(false)
    }
  }, [])

  const refreshRecordings = useCallback(async () => {
    const list = await window.omniApi.listRecordings()
    setRecordings(list)
    setSelectedRecordingPath((prev) => {
      if (prev && list.some((r) => r.path === prev)) return prev
      return list[0]?.path || ''
    })
  }, [])

  useEffect(() => {
    window.omniApi.getConfig().then((cfg) => {
      setConfig(cfg)
      if (!cfg.onboardingCompleted) {
        setOnboardingStep(0)
        setOnboardingOpen(true)
      }
    })
    window.omniApi.getAppInfo().then(setAppInfo).catch(() => {})
    window.omniApi.getSessions().then(setSessions)
    window.omniApi.isMaximized().then(setIsMaximized)
    window.omniApi.getDiagnostics().then((d) => setDiskFreeBytes(d.diskFreeBytes))
    refreshDevice()
    refreshRecordings()

    const offWin = window.omniApi.onWindowState(setIsMaximized)
    const offSess = window.omniApi.onSessionsUpdate((next) => {
      setSessions(next)
      refreshRecordings()
    })
    const offLog = window.omniApi.onLog((entry) => {
      setLogs((prev) => [...prev.slice(-150), entry])
    })

    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        setSidebarOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onGlobalKey)

    const poll = window.setInterval(() => refreshDevice(true), 4000)
    return () => {
      offWin()
      offSess()
      offLog()
      window.removeEventListener('keydown', onGlobalKey)
      window.clearInterval(poll)
    }
  }, [refreshDevice, refreshRecordings])

  useEffect(() => {
    const themeAttr = config?.theme === 'light' ? 'light' : 'dark'
    document.documentElement.dataset.theme = themeAttr
  }, [config?.theme])

  const handleAction = async (promise: Promise<ActionResult<unknown>>) => {
    const res = await promise
    showToast(res.message)
    refreshRecordings()
    return res
  }

  const handleUpdateConfig = async (partial: Partial<AppConfig>) => {
    const updated = await window.omniApi.updateConfig(partial)
    setConfig(updated)
    if (partial.recordingsDir) {
      refreshRecordings()
    }
  }

  const isRecording = sessions.some(
    (s) =>
      s.kind === 'record_pc' ||
      s.kind === 'record_screen' ||
      s.kind === 'record_camera' ||
      s.kind === 'dual_record' ||
      s.kind === 'phone_dual_record'
  )

  const canRecord =
    Boolean(config) &&
    (config?.captureMode === 'pc-screen' || device?.status === 'DEVICE CONNECTED')

  const handleMenuAction = async (action: DesktopMenuAction) => {
    if (action === 'go-capture') {
      setActiveTab('capture')
    } else if (action === 'go-library') {
      setActiveTab('library')
      refreshRecordings()
    } else if (action === 'go-settings') {
      setActiveTab('settings')
    } else if (action === 'toggle-sidebar') {
      setSidebarOpen((prev) => !prev)
    } else if (action === 'toggle-record') {
      setActiveTab('capture')
      window.setTimeout(() => window.dispatchEvent(new CustomEvent('omni:toggle-record')), 20)
    } else if (action === 'open-folder') {
      await window.omniApi.openRecordingsFolder()
    } else if (action === 'change-folder') {
      const picked = await window.omniApi.chooseRecordingsFolder()
      if (picked) {
        await handleUpdateConfig({ recordingsDir: picked })
      }
    } else if (action === 'exit-app') {
      await window.omniApi.closeWindow()
    } else if (action === 'rename-selected') {
      window.dispatchEvent(new CustomEvent('omni:library-rename'))
    } else if (action === 'delete-selected') {
      window.dispatchEvent(new CustomEvent('omni:library-delete'))
    } else if (action === 'settings-capture') {
      setSettingsSection('Capture')
      setActiveTab('settings')
    } else if (action === 'settings-audio') {
      setSettingsSection('Audio')
      setActiveTab('settings')
    } else if (action === 'settings-general') {
      setSettingsSection('General')
      setActiveTab('settings')
    } else if (action === 'fullscreen-preview') {
      if (activeTab !== 'capture') {
        showToast('Open Capture studio to toggle fullscreen preview.')
      } else {
        window.dispatchEvent(new CustomEvent('omni:toggle-fullscreen'))
      }
    } else if (action === 'library-list') {
      setLibraryViewMode('list')
      setActiveTab('library')
    } else if (action === 'library-grid') {
      setLibraryViewMode('grid')
      setActiveTab('library')
    } else if (action === 'help-shortcuts') {
      setSettingsSection('Shortcuts')
      setActiveTab('settings')
    } else if (action === 'help-connection') {
      setHelpModalOpen(true)
    } else if (action === 'help-diagnostics') {
      setSettingsSection('Diagnostics')
      setActiveTab('settings')
    } else if (action === 'check-updates') {
      const res = await window.omniApi.checkForUpdates()
      showToast(res.message)
    } else if (action === 'open-privacy') {
      await window.omniApi.openPrivacyPolicy()
    } else if (action === 'about') {
      setAboutModalOpen(true)
    }
  }

  const handleWifiConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const addr = wifiIpInput.trim()
    if (!addr || !/^[\d.]+:\d+$/.test(addr)) {
      setWifiIpError('Enter a valid IP and port (example: 192.168.1.25:5555).')
      return
    }
    setWifiIpError(null)
    const res = await handleAction(window.omniApi.connectWirelessAddress(addr))
    if (res.ok) {
      setWifiModalOpen(false)
      refreshDevice()
    } else {
      setWifiIpError(res.message)
    }
  }

  if (!config) {
    return (
      <div
        style={{
          height: '100vh',
          width: '100vw',
          background: '#17181B',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#A4A6B0',
        }}
      >
        Loading OmniCapture…
      </div>
    )
  }

  return (
    <div
      id="shell"
      style={{
        width: '100%',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg)',
        color: 'var(--text)',
        overflow: 'hidden',
      }}
    >
      <StudioTitleBar
        activeTab={activeTab}
        sidebarOpen={sidebarOpen}
        isMaximized={isMaximized}
        isRecording={isRecording}
        canRecord={canRecord}
        hasSelectedRecording={Boolean(selectedRecordingPath)}
        libraryViewMode={libraryViewMode}
        onToggleSidebar={() => setSidebarOpen((open) => !open)}
        onMenuAction={handleMenuAction}
      />

      <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
        <NavigationRail
          activeTab={activeTab}
          onSelectTab={(t) => {
            setActiveTab(t)
            if (t === 'library') refreshRecordings()
          }}
          onOpenHelp={() => setHelpModalOpen(true)}
        />

        {activeTab === 'capture' && (
          <CaptureStudioView
            device={device}
            config={config}
            sessions={sessions}
            diskFreeBytes={diskFreeBytes}
            isScanning={isScanning}
            sidebarOpen={sidebarOpen}
            onRefreshDevice={() => refreshDevice(false)}
            onUpdateConfig={handleUpdateConfig}
            onAction={handleAction}
            onStopSession={async (id) => {
              await handleAction(window.omniApi.stopSession(id))
            }}
            onOpenWifiModal={() => {
              setWifiIpError(null)
              setWifiModalOpen(true)
            }}
            onOpenHelpModal={() => setHelpModalOpen(true)}
            onOpenDevicesSettings={() => {
              setSettingsSection('Devices')
              setActiveTab('settings')
            }}
            onShowToast={showToast}
          />
        )}

        {activeTab === 'library' && (
          <LibraryStudioView
            recordings={recordings}
            recordingsDir={config.recordingsDir}
            diskFreeBytes={diskFreeBytes}
            sidebarOpen={sidebarOpen}
            viewMode={libraryViewMode}
            selectedPath={selectedRecordingPath}
            onSelectPath={setSelectedRecordingPath}
            onChangeViewMode={setLibraryViewMode}
            onRefresh={refreshRecordings}
            onOpenFolder={() => window.omniApi.openRecordingsFolder()}
            onGoToCapture={() => setActiveTab('capture')}
            onAction={handleAction}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsStudioView
            config={config}
            device={device}
            logs={logs}
            sidebarOpen={sidebarOpen}
            activeSection={settingsSection}
            onSelectSection={setSettingsSection}
            onClearLogs={() => setLogs([])}
            onUpdateConfig={handleUpdateConfig}
            onAction={handleAction}
            onRefreshDevice={refreshDevice}
            onShowToast={showToast}
          />
        )}
      </div>

      {/* WI-FI ADB CONNECT MODAL */}
      {wifiModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10, 11, 14, 0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 80,
          }}
          onClick={() => setWifiModalOpen(false)}
        >
          <form
            onSubmit={handleWifiConnectSubmit}
            className="card"
            style={{ width: 460, padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="cap" style={{ color: 'var(--accent)' }}>
              Wireless ADB
            </span>
            <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Connect over Wi-Fi</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
              Enter your Android device’s local IP address and ADB port (same network required).
            </p>
            <input
              type="text"
              className="input"
              placeholder="192.168.1.25:5555"
              value={wifiIpInput}
              onChange={(e) => {
                setWifiIpInput(e.target.value)
                setWifiIpError(null)
              }}
              autoFocus
            />
            {wifiIpError && <span style={{ fontSize: 12, color: 'var(--danger-text)' }}>{wifiIpError}</span>}
            <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
              <button type="submit" className="btn primary">
                Connect
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setWifiModalOpen(false)
                  setSettingsSection('Devices')
                  setActiveTab('settings')
                }}
              >
                Open Devices
              </button>
              <button type="button" className="btn" onClick={() => setWifiModalOpen(false)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CONNECTION HELP MODAL */}
      {helpModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10, 11, 14, 0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 80,
          }}
          onClick={() => setHelpModalOpen(false)}
        >
          <div
            className="card"
            style={{ width: 560, maxWidth: '94vw', padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="cap" style={{ color: 'var(--accent)' }}>
              Connection guide
            </span>
            <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>
              Connecting an Android phone
            </h3>
            <div
              style={{
                borderRadius: 10,
                overflow: 'hidden',
                border: '1px solid var(--border)',
                background: '#0B0B10',
                aspectRatio: '16 / 9',
              }}
            >
              <video
                src="./guides/android-usb-debugging.mp4"
                controls
                autoPlay
                loop
                muted
                playsInline
                style={{ width: '100%', height: '100%', display: 'block', objectFit: 'cover' }}
              />
            </div>
            <ol style={{ margin: 0, paddingLeft: 18, color: 'var(--muted)', fontSize: 13, lineHeight: 1.65 }}>
              <li>Open Settings → About phone and tap Build number 7 times to unlock Developer options.</li>
              <li>Enable USB debugging under Developer options and connect via USB cable.</li>
              <li>Unlock your phone and approve the “Allow USB debugging” dialog.</li>
              <li>On some Android phones (MIUI, HyperOS, ColorOS, or One UI), also enable “USB debugging (Security settings)” or “Disable permission monitoring” if prompted.</li>
            </ol>
            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  setHelpModalOpen(false)
                  setSettingsSection('Devices')
                  setActiveTab('settings')
                }}
              >
                Open Devices
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setHelpModalOpen(false)
                  setSettingsSection('Diagnostics')
                  setActiveTab('settings')
                }}
              >
                View Diagnostics
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setHelpModalOpen(false)
                  setOnboardingStep(0)
                  setOnboardingOpen(true)
                }}
              >
                Demo tour
              </button>
              <button type="button" className="btn" onClick={() => setHelpModalOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FIRST-RUN DEMO TOUR MODAL */}
      {onboardingOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10, 11, 14, 0.78)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 85,
          }}
        >
          <div
            className="card"
            style={{ width: 520, padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const steps = [
                {
                  badge: 'STEP 1 OF 4 · CONNECT',
                  title: 'Connect your Android phone',
                  body: 'Turn on USB debugging in Android Developer options, plug in via USB, and approve the prompt. Prefer wireless? Use Wi-Fi ADB anytime.',
                  tip: 'Tip: Click the ? button on the left rail anytime to watch the real mobile setup clip.',
                },
                {
                  badge: 'STEP 2 OF 4 · VIRTUAL WEBCAM',
                  title: 'Use your phone as a live webcam',
                  body: 'Toggle "Live phone camera" On in the Capture sidebar to stream your Android camera into Zoom, Chrome, Edge, Brave, Google Meet, or OBS.',
                  tip: 'Tip: It works independently — stay in any capture mode you want.',
                },
                {
                  badge: 'STEP 3 OF 4 · STAGE CONTROLS',
                  title: '5 capture modes & quick icon tools',
                  body: 'Switch between PC screen, Phone screen, Camera only, or Corner/Split dual overlays. Use the stage icon bar for Fit, Grid, Mirror, Lock, Snapshot, and Rotate.',
                  tip: 'Tip: Hover over any toolbar icon to see its name and shortcut.',
                },
                {
                  badge: 'STEP 4 OF 4 · PRIVATE RECORDING',
                  title: 'Record locally with Pause & Resume',
                  body: 'Press Ctrl+R to start, pause, or stop MP4/MKV recordings. Every recording and snapshot stays 100% local on your PC in your Library.',
                  tip: 'Tip: No OmniCapture account or cloud upload is ever required.',
                },
              ]
              const cur = steps[onboardingStep] || steps[0]
              const completeTour = () => {
                setOnboardingOpen(false)
                handleUpdateConfig({ onboardingCompleted: true })
              }
              return (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="cap" style={{ color: 'var(--accent)' }}>
                      {cur.badge}
                    </span>
                    <button
                      type="button"
                      className="btn"
                      onClick={completeTour}
                      style={{ padding: '4px 10px', fontSize: 12 }}
                    >
                      Skip
                    </button>
                  </div>

                  <div>
                    <h3 style={{ margin: '0 0 8px', fontSize: 20, fontWeight: 700 }}>{cur.title}</h3>
                    <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text)', lineHeight: 1.6 }}>
                      {cur.body}
                    </p>
                  </div>

                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 8,
                      background: 'var(--selected)',
                      border: '1px solid var(--banner-border)',
                      fontSize: 12.5,
                      color: 'var(--muted)',
                    }}
                  >
                    {cur.tip}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {steps.map((_, idx) => (
                        <span
                          key={idx}
                          style={{
                            width: idx === onboardingStep ? 18 : 7,
                            height: 7,
                            borderRadius: 999,
                            background: idx === onboardingStep ? 'var(--accent)' : 'var(--border)',
                            transition: 'all 0.15s ease',
                          }}
                        />
                      ))}
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
                      {onboardingStep > 0 && (
                        <button
                          type="button"
                          className="btn"
                          onClick={() => setOnboardingStep((s) => Math.max(0, s - 1))}
                        >
                          Back
                        </button>
                      )}
                      {onboardingStep < steps.length - 1 ? (
                        <button
                          type="button"
                          className="btn primary"
                          onClick={() => setOnboardingStep((s) => Math.min(steps.length - 1, s + 1))}
                        >
                          Next
                        </button>
                      ) : (
                        <button type="button" className="btn primary" onClick={completeTour}>
                          Get started
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )
            })()}
          </div>
        </div>
      )}

      {/* ABOUT MODAL */}
      {aboutModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10, 11, 14, 0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 80,
          }}
          onClick={() => setAboutModalOpen(false)}
        >
          <div
            className="card"
            style={{ width: 440, padding: 24, display: 'flex', flexDirection: 'column', gap: 10 }}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="cap" style={{ color: 'var(--accent)' }}>
              About
            </span>
            <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>OmniCapture Desktop</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)', lineHeight: 1.55 }}>
              Version {appInfo.version} · {appInfo.isStore ? 'Microsoft Store' : 'Desktop Edition'} ·
              Local-only zero-terminal PC &amp; Android screen/camera capture studio. Your
              recordings and streams stay strictly on your PC.
            </p>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 10 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={async () => {
                    const res = await window.omniApi.checkForUpdates()
                    showToast(res.message)
                  }}
                >
                  Check for updates
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => window.omniApi.openPrivacyPolicy()}
                >
                  Privacy policy
                </button>
              </div>
              <button type="button" className="btn primary" onClick={() => setAboutModalOpen(false)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMsg && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'var(--menu-bg)',
            color: 'var(--text)',
            border: '1px solid var(--border)',
            padding: '9px 16px',
            borderRadius: 10,
            boxShadow: 'var(--menu-shadow)',
            zIndex: 90,
            fontSize: 12.5,
            fontWeight: 500,
          }}
        >
          {toastMsg}
        </div>
      )}
    </div>
  )
}

export default App
