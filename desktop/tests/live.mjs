import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { LiveMux } = require('../dist-main/services/liveMux.js')
const { ScrcpyStreamService } = require('../dist-main/services/scrcpyStreamService.js')
const { ProcessManager } = require('../dist-main/services/processManager.js')

function run(cmd, args, input) {
  const result = spawnSync(cmd, args, { input, windowsHide: true, timeout: 15000, maxBuffer: 8 << 20 })
  assert.equal(result.status, 0, String(result.stderr))
  assert.equal(String(result.stderr), '')
  return result.stdout
}

function fixture() {
  const raw = run('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=160x120:r=30:d=4',
    '-c:v', 'libx264', '-g', '30', '-bf', '0', '-x264-params', 'aud=1:scenecut=0',
    '-f', 'h264', '-'])
  const indices = [...raw.toString('latin1').matchAll(/\x00\x00\x00\x01\x09/g)].map(m => m.index)
  assert.equal(indices.length, 120)
  const frames = indices.map((i, j) => raw.subarray(i, indices[j+1] ?? raw.length))
  const config = frames[0].subarray(6, frames[0].indexOf(Buffer.from([0,0,1,6])))
  assert.ok(config.length)
  return { frames, config }
}

const haveTools = ['ffmpeg', 'ffprobe'].every(exe => spawnSync(exe, ['-version'], { windowsHide: true }).status === 0)
test('paired VFR streams use source PTS, skip stale GOPs, exclude pause and decode through resume', { skip: !haveTools }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-pts-'))
  try {
    const { frames, config } = fixture()
    for (const format of ['mp4', 'mkv']) {
      const durations = []
      for (const fps of [15, 30]) {
        let time = 0
        const bytes = []
        const audio = fps === 15
        const mux = new LiveMux(b => bytes.push(b), audio, () => time)
        mux.video({ isConfig: true, data: config })
        if (audio) {
          mux.audio(Buffer.from([0x11, 0x90]), true, 0)
          mux.audio(Buffer.from([0x21, 0x10, 0x04, 0x60, 0x8c, 0x1c]), false, 0)
        }
        for (let i = 0; i < 4 * fps; i++) {
          if (i === fps + 6) {
            mux.pause()
            time += 3000
            mux.video({ data: frames[0], timestampUs: 0 })
            mux.resume()
          }
          // Begin several deltas before the first independently decodable IDR.
          const j = (i + 26) % frames.length
          mux.video({ data: frames[j], isKeyFrame: i === 0 || j % 30 === 0, timestampUs: 5000000 + Math.round(time * 1000) })
          time += 1000 / fps
        }
        const stats = mux.finish()
        assert.equal(stats.durationMs, 4000)
        assert.ok(stats.skippedBeforeIdr > 4)
        const out = path.join(dir, fps + '.' + format)
        run('ffmpeg', ['-v','error','-copyts','-f','flv','-i','pipe:0','-map','0:v:0','-map','0:a?','-c','copy',out], Buffer.concat(bytes))
        run('ffmpeg', ['-v','error','-xerror','-i',out,'-map','0:v:0','-f','null','-'])
        const meta = JSON.parse(run('ffprobe', ['-v','error','-show_format','-show_streams','-show_packets','-of','json',out]))
        assert.equal(meta.streams.some(s => s.codec_name === 'aac'), audio)
        const video = meta.packets.filter(p => p.codec_type === 'video')
        assert.equal(video.length, stats.frames)
        assert.match(video[0].flags, /K/)
        assert.equal(Number(video[0].pts_time), 0)
        for (let i = 1; i < video.length; i++) assert.ok(+video[i].pts_time > +video[i-1].pts_time)
        durations.push(Number(meta.format.duration))
      }
      console.log(format, 'elapsed 4s, paired file durations', durations)
      for (const d of durations) assert.ok(Math.abs(d-4) < 0.12)
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('recorder rejects a connecting stream and never seeds recording with preview IDR', { skip: !haveTools }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-live-'))
  try {
    const { frames, config } = fixture()
    const service = new ScrcpyStreamService({ ffmpegPath: 'ffmpeg' }, {}, () => {}, () => {})
    const stream = { kind: 'camera', deviceId: 'fake', recorders: [] }
    service.streams.set('id', stream)
    const outputPath = path.join(dir, 'camera.mp4')
    const start = () => service.startStreamRecording('camera', 'fake', { outputPath, format: 'mp4' })
    assert.equal(start().ok, false)
    stream.configPacket = { isConfig: true, data: config }
    stream.lastKeyPacket = { data: frames[0], timestampUs: 0 }
    const rec = start()
    assert.equal(rec.ok, true)
    const mux = stream.recorders[0].mux
    for (let i = 21; i < 60; i++) mux.video({ data: frames[i], timestampUs: i * 10000 })
    await rec.stop()
    assert.equal(rec.proc.exitCode, 0)
    assert.equal(stream.recorders.length, 0)
    const count = run('ffprobe', ['-v','error','-count_frames','-select_streams','v','-show_entries','stream=nb_read_frames','-of','csv=p=0', outputPath])
    assert.equal(Number(count), 30)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('muted standalone display recording disables scrcpy default audio', () => {
  const pm = new ProcessManager({}, {}, {}, () => {}, () => {})
  const args = pm.buildScrcpyArgs('record_screen', { recordFile: 'test.mp4', audioSource: 'none' })
  assert.ok(args.includes('--no-audio'))
  assert.equal(pm.liveScreenAudio({ audioSource: 'playback' }, {}, '32'), 'output')
  assert.equal(pm.liveScreenAudio({ audioSource: 'playback' }, {}, '33'), 'playback')
  assert.equal(pm.liveScreenAudio({ audioSource: 'none' }, {}, '33'), undefined)
})

test('Library export keeps source files intact and checks the saved media', { skip: !haveTools }, async () => {
  const { mergePair, probeRecording, verifyRecording } = require('../dist-main/services/mediaInfo.js')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-export-'))
  try {
    const display = path.join(dir, 'REC_PC_SCREEN_20261219_211525.mp4')
    const camera = path.join(dir, 'REC_MOBILE_CAMERA_20261219_211525.mp4')
    run('ffmpeg', ['-v','error','-f','lavfi','-i','testsrc2=s=160x120:r=30:d=1',
      '-f','lavfi','-i','anullsrc=d=1','-c:v','libx264','-c:a','aac',display])
    fs.copyFileSync(display, camera)
    const before = fs.readFileSync(display)
    const result = await mergePair(display, camera, dir, 'ffmpeg')
    assert.equal(result.ok, true)
    assert.deepEqual(fs.readFileSync(display), before)
    assert.deepEqual(fs.readFileSync(camera), before)
    const output = path.join(dir, fs.readdirSync(dir).find(f => f.startsWith('MERGED_')))
    const props = await probeRecording(output, null)
    assert.equal(props.width, 1920)
    assert.equal(props.height, 720)
    assert.deepEqual(props.audio, ['aac', 'aac'])
    assert.match(await verifyRecording(output, 'ffmpeg'), /without errors/)
    assert.equal((await mergePair(camera, display, dir, 'ffmpeg')).ok, false)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('phone audio missing does not discard video, and source time survives bursty arrivals', { skip: !haveTools }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-vfr-'))
  try {
    const { frames, config } = fixture()
    let now = 0
    const chunks = []
    const mux = new LiveMux(b => chunks.push(b), true, () => now)
    mux.video({ isConfig: true, data: config })
    for (let i = 0; i < frames.length; i++) {
      now = i < 30 ? Math.floor(i / 3) * 100 : Math.max(3000, Math.floor(i / 3) * 100)
      mux.video({ data: frames[i], timestampUs: Math.round(i * 1000000 / 30) })
    }
    now = 4000
    mux.finish()
    const out = path.join(dir, 'silent.mp4')
    run('ffmpeg', ['-v','error','-copyts','-f','flv','-i','pipe:0','-map','0:v:0','-map','0:a?','-c','copy',out], Buffer.concat(chunks))
    const props = JSON.parse(run('ffprobe', ['-v','error','-show_packets','-show_streams','-of','json',out]))
    assert.equal(props.streams.length, 1)
    assert.equal(props.packets.length, 120)
    for (let j = 1; j < props.packets.length; j++) {
      const delta = Number(props.packets[j].pts_time) - Number(props.packets[j - 1].pts_time)
      assert.ok(delta > 0.031 && delta < 0.036, "Delivery stalls must preserve source intervals")
    }
    assert.ok(Math.abs(Number(props.packets[1].pts_time) - 0.033) < 0.002)
    assert.ok(Math.abs(Number(props.streams[0].duration) - 4) < 0.04)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('dual capture waits for both audio sources before sharing one start time', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-ready-'))
  try {
    const connected = { status: 'DEVICE CONNECTED', deviceId: 'test', properties: { sdkVersion: '31' } }
    const pm = new ProcessManager({}, { preflightCheck: async () => connected },
      { isAvailable: () => true }, () => {}, () => {})
    const started = []
    let ready
    const gate = new Promise(resolve => { ready = resolve })
    pm.setStreamService({
      hasActiveStream: () => true,
      async prepareAudio(kind, id, source) {
        if (kind === 'camera') await gate
        return { source }
      },
      startStreamRecording(kind, id, opts) {
        started.push({ kind, source: opts.audio.source, startMs: opts.startMs })
        return { ok: false, message: 'Test stops before launching FFmpeg' }
      },
    })
    const pending = pm.launchRecordPhoneDual({ audioSource: 'playback' }, {
      recordingsDir: dir, defaultCameraFacing: 'back', defaultFormat: 'mp4', captureMicInCamera: true,
    })
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(started.length, 0)
    ready()
    await pending
    assert.deepEqual(started.map(s => s.source), ['output', 'mic'])
    assert.ok(Number.isFinite(started[0].startMs))
    assert.equal(started[0].startMs, started[1].startMs)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('DirectShow follows the default capture endpoint even when microphone names match', () => {
  const { chooseMicrophone } = require('../dist-main/services/ffmpegService.js')
  const listing = '"A" (video)\n"B" (audio)\nAlternative name "wave_{aaaa}"\n"B" (audio)\nAlternative name "wave_{BBBB}"'
  assert.equal(chooseMicrophone(listing, '{0.0.1.00000000}.{bbbb}'), 'wave_{BBBB}')
  assert.equal(chooseMicrophone(listing, '{0.0.1.00000000}.{cccc}'), null)
  assert.equal(chooseMicrophone(listing, ''), null)
  assert.equal(chooseMicrophone('"Mic" (audio)', ''), 'Mic')
})

test('virtual webcam reuses only current stream headers and waits for a fresh key after toggles and overload', () => {
  const { VirtualCamService } = require('../dist-main/services/virtualCamService.js')
  const svc = new VirtualCamService({ vcamFeederExists: true, ffmpegPath: 'fixture' })
  const writes = []
  const input = { writable: true, writableLength: 0, write: b => writes.push(b[0]), end() {} }
  svc.ensureFeederRunning = () => { svc.feederProc = { killed: true } }
  svc.startDecoder = () => { svc.ffProc = { stdin: input, kill() {} } }
  const status = (id, state) => svc.handleStatus({ kind: 'camera', status: state, streamId: id })
  const send = (streamId, marker, config = false, key = false) => svc.handlePacket({
    streamId, kind: 'camera', isConfig: config, isKeyFrame: key, data: Uint8Array.of(marker),
  })
  try {
    status('a','live')
    send('a',1,true)
    send('a',2,false,true)
    svc.setEnabled(true)
    send('a',3)
    send('a',4,false,true)
    send('a',5)
    svc.setEnabled(false)
    svc.setEnabled(true)
    send('a',6)
    send('a',7,false,true)
    input.writableLength = 600000
    send('a',8)
    input.writableLength = 0
    send('a',9)
    send('a',10,false,true)
    assert.deepEqual(writes,[1,4,5,1,7,1,10])
    status('a','stopped')
    status('b','live')
    send('a',11,true)
    send('b',12,false,true)
    send('b',13,true)
    send('b',14,false,true)
    assert.deepEqual(writes,[1,4,5,1,7,1,10,13,14])
  } finally { svc.dispose() }
})

test('PC recording opens the microphone before GDI and scopes input options correctly', async () => {
  const { FfmpegService } = require('../dist-main/services/ffmpegService.js')
  const svc = new FfmpegService({})
  const args = await svc.buildDesktopRecordArgs('clip.mp4', 30, true, 'USB Mic')
  const audio = args.indexOf('audio=USB Mic')
  const display = args.indexOf('desktop')
  assert.ok(audio > args.indexOf('dshow') && audio < args.indexOf('gdigrab'))
  assert.ok(args.indexOf('-audio_buffer_size') > 0 && args.indexOf('-audio_buffer_size') < audio)
  assert.ok(args.indexOf('-fpsprobesize') > audio && args.indexOf('-fpsprobesize') < display)
  assert.ok(args.indexOf('aac') > display)
  const silent = await svc.buildDesktopRecordArgs('clip.mkv', 60, false)
  assert.ok(!silent.includes('dshow') && !silent.includes('aac'))
  assert.equal(silent[silent.indexOf('-framerate') + 1], '60')
})

test('Library moves and copies refuse collisions and preserve original when trash fails', async () => {
  const { RecordingsService } = require('../dist-main/services/recordingsService.js')
  const svc = new RecordingsService()
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'omni-files-'))
  try {
    const source = path.join(dir,'sample.mp4')
    const folder = path.join(dir,'archive')
    const target = path.join(folder,'sample.mp4')
    fs.mkdirSync(folder)
    fs.writeFileSync(source,'first')
    await svc.transfer(source,folder,false)
    fs.writeFileSync(source,'second')
    await assert.rejects(svc.transfer(source,folder,true), {code:'EEXIST'})
    assert.equal(fs.readFileSync(target,'utf8'),'first')
    assert.equal((await svc.deleteFile(source)).ok,false)
    assert.equal(fs.readFileSync(source,'utf8'),'second')
    fs.unlinkSync(target)
    await svc.transfer(source,folder,true)
    assert.equal(fs.existsSync(source),false)
    assert.equal(fs.readFileSync(target,'utf8'),'second')
  } finally { fs.rmSync(dir,{recursive:true,force:true}) }
})

test('PC bitrate reaches each encoder without changing selected FPS', async () => {
  const { FfmpegService } = require('../dist-main/services/ffmpegService.js')
  for(const codec of ['h264_mf','h264_qsv','h264_nvenc','h264_amf','libx264']){
    const svc=new FfmpegService({})
    svc.detectBestEncoder=async()=>({codec})
    const args=await svc.buildDesktopRecordArgs('out.mp4',24,true,null,32)
    assert.equal(args[args.indexOf('-b:v')+1],'32M')
    assert.equal(args[args.indexOf('-framerate')+1],'24')
  }
})

test('studio filters are opt-in and audio timing is bounded in both directions',()=>{
  const {imageFilters,soundFilters}=require('../dist-main/services/studio.js')
  assert.equal(imageFilters({}),'')
  assert.equal(soundFilters({},true),'')
  assert.equal(soundFilters({suppressNoise:true},false),'')
  assert.match(soundFilters({suppressNoise:true,syncMs:2000},true),/^afftdn=.*adelay=1000:all=1$/)
  assert.equal(soundFilters({syncMs:-160},false),'atrim=start=0.16,asetpts=PTS-STARTPTS')
  assert.equal(imageFilters({smoothing:2,sharpness:1,contrast:10}),'hqdn3d=2:2:2:2,eq=contrast=1.1,unsharp=5:5:0.24:5:5:0')
})
test('PC audio maps desktop, mic and playback to distinct streams',async()=>{
  const {FfmpegService}=require('../dist-main/services/ffmpegService.js')
  const svc=new FfmpegService({})
  svc.detectBestEncoder=async()=>({codec:'libx264'})
  for(const mic of [null,'test']) for(const playbackTrack of [false,true]){
    const a=await svc.buildDesktopRecordArgs('out.mp4',30,true,mic,16,{playbackTrack,suppressNoise:true})
    const maps=a.flatMap((k,i)=>k==='-map'?[a[i+1]]:[])
    assert.deepEqual(maps,[mic?'1:v:0':'0:v:0',...(mic?['0:a:0']:[]),...(playbackTrack?[mic?'2:a:0':'1:a:0']:[])])
    assert.equal(a.includes('OMNI_PLAYBACK'),playbackTrack)
    assert.equal(a.some(x=>x.startsWith('afftdn=')),!!mic)
  }
})

test('CPU override applies only to the requested desktop recording', async () => {
  const { FfmpegService } = require('../dist-main/services/ffmpegService.js')
  const svc = new FfmpegService({})
  svc.detectBestEncoder = async () => ({ codec: 'h264_amf' })
  for (const [pcEncoder, expected] of [['cpu','libx264'],['auto','h264_amf'],[undefined,'h264_amf']]) {
    const args = await svc.buildDesktopRecordArgs('sample.mp4',30,true,null,16,{pcEncoder})
    assert.equal(args[args.indexOf('-c:v') + 1], expected)
  }
})
