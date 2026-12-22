import React,{useState} from 'react'
import type {AppConfig, CameraCaps} from '../types'

type Props={config:AppConfig; update:(p:Partial<AppConfig>)=>Promise<void>}
function Slider({label,value,min,max,step=1,change,unit=''}:{label:string;value:number;min:number;max:number;step?:number;change:(value:number)=>void;unit?:string}){
  return <label className="studio-slider"><span>{label}</span>
    <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={e=>change(+e.target.value)}/>
    <output>{Number(value.toFixed(2))}{unit}</output></label>
}
const names=['Off','Auto','Incandescent','Fluorescent','Warm fluorescent','Daylight','Cloudy','Twilight','Shade']

export function LensTools({config:c,update,id}:{id?:string|null}&Props){
  const [caps,setCaps]=useState<CameraCaps>()
  const [message,setMessage]=useState('')
  const [pending,setPending]=useState(false)
  const lens=c.defaultCameraFacing
  const current=c.cameraManual?.device===id && c.cameraManual?.lens===lens?c.cameraManual:null
  const [focus,setFocus]=useState(current?.focus??-1)
  const [iso,setIso]=useState(current?.iso??0)
  const [exp,setExp]=useState(current?.exposure??10)
  const [wb,setWb]=useState(current?.wb??1)
  const [fx,setFx]=useState({sharpness:c.sharpness??0,smoothing:c.smoothing??0,contrast:c.contrast??0})
  const fps=c.defaultCameraFps||30
  const size=c.defaultCameraSize||'1920x1080'
  const minExp=Math.ceil((caps?.expMin??0.1)*10)/10
  const maxExp=Math.floor(Math.min(caps?.expMax??100,1000/fps)*10)/10
  const native=caps?.sizes.some(s=>s.size===size && s.fps>=fps)&&caps.rates.includes(fps)
  async function scan(apply:boolean){
    setPending(true)
    try{
      const result=await window.omniApi.cameraProfile(lens==='front')
      if(result.device!==id)throw Error('Phone changed. Reconnect and try again.')
      const data=result.caps
      setCaps(data)
      const modes=['1920x1080','1280x720','640x480']
      const match=[30,24,15].flatMap(rate=>modes.map(size=>({size,rate}))).find(m=>data.rates.includes(m.rate)&&data.sizes.some(s=>s.size===m.size&&s.fps>=m.rate))
      if(!apply){setMessage('Lens scanned. Choose controls below and apply.');return}
      if(!match)throw Error('No compatible preset found. Current settings kept.')
      const mbps=match.size==='1920x1080'?24:12
      await update({defaultCameraFps:match.rate,defaultCameraSize:match.size,cameraMbps:mbps,cameraManual:null})
      setFocus(-1);setIso(0);setWb(1)
      setMessage('Applied '+match.size+' · '+match.rate+' fps · '+mbps+' Mbps · Auto lens')
    }catch(err){setMessage(String(err).replace(/^.*Error: /,''))}
    finally{setPending(false)}
  }
  return <>
    <div className="settings-flat-list">
      <div className="settings-row"><div><h3>Camera calibration</h3><p>Use the phone’s lens and encoder limits to set a 16:9 preset. Resets manual controls.</p></div>
        <button className="btn" disabled={!id||pending} onClick={()=>scan(true)}>{pending?'Scanning…':'Auto calibrate'}</button></div>
      <details className="studio-tools"><summary>Manual controls · {current?'On':'Auto'}</summary>
        <p>Focus is in diopters. Zero is infinity and higher values focus closer. Scan the selected lens first. Requires a compatible Android 12+ phone and a native resolution.</p>
        <div className="studio-actions"><button className="btn" disabled={!id||pending} onClick={()=>scan(false)}>Scan lens</button>
        <button className="btn" disabled={!c.cameraManual} onClick={()=>{update({cameraManual:null});setWb(1);setIso(0);setFocus(-1);setMessage('Automatic lens controls restored.')}}>Restore auto</button></div>
        {caps&&<>
          {caps.focus>0?<><label><input type="checkbox" checked={focus>=0} onChange={e=>setFocus(e.target.checked?0:-1)}/> Manual focus</label>
            {focus>=0&&<Slider label="Focus" min={0} max={caps.focus} value={focus} step={0.1} unit=" D" change={setFocus}/>}</>:<p>Fixed focus or manual focus unavailable.</p>}
          {caps.isoMin&&caps.isoMax&&maxExp>=minExp?<><label><input type="checkbox" checked={iso>0} onChange={e=>setIso(e.target.checked?caps.isoMin!:0)}/> Manual exposure</label>
            {iso>0&&<><Slider label="ISO" min={caps.isoMin} max={caps.isoMax} value={iso} step={1} change={setIso}/>
            <Slider label="Exposure" min={minExp} max={maxExp} value={Math.min(maxExp,Math.max(exp,minExp))} step={0.1} change={setExp} unit=" ms"/></>}</>:<p>Manual exposure unavailable.</p>}
          <label className="studio-actions">White balance<select className="sel" value={wb} onChange={e=>setWb(+e.target.value)}>{caps.wb.filter(v=>v>0&&names[v]).map(v=><option key={v} value={v}>{names[v]}</option>)}</select></label>
          {!native&&<p>Use Auto calibrate to choose a supported native mode first.</p>}
          <button className="btn primary" disabled={!native||!id||pending} onClick={async()=>{
            await update({cameraManual:focus<0&&!iso&&wb===1?null:{device:id!,lens,focus,iso,exposure:Math.min(maxExp,Math.max(exp,minExp)),wb}})
            setMessage('Lens settings saved for the next camera stream.')
          }}>Apply controls</button>
        </>}
      </details>
      {!id?<div className="setting-hint">Connect a phone to scan its lens.</div>:message&&<div role="status" className="setting-hint">{message}</div>}
      <details className="studio-tools"><summary>Image enhancement · {c.sharpness||c.smoothing||c.contrast?'On':'Off'}</summary>
        <p>Filters the camera recording and virtual webcam. Preview stays original. Processing can increase CPU usage and file size.</p>
        <Slider label="Sharpness" value={fx.sharpness} min={0} max={5} change={n=>setFx({...fx,sharpness:n})}/>
        <Slider label="Denoise" value={fx.smoothing} min={0} max={5} change={n=>setFx({...fx,smoothing:n})}/>
        <Slider label="Contrast" value={fx.contrast} min={-30} max={30} unit="%" change={n=>setFx({...fx,contrast:n})}/>
        <div className="studio-actions"><button className="btn primary" onClick={async()=>{await update(fx);setMessage('Image settings saved.')}}>Apply filters</button>
        <button className="btn" onClick={()=>{const off={sharpness:0,smoothing:0,contrast:0};setFx(off);update(off);setMessage('Filters off.')}}>Reset</button></div>
      </details>
    </div>
  </>
}

