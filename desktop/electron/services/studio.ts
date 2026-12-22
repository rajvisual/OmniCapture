import fs from 'fs'
function nativeFile(bin:string,file:string){
  const packaged=path.join(bin,file)
  return fs.existsSync(packaged)?packaged:path.resolve(__dirname,'../../native/studio',file)
}
import path from 'path'
import {spawn, ChildProcess} from 'child_process'
import {createServer} from 'net'
import {randomUUID} from 'crypto'
import {AppConfig} from '../types'
import {ResolvedBinaries,runQuiet} from './binaries'

export const clamp=(n:number|undefined,max:number,min=0)=>Math.max(min,Math.min(max,Number(n)||0))
export function imageFilters(cfg:Partial<AppConfig>){
  const d=clamp(cfg.smoothing,5), s=clamp(cfg.sharpness,5), c=clamp(cfg.contrast,30,-30)
  return [d && 'hqdn3d='+d+':'+d+':'+d+':'+d,c && 'eq=contrast='+(1+c/100),
    s && 'unsharp=5:5:'+(s*.24)+':5:5:0'].filter(Boolean).join(',')
}
export function soundFilters(cfg:Partial<AppConfig>,mic:boolean){
  const ms=Math.round(clamp(cfg.syncMs,1000,-1000))
  return [mic && cfg.suppressNoise && 'afftdn=nr=12:nf=-45:tn=1',
    ms>0 && 'adelay='+ms+':all=1',ms<0 && 'atrim=start='+(-ms/1000)+',asetpts=PTS-STARTPTS'].filter(Boolean).join(',')
}

export async function cameraCommand(bins:ResolvedBinaries,device:string,front:boolean){
  const adb=(...args:string[])=>runQuiet(bins.adbPath,['-s',device,...args])
  const base='/data/local/tmp/omni-base9.jar', helper='/data/local/tmp/omni-camera9.jar'
  for(const [file,dst] of [[bins.scrcpyServerPath,base],[nativeFile(bins.binDir,'omni-camera.jar'),helper]]){
    // Publish only complete files. A scan must never truncate a running camera's classes.
    const tmp=dst+'.'+randomUUID()
    const r=await adb('push',file,tmp)
    if(!r.code && (await adb('shell','mv',tmp,dst)).code)throw Error('Cannot stage Android camera helper.')
    if(r.code)throw Error('Camera helper unavailable. Check USB debugging.')
  }
  return ['CLASSPATH='+helper+':'+base,'app_process','/','OmniCamera',front?'front':'back']
}
export async function cameraProfile(bins:ResolvedBinaries,device:string,front:boolean){
  const cmd=await cameraCommand(bins,device,front)
  const result=await runQuiet(bins.adbPath,['-s',device,'shell',...cmd])
  const data=result.stdout.split(/\r?\n/).find(x=>x.startsWith('OMNI_CAPS '))
  if(!data)throw Error('Camera2 controls unavailable on this phone. Use automatic mode.')
  return JSON.parse(data.slice(10))
}

// FFmpeg keeps stdin for graceful stop. An ephemeral local pipe carries only playback PCM.
export async function startDesktop(exe:string,args:string[],bin:string,warn:(s:string)=>void){
  const start=()=>spawn(exe,args,{windowsHide:true,stdio:['pipe','pipe','pipe']})
  const idx=args.indexOf('OMNI_PLAYBACK')
  if(idx<0)return start()
  const name='\\\\.\\pipe\\OmniCapture-'+randomUUID()
  args[idx]=name
  let helper:ChildProcess|undefined
  const server=createServer(socket=>{
    server.close()
    const audio=spawn(nativeFile(bin,'omni-loopback.exe'),[],{windowsHide:true,stdio:['ignore','pipe','pipe']})
    helper=audio
    audio.stderr.on('data',b=>warn('Windows playback unavailable. '+String(b)))
    audio.on('error',()=>{warn('Windows playback helper failed.');socket.destroy()})
    audio.stdout.pipe(socket)
    audio.on('exit',code=>{if(code && !socket.destroyed)warn('Windows playback stopped. Check the default output device.')})
    socket.on('error',()=>socket.destroy())
    socket.once('close',()=>audio.kill())
  })
  server.maxConnections=1
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(name,resolve)})
  const proc=start()
  proc.once('close',()=>{if(server.listening)server.close();helper?.kill()})
  return proc
}

