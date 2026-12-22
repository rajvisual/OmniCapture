import {cameraProfile,imageFilters} from './services/studio'
import {cursorHalo} from './services/studioWindows'
import { mergePair, probeRecording, verifyRecording } from './services/mediaInfo'
import fs from 'fs'
import {
  app,
  BrowserWindow,
  desktopCapturer,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  net,
  Notification,
  protocol,
  shell,
  Tray,
} from 'electron'
import path from 'path'
import { pathToFileURL } from 'url'
import { AdbService } from './services/adbService'
import { resolveBinaries } from './services/binaries'
import { ConfigService } from './services/configService'
import { FfmpegService } from './services/ffmpegService'
import { ProcessManager } from './services/processManager'
import { RecordingsService } from './services/recordingsService'
import {
  ScrcpyStreamService,
  StreamKind,
  StreamPacketEvent,
  StreamStatusEvent,
} from './services/scrcpyStreamService'
import { VirtualCamService } from './services/virtualCamService'
import { ActiveSessionInfo, AppConfig, LaunchOptions, LogEntry } from './types'

let mainWindow: BrowserWindow | null = null
let processManager: ProcessManager | null = null
let streamService: ScrcpyStreamService | null = null
let virtualCamSvc: VirtualCamService | null = null
let appTray: Tray | null = null

app.setAppUserModelId('com.omnicapture.desktop')

process.on('uncaughtException', (err) => {
  const code = (err as NodeJS.ErrnoException)?.code
  if (
    code === 'EPIPE' ||
    code === 'EOF' ||
    code === 'ECONNRESET' ||
    code === 'ERR_STREAM_WRITE_AFTER_END'
  ) {
    return
  }
  console.error('[OmniCapture uncaughtException]', err)
})

if (!process.env.OMNI_SMOKE_SCREENSHOT) {
  const gotLock = app.requestSingleInstanceLock()
  if (!gotLock) {
    app.quit()
  } else {
    app.on('second-instance', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore()
        mainWindow.focus()
      }
    })
  }
}

function isInsideRecordingsDir(filePath: string, recordingsDir: string): boolean {
  if (typeof filePath !== 'string' || !filePath) return false
  const resolvedBase = path.resolve(recordingsDir)
  const resolvedTarget = path.resolve(filePath)
  const rel = path.relative(resolvedBase, resolvedTarget)
  return Boolean(rel && !rel.startsWith('..') && !path.isAbsolute(rel))
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'omni-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
    },
  },
])

function createWindow(iconPath: string | null, configSvc: ConfigService) {
  const savedBounds = configSvc.get().windowBounds
  const winIcon = iconPath ? nativeImage.createFromPath(iconPath) : undefined
  mainWindow = new BrowserWindow({
    width: savedBounds?.width && savedBounds.width >= 960 ? savedBounds.width : 1180,
    height: savedBounds?.height && savedBounds.height >= 620 ? savedBounds.height : 740,
    x: typeof savedBounds?.x === 'number' ? savedBounds.x : undefined,
    y: typeof savedBounds?.y === 'number' ? savedBounds.y : undefined,
    minWidth: 960,
    minHeight: 620,
    frame: false,
    backgroundColor: '#0B0B10',
    icon: winIcon && !winIcon.isEmpty() ? winIcon : iconPath || undefined,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  })

  if (savedBounds?.maximized && !process.env.OMNI_SMOKE_SCREENSHOT) {
    mainWindow.maximize()
  }

  mainWindow.webContents.on('will-frame-navigate', (event) => event.preventDefault())
  mainWindow.webContents.on('will-redirect', (event) => event.preventDefault())

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  mainWindow.on('close', () => {
    cursorHalo(false)
    if (!mainWindow || mainWindow.isDestroyed()) return
    const maximized = mainWindow.isMaximized()
    const bounds = maximized ? mainWindow.getNormalBounds() : mainWindow.getBounds()
    configSvc.update({
      windowBounds: {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        maximized,
      },
    })
  })

  mainWindow.once('ready-to-show', () => {
    if (!process.env.OMNI_SMOKE_SCREENSHOT) {
      mainWindow?.show()
    }
  })

  if (process.env.OMNI_SMOKE_SCREENSHOT) {
    const outPath = process.env.OMNI_SMOKE_SCREENSHOT
    const consoleErrors: string[] = []
    mainWindow.webContents.on('console-message', (_e, level, msg) => {
      if (level >= 2) consoleErrors.push(msg)
    })
    mainWindow.webContents.once('did-finish-load', async () => {
      await new Promise((r) => setTimeout(r, 1500))
      const img = await mainWindow!.webContents.capturePage()
      const fs = await import('fs')
      fs.writeFileSync(outPath, img.toPNG())
      console.log('SMOKE_TEST_OK', JSON.stringify({ outPath, consoleErrors }))
      app.quit()
    })
  }

  mainWindow.on('maximize', () => mainWindow?.webContents.send('window:state', true))
  mainWindow.on('unmaximize', () => mainWindow?.webContents.send('window:state', false))

  const devUrl = process.env.VITE_DEV_SERVER_URL || (!app.isPackaged ? 'http://localhost:5173' : '')
  if (!app.isPackaged && process.argv.includes('--dev-server')) {
    mainWindow.loadURL(devUrl)
  } else if (!app.isPackaged && process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173')
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }
}