export function AudioTools({config:c,update}:Props){
  const [delay,setDelay]=useState(c.syncMs??0)
  return <div className="settings-flat-list">
    <label className="settings-row"><div><h3>Suppress microphone noise</h3><p>Reduce steady background noise on PC and phone camera mics.</p></div>
      <input className="sw" type="checkbox" checked={!!c.suppressNoise} onChange={e=>update({suppressNoise:e.target.checked})}/></label>
    <label className="settings-row"><div><h3>Record Windows playback</h3><p>Captures all apps on the default output. Enable the PC mic in Capture for two separate tracks. Players may play just one.</p></div>
      <input className="sw" type="checkbox" checked={!!c.playbackTrack} onChange={e=>update({playbackTrack:e.target.checked})}/></label>
    <details className="studio-tools"><summary>Audio timing · {c.syncMs||0} ms</summary>
      <p>Applies to new recordings. Positive values delay sound. Negative values trim audio from the start.</p>
      <Slider label="Offset" min={-1000} max={1000} step={10} value={delay} change={setDelay} unit=" ms"/>
      <div className="studio-actions"><button className="btn primary" onClick={()=>update({syncMs:delay})}>Apply offset</button>
      <button className="btn" onClick={()=>{setDelay(0);update({syncMs:0})}}>Reset</button></div>
    </details>
  </div>
}
