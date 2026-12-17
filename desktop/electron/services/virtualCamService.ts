import { ChildProcess, spawn } from 'child_process'
import fs from 'fs'
import path from 'path'
import { ActionResult, LogEntry } from '../types'
import { ResolvedBinaries, runQuiet } from './binaries'
import { StreamPacketEvent, StreamStatusEvent } from './scrcpyStreamService'

const OMNI_VCAM_CLSID = '{E6F29A10-4D3C-4B2E-9F1A-8D2C6E4B1001}'
const OBS_VCAM_CLSID = '{A3FCE0F5-3493-419F-958A-ABA1250EC20B}'

export interface VirtualCamStatus {
  registered: boolean
  hklmRegistered: boolean
  obsAvailable: boolean
  active: boolean
  deviceName: string
}

const FRAME_WIDTH = 1280
const FRAME_HEIGHT = 720
const FRAME_BYTES = (FRAME_WIDTH * FRAME_HEIGHT * 3) / 2 // 1,382,400 bytes NV12

function createStandbyNv12Frame(): Buffer {
  const buf = Buffer.allocUnsafe(FRAME_BYTES)
  buf.fill(20, 0, FRAME_WIDTH * FRAME_HEIGHT)
  buf.fill(128, FRAME_WIDTH * FRAME_HEIGHT)
  return buf
}

export class VirtualCamService {
  private ffProc: ChildProcess | null = null
  private feederProc: ChildProcess | null = null
  private activeStreamId: string | null = null
  private lastConfigPacket: Uint8Array | null = null
  private lastKeyPacket: Uint8Array | null = null
  private lastCamWidth = 0
  private lastCamHeight = 0
  private configSent = false
  private registered = false
  private hklmRegistered = false
  private obsAvailable = false
  private enabled = false
  private shuttingDown = false
  private cameraRotation: 0 | 90 | 180 | 270 = 0
  private rotationQueue: Promise<unknown> = Promise.resolve()
  private standbyTimer: NodeJS.Timeout | null = null
  private standbyFrame: Buffer | null = null
  private liveFrameActive = false

  constructor(
    private bins: ResolvedBinaries,
    private emitLog?: (entry: LogEntry) => void
  ) {}

  private log(level: LogEntry['level'], message: string) {
    this.emitLog?.({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      level,
      source: 'vcam',
      message,
    })
  }

  private async refreshSystemRegistryFlags() {
    const [hklm, obs] = await Promise.all([
      runQuiet(
        'reg',
        ['query', `HKLM\\SOFTWARE\\Classes\\CLSID\\${OMNI_VCAM_CLSID}\\InprocServer32`, '/ve'],
        { timeout: 2500 }
      ),
      runQuiet(
        'reg',
        ['query', `HKLM\\SOFTWARE\\Classes\\CLSID\\${OBS_VCAM_CLSID}\\InprocServer32`, '/ve'],
        { timeout: 2500 }
      ),
    ])
    this.hklmRegistered = hklm.code === 0
    this.obsAvailable = obs.code === 0
  }

  private stageVcamDir(targetDir: string): { dll64: string; dll32: string | null } {
    fs.mkdirSync(targetDir, { recursive: true })
    const dll64 = path.join(targetDir, 'omni-vcam64.dll')
    fs.copyFileSync(this.bins.vcamDllPath, dll64)
    let dll32: string | null = null
    if (this.bins.vcamDll32Exists) {
      dll32 = path.join(targetDir, 'omni-vcam32.dll')
      fs.copyFileSync(this.bins.vcamDll32Path, dll32)
    }
    return { dll64, dll32 }
  }

  private async grantAppContainerRead(targetDir: string) {
    await runQuiet(
      'icacls',
      [
        targetDir,
        '/grant',
        '*S-1-15-2-1:(OI)(CI)(RX)',
        '/grant',
        '*S-1-15-2-2:(OI)(CI)(RX)',
        '/grant',
        '*S-1-5-32-545:(OI)(CI)(RX)',
      ],
      { timeout: 4000 }
    )
  }