app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event) => {
    event.preventDefault()
  })
})

app.whenReady().then(() => {
  app.setAppUserModelId('com.omnicapture.desktop')
  const bins = resolveBinaries()
  const configSvc = new ConfigService()

  protocol.handle('omni-media', (request) => {
    const url = new URL(request.url)
    const filePath = url.searchParams.get('path')
    if (!filePath) return new Response('Missing path', { status: 400 })
    const lower = filePath.toLowerCase()
    if (
      !isInsideRecordingsDir(filePath, configSvc.get().recordingsDir) ||
      (!lower.endsWith('.mp4') && !lower.endsWith('.mkv'))
    ) {
      return new Response('Forbidden', { status: 403 })
    }
    const range = request.headers.get('range')
    return net.fetch(pathToFileURL(path.resolve(filePath)).toString(), {
      headers: range ? { Range: range } : undefined,
    })
  })

  const adbSvc = new AdbService(bins)
  const ffmpegSvc = new FfmpegService(bins)
  const recordingsSvc = new RecordingsService()

  const emitSessions = (sessions: ActiveSessionInfo[]) => {
    cursorHalo(Boolean(mainWindow && !mainWindow.isDestroyed() && configSvc.get().cursorHalo && sessions.some(s=>
      s.status==='running' && (s.kind==='record_pc'||s.kind==='dual_record'))))
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('session:update', sessions)
    updateTrayMenu(sessions)
  }
  const emitLog = (entry: LogEntry) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('log:entry', entry)
  }

  const showSavedNotification = (session: ActiveSessionInfo) => {
    if (process.env.OMNI_SMOKE_SCREENSHOT || !Notification.isSupported()) return
    const firstFile = session.outputFiles[0] ? path.basename(session.outputFiles[0]) : 'Recording'
    const n = new Notification({
      title: 'OmniCapture — Recording Saved',
      body:
        session.outputFiles.length > 1
          ? `Saved ${session.outputFiles.length} files (${firstFile})`
          : `Saved ${firstFile}`,
      icon: bins.trayIconPath || undefined,
    })
    n.on('click', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore()
        mainWindow.focus()
      }
    })
    n.show()
  }

  const updateTrayMenu = (sessions: ActiveSessionInfo[]) => {
    if (!appTray) return
    const isRec = sessions.some((s) => s.kind.startsWith('record') || s.kind.includes('dual_record'))
    appTray.setToolTip(isRec ? 'OmniCapture — Recording in progress' : 'OmniCapture Desktop')
    const menu = Menu.buildFromTemplate([
      {
        label: 'Show OmniCapture',
        click: () => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            if (mainWindow.isMinimized()) mainWindow.restore()
            mainWindow.show()
            mainWindow.focus()
          }
        },
      },
      {
        label: 'Open Recordings Folder',
        click: () => recordingsSvc.openFolder(configSvc.get().recordingsDir),
      },
      { type: 'separator' },
      {
        label: `Stop All Sessions (${sessions.length})`,
        enabled: sessions.length > 0,
        click: () => {
          processManager?.stopAllSessions()
        },
      },
      { type: 'separator' },
      {
        label: 'Quit OmniCapture',
        click: () => app.quit(),
      },
    ])
    appTray.setContextMenu(menu)
  }

  if (!process.env.OMNI_SMOKE_SCREENSHOT && bins.trayIconPath) {
    try {
      const trayImg = nativeImage.createFromPath(bins.trayIconPath).resize({ width: 16, height: 16 })
      appTray = new Tray(trayImg)
      appTray.on('click', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore()
          mainWindow.show()
          mainWindow.focus()
        }
      })
      updateTrayMenu([])
    } catch {
      appTray = null
    }
  }

  processManager = new ProcessManager(
    bins,
    adbSvc,
    ffmpegSvc,
    emitSessions,
    emitLog,
    showSavedNotification
  )

  virtualCamSvc = new VirtualCamService(bins, emitLog, status => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('vcam:changed', status)
  })
  virtualCamSvc.setCameraRotation(configSvc.get().cameraRotation ?? 0)
  if (!process.env.OMNI_SMOKE_SCREENSHOT) {
    virtualCamSvc.ensureRegistered()
  }

  streamService = new ScrcpyStreamService(
    bins,
    adbSvc,
    (pkt: StreamPacketEvent) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('stream:packet', pkt)
      }
      virtualCamSvc?.handlePacket(pkt)
    },
    (st: StreamStatusEvent) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('stream:status', st)
      }
      virtualCamSvc?.handleStatus(st)
    },
    emitLog
  )
  processManager.setStreamService(streamService)

  ipcMain.handle('vcam:status', () => virtualCamSvc!.getStatusAsync())
  ipcMain.handle('vcam:set-enabled', (_e, enabled: boolean) =>
    virtualCamSvc!.setEnabled(Boolean(enabled))
  )
  ipcMain.handle('vcam:register-system', () => virtualCamSvc!.registerSystemWide())
  ipcMain.handle('vcam:set-rotation', (_e, deg: 0 | 90 | 180 | 270) =>
    virtualCamSvc!.setCameraRotation(deg)
  )

  // In-app direct H.264 stream IPC (zero floating windows)
  ipcMain.handle(
    'stream:start',
    (
      _e,
      kind: StreamKind,
      opts: {
        deviceId: string
        cameraFacing?: 'back' | 'front'
        cameraSize?: string
        cameraFps?: number
        maxSize?: number
        maxFps?: number
        screenOff?: boolean
      }
    ) => {
      const cfg = configSvc.get()
      if(kind==='camera' && virtualCamSvc)virtualCamSvc.effects=imageFilters(cfg)
      return streamService!.startStream(kind, {
        ...opts, manual:cfg.cameraManual, bitrateMbps: kind === 'camera' ? cfg.cameraMbps : parseInt(cfg.videoBitRate, 10),
      })
    }
  )
  ipcMain.handle('stream:replay', (_e, streamId: string) => streamService!.replayStream(streamId))
  ipcMain.handle('stream:stop', (_e, streamId: string) => streamService!.stopStream(streamId))
  ipcMain.handle('stream:stop-all', () => streamService!.stopAll())

  // Window controls
  ipcMain.handle('window:minimize', () => mainWindow?.minimize())
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
  })
  ipcMain.handle('window:close', () => mainWindow?.close())
  ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() ?? false)

  // Config
  ipcMain.handle('studio:camera',async (_e,front:boolean)=>{
    const check=await adbSvc.preflightCheck()
    if(!check.deviceId || check.status!=='DEVICE CONNECTED') throw Error('Connect and authorize a phone first.')
    return {device:check.deviceId,caps:await cameraProfile(bins,check.deviceId,Boolean(front))}
  })
  ipcMain.handle('config:get', () => configSvc.get())
  ipcMain.handle('config:update', (_e, partial: Partial<AppConfig>) => configSvc.update(partial))
  ipcMain.handle('config:choose-folder', async () => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose Recordings Save Folder',
      defaultPath: configSvc.get().recordingsDir,
      properties: ['openDirectory', 'createDirectory'],
    })
    if (res.canceled || !res.filePaths[0]) return null
    return res.filePaths[0]
  })

  // ADB & device
  ipcMain.handle('adb:status', (_e, preferredDeviceId?: string) =>
    adbSvc.preflightCheck(preferredDeviceId)
  )
  ipcMain.handle('adb:enable-wireless', (_e, deviceId?: string) =>
    adbSvc.enableWireless(deviceId)
  )
  ipcMain.handle('adb:connect-wireless', (_e, address: string) =>
    adbSvc.connectWirelessAddress(address)
  )
  ipcMain.handle('adb:disable-wireless', (_e, deviceId?: string) =>
    adbSvc.disableWireless(deviceId)
  )
  ipcMain.handle('adb:release-camera-lock', async (_e, deviceId?: string) => {
    await adbSvc.releaseCameraLock(deviceId)
    return { ok: true, message: 'Released mobile camera sensor lock.' }
  })
  ipcMain.handle('adb:screen-off', async (_e, deviceId?: string) => {
    if (await streamService?.setDisplayPower(deviceId, false)) {
      return { ok: true, message: 'Phone display turned off.' }
    }
    return adbSvc.turnScreenOff(deviceId)
  })
  ipcMain.handle('adb:wake-screen', async (_e, deviceId?: string) => {
    if (await streamService?.setDisplayPower(deviceId, true)) {
      return { ok: true, message: 'Phone display woken up.' }
    }
    return adbSvc.wakeScreen(deviceId)
  })
  ipcMain.handle('adb:screenshot', (_e, deviceId: string) =>
    adbSvc.captureScreenDataUrl(deviceId)
  )
  ipcMain.handle('adb:keyevent', async (_e, deviceId: string | undefined, keyCode: number) => {
    if (await streamService?.sendKeyEvent(deviceId, keyCode)) {
      return { ok: true, message: `Sent keyevent ${keyCode}` }
    }
    return adbSvc.sendKeyEvent(deviceId, keyCode)
  })
  ipcMain.handle('adb:tap', async (_e, deviceId: string | undefined, x: number, y: number) => {
    if (await streamService?.sendTap(deviceId, x, y)) {
      return { ok: true, message: 'Tap sent' }
    }
    return adbSvc.sendTap(deviceId, x, y)
  })
  ipcMain.handle(
    'adb:swipe',
    async (
      _e,
      deviceId: string | undefined,
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      durationMs?: number
    ) => {
      if (await streamService?.sendSwipe(deviceId, x1, y1, x2, y2, durationMs)) {
        return { ok: true, message: 'Swipe sent' }
      }
      return adbSvc.sendSwipe(deviceId, x1, y1, x2, y2, durationMs)
    }
  )
  ipcMain.handle('updates:open-store', async (): Promise<boolean> => {
    try {
      await shell.openExternal('ms-windows-store://downloadsandupdates')
      return true
    } catch {
      return false
    }
  })

  ipcMain.handle('updates:check', async (): Promise<{ ok: boolean; isStore: boolean; message: string }> => {
    const current = app.getVersion()
    if ((process as NodeJS.Process & { windowsStore?: boolean }).windowsStore) {
      try {
        await shell.openExternal('ms-windows-store://downloadsandupdates')
        return { ok: true, isStore: true, message: 'Opened Microsoft Store to check for app updates.' }
      } catch {
        return { ok: false, isStore: true, message: 'Could not open Microsoft Store. Open Microsoft Store → Downloads from Start.' }
      }
    }
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 4500)
      const res = await fetch('https://api.github.com/repos/rajvisual/OmniCapture/releases/latest', {
        headers: { 'User-Agent': `OmniCapture/${current}` },
        signal: controller.signal,
      })
      clearTimeout(timer)
      if (res.ok) {
        const data = (await res.json()) as { tag_name?: string; html_url?: string }
        const latestTag = String(data?.tag_name || '').trim()
        const normLatest = latestTag.replace(/^v/i, '')
        if (normLatest && normLatest !== current && normLatest.localeCompare(current, undefined, { numeric: true }) > 0) {
          if (data.html_url && data.html_url.startsWith('https://github.com/rajvisual/OmniCapture')) {
            await shell.openExternal(data.html_url)
          }
          return { ok: true, isStore: false, message: `Update available (${latestTag}). Opened release page.` }
        }
        return { ok: true, isStore: false, message: `You are up to date (OmniCapture v${current}).` }
      }
    } catch {
      // fall through to offline/release fallback
    }
    return { ok: true, isStore: false, message: `Running OmniCapture v${current}. Connect to the internet to check GitHub Releases.` }
  })

  ipcMain.handle('app:open-privacy', async (): Promise<boolean> => {
    try {
      await shell.openExternal('https://github.com/rajvisual/OmniCapture/blob/main/PRIVACY.md')
      return true
    } catch {
      return false
    }
  })

  ipcMain.handle('app:get-info', () => ({
    version: app.getVersion(),
    isStore: Boolean((process as NodeJS.Process & { windowsStore?: boolean }).windowsStore),
  }))

  ipcMain.handle('desktop:sources', async () => {
    const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] })
    return sources.map((s) => ({
      id: s.id,
      name: s.name,
      kind: s.id.startsWith('screen:') ? 'screen' : 'window',
    }))
  })

  // Sessions
  ipcMain.handle('session:list', () => processManager?.getActiveSessions() ?? [])
  ipcMain.handle('session:mirror', async (_e, opts: LaunchOptions & { keepFocus?: boolean }) => {
    const res = await processManager!.launchMirror(opts, configSvc.get())
    if (res.ok && opts.keepFocus) {
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.focus()
        }
      }, 650)
    }
    return res
  })
  ipcMain.handle('session:camera', async (_e, opts: LaunchOptions & { keepFocus?: boolean }) => {
    const res = await processManager!.launchCamera(opts, configSvc.get())
    if (res.ok && opts.keepFocus) {
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.focus()
        }
      }, 650)
    }
    return res
  })
  let startingRecording = false
  const startRecording = async (launch: () => Promise<unknown>) => {
    if (startingRecording || processManager?.getActiveSessions().some(s => s.outputFiles.length)) {
      return { ok: false, message: 'A recording is already in progress.' }
    }
    startingRecording = true
    try {
      const dir = configSvc.get().recordingsDir
      fs.mkdirSync(dir, { recursive: true })
      fs.accessSync(dir, fs.constants.W_OK)
      const disk = fs.statfsSync(dir)
      if (disk.bavail <= 0) return { ok: false, message: 'Recordings drive is full.' }
      if (disk.bavail * disk.bsize < 512 * 1024 * 1024) {
        emitLog({ id: String(Date.now()), timestamp: Date.now(), source: 'recorder', level: 'warn',
          message: 'Low disk space. Less than 512 MB remains on the recordings drive.' })
      }
      return await launch()
    } catch (err) {
      return { ok: false, message: 'Could not start recording: ' + String(err) }
    } finally {
      startingRecording = false
    }
  }
  ipcMain.handle('session:record-pc', (_e, opts: LaunchOptions) =>
    startRecording(() => processManager!.launchRecordPcScreen(opts, configSvc.get()))
  )
  ipcMain.handle('session:record-screen', (_e, opts: LaunchOptions) =>
    startRecording(() => processManager!.launchRecordScreen(opts, configSvc.get()))
  )
  ipcMain.handle('session:record-camera', (_e, opts: LaunchOptions) =>
    startRecording(() => processManager!.launchRecordCamera(opts, configSvc.get()))
  )
  ipcMain.handle('session:dual-preview', async (_e, opts: LaunchOptions & { keepFocus?: boolean }) => {
    const res = await processManager!.launchDualPreview(opts, configSvc.get())
    if (res.ok && opts.keepFocus) {
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.focus()
        }
      }, 650)
    }
    return res
  })
  ipcMain.handle('session:dual-record', (_e, opts: LaunchOptions) =>
    startRecording(() => processManager!.launchDualRecord(opts, configSvc.get()))
  )
  ipcMain.handle('session:record-phone-dual', (_e, opts: LaunchOptions) =>
    startRecording(() => processManager!.launchRecordPhoneDual(opts, configSvc.get()))
  )
  ipcMain.handle('session:stop', (_e, sessionId: string) =>
    processManager!.stopSession(sessionId)
  )
  ipcMain.handle('session:pause', (_e, sessionId: string) =>
    processManager!.pauseSession(sessionId)
  )
  ipcMain.handle('session:resume', (_e, sessionId: string) =>
    processManager!.resumeSession(sessionId)
  )
  ipcMain.handle('capture:save-snapshot', async (_e, dataUrl: string) => {
    try {
      const m = /^data:image\/png;base64,(.+)$/.exec(dataUrl || '')
      if (!m) return { ok: false, message: 'Invalid snapshot image data.' }
      const dir = configSvc.get().recordingsDir
      fs.mkdirSync(dir, { recursive: true })
      const now = new Date()
      const pad = (n: number) => String(n).padStart(2, '0')
      const ts = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
      const fileName = `SNAP_${ts}.png`
      const filePath = path.join(dir, fileName)
      fs.writeFileSync(filePath, Buffer.from(m[1], 'base64'))
      return { ok: true, message: `Saved snapshot ${fileName}`, data: { filePath, fileName } }
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Failed to save snapshot.' }
    }
  })
  ipcMain.handle('session:stop-all', async () => {
    await processManager?.stopAllSessions()
    return { ok: true, message: 'All active sessions stopped.' }
  })

  // Recordings
  const readableClip = (file: string) => {
    const dir = configSvc.get().recordingsDir
    if (!isInsideRecordingsDir(file, dir) || !/\.(mp4|mkv)$/i.test(file)) return false
    try {
      return fs.lstatSync(file).isFile() && isInsideRecordingsDir(fs.realpathSync(file), fs.realpathSync(dir))
    } catch { return false }
  }
  let merging = false
  ipcMain.handle('recordings:merge', async (_e, display: string, camera: string) => {
    if (batchBusy || merging || !readableClip(display) || !readableClip(camera) ||
        processManager?.getActiveSessions().some(s => s.outputFiles.length)) {
      return { ok: false, message: 'Finish recording or exporting and select a saved pair.' }
    }
    merging = true
    try {
      return await mergePair(display, camera, configSvc.get().recordingsDir, bins.ffmpegPath)
    } finally { merging = false }
  })
  ipcMain.handle('recordings:probe', (_e, file: string) =>
    readableClip(file) ? probeRecording(file, bins.ffmpegPath) : null)
  ipcMain.handle('recordings:verify', (_e, file: string) =>
    readableClip(file) ? verifyRecording(file, bins.ffmpegPath) : 'File unavailable.')
  ipcMain.handle('recordings:list', () => recordingsSvc.list(configSvc.get().recordingsDir))
  ipcMain.handle('recordings:open-folder', () =>
    recordingsSvc.openFolder(configSvc.get().recordingsDir)
  )
  ipcMain.handle('recordings:show-in-explorer', (_e, filePath: string) => {
    if (!isInsideRecordingsDir(filePath, configSvc.get().recordingsDir)) return
    recordingsSvc.showInExplorer(filePath)
  })
  ipcMain.handle('recordings:open-external', (_e, filePath: string) => {
    if (!isInsideRecordingsDir(filePath, configSvc.get().recordingsDir)) return
    recordingsSvc.openExternally(filePath)
  })
  const available = (file: string) => readableClip(file) &&
    path.dirname(path.resolve(file)).toLowerCase() === path.resolve(configSvc.get().recordingsDir).toLowerCase() &&
    !processManager?.getActiveSessions().some(session =>
      session.outputFiles.some(output => path.resolve(output).toLowerCase() === path.resolve(file).toLowerCase()))
  ipcMain.handle('recordings:rename', (_e, file: string, name: string) => {
    if (merging || !available(file) || typeof name !== 'string') return { ok: false, message: 'File unavailable or in use.' }
    return recordingsSvc.renameFile(file, name)
  })
  ipcMain.handle('recordings:delete', (_e, file: string) => {
    if (merging || !available(file)) return { ok: false, message: 'File unavailable or in use.' }
    return recordingsSvc.deleteFile(file)
  })
  let batchBusy = false
  ipcMain.handle('recordings:batch', async (_e, action: string, files: string[]) => {
    if (!mainWindow || batchBusy || merging || !Array.isArray(files) || !files.length ||
        !['copy', 'move', 'trash'].includes(action) || !files.every(available)) {
      return { ok: false, message: 'Selection unavailable. Finish active recordings or exports, then refresh.' }
    }
    batchBusy = true
    try {
      const unique = Array.from(new Set(files))
      let destination = ''
      if (action === 'trash') {
        const answer = await dialog.showMessageBox(mainWindow, {
          type: 'warning', title: 'Confirm deletion', defaultId: 0, cancelId: 0,
          message: 'Move ' + unique.length + (unique.length === 1 ? ' recording' : ' recordings') + ' to the Recycle Bin?',
          detail: unique.slice(0, 6).map(f => path.basename(f)).join('\n') +
            (unique.length > 6 ? '\n… and ' + (unique.length - 6) + ' more' : ''),
          buttons: ['Cancel', 'Move to Recycle Bin'],
        })
        if (answer.response !== 1) return { ok: false, message: 'Cancelled.' }
      } else {
        const result = await dialog.showOpenDialog(mainWindow, {
          title: action === 'move' ? 'Move recordings to' : 'Copy recordings to',
          properties: ['openDirectory', 'createDirectory'],
        })
        if (result.canceled || !result.filePaths[0]) return { ok: false, message: 'Cancelled.' }
        destination = result.filePaths[0]
      }
      const failed: string[] = []
      let reason = ''
      for (const f of unique) {
        try {
          if (!available(f) || merging) throw new Error('File in use or unavailable.')
          if (action === 'trash') await shell.trashItem(f)
          else await recordingsSvc.transfer(f, destination, action === 'move')
        } catch (err) {
          failed.push(f)
          reason ||= (err as NodeJS.ErrnoException).code === 'EEXIST' ? 'Name already exists.' : String(err)
        }
      }
      const verb = action === 'move' ? 'Moved' : action === 'copy' ? 'Copied' : 'Recycled'
      return { ok: !failed.length, failed, message: verb + ' ' + (unique.length - failed.length) +
        ' of ' + unique.length + (failed.length ? '. ' + reason : '.') }
    } finally { batchBusy = false }
  })

  // Diagnostics
  ipcMain.handle('diagnostics:get', async (_e, deviceId?: string) => {
    const preflight = await adbSvc.preflightCheck(deviceId)
    const targetId = preflight.status === 'DEVICE CONNECTED' ? preflight.deviceId || undefined : undefined
    const [ffmpegVersion, bestEncoder, camerasOutput, cameraSizesOutput] = await Promise.all([
      ffmpegSvc.getVersion(),
      ffmpegSvc.detectBestEncoder(),
      targetId ? processManager!.queryCameras(targetId) : Promise.resolve('Connect a phone to list Camera2 sensors.'),
      targetId ? processManager!.queryCameraSizes(targetId) : Promise.resolve('Connect a phone to list camera sizes.'),
    ])

    return {
      preflight,
      scrcpyPath: bins.scrcpyPath,
      scrcpyAvailable: bins.scrcpyExists,
      ffmpegPath: ffmpegSvc.getPath(),
      ffmpegVersion,
      bestEncoder,
      camerasOutput,
      cameraSizesOutput,
      diskFreeBytes: recordingsSvc.getDiskFreeBytes(configSvc.get().recordingsDir),
    }
  })

  createWindow(bins.iconPath, configSvc)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow(bins.iconPath, configSvc)
    }
  })
})

app.on('before-quit', async (e) => {
  cursorHalo(false)
  virtualCamSvc?.dispose()
  if (appTray) {
    appTray.destroy()
    appTray = null
  }
  if (streamService || (processManager && processManager.getActiveSessions().length > 0)) {
    e.preventDefault()
    await processManager?.stopAllSessions()
    await streamService?.stopAll()
    app.exit(0)
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
