import type { VirtualCamStatus } from './services/virtualCamService'
import { contextBridge, ipcRenderer } from 'electron'
import {
  ActionResult,
  ActiveSessionInfo,
  AppConfig,
  DesktopSourceItem,
  DiagnosticsInfo,
  LaunchOptions,
  LogEntry,
  PreflightResult,
  RecordingItem,
} from './types'

const api = {
  cameraProfile:(front:boolean)=>ipcRenderer.invoke('studio:camera',front),
  openStoreUpdates: (): Promise<boolean> => ipcRenderer.invoke('updates:open-store'),
  checkForUpdates: (): Promise<{ ok: boolean; isStore: boolean; message: string }> =>
    ipcRenderer.invoke('updates:check'),
  openPrivacyPolicy: (): Promise<boolean> => ipcRenderer.invoke('app:open-privacy'),
  getAppInfo: (): Promise<{ version: string; isStore: boolean }> => ipcRenderer.invoke('app:get-info'),

  // Window chrome controls
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window:maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  isMaximized: (): Promise<boolean> => ipcRenderer.invoke('window:is-maximized'),
  onWindowState: (cb: (maximized: boolean) => void) => {
    const listener = (_: unknown, maximized: boolean) => cb(maximized)
    ipcRenderer.on('window:state', listener)
    return () => ipcRenderer.off('window:state', listener)
  },

  // Config & system
  getConfig: (): Promise<AppConfig> => ipcRenderer.invoke('config:get'),
  updateConfig: (partial: Partial<AppConfig>): Promise<AppConfig> =>
    ipcRenderer.invoke('config:update', partial),
  chooseRecordingsFolder: (): Promise<string | null> => ipcRenderer.invoke('config:choose-folder'),

  // Device & ADB
  getDeviceStatus: (preferredDeviceId?: string): Promise<PreflightResult> =>
    ipcRenderer.invoke('adb:status', preferredDeviceId),
  enableWireless: (deviceId?: string): Promise<ActionResult<{ endpoint?: string }>> =>
    ipcRenderer.invoke('adb:enable-wireless', deviceId),
  connectWirelessAddress: (address: string): Promise<ActionResult> =>
    ipcRenderer.invoke('adb:connect-wireless', address),
  disableWireless: (deviceId?: string): Promise<ActionResult> =>
    ipcRenderer.invoke('adb:disable-wireless', deviceId),
  releaseCameraLock: (deviceId?: string): Promise<ActionResult> =>
    ipcRenderer.invoke('adb:release-camera-lock', deviceId),
  turnScreenOff: (deviceId?: string): Promise<ActionResult> =>
    ipcRenderer.invoke('adb:screen-off', deviceId),
  wakeScreen: (deviceId?: string): Promise<ActionResult> =>
    ipcRenderer.invoke('adb:wake-screen', deviceId),
  capturePhoneScreen: (deviceId: string): Promise<string | null> =>
    ipcRenderer.invoke('adb:screenshot', deviceId),
  sendPhoneKey: (deviceId: string | undefined, keyCode: number): Promise<ActionResult> =>
    ipcRenderer.invoke('adb:keyevent', deviceId, keyCode),
  tapPhoneScreen: (deviceId: string | undefined, x: number, y: number): Promise<ActionResult> =>
    ipcRenderer.invoke('adb:tap', deviceId, x, y),
  swipePhoneScreen: (
    deviceId: string | undefined,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    durationMs?: number
  ): Promise<ActionResult> => ipcRenderer.invoke('adb:swipe', deviceId, x1, y1, x2, y2, durationMs),
  getDesktopSources: (): Promise<DesktopSourceItem[]> =>
    ipcRenderer.invoke('desktop:sources'),

  // Capture & recording sessions
  getSessions: (): Promise<ActiveSessionInfo[]> => ipcRenderer.invoke('session:list'),
  launchMirror: (opts: LaunchOptions): Promise<ActionResult<ActiveSessionInfo>> =>
    ipcRenderer.invoke('session:mirror', opts),
  launchCamera: (opts: LaunchOptions): Promise<ActionResult<ActiveSessionInfo>> =>
    ipcRenderer.invoke('session:camera', opts),
  launchRecordPcScreen: (opts: LaunchOptions): Promise<ActionResult<ActiveSessionInfo>> =>
    ipcRenderer.invoke('session:record-pc', opts),
  launchRecordScreen: (opts: LaunchOptions): Promise<ActionResult<ActiveSessionInfo>> =>
    ipcRenderer.invoke('session:record-screen', opts),
  launchRecordCamera: (opts: LaunchOptions): Promise<ActionResult<ActiveSessionInfo>> =>
    ipcRenderer.invoke('session:record-camera', opts),
  launchDualPreview: (opts: LaunchOptions): Promise<ActionResult<ActiveSessionInfo>> =>
    ipcRenderer.invoke('session:dual-preview', opts),
  launchDualRecord: (opts: LaunchOptions): Promise<ActionResult<ActiveSessionInfo>> =>
    ipcRenderer.invoke('session:dual-record', opts),
  launchRecordPhoneDual: (opts: LaunchOptions): Promise<ActionResult<ActiveSessionInfo>> =>
    ipcRenderer.invoke('session:record-phone-dual', opts),
  stopSession: (sessionId: string): Promise<ActionResult> =>
    ipcRenderer.invoke('session:stop', sessionId),
  pauseSession: (sessionId: string): Promise<ActionResult> =>
    ipcRenderer.invoke('session:pause', sessionId),
  resumeSession: (sessionId: string): Promise<ActionResult> =>
    ipcRenderer.invoke('session:resume', sessionId),
  saveSnapshot: (dataUrl: string): Promise<ActionResult<{ filePath: string; fileName: string }>> =>
    ipcRenderer.invoke('capture:save-snapshot', dataUrl),
  stopAllSessions: (): Promise<ActionResult> => ipcRenderer.invoke('session:stop-all'),

  onSessionsUpdate: (cb: (sessions: ActiveSessionInfo[]) => void) => {
    const listener = (_: unknown, sessions: ActiveSessionInfo[]) => cb(sessions)
    ipcRenderer.on('session:update', listener)
    return () => ipcRenderer.off('session:update', listener)
  },

  // Recordings
  mergePair: (display: string, camera: string) => ipcRenderer.invoke('recordings:merge', display, camera),
  probeRecording: (file: string) => ipcRenderer.invoke('recordings:probe', file),
  verifyRecording: (file: string) => ipcRenderer.invoke('recordings:verify', file),
  batchRecordings: (action: string, files: string[]) => ipcRenderer.invoke('recordings:batch', action, files),
  listRecordings: (): Promise<RecordingItem[]> => ipcRenderer.invoke('recordings:list'),
  openRecordingsFolder: (): Promise<void> => ipcRenderer.invoke('recordings:open-folder'),
  showInExplorer: (filePath: string): Promise<void> =>
    ipcRenderer.invoke('recordings:show-in-explorer', filePath),
  openRecordingExternally: (filePath: string): Promise<void> =>
    ipcRenderer.invoke('recordings:open-external', filePath),
  renameRecording: (filePath: string, newName: string): Promise<ActionResult<{ newPath?: string }>> =>
    ipcRenderer.invoke('recordings:rename', filePath, newName),
  deleteRecording: (filePath: string): Promise<ActionResult> =>
    ipcRenderer.invoke('recordings:delete', filePath),

  // Diagnostics
  getDiagnostics: (deviceId?: string): Promise<DiagnosticsInfo> =>
    ipcRenderer.invoke('diagnostics:get', deviceId),
  getVirtualCamStatus: (): Promise<VirtualCamStatus> => ipcRenderer.invoke('vcam:status'),
  setVirtualCamEnabled: (enabled: boolean): Promise<VirtualCamStatus> =>
    ipcRenderer.invoke('vcam:set-enabled', enabled),
  onVirtualCamChange: (cb: (status: VirtualCamStatus) => void) => {
    const listener = (_: unknown, status: VirtualCamStatus) => cb(status)
    ipcRenderer.on('vcam:changed', listener)
    return () => ipcRenderer.off('vcam:changed', listener)
  },
  registerVirtualCamSystem: (): Promise<ActionResult> =>
    ipcRenderer.invoke('vcam:register-system'),
  setVirtualCamRotation: (deg: 0 | 90 | 180 | 270): Promise<ActionResult> =>
    ipcRenderer.invoke('vcam:set-rotation', deg),

  // Direct in-app H.264 preview streams (zero floating windows)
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
  ): Promise<{ ok: boolean; streamId?: string; message: string }> =>
    ipcRenderer.invoke('stream:start', kind, opts),
  replayInAppStream: (streamId: string): Promise<boolean> =>
    ipcRenderer.invoke('stream:replay', streamId),
  stopInAppStream: (streamId: string): Promise<void> =>
    ipcRenderer.invoke('stream:stop', streamId),
  stopAllInAppStreams: (): Promise<void> => ipcRenderer.invoke('stream:stop-all'),
  onStreamPacket: (
    cb: (pkt: {
      streamId: string
      kind: 'screen' | 'camera'
      isConfig: boolean
      isKeyFrame: boolean
      timestampUs: number
      width: number
      height: number
      data: Uint8Array
    }) => void
  ) => {
    const listener = (_: unknown, pkt: any) => cb(pkt)
    ipcRenderer.on('stream:packet', listener)
    return () => ipcRenderer.off('stream:packet', listener)
  },
  onStreamStatus: (
    cb: (st: {
      streamId: string
      kind: 'screen' | 'camera'
      status: 'connecting' | 'live' | 'stopped' | 'error'
      fps?: number
      width?: number
      height?: number
      message?: string
    }) => void
  ) => {
    const listener = (_: unknown, st: any) => cb(st)
    ipcRenderer.on('stream:status', listener)
    return () => ipcRenderer.off('stream:status', listener)
  },

  // Live logs
  onLog: (cb: (entry: LogEntry) => void) => {
    const listener = (_: unknown, entry: LogEntry) => cb(entry)
    ipcRenderer.on('log:entry', listener)
    return () => ipcRenderer.off('log:entry', listener)
  },
}

contextBridge.exposeInMainWorld('omniApi', api)

export type OmniApi = typeof api
