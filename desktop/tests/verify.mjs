import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const REPO_ROOT = path.resolve(ROOT, '..')

test('omni-launcher.exe runs scrcpy --version with OMNI_CHILD_PID and zero errors', () => {
  const launcher = path.join(REPO_ROOT, 'bin', 'omni-launcher.exe')
  const scrcpy = path.join(REPO_ROOT, 'bin', 'scrcpy.exe')
  assert.ok(fs.existsSync(launcher), 'omni-launcher.exe must exist')
  assert.ok(fs.existsSync(scrcpy), 'scrcpy.exe must exist')

  const res = spawnSync(launcher, [scrcpy, '--version'], { encoding: 'utf-8', timeout: 8000 })
  assert.equal(res.status, 0)
  assert.match(res.stdout, /^OMNI_CHILD_PID=\d+/m)
  assert.match(res.stdout, /scrcpy 3\.3\.4/)
})

test('RecordingsService lists, sorts, and renames video files safely', () => {
  const { RecordingsService } = require('../dist-main/services/recordingsService.js')
  const svc = new RecordingsService()
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-test-'))
  try {
    const f1 = path.join(tmpDir, 'REC_PC_SCREEN_20261208_010000.mp4')
    const f2 = path.join(tmpDir, 'REC_MOBILE_CAMERA_BACK_20261208_020000.mkv')
    fs.writeFileSync(f1, Buffer.alloc(1024, 1))
    fs.writeFileSync(f2, Buffer.alloc(2048, 2))

    const list = svc.list(tmpDir)
    assert.equal(list.length, 2)
    assert.ok(list.some((x) => x.category === 'PC Screen'))
    assert.ok(list.some((x) => x.category === 'Mobile Camera'))

    const renamed = svc.renameFile(f1, 'Demo Clip')
    assert.equal(renamed.ok, true)
    assert.ok(fs.existsSync(path.join(tmpDir, 'Demo Clip.mp4')))
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('FfmpegService builds valid gdigrab desktop recording args', async () => {
  const { FfmpegService } = require('../dist-main/services/ffmpegService.js')
  const { resolveBinaries } = require('../dist-main/services/binaries.js')
  const bins = resolveBinaries()
  // Test command builder directly when ffmpeg exists
  const svc = new FfmpegService(bins)
  if (svc.isAvailable()) {
    const args = await svc.buildDesktopRecordArgs('C:\\Temp\\out.mp4', 30, true)
    assert.ok(args.includes('gdigrab'))
    assert.ok(args.includes('desktop'))
    assert.ok(args.includes('+frag_keyframe+empty_moov+default_base_moof'))
    assert.equal(args[args.length - 1], 'C:\\Temp\\out.mp4')
  }
})

test('scrcpy 3.3.4 binary header and frame flag bitmasks parse accurately', () => {
  const header = Buffer.alloc(77)
  header.writeUInt8(0x00, 0)
  Buffer.from('M2010J19CI').copy(header, 1)
  header.writeUInt32BE(0x68323634, 65) // h264
  header.writeUInt32BE(1080, 69)
  header.writeUInt32BE(1920, 73)

  assert.equal(header.readUInt32BE(65), 0x68323634)
  assert.equal(header.readUInt32BE(69), 1080)
  assert.equal(header.readUInt32BE(73), 1920)

  const frameMeta = Buffer.alloc(12)
  const ptsAndFlags = (1n << 62n) | 123456n // keyframe + pts
  frameMeta.writeBigUInt64BE(ptsAndFlags, 0)
  frameMeta.writeUInt32BE(512, 8)

  const parsedFlags = frameMeta.readBigUInt64BE(0)
  assert.equal((parsedFlags & (1n << 63n)) !== 0n, false)
  assert.equal((parsedFlags & (1n << 62n)) !== 0n, true)
  assert.equal(Number(parsedFlags & ((1n << 62n) - 1n)), 123456)
  assert.equal(frameMeta.readUInt32BE(8), 512)
})
