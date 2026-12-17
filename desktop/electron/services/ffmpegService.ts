import { ResolvedBinaries, runQuiet } from './binaries'

export interface DetectedEncoder {
  codec: string
  displayName: string
}

export class FfmpegService {
  private cachedEncoder: DetectedEncoder | null = null
  private cachedAudioDevice: string | null | undefined = undefined

  constructor(private bins: ResolvedBinaries) {}

  isAvailable(): boolean {
    return Boolean(this.bins.ffmpegPath)
  }

  getPath(): string | null {
    return this.bins.ffmpegPath
  }

  async detectDefaultAudioInput(): Promise<string | null> {
    if (this.cachedAudioDevice !== undefined) return this.cachedAudioDevice
    if (!this.bins.ffmpegPath) {
      this.cachedAudioDevice = null
      return null
    }
    const res = await runQuiet(
      this.bins.ffmpegPath,
      ['-list_devices', 'true', '-f', 'dshow', '-i', 'dummy'],
      { timeout: 3500 }
    )
    const text = `${res.stderr}\n${res.stdout}`
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/"([^"]+)"\s*\(audio\)/i)
      if (m && m[1]) {
        this.cachedAudioDevice = m[1]
        return this.cachedAudioDevice
      }
    }
    this.cachedAudioDevice = null
    return null
  }

  async getVersion(): Promise<string | null> {
    if (!this.bins.ffmpegPath) return null
    const res = await runQuiet(this.bins.ffmpegPath, ['-version'], { timeout: 4000 })
    if (res.code !== 0 || !res.stdout) return null
    return res.stdout.split(/\r?\n/)[0]?.trim() || null
  }

  async detectBestEncoder(): Promise<DetectedEncoder> {
    if (this.cachedEncoder) return this.cachedEncoder
    if (!this.bins.ffmpegPath) {
      return { codec: 'libx264', displayName: 'FFmpeg Not Found' }
    }

    const candidates: Array<{ codec: string; displayName: string; flags: string[] }> = [
      { codec: 'h264_nvenc', displayName: 'NVIDIA NVENC (Hardware)', flags: ['-preset', 'p1', '-tune', 'll'] },
      { codec: 'h264_amf', displayName: 'AMD AMF (Radeon GPU)', flags: ['-quality', 'speed'] },
      { codec: 'h264_qsv', displayName: 'Intel QuickSync (Hardware)', flags: ['-preset', 'veryfast'] },
      { codec: 'h264_mf', displayName: 'MediaFoundation (Hardware MFT)', flags: [] },
      { codec: 'libx264', displayName: 'Software CPU (libx264)', flags: ['-preset', 'ultrafast', '-crf', '23'] },
    ]

    for (const c of candidates) {
      const res = await runQuiet(
        this.bins.ffmpegPath,
        [
          '-y',
          '-f',
          'lavfi',
          '-i',
          'testsrc=duration=0.04:size=64x64:rate=30',
          '-c:v',
          c.codec,
          ...c.flags,
          '-f',
          'null',
          '-',
        ],
        { timeout: 3500 }
      )
      if (res.code === 0) {
        this.cachedEncoder = { codec: c.codec, displayName: c.displayName }
        return this.cachedEncoder
      }
    }

    this.cachedEncoder = { codec: 'libx264', displayName: 'Software CPU (libx264)' }
    return this.cachedEncoder
  }

  async buildDesktopRecordArgs(
    outputFile: string,
    fps = 30,
    drawMouse = true,
    audioDevice?: string | null
  ): Promise<string[]> {
    const encoder = await this.detectBestEncoder()
    const codec = encoder.codec

    const args: string[] = [
      '-y',
      '-f',
      'gdigrab',
      '-framerate',
      String(fps),
      '-draw_mouse',
      drawMouse ? '1' : '0',
      '-i',
      'desktop',
    ]

    if (audioDevice) {
      args.push('-f', 'dshow', '-i', `audio=${audioDevice}`)
    }

    args.push('-c:v', codec)

    if (codec === 'h264_amf') {
      args.push('-quality', 'balanced', '-rc', 'vbr_peak', '-b:v', '10000k', '-maxrate', '14000k', '-bufsize', '20000k', '-g', '60')
    } else if (codec === 'h264_nvenc') {
      args.push('-preset', 'p2', '-tune', 'll', '-b:v', '10000k', '-maxrate', '14000k', '-bufsize', '20000k', '-g', '60')
    } else if (codec === 'h264_qsv') {
      args.push('-preset', 'veryfast', '-b:v', '10000k', '-maxrate', '14000k', '-bufsize', '20000k', '-g', '60')
    } else if (codec === 'h264_mf') {
      args.push('-rate_control', 'cbr', '-b:v', '10000k', '-maxrate', '14000k', '-bufsize', '20000k', '-g', '60')
    } else if (codec === 'libx264') {
      args.push('-preset', 'veryfast', '-crf', '18', '-g', '60')
    }

    args.push('-pix_fmt', 'yuv420p')

    if (audioDevice) {
      args.push('-c:a', 'aac', '-b:a', '128k')
    }

    if (outputFile.toLowerCase().endsWith('.mp4')) {
      args.push('-movflags', '+frag_keyframe+empty_moov+default_base_moof')
    }

    args.push(outputFile)
    return args
  }
}
