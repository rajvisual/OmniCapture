export type ThemeMode = 'dark' | 'light' | 'system' | 'obsidian' | 'midnight'

export type NavTab = 'capture' | 'library'

export type CaptureModeId =
  | 'pc-screen'
  | 'pc-combined'
  | 'phone-combined'
  | 'phone-screen'
  | 'phone-camera'

export type PreviewLayout = 'corner' | 'split' | 'camera' | 'screen'

export interface DesktopSourceItem {
  id: string
  name: string
  kind: 'screen' | 'window'
}

export interface CameraCaps {
  focus:number
  isoMin?:number
  isoMax?:number
  expMin?:number
  expMax?:number
  wb:number[]
  rates:number[]
  sizes:{size:string;fps:number}[]
}
export interface AppConfig {
  cameraManual?: {device:string; lens:string; focus:number; iso:number; exposure:number; wb:number} | null
  sharpness?:number
  smoothing?:number
  contrast?:number
  suppressNoise?:boolean
  syncMs?:number
  playbackTrack?:boolean
  cursorHalo?:boolean
  recordingsDir: string
  defaultFormat: 'mp4' | 'mkv'
  defaultCameraFacing: 'back' | 'front'
  defaultCameraFps: number
  defaultCameraSize: string
  defaultPcFps: number
  maxSize: number
  videoBitRate: string
  cameraMbps?: number
  pcMbps?: number
  strictCamera?: boolean
  maxFps: number
  screenOffMirror: boolean
  screenOffCamera: boolean
  stayAwake: boolean
  uhidBypass: boolean
  captureMicInCamera: boolean
  capturePcMicInRecord?: boolean
  captureAudioInScreenRecord: boolean
  showPreviewDuringRecord: boolean
  captureMode: CaptureModeId
  previewLayout: PreviewLayout
  cameraRotation?: 0 | 90 | 180 | 270
  onboardingCompleted?: boolean
  pcEncoder?: 'auto' | 'cpu'
  cameraProfiles?: {name:string; size:string; fps:number; mbps:number}[]
  theme: ThemeMode
}

export interface AdbDevice {
  id: string
  state: string
  model: string
  isWireless: boolean
  raw: string
}

export interface BatteryInfo {
  level: string
  status: string
  powered: string
}

export interface DeviceProperties {
  model: string
  brand: string
  androidVersion: string
  sdkVersion: string
}

export interface PreflightResult {
  status: 'DEVICE CONNECTED' | 'DEVICE UNAUTHORIZED' | 'DEVICE OFFLINE' | 'NO DEVICE FOUND' | 'ADB NOT FOUND'
  adbPath: string
  adbVersion: string | null
  deviceId: string | null
  state: string | null
  properties: DeviceProperties
  battery: BatteryInfo
  wifiIp: string | null
  isWireless: boolean
  devices: AdbDevice[]
  message: string
}

export type SessionKind =
  | 'mirror'
  | 'camera'
  | 'record_pc'
  | 'record_screen'
  | 'record_camera'
  | 'dual_preview'
  | 'dual_record'
  | 'phone_dual_record'

export interface ActiveSessionInfo {
  id: string
  kind: SessionKind
  title: string
  startedAt: number
  pausedAt?: number
  totalPausedMs?: number
  canPause?: boolean
  deviceId?: string
  outputFiles: string[]
  status: 'running' | 'paused' | 'stopping'
  details?: string
}

export interface RecordingItem {
  name: string
  path: string
  sizeBytes: number
  createdAt: number
  ext: 'mp4' | 'mkv'
  category: 'PC Screen' | 'Mobile Camera' | 'Mobile Screen' | 'Other'
}

export interface DiagnosticsInfo {
  preflight: PreflightResult
  scrcpyPath: string
  scrcpyAvailable: boolean
  ffmpegPath: string | null
  ffmpegVersion: string | null
  bestEncoder: {
    codec: string
    displayName: string
  }
  camerasOutput: string
  cameraSizesOutput: string
  diskFreeBytes: number
}

export interface LogEntry {
  id: string
  timestamp: number
  level: 'info' | 'success' | 'warn' | 'error'
  source: string
  message: string
}

export interface LaunchOptions {
  deviceId?: string
  screenOff?: boolean
  stayAwake?: boolean
  uhid?: boolean
  maxSize?: number
  bitRate?: string
  maxFps?: number
  cameraFacing?: 'back' | 'front' | 'external'
  cameraSize?: string
  cameraFps?: number
  pcFps?: number
  recordFormat?: 'mp4' | 'mkv'
  noPlayback?: boolean
  noWindow?: boolean
  audioSource?: string | null
  keepFocus?: boolean
  cameraRotation?: 0 | 90 | 180 | 270
}

export interface ActionResult<T = unknown> {
  ok: boolean
  message: string
  data?: T
}

export interface StreamPacketEvent {
  streamId: string
  kind: 'screen' | 'camera'
  isConfig: boolean
  isKeyFrame: boolean
  timestampUs: number
  width: number
  height: number
  data: Uint8Array
}

export interface StreamStatusEvent {
  streamId: string
  kind: 'screen' | 'camera'
  status: 'connecting' | 'live' | 'stopped' | 'error'
  fps?: number
  width?: number
  height?: number
  message?: string
}

export interface ClipInfo {
  duration: number
  fps: number
  width?: number
  height?: number
  codec: string
  audio: string[]
  kbps: number
}

export interface VirtualCamStatus {
  registered: boolean
  hklmRegistered: boolean
  obsAvailable: boolean
  active: boolean
  live: boolean
  deviceName: string
}

