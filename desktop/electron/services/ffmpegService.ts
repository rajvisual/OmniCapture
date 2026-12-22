import {soundFilters} from './studio'
import type {AppConfig} from '../types'
import { ResolvedBinaries, runQuiet } from './binaries'

export interface DetectedEncoder {
  codec: string
  displayName: string
}

export function chooseMicrophone(listing: string, endpoint: string): string | null {
  const guid = endpoint.match(/\{0\.0\.1\.[^}]+\}\.(\{[a-f0-9-]+\})/i)?.[1]?.toLowerCase()
  const inputs: { name: string; alias?: string }[] = []
  let current: { name: string; alias?: string } | undefined
  for (const line of listing.split(/\r?\n/)) {
    const device = line.match(/"([^"]+)"\s*\((audio|video)\)/i)
    if (device) {
      current = device[2].toLowerCase() === 'audio' ? { name: device[1] } : undefined
      if (current) inputs.push(current)
    } else if (current) {
      const alias = line.match(/Alternative name "([^"]+)"/i)?.[1]
      if (alias) current.alias = alias
    }
  }
  const match = guid && inputs.find(d => d.alias?.toLowerCase().endsWith(guid))
  if (match) return match.alias!
  // With several inputs, never silently record an unrelated microphone.
  return inputs.length === 1 && (!guid || !inputs[0].alias) ? inputs[0].name : null
}

export class FfmpegService {
  private cachedEncoder: DetectedEncoder | null = null

  constructor(private bins: ResolvedBinaries) {}

  isAvailable(): boolean {
    return Boolean(this.bins.ffmpegPath)
  }

  getPath(): string | null {
    return this.bins.ffmpegPath
  }

  async detectDefaultAudioInput(): Promise<string | null> {
    if (!this.bins.ffmpegPath) return null
    // DirectShow enumeration order can change when a headset is plugged in.
    // Match the Windows default capture endpoint on every new recording.
    const [devices, endpoint] = await Promise.all([
      runQuiet(this.bins.ffmpegPath, ['-list_devices', 'true', '-f', 'dshow', '-i', 'dummy'], { timeout: 3500 }),
      runQuiet('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        '[Windows.Media.Devices.MediaDevice,Windows.Media.Devices,ContentType=WindowsRuntime]::GetDefaultAudioCaptureId(0)'],
        { timeout: 4000 }),
    ])
    return chooseMicrophone(devices.stderr + '\n' + devices.stdout, endpoint.stdout)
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
    audioDevice?: string | null,
    targetMbps = 16, cfg:Partial<AppConfig> = {}
  ): Promise<string[]> {
    const codec = cfg.pcEncoder === 'cpu' ? 'libx264' : (await this.detectBestEncoder()).codec

    const args: string[] = ['-n']
    // DirectShow can spend hundreds of milliseconds opening the default
    // device. Open it before GDI starts timestamping frames, and avoid a
    // second rate probe on the known desktop capture format.
    if (audioDevice) {
      args.push(
        '-probesize', '32', '-analyzeduration', '1',
        '-f', 'dshow', '-audio_buffer_size', '40', '-rtbufsize', '16M',
        '-i', `audio=${audioDevice}`
      )
    }
    args.push(
      '-probesize', '32', '-fpsprobesize', '0',
      '-f', 'gdigrab', '-framerate', String(fps),
      '-draw_mouse', drawMouse ? '1' : '0', '-i', 'desktop'
    )

    if (cfg.playbackTrack) {
      args.push('-probesize','32','-analyzeduration','1',
        '-f','s16le','-ar','48000','-ac','2','-i','OMNI_PLAYBACK')
    }
    args.push('-map',audioDevice?'1:v:0':'0:v:0')
    if(audioDevice)args.push('-map','0:a:0')
    if(cfg.playbackTrack)args.push('-map',audioDevice?'2:a:0':'1:a:0')
    args.push('-c:v', codec)
    const rate = Math.max(2, Math.min(80, Math.round(targetMbps) || 16))
    const limits = ['-b:v', rate + 'M', '-maxrate', Math.ceil(rate * 1.4) + 'M', '-bufsize', (rate * 2) + 'M']

    if (codec === 'h264_amf') {
      args.push('-quality', 'balanced', '-rc', 'vbr_peak', ...limits, '-g', String(fps))
    } else if (codec === 'h264_nvenc') {
      args.push('-preset', 'p2', '-tune', 'll', ...limits, '-g', String(fps))
    } else if (codec === 'h264_qsv') {
      args.push('-preset', 'veryfast', ...limits, '-g', String(fps))
    } else if (codec === 'h264_mf') {
      args.push('-rate_control', 'cbr', ...limits, '-g', String(fps))
    } else if (codec === 'libx264') {
      args.push('-preset', 'veryfast', ...limits, '-g', String(fps))
    }

    args.push('-pix_fmt', 'yuv420p')

    const tracks=[...(audioDevice?['Microphone']:[]),...(cfg.playbackTrack?['Windows playback']:[])]
    tracks.forEach((title,i)=>{
      args.push('-metadata:s:a:'+i,'title='+title,'-metadata:s:a:'+i,'handler_name='+title)
      const filter=soundFilters(cfg,title==='Microphone')
      if(filter)args.push('-filter:a:'+i,filter)
    })
    if (tracks.length) {
      args.push('-c:a', 'aac', '-b:a', '128k')
    }

    if (outputFile.toLowerCase().endsWith('.mp4')) {
      args.push('-movflags', '+frag_keyframe+empty_moov+default_base_moof')
    }

    args.push(outputFile)
    return args
  }
}

