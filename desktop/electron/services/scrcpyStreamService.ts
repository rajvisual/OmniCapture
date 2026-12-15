import { ChildProcess, spawn } from 'child_process'
import fs from 'fs'
import net from 'net'
import { LogEntry } from '../types'
import { AdbService } from './adbService'
import { ResolvedBinaries, runQuiet } from './binaries'

export type StreamKind = 'screen' | 'camera'

export interface StreamPacketEvent {
  streamId: string
  kind: StreamKind
  isConfig: boolean
  isKeyFrame: boolean
  timestampUs: number
  width: number
  height: number
  data: Uint8Array
}

export interface StreamStatusEvent {
  streamId: string
  kind: StreamKind
  status: 'connecting' | 'live' | 'stopped' | 'error'
  width?: number
  height?: number
  message?: string
}

export interface StreamStartOptions {
  deviceId: string
  cameraFacing?: 'back' | 'front'
  cameraSize?: string
  cameraFps?: number
  maxSize?: number
  maxFps?: number
  screenOff?: boolean
}

interface StreamRecorder {
  id: string
  outputPath: string
  proc: ChildProcess
  wroteHeader: boolean
  wroteKeyFrame: boolean
  paused: boolean
  stopped: boolean
}

interface ActiveStream {
  streamId: string
  kind: StreamKind
  deviceId: string
  port: number
  proc: ChildProcess | null
  socket: net.Socket | null
  controlSocket: net.Socket | null
  uhidReady: boolean
  width: number
  height: number
  stopped: boolean
  hadError?: boolean
  configPacket?: StreamPacketEvent
  lastKeyPacket?: StreamPacketEvent
  recorders: StreamRecorder[]
}

const UHID_NAV_ID = 1
const UHID_TOUCH_ID = 2

// Consumer Control HID descriptor: bit 0 = AC Home (0x0223), bit 1 = AC Back (0x0224)
const UHID_CONSUMER_DESC = Buffer.from([
  0x05, 0x0c, 0x09, 0x01, 0xa1, 0x01, 0x15, 0x00, 0x25, 0x01, 0x0a, 0x23, 0x02, 0x0a, 0x24, 0x02,
  0x75, 0x01, 0x95, 0x02, 0x81, 0x02, 0x75, 0x06, 0x95, 0x01, 0x81, 0x03, 0xc0,
])

// Absolute Touch Screen HID descriptor: byte 0 = Tip Switch + In Range, uint16 LE X/Y (0..32767)
const UHID_TOUCH_DESC = Buffer.from([
  0x05, 0x0d, 0x09, 0x04, 0xa1, 0x01, 0x09, 0x22, 0xa1, 0x02, 0x09, 0x42, 0x15, 0x00, 0x25, 0x01,
  0x75, 0x01, 0x95, 0x01, 0x81, 0x02, 0x09, 0x32, 0x81, 0x02, 0x75, 0x06, 0x95, 0x01, 0x81, 0x03,
  0x05, 0x01, 0x09, 0x30, 0x15, 0x00, 0x26, 0xff, 0x7f, 0x75, 0x10, 0x95, 0x01, 0x81, 0x02, 0x09,
  0x31, 0x81, 0x02, 0xc0, 0xc0,
])

function buildUhidCreate(id: number, name: string, desc: Buffer): Buffer {
  const nameBuf = Buffer.from(name, 'utf8')
  const buf = Buffer.alloc(1 + 2 + 2 + 2 + 1 + nameBuf.length + 2 + desc.length)
  let off = 0
  buf.writeUInt8(12, off); off += 1
  buf.writeUInt16BE(id, off); off += 2
  buf.writeUInt16BE(0, off); off += 2
  buf.writeUInt16BE(0, off); off += 2
  buf.writeUInt8(nameBuf.length, off); off += 1
  nameBuf.copy(buf, off); off += nameBuf.length
  buf.writeUInt16BE(desc.length, off); off += 2
  desc.copy(buf, off)
  return buf
}

