import {AudioTools,LensTools} from '../components/StudioTools'
import { Search, Camera, SlidersHorizontal, Monitor, Mic, Smartphone, Keyboard, Activity, X, Cpu, Video, Palette, Folder, RefreshCw, Shield } from 'lucide-react'
import React, { useEffect, useState } from 'react'
import { CameraProfiles } from '../components/CameraProfiles'
import { ActionResult, AppConfig, DiagnosticsInfo, LogEntry, PreflightResult } from '../types'

export type SettingsSection =
  | 'General'
  | 'Profiles'
  | 'Performance'
  | 'Capture'
  | 'Camera'
  | 'Audio'
  | 'Devices'
  | 'Shortcuts'
  | 'Diagnostics'

interface SettingsStudioViewProps {
  config: AppConfig
  device: PreflightResult | null
  logs: LogEntry[]
  onDismiss: () => void
  toast: string | null
  activeSection: SettingsSection
  onSelectSection: (section: SettingsSection) => void
  onClearLogs: () => void
  onUpdateConfig: (partial: Partial<AppConfig>) => Promise<void>
  onAction: (promise: Promise<ActionResult<unknown>>) => Promise<ActionResult<unknown>>
  onRefreshDevice: () => void
  onShowToast: (msg: string) => void
}

const icons = {
  General: SlidersHorizontal, Profiles: Monitor, Camera, Capture: Video, Audio: Mic,
  Devices: Smartphone, Performance: Cpu, Shortcuts: Keyboard, Diagnostics: Activity,
}
const SECTIONS = Object.keys(icons) as SettingsSection[]

