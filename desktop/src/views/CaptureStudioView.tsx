import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Camera,
  Columns2,
  FlipHorizontal2,
  Gamepad2,
  Grid3x3,
  Home,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  PictureInPicture2,
  RefreshCw,
  RotateCw,
  Smartphone,
  Sun,
  Unlock,
  Video,
} from 'lucide-react'
import {
  FullscreenIcon,
  PcMonitorIcon,
  PhoneOutlineIcon,
  SpeakerIcon,
} from '../components/FigmaIcons'
import { H264StreamCanvas } from '../components/H264StreamCanvas'
import { MicMeter } from '../components/MicMeter'
import { RecordingTimer } from '../components/RecordingTimer'
import {
  ActionResult,
  ActiveSessionInfo,
  AppConfig,
  CaptureModeId,
  DesktopSourceItem,
  PreflightResult,
  PreviewLayout,
} from '../types'

interface CaptureStudioViewProps {
  device: PreflightResult | null
  config: AppConfig
  sessions: ActiveSessionInfo[]
  diskFreeBytes: number
  isScanning: boolean
  sidebarOpen: boolean
  onRefreshDevice: () => void
  onUpdateConfig: (partial: Partial<AppConfig>) => Promise<void>
  onAction: (promise: Promise<ActionResult<unknown>>) => Promise<ActionResult<unknown>>
  onStopSession: (id: string) => Promise<void>
  onOpenWifiModal: () => void
  onOpenHelpModal: () => void
  onOpenDevicesSettings: () => void
  onShowToast: (msg: string) => void
}

