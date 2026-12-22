import {startDesktop} from './studio'
import { ChildProcess, spawn } from 'child_process'
import fs from 'fs'
import path from 'path'
import {
  ActionResult,
  ActiveSessionInfo,
  AppConfig,
  LaunchOptions,
  LogEntry,
  SessionKind,
} from '../types'
import { AdbService } from './adbService'
import { ResolvedBinaries, runQuiet } from './binaries'
import { FfmpegService } from './ffmpegService'
import type { PhoneAudio } from './phoneAudio'
import type { ScrcpyStreamService } from './scrcpyStreamService'

interface ManagedProcess {
  kind: 'scrcpy' | 'ffmpeg'
  proc: ChildProcess
  childPid?: number
  gracefulStop?: () => Promise<void>
  pause?: () => void
  resume?: () => void
}

interface ManagedSession {
  info: ActiveSessionInfo
  processes: ManagedProcess[]
}

export class ProcessManager {
  private sessions = new Map<string, ManagedSession>()
  private counter = 0
  private streamSvc?: ScrcpyStreamService

  constructor(
    private bins: ResolvedBinaries,
    private adb: AdbService,
    private ffmpeg: FfmpegService,
    private emitSessionUpdate: (sessions: ActiveSessionInfo[]) => void,
    private emitLog: (entry: LogEntry) => void,
    private onRecordingFinished?: (session: ActiveSessionInfo) => void
  ) {}

  setStreamService(svc: ScrcpyStreamService) {
    this.streamSvc = svc
  }