function buildUhidInput(id: number, data: Uint8Array | number[]): Buffer {
  const buf = Buffer.alloc(1 + 2 + 2 + data.length)
  buf.writeUInt8(13, 0)
  buf.writeUInt16BE(id, 1)
  buf.writeUInt16BE(data.length, 3)
  Buffer.from(data).copy(buf, 5)
  return buf
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      srv.close(() => resolve(port))
    })
  })
}

export class ScrcpyStreamService {
  private streams = new Map<string, ActiveStream>()
  private deviceStartupQueue = new Map<string, Promise<unknown>>()
  private pushedJarDevices = new Set<string>()
  private seq = 0

  constructor(
    private bins: ResolvedBinaries,
    private adb: AdbService,
    private emitPacket: (pkt: StreamPacketEvent) => void,
    private emitStatus: (st: StreamStatusEvent) => void,
    private emitLog?: (entry: LogEntry) => void
  ) {}

  private log(level: LogEntry['level'], message: string) {
    this.emitLog?.({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      level,
      source: 'stream',
      message,
    })
  }

  private enqueueForDevice<T>(queueKey: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.deviceStartupQueue.get(queueKey) || Promise.resolve()
    const next = prev.then(fn, fn)
    this.deviceStartupQueue.set(
      queueKey,
      next.catch(() => {})
    )
    return next
  }

  startStream(
    kind: StreamKind,
    opts: StreamStartOptions
  ): Promise<{ ok: boolean; streamId?: string; message: string }> {
    return this.enqueueForDevice(`${opts.deviceId}:${kind}`, () => this.startStreamInternal(kind, opts))
  }