// Search aliases use the wording people tend to type, including common abbreviations.
const destinations: [SettingsSection,string,string][] = [
  ['General','Appearance','theme dark light system'],
  ['General','Recording folder','save location directory storage files'],
  ['General','Updates','version about'],
  ['General','Privacy','permissions'],
  ['Profiles','Profiles','presets meetings studio high motion wide detail'],
  ['Camera','Lens','front rear back facing'],
  ['Camera','Resolution','size quality 1080p 4k wide'],
  ['Camera','Camera frame rate','fps speed'],
  ['Camera','Camera bitrate','mbps quality'],
  ['Camera','Rotation','orientation portrait'],
  ['Camera','If unavailable','fallback strict target'],
  ['Camera','Turn phone screen off','display'],
  ['Camera','Manual controls','focus iso exposure white balance'],
  ['Camera','Image enhancement','sharpness denoise contrast filters'],
  ['Camera','Auto calibrate','calibration'],
  ['Capture','File format','mp4 mkv'],
  ['Capture','PC frame rate','fps desktop'],
  ['Capture','PC bitrate','mbps desktop'],
  ['Capture','Phone display size','screen resolution'],
  ['Capture','Phone display fps','frame rate'],
  ['Capture','Phone display bitrate','mbps quality'],
  ['Audio','Suppress microphone noise','mic sound suppression'],
  ['Audio','Record Windows playback','system audio separate tracks'],
  ['Audio','Audio timing','offset sync delay'],
  ['Audio','Test PC mic','microphone beep tone'],
  ['Devices','Wireless ADB','wifi wi-fi usb connection'],
  ['Devices','Connect by IP','wireless address'],
  ['Devices','Virtual webcam','zoom meet obs'],
  ['Devices','Release camera sensor lock','busy'],
  ['Performance','PC video encoding','gpu cpu automatic encoder hardware'],
  ['Shortcuts','Shortcuts','keys hotkeys keyboard snapshot screenshot'],
  ['Diagnostics','Diagnostics','log activity adb ffmpeg'],
]
const categoryName = (s:SettingsSection) => s==='Capture' ? 'Recording' : s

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
  onDismiss, toast,
  activeSection,
  onSelectSection,
  onClearLogs,
  onUpdateConfig,
  onAction,
  onRefreshDevice,
  onShowToast,
}) => {
  const [testing, setTesting] = useState(false)
  const testMic = async () => {
    setTesting(true)
    let stream: MediaStream | undefined
    let ctx: AudioContext | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      ctx = new AudioContext()
      await ctx.resume()
      const analyser = ctx.createAnalyser()
      ctx.createMediaStreamSource(stream).connect(analyser)
      const tone = ctx.createOscillator()
      const gain = ctx.createGain()
      tone.frequency.value = 1000
      gain.gain.value = 0.025
      tone.connect(gain).connect(ctx.destination)
      tone.start()
      tone.stop(ctx.currentTime + 0.35)
      const samples = new Float32Array(analyser.fftSize)
      let peak = 0
      for (let i = 0; i < 50; i++) {
        await new Promise(r => setTimeout(r, 40))
        analyser.getFloatTimeDomainData(samples)
        for (const x of samples) peak = Math.max(peak, Math.abs(x))
      }
      onShowToast(peak > 0.002 ? 'PC mic input detected. Peak ' + Math.round(20 * Math.log10(peak)) + ' dBFS.' : 'No clear PC mic signal. Check the input and try speaking.')
    } catch {
      onShowToast('Microphone test unavailable. Check Windows permissions.')
    } finally {
      stream?.getTracks().forEach(t => t.stop())
      await ctx?.close().catch(() => {})
      setTesting(false)
    }
  }
  const [manualIp, setManualIp] = useState('')
  const [ipError, setIpError] = useState<string | null>(null)
  const [diag, setDiag] = useState<DiagnosticsInfo | null>(null)
  const [loadingDiag, setLoadingDiag] = useState(false)
  const [checkingUpdates, setCheckingUpdates] = useState(false)
  const [appInfo, setAppInfo] = useState<{ version: string; isStore: boolean }>({
    version: '3.0.4',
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
  const resolvedTheme = ['light','system'].includes(config.theme) ? config.theme : 'dark'
  const [query,setQuery] = useState('')
  const [jump,setJump] = useState<{label:string} | null>(null)
  const finder = React.useRef<HTMLInputElement>(null)
  const results = destinations.filter(([section,label,keywords]) => {
    const text = [categoryName(section),label,keywords].join(' ').toLowerCase()
    return query.trim().toLowerCase().split(/\s+/).every(word=>text.includes(word))
  })
  const visit = ([section,label]:typeof destinations[number]) => {
    setQuery('')
    onSelectSection(section)
    setJump({label})
  }
  const dialog = React.useRef<HTMLDialogElement>(null)
  const content = React.useRef<HTMLElement>(null)
  React.useLayoutEffect(() => {
    const el = dialog.current!
    const trigger = document.querySelector<HTMLButtonElement>('.menu-trigger')
    el.showModal()
    el.querySelector<HTMLButtonElement>('[aria-current]')?.focus()
    return () => {
      el.close()
      if (document.activeElement === document.body) trigger?.focus()
    }
  }, [])
  React.useLayoutEffect(() => { content.current?.scrollTo(0,0) }, [activeSection])

  React.useLayoutEffect(()=>{
    if (!jump || !content.current) return
    const target = Array.from(content.current.querySelectorAll<HTMLElement>('h3,summary,button,h2'))
      .find(el=>el.textContent?.trim().toLowerCase().startsWith(jump.label.toLowerCase()))
    const row = target?.closest<HTMLElement>('.settings-row,details') ?? target
    if (!row) return
    if (row instanceof HTMLDetailsElement) row.open=true
    row.scrollIntoView({block:'center'})
    row.classList.add('found-setting')
    const active = dialog.current?.querySelector<HTMLButtonElement>('[aria-current]')
    active?.focus({preventScroll:true})
    active?.scrollIntoView({block:'nearest'})
    const timer=window.setTimeout(()=>row.classList.remove('found-setting'),1800)
    return ()=>{window.clearTimeout(timer);row.classList.remove('found-setting')}
  },[jump])

  const loadDiag = async () => {
    setLoadingDiag(true)
    try {
      const res = await window.omniApi.getDiagnostics(device?.deviceId || undefined)
      setDiag(res)
    } catch {
      setDiag(null)
    } finally {
      setLoadingDiag(false)
    }
  }

  useEffect(() => {
    window.omniApi.getAppInfo().then(setAppInfo).catch(() => {})
  }, [])

  useEffect(() => {
    if (activeSection === 'Performance' || activeSection === 'Diagnostics' || activeSection === 'Devices') {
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

  const choice = (title: string, help: string, current: string | number, values: [string | number,string][], change: (value: string) => void) => (
    <label className="settings-row">
      <div><h3>{title}</h3><p>{help}</p></div>
      <select aria-label={title} className="sel" style={{width:165,flexShrink:0}} value={current} onChange={e => change(e.target.value)}>
        {values.map(([id,label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </label>
  )
  const rates: [number,string][] = [15,24,30,60].map(n => [n,n + ' fps'])
  const bitrates: [number,string][] = [4,6,8,10,12,16,24,32,48,64,80].map(n => [n,n + ' Mbps'])
  const sizes: [string,string][] = [['3840x2160','4K · 3840×2160'],['2560x1440','1440p · 2560×1440'],['1920x1080','1080p · 1920×1080'],['1536x864','Wide · 1536×864'],['1600x1200','4:3 · 1600×1200'],['1280x720','720p · 1280×720'],['640x480','480p · 640×480']]
  const presets = [
    {name:'Compact',rate:8,detail:'Smaller files'},
    {name:'Balanced',rate:16,detail:'Everyday recording'},
    {name:'High',rate:32,detail:'Fast movement'},
    {name:'Maximum',rate:80,detail:'Most detail'},
  ]
  const preset = presets.find(x => x.rate === (config.pcMbps ?? 16) && x.rate === (config.cameraMbps ?? 16) && x.rate === parseInt(config.videoBitRate))
  return (
    <dialog ref={dialog} className="preferences" aria-label="Settings"
      onCancel={onDismiss} onKeyDown={e=>{
        e.stopPropagation()
        if (e.key==='Escape' && query) {e.preventDefault();setQuery('');finder.current?.focus()}
        if (e.ctrlKey && e.key.toLowerCase()==='f') {e.preventDefault();finder.current?.focus();finder.current?.select()}
      }}>
      <nav aria-label="Settings categories">
        <h1>Settings</h1>
        <label className="settings-find">
          <Search size={14}/>
          <input ref={finder} type="search" aria-label="Find a setting" placeholder="Find a setting" title="Find a setting (Ctrl+F)"
            value={query} onChange={e=>setQuery(e.target.value)}
            onKeyDown={e=>{
              if (e.key==='Enter' && query.trim() && results.length) {e.preventDefault();visit(results[0])}
            }}/>
        </label>
        {query.trim() ? <>
          {!results.length && <p className="setting-hint" role="status">No matches. Try “camera” or “audio”.</p>}
          {results.map(dest=><button key={dest[0]+dest[1]} className="setting-result" onClick={()=>visit(dest)}>
            {dest[1]}<small>{categoryName(dest[0])}</small>
          </button>)}
        </> : SECTIONS.map(s => {
          const Icon = icons[s]
          return <button key={s} className="settings-nav-row" aria-current={activeSection===s || undefined}
            onClick={()=>{setJump(null);onSelectSection(s)}}>
            <Icon size={17}/>{categoryName(s)}
          </button>
        })}
      </nav>
      <button className="pref-close" aria-label="Close settings" onClick={onDismiss}><X size={18}/></button>
      <main ref={content} id="settings-page" className="scroll">
        <div className="pref-body">
          {activeSection==='Profiles' && <CameraProfiles config={config} update={onUpdateConfig}
            sizes={sizes} rates={rates} bitrates={bitrates} notify={onShowToast}/>}
          {activeSection==='Performance' && <>
            <header className="setting-intro"><h2>Performance</h2><p>Changes apply to your next PC screen recording.</p></header>
            <div className="settings-flat-list">
              <div className="settings-row">
                <div><h3>Automatic encoder</h3><p>{loadingDiag ? 'Checking hardware...' : diag?.bestEncoder.displayName || 'Detection unavailable'}</p></div>
                <button className="btn" disabled={loadingDiag} onClick={loadDiag}>Check again</button>
              </div>
              {choice('PC video encoding','Automatic uses a supported hardware encoder when available. Software uses more CPU.',config.pcEncoder ?? 'auto',
                [['auto','Automatic'],['cpu','Software (CPU)']],v=>onUpdateConfig({pcEncoder:v==='cpu'?'cpu':'auto'}))}
            </div>
            <button className="quality-jump" onClick={()=>onSelectSection('Diagnostics')}>View diagnostics <span>&rsaquo;</span></button>
          </>}
          {/* GENERAL */}
          {activeSection === 'General' && (
            <>
              <div>
                <h2>
                  General
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                  Choose your theme and where recordings are stored.
                </p>
              </div>

              <div className="settings-flat-list">
                <div className="settings-row">
                  <Palette size={18}/>
                  <div style={{flex:1}}>
                    <h3>Appearance</h3>
                    <p>Choose how OmniCapture looks.</p>
                  </div>
                  <select
                    className="sel"
                    style={{ width: 140 }}
                    aria-label="Appearance theme"
                    value={resolvedTheme}
                    onChange={(e) =>
                      onUpdateConfig({ theme: e.target.value as AppConfig['theme'] })
                    }
                  >
                    <option value="system">System</option>
                    <option value="dark">Dark</option>
                    <option value="light">Light</option>
                  </select>
                </div>

                <div className="settings-row">
                  <Folder size={18}/>
                  <div style={{flex:1}}>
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
                  <RefreshCw size={18}/>
                  <div style={{flex:1}}>
                    <h3>Updates &amp; version</h3>
                    <p>
                      OmniCapture v{appInfo.version} · Revision 20 ·{' '}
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
                  <Shield size={18}/>
                  <div style={{flex:1}}>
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

          {activeSection === 'Camera' && <>
            <header className="setting-intro"><h2>Camera</h2><p>Choose the phone camera and the quality you want it to deliver.</p></header>
            <div className="settings-flat-list">
              {choice('Lens','Use the front or rear camera.',config.defaultCameraFacing,[['back','Rear'],['front','Front']],v=>onUpdateConfig({defaultCameraFacing:v as 'back'|'front',cameraManual:null}))}
              {choice('Resolution','Try Wide at 30 fps for fine detail. It crops the centre of 1600×1200 to 16:9. Choose 4:3 for the full frame.',config.defaultCameraSize || '1920x1080',sizes,v=>onUpdateConfig({defaultCameraSize:v,cameraManual:null}))}
              {choice('Camera frame rate','30 fps is a reliable starting point for dual recording.',config.defaultCameraFps,rates,v=>onUpdateConfig({defaultCameraFps:+v,cameraManual:null}))}
              {choice('Camera bitrate','Higher targets retain more detail in motion.',config.cameraMbps ?? 16,bitrates,v=>onUpdateConfig({cameraMbps:+v}))}
              {choice('Rotation','Rotate the camera view and virtual webcam.',config.cameraRotation ?? 0,[[0,'0°'],[90,'90°'],[180,'180°'],[270,'270°']],v=>{
                const cameraRotation=Number(v) as 0|90|180|270
                onUpdateConfig({cameraRotation})
                window.omniApi.setVirtualCamRotation(cameraRotation)
              })}
              {choice('If unavailable','Require target checks the resolution and at least 90% of the requested fps before starting.',config.strictCamera ? 'strict':'auto',[['auto','Adapt and warn'],['strict','Require target']],v=>onUpdateConfig({strictCamera:v==='strict'}))}
              <label className="settings-row"><div><h3>Turn phone screen off</h3><p>Applies to camera-only sessions.</p></div>
                <input type="checkbox" className="sw" checked={config.screenOffCamera} onChange={e=>onUpdateConfig({screenOffCamera:e.target.checked})}/>
              </label>
            </div>
            <LensTools key={[device?.deviceId,config.defaultCameraFacing,config.defaultCameraSize,config.defaultCameraFps].join('/')} id={device?.deviceId} config={config} update={onUpdateConfig}/>
            <div className="settings-callout">Changing lens, size or fps restores automatic controls. Check live resolution and fps in Capture. Camera capabilities are listed in Diagnostics. Changes apply to the next stream.</div>
          </>}
          {activeSection === 'Capture' && <>
            <header className="setting-intro"><h2>Recording quality</h2><p>Set bitrate targets together or fine-tune each source. Resolution and frame rate stay independent.</p></header>
            <div className="quality-presets">{presets.map(x=><button key={x.name} aria-pressed={preset===x}
              onClick={()=>onUpdateConfig({cameraMbps:x.rate,pcMbps:x.rate,videoBitRate:x.rate+'M'})}>
              <strong>{x.name}</strong><span>{x.rate} Mbps</span><small>{x.detail}</small>
            </button>)}</div>
            <div className="setting-hint">{preset?.name ?? 'Custom'} · PC {config.pcMbps ?? 16} / Camera {config.cameraMbps ?? 16} / Phone display {parseInt(config.videoBitRate)} Mbps. Actual rates depend on content and hardware.</div>
            <div className="settings-flat-list">
              {choice('File format','Applies to new recordings.',config.defaultFormat,[['mp4','MP4'],['mkv','MKV']],v=>onUpdateConfig({defaultFormat:v as 'mp4'|'mkv'}))}
              {choice('PC frame rate','Captures at the desktop’s native resolution.',config.defaultPcFps,rates,v=>onUpdateConfig({defaultPcFps:+v}))}
              {choice('PC bitrate','Target for the desktop encoder.',config.pcMbps ?? 16,bitrates,v=>onUpdateConfig({pcMbps:+v}))}
              {choice('Phone display size','Limit the longest edge or keep the native size.',config.maxSize,[[0,'Native'],[720,'720 px'],[1080,'1080 px'],[1200,'1200 px'],[1440,'1440 px'],[1920,'1920 px'],[2560,'2560 px']],v=>onUpdateConfig({maxSize:+v}))}
              {choice('Phone display fps','Dual phone capture is limited to 30 fps.',config.maxFps,rates,v=>onUpdateConfig({maxFps:+v}))}
              {choice('Phone display bitrate','Target for Android screen recording.',parseInt(config.videoBitRate),bitrates,v=>onUpdateConfig({videoBitRate:v+'M'}))}
            </div>
            <button className="quality-jump" onClick={()=>onSelectSection('Camera')}>Configure camera quality <span>›</span></button>
          </>}

          {/* AUDIO */}
          {activeSection === 'Audio' && (
            <>
              <div>
                <h2>
                  Audio
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                  Use the input switches in Capture. Test your Windows microphone here.
                </p>
              </div>

              <AudioTools config={config} update={onUpdateConfig}/>
              <div className="settings-callout">
                <button type="button" className="btn" disabled={testing} onClick={testMic}>
                  {testing ? 'Listening… speak now' : 'Test PC mic with beep'}
                </button>
                <p>Plays a brief beep and measures input for two seconds. No audio is saved.</p>
                <strong>Audio routing notice</strong>
                <div style={{ marginTop: 3, color: 'var(--muted)', fontSize: 11.5 }}>
                  Phone playback goes to the display file. The phone mic goes to the camera file. Check Library for recorded tracks. Android and individual apps may restrict capture.
                </div>
              </div>
            </>
          )}

          {/* DEVICES */}
          {activeSection === 'Devices' && (
            <>
              <div>
                <h2>
                  Devices &amp; Wi-Fi ADB
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>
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
                <label className="settings-row"><div><h3>UHID mouse</h3><p>Hardware input for compatible Android devices.</p></div>
                  <input type="checkbox" className="sw" checked={config.uhidBypass} onChange={e=>onUpdateConfig({uhidBypass:e.target.checked})}/>
                </label>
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
                <h2>
                  Shortcuts
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                  Shortcuts apply to the current page. Use the left Alt key for phone controls.
                </p>
              </div>

              <div className="settings-flat-list">
                {[
                  { title: 'Capture / Library', sub: 'Outside text fields', keys: '1 / 2' },
                  { title: 'Keyboard shortcuts', sub: '', keys: 'Ctrl + /' },
                  { title: 'Find a setting', sub: 'In Settings', keys: 'Ctrl + F' },
                  { title: 'Save preview as PNG', sub: 'In Capture', keys: 'Ctrl + Shift + S' },
                  { title: 'Start or stop recording', sub: 'In Capture', keys: 'Ctrl + R' },
                  { title: 'Pause or resume recording', sub: 'When available in Capture', keys: 'Ctrl + Shift + P' },
                  { title: 'Open settings', sub: 'From Capture or Library', keys: 'Ctrl + ,' },
                  { title: 'Toggle sidebar', sub: '', keys: 'Ctrl + B' },
                  { title: 'Turn phone screen off', sub: 'Keeps recording.', keys: 'Alt + O' },
                  { title: 'Turn phone screen on', sub: '', keys: 'Alt + Shift + O' },
                  { title: 'Toggle fullscreen', sub: '', keys: 'Alt + F' },
                  { title: 'Phone Home / Back / Recents', sub: '', keys: 'Alt + H / B / S' },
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
              <h3>Library</h3>
              <div className="settings-flat-list">
                {[
                  ['Search recordings','Ctrl + F'], ['List / Grid','Ctrl + 1 / 2'],
                  ['Refresh library','F5 / Ctrl + R'], ['Open recordings folder','Ctrl + Shift + O'],
                  ['Select visible recordings','Ctrl + A'], ['Select a range','Shift + click'],
                  ['Play one selection','Enter'], ['Rename one selection','F2'],
                  ['Delete with confirmation','Delete'], ['Close or clear selection','Esc'],
                ].map(([label,keys]) => (
                  <div className="settings-row" key={label}><h3>{label}</h3><kbd>{keys}</kbd></div>
                ))}
              </div>
            </>
          )}

          {/* DIAGNOSTICS */}
          {activeSection === 'Diagnostics' && (
            <>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <h2>
                    Diagnostics &amp; activity log
                  </h2>
                  <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>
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
                    <h3>Automatic PC encoder</h3>
                    <p>Detected encoder for automatic mode.</p>
                  </div>
                  <span className="badge-pill accent">
                    {diag?.bestEncoder.displayName || 'Detecting…'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 14 }}>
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
      {toast && <div role="status" className="pref-toast">{toast}</div>}
    </dialog>
  )
}