  async ensureRegistered(): Promise<boolean> {
    await this.refreshSystemRegistryFlags()
    if (!this.bins.vcamDllExists) {
      return false
    }

    try {
      const userVcamDir = path.join(
        process.env.LOCALAPPDATA || path.dirname(this.bins.vcamDllPath),
        'OmniCapture',
        'vcam'
      )
      let dll64 = this.bins.vcamDllPath
      let dll32: string | null = this.bins.vcamDll32Exists ? this.bins.vcamDll32Path : null
      try {
        const staged = this.stageVcamDir(userVcamDir)
        dll64 = staged.dll64
        dll32 = staged.dll32
        await this.grantAppContainerRead(userVcamDir)
      } catch {
        await this.grantAppContainerRead(path.dirname(dll64))
      }

      const [check64, checkCat] = await Promise.all([
        runQuiet(
          'reg',
          ['query', `HKCU\\Software\\Classes\\CLSID\\${OMNI_VCAM_CLSID}\\InprocServer32`, '/ve'],
          { timeout: 3000 }
        ),
        runQuiet(
          'reg',
          [
            'query',
            `HKCU\\Software\\Classes\\CLSID\\{860BB310-5D01-11D0-BD3B-00A0C911CE86}\\Instance\\${OMNI_VCAM_CLSID}`,
          ],
          { timeout: 3000 }
        ),
      ])

      const reg64 =
        check64.code === 0 && check64.stdout.includes(dll64) && checkCat.code === 0
          ? { code: 0 }
          : await runQuiet('regsvr32', ['/s', '/n', '/i:user', dll64], { timeout: 5000 })

      if (dll32) {
        const reg32Exe = path.join(process.env.SystemRoot || 'C:\\Windows', 'SysWOW64', 'regsvr32.exe')
        if (fs.existsSync(reg32Exe)) {
          await runQuiet(reg32Exe, ['/s', '/n', '/i:user', dll32], { timeout: 5000 })
        }
      }

      this.registered = reg64.code === 0
      if (this.registered) {
        this.log('success', 'Registered OmniCapture Camera for Chrome, Meet & OBS Bridge.')
      } else {
        this.log('warn', `Virtual Camera registration exited with code ${reg64.code}`)
      }
      return this.registered
    } catch (err) {
      this.log('warn', `Virtual Camera registration check failed: ${String(err)}`)
      return false
    }
  }

