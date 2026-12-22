import { spawn } from 'child_process'
import net from 'net'
import { runQuiet } from './binaries'
import type { LiveMux } from './liveMux'

export type PhoneAudio = 'playback' | 'output' | 'mic'

// A separate scrcpy 3.3.4 audio-only tunnel keeps the microphone closed
// during preview. Reuse the JAR already pushed by this video stream.
export function startPhoneAudio(
  adb: string, device: string, kind: 'camera' | 'screen', source: PhoneAudio,
  warn: (message: string) => void
) {
  let mux: LiveMux | undefined
  let config: Buffer | undefined
  let resolveReady!: (ok: boolean) => void
  const ready = new Promise<boolean>(resolve => { resolveReady = resolve })
  const scid = Math.floor(Math.random() * 0x7fffffff).toString(16).padStart(8, '0')
  let stopped = false
  let socket: net.Socket | undefined
  let child: ReturnType<typeof spawn> | undefined
  let port: number | undefined
  const removeForward = () => {
    if (port) void runQuiet(adb, ['-s', device, 'forward', '--remove', 'tcp:' + port], { timeout: 2000 })
  }
  const stop = () => {
    if (stopped) return
    stopped = true
    clearTimeout(timeout)
    resolveReady(false)
    mux = undefined
    socket?.destroy()
    if (child && child.exitCode === null) child.kill()
    removeForward()
  }
  const fail = () => {
    if (!stopped) warn('Phone ' + source + ' audio unavailable or interrupted. Check the track in Library.')
    stop()
  }
  const timeout = setTimeout(fail, 10000)
  const start = async () => {
    const forward = await runQuiet(adb, ['-s', device, 'forward', 'tcp:0', 'localabstract:scrcpy_' + scid], { timeout: 3500 })
    port = Number(forward.stdout)
    if (forward.code || !Number.isInteger(port) || port < 1 || port > 65535) {
      port = undefined
      return fail()
    }
    if (stopped) return removeForward()
    child = spawn(adb, ['-s', device, 'shell',
      'CLASSPATH=/data/local/tmp/scrcpy-server-' + kind + '.jar', 'app_process', '/',
      'com.genymobile.scrcpy.Server', '3.3.4', 'scid=' + scid, 'tunnel_forward=true',
      'cleanup=false', 'control=false', 'video=false', 'audio=true', 'audio_codec=aac',
      'audio_source=' + source, 'send_device_meta=false',
    ], { windowsHide: true, stdio: 'ignore' })
    child.on('error', fail)
    child.on('exit', fail)
    const deadline = Date.now() + 6000
    const connect = () => {
      if (stopped) return
      if (Date.now() > deadline) return fail()
      const sock = socket = net.createConnection({ host: '127.0.0.1', port: port! })
      let buf = Buffer.alloc(0)
      let header = false
      sock.setTimeout(9000, fail)
      sock.on('error', () => sock.destroy())
      sock.on('close', () => {
        if (header) fail()
        else if (!stopped) setTimeout(connect, 60)
      })
      sock.on('data', (chunk: Buffer) => {
        if (stopped) return
        buf = Buffer.concat([buf, chunk])
        if (!header) {
          if (buf.length < 5) return
          if (buf[0] !== 0 || buf.readUInt32BE(1) !== 0x00616163) return fail()
          header = true
          buf = buf.subarray(5)
        }
        while (buf.length >= 12) {
          const flags = buf.readBigUInt64BE()
          const size = buf.readUInt32BE(8)
          if (size > 1024 * 1024) return fail()
          if (buf.length < size + 12) return
          const packet = buf.subarray(12, size + 12)
          const isConfig = Boolean(flags >> 63n)
          if (isConfig) config = Buffer.from(packet)
          else if (config && size && !mux) {
            clearTimeout(timeout)
            resolveReady(true)
          }
          // Discard warmup samples. Both files start on the same clock once ready.
          mux?.audio(packet, isConfig, Number(flags & ((1n << 62n) - 1n)))
          buf = buf.subarray(size + 12)
        }
      })
    }
    connect()
  }
  void start().catch(fail)
  return {
    ready, stop,
    attach(target: LiveMux) {
      if (!config || stopped) return
      mux = target
      target.audio(config, true, 0)
    },
  }
}