  private spawnScrcpy(args: string[]): ChildProcess {
    if (this.bins.launcherExists) {
      return spawn(this.bins.launcherPath, [this.bins.scrcpyPath, ...args], {
        env: this.getScrcpyEnv(),
        windowsHide: false,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    }
    return spawn(this.bins.scrcpyPath, args, {
      env: this.getScrcpyEnv(),
      windowsHide: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  }

  private log(level: LogEntry['level'], source: string, message: string) {
    this.emitLog({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      level,
      source,
      message,
    })
  }

  private getScrcpyEnv(): NodeJS.ProcessEnv {
    const env = { ...process.env }
    if (this.bins.adbExists) {
      env.ADB = path.resolve(this.bins.adbPath)
    }
    return env
  }

  private formatTimestamp(): string {
    const d = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    return (
      `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_` +
      `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
    )
  }

  getActiveSessions(): ActiveSessionInfo[] {
    return Array.from(this.sessions.values()).map((s) => ({ ...s.info }))
  }

  private notifySessions() {
    this.emitSessionUpdate(this.getActiveSessions())
  }

  private buildScrcpyArgs(
    mode: 'mirror' | 'camera' | 'record_screen' | 'record_camera',
    opts: LaunchOptions & { recordFile?: string; windowTitle?: string }
  ): string[] {
    const args: string[] = []

    if (opts.deviceId) {
      args.push('-s', opts.deviceId)
    }

    const isCamera = mode === 'camera' || mode === 'record_camera'

    if (opts.stayAwake !== false && !isCamera) {
      args.push('--stay-awake')
    }

    if (opts.screenOff && !isCamera) {
      args.push('--turn-screen-off')
    }

    if (isCamera) {
      args.push('--video-source=camera')
      const facing = opts.cameraFacing || 'back'
      args.push(`--camera-facing=${facing}`)
      const camSize = opts.cameraSize
      if (camSize === '1536x864') args.push('--camera-size=1600x1200', '--crop=1536:864:32:168')
      else if (camSize) args.push(`--camera-size=${camSize}`)
      if (opts.cameraFps) args.push(`--camera-fps=${Math.min(opts.cameraFps, 60)}`)

      const audioSrc = opts.audioSource
      if (audioSrc && audioSrc !== 'none') {
        args.push(`--audio-source=${audioSrc}`)
      } else {
        args.push('--no-audio')
      }

      // Upright orientation for back camera sensor + user preview rotation
      const baseOrient = facing === 'back' ? 90 : 0
      const extraOrient = opts.cameraRotation || 0
      const totalOrient = (baseOrient + extraOrient) % 360
      if (totalOrient !== 0) {
        args.push(`--capture-orientation=${totalOrient}`, `--record-orientation=${totalOrient}`)
      }
    } else {
      if (opts.audioSource && opts.audioSource !== 'none' && opts.recordFile) {
        args.push(`--audio-source=${opts.audioSource}`)
      } else {
        args.push('--no-audio')
      }
    }

    if (opts.noWindow) {
      args.push('--no-window')
    } else if (opts.noPlayback) {
      args.push('--no-playback')
    }

    if (opts.recordFile) {
      args.push(`--record=${opts.recordFile}`)
      if (opts.recordFormat) {
        args.push(`--record-format=${opts.recordFormat}`)
      }
    }

    if (!isCamera && opts.maxSize) {
      args.push(`--max-size=${opts.maxSize}`)
    }
    if (!isCamera && opts.maxFps) {
      args.push(`--max-fps=${opts.maxFps}`)
    }
    if (opts.bitRate) args.push('--video-bit-rate=' + opts.bitRate)

    const title =
      opts.windowTitle ||
      (isCamera
        ? `OmniCapture - ${(opts.cameraFacing || 'back').toUpperCase()} Camera`
        : 'OmniCapture - Phone Mirror & Controller')
    args.push(`--window-title=${title}`)

    if (opts.uhid && !isCamera) {
      args.push('--keyboard=uhid', '--mouse=uhid')
    }

    args.push('--shortcut-mod=lalt')
    return args
  }

  private registerSession(
    kind: SessionKind,
    title: string,
    processes: ManagedProcess[],
    deviceId: string | undefined,
    outputFiles: string[],
    details?: string
  ): ActiveSessionInfo {
    const id = `sess-${++this.counter}-${Date.now()}`
    const info: ActiveSessionInfo = {
      id,
      kind,
      title,
      startedAt: Date.now(),
      canPause: processes.every((p) => Boolean(p.pause && p.resume)),
      deviceId,
      outputFiles,
      status: 'running',
      details,
    }
    const managed: ManagedSession = { info, processes }
    this.sessions.set(id, managed)
    this.notifySessions()

    let remaining = processes.length
    let failed = false
    for (const item of processes) {
      let pcStats = ''
      item.proc.stdout?.on('data', (chunk: Buffer) => {
        const raw = chunk.toString('utf-8')
        for (const line of raw.split(/\r?\n/)) {
          const trimmed = line.trim()
          if (!trimmed) continue
          const pidMatch = trimmed.match(/^OMNI_CHILD_PID=(\d+)$/)
          if (pidMatch) {
            item.childPid = Number(pidMatch[1])
            continue
          }
          this.log('info', item.kind, trimmed)
        }
      })
      item.proc.stderr?.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf-8').trim()
        if (text) {
          if (item.kind === 'ffmpeg' && !item.gracefulStop) {
            const progress = text.split(/[\r\n]+/).find(line => /^frame=\s*\d+/.test(line))
            if (progress) {
              pcStats = progress
              if (progress === text) return
            }
          }
          const isErr = /error|failed|exception|camera_in_use/i.test(text)
          this.log(isErr ? 'error' : 'info', item.kind, text)
        }
      })
      item.proc.once('close', (code) => {
        if (pcStats) this.log('info', 'pc-rec', 'PC capture summary · ' + pcStats)
        if (code !== 0) failed = true
        remaining -= 1
        if (remaining > 0 && info.outputFiles.length && info.status !== 'stopping') {
          this.log('error', 'recorder', 'A recording source disconnected. Stopping the paired recording.')
          void this.stopSession(id)
        }
        if (remaining <= 0) {
          const hadSession = this.sessions.delete(id)
          this.notifySessions()
          const okExit = !failed
          this.log(
            okExit ? 'success' : 'warn',
            'session',
            `${title} finished (exit code ${code ?? 0}).`
          )
          if (hadSession && info.status !== 'stopping' && info.outputFiles.length > 0) {
            const hasNonEmptyFile = !failed && info.outputFiles.every((f) => {
              try {
                return fs.existsSync(f) && fs.statSync(f).size > 0
              } catch {
                return false
              }
            })
            if (hasNonEmptyFile) {
              this.onRecordingFinished?.({ ...info })
            }
          }
        }
      })
      item.proc.on('error', (err) => {
        this.log('error', item.kind, `Process error: ${err.message}`)
      })
    }

    return info
  }

  async launchMirror(opts: LaunchOptions, cfg: AppConfig): Promise<ActionResult<ActiveSessionInfo>> {
    const check = await this.adb.preflightCheck(opts.deviceId)
    if (check.status !== 'DEVICE CONNECTED' || !check.deviceId) {
      return { ok: false, message: check.message }
    }

    const args = this.buildScrcpyArgs('mirror', {
      ...opts,
      deviceId: check.deviceId,
      maxSize: opts.maxSize ?? cfg.maxSize,
      bitRate: opts.bitRate ?? cfg.videoBitRate,
      maxFps: opts.maxFps ?? cfg.maxFps,
      stayAwake: opts.stayAwake ?? cfg.stayAwake,
      screenOff: opts.screenOff ?? cfg.screenOffMirror,
      uhid: opts.uhid ?? cfg.uhidBypass,
    })

    this.log('info', 'scrcpy', `Launching Display Mirror for ${check.deviceId}`)
    const proc = this.spawnScrcpy(args)

    const info = this.registerSession(
      'mirror',
      `Display Mirror (${check.properties.model || check.deviceId})`,
      [{ kind: 'scrcpy', proc }],
      check.deviceId,
      [],
      opts.uhid ? 'UHID Hardware Input' : 'Standard Touch'
    )

    return { ok: true, message: 'Display Mirror launched.', data: info }
  }

  async launchCamera(opts: LaunchOptions, cfg: AppConfig): Promise<ActionResult<ActiveSessionInfo>> {
    const check = await this.adb.preflightCheck(opts.deviceId)
    if (check.status !== 'DEVICE CONNECTED' || !check.deviceId) {
      return { ok: false, message: check.message }
    }

    const facing = opts.cameraFacing || cfg.defaultCameraFacing
    await this.adb.releaseCameraLock(check.deviceId)
    if (opts.screenOff ?? cfg.screenOffCamera) {
      await this.adb.turnScreenOff(check.deviceId)
    }

    const args = this.buildScrcpyArgs('camera', {
      ...opts,
      bitRate: opts.bitRate ?? (cfg.cameraMbps ?? 16) + 'M',
      deviceId: check.deviceId,
      cameraFacing: facing,
      cameraFps: opts.cameraFps,
      cameraSize: opts.cameraSize ?? (cfg.defaultCameraSize || undefined),
      audioSource: opts.audioSource === undefined ? (cfg.captureMicInCamera ? 'mic' : 'none') : opts.audioSource,
    })

    this.log('info', 'scrcpy', `Launching Stealth ${facing.toUpperCase()} Camera for ${check.deviceId}`)
    const proc = this.spawnScrcpy(args)

    const info = this.registerSession(
      'camera',
      `Stealth ${facing === 'front' ? 'Front' : 'Back'} Camera`,
      [{ kind: 'scrcpy', proc }],
      check.deviceId,
      [],
      'Phone Camera App Off'
    )

    return { ok: true, message: `Stealth ${facing} camera opened.`, data: info }
  }

  private resolvePhoneAudioSource(
    requested: string | null | undefined,
    enabledByConfig: boolean,
    sdkStr: string
  ): string {
    const sdk = Number(sdkStr) || 0
    const src = requested === undefined ? (enabledByConfig ? 'playback' : 'none') : requested || 'none'
    if (src === 'playback') {
      if (sdk >= 33) return 'playback'
      if (sdk >= 30) return 'output'
      return 'none'
    }
    return src
  }

  private liveScreenAudio(opts: LaunchOptions, cfg: AppConfig, sdk: string): PhoneAudio | undefined {
    const src = this.resolvePhoneAudioSource(opts.audioSource, cfg.captureAudioInScreenRecord, sdk)
    if (src === 'playback' || src === 'output' || src === 'mic') return src
    if (cfg.captureAudioInScreenRecord && opts.audioSource !== 'none') {
      this.log('warn', 'recorder', 'Phone audio unavailable. Device playback requires Android 11 or newer.')
    }
    return undefined
  }

  async launchRecordScreen(opts: LaunchOptions, cfg: AppConfig): Promise<ActionResult<ActiveSessionInfo>> {
    const check = await this.adb.preflightCheck(opts.deviceId)
    if (check.status !== 'DEVICE CONNECTED' || !check.deviceId) {
      return { ok: false, message: check.message }
    }

    fs.mkdirSync(cfg.recordingsDir, { recursive: true })
    const fmt = opts.recordFormat || cfg.defaultFormat
    const filePath = path.join(cfg.recordingsDir, `REC_MOBILE_SCREEN_${this.formatTimestamp()}.${fmt}`)

    if (this.ffmpeg.isAvailable() && this.streamSvc?.hasActiveStream('screen', check.deviceId)) {
      const rec = this.streamSvc.startStreamRecording('screen', check.deviceId, {
        cfg,
        outputPath: filePath,
        format: fmt,
        audio: await this.streamSvc.prepareAudio('screen', check.deviceId, this.liveScreenAudio(opts, cfg, check.properties.sdkVersion)),
      })
      if (rec.ok && rec.proc && rec.stop) {
        this.log('info', 'recorder', `Recording Live Mobile Screen -> ${path.basename(filePath)}`)
        const info = this.registerSession(
          'record_screen',
          'Recording Mobile Screen',
          [{ kind: 'ffmpeg', proc: rec.proc, gracefulStop: rec.stop, pause: rec.pause, resume: rec.resume }],
          check.deviceId,
          [filePath],
          `${fmt.toUpperCase()} • ${path.basename(filePath)}`
        )
        return { ok: true, message: `Recording mobile screen to ${path.basename(filePath)}.`, data: info }
      }
      return { ok: false, message: rec.message }
    }

    const audioSource = this.resolvePhoneAudioSource(
      opts.audioSource,
      cfg.captureAudioInScreenRecord,
      check.properties.sdkVersion
    )

    const args = this.buildScrcpyArgs('record_screen', {
      ...opts,
      deviceId: check.deviceId,
      recordFile: filePath,
      recordFormat: fmt,
      stayAwake: opts.stayAwake ?? cfg.stayAwake,
      screenOff: opts.screenOff ?? false,
      noWindow: true,
      audioSource,
      maxSize: opts.maxSize ?? cfg.maxSize,
      bitRate: opts.bitRate ?? cfg.videoBitRate,
      maxFps: opts.maxFps ?? cfg.maxFps,
      windowTitle: 'OmniCapture - Recording Mobile Screen',
    })

    this.log('info', 'recorder', `Recording Mobile Screen -> ${path.basename(filePath)}`)
    const proc = this.spawnScrcpy(args)

    const info = this.registerSession(
      'record_screen',
      'Recording Mobile Screen',
      [{ kind: 'scrcpy', proc }],
      check.deviceId,
      [filePath],
      `${fmt.toUpperCase()} • ${path.basename(filePath)}`
    )

    return { ok: true, message: `Recording mobile screen to ${path.basename(filePath)}.`, data: info }
  }

  async launchRecordCamera(opts: LaunchOptions, cfg: AppConfig): Promise<ActionResult<ActiveSessionInfo>> {
    const check = await this.adb.preflightCheck(opts.deviceId)
    if (check.status !== 'DEVICE CONNECTED' || !check.deviceId) {
      return { ok: false, message: check.message }
    }

    fs.mkdirSync(cfg.recordingsDir, { recursive: true })
    const fmt = opts.recordFormat || cfg.defaultFormat
    const facing = opts.cameraFacing || cfg.defaultCameraFacing
    const filePath = path.join(
      cfg.recordingsDir,
      `REC_MOBILE_CAMERA_${facing.toUpperCase()}_${this.formatTimestamp()}.${fmt}`
    )

    if (this.ffmpeg.isAvailable() && this.streamSvc?.hasActiveStream('camera', check.deviceId)) {
      const useMic = opts.audioSource === undefined ? cfg.captureMicInCamera : opts.audioSource === 'mic'
      const rec = this.streamSvc.startStreamRecording('camera', check.deviceId, {
        cfg,
        outputPath: filePath,
        format: fmt,
        rotationDeg: opts.cameraRotation ?? cfg.cameraRotation,
        audio: await this.streamSvc.prepareAudio('camera', check.deviceId, useMic ? 'mic' : undefined),
      })
      if (rec.ok && rec.proc && rec.stop) {
        this.log('info', 'recorder', `Recording Live ${facing.toUpperCase()} Camera -> ${path.basename(filePath)}`)
        const info = this.registerSession(
          'record_camera',
          `Recording ${facing === 'front' ? 'Front' : 'Back'} Camera`,
          [{ kind: 'ffmpeg', proc: rec.proc, gracefulStop: rec.stop, pause: rec.pause, resume: rec.resume }],
          check.deviceId,
          [filePath],
          `${fmt.toUpperCase()} • ${path.basename(filePath)}`
        )
        return { ok: true, message: `Recording mobile camera to ${path.basename(filePath)}.`, data: info }
      }
      return { ok: false, message: rec.message }
    }

    await this.adb.wakeScreen(check.deviceId)
    await this.adb.releaseCameraLock(check.deviceId)

    const args = this.buildScrcpyArgs('record_camera', {
      ...opts,
      bitRate: opts.bitRate ?? (cfg.cameraMbps ?? 16) + 'M',
      deviceId: check.deviceId,
      cameraFacing: facing,
      cameraFps: opts.cameraFps ?? cfg.defaultCameraFps,
      cameraSize: opts.cameraSize ?? (cfg.defaultCameraSize || undefined),
      cameraRotation: opts.cameraRotation ?? cfg.cameraRotation,
      recordFile: filePath,
      recordFormat: fmt,
      noWindow: true,
      audioSource: opts.audioSource === undefined ? (cfg.captureMicInCamera ? 'mic' : 'none') : opts.audioSource,
      maxFps: opts.maxFps ?? cfg.maxFps,
      windowTitle: `OmniCapture - Recording ${facing.toUpperCase()} Camera`,
    })

    this.log('info', 'recorder', `Recording Stealth ${facing.toUpperCase()} Camera -> ${path.basename(filePath)}`)
    const proc = this.spawnScrcpy(args)

    const info = this.registerSession(
      'record_camera',
      `Recording ${facing === 'front' ? 'Front' : 'Back'} Camera`,
      [{ kind: 'scrcpy', proc }],
      check.deviceId,
      [filePath],
      `${fmt.toUpperCase()} • ${path.basename(filePath)}`
    )

    return { ok: true, message: `Recording mobile camera to ${path.basename(filePath)}.`, data: info }
  }

  async launchDualPreview(opts: LaunchOptions, cfg: AppConfig): Promise<ActionResult<ActiveSessionInfo>> {
    const check = await this.adb.preflightCheck(opts.deviceId)
    if (check.status !== 'DEVICE CONNECTED' || !check.deviceId) {
      return { ok: false, message: check.message }
    }

    const facing = opts.cameraFacing || cfg.defaultCameraFacing
    await this.adb.releaseCameraLock(check.deviceId)

    const screenArgs = this.buildScrcpyArgs('mirror', {
      ...opts,
      deviceId: check.deviceId,
      maxSize: opts.maxSize ?? cfg.maxSize,
      bitRate: opts.bitRate ?? cfg.videoBitRate,
      maxFps: opts.maxFps ?? cfg.maxFps,
      windowTitle: 'OmniCapture - Dual Preview (Phone Screen)',
    })
    const camArgs = this.buildScrcpyArgs('camera', {
      ...opts,
      bitRate: opts.bitRate ?? (cfg.cameraMbps ?? 16) + 'M',
      deviceId: check.deviceId,
      cameraFacing: facing,
      cameraFps: opts.cameraFps ?? cfg.defaultCameraFps,
      audioSource: 'none',
      windowTitle: `OmniCapture - Dual Preview (${facing.toUpperCase()} Camera)`,
    })

    this.log('info', 'scrcpy', `Launching Dual Live Preview (Screen + ${facing} Camera)`)
    const p1 = this.spawnScrcpy(screenArgs)
    await new Promise((r) => setTimeout(r, 500))
    const p2 = this.spawnScrcpy(camArgs)

    const info = this.registerSession(
      'dual_preview',
      'Dual Live Preview (Screen + Camera)',
      [
        { kind: 'scrcpy', proc: p1 },
        { kind: 'scrcpy', proc: p2 },
      ],
      check.deviceId,
      [],
      `${facing.toUpperCase()} Camera + Mirror`
    )

    return { ok: true, message: 'Dual live preview started.', data: info }
  }

  async launchRecordPcScreen(opts: LaunchOptions, cfg: AppConfig): Promise<ActionResult<ActiveSessionInfo>> {
    if (!this.ffmpeg.isAvailable()) {
      return {
        ok: false,
        message: 'FFmpeg is required for PC Screen recording. Install FFmpeg or place ffmpeg.exe in bin/.',
      }
    }

    fs.mkdirSync(cfg.recordingsDir, { recursive: true })
    const fmt = opts.recordFormat || cfg.defaultFormat
    const pcFile = path.join(cfg.recordingsDir, `REC_PC_SCREEN_${this.formatTimestamp()}.${fmt}`)
    const pcFps = opts.pcFps ?? cfg.defaultPcFps
    const audioDevice = cfg.capturePcMicInRecord ? await this.ffmpeg.detectDefaultAudioInput() : null
    if (cfg.capturePcMicInRecord && !audioDevice) {
      return { ok: false, message: 'Default Windows mic unavailable. Check the input or turn off PC microphone.' }
    }

    const ffmpegArgs = await this.ffmpeg.buildDesktopRecordArgs(pcFile, pcFps, true, audioDevice, cfg.pcMbps, cfg)
    const ffmpegExe = this.ffmpeg.getPath()!

    this.log(
      'info',
      'pc-rec',
      `Recording PC Screen (${pcFps}fps${audioDevice ? ' + Windows mic' : ''}) -> ${path.basename(pcFile)}`
    )
    const ffProc = await startDesktop(ffmpegExe,ffmpegArgs,this.bins.binDir,msg=>this.log('error','recorder',msg))

    const info = this.registerSession(
      'record_pc',
      'Recording PC Screen',
      [{ kind: 'ffmpeg', proc: ffProc }],
      undefined,
      [pcFile],
      `${fmt.toUpperCase()} • ${pcFps}fps • ${path.basename(pcFile)}`
    )

    return { ok: true, message: `Recording PC screen to ${path.basename(pcFile)}.`, data: info }
  }

  async launchRecordPhoneDual(opts: LaunchOptions, cfg: AppConfig): Promise<ActionResult<ActiveSessionInfo>> {
    const check = await this.adb.preflightCheck(opts.deviceId)
    if (check.status !== 'DEVICE CONNECTED' || !check.deviceId) {
      return { ok: false, message: check.message }
    }

    fs.mkdirSync(cfg.recordingsDir, { recursive: true })
    const fmt = opts.recordFormat || cfg.defaultFormat
    const facing = opts.cameraFacing || cfg.defaultCameraFacing
    const ts = this.formatTimestamp()
    const screenFile = path.join(cfg.recordingsDir, `REC_MOBILE_SCREEN_${ts}.${fmt}`)
    const camFile = path.join(cfg.recordingsDir, `REC_MOBILE_CAMERA_${facing.toUpperCase()}_${ts}.${fmt}`)

    if (
      this.ffmpeg.isAvailable() &&
      this.streamSvc?.hasActiveStream('screen', check.deviceId) &&
      this.streamSvc?.hasActiveStream('camera', check.deviceId)
    ) {
      const [screenAudio, cameraAudio] = await Promise.all([
        this.streamSvc.prepareAudio('screen', check.deviceId, this.liveScreenAudio(opts, cfg, check.properties.sdkVersion)),
        this.streamSvc.prepareAudio('camera', check.deviceId, cfg.captureMicInCamera ? 'mic' : undefined),
      ])
      const startMs = performance.now()
      const recScreen = this.streamSvc.startStreamRecording('screen', check.deviceId, {
        cfg,
        outputPath: screenFile,
        startMs,
        format: fmt,
        audio: screenAudio,
      })
      const recCam = this.streamSvc.startStreamRecording('camera', check.deviceId, {
        cfg,
        outputPath: camFile,
        startMs,
        audio: cameraAudio,
        format: fmt,
        rotationDeg: opts.cameraRotation ?? cfg.cameraRotation,
      })
      if (recScreen.ok && recScreen.proc && recScreen.stop && recCam.ok && recCam.proc && recCam.stop) {
        this.log('info', 'recorder', `Recording Live Phone Screen + ${facing.toUpperCase()} Camera`)
        const info = this.registerSession(
          'phone_dual_record',
          'Recording Phone Screen + Camera',
          [
            { kind: 'ffmpeg', proc: recScreen.proc, gracefulStop: recScreen.stop, pause: recScreen.pause, resume: recScreen.resume },
            { kind: 'ffmpeg', proc: recCam.proc, gracefulStop: recCam.stop, pause: recCam.pause, resume: recCam.resume },
          ],
          check.deviceId,
          [screenFile, camFile],
          `${fmt.toUpperCase()} • Screen + ${facing.toUpperCase()} Cam`
        )
        return { ok: true, message: 'Recording phone screen & camera simultaneously.', data: info }
      }
      await recScreen.stop?.()
      await recCam.stop?.()
      return { ok: false, message: !recScreen.ok ? recScreen.message : recCam.message }
    }

    await this.adb.wakeScreen(check.deviceId)
    await this.adb.releaseCameraLock(check.deviceId)

    const screenArgs = this.buildScrcpyArgs('record_screen', {
      ...opts,
      deviceId: check.deviceId,
      recordFile: screenFile,
      recordFormat: fmt,
      stayAwake: opts.stayAwake ?? cfg.stayAwake,
      noWindow: true,
      audioSource: this.resolvePhoneAudioSource(
        opts.audioSource,
        cfg.captureAudioInScreenRecord,
        check.properties.sdkVersion
      ),
      maxSize: opts.maxSize ?? cfg.maxSize,
      bitRate: opts.bitRate ?? cfg.videoBitRate,
      maxFps: opts.maxFps ?? cfg.maxFps,
      windowTitle: 'OmniCapture - Phone Screen (Dual Record)',
    })

    const camArgs = this.buildScrcpyArgs('record_camera', {
      ...opts,
      bitRate: opts.bitRate ?? (cfg.cameraMbps ?? 16) + 'M',
      deviceId: check.deviceId,
      cameraFacing: facing,
      cameraFps: opts.cameraFps ?? cfg.defaultCameraFps,
      cameraSize: opts.cameraSize || cfg.defaultCameraSize || '1280x720',
      recordFile: camFile,
      recordFormat: fmt,
      noWindow: true,
      audioSource: cfg.captureMicInCamera ? 'mic' : 'none',
      windowTitle: `OmniCapture - ${facing.toUpperCase()} Camera (Dual Record)`,
    })

    this.log('info', 'recorder', `Recording Phone Screen + ${facing.toUpperCase()} Camera`)
    const p1 = this.spawnScrcpy(screenArgs)
    const p2 = this.spawnScrcpy(camArgs)

    const info = this.registerSession(
      'phone_dual_record',
      'Recording Phone Screen + Camera',
      [
        { kind: 'scrcpy', proc: p1 },
        { kind: 'scrcpy', proc: p2 },
      ],
      check.deviceId,
      [screenFile, camFile],
      `${fmt.toUpperCase()} • Screen + ${facing.toUpperCase()} Cam`
    )

    return { ok: true, message: 'Recording phone screen & camera simultaneously.', data: info }
  }

  async launchDualRecord(opts: LaunchOptions, cfg: AppConfig): Promise<ActionResult<ActiveSessionInfo>> {
    if (!this.ffmpeg.isAvailable()) {
      return {
        ok: false,
        message: 'FFmpeg is required for PC Screen capture in Dual Recording. Install FFmpeg or place ffmpeg.exe in bin/.',
      }
    }

    const check = await this.adb.preflightCheck(opts.deviceId)
    if (check.status !== 'DEVICE CONNECTED' || !check.deviceId) {
      return { ok: false, message: check.message }
    }

    fs.mkdirSync(cfg.recordingsDir, { recursive: true })
    const fmt = opts.recordFormat || cfg.defaultFormat
    const facing = opts.cameraFacing || cfg.defaultCameraFacing
    const ts = this.formatTimestamp()
    const pcFile = path.join(cfg.recordingsDir, `REC_PC_SCREEN_${ts}.${fmt}`)
    const camFile = path.join(cfg.recordingsDir, `REC_MOBILE_CAMERA_${ts}.${fmt}`)

    const pcFps = opts.pcFps ?? cfg.defaultPcFps
    const audioDevice = cfg.capturePcMicInRecord ? await this.ffmpeg.detectDefaultAudioInput() : null
    if (cfg.capturePcMicInRecord && !audioDevice) {
      return { ok: false, message: 'Default Windows mic unavailable. Check the input or turn off PC microphone.' }
    }
    const ffmpegArgs = await this.ffmpeg.buildDesktopRecordArgs(pcFile, pcFps, true, audioDevice, cfg.pcMbps, cfg)
    const ffmpegExe = this.ffmpeg.getPath()!

    if (this.streamSvc?.hasActiveStream('camera', check.deviceId)) {
      const useCamMic = opts.audioSource === undefined ? cfg.captureMicInCamera : opts.audioSource === 'mic'
      const recCam = this.streamSvc.startStreamRecording('camera', check.deviceId, {
        cfg,
        outputPath: camFile,
        format: fmt,
        rotationDeg: opts.cameraRotation ?? cfg.cameraRotation,
        audio: await this.streamSvc.prepareAudio('camera', check.deviceId, useCamMic ? 'mic' : undefined),
      })
      if (recCam.ok && recCam.proc && recCam.stop) {
        this.log('info', 'dual-rec', `Starting Live Dual Recording: PC (${pcFps}fps) + Mobile ${facing} Camera`)
        const ffProc = await startDesktop(ffmpegExe,ffmpegArgs,this.bins.binDir,msg=>this.log('error','recorder',msg))
        const info = this.registerSession(
          'dual_record',
          'Dual Recording (PC Screen + Mobile Camera)',
          [
            { kind: 'ffmpeg', proc: ffProc },
            { kind: 'ffmpeg', proc: recCam.proc, gracefulStop: recCam.stop },
          ],
          check.deviceId,
          [pcFile, camFile],
          `${fmt.toUpperCase()} • PC ${pcFps}fps + ${facing.toUpperCase()} Cam`
        )
        return { ok: true, message: 'Dual simultaneous recording started.', data: info }
      }
      return { ok: false, message: recCam.message }
    }

    await this.adb.wakeScreen(check.deviceId)
    await this.adb.releaseCameraLock(check.deviceId)

    const camArgs = this.buildScrcpyArgs('record_camera', {
      ...opts,
      bitRate: opts.bitRate ?? (cfg.cameraMbps ?? 16) + 'M',
      deviceId: check.deviceId,
      cameraFacing: facing,
      cameraFps: opts.cameraFps ?? cfg.defaultCameraFps,
      cameraSize: opts.cameraSize ?? (cfg.defaultCameraSize || undefined),
      recordFile: camFile,
      recordFormat: fmt,
      noWindow: true,
      audioSource: opts.audioSource === undefined ? (cfg.captureMicInCamera ? 'mic' : 'none') : opts.audioSource,
      windowTitle: 'OmniCapture - Dual Recording (Mobile Camera)',
    })

    this.log('info', 'dual-rec', `Starting Dual Recording: PC (${pcFps}fps) + Mobile ${facing} Camera`)
    const ffProc = await startDesktop(ffmpegExe,ffmpegArgs,this.bins.binDir,msg=>this.log('error','recorder',msg))
    const camProc = this.spawnScrcpy(camArgs)

    const info = this.registerSession(
      'dual_record',
      'Dual Recording (PC Screen + Mobile Camera)',
      [
        { kind: 'ffmpeg', proc: ffProc },
        { kind: 'scrcpy', proc: camProc },
      ],
      check.deviceId,
      [pcFile, camFile],
      `${fmt.toUpperCase()} • PC ${pcFps}fps + ${facing.toUpperCase()} Cam`
    )

    return { ok: true, message: 'Dual simultaneous recording started.', data: info }
  }

  pauseSession(sessionId: string): ActionResult {
    const managed = this.sessions.get(sessionId)
    if (!managed) return { ok: false, message: 'Session not found.' }
    if (managed.info.status === 'paused') return { ok: true, message: 'Already paused.' }
    if (!managed.info.canPause) return { ok: false, message: 'Pause is not supported for this capture mode.' }
    for (const p of managed.processes) {
      p.pause?.()
    }
    managed.info.status = 'paused'
    managed.info.pausedAt = Date.now()
    this.notifySessions()
    return { ok: true, message: 'Recording paused.' }
  }

  resumeSession(sessionId: string): ActionResult {
    const managed = this.sessions.get(sessionId)
    if (!managed) return { ok: false, message: 'Session not found.' }
    if (managed.info.status !== 'paused') return { ok: true, message: 'Already running.' }
    const pausedDelta = managed.info.pausedAt ? Math.max(0, Date.now() - managed.info.pausedAt) : 0
    managed.info.totalPausedMs = (managed.info.totalPausedMs || 0) + pausedDelta
    managed.info.pausedAt = undefined
    for (const p of managed.processes) {
      p.resume?.()
    }
    managed.info.status = 'running'
    this.notifySessions()
    return { ok: true, message: 'Recording resumed.' }
  }

  async stopSession(sessionId: string): Promise<ActionResult> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      return { ok: false, message: 'Session already stopped.' }
    }

    if (managed.info.status === 'stopping') return { ok: false, message: 'Already stopping.' }
    managed.info.status = 'stopping'
    this.notifySessions()

    const hasScrcpy = managed.processes.some((p) => p.kind === 'scrcpy')
    let deviceServerSignaled = false

    await Promise.all(
      managed.processes.map(async ({ kind, proc, childPid, gracefulStop }) => {
        if (proc.killed || proc.exitCode !== null || !proc.pid) return

        if (gracefulStop) {
          await gracefulStop()
          if (proc.exitCode === null && proc.pid) {
            await runQuiet('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { timeout: 3000 })
          }
          return
        }

        if (kind === 'ffmpeg') {
          try {
            proc.stdin?.on('error', () => {})
            proc.stdin?.write('q\n')
            proc.stdin?.end()
          } catch {
            // ignore
          }
          const exited = await this.waitForExit(proc, 4500)
          if (!exited && proc.pid) {
            await runQuiet('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { timeout: 3000 })
          }
        } else {
          // For windowed scrcpy processes, WM_CLOSE finalizes cleanly.
          // For --no-window recordings, WM_CLOSE is unavailable, so interrupt the
          // device-side scrcpy server so scrcpy receives EOF and writes MP4 moov headers cleanly.
          const targetPid = childPid || proc.pid
          await runQuiet('taskkill', ['/PID', String(targetPid)], { timeout: 1500 })
          let exited = await this.waitForExit(proc, 400)

          if (!exited && managed.info.deviceId && !deviceServerSignaled) {
            deviceServerSignaled = true
            await runQuiet(
              this.bins.adbPath,
              ['-s', managed.info.deviceId, 'shell', 'pkill', '-INT', '-f', 'com.genymobile.scrcpy.Server'],
              { timeout: 3000 }
            )
            exited = await this.waitForExit(proc, 4500)
          } else if (!exited && hasScrcpy && managed.info.deviceId) {
            exited = await this.waitForExit(proc, 4500)
          }

          if (!exited) {
            if (childPid) {
              await runQuiet('taskkill', ['/PID', String(childPid), '/T', '/F'], { timeout: 3000 })
            }
            if (proc.pid) {
              await runQuiet('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { timeout: 3000 })
            }
          }
        }
      })
    )

    await new Promise((r) => setTimeout(r, 250))

    const wasRecording =
      managed.info.outputFiles.length > 0 &&
      managed.processes.every(p => p.kind !== 'ffmpeg' || p.proc.exitCode === 0) &&
      managed.info.outputFiles.every((f) => {
        try {
          return fs.existsSync(f) && fs.statSync(f).size > 0
        } catch {
          return false
        }
      })

    this.sessions.delete(sessionId)
    this.notifySessions()
    if (wasRecording) {
      this.onRecordingFinished?.({ ...managed.info })
    }
    if (managed.info.outputFiles.length && !wasRecording) {
      return { ok: false, message: 'Recording incomplete. Check Library and Diagnostics before retrying.' }
    }
    return { ok: true, message: `${managed.info.title} stopped.` }
  }

  private waitForExit(proc: ChildProcess, timeoutMs: number): Promise<boolean> {
    if (proc.exitCode !== null) return Promise.resolve(true)
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        proc.off('exit', onExit)
        resolve(false)
      }, timeoutMs)
      const onExit = () => {
        clearTimeout(timer)
        resolve(true)
      }
      proc.once('exit', onExit)
    })
  }

  async stopAllSessions(): Promise<void> {
    const ids = Array.from(this.sessions.keys())
    await Promise.all(ids.map((id) => this.stopSession(id)))
  }

  async queryCameras(deviceId?: string): Promise<string> {
    const args = ['--list-cameras']
    if (deviceId) args.push('-s', deviceId)
    const res = await runQuiet(this.bins.scrcpyPath, args, {
      timeout: 10000,
      env: this.getScrcpyEnv(),
    })
    return res.stdout || res.stderr || 'No camera information available.'
  }

  async queryCameraSizes(deviceId?: string): Promise<string> {
    const args = ['--list-camera-sizes']
    if (deviceId) args.push('-s', deviceId)
    const res = await runQuiet(this.bins.scrcpyPath, args, {
      timeout: 10000,
      env: this.getScrcpyEnv(),
    })
    return res.stdout || res.stderr || 'No camera size information available.'
  }
}
