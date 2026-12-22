import React, { useState } from 'react'
import { ChevronDown, Plus } from 'lucide-react'
import type { AppConfig } from '../types'

type Profile = NonNullable<AppConfig['cameraProfiles']>[number]
type Options = [string | number, string][]
interface Props {
  config: AppConfig
  update: (change: Partial<AppConfig>) => Promise<void>
  sizes: Options
  rates: Options
  bitrates: Options
  notify: (message: string) => void
}

const builtins: Profile[] = [
  {name:'Meetings',size:'1280x720',fps:30,mbps:8},
  {name:'Studio',size:'1920x1080',fps:30,mbps:24},
  {name:'Wide detail',size:'1536x864',fps:30,mbps:32},
  {name:'High motion',size:'1920x1080',fps:60,mbps:32},
]

export function CameraProfiles({config, update, sizes, rates, bitrates, notify}: Props) {
  const saved = config.cameraProfiles ?? []
  const profiles = [...builtins,...saved]
  const [open,setOpen] = useState('')
  const [draft,setDraft] = useState<Profile>()
  const [original,setOriginal] = useState('')
  const [confirm,setConfirm] = useState(false)
  const current = {name:'',size:config.defaultCameraSize || '1920x1080',fps:config.defaultCameraFps || 30,mbps:config.cameraMbps ?? 16}
  const matches = (p:Profile) => p.size===current.size && p.fps===current.fps && p.mbps===current.mbps
  const describe = (p:Profile) => [p.size.replace('x','×'),p.size==='1600x1200'||p.size==='640x480'?'4:3':'16:9',p.fps+' fps',p.mbps+' Mbps'].join(' · ')
  const edit = (p:Profile) => {setOpen('');setOriginal(p.name);setDraft(p)}
  const name = draft?.name.trim() ?? ''
  const duplicate = profiles.some(p=>p.name!==original && p.name.toLowerCase()===name.toLowerCase())
  async function save() {
    if (!draft || !name || duplicate) return
    const next = {...draft,name}
    await update({cameraProfiles:original?saved.map(p=>p.name===original?next:p):[...saved,next]})
    setDraft(undefined)
    setOpen(name)
  }
  async function apply(p:Profile) {
    const reset = p.size!==current.size || p.fps!==current.fps
    await update({defaultCameraSize:p.size,defaultCameraFps:p.fps,cameraMbps:p.mbps,...(reset?{cameraManual:null}:{})})
    notify(p.name+' selected for the next camera stream.')
  }
  const field = (key:'size'|'fps'|'mbps', label:string, options:Options) => draft && (
    <label className="settings-row">{label}
      <select className="sel" value={draft[key]} onChange={e=>setDraft({...draft,[key]:key==='size'?e.target.value:Number(e.target.value)})}>
        {options.map(([id,text])=><option value={id} key={id}>{text}</option>)}
      </select>
    </label>
  )
  return <>
    <header className="setting-intro">
      {!draft && <button className="btn primary profile-new" onClick={()=>{setConfirm(false);edit(current)}}><Plus size={16}/>New profile</button>}
      <h2>Profiles</h2><p>Phone camera target · {describe(current)}</p></header>
    {draft ? <form className="settings-flat-list" onSubmit={e=>{e.preventDefault();void save()}}>
      <label className="settings-row">Profile name<input className="sel" autoFocus required maxLength={40} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
      {duplicate && <p role="alert">Choose a different name.</p>}
      {field('size','Resolution',sizes)}
      {field('fps','Frame rate',rates)}
      {field('mbps','Bitrate',bitrates)}
      <div className="profile-actions"><button type="button" className="btn" onClick={()=>setDraft(undefined)}>Cancel</button>
        <button className="btn primary" disabled={!name||duplicate}>Save profile</button></div>
    </form> : <>
      <div className="profile-list">
        {profiles.map((p,i)=><section className="settings-flat-list" key={p.name}>
          <button className="profile-summary" aria-expanded={open===p.name} onClick={()=>{setOpen(open===p.name?'':p.name);setConfirm(false)}}>
            <span>{p.name}<small>{describe(p)}</small></span>
            {matches(p)&&<strong>Current</strong>}<ChevronDown size={17}/>
          </button>
          {open===p.name && <>
            <p className="setting-hint">{p.size==='1536x864'?'Centre crop from 1600×1200. ':''}Actual output depends on the phone. Changing size or fps resets manual camera controls.</p>
            <div className="profile-actions">
              {i>=builtins.length && <>
                <button className="btn" onClick={async()=>{
                  if(!confirm) return setConfirm(true)
                  await update({cameraProfiles:saved.filter(item=>item.name!==p.name)})
                  setOpen('');setConfirm(false)
                }}>{confirm?'Confirm removal':'Remove'}</button>
                <button className="btn" onClick={()=>{setConfirm(false);edit(p)}}>Edit</button>
              </>}
              <button className="btn primary" disabled={matches(p)} onClick={()=>apply(p)}>Apply profile</button>
            </div>
          </>}
        </section>)}
      </div>
    </>}
  </>
}
