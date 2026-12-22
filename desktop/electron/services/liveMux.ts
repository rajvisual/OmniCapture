import type { StreamPacketEvent } from './scrcpyStreamService'

// FFmpeg's raw H.264 input cannot carry timestamps. FLV is a streaming
// envelope for AVC + optional AAC, remuxed without re-encoding on the PC.
function tag(type: 8 | 9, ms: number, ...parts: Buffer[]): Buffer {
  const size = parts.reduce((n, b) => n + b.length, 0)
  if (size > 0xffffff) throw new Error('Packet too large for FLV')
  const h = Buffer.alloc(11)
  h[0] = type
  h.writeUIntBE(size, 1, 3)
  h.writeUIntBE(ms & 0xffffff, 4, 3)
  h[7] = ms >>> 24
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(size + 11)
  return Buffer.concat([h, ...parts, tail])
}

function units(bytes: Uint8Array): Buffer[] {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const out: Buffer[] = []
  const prefix = Buffer.from([0, 0, 1])
  let start = -1
  for (let i = b.indexOf(prefix); i !== -1; i = b.indexOf(prefix, start)) {
    const end = i > 0 && b[i - 1] === 0 ? i - 1 : i
    if (start >= 0 && end > start) out.push(b.subarray(start, end))
    start = i + 3
  }
  if (start >= 0 && start < b.length) out.push(b.subarray(start))
  return out
}

function prefixed(b: Buffer, width: number) {
  const len = Buffer.alloc(width)
  len.writeUIntBE(b.length, 0, width)
  return Buffer.concat([len, b])
}

// Each Android encoder may have its own time origin. Anchor its first PTS
// to session time, then keep source intervals (including static screens).
class TrackClock {
  private offset?: number
  private last = -1
  private previousSource?: number
  resets = 0
  reset() { this.offset = undefined; this.previousSource = undefined }
  stamp(us: number, elapsed: number) {
    const source = Math.round(us / 1000)
    if (this.offset === undefined) this.offset = elapsed - source
    // A busy host can receive a whole GOP at once. Keep the phone clock
    // through delivery stalls. Only reset on a device clock discontinuity.
    if (source + this.offset > elapsed + 500 ||
        (this.previousSource !== undefined && source < this.previousSource - 100)) {
      this.offset = elapsed - source
      this.resets++
    }
    this.previousSource = source
    this.last = Math.max(this.last + 1, source + this.offset)
    return this.last
  }
}

export class LiveMux {
  private videoClock = new TrackClock()
  private audioClock = new TrackClock()
  private pausedAt?: number
  private pausedMs = 0
  private needsIdr = true
  private audioConfig?: Buffer
  private wroteAudioConfig = false
  private videoConfig?: Buffer
  private pending?: { body: Buffer; ms: number }
  private firstMs?: number
  private lastMs = -1
  private frames = 0
  private skipped = 0
  private sourceGaps = 0
  private maxGapMs = 0
  private audioFrames = 0
  private bytes = 0

  constructor(
    private write: (b: Buffer) => void,
    audio: boolean,
    private now = () => performance.now(),
    private start = now()
  ) {
    write(Buffer.from([70, 76, 86, 1, audio ? 5 : 1, 0, 0, 0, 9, 0, 0, 0, 0]))
  }

  private elapsed() {
    return Math.max(0, Math.round((this.pausedAt ?? this.now()) - this.start - this.pausedMs))
  }

  pause() {
    if (this.pausedAt === undefined) this.pausedAt = this.now()
  }

  resume() {
    if (this.pausedAt === undefined) return
    this.pausedMs += this.now() - this.pausedAt
    this.pausedAt = undefined
    this.needsIdr = true
    this.videoClock.reset()
    this.audioClock.reset()
  }

  audio(data: Buffer, config: boolean, us: number) {
    if (config) {
      this.audioConfig = Buffer.from(data)
      this.wroteAudioConfig = false
      return
    }
    if (!this.audioConfig || this.pausedAt !== undefined || !data.length) return
    const ms = this.audioClock.stamp(us, this.elapsed())
    if (!this.wroteAudioConfig) {
      this.write(tag(8, 0, Buffer.from([0xaf, 0]), this.audioConfig))
      this.wroteAudioConfig = true
    }
    this.write(tag(8, ms, Buffer.from([0xaf, 1]), data))
    this.audioFrames++
  }

  video(pkt: StreamPacketEvent) {
    if (pkt.isConfig) {
      this.needsIdr = true
      this.videoConfig = undefined
      const nals = units(pkt.data)
      const sps = nals.find(n => (n[0] & 31) === 7)
      const pps = nals.find(n => (n[0] & 31) === 8)
      if (sps && sps.length >= 4 && pps) {
        this.videoConfig = Buffer.concat([
          Buffer.from([0x17, 0, 0, 0, 0, 1, sps[1], sps[2], sps[3], 0xff, 0xe1]),
          prefixed(sps, 2), Buffer.from([1]), prefixed(pps, 2),
        ])
      }
      return
    }
    if (this.pausedAt !== undefined) return
    const nals = units(pkt.data)
    const idr = nals.some(n => (n[0] & 31) === 5)
    if (!this.videoConfig || !nals.length || (this.needsIdr && !idr)) {
      this.skipped++
      return
    }
    this.flush()
    const elapsed = this.elapsed()
    const stamp = this.videoClock.stamp(pkt.timestampUs, elapsed)
    // Hold the first fresh image over startup latency. Never replay a stale
    // IDR followed by deltas that refer to frames we didn't record.
    const ms = this.frames === 0 ? 0 : stamp
    if (!this.needsIdr && this.frames > 1) {
      const gap = ms - this.lastMs
      if (gap > 100) this.sourceGaps++
      this.maxGapMs = Math.max(this.maxGapMs, gap)
    }
    if (this.needsIdr) this.write(tag(9, ms, this.videoConfig))
    this.needsIdr = false
    this.firstMs ??= elapsed
    const body = Buffer.concat([
      Buffer.from([idr ? 0x17 : 0x27, 1, 0, 0, 0]),
      ...nals.map(n => prefixed(n, 4)),
    ])
    this.pending = { body, ms }
    this.bytes += body.length
    this.frames++
    if (this.frames === 1) this.flush()
  }

  private flush(end?: number) {
    if (!this.pending) return
    const { ms, body } = this.pending
    this.lastMs = end !== undefined && end - ms > 100 ? end - 1 : ms
    this.write(tag(9, this.lastMs, body))
    this.pending = undefined
  }

  finish() {
    const durationMs = this.elapsed()
    this.flush(durationMs)
    return {
      durationMs, frames: this.frames, audioFrames: this.audioFrames,
      firstIdrMs: this.firstMs, lastVideoMs: this.lastMs, skippedBeforeIdr: this.skipped,
      gapsOver100ms: this.sourceGaps, maxGapMs: this.maxGapMs,
      clockResets: this.videoClock.resets + this.audioClock.resets,
      videoKbps: Math.round(this.bytes * 8 / Math.max(durationMs, 1)),
    }
  }
}
