export type ThemeMode = 'dark' | 'light' | 'system' | 'obsidian' | 'midnight'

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

export interface WindowBounds {
  x?: number
  y?: number
  width: number
  height: number
  maximized?: boolean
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
  windowBounds?: WindowBounds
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
  cameraRotation?: 0 | 90 | 180 | 270
}

export interface ActionResult<T = unknown> {
  ok: boolean
  message: string
  data?: T
}