  private async startStreamInternal(
    kind: StreamKind,
    opts: StreamStartOptions
  ): Promise<{ ok: boolean; streamId?: string; message: string }> {
    if (!this.bins.scrcpyServerExists) {
      const msg = 'scrcpy-server binary not found in bin/.'
      this.log('error', msg)
      return { ok: false, message: msg }
    }

    const { deviceId } = opts
    const streamId = `stream-${kind}-${++this.seq}-${Date.now()}`
    const scid = Math.floor(Math.random() * 0x7fffffff)
      .toString(16)
      .padStart(8, '0')
    const port = await getFreePort()

    const state: ActiveStream = {
      streamId,
      kind,
      deviceId,
      port,
      proc: null,
      socket: null,
      controlSocket: null,
      uhidReady: false,
      width: 0,
      height: 0,
      stopped: false,
      recorders: [],
    }
    this.streams.set(streamId, state)
    this.emitStatus({ streamId, kind, status: 'connecting', message: 'Starting phone stream…' })
    this.log('info', `Starting ${kind} stream on ${deviceId} (port ${port})`)

    const remoteJarPath = `/data/local/tmp/scrcpy-server-${kind}.jar`
    const pushCacheKey = `${deviceId}:${kind}`

    try {
      const localJarSize = fs.statSync(this.bins.scrcpyServerPath).size
      const camLockPart =
        kind === 'camera'
          ? 'for c in com.android.camera com.google.android.GoogleCamera com.sec.android.app.camera; do cp=$(pidof $c 2>/dev/null); [ -n "$cp" ] && am force-stop $c; done; '
          : ''
      const prepScript =
        `P=$(pgrep -f scrcpy-server-${kind}.jar 2>/dev/null); ` +
        `if [ -n "$P" ]; then kill -INT $P 2>/dev/null; sleep 0.4; fi; ` +
        camLockPart +
        `stat -c %s ${remoteJarPath} 2>/dev/null || wc -c < ${remoteJarPath} 2>/dev/null || echo 0`

      const prepRes = await runQuiet(this.bins.adbPath, ['-s', deviceId, 'shell', prepScript], {
        timeout: 3500,
      })
      if (state.stopped) return { ok: false, message: 'Cancelled.' }

      const remoteSize = Number((prepRes.stdout || '').trim().split(/\s+/).pop() || 0)
      if (!this.pushedJarDevices.has(pushCacheKey) || remoteSize !== localJarSize) {
        const push = await runQuiet(
          this.bins.adbPath,
          ['-s', deviceId, 'push', this.bins.scrcpyServerPath, remoteJarPath],
          { timeout: 10000 }
        )
        if (push.code !== 0) {
          throw new Error(push.stderr || push.stdout || 'Failed to push scrcpy-server.')
        }
        this.pushedJarDevices.add(pushCacheKey)
      }

      if (state.stopped) return { ok: false, message: 'Cancelled.' }

      if (opts.screenOff) {
        await this.adb.turnScreenOff(deviceId)
      }

      const fwd = await runQuiet(
        this.bins.adbPath,
        ['-s', deviceId, 'forward', `tcp:${port}`, `localabstract:scrcpy_${scid}`],
        { timeout: 5000 }
      )
      if (fwd.code !== 0) {
        throw new Error(fwd.stderr || fwd.stdout || 'Failed to forward ADB port.')
      }

      const targetBitRate =
        kind === 'camera' && (opts.cameraSize === '640x480' || opts.cameraSize === '864x480')
          ? '3000000'
          : kind === 'camera'
          ? '4000000'
          : '14000000'

      const serverArgs = [
        `CLASSPATH=${remoteJarPath}`,
        'app_process',
        '/',
        'com.genymobile.scrcpy.Server',
        '3.3.4',
        `scid=${scid}`,
        'log_level=info',
        'tunnel_forward=true',
        'cleanup=false',
        'audio=false',
        `control=${kind === 'screen' ? 'true' : 'false'}`,
        'video_codec=h264',
        `video_bit_rate=${targetBitRate}`,
        'power_off_on_close=false',
      ]
      serverArgs.push(
        kind === 'screen'
          ? 'video_codec_options=i-frame-interval=1'
          : 'video_codec_options=i-frame-interval=2'
      )

      if (kind === 'camera') {
        const facing = opts.cameraFacing || 'back'
        const requestedSize = opts.cameraSize || '1280x720'
        const camSize = requestedSize === '1920x1080' ? '1280x720' : requestedSize
        const camFps = Math.min(opts.cameraFps || 30, 30)
        serverArgs.push(
          'video_source=camera',
          `camera_facing=${facing}`,
          `camera_size=${camSize}`,
          `camera_fps=${camFps}`
        )
      } else {
        serverArgs.push('video_source=display')
        serverArgs.push(`max_size=${opts.maxSize && opts.maxSize > 0 ? opts.maxSize : 1080}`)
        serverArgs.push(`max_fps=${opts.maxFps || 60}`)
      }

      const proc = spawn(this.bins.adbPath, ['-s', deviceId, 'shell', ...serverArgs], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      state.proc = proc

      let lastServerError = ''
      proc.stderr?.on('data', (chunk: Buffer) => {
        const txt = chunk.toString('utf-8').trim()
        if (txt) {
          lastServerError = txt
          this.log('warn', `[${kind}] ${txt}`)
        }
      })
      proc.stdout?.on('data', (chunk: Buffer) => {
        const txt = chunk.toString('utf-8').trim()
        if (txt && /ERROR|Exception|CAMERA_IN_USE|Camera/i.test(txt)) {
          lastServerError = txt
          this.log('warn', `[${kind}] ${txt}`)
        }
      })
      proc.on('exit', () => {
        if (!state.stopped) {
          const msg = lastServerError || 'Phone stream closed.'
          state.hadError = true
          this.log('warn', `${kind} server exited: ${msg}`)
          this.emitStatus({
            streamId,
            kind,
            status: 'error',
            message: msg,
          })
          this.stopStream(streamId)
        }
      })

      this.connectTcpReader(state, () => lastServerError)
      return { ok: true, streamId, message: 'In-app stream connecting.' }
    } catch (err) {
      state.hadError = true
      await this.stopStream(streamId)
      const msg = err instanceof Error ? err.message : String(err)
      this.log('error', `${kind} stream failed: ${msg}`)
      this.emitStatus({ streamId, kind, status: 'error', message: msg })
      return { ok: false, message: msg }
    }
  }

  replayStream(streamId: string): boolean {
    const state = this.streams.get(streamId)
    if (!state || state.stopped) return false
    if (state.configPacket) {
      this.emitPacket(state.configPacket)
    }
    if (state.lastKeyPacket) {
      this.emitPacket(state.lastKeyPacket)
    }
    return Boolean(state.configPacket)
  }

  private async connectTcpReader(state: ActiveStream, getServerErr: () => string) {
    const deadline = Date.now() + 9000
    let connectedSocket: net.Socket | null = null

    const startedAt = Date.now()
    while (!state.stopped && Date.now() < deadline) {
      const sock = await this.tryConnectAndReadHeader(state, getServerErr)
      if (sock) {
        connectedSocket = sock
        break
      }
      const pollMs = Date.now() - startedAt < 2500 ? 35 : 75
      await new Promise((r) => setTimeout(r, pollMs))
    }

    if (!connectedSocket && !state.stopped) {
      const msg = getServerErr() || 'Timed out waiting for phone video stream.'
      this.log('error', `${state.kind} timed out: ${msg}`)
      this.emitStatus({ streamId: state.streamId, kind: state.kind, status: 'error', message: msg })
      await this.stopStream(state.streamId)
    }
  }

  private tryConnectAndReadHeader(
    state: ActiveStream,
    getServerErr: () => string
  ): Promise<net.Socket | null> {
    return new Promise((resolve) => {
      const socket = net.createConnection({ host: '127.0.0.1', port: state.port })
      socket.setNoDelay(true)
      let settled = false
      let headerDone = false
      let controlStarted = false
      let width = 0
      let height = 0
      let buf: Buffer = Buffer.alloc(0)
      let controlFallbackTimer: NodeJS.Timeout | null = null

      const clearControlTimer = () => {
        if (controlFallbackTimer) {
          clearTimeout(controlFallbackTimer)
          controlFallbackTimer = null
        }
      }

      const ensureControlConnected = () => {
        if (controlStarted || state.stopped || state.kind !== 'screen') return
        controlStarted = true
        clearControlTimer()
        this.connectControlSocket(state)
      }

      const finish = (res: net.Socket | null) => {
        if (!settled) {
          settled = true
          clearControlTimer()
          if (!res && state.controlSocket) {
            try {
              state.controlSocket.destroy()
            } catch {
              // ignore
            }
            state.controlSocket = null
            state.uhidReady = false
          }
          resolve(res)
        }
      }

      socket.on('connect', () => {
        if (!state.stopped && state.kind === 'screen') {
          controlFallbackTimer = setTimeout(() => ensureControlConnected(), 220)
        }
      })

      socket.on('error', () => {
        socket.destroy()
        finish(null)
      })

      socket.on('close', () => {
        if (!headerDone) {
          finish(null)
        } else if (!state.stopped) {
          const errMsg = getServerErr()
          const isErr = /ERROR|Exception|CAMERA_IN_USE/i.test(errMsg)
          if (isErr) state.hadError = true
          this.emitStatus({
            streamId: state.streamId,
            kind: state.kind,
            status: isErr ? 'error' : 'stopped',
            message: errMsg || 'Stream ended.',
          })
          this.stopStream(state.streamId)
        }
      })

      socket.on('data', (chunk: Buffer) => {
        if (state.stopped) {
          socket.destroy()
          return
        }

        buf = buf.length === 0 ? chunk : Buffer.concat([buf, chunk])

        if (!headerDone) {
          // Wait for scrcpy-server's 1-byte dummy before opening control socket so retries never steal the video slot
          if (buf.length >= 1) {
            ensureControlConnected()
          }
          // 1 byte dummy + 64 bytes device name + 12 bytes video codec/dims = 77 bytes
          if (buf.length < 77) return

          const codecId = buf.readUInt32BE(65)
          width = buf.readUInt32BE(69)
          height = buf.readUInt32BE(73)
          buf = buf.subarray(77)
          headerDone = true

          if (codecId !== 0x68323634) {
            const msg = `Unsupported codec 0x${codecId.toString(16)}`
            this.log('error', msg)
            this.emitStatus({
              streamId: state.streamId,
              kind: state.kind,
              status: 'error',
              message: msg,
            })
            socket.destroy()
            finish(null)
            return
          }

          state.socket = socket
          state.width = width
          state.height = height
          this.log('success', `${state.kind} stream live (${width}x${height})`)
          this.emitStatus({
            streamId: state.streamId,
            kind: state.kind,
            status: 'live',
            width,
            height,
          })
          finish(socket)
        }

        while (buf.length >= 12) {
          const ptsAndFlags = buf.readBigUInt64BE(0)
          const packetSize = buf.readUInt32BE(8)
          if (packetSize > 16 * 1024 * 1024) {
            socket.destroy()
            return
          }
          if (buf.length < 12 + packetSize) break

          const payload = buf.subarray(12, 12 + packetSize)
          buf = buf.subarray(12 + packetSize)

          const isConfig = (ptsAndFlags & (1n << 63n)) !== 0n
          const isKeyFrame = (ptsAndFlags & (1n << 62n)) !== 0n
          const timestampUs = Number(ptsAndFlags & ((1n << 62n) - 1n))

          const pkt: StreamPacketEvent = {
            streamId: state.streamId,
            kind: state.kind,
            isConfig,
            isKeyFrame,
            timestampUs,
            width,
            height,
            data: new Uint8Array(payload),
          }

          if (isConfig) {
            state.configPacket = pkt
          } else if (isKeyFrame) {
            state.lastKeyPacket = pkt
          }

          if (state.recorders.length > 0) {
            this.writePacketToRecorders(state, pkt)
          }

          this.emitPacket(pkt)
        }
      })
    })
  }

  async stopStream(streamId: string): Promise<void> {
    const state = this.streams.get(streamId)
    if (!state) return
    state.stopped = true
    this.streams.delete(streamId)

    for (const rec of state.recorders) {
      rec.stopped = true
      try {
        rec.proc.stdin?.end()
      } catch {
        // ignore
      }
    }
    state.recorders = []

    try {
      state.controlSocket?.destroy()
    } catch {
      // ignore
    }
    try {
      state.socket?.destroy()
    } catch {
      // ignore
    }

    if (state.proc && !state.proc.killed) {
      try {
        state.proc.kill('SIGKILL')
      } catch {
        // ignore
      }
    }

    void runQuiet(this.bins.adbPath, ['-s', state.deviceId, 'forward', '--remove', `tcp:${state.port}`], {
      timeout: 2000,
    })

    if (!state.hadError) {
      this.emitStatus({ streamId, kind: state.kind, status: 'stopped' })
    }
  }

  async stopAll(): Promise<void> {
    const entries = Array.from(this.streams.values())
    const deviceIds = Array.from(new Set(entries.map((s) => s.deviceId)))
    const ids = entries.map((s) => s.streamId)
    await Promise.all(ids.map((id) => this.stopStream(id)))
    if (deviceIds.length > 0) {
      await Promise.all(
        deviceIds.map((devId) =>
          runQuiet(
            this.bins.adbPath,
            ['-s', devId, 'shell', 'pkill', '-INT', '-f', 'com.genymobile.scrcpy.Server'],
            { timeout: 2000 }
          )
        )
      )
      await new Promise((r) => setTimeout(r, 350))
    }
  }

  private connectControlSocket(state: ActiveStream) {
    if (state.stopped) return
    const ctrl = net.createConnection({ host: '127.0.0.1', port: state.port })
    ctrl.setNoDelay(true)
    ctrl.on('connect', () => {
      if (state.stopped) {
        ctrl.destroy()
        return
      }
      state.controlSocket = ctrl
      try {
        ctrl.write(buildUhidCreate(UHID_NAV_ID, 'omni-nav', UHID_CONSUMER_DESC))
        ctrl.write(buildUhidCreate(UHID_TOUCH_ID, 'omni-touch', UHID_TOUCH_DESC))
        state.uhidReady = true
      } catch {
        // ignore
      }
    })
    ctrl.on('error', () => {
      if (state.controlSocket === ctrl) {
        state.controlSocket = null
        state.uhidReady = false
      }
      ctrl.destroy()
    })
    ctrl.on('close', () => {
      if (state.controlSocket === ctrl) {
        state.controlSocket = null
        state.uhidReady = false
      }
    })
  }

  private pickControlStream(deviceId?: string, preferScreen = true): ActiveStream | null {
    const candidates = Array.from(this.streams.values()).filter(
      (s) => !s.stopped && s.controlSocket && !s.controlSocket.destroyed && (!deviceId || s.deviceId === deviceId)
    )
    if (candidates.length === 0) return null
    if (preferScreen) {
      return candidates.find((s) => s.kind === 'screen') || candidates[0]
    }
    return candidates[0]
  }

  async setDisplayPower(deviceId: string | undefined, on: boolean): Promise<boolean> {
    const targets = Array.from(this.streams.values()).filter(
      (s) => !s.stopped && s.controlSocket && !s.controlSocket.destroyed && (!deviceId || s.deviceId === deviceId)
    )
    if (targets.length === 0) return false
    const pkt = Buffer.from([10, on ? 1 : 0])
    let sent = false
    for (const s of targets) {
      try {
        s.controlSocket!.write(pkt)
        sent = true
      } catch {
        // ignore
      }
    }
    return sent
  }

  async sendKeyEvent(deviceId: string | undefined, keyCode: number): Promise<boolean> {
    if (keyCode === 223) return this.setDisplayPower(deviceId, false)
    if (keyCode === 224) return this.setDisplayPower(deviceId, true)

    const stream = this.pickControlStream(deviceId, true)
    if (!stream?.controlSocket || !stream.uhidReady) return false

    let mask = 0
    if (keyCode === 3) mask = 0x01 // AC Home
    else if (keyCode === 4) mask = 0x02 // AC Back
    else return false

    try {
      stream.controlSocket.write(buildUhidInput(UHID_NAV_ID, [mask]))
      await new Promise((r) => setTimeout(r, 45))
      if (!stream.stopped && stream.controlSocket && !stream.controlSocket.destroyed) {
        stream.controlSocket.write(buildUhidInput(UHID_NAV_ID, [0x00]))
      }
      return true
    } catch {
      return false
    }
  }

  async sendTap(deviceId: string | undefined, x: number, y: number): Promise<boolean> {
    const stream = this.pickControlStream(deviceId, true)
    if (!stream?.controlSocket || !stream.uhidReady || stream.width <= 0 || stream.height <= 0) {
      return false
    }
    const nx = Math.max(0, Math.min(1, x / stream.width))
    const ny = Math.max(0, Math.min(1, y / stream.height))
    const hx = Math.max(0, Math.min(32767, Math.round(nx * 32767)))
    const hy = Math.max(0, Math.min(32767, Math.round(ny * 32767)))

    const down = Buffer.alloc(5)
    down.writeUInt8(0x03, 0)
    down.writeUInt16LE(hx, 1)
    down.writeUInt16LE(hy, 3)

    const up = Buffer.alloc(5)
    up.writeUInt8(0x00, 0)
    up.writeUInt16LE(hx, 1)
    up.writeUInt16LE(hy, 3)

    try {
      stream.controlSocket.write(buildUhidInput(UHID_TOUCH_ID, down))
      await new Promise((r) => setTimeout(r, 45))
      if (!stream.stopped && stream.controlSocket && !stream.controlSocket.destroyed) {
        stream.controlSocket.write(buildUhidInput(UHID_TOUCH_ID, up))
      }
      return true
    } catch {
      return false
    }
  }

  async sendSwipe(
    deviceId: string | undefined,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    durationMs = 220
  ): Promise<boolean> {
    const stream = this.pickControlStream(deviceId, true)
    if (!stream?.controlSocket || !stream.uhidReady || stream.width <= 0 || stream.height <= 0) {
      return false
    }
    const nx1 = Math.max(0, Math.min(1, x1 / stream.width))
    const ny1 = Math.max(0, Math.min(1, y1 / stream.height))
    const nx2 = Math.max(0, Math.min(1, x2 / stream.width))
    const ny2 = Math.max(0, Math.min(1, y2 / stream.height))

    const steps = 10
    const stepDelay = Math.max(10, Math.round(Math.max(80, Math.min(1000, durationMs)) / steps))
    const pkt = Buffer.alloc(5)

    try {
      for (let i = 0; i <= steps; i++) {
        if (stream.stopped || !stream.controlSocket || stream.controlSocket.destroyed) return false
        const t = i / steps
        const hx = Math.max(0, Math.min(32767, Math.round((nx1 + (nx2 - nx1) * t) * 32767)))
        const hy = Math.max(0, Math.min(32767, Math.round((ny1 + (ny2 - ny1) * t) * 32767)))
        pkt.writeUInt8(0x03, 0)
        pkt.writeUInt16LE(hx, 1)
        pkt.writeUInt16LE(hy, 3)
        stream.controlSocket.write(buildUhidInput(UHID_TOUCH_ID, pkt))
        if (i < steps) {
          await new Promise((r) => setTimeout(r, stepDelay))
        }
      }
      const endHx = Math.max(0, Math.min(32767, Math.round(nx2 * 32767)))
      const endHy = Math.max(0, Math.min(32767, Math.round(ny2 * 32767)))
      pkt.writeUInt8(0x00, 0)
      pkt.writeUInt16LE(endHx, 1)
      pkt.writeUInt16LE(endHy, 3)
      stream.controlSocket.write(buildUhidInput(UHID_TOUCH_ID, pkt))
      return true
    } catch {
      return false
    }
  }

  hasActiveStream(kind: StreamKind, deviceId?: string): boolean {
    return Boolean(this.findStream(kind, deviceId))
  }

  private findStream(kind: StreamKind, deviceId?: string): ActiveStream | null {
    for (const s of this.streams.values()) {
      if (!s.stopped && s.kind === kind && (!deviceId || s.deviceId === deviceId)) {
        return s
      }
    }
    return null
  }

  private writePacketToRecorders(state: ActiveStream, pkt: StreamPacketEvent) {
    for (const rec of state.recorders) {
      if (rec.stopped || rec.paused || !rec.proc.stdin || rec.proc.stdin.destroyed || !rec.proc.stdin.writable) {
        continue
      }
      try {
        if (!rec.wroteHeader) {
          if (state.configPacket) {
            rec.proc.stdin.write(Buffer.from(state.configPacket.data))
            rec.wroteHeader = true
          } else if (pkt.isConfig) {
            rec.proc.stdin.write(Buffer.from(pkt.data))
            rec.wroteHeader = true
            continue
          } else {
            continue
          }
        }
        if (pkt.isConfig) continue
        if (!rec.wroteKeyFrame) {
          if (pkt.isKeyFrame) {
            rec.wroteKeyFrame = true
          } else if (state.lastKeyPacket) {
            rec.proc.stdin.write(Buffer.from(state.lastKeyPacket.data))
            rec.wroteKeyFrame = true
          } else {
            continue
          }
        }
        rec.proc.stdin.write(Buffer.from(pkt.data))
      } catch {
        // ignore broken pipe
      }
    }
  }

  startStreamRecording(
    kind: StreamKind,
    deviceId: string | undefined,
    opts: {
      outputPath: string
      format: 'mp4' | 'mkv'
      fps?: number
      rotationDeg?: number
      audioDevice?: string | null
    }
  ): { ok: boolean; proc?: ChildProcess; stop?: () => Promise<void>; pause?: () => void; resume?: () => void; message: string } {
    if (!this.bins.ffmpegPath) {
      return { ok: false, message: 'FFmpeg not found.' }
    }
    const stream = this.findStream(kind, deviceId)
    if (!stream || stream.stopped) {
      return { ok: false, message: `No active ${kind} stream.` }
    }

    const inputFps = Math.max(15, Math.min(60, Math.round(opts.fps || 30)))
    const args = [
      '-y',
      '-fflags',
      '+genpts',
      '-analyzeduration',
      '1000000',
      '-probesize',
      '500000',
      '-r',
      String(inputFps),
      '-f',
      'h264',
      '-i',
      'pipe:0',
    ]
    if (opts.audioDevice) {
      args.push('-f', 'dshow', '-i', `audio=${opts.audioDevice}`)
    }
    args.push('-c:v', 'copy')
    if (opts.audioDevice) {
      args.push('-c:a', 'aac', '-b:a', '128k', '-shortest')
    }
    if (opts.rotationDeg && [90, 180, 270].includes(opts.rotationDeg)) {
      args.push('-metadata:s:v:0', `rotate=${opts.rotationDeg}`)
    }
    if (opts.format === 'mp4') {
      args.push('-movflags', '+faststart')
    } else {
      args.push('-f', 'matroska')
    }
    args.push(opts.outputPath)

    const proc = spawn(this.bins.ffmpegPath, args, {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    proc.on('error', () => {})
    proc.stdin?.on('error', () => {})

    let lastErr = ''
    proc.stderr?.on('data', (chunk: Buffer) => {
      const txt = chunk.toString('utf-8').trim()
      if (txt) lastErr = txt
    })
    proc.on('exit', (code) => {
      if (code && code !== 0 && lastErr) {
        this.log('warn', `[rec-${kind}] ffmpeg exited (${code}): ${lastErr}`)
      }
    })

    const rec: StreamRecorder = {
      id: `rec-${++this.seq}-${Date.now()}`,
      outputPath: opts.outputPath,
      proc,
      wroteHeader: false,
      wroteKeyFrame: false,
      paused: false,
      stopped: false,
    }

    if (stream.configPacket && proc.stdin && proc.stdin.writable) {
      try {
        proc.stdin.write(Buffer.from(stream.configPacket.data))
        rec.wroteHeader = true
        if (stream.lastKeyPacket) {
          proc.stdin.write(Buffer.from(stream.lastKeyPacket.data))
          rec.wroteKeyFrame = true
        }
      } catch {
        // ignore
      }
    }

    stream.recorders.push(rec)

    const stop = async () => {
      rec.stopped = true
      stream.recorders = stream.recorders.filter((r) => r.id !== rec.id)
      try {
        if (proc.stdin && !proc.stdin.destroyed) {
          proc.stdin.end()
        }
      } catch {
        // ignore
      }
      if (proc.exitCode === null) {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(() => {
            proc.off('exit', onExit)
            resolve()
          }, 4000)
          const onExit = () => {
            clearTimeout(timer)
            resolve()
          }
          proc.once('exit', onExit)
        })
      }
    }

    const pause = () => {
      rec.paused = true
    }

    const resume = () => {
      rec.wroteKeyFrame = false
      rec.paused = false
    }

    return { ok: true, proc, stop, pause, resume, message: 'Live stream recording started.' }
  }
}
