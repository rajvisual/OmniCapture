import React, { useCallback, useEffect, useState } from 'react'
import { NavigationRail } from './components/NavigationRail'
import { ConnectionGuide } from './components/ConnectionGuide'
import './guidance.css'
import { SpotlightTour } from './components/SpotlightTour'
import { DesktopMenuAction, StudioTitleBar } from './components/StudioTitleBar'
import {
  ActionResult,
  ActiveSessionInfo,
  AppConfig,
  LogEntry,
  NavTab,
  PreflightResult,
  RecordingItem,
  VirtualCamStatus,
} from './types'
import { CaptureStudioView } from './views/CaptureStudioView'
import { LibraryStudioView } from './views/LibraryStudioView'
import { SettingsSection, SettingsStudioView } from './views/SettingsStudioView'

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('capture')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('General')
  const [libraryViewMode, setLibraryViewMode] = useState<'list' | 'grid'>(() =>
    localStorage.getItem('library.view') === 'grid' ? 'grid' : 'list')
  useEffect(() => { localStorage.setItem('library.view', libraryViewMode) }, [libraryViewMode])
  const [selectedRecordingPath, setSelectedRecordingPath] = useState('')

  const [config, setConfig] = useState<AppConfig | null>(null)
  const [device, setDevice] = useState<PreflightResult | null>(null)
  const [sessions, setSessions] = useState<ActiveSessionInfo[]>([])
  const [recordings, setRecordings] = useState<RecordingItem[]>([])
  const [diskFreeBytes, setDiskFreeBytes] = useState(0)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [webcam, setWebcam] = useState<VirtualCamStatus | null>(null)
  const [preparing, setPreparing] = useState(false)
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
  const [scanFailed,setScanFailed] = useState(false)
  const [appInfo, setAppInfo] = useState<{ version: string; isStore: boolean }>({
    version: '3.0.4',
    isStore: false,
  })

  const toastTimer = React.useRef<number>()
  const showToast = useCallback((msg: string) => {
    window.clearTimeout(toastTimer.current)
    setToastMsg(msg)
    toastTimer.current = window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev))
    }, 3200)
  }, [])

  const refreshDevice = useCallback(async (silent = false) => {
    if (!silent) setIsScanning(true)
    try {
      const res = await window.omniApi.getDeviceStatus()
      setDevice(res)
      setScanFailed(false)
    } catch {
      setScanFailed(true)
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
        setOnboardingOpen(true)
      }
    })
    window.omniApi.getAppInfo().then(setAppInfo).catch(() => {})
    window.omniApi.getSessions().then(setSessions)
    window.omniApi.isMaximized().then(setIsMaximized)
    window.omniApi.getDiagnostics().then((d) => setDiskFreeBytes(d.diskFreeBytes))
    refreshDevice()
    refreshRecordings()

    window.omniApi.getVirtualCamStatus().then(setWebcam).catch(() => {})
    const offCamera = window.omniApi.onVirtualCamChange(setWebcam)
    const offWin = window.omniApi.onWindowState(setIsMaximized)
    const offSess = window.omniApi.onSessionsUpdate((next) => {
      setSessions(next)
      refreshRecordings()
    })
    const offLog = window.omniApi.onLog((entry) => {
      if ((entry.source === 'stream' || entry.source === 'recorder') &&
          /Windows playback|Low disk space|Phone .*audio|recording source disconnected|No fresh keyframe|Recording interrupted/.test(entry.message)) {
        showToast(entry.message)
      }
      if (entry.source === 'vcam' && entry.level === 'error') showToast(entry.message)
      setLogs((prev) => [...prev.slice(-150), entry])
    })

    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || document.fullscreenElement || document.querySelector('dialog[open], [aria-modal="true"], .lib-dialog')) return
      if (e.repeat || e.altKey || e.shiftKey) return
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault()
        setSettingsSection('Shortcuts')
        setSettingsOpen(true)
        return
      }
      if (!e.ctrlKey && !e.metaKey && (e.key === '1' || e.key === '2')) {
        if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('input, textarea, select, video'))) return
        e.preventDefault()
        setActiveTab(e.key === '1' ? 'capture' : 'library')
        if (e.key === '2') void refreshRecordings()
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault()
        setSettingsOpen(true)
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        setSidebarOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onGlobalKey)

    const poll = window.setInterval(() => refreshDevice(true), 4000)
    return () => {
      offCamera()
      offWin()
      offSess()
      offLog()
      window.removeEventListener('keydown', onGlobalKey)
      window.clearInterval(poll)
    }
  }, [refreshDevice, refreshRecordings])

  useEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: light)')
    const sync = () => {
      const light = config?.theme === 'system' ? system.matches : config?.theme === 'light'
      document.documentElement.dataset.theme = light ? 'light' : 'dark'
    }
    sync()
    system.addEventListener('change', sync)
    return () => system.removeEventListener('change', sync)
  }, [config?.theme])

  useEffect(() => {
    if (settingsOpen && (wifiModalOpen || helpModalOpen || aboutModalOpen || onboardingOpen)) setSettingsOpen(false)
  }, [settingsOpen, wifiModalOpen, helpModalOpen, aboutModalOpen, onboardingOpen])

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

  const startTour = () => {
    setHelpModalOpen(false)
    setOnboardingOpen(true)
  }
  const finishTour = (guide=false) => {
    setOnboardingOpen(false)
    if (!config?.onboardingCompleted) void handleUpdateConfig({onboardingCompleted:true})
    if (guide) setHelpModalOpen(true)
  }
  const demoOnly = onboardingOpen && (!config?.onboardingCompleted || activeTab==='library') &&
    !isRecording && !preparing && !webcam?.active

  const handleMenuAction = async (action: DesktopMenuAction) => {
    if (action === 'go-capture') {
      setActiveTab('capture')
    } else if (action === 'go-library') {
      setActiveTab('library')
      refreshRecordings()
    } else if (action === 'go-settings') {
      setSettingsOpen(true)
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
      setSettingsOpen(true)
    } else if (action === 'settings-audio') {
      setSettingsSection('Audio')
      setSettingsOpen(true)
    } else if (action === 'settings-general') {
      setSettingsSection('General')
      setSettingsOpen(true)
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
      setSettingsOpen(true)
    } else if (action === 'demo-tour') {
      startTour()
    } else if (action === 'help-connection') {
      setHelpModalOpen(true)
    } else if (action === 'help-diagnostics') {
      setSettingsSection('Diagnostics')
      setSettingsOpen(true)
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

        {(activeTab === 'capture' || onboardingOpen || isRecording || preparing || webcam?.active) && (
          <div style={{ display: activeTab === 'capture' || onboardingOpen ? 'contents' : 'none' }}>
          <CaptureStudioView
            onQuality={() => {
              setSettingsSection(['pc-screen','phone-screen'].includes(config.captureMode) ? 'Capture' : 'Camera')
              setSettingsOpen(true)
            }}
            webcam={webcam}
            onWebcamChange={setWebcam}
            demoOnly={demoOnly}
            visible={activeTab === 'capture' && !demoOnly}
            preparing={preparing}
            onPreparingChange={setPreparing}
            device={device}
            config={demoOnly ? {...config,captureMode:'pc-screen'} : config}
            sessions={sessions}
            diskFreeBytes={diskFreeBytes}
            isScanning={isScanning}
            sidebarOpen={sidebarOpen || onboardingOpen}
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
              setSettingsOpen(true)
            }}
            onShowToast={showToast}
          />
          </div>
        )}

        {activeTab === 'library' && (
          <div style={{display:onboardingOpen?'none':'contents'}}>
          <LibraryStudioView
            covered={settingsOpen || helpModalOpen || aboutModalOpen || onboardingOpen || wifiModalOpen}
            recordings={recordings.filter(file => !sessions.some(session => session.outputFiles.includes(file.path)))}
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
          </div>
        )}

        {settingsOpen && (
          <SettingsStudioView
            config={config}
            device={device}
            logs={logs}
            onDismiss={() => setSettingsOpen(false)}
            toast={toastMsg}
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
        <div role="dialog" aria-modal="true"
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
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Connect over Wi-Fi</h3>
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
                  setSettingsOpen(true)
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

      {helpModalOpen && <ConnectionGuide device={device} failed={scanFailed} scanning={isScanning}
        scan={()=>refreshDevice()} close={()=>setHelpModalOpen(false)} tour={startTour}
        settings={section=>{
          setHelpModalOpen(false)
          setSettingsSection(section)
          setSettingsOpen(true)
        }}/>}
      {onboardingOpen && <SpotlightTour finish={finishTour}/>}

      {/* ABOUT MODAL */}
      {aboutModalOpen && (
        <div role="dialog" aria-modal="true"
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
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>OmniCapture Desktop</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)', lineHeight: 1.55 }}>
              Version {appInfo.version} · Revision 20 · {appInfo.isStore ? 'Microsoft Store' : 'Desktop Edition'} ·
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

      {toastMsg && !settingsOpen && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: 24,
            maxWidth: 'min(560px,90vw)',
            overflowWrap: 'anywhere',
            pointerEvents: 'none',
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
