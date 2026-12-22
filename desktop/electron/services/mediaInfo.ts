import path from 'path'
import fs from 'fs'
import { runQuiet } from './binaries'

interface ProbeStream {
  codec_type: string
  codec_name: string
  width?: number
  height?: number
  avg_frame_rate?: string
  nb_frames?: string
  duration?: string
}

export async function probeRecording(file: string, ffmpeg: string | null) {
  const sibling = ffmpeg && path.join(path.dirname(ffmpeg), 'ffprobe.exe')
  const exe = sibling && fs.existsSync(sibling) ? sibling : 'ffprobe.exe'
  const res = await runQuiet(exe, ['-v', 'error', '-show_entries',
    'stream=codec_type,codec_name,width,height,avg_frame_rate,nb_frames,duration:format=duration,bit_rate',
    '-of', 'json', file], { timeout: 8000 })
  if (res.code !== 0) return null
  try {
    const meta = JSON.parse(res.stdout)
    const streams: ProbeStream[] = meta.streams
    const v = streams.find(s => s.codec_type === 'video')
    if (!v) return null
    const [a, b] = (v.avg_frame_rate || '0/1').split('/').map(Number)
    const duration = Number(meta.format.duration || v.duration)
    const rate = Number(v.nb_frames) / Number(v.duration) || a / b
    return {
      duration: Number.isFinite(duration) ? duration : 0,
      fps: Number.isFinite(rate) ? rate : 0,
      width: v.width, height: v.height, codec: v.codec_name,
      audio: streams.filter(s => s.codec_type === 'audio').map(s => s.codec_name),
      kbps: Math.round(Number(meta.format.bit_rate || 0) / 1000),
    }
  } catch {
    return null
  }
}

export async function verifyRecording(file: string, ffmpeg: string | null) {
  if (!ffmpeg) return 'FFmpeg is unavailable.'
  const result = await runQuiet(ffmpeg, ['-nostdin', '-v', 'error', '-xerror', '-i', file,
    '-map', '0:v:0', '-map', '0:a?', '-fps_mode', 'passthrough', '-enc_time_base:v', 'demux', '-f', 'null', '-'], { timeout: 120000 })
  if (result.code === 0 && !result.stderr) return 'Decoded video and available audio without errors.'
  return result.code === -1 ? 'Check unavailable or exceeded two minutes.' : 'Decode error detected. Keep the original file.'
}

// Keep the two originals and their audio tracks separate. The shorter video
// holds its last frame while the longer one finishes.
export async function mergePair(display: string, camera: string, dir: string, ffmpeg: string | null) {
  if (!ffmpeg) return { ok: false, message: 'FFmpeg is unavailable.' }
  const stamp = path.basename(display).match(/^REC_(?:MOBILE|PC)_SCREEN_(\d{8}_\d{6})\.(?:mp4|mkv)$/i)?.[1]
  const other = path.basename(camera).match(/^REC_MOBILE_CAMERA(?:_FRONT|_BACK)?_(\d{8}_\d{6})\.(?:mp4|mkv)$/i)?.[1]
  if (!stamp || stamp !== other) return { ok: false, message: 'Select a matching pair.' }
  const name = 'MERGED_' + stamp + '_' + Date.now() + '.mp4'
  const out = path.join(dir, name)
  const panel = (w: number) => 'scale=' + w + ':720:force_original_aspect_ratio=decrease:force_divisible_by=2,' +
    'pad=' + w + ':720:(ow-iw)/2:(oh-ih)/2,setsar=1'
  const filter = '[0:v:0]' + panel(1280) + '[left];[1:v:0]' + panel(640) + '[right];[left][right]hstack=inputs=2[v]'
  const result = await runQuiet(ffmpeg, [
    '-n', '-nostdin', '-v', 'error', '-i', display, '-i', camera, '-filter_complex', filter,
    '-map', '[v]', '-map', '0:a?', '-map', '1:a?', '-c:v', 'libx264', '-preset', 'veryfast',
    '-crf', '19', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', out,
  ], { timeout: 3600000 })
  return result.code === 0 ? { ok: true, message: 'Saved ' + name } :
    { ok: false, message: 'Export failed. Check disk space and FFmpeg. The original pair is unchanged.' }
}