  async registerSystemWide(): Promise<ActionResult> {
    if (!this.bins.vcamDllExists) {
      return { ok: false, message: 'omni-vcam64.dll not found in bin/.' }
    }

    const src64 = this.bins.vcamDllPath.replace(/'/g, "''")
    const src32 = this.bins.vcamDll32Exists ? this.bins.vcamDll32Path.replace(/'/g, "''") : ''
    const progDataDir = path.join(process.env.ProgramData || 'C:\\ProgramData', 'OmniCapture', 'vcam')
    const escapedDir = progDataDir.replace(/'/g, "''")

    const innerScript = [
      `New-Item -ItemType Directory -Force -Path '${escapedDir}' | Out-Null`,
      `Copy-Item -Force -Path '${src64}' -Destination '${escapedDir}\\omni-vcam64.dll'`,
      src32 ? `Copy-Item -Force -Path '${src32}' -Destination '${escapedDir}\\omni-vcam32.dll'` : '',
      `icacls '${escapedDir}' /grant '*S-1-15-2-1:(OI)(CI)(RX)' /grant '*S-1-15-2-2:(OI)(CI)(RX)' /grant '*S-1-5-32-545:(OI)(CI)(RX)' | Out-Null`,
      `& "$env:SystemRoot\\System32\\regsvr32.exe" /s '${escapedDir}\\omni-vcam64.dll'`,
      src32
        ? `if (Test-Path "$env:SystemRoot\\SysWOW64\\regsvr32.exe") { & "$env:SystemRoot\\SysWOW64\\regsvr32.exe" /s '${escapedDir}\\omni-vcam32.dll' }`
        : '',
    ]
      .filter(Boolean)
      .join('; ')

    const encoded = Buffer.from(innerScript, 'utf16le').toString('base64')
    const psCmd = `
      $p = Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-EncodedCommand','${encoded}' -Verb RunAs -WindowStyle Hidden -Wait -PassThru;
      exit $p.ExitCode
    `
    const res = await runQuiet(
      'powershell',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psCmd],
      { timeout: 45000 }
    )
    await this.refreshSystemRegistryFlags()
    if (res.code === 0 && this.hklmRegistered) {
      this.log('success', 'OmniCapture Camera registered system-wide for Zoom, Chrome & all apps.')
      return {
        ok: true,
        message: 'OmniCapture Camera installed system-wide! Restart Zoom or Chrome to select it.',
      }
    }
    return {
      ok: false,
      message: res.stderr || 'System-wide registration was cancelled or requires Administrator permission.',
    }
  }

  setCameraRotation(
    deg: 0 | 90 | 180 | 270,
    replayStream?: (streamId: string) => void
  ): Promise<ActionResult> {
    const next = this.rotationQueue.then(() => this.applyCameraRotation(deg, replayStream))
    this.rotationQueue = next.catch(() => {})
    return next
  }

  private async applyCameraRotation(
    deg: 0 | 90 | 180 | 270,
    replayStream?: (streamId: string) => void
  ): Promise<ActionResult> {
    const normalized: 0 | 90 | 180 | 270 =
      deg === 90 || deg === 180 || deg === 270 ? deg : 0
    if (this.cameraRotation === normalized) {
      return { ok: true, message: `Camera rotation ${normalized}°` }
    }
    this.cameraRotation = normalized
    if (this.enabled && this.activeStreamId && this.ffProc) {
      const sid = this.activeStreamId
      const savedCfg = this.lastConfigPacket
      // Restart only the ffmpeg decoder while keeping omni-vcam-feeder.exe alive!
      this.stopDecoderOnly()
      if (!this.shuttingDown && this.enabled) {
        this.activeStreamId = sid
        this.lastConfigPacket = savedCfg
        this.startDecoder()
        replayStream?.(sid)
      }
    }
    return { ok: true, message: `Camera rotated to ${normalized}°` }
  }

  setEnabled(enabled: boolean): VirtualCamStatus {
    this.enabled = enabled
    if (enabled) {
      this.ensureFeederRunning()
      if (this.activeStreamId && !this.ffProc) {
        this.startDecoder()
      }
      this.log('info', 'Live phone camera virtual webcam enabled.')
    } else {
      this.stop()
      this.log('info', 'Live phone camera virtual webcam disabled.')
    }
    return this.getStatus()
  }

  async getStatusAsync(): Promise<VirtualCamStatus> {
    await this.refreshSystemRegistryFlags()
    return this.getStatus()
  }

  getStatus(): VirtualCamStatus {
    return {
      registered: this.registered || this.bins.vcamDllExists,
      hklmRegistered: this.hklmRegistered,
      obsAvailable: this.obsAvailable,
      active: Boolean(this.enabled && this.feederProc && !this.feederProc.killed),
      deviceName: 'OmniCapture Camera',
    }
  }

  handleStatus(st: StreamStatusEvent) {
    if (st.kind !== 'camera') return

    if (st.status === 'live') {
      if (this.activeStreamId !== st.streamId) {
        this.stopDecoderOnly()
        this.activeStreamId = st.streamId
        if (this.enabled) {
          this.ensureFeederRunning()
          this.startDecoder()
        }
      }
    } else if (
      (st.status === 'stopped' || st.status === 'error') &&
      this.activeStreamId === st.streamId
    ) {
      // Keep feeder alive if enabled; resume standby frames until camera reconnects
      this.stopDecoderOnly()
      this.activeStreamId = null
      this.lastConfigPacket = null
      this.lastKeyPacket = null
    }
  }

  handlePacket(pkt: StreamPacketEvent) {
    if (pkt.kind !== 'camera') return
    if (pkt.width > 0 && pkt.height > 0) {
      this.lastCamWidth = pkt.width
      this.lastCamHeight = pkt.height
    }
    if (pkt.isConfig) {
      this.lastConfigPacket = new Uint8Array(pkt.data)
    } else if (pkt.isKeyFrame) {
      this.lastKeyPacket = new Uint8Array(pkt.data)
    }
    if (!this.enabled) return

    if (this.activeStreamId && pkt.streamId !== this.activeStreamId) return
    if (!this.activeStreamId) {
      this.activeStreamId = pkt.streamId
      this.ensureFeederRunning()
      this.startDecoder()
    }

    const stdin = this.ffProc?.stdin
    if (!stdin || stdin.destroyed || !stdin.writable) return

    try {
      if (!this.configSent && !pkt.isConfig && this.lastConfigPacket) {
        stdin.write(Buffer.from(this.lastConfigPacket))
        this.configSent = true
      }
      // Drop stale non-keyframe packets if FFmpeg's input pipe is backed up (>512 KB)
      if (!pkt.isConfig && !pkt.isKeyFrame && stdin.writableLength > 512 * 1024) {
        return
      }
      stdin.write(Buffer.from(pkt.data))
      if (pkt.isConfig) {
        this.configSent = true
      }
    } catch {
      // ignore closed pipe during shutdown
    }
  }

  private startStandbyLoop() {
    if (this.standbyTimer || this.shuttingDown || !this.enabled) return
    if (!this.standbyFrame) {
      this.standbyFrame = createStandbyNv12Frame()
    }
    const pushFrame = () => {
      if (this.shuttingDown || !this.enabled || this.liveFrameActive) return
      const stdin = this.feederProc?.stdin
      if (stdin && !stdin.destroyed && stdin.writable && this.standbyFrame) {
        try {
          stdin.write(this.standbyFrame)
        } catch {
          // ignore
        }
      }
    }
    pushFrame()
    this.standbyTimer = setInterval(pushFrame, 200)
  }

  private stopStandbyLoop() {
    if (this.standbyTimer) {
      clearInterval(this.standbyTimer)
      this.standbyTimer = null
    }
  }

  private ensureFeederRunning() {
    if (this.shuttingDown || !this.enabled || this.feederProc) return
    if (!this.bins.vcamFeederExists) return

    const feeder = spawn(this.bins.vcamFeederPath, [], {
      windowsHide: true,
      stdio: ['pipe', 'ignore', 'pipe'],
    })
    feeder.on('error', () => {})
    feeder.stdin?.on('error', () => {})
    this.feederProc = feeder
    this.liveFrameActive = false

    feeder.stderr?.on('data', (d: Buffer) => {
      const msg = d.toString('utf-8').trim()
      if (msg) this.log('warn', `[vcam] ${msg}`)
    })
    feeder.on('exit', () => {
      if (this.feederProc === feeder) {
        this.feederProc = null
        this.stopStandbyLoop()
      }
    })

    setTimeout(() => {
      if (this.feederProc === feeder && this.enabled && !this.liveFrameActive && !this.shuttingDown) {
        this.startStandbyLoop()
      }
    }, 15)
    this.log('info', 'Virtual webcam feed started (OmniCapture Camera & OBS Virtual Camera).')
  }

  private startDecoder() {
    if (this.shuttingDown || !this.enabled || this.ffProc) return
    if (!this.bins.ffmpegPath) return
    this.ensureFeederRunning()
    if (!this.feederProc) return

    const rotFilter =
      this.cameraRotation === 90
        ? 'transpose=1,'
        : this.cameraRotation === 180
        ? 'hflip,vflip,'
        : this.cameraRotation === 270
        ? 'transpose=2,'
        : ''

    const ffArgs = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-fflags',
      'nobuffer',
      '-flags',
      'low_delay',
      '-probesize',
      '32768',
      '-analyzeduration',
      '0',
      '-f',
      'h264',
      '-i',
      'pipe:0',
      '-vf',
      `${rotFilter}scale=1280:720:force_original_aspect_ratio=decrease:flags=fast_bilinear,pad=1280:720:(ow-iw)/2:(oh-ih)/2:black`,
      '-fps_mode',
      'passthrough',
      '-pix_fmt',
      'nv12',
      '-flush_packets',
      '1',
      '-f',
      'rawvideo',
      'pipe:1',
    ]

    const ff = spawn(this.bins.ffmpegPath, ffArgs, {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    ff.on('error', () => {})
    ff.stdin?.on('error', () => {})
    ff.stdout?.on('error', () => {})

    this.ffProc = ff
    this.configSent = false

    // Buffer to exact 1,382,400-byte NV12 frame boundaries and always forward only the newest frame
    let frameBuf: Buffer = Buffer.alloc(0)
    ff.stdout?.on('data', (chunk: Buffer) => {
      if (this.ffProc !== ff || !this.enabled) return
      frameBuf = frameBuf.length === 0 ? chunk : Buffer.concat([frameBuf, chunk])
      if (frameBuf.length >= FRAME_BYTES) {
        const completeCount = Math.floor(frameBuf.length / FRAME_BYTES)
        const latestStart = (completeCount - 1) * FRAME_BYTES
        const frame = frameBuf.subarray(latestStart, latestStart + FRAME_BYTES)
        frameBuf = frameBuf.subarray(completeCount * FRAME_BYTES)
        if (!this.liveFrameActive) {
          this.liveFrameActive = true
          this.stopStandbyLoop()
        }
        const fStdin = this.feederProc?.stdin
        if (fStdin && !fStdin.destroyed && fStdin.writable && fStdin.writableLength <= FRAME_BYTES) {
          try {
            fStdin.write(frame)
          } catch {
            // ignore
          }
        }
      }
    })

    ff.stderr?.on('data', (d: Buffer) => {
      const msg = d.toString('utf-8').trim()
      if (msg) this.log('warn', `[vcam-ff] ${msg}`)
    })

    ff.on('exit', () => {
      if (this.ffProc === ff) {
        this.ffProc = null
        this.liveFrameActive = false
        if (this.enabled && this.feederProc && !this.shuttingDown) {
          this.startStandbyLoop()
        }
      }
    })

    if (this.lastConfigPacket && ff.stdin?.writable) {
      try {
        ff.stdin.write(Buffer.from(this.lastConfigPacket))
        if (this.lastKeyPacket) {
          ff.stdin.write(Buffer.from(this.lastKeyPacket))
        }
        this.configSent = true
      } catch {
        // ignore
      }
    }
  }

  private stopDecoderOnly() {
    this.configSent = false
    this.liveFrameActive = false
    const ff = this.ffProc
    this.ffProc = null
    if (ff) {
      try {
        ff.stdin?.end()
      } catch {}
      try {
        ff.kill()
      } catch {}
    }
    if (this.enabled && this.feederProc && !this.shuttingDown) {
      this.startStandbyLoop()
    }
  }

  stop() {
    this.stopStandbyLoop()
    this.activeStreamId = null
    this.lastConfigPacket = null
    this.lastKeyPacket = null
    this.configSent = false
    this.liveFrameActive = false

    const ff = this.ffProc
    const feeder = this.feederProc
    this.ffProc = null
    this.feederProc = null

    if (ff) {
      try {
        ff.stdin?.end()
      } catch {}
      try {
        ff.kill()
      } catch {}
    }
    if (feeder) {
      try {
        feeder.stdin?.end()
      } catch {}
      setTimeout(() => {
        if (!feeder.killed && feeder.exitCode === null) {
          try {
            feeder.kill()
          } catch {}
        }
      }, 450)
    }
  }

  dispose() {
    this.shuttingDown = true
    this.stop()
  }
}