function formatGb(bytes: number): string {
  if (!bytes) return '—'
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB free`
}

function formatFolderShort(dirPath: string): string {
  if (!dirPath) return 'Videos / OmniCapture'
  const normalized = dirPath.replace(/\\/g, '/')
  const parts = normalized.split('/').filter(Boolean)
  if (parts.length <= 2) return parts.join(' / ')
  return `${parts[parts.length - 2]} / ${parts[parts.length - 1]}`
}

async function openDesktopSourceStream(sourceId: string): Promise<MediaStream | null> {
  for (const useFps of [true, false]) {
    try {
      const mandatory: Record<string, unknown> = {
        chromeMediaSource: 'desktop',
        chromeMediaSourceId: sourceId,
      }
      if (useFps) mandatory.maxFrameRate = 30
      const constraints = {
        audio: false,
        video: { mandatory },
      } as unknown as MediaStreamConstraints
      return await navigator.mediaDevices.getUserMedia(constraints)
    } catch {
      // retry without maxFrameRate
    }
  }
  return null
}

const MODE_LABELS: Record<CaptureModeId, string> = {
  'pc-screen': 'PC screen only',
  'pc-combined': 'PC screen + mobile camera',
  'phone-combined': 'Phone screen + camera',
  'phone-screen': 'Phone screen only',
  'phone-camera': 'Camera only',
}

export const CaptureStudioView: React.FC<CaptureStudioViewProps> = ({
  device,
  config,
  sessions,
  diskFreeBytes,
  isScanning,
  sidebarOpen,
  onRefreshDevice,
  onUpdateConfig,
  onAction,
  onStopSession,
  onOpenWifiModal,
  onOpenHelpModal,
  onOpenDevicesSettings,
  onShowToast,
}) => {
  const connected = device?.status === 'DEVICE CONNECTED'
  const devId = device?.deviceId || undefined

  const mode = config.captureMode
  const isPhoneGroup =
    mode === 'phone-combined' || mode === 'phone-screen' || mode === 'phone-camera'
  const touchesPhone = mode !== 'pc-screen'

  const activeRecording = sessions.find(
    (s) =>
      s.kind === 'record_pc' ||
      s.kind === 'record_screen' ||
      s.kind === 'record_camera' ||
      s.kind === 'dual_record' ||
      s.kind === 'phone_dual_record'
  )
  const activeMirror = sessions.find((s) => s.kind === 'mirror')
  const activeDualPreview = sessions.find((s) => s.kind === 'dual_preview')

  // Live PC display desktopCapturer stream
  const [screenSources, setScreenSources] = useState<DesktopSourceItem[]>([])
  const [selectedScreenId, setSelectedScreenId] = useState<string>('')
  const [pcDimensions, setPcDimensions] = useState<{ w: number; h: number } | null>(null)
  const [pcStatus, setPcStatus] = useState<'connecting' | 'live' | 'error'>('connecting')
  const [pcError, setPcError] = useState<string | null>(null)
  const pcVideoRef = useRef<HTMLVideoElement | null>(null)
  const pcStreamRef = useRef<MediaStream | null>(null)

  // Live phone H.264 streams (in-app, zero floating windows)
  const [screenStreamId, setScreenStreamId] = useState<string | null>(null)
  const [camStreamId, setCamStreamId] = useState<string | null>(null)
  const [screenStatus, setScreenStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle')
  const [camStatus, setCamStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle')
  const [screenError, setScreenError] = useState<string | null>(null)
  const [camError, setCamError] = useState<string | null>(null)
  const [camEnabled, setCamEnabled] = useState<boolean>(true)
  const [virtualCamEnabled, setVirtualCamEnabled] = useState<boolean>(false)
  const [remoteControlOn, setRemoteControlOn] = useState<boolean>(false)
  const [previewLocked, setPreviewLocked] = useState<boolean>(false)
  const [snapshotFlash, setSnapshotFlash] = useState<boolean>(false)
  const [phoneDims, setPhoneDims] = useState<{ w: number; h: number } | null>(null)
  const [camDims, setCamDims] = useState<{ w: number; h: number } | null>(null)

  const screenStreamIdRef = useRef<string | null>(null)
  const camStreamIdRef = useRef<string | null>(null)
  const screenEpochRef = useRef<number>(0)
  const camEpochRef = useRef<number>(0)
  const activeScreenKeyRef = useRef<string>('')
  const activeCamKeyRef = useRef<string>('')
  const camRetryCountRef = useRef<number>(0)
  const startCamRef = useRef<(overrideSize?: string) => void>(() => {})
  const stageRef = useRef<HTMLDivElement | null>(null)

  const [resolution, setResolution] = useState<'1080p' | '720p'>('1080p')
  const [fps, setFps] = useState<number>(config.defaultCameraFps || 30)
  const [showQualityPanel, setShowQualityPanel] = useState<boolean>(false)
  const [previewZoom, setPreviewZoom] = useState<number>(100)
  const [previewPan, setPreviewPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const [previewFit, setPreviewFit] = useState<'contain' | 'cover'>('contain')
  const [previewMirror, setPreviewMirror] = useState<boolean>(false)
  const [showGrid, setShowGrid] = useState<boolean>(false)
  const [isPanning, setIsPanning] = useState<boolean>(false)
  const panDragRef = useRef<{
    startClientX: number
    startClientY: number
    startPanX: number
    startPanY: number
    moved: boolean
  } | null>(null)
  const suppressNextTapRef = useRef<boolean>(false)
  const nudgeTimerRef = useRef<number | null>(null)
  const nudgePointerRef = useRef<boolean>(false)
  const [vcamInfo, setVcamInfo] = useState<{
    hklmRegistered: boolean
    obsAvailable: boolean
    active: boolean
  } | null>(null)

  const bindPcVideoRef = (el: HTMLVideoElement | null) => {
    pcVideoRef.current = el
    if (el && pcStreamRef.current && el.srcObject !== pcStreamRef.current) {
      el.srcObject = pcStreamRef.current
      el.play().catch(() => {})
    }
  }

  useEffect(() => {
    const off = window.omniApi.onStreamStatus((st) => {
      if (st.kind === 'screen' && st.streamId === screenStreamIdRef.current) {
        if (st.status === 'live') {
          setScreenStatus('live')
          setScreenError(null)
        } else if (st.status === 'error') {
          setScreenStatus('error')
          setScreenError(st.message || 'Phone screen stream error')
          screenStreamIdRef.current = null
          setScreenStreamId(null)
        } else if (st.status === 'stopped') {
          setScreenStatus('idle')
          screenStreamIdRef.current = null
          setScreenStreamId(null)
        }
      }
      if (st.kind === 'camera' && st.streamId === camStreamIdRef.current) {
        if (st.status === 'live') {
          setCamStatus('live')
          setCamError(null)
        } else if (st.status === 'error') {
          const msg = st.message || 'Camera stream error'
          if (
            /Capture\/encoding error|IllegalStateException|0xfffffff4|0xfffffc0e|CodecException|CAMERA_IN_USE|MediaCodec/i.test(
              msg
            ) &&
            camRetryCountRef.current < 3
          ) {
            const attempt = ++camRetryCountRef.current
            camStreamIdRef.current = null
            setCamStreamId(null)
            setCamStatus('connecting')
            window.setTimeout(() => {
              startCamRef.current(attempt >= 2 ? '640x480' : '864x480')
            }, 450)
          } else {
            setCamStatus('error')
            setCamError(
              /IllegalStateException|0xfffffff4|0xfffffc0e|CodecException|CAMERA_IN_USE/i.test(msg)
                ? 'Phone camera was busy or resetting. Tap Retry camera.'
                : msg
            )
            camStreamIdRef.current = null
            setCamStreamId(null)
          }
        } else if (st.status === 'stopped') {
          setCamStatus('idle')
          camStreamIdRef.current = null
          setCamStreamId(null)
        }
      }
    })
    return () => {
      off()
    }
  }, [])

  useEffect(() => {
    window.omniApi.getVirtualCamStatus().then(setVcamInfo).catch(() => {})
  }, [camStatus, connected])

  useEffect(() => {
    return () => {
      if (nudgeTimerRef.current !== null) {
        window.clearInterval(nudgeTimerRef.current)
        nudgeTimerRef.current = null
      }
      pcStreamRef.current?.getTracks().forEach((t) => t.stop())
      window.omniApi.stopAllInAppStreams().catch(() => {})
    }
  }, [])

  const clampPan = (val: number) => Math.max(-600, Math.min(600, Math.round(val)))

  const nudgeFrame = useCallback((dx: number, dy: number) => {
    setPreviewPan((prev) => ({
      x: clampPan(prev.x + dx),
      y: clampPan(prev.y + dy),
    }))
  }, [])

  const stopNudgeHold = useCallback(() => {
    if (nudgeTimerRef.current !== null) {
      window.clearInterval(nudgeTimerRef.current)
      nudgeTimerRef.current = null
    }
  }, [])

  const startNudgeHold = useCallback(
    (dx: number, dy: number) => {
      stopNudgeHold()
      nudgeFrame(dx, dy)
      nudgeTimerRef.current = window.setInterval(() => {
        nudgeFrame(dx, dy)
      }, 85)
    },
    [nudgeFrame, stopNudgeHold]
  )

  useEffect(() => {
    const onStop = () => stopNudgeHold()
    window.addEventListener('pointerup', onStop)
    window.addEventListener('pointercancel', onStop)
    window.addEventListener('blur', onStop)
    return () => {
      window.removeEventListener('pointerup', onStop)
      window.removeEventListener('pointercancel', onStop)
      window.removeEventListener('blur', onStop)
    }
  }, [stopNudgeHold])

  const resetPreviewFrame = useCallback(() => {
    setPreviewZoom(100)
    setPreviewPan({ x: 0, y: 0 })
    setPreviewFit('contain')
    setPreviewMirror(false)
  }, [])

  const isFrameAdjusted =
    previewZoom !== 100 ||
    previewPan.x !== 0 ||
    previewPan.y !== 0 ||
    previewFit !== 'contain' ||
    previewMirror

  const refreshScreenStream = useCallback(async () => {
    setPcStatus('connecting')
    setPcError(null)
    try {
      const sources = await window.omniApi.getDesktopSources()
      const screens = sources.filter((s) => s.kind === 'screen')
      setScreenSources(screens)
      const targetId =
        selectedScreenId && screens.some((s) => s.id === selectedScreenId)
          ? selectedScreenId
          : screens[0]?.id || ''
      if (!targetId) {
        setPcStatus('error')
        setPcError('No display capture source returned by Windows.')
        return
      }

      if (!selectedScreenId) setSelectedScreenId(targetId)

      if (pcStreamRef.current) {
        pcStreamRef.current.getTracks().forEach((t) => t.stop())
        pcStreamRef.current = null
      }

      const stream = await openDesktopSourceStream(targetId)
      if (!stream) {
        setPcStatus('error')
        setPcError('Unable to open live PC display capture.')
        return
      }
      pcStreamRef.current = stream
      if (pcVideoRef.current) {
        pcVideoRef.current.srcObject = stream
        pcVideoRef.current.play().catch(() => {})
      }
      setPcStatus('live')
    } catch (err) {
      setPcStatus('error')
      setPcError(err instanceof Error ? err.message : 'PC capture error')
    }
  }, [selectedScreenId])

  useEffect(() => {
    if (!isPhoneGroup) {
      refreshScreenStream()
    } else if (pcStreamRef.current) {
      pcStreamRef.current.getTracks().forEach((t) => t.stop())
      pcStreamRef.current = null
    }
  }, [isPhoneGroup, refreshScreenStream])

  const stopScreenInApp = useCallback(async () => {
    screenEpochRef.current += 1
    activeScreenKeyRef.current = ''
    const id = screenStreamIdRef.current
    screenStreamIdRef.current = null
    setScreenStreamId(null)
    setScreenStatus('idle')
    if (id) await window.omniApi.stopInAppStream(id)
  }, [])

  const stopCamInApp = useCallback(async () => {
    camEpochRef.current += 1
    activeCamKeyRef.current = ''
    const id = camStreamIdRef.current
    camStreamIdRef.current = null
    setCamStreamId(null)
    setCamStatus('idle')
    if (id) await window.omniApi.stopInAppStream(id)
  }, [])

  const startScreenInApp = useCallback(async () => {
    if (!connected || !devId) return
    const savedKey = activeScreenKeyRef.current
    await stopScreenInApp()
    activeScreenKeyRef.current = savedKey
    const myEpoch = ++screenEpochRef.current
    setScreenStatus('connecting')
    setScreenError(null)
    const maxEdge =
      resolution === '720p' ? 720 : config.maxSize && config.maxSize > 0 ? config.maxSize : 1080
    const screenFps = mode === 'phone-combined' ? Math.min(fps, 30) : fps
    const res = await window.omniApi.startInAppStream('screen', {
      deviceId: devId,
      maxSize: maxEdge,
      maxFps: screenFps,
      screenOff: false,
    })
    if (myEpoch !== screenEpochRef.current) {
      if (res.ok && res.streamId) {
        window.omniApi.stopInAppStream(res.streamId).catch(() => {})
      }
      return
    }
    if (res.ok && res.streamId) {
      screenStreamIdRef.current = res.streamId
      setScreenStreamId(res.streamId)
    } else {
      setScreenStatus('error')
      setScreenError(res.message)
    }
  }, [connected, devId, resolution, config.maxSize, fps, stopScreenInApp])

  const startCamInApp = useCallback(async (overrideSize?: string) => {
    if (!connected || !devId) return
    const savedKey = activeCamKeyRef.current
    await stopCamInApp()
    activeCamKeyRef.current = savedKey
    const myEpoch = ++camEpochRef.current
    setCamStatus('connecting')
    setCamError(null)
    // Qualcomm MediaCodec intermittently throws 0xfffffff4 on high fps/res;
    // use 640x480@15fps for concurrent phone-combined and 1280x720@24fps for camera-only.
    const camSize =
      overrideSize || (mode === 'phone-combined' ? '640x480' : config.defaultCameraSize || '1280x720')
    const camFps = overrideSize || mode === 'phone-combined' ? 24 : Math.min(fps, 30)
    const res = await window.omniApi.startInAppStream('camera', {
      deviceId: devId,
      cameraFacing: config.defaultCameraFacing === 'front' ? 'front' : 'back',
      cameraSize: camSize,
      cameraFps: camFps,
      screenOff: mode === 'phone-camera' ? config.screenOffCamera : false,
    })
    if (myEpoch !== camEpochRef.current) {
      if (res.ok && res.streamId) {
        window.omniApi.stopInAppStream(res.streamId).catch(() => {})
      }
      return
    }
    if (res.ok && res.streamId) {
      camStreamIdRef.current = res.streamId
      setCamStreamId(res.streamId)
    } else {
      setCamStatus('error')
      setCamError(res.message)
    }
  }, [
    connected,
    devId,
    mode,
    resolution,
    fps,
    config.defaultCameraFacing,
    config.defaultCameraSize,
    config.screenOffCamera,
    stopCamInApp,
  ])
  startCamRef.current = startCamInApp

  useEffect(() => {
    if (!connected || !devId) {
      if (activeScreenKeyRef.current || screenStreamIdRef.current) stopScreenInApp()
      if (activeCamKeyRef.current || camStreamIdRef.current) stopCamInApp()
      return
    }

    const needsScreen = mode === 'phone-screen' || mode === 'phone-combined'
    const needsCam =
      virtualCamEnabled ||
      mode === 'phone-camera' ||
      mode === 'phone-combined' ||
      (mode === 'pc-combined' && camEnabled)

    const maxEdge =
      resolution === '720p' ? 720 : config.maxSize && config.maxSize > 0 ? config.maxSize : 1080
    const screenFps = mode === 'phone-combined' ? Math.min(fps, 30) : fps
    const nextScreenKey = needsScreen ? `${devId}|${maxEdge}|${screenFps}` : ''

    const facing = config.defaultCameraFacing === 'front' ? 'front' : 'back'
    const camSize = mode === 'phone-combined' ? '640x480' : config.defaultCameraSize || '1280x720'
    const camFps = mode === 'phone-combined' ? 24 : Math.min(fps, 30)
    const camScreenOff = mode === 'phone-camera' ? Boolean(config.screenOffCamera) : false
    const nextCamKey = needsCam ? `${devId}|${facing}|${camSize}|${camFps}|${camScreenOff}` : ''

    if (needsScreen) {
      if (nextScreenKey !== activeScreenKeyRef.current) {
        activeScreenKeyRef.current = nextScreenKey
        startScreenInApp()
      }
    } else if (activeScreenKeyRef.current || screenStreamIdRef.current) {
      stopScreenInApp()
    }

    if (needsCam) {
      if (nextCamKey !== activeCamKeyRef.current) {
        activeCamKeyRef.current = nextCamKey
        camRetryCountRef.current = 0
        startCamInApp()
      }
    } else if (activeCamKeyRef.current || camStreamIdRef.current) {
      stopCamInApp()
    }
  }, [
    connected,
    devId,
    mode,
    camEnabled,
    virtualCamEnabled,
    config.defaultCameraFacing,
    config.defaultCameraSize,
    config.screenOffCamera,
    config.maxSize,
    resolution,
    fps,
    startScreenInApp,
    stopScreenInApp,
    startCamInApp,
    stopCamInApp,
  ])

  const handleSnapshot = useCallback(async () => {
    const stage = stageRef.current
    if (!stage) return
    const sources = Array.from(stage.querySelectorAll('canvas, video')).filter((el) => {
      const r = el.getBoundingClientRect()
      if (r.width <= 4 || r.height <= 4) return false
      if (el instanceof HTMLCanvasElement) return el.width > 0 && el.height > 0
      if (el instanceof HTMLVideoElement) return el.videoWidth > 0 && el.videoHeight > 0
      return false
    }) as Array<HTMLCanvasElement | HTMLVideoElement>

    if (sources.length === 0) {
      onShowToast('Wait for the live preview frame before taking a snapshot.')
      return
    }

    const out = document.createElement('canvas')
    const ctx = out.getContext('2d')
    if (!ctx) return

    if (sources.length === 1) {
      const src = sources[0]
      const sw = src instanceof HTMLCanvasElement ? src.width : src.videoWidth
      const sh = src instanceof HTMLCanvasElement ? src.height : src.videoHeight
      out.width = sw
      out.height = sh
      if (previewMirror) {
        ctx.translate(sw, 0)
        ctx.scale(-1, 1)
      }
      ctx.drawImage(src, 0, 0, sw, sh)
    } else {
      const stageRect = stage.getBoundingClientRect()
      const scale = Math.min(2, window.devicePixelRatio || 1.5)
      out.width = Math.max(2, Math.round(stageRect.width * scale))
      out.height = Math.max(2, Math.round(stageRect.height * scale))
      ctx.fillStyle = '#090b10'
      ctx.fillRect(0, 0, out.width, out.height)
      for (const src of sources) {
        const r = src.getBoundingClientRect()
        const dx = (r.left - stageRect.left) * scale
        const dy = (r.top - stageRect.top) * scale
        const dw = r.width * scale
        const dh = r.height * scale
        ctx.drawImage(src, dx, dy, dw, dh)
      }
    }

    setSnapshotFlash(true)
    window.setTimeout(() => setSnapshotFlash(false), 180)
    const dataUrl = out.toDataURL('image/png')
    await onAction(window.omniApi.saveSnapshot(dataUrl))
  }, [onAction, onShowToast, previewMirror])

  const handleRecordClick = useCallback(async () => {
    if (activeRecording) {
      await onStopSession(activeRecording.id)
      return
    }
    if (touchesPhone && !connected) {
      onShowToast('Connect your phone first to use this mode.')
      return
    }

    const fmt = config.defaultFormat
    const facing = config.defaultCameraFacing
    const camSize = resolution === '720p' ? '1280x720' : '1600x1200'
    const safeCamFps = Math.min(fps, 30)

    if (mode === 'pc-screen') {
      await onAction(
        window.omniApi.launchRecordPcScreen({
          recordFormat: fmt,
          pcFps: fps,
        })
      )
    } else if (mode === 'pc-combined') {
      await onAction(
        window.omniApi.launchDualRecord({
          deviceId: devId,
          cameraFacing: facing,
          cameraFps: safeCamFps,
          cameraSize: config.defaultCameraSize || camSize,
          pcFps: fps,
          recordFormat: fmt,
          noWindow: true,
          audioSource: config.captureMicInCamera ? 'mic' : 'none',
        })
      )
    } else if (mode === 'phone-combined') {
      await onAction(
        window.omniApi.launchRecordPhoneDual({
          deviceId: devId,
          cameraFacing: facing,
          cameraFps: safeCamFps,
          cameraSize: '1280x720',
          recordFormat: fmt,
          noWindow: true,
          uhid: config.uhidBypass,
          audioSource: config.captureAudioInScreenRecord ? 'playback' : 'none',
        })
      )
    } else if (mode === 'phone-screen') {
      await onAction(
        window.omniApi.launchRecordScreen({
          deviceId: devId,
          recordFormat: fmt,
          maxFps: fps,
          noWindow: true,
          uhid: config.uhidBypass,
          screenOff: config.screenOffMirror,
          audioSource: config.captureAudioInScreenRecord ? 'playback' : 'none',
        })
      )
    } else if (mode === 'phone-camera') {
      await onAction(
        window.omniApi.launchRecordCamera({
          deviceId: devId,
          cameraFacing: facing,
          cameraFps: safeCamFps,
          cameraSize: config.defaultCameraSize || camSize,
          cameraRotation: config.cameraRotation ?? 0,
          recordFormat: fmt,
          noWindow: true,
          screenOff: config.screenOffCamera,
          audioSource: config.captureMicInCamera ? 'mic' : 'none',
        })
      )
    }
  }, [
    activeRecording,
    touchesPhone,
    connected,
    config,
    resolution,
    fps,
    mode,
    devId,
    onAction,
    onStopSession,
    onShowToast,
  ])

  const toggleFullscreen = useCallback(async () => {
    if (!stageRef.current) return
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {})
    } else {
      await stageRef.current.requestFullscreen().catch(() => {})
    }
  }, [])

  // Keyboard shortcuts (Ctrl+R record, Alt+F fullscreen, Alt+H/B/S/O phone controls)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r') {
        e.preventDefault()
        handleRecordClick()
        return
      }
      if (e.altKey && !e.ctrlKey) {
        const k = e.key.toLowerCase()
        if (k === 'f') {
          e.preventDefault()
          toggleFullscreen()
        } else if (connected && devId) {
          if (k === 'h') {
            e.preventDefault()
            window.omniApi.sendPhoneKey(devId, 3)
          } else if (k === 'b') {
            e.preventDefault()
            window.omniApi.sendPhoneKey(devId, 4)
          } else if (k === 's') {
            e.preventDefault()
            window.omniApi.sendPhoneKey(devId, 187)
          } else if (k === 'o' && e.shiftKey) {
            e.preventDefault()
            onAction(window.omniApi.wakeScreen(devId))
          } else if (k === 'o') {
            e.preventDefault()
            onAction(window.omniApi.turnScreenOff(devId))
          }
        }
      }
    }
    const onMenuRecord = () => handleRecordClick()
    const onMenuFullscreen = () => toggleFullscreen()

    window.addEventListener('keydown', onKey)
    window.addEventListener('omni:toggle-record', onMenuRecord)
    window.addEventListener('omni:toggle-fullscreen', onMenuFullscreen)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('omni:toggle-record', onMenuRecord)
      window.removeEventListener('omni:toggle-fullscreen', onMenuFullscreen)
    }
  }, [handleRecordClick, toggleFullscreen, connected, devId, onAction])

  const setSourceGroup = (group: 'pc' | 'phone') => {
    if (group === 'pc') {
      if (mode !== 'pc-screen' && mode !== 'pc-combined') {
        onUpdateConfig({ captureMode: 'pc-combined' })
      }
    } else {
      if (mode === 'pc-screen' || mode === 'pc-combined') {
        onUpdateConfig({ captureMode: 'phone-screen' })
      }
    }
  }

  const isLocked = Boolean(activeRecording)
  const blocked = touchesPhone && !connected
  const phoneStageBlocked = isPhoneGroup && !connected
  const liveCamActive = virtualCamEnabled

  const handleToggleLiveCamera = async () => {
    const next = !virtualCamEnabled
    setVirtualCamEnabled(next)
    try {
      const status = await window.omniApi.setVirtualCamEnabled(next)
      setVcamInfo(status)
    } catch {
      // ignore
    }
  }

  const handleChooseFolder = async () => {
    const picked = await window.omniApi.chooseRecordingsFolder()
    if (picked) {
      await onUpdateConfig({ recordingsDir: picked })
    }
  }

  const layout: PreviewLayout =
    mode === 'phone-camera'
      ? 'camera'
      : mode === 'pc-screen' || mode === 'phone-screen'
      ? 'screen'
      : config.previewLayout

  const cameraRot = mode === 'phone-camera' ? (config.cameraRotation ?? 0) : 0

  const handleRotateCamera = async () => {
    const next = (((config.cameraRotation ?? 0) + 90) % 360) as 0 | 90 | 180 | 270
    await onUpdateConfig({ cameraRotation: next })
    window.omniApi.setVirtualCamRotation(next).catch(() => {})
  }

  const showPrimaryCameraOnly = mode === 'phone-camera'
  const showDual = (mode === 'pc-combined' || mode === 'phone-combined') && camEnabled

  const statusPill = activeRecording
    ? { label: 'Recording', cls: 'badge-pill recording' }
    : !touchesPhone
    ? { label: pcDimensions ? 'Live PC' : 'Ready', cls: 'badge-pill connected' }
    : connected
    ? { label: 'Connected', cls: 'badge-pill connected' }
    : device?.status === 'DEVICE UNAUTHORIZED'
    ? { label: 'Unauthorized', cls: 'badge-pill' }
    : { label: 'Disconnected', cls: 'badge-pill' }

  const stageTitle =
    mode === 'pc-screen'
      ? 'PC display'
      : mode === 'pc-combined'
      ? 'PC display & mobile camera'
      : mode === 'phone-combined'
      ? 'Phone display & camera'
      : mode === 'phone-screen'
      ? 'Phone display'
      : 'Phone camera'

  const renderPcDisplayTile = () => {
    if (pcStatus === 'error') {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            padding: 20,
            textAlign: 'center',
            gap: 10,
            color: 'var(--muted)',
          }}
        >
          <span style={{ fontSize: 12.5 }}>{pcError || 'PC display preview unavailable.'}</span>
          <button type="button" className="btn primary" onClick={refreshScreenStream}>
            Retry PC display
          </button>
        </div>
      )
    }
    return (
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <video
          ref={bindPcVideoRef}
          autoPlay
          muted
          playsInline
          onLoadedMetadata={(e) => {
            setPcDimensions({
              w: e.currentTarget.videoWidth,
              h: e.currentTarget.videoHeight,
            })
            setPcStatus('live')
          }}
          style={{ width: '100%', height: '100%', objectFit: previewFit }}
        />
        {pcStatus === 'connecting' && !pcDimensions && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--muted)',
              fontSize: 12.5,
              pointerEvents: 'none',
            }}
          >
            Connecting PC display…
          </div>
        )}
      </div>
    )
  }

  const renderPhoneDisplayTile = () => {
    if (!connected) return null
    if (screenStreamId) {
      return (
        <H264StreamCanvas
          streamId={screenStreamId}
          objectFit={previewFit}
          label="Connecting phone display stream…"
          onFirstFrame={(w, h) => setPhoneDims({ w, h })}
          onTapScaled={
            remoteControlOn
              ? (nx, ny) => {
                  if (suppressNextTapRef.current) {
                    suppressNextTapRef.current = false
                    return
                  }
                  const w = phoneDims?.w || 1080
                  const h = phoneDims?.h || 2400
                  window.omniApi.tapPhoneScreen(devId, nx * w, ny * h)
                }
              : undefined
          }
          onSwipeScaled={
            remoteControlOn
              ? (x1, y1, x2, y2) => {
                  const w = phoneDims?.w || 1080
                  const h = phoneDims?.h || 2400
                  window.omniApi.swipePhoneScreen(devId, x1 * w, y1 * h, x2 * w, y2 * h, 220)
                }
              : undefined
          }
          onRetry={startScreenInApp}
          style={{ width: '100%', height: '100%' }}
        />
      )
    }
    return (
      <div style={{ textAlign: 'center', padding: 24, color: 'var(--muted)' }}>
        <p style={{ margin: '0 0 12px', fontSize: 13 }}>
          {screenStatus === 'error' ? screenError : 'Starting phone display stream…'}
        </p>
        {screenStatus === 'error' && (
          <button type="button" className="btn primary" onClick={startScreenInApp}>
            Retry display stream
          </button>
        )}
      </div>
    )
  }

  const renderPhoneCameraTile = (compact?: boolean) => {
    if (!connected) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            padding: compact ? 10 : 16,
            textAlign: 'center',
            color: 'var(--muted)',
            gap: 8,
            fontSize: compact ? 11 : 12.5,
          }}
        >
          <span>Connect phone for camera</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn primary"
              style={{ height: 26, fontSize: 11, padding: '0 9px' }}
              onClick={onRefreshDevice}
            >
              Scan
            </button>
            <button
              type="button"
              className="btn"
              style={{ height: 26, fontSize: 11, padding: '0 9px' }}
              onClick={onOpenWifiModal}
            >
              Wi-Fi
            </button>
          </div>
        </div>
      )
    }
    if (camStreamId) {
      return (
        <H264StreamCanvas
          streamId={camStreamId}
          objectFit={compact ? 'contain' : previewFit}
          rotation={compact ? 0 : cameraRot}
          label="Connecting phone camera…"
          onFirstFrame={(w, h) => {
            camRetryCountRef.current = 0
            if (!compact) setCamDims({ w, h })
          }}
          onRetry={() => startCamInApp()}
          style={{ width: '100%', height: '100%' }}
        />
      )
    }
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          padding: 16,
          textAlign: 'center',
          color: 'var(--muted)',
          gap: 10,
        }}
      >
        <span style={{ fontSize: compact ? 11 : 13 }}>
          {camStatus === 'error' ? camError || 'Camera stream blocked' : 'Starting phone camera…'}
        </span>
        {camStatus === 'error' && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn primary" onClick={() => startCamInApp()}>
              Retry camera
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => onAction(window.omniApi.releaseCameraLock(devId))}
            >
              Unlock
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
      {/* COLLAPSIBLE 380px CONTEXT SIDEBAR */}
      {sidebarOpen && (
        <aside id="capture-controls" className="context-sidebar">
          <div
            className="scroll"
            style={{
              flex: 1,
              padding: '14px 16px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: 11,
            }}
          >
            {/* Header + Device Chip */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <h1 style={{ margin: 0, fontSize: 21, fontWeight: 700, letterSpacing: '-0.02em' }}>
                Capture
              </h1>
              {connected ? (
                <span
                  className="badge-pill accent"
                  title={`${device?.properties.model || 'Android'} (${device?.isWireless ? 'Wi-Fi' : 'USB'})`}
                >
                  {device?.properties.model || 'Android'} · {device?.battery.level || 'USB'}
                </span>
              ) : (
                <button
                  type="button"
                  className="badge-pill"
                  onClick={onRefreshDevice}
                  style={{ cursor: 'pointer' }}
                  title="Scan for connected phone"
                >
                  {isScanning ? 'Scanning…' : 'No phone'}
                </button>
              )}
            </div>

            {/* Live Phone Camera Quick Card */}
            <div
              data-tour="vcam-card"
              className="sidebar-card"
              title="Broadcasts live phone camera as 'OmniCapture Camera' & 'OBS Virtual Camera' for Chrome, Zoom & Meet"
              style={{
                padding: '9px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>
                    Live phone camera
                  </span>
                  <span
                    style={{
                      fontSize: 10.5,
                      fontWeight: liveCamActive ? 700 : 400,
                      color: liveCamActive ? 'var(--accent)' : 'var(--muted)',
                    }}
                  >
                    Virtual webcam
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: liveCamActive ? 600 : 400,
                      color: liveCamActive ? 'var(--accent)' : 'var(--muted)',
                    }}
                  >
                    {liveCamActive ? 'On' : 'Off'}
                  </span>
                  <input
                    type="checkbox"
                    className="sw"
                    checked={liveCamActive}
                    aria-label="Live phone camera"
                    onChange={handleToggleLiveCamera}
                  />
                </div>
              </div>
              {vcamInfo && !vcamInfo.hklmRegistered && (
                <button
                  type="button"
                  className="btn"
                  onClick={async () => {
                    await onAction(window.omniApi.registerVirtualCamSystem())
                    const next = await window.omniApi.getVirtualCamStatus()
                    setVcamInfo(next)
                  }}
                  style={{
                    width: '100%',
                    marginTop: 2,
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: 'var(--accent)',
                    borderColor: 'var(--accent)',
                    justifyContent: 'center',
                  }}
                >
                  Install &ldquo;OmniCapture Camera&rdquo; for Zoom &amp; browsers
                </button>
              )}
            </div>

            {/* Capture Settings + PC/Phone Segmented Toggle */}
            <div data-tour="capture-modes" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>
                Capture settings
              </span>

              <div className="seg-track">
                <button
                  type="button"
                  className={`sg ${!isPhoneGroup ? 'active' : ''}`}
                  disabled={isLocked}
                  onClick={() => setSourceGroup('pc')}
                >
                  <PcMonitorIcon />
                  <span>PC</span>
                </button>
                <button
                  type="button"
                  className={`sg ${isPhoneGroup ? 'active' : ''}`}
                  disabled={isLocked}
                  onClick={() => setSourceGroup('phone')}
                >
                  <PhoneOutlineIcon width={10} height={15} />
                  <span>Phone</span>
                </button>
              </div>
            </div>

            {/* Capture Source Radio List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="cap" style={{ marginBottom: 4 }}>
                Capture source
              </span>
              {!isPhoneGroup ? (
                <>
                  <label className={`mode ${mode === 'pc-screen' ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="capture-mode"
                      checked={mode === 'pc-screen'}
                      disabled={isLocked}
                      onChange={() => onUpdateConfig({ captureMode: 'pc-screen' })}
                      style={{ display: 'none' }}
                    />
                    <span className="mode-dot" />
                    <span>PC screen</span>
                  </label>

                  <label className={`mode ${mode === 'pc-combined' ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="capture-mode"
                      checked={mode === 'pc-combined'}
                      disabled={isLocked}
                      onChange={() => onUpdateConfig({ captureMode: 'pc-combined' })}
                      style={{ display: 'none' }}
                    />
                    <span className="mode-dot" />
                    <span>PC screen + mobile camera</span>
                  </label>

                  {screenSources.length > 1 && (
                    <label className="fl" style={{ marginTop: 6 }}>
                      <span>Display</span>
                      <select
                        className="sel"
                        disabled={isLocked}
                        value={selectedScreenId}
                        onChange={(e) => setSelectedScreenId(e.target.value)}
                      >
                        {screenSources.map((src) => (
                          <option key={src.id} value={src.id}>
                            {src.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              ) : (
                <>
                  <label className={`mode ${mode === 'phone-combined' ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="capture-mode"
                      checked={mode === 'phone-combined'}
                      disabled={isLocked}
                      onChange={() => onUpdateConfig({ captureMode: 'phone-combined' })}
                      style={{ display: 'none' }}
                    />
                    <span className="mode-dot" />
                    <span>Phone screen + camera</span>
                  </label>

                  <label className={`mode ${mode === 'phone-screen' ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="capture-mode"
                      checked={mode === 'phone-screen'}
                      disabled={isLocked}
                      onChange={() => onUpdateConfig({ captureMode: 'phone-screen' })}
                      style={{ display: 'none' }}
                    />
                    <span className="mode-dot" />
                    <span>Phone screen only</span>
                  </label>

                  <label className={`mode ${mode === 'phone-camera' ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="capture-mode"
                      checked={mode === 'phone-camera'}
                      disabled={isLocked}
                      onChange={() => onUpdateConfig({ captureMode: 'phone-camera' })}
                      style={{ display: 'none' }}
                    />
                    <span className="mode-dot" />
                    <span>Camera only</span>
                  </label>
                </>
              )}
            </div>

            <div style={{ height: 1, background: 'var(--border)' }} />

            {/* Collapsible Quality & Format Row */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                onClick={() => setShowQualityPanel((v) => !v)}
                aria-expanded={showQualityPanel}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '8px 10px',
                  background: 'var(--sidebar-card)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  cursor: 'pointer',
                  color: 'var(--text)',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1 }}>
                  <span className="cap" style={{ fontSize: 9.5 }}>
                    Quality &amp; format
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 600 }}>
                    {mode === 'pc-screen' || mode === 'phone-screen'
                      ? `${resolution} · ${fps} fps · ${config.defaultFormat.toUpperCase()}`
                      : `${config.defaultCameraFacing === 'front' ? 'Front' : 'Back'} · ${resolution} · ${fps} fps · ${config.defaultFormat.toUpperCase()}`}
                  </span>
                </div>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                  {showQualityPanel ? '▴' : '▾'}
                </span>
              </button>

              {showQualityPanel && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label className="fl">
                    <span>Camera</span>
                    <select
                      className="sel"
                      disabled={isLocked || mode === 'pc-screen' || mode === 'phone-screen'}
                      value={config.defaultCameraFacing}
                      onChange={(e) =>
                        onUpdateConfig({ defaultCameraFacing: e.target.value as 'back' | 'front' })
                      }
                    >
                      <option value="back">Back</option>
                      <option value="front">Front</option>
                    </select>
                  </label>

                  <label className="fl">
                    <span>Resolution</span>
                    <select
                      className="sel"
                      disabled={isLocked}
                      value={resolution}
                      onChange={(e) => setResolution(e.target.value as '1080p' | '720p')}
                    >
                      <option value="1080p">1080p</option>
                      <option value="720p">720p</option>
                    </select>
                  </label>

                  <label className="fl">
                    <span>Frame rate</span>
                    <select
                      className="sel"
                      disabled={isLocked}
                      value={fps}
                      onChange={(e) => setFps(Number(e.target.value))}
                    >
                      <option value={30}>30 fps</option>
                      <option value={60}>60 fps</option>
                    </select>
                  </label>

                  <label className="fl">
                    <span>Format</span>
                    <select
                      className="sel"
                      disabled={isLocked}
                      value={config.defaultFormat}
                      onChange={(e) =>
                        onUpdateConfig({ defaultFormat: e.target.value as 'mp4' | 'mkv' })
                      }
                    >
                      <option value="mp4">MP4</option>
                      <option value="mkv">MKV</option>
                    </select>
                  </label>
                </div>
              )}
            </div>

            <div style={{ height: 1, background: 'var(--border)' }} />

            {/* Audio Input (2-Row Figma Control: PC Microphone + Phone Audio) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <span className="cap">Audio input</span>
              <MicMeter
                enabled={config.capturePcMicInRecord !== false}
                onToggle={() =>
                  onUpdateConfig({
                    capturePcMicInRecord: !(config.capturePcMicInRecord !== false),
                  })
                }
              />

              {(() => {
                const phoneAudioActive =
                  mode === 'phone-camera'
                    ? config.captureMicInCamera
                    : config.captureAudioInScreenRecord
                const togglePhoneAudio = () =>
                  mode === 'phone-camera'
                    ? onUpdateConfig({ captureMicInCamera: !config.captureMicInCamera })
                    : onUpdateConfig({
                        captureAudioInScreenRecord: !config.captureAudioInScreenRecord,
                      })
                return (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div
                      style={{
                        flex: 1,
                        minWidth: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 5,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>
                          Phone audio
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                          {!connected ? 'Offline' : phoneAudioActive ? 'Active' : 'Muted'}
                        </span>
                      </div>
                      <div className="meter">
                        <div
                          className="lvl"
                          style={{
                            clipPath: `inset(0 ${connected && phoneAudioActive ? 42 : 100}% 0 0)`,
                          }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      className={`audio-toggle-sq ${phoneAudioActive ? 'active' : ''}`}
                      onClick={togglePhoneAudio}
                      aria-pressed={phoneAudioActive}
                      aria-label={phoneAudioActive ? 'Mute phone audio' : 'Enable phone audio'}
                      title={
                        mode === 'phone-camera'
                          ? 'Toggle phone microphone in camera feed'
                          : 'Toggle device playback audio'
                      }
                    >
                      <SpeakerIcon size={14} />
                    </button>
                  </div>
                )
              })()}
            </div>

            <div style={{ height: 1, background: 'var(--border)' }} />

            {/* Save To */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="cap">Save to</span>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span
                  title={config.recordingsDir}
                  style={{
                    fontSize: 13,
                    fontWeight: 500,
                    color: 'var(--text)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {formatFolderShort(config.recordingsDir)}
                </span>
                <button type="button" className="link" onClick={handleChooseFolder}>
                  Change
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* MAIN CAPTURE STUDIO STAGE */}
      <main
        id="capture-page"
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          padding: '14px 20px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          background: 'var(--bg)',
        }}
      >
        {/* Top Studio Heading */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flex: 'none' }}>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
            Capture studio
          </h2>
          {!sidebarOpen && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="badge-pill">{MODE_LABELS[mode]}</span>
              {connected && (
                <span className="badge-pill accent">
                  {device?.properties.model || 'Android'} · {device?.isWireless ? 'Wi-Fi' : 'USB'}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Center Preview Card */}
        <section
          ref={stageRef}
          className="card"
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {/* Card Header Bar */}
          <div
            style={{
              height: 40,
              flex: 'none',
              padding: '0 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {isPhoneGroup ? (
                <PhoneOutlineIcon width={10} height={15} />
              ) : (
                <PcMonitorIcon />
              )}
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>
                {stageTitle}
              </span>
              {connected && touchesPhone && (
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                  · {device?.properties.model || 'Phone'} ({device?.isWireless ? 'Wi-Fi' : 'USB'})
                </span>
              )}
            </div>

            <div data-tour="stage-toolbar" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              {!phoneStageBlocked && (
                <>
                  <button
                    type="button"
                    onClick={() => setPreviewFit((f) => (f === 'contain' ? 'cover' : 'contain'))}
                    aria-label={previewFit === 'cover' ? 'Switch to Fit' : 'Switch to Fill'}
                    title={previewFit === 'cover' ? 'Fill (click for Fit)' : 'Fit (click for Fill)'}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: previewFit === 'cover' ? 'var(--selected)' : 'transparent',
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                      padding: '4px 7px',
                      color: previewFit === 'cover' ? 'var(--accent)' : 'var(--muted)',
                      cursor: 'pointer',
                    }}
                  >
                    {previewFit === 'cover' ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowGrid((g) => !g)}
                    aria-label="Toggle framing grid"
                    title="Toggle 3×3 rule-of-thirds framing grid"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: showGrid ? 'var(--selected)' : 'transparent',
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                      padding: '4px 7px',
                      color: showGrid ? 'var(--accent)' : 'var(--muted)',
                      cursor: 'pointer',
                    }}
                  >
                    <Grid3x3 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMirror((m) => !m)}
                    aria-label="Mirror preview horizontally"
                    title="Flip preview horizontally (mirror)"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: previewMirror ? 'var(--selected)' : 'transparent',
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                      padding: '4px 7px',
                      color: previewMirror ? 'var(--accent)' : 'var(--muted)',
                      cursor: 'pointer',
                    }}
                  >
                    <FlipHorizontal2 size={14} />
                  </button>
                  <button
                    type="button"
                    aria-pressed={previewLocked}
                    aria-label={previewLocked ? 'Unlock preview' : 'Lock preview'}
                    onClick={() => setPreviewLocked((l) => !l)}
                    title="Lock preview zoom & position (remote control and recording still work)"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: previewLocked ? 'var(--selected)' : 'transparent',
                      border: previewLocked ? '1px solid var(--banner-border)' : '1px solid var(--border)',
                      borderRadius: 6,
                      padding: '4px 7px',
                      color: previewLocked ? 'var(--accent)' : 'var(--muted)',
                      cursor: 'pointer',
                    }}
                  >
                    {previewLocked ? <Lock size={14} /> : <Unlock size={14} />}
                  </button>
                  <button
                    type="button"
                    onClick={handleSnapshot}
                    aria-label="Take snapshot"
                    title="Save instant PNG snapshot of current preview"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: 'transparent',
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                      padding: '4px 7px',
                      color: 'var(--text)',
                      cursor: 'pointer',
                    }}
                  >
                    <Camera size={14} />
                  </button>
                  {mode === 'phone-camera' && !activeRecording && (
                    <button
                      type="button"
                      onClick={handleRotateCamera}
                      aria-label="Rotate camera 90 degrees"
                      title={`Rotate camera preview and virtual webcam 90° clockwise${cameraRot ? ` (${cameraRot}°)` : ''}`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        background: cameraRot ? 'var(--selected)' : 'transparent',
                        border: '1px solid var(--border)',
                        borderRadius: 6,
                        padding: '4px 7px',
                        color: cameraRot ? 'var(--accent)' : 'var(--text)',
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <RotateCw size={14} />
                      {cameraRot > 0 && <span>{cameraRot}°</span>}
                    </button>
                  )}
                </>
              )}
              {connected && !activeRecording && (screenStreamId || camStreamId) && (
                <button
                  type="button"
                  aria-label="Reconnect stream"
                  title="Reconnect stream"
                  onClick={() => {
                    if (screenStreamId) startScreenInApp()
                    if (camStreamId) startCamInApp()
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'transparent',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    padding: '4px 7px',
                    color: 'var(--muted)',
                    cursor: 'pointer',
                  }}
                >
                  <RefreshCw size={13} />
                </button>
              )}
              <span className={statusPill.cls}>{statusPill.label}</span>
            </div>
          </div>

          {/* Preview Canvas Body */}
          <div
            tabIndex={0}
            onKeyDown={(e) => {
              if (previewLocked) return
              const step = e.shiftKey ? 48 : 20
              if (e.key === 'ArrowUp') {
                e.preventDefault()
                nudgeFrame(0, -step)
              } else if (e.key === 'ArrowDown') {
                e.preventDefault()
                nudgeFrame(0, step)
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault()
                nudgeFrame(-step, 0)
              } else if (e.key === 'ArrowRight') {
                e.preventDefault()
                nudgeFrame(step, 0)
              } else if (e.key === '+' || e.key === '=') {
                e.preventDefault()
                setPreviewZoom((z) => Math.min(300, z + 25))
              } else if (e.key === '-') {
                e.preventDefault()
                setPreviewZoom((z) => Math.max(50, z - 25))
              } else if (e.key === '0') {
                e.preventDefault()
                resetPreviewFrame()
              }
            }}
            onWheel={(e) => {
              if (phoneStageBlocked || previewLocked) return
              const delta = e.deltaY < 0 ? 15 : -15
              setPreviewZoom((z) => Math.max(50, Math.min(300, z + delta)))
            }}
            onPointerDown={(e) => {
              if (phoneStageBlocked || previewLocked || remoteControlOn || e.button !== 0) return
              if ((e.target as HTMLElement).closest('button')) return
              panDragRef.current = {
                startClientX: e.clientX,
                startClientY: e.clientY,
                startPanX: previewPan.x,
                startPanY: previewPan.y,
                moved: false,
              }
              setIsPanning(true)
            }}
            onPointerMove={(e) => {
              const drag = panDragRef.current
              if (!drag) return
              const dx = e.clientX - drag.startClientX
              const dy = e.clientY - drag.startClientY
              if (!drag.moved && Math.hypot(dx, dy) > 5) {
                drag.moved = true
                suppressNextTapRef.current = true
              }
              if (drag.moved) {
                setPreviewPan({
                  x: clampPan(drag.startPanX + dx),
                  y: clampPan(drag.startPanY + dy),
                })
              }
            }}
            onPointerUp={() => {
              panDragRef.current = null
              setIsPanning(false)
            }}
            onPointerCancel={() => {
              panDragRef.current = null
              setIsPanning(false)
            }}
            style={{
              flex: 1,
              minHeight: 0,
              background: 'var(--well)',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              outline: 'none',
              cursor:
                !phoneStageBlocked
                  ? remoteControlOn
                    ? 'pointer'
                    : previewLocked
                    ? 'default'
                    : isPanning
                    ? 'grabbing'
                    : 'grab'
                  : 'default',
            }}
          >
            {/* Empty / Disconnected / Unauthorized Phone State */}
            {phoneStageBlocked && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  maxWidth: 420,
                  padding: 24,
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: 'var(--selected)',
                    color: 'var(--accent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 14,
                  }}
                >
                  <PhoneOutlineIcon width={13} height={20} />
                </div>

                <h3 style={{ margin: '0 0 14px', fontSize: 17, fontWeight: 700, color: 'var(--text)' }}>
                  {isScanning
                    ? 'Scanning…'
                    : device?.status === 'DEVICE UNAUTHORIZED'
                    ? 'Allow USB debugging'
                    : 'Connect phone'}
                </h3>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button
                    type="button"
                    className="btn primary"
                    disabled={isScanning}
                    onClick={onRefreshDevice}
                  >
                    {isScanning ? 'Scanning…' : 'Scan phone'}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={onOpenWifiModal}
                  >
                    Wi-Fi ADB
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onOpenHelpModal}
                  style={{
                    marginTop: 12,
                    background: 'transparent',
                    border: 0,
                    color: 'var(--muted)',
                    fontSize: 11.5,
                    cursor: 'pointer',
                  }}
                >
                  USB debugging guide
                </button>
              </div>
            )}

            {/* Snapshot Shutter Flash Overlay */}
            {snapshotFlash && (
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'rgba(255, 255, 255, 0.55)',
                  pointerEvents: 'none',
                  zIndex: 12,
                }}
              />
            )}

            {/* Live Recording Indicator Overlay (keeps live preview visible) */}
            {!phoneStageBlocked && activeRecording && (
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  zIndex: 8,
                  boxShadow:
                    activeRecording.status === 'paused'
                      ? 'inset 0 0 0 2px rgba(245, 158, 11, 0.6)'
                      : 'inset 0 0 0 2px rgba(239, 68, 68, 0.55)',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    top: 12,
                    left: 12,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '5px 11px',
                    borderRadius: 999,
                    background: 'rgba(15, 17, 23, 0.78)',
                    border:
                      activeRecording.status === 'paused'
                        ? '1px solid rgba(245, 158, 11, 0.6)'
                        : '1px solid rgba(239, 68, 68, 0.55)',
                    color: '#fff',
                    fontSize: 11.5,
                    fontWeight: 700,
                    letterSpacing: '0.02em',
                    backdropFilter: 'blur(6px)',
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: activeRecording.status === 'paused' ? '#f59e0b' : '#ef4444',
                      boxShadow: activeRecording.status === 'paused' ? '0 0 8px #f59e0b' : '0 0 8px #ef4444',
                    }}
                  />
                  <span>{activeRecording.status === 'paused' ? 'PAUSED' : 'REC'}</span>
                  <span style={{ opacity: 0.75, fontWeight: 500 }}>·</span>
                  <RecordingTimer
                    startedAt={activeRecording.startedAt}
                    pausedAt={activeRecording.pausedAt ?? null}
                    totalPausedMs={activeRecording.totalPausedMs ?? 0}
                    compact
                  />
                  <span style={{ opacity: 0.75, fontWeight: 500 }}>· {config.defaultFormat.toUpperCase()}</span>
                </div>
              </div>
            )}

            {/* Live In-App Previews */}
            {!phoneStageBlocked && (
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  transform: `translate(${previewPan.x}px, ${previewPan.y}px) scale(${previewZoom / 100})${previewMirror ? ' scaleX(-1)' : ''}`,
                  transformOrigin: 'center center',
                  transition: isPanning ? 'none' : 'transform 120ms ease',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {showPrimaryCameraOnly ? (
                  renderPhoneCameraTile(false)
                ) : layout === 'split' && showDual ? (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: 12,
                      padding: 16,
                    }}
                  >
                    <div
                      style={{
                        background: 'var(--well)',
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                        overflow: 'hidden',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {isPhoneGroup ? renderPhoneDisplayTile() : renderPcDisplayTile()}
                    </div>
                    <div
                      style={{
                        background: 'var(--well)',
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                        overflow: 'hidden',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {renderPhoneCameraTile(false)}
                    </div>
                  </div>
                ) : layout === 'camera' && showDual ? (
                  renderPhoneCameraTile(false)
                ) : (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      position: 'relative',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {isPhoneGroup ? renderPhoneDisplayTile() : renderPcDisplayTile()}

                    {/* Floating Corner PiP for Phone Camera in Dual Mode */}
                    {showDual && layout === 'corner' && (
                      <div
                        style={{
                          position: 'absolute',
                          right: 18,
                          bottom: 18,
                          width: 210,
                          height: 140,
                          borderRadius: 10,
                          border: '1px solid var(--border)',
                          background: 'var(--surface)',
                          boxShadow: '0 10px 26px rgba(0,0,0,0.35)',
                          overflow: 'hidden',
                        }}
                      >
                        {renderPhoneCameraTile(true)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 3x3 Rule-of-Thirds Composition Grid */}
            {showGrid && !phoneStageBlocked && (
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  zIndex: 4,
                }}
              >
                <div style={{ position: 'absolute', left: '33.33%', top: 0, bottom: 0, width: 1, background: 'rgba(255,255,255,0.22)' }} />
                <div style={{ position: 'absolute', left: '66.66%', top: 0, bottom: 0, width: 1, background: 'rgba(255,255,255,0.22)' }} />
                <div style={{ position: 'absolute', top: '33.33%', left: 0, right: 0, height: 1, background: 'rgba(255,255,255,0.22)' }} />
                <div style={{ position: 'absolute', top: '66.66%', left: 0, right: 0, height: 1, background: 'rgba(255,255,255,0.22)' }} />
                <div style={{ position: 'absolute', left: '50%', top: '50%', width: 18, height: 1, transform: 'translate(-50%, -50%)', background: 'rgba(138,162,255,0.65)' }} />
                <div style={{ position: 'absolute', left: '50%', top: '50%', width: 1, height: 18, transform: 'translate(-50%, -50%)', background: 'rgba(138,162,255,0.65)' }} />
              </div>
            )}
          </div>

          {/* Card Footer Toolbar */}
          <div
            style={{
              minHeight: 40,
              flex: 'none',
              padding: '6px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              rowGap: 6,
              columnGap: 10,
              borderTop: '1px solid var(--border-subtle)',
              fontSize: 11.5,
              color: 'var(--muted)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                {(() => {
                  const activeDims =
                    mode === 'pc-screen' || mode === 'pc-combined'
                      ? pcDimensions
                      : mode === 'phone-camera'
                      ? camDims
                      : phoneDims
                  return activeDims ? `${activeDims.w} × ${activeDims.h}` : resolution
                })()}{' '}
                · {fps} fps · {config.defaultFormat.toUpperCase()}
              </span>

              {showDual && !phoneStageBlocked && !activeRecording && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 2,
                    borderLeft: '1px solid var(--border)',
                    paddingLeft: 10,
                    flexShrink: 0,
                  }}
                >
                  {(['corner', 'split', 'camera', 'screen'] as PreviewLayout[]).map((ly) => {
                    const icon =
                      ly === 'corner' ? (
                        <PictureInPicture2 size={14} />
                      ) : ly === 'split' ? (
                        <Columns2 size={14} />
                      ) : ly === 'camera' ? (
                        <Video size={14} />
                      ) : (
                        <Smartphone size={14} />
                      )
                    const label =
                      ly === 'corner'
                        ? 'Corner PiP layout'
                        : ly === 'split'
                        ? 'Split side-by-side layout'
                        : ly === 'camera'
                        ? 'Camera only layout'
                        : 'Screen only layout'
                    return (
                      <button
                        key={ly}
                        type="button"
                        className="lay"
                        aria-pressed={layout === ly}
                        aria-label={label}
                        title={label}
                        onClick={() => onUpdateConfig({ previewLayout: ly })}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: 28,
                          height: 24,
                          padding: 0,
                        }}
                      >
                        {icon}
                      </button>
                    )
                  })}
                </div>
              )}

              {connected && !activeRecording && (mode === 'phone-screen' || mode === 'phone-combined' || mode === 'phone-camera') && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    borderLeft: '1px solid var(--border)',
                    paddingLeft: 10,
                    flexShrink: 0,
                  }}
                >
                  <button
                    type="button"
                    aria-pressed={remoteControlOn}
                    aria-label={remoteControlOn ? 'Remote Control On' : 'Remote Control'}
                    onClick={() => {
                      if (activeMirror) onStopSession(activeMirror.id)
                      setRemoteControlOn((v) => !v)
                    }}
                    title={remoteControlOn ? 'Remote Control: On (click to disable)' : 'Toggle in-app phone remote control'}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: remoteControlOn ? 'var(--selected)' : 'transparent',
                      border: remoteControlOn ? '1px solid var(--banner-border)' : '1px solid transparent',
                      borderRadius: 6,
                      width: 28,
                      height: 24,
                      padding: 0,
                      color: remoteControlOn ? 'var(--accent)' : 'var(--muted)',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    <Gamepad2 size={14} />
                  </button>

                  {remoteControlOn && (
                    <>
                      {(mode === 'phone-screen' || mode === 'phone-combined') && (
                        <>
                          <button
                            type="button"
                            onClick={() => onAction(window.omniApi.sendPhoneKey(devId, 4))}
                            aria-label="Android Back"
                            title="Send Android Back (Alt+B)"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: 'transparent',
                              border: 0,
                              width: 24,
                              height: 24,
                              color: 'var(--muted)',
                              cursor: 'pointer',
                            }}
                          >
                            <ArrowLeft size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onAction(window.omniApi.sendPhoneKey(devId, 3))}
                            aria-label="Android Home"
                            title="Send Android Home (Alt+H)"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: 'transparent',
                              border: 0,
                              width: 24,
                              height: 24,
                              color: 'var(--muted)',
                              cursor: 'pointer',
                            }}
                          >
                            <Home size={14} />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onAction(window.omniApi.turnScreenOff(devId))}
                        aria-label="Turn phone screen off"
                        title="Turn phone screen off (Alt+O)"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: 'transparent',
                          border: 0,
                          width: 24,
                          height: 24,
                          color: 'var(--muted)',
                          cursor: 'pointer',
                        }}
                      >
                        <Moon size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onAction(window.omniApi.wakeScreen(devId))}
                        aria-label="Wake phone screen"
                        title="Wake phone screen (Alt+Shift+O)"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: 'transparent',
                          border: 0,
                          width: 24,
                          height: 24,
                          color: 'var(--muted)',
                          cursor: 'pointer',
                        }}
                      >
                        <Sun size={14} />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, marginLeft: 'auto' }}>
              {!phoneStageBlocked && (
                <>
                  <div
                    className="zoom-pill"
                    aria-label="Move frame position"
                    aria-disabled={previewLocked}
                    style={previewLocked ? { opacity: 0.45, pointerEvents: 'none' } : undefined}
                  >
                    {(
                      [
                        { label: '◀', title: 'Move frame left (or drag / Left Arrow)', aria: 'Move frame left', dx: -24, dy: 0 },
                        { label: '▲', title: 'Move frame up (or drag / Up Arrow)', aria: 'Move frame up', dx: 0, dy: -24 },
                        { label: '▼', title: 'Move frame down (or drag / Down Arrow)', aria: 'Move frame down', dx: 0, dy: 24 },
                        { label: '▶', title: 'Move frame right (or drag / Right Arrow)', aria: 'Move frame right', dx: 24, dy: 0 },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.aria}
                        type="button"
                        className="zoom-btn"
                        onPointerDown={() => {
                          nudgePointerRef.current = true
                          startNudgeHold(d.dx, d.dy)
                        }}
                        onClick={() => {
                          if (nudgePointerRef.current) {
                            nudgePointerRef.current = false
                            return
                          }
                          nudgeFrame(d.dx, d.dy)
                        }}
                        onPointerUp={stopNudgeHold}
                        onPointerLeave={stopNudgeHold}
                        title={d.title}
                        aria-label={d.aria}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>

                  <div
                    className="zoom-pill"
                    aria-label="Preview zoom"
                    aria-disabled={previewLocked}
                    style={previewLocked ? { opacity: 0.45, pointerEvents: 'none' } : undefined}
                  >
                    <button
                      type="button"
                      className="zoom-btn"
                      onClick={() => setPreviewZoom((z) => Math.max(50, z - 25))}
                      title="Zoom out"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      className="zoom-btn"
                      onClick={() => setPreviewZoom(100)}
                      style={{ minWidth: 42, color: 'var(--text)', fontWeight: 600 }}
                      title="Reset zoom to 100%"
                    >
                      {previewZoom}%
                    </button>
                    <button
                      type="button"
                      className="zoom-btn"
                      onClick={() => setPreviewZoom((z) => Math.min(300, z + 25))}
                      title="Zoom in"
                    >
                      +
                    </button>
                  </div>

                  {isFrameAdjusted && !previewLocked && (
                    <button
                      type="button"
                      className="btn"
                      onClick={resetPreviewFrame}
                      style={{ height: 26, fontSize: 11, padding: '0 8px', whiteSpace: 'nowrap' }}
                      title="Reset pan, zoom, fit, and mirror (0 key)"
                    >
                      Reset
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      background: 'transparent',
                      border: 0,
                      color: 'var(--muted)',
                      fontSize: 11.5,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                    title="Toggle fullscreen (Alt + F)"
                  >
                    <FullscreenIcon />
                    <span>Fullscreen</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Bottom Recording Transport Bar */}
        <footer
          data-tour="record-bar"
          className="card"
          style={{
            height: 64,
            flex: 'none',
            padding: '0 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, minWidth: 0 }}>
            <RecordingTimer
              startedAt={activeRecording?.startedAt ?? null}
              pausedAt={activeRecording?.pausedAt ?? null}
              totalPausedMs={activeRecording?.totalPausedMs ?? 0}
            />

            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 13.5,
                  fontWeight: 700,
                  color: 'var(--text)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {activeRecording
                  ? activeRecording.status === 'paused'
                    ? `Paused ${MODE_LABELS[mode].toLowerCase()}`
                    : `Recording ${MODE_LABELS[mode].toLowerCase()}`
                  : blocked
                  ? 'Connect a phone to start recording'
                  : 'Ready to record'}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 1 }}>
                {activeRecording
                  ? activeRecording.status === 'paused'
                    ? `${config.defaultFormat.toUpperCase()} · Paused — resume or stop to save`
                    : `${config.defaultFormat.toUpperCase()} · Saving locally when stopped`
                  : `${MODE_LABELS[mode]} · ${resolution} · ${fps} fps · ${formatGb(diskFreeBytes)}`}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 'none' }}>
            <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>Ctrl + R</span>
            {activeRecording?.canPause && (
              <button
                type="button"
                className="btn"
                onClick={() =>
                  onAction(
                    activeRecording.status === 'paused'
                      ? window.omniApi.resumeSession(activeRecording.id)
                      : window.omniApi.pauseSession(activeRecording.id)
                  )
                }
                style={{ minWidth: 96, height: 35, fontSize: 12.5 }}
              >
                <span>{activeRecording.status === 'paused' ? 'Resume' : 'Pause'}</span>
              </button>
            )}
            <button
              type="button"
              className={activeRecording ? 'btn danger-outline' : 'btn primary'}
              disabled={!activeRecording && blocked}
              onClick={handleRecordClick}
              style={{ minWidth: 142, height: 35, fontSize: 12.5 }}
            >
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: activeRecording ? 2 : '50%',
                  background: 'currentColor',
                  display: 'inline-block',
                }}
              />
              <span>{activeRecording ? 'Stop recording' : 'Start recording'}</span>
            </button>
          </div>
        </footer>
      </main>
    </div>
  )
}
