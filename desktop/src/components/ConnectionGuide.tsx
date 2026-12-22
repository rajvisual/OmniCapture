import React, {useLayoutEffect, useRef, useState} from 'react'
import {ArrowRight, CheckCircle2, CircleHelp, MonitorPlay, RefreshCw, Smartphone, Usb, X} from 'lucide-react'
import type {PreflightResult} from '../types'

interface Props {
  device:PreflightResult|null
  failed:boolean
  scanning:boolean
  scan:()=>Promise<void>
  close:()=>void
  tour:()=>void
  settings:(section:'Devices'|'Diagnostics')=>void
}

const pages=[
  {label:'Developer options',title:'Unlock developer options',text:'On your phone, open Settings → About phone. Tap Build number seven times. Enter your screen lock on the phone if asked.',tip:'Samsung · About phone → Software information → Build number.\nMIUI · My device → All specs → tap MIUI version seven times.'},
  {label:'USB debugging',title:'Turn on USB debugging',text:'In your phone’s Settings, search for Developer options. Open it, find USB debugging and turn it on.',tip:'On MIUI, look under More settings → Developer options. Turn USB debugging off again when you no longer need it.'},
  {label:'Connect your cable',title:'Plug the phone into this PC',text:'Use a USB cable that supports data. Unlock your phone and keep the screen on while you connect it.',tip:'If the phone only charges, try another data cable or a different USB port on the PC.'},
  {label:'Allow this PC',title:'Approve the connection',text:'Look for “Allow USB debugging?” on your phone. Only tap Allow if you recognise and trust the computer you just connected.',tip:'No prompt? Unlock the phone, reconnect the cable, then check the connection again.'},
]
export function ConnectionGuide({device,failed,scanning,scan,close,tour,settings}:Props){
  const dialog=useRef<HTMLDialogElement>(null)
  const status=failed?null:device?.status
  const connected=status==='DEVICE CONNECTED'
  const pending=status==='DEVICE UNAUTHORIZED'
  const offline=status==='DEVICE OFFLINE'
  const missing=status==='ADB NOT FOUND'
  const [step,setStep]=useState(pending?3:offline?2:0)
  const [view,setView]=useState<'steps'|'video'|'help'|'ready'>(connected?'ready':missing||failed?'help':'steps')
  const [videoError,setVideoError]=useState(false)
  const [checked,setChecked]=useState(false)
  const previous=useRef(status)
  useLayoutEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>el.close()
  },[])
  useLayoutEffect(()=>{
    if(previous.current===status)return
    previous.current=status
    setChecked(false)
    if(connected) setView('ready')
    else if(pending){setStep(3);setView('steps')}
    else if(offline||failed||missing||view==='ready') setView('help')
  },[status,view,connected,pending,offline,missing,failed])
  const state=failed?'Scan failed':connected?'Connected':pending?'Waiting for approval':offline?'Phone offline':
    missing?'Android tools unavailable':device?'No phone detected':'Checking connection…'
  const tip=failed?'The scan could not finish. Try again or open Diagnostics to check the Android tools.':
    missing?'OmniCapture could not find Android Debug Bridge (ADB). Open Diagnostics to check its installation.':
    pending?'Unlock your phone and approve the USB debugging request for this trusted PC.':
    offline?'The phone was detected but is not responding. Unlock it and reconnect the USB cable.':
    connected?'The phone is connected. If a preview is unavailable, close other apps using the phone camera and retry in Capture.':
    'Check that USB debugging is on. Try a data cable and another USB port. If Windows still cannot see the phone, check the manufacturer’s USB driver.'
  const page=pages[step]
  const check=async()=>{setChecked(false);await scan();setChecked(true)}
  return <dialog ref={dialog} className="connection" aria-modal="true" aria-labelledby="guide-title"
    onCancel={close} onKeyDown={e=>e.stopPropagation()}>
    <header><span className="guide-symbol"><Usb size={20}/></span>
      <h2 id="guide-title">Connect an Android phone</h2>
      <button className="guide-link" aria-label="Close connection guide" onClick={close}><X size={18}/></button>
    </header>
    <div className="guide-state">
      <span role="status"><i className={connected?'online':''}/>{scanning?'Checking connection…':state}
        {connected && !scanning && <small>{device?.properties.model || 'Android'} · {device?.isWireless?'Wi-Fi':'USB'}</small>}
      </span>
      <button className="btn" disabled={scanning} onClick={check}><RefreshCw size={14}/>Check again</button>
    </div>
    <div className="guide-layout">
      <nav aria-label="Setup steps">
        {pages.map((p,i)=><button key={p.label} aria-current={view==='steps'&&step===i?'step':undefined}
          onClick={()=>{setStep(i);setView('steps');setChecked(false)}}><b>{i+1}</b>{p.label}</button>)}
        <hr/>
        <button aria-current={view==='video'||undefined} onClick={()=>setView('video')}><MonitorPlay size={16}/>Watch video</button>
        <button aria-current={view==='help'||undefined} onClick={()=>setView('help')}><CircleHelp size={16}/>Troubleshoot</button>
      </nav>
      <section className="guide-content" aria-live="polite">
        {view==='steps' && <>
          <small>Step {step+1} of {pages.length}</small>
          <h3>{page.title}</h3><p>{page.text}</p>
          <aside>{checked && !connected?tip:page.tip}</aside>
        </>}
        {view==='ready' && <>
          <CheckCircle2 size={34} className="guide-success"/>
          <h3>Your phone is connected</h3>
          <p>In Capture, choose Phone and select the screen, camera or both. Wait for a live preview before starting your recording.</p>
          <aside>For video calls, turn on Live phone camera and choose OmniCapture Camera in your meeting app.</aside>
        </>}
        {view==='video' && (videoError?<p>Video unavailable. Choose a numbered step for written instructions.</p>:
          <video aria-label="USB debugging walkthrough" src="./guides/android-usb-debugging.mp4" controls playsInline autoPlay muted onError={()=>setVideoError(true)}/>)}
        {view==='help' && <>
          <h3>{state}</h3><p>{tip}</p>
          <div className="guide-actions">
            <button className="btn" onClick={()=>settings('Devices')}>Device settings</button>
            <button className="btn" onClick={()=>settings('Diagnostics')}>Diagnostics</button>
          </div>
        </>}
      </section>
    </div>
    <footer>
      <button className="guide-link" onClick={tour}>Demo tour</button>
      {view==='steps' && step>0 && <button className="btn" onClick={()=>{setChecked(false);setStep(step-1)}}>Back</button>}
      {view==='steps' && step<3 ? <button className="btn primary" onClick={()=>{setChecked(false);setStep(step+1)}}>Next<ArrowRight size={15}/></button>:
        view==='video'||view==='help' ? <button className="btn primary" onClick={()=>setView(connected?'ready':'steps')}>Back to guide</button>:
        <button className="btn primary" onClick={close}>{connected?'Done':'Close'}</button>}
    </footer>
  </dialog>
}