export interface OmniApi {
  cameraProfile:(front:boolean)=>Promise<{device:string;caps:CameraCaps}>
  mergePair: (display: string, camera: string) => Promise<ActionResult>
  probeRecording: (file: string) => Promise<ClipInfo | null>
  verifyRecording: (file: string) => Promise<string>
  minimizeWindow: () => Promise<void>
  maximizeWindow: () => Promise<void>
  closeWindow: () => Promise<void>
  isMaximized: () => Promise<boolean>
  onWindowState: (cb: (maximized: boolean) => void) => () => void

  getConfig: () => Promise<AppConfig>
  updateConfig: (partial: Partial<AppConfig>) => Promise<AppConfig>
  chooseRecordingsFolder: () => Promise<string | null>

  getDeviceStatus: (preferredDeviceId?: string) => Promise<PreflightResult>
  enableWireless: (deviceId?: string) => Promise<ActionResult<{ endpoint?: string }>>
  connectWirelessAddress: (address: string) => Promise<ActionResult>
  disableWireless: (deviceId?: string) => Promise<ActionResult>
  releaseCameraLock: (deviceId?: string) => Promise<ActionResult>
  turnScreenOff: (deviceId?: string) => Promise<ActionResult>
  wakeScreen: (deviceId?: string) => Promise<ActionResult>
  capturePhoneScreen: (deviceId: string) => Promise<string | null>
  sendPhoneKey: (deviceId: string | undefined, keyCode: number) => Promise<ActionResult>
  tapPhoneScreen: (deviceId: string | undefined, x: number, y: number) => Promise<ActionResult>
  swipePhoneScreen: (
    deviceId: string | undefined,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    durationMs?: number
  ) => Promise<ActionResult>
  getDesktopSources: () => Promise<DesktopSourceItem[]>

  getSessions: () => Promise<ActiveSessionInfo[]>
  launchMirror: (opts: LaunchOptions) => Promise<ActionResult<ActiveSessionInfo>>
  launchCamera: (opts: LaunchOptions) => Promise<ActionResult<ActiveSessionInfo>>
  launchRecordPcScreen: (opts: LaunchOptions) => Promise<ActionResult<ActiveSessionInfo>>
  launchRecordScreen: (opts: LaunchOptions) => Promise<ActionResult<ActiveSessionInfo>>
  launchRecordCamera: (opts: LaunchOptions) => Promise<ActionResult<ActiveSessionInfo>>
  launchDualPreview: (opts: LaunchOptions) => Promise<ActionResult<ActiveSessionInfo>>
  launchDualRecord: (opts: LaunchOptions) => Promise<ActionResult<ActiveSessionInfo>>
  launchRecordPhoneDual: (opts: LaunchOptions) => Promise<ActionResult<ActiveSessionInfo>>
  stopSession: (sessionId: string) => Promise<ActionResult>
  pauseSession: (sessionId: string) => Promise<ActionResult>
  resumeSession: (sessionId: string) => Promise<ActionResult>
  saveSnapshot: (dataUrl: string) => Promise<ActionResult<{ filePath: string; fileName: string }>>
  stopAllSessions: () => Promise<ActionResult>
  onSessionsUpdate: (cb: (sessions: ActiveSessionInfo[]) => void) => () => void

  batchRecordings: (action: 'copy' | 'move' | 'trash', files: string[]) => Promise<{ ok: boolean; message: string; failed?: string[] }>
  listRecordings: () => Promise<RecordingItem[]>
  openRecordingsFolder: () => Promise<void>
  showInExplorer: (filePath: string) => Promise<void>
  openRecordingExternally: (filePath: string) => Promise<void>
  renameRecording: (filePath: string, newName: string) => Promise<ActionResult<{ newPath?: string }>>
  deleteRecording: (filePath: string) => Promise<ActionResult>

  openStoreUpdates: () => Promise<boolean>
  checkForUpdates: () => Promise<{ ok: boolean; isStore: boolean; message: string }>
  openPrivacyPolicy: () => Promise<boolean>
  getAppInfo: () => Promise<{ version: string; isStore: boolean }>
  getDiagnostics: (deviceId?: string) => Promise<DiagnosticsInfo>
  getVirtualCamStatus: () => Promise<VirtualCamStatus>
  setVirtualCamEnabled: (enabled: boolean) => Promise<VirtualCamStatus>
  onVirtualCamChange: (cb: (status: VirtualCamStatus) => void) => () => void
  registerVirtualCamSystem: () => Promise<ActionResult>
  setVirtualCamRotation: (deg: 0 | 90 | 180 | 270) => Promise<ActionResult>
  startInAppStream: (
    kind: 'screen' | 'camera',
    opts: {
      deviceId: string
      cameraFacing?: 'back' | 'front'
      cameraSize?: string
      cameraFps?: number
      maxSize?: number
      maxFps?: number
      screenOff?: boolean
    }
  ) => Promise<{ ok: boolean; streamId?: string; message: string }>
  replayInAppStream: (streamId: string) => Promise<boolean>
  stopInAppStream: (streamId: string) => Promise<void>
  stopAllInAppStreams: () => Promise<void>
  onStreamPacket: (cb: (pkt: StreamPacketEvent) => void) => () => void
  onStreamStatus: (cb: (st: StreamStatusEvent) => void) => () => void
  onLog: (cb: (entry: LogEntry) => void) => () => void
}

declare global {
  interface Window {
    omniApi: OmniApi
  }
}
