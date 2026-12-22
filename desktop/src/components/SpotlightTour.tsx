import React, {useLayoutEffect, useRef, useState} from 'react'
import {ArrowLeft, ArrowRight, Camera, Check, CircleDot, FolderOpen, Mic, Monitor, Scan, Settings2, Smartphone} from 'lucide-react'

const steps = [
  {target:'capture-modes', icon:Monitor, title:'Welcome to OmniCapture', text:'Choose PC to record your desktop. Choose Phone to record an Android screen or camera. Combined modes save each view as a separate file.', hint:'You can record your PC without a phone.'},
  {target:'audio', icon:Mic, title:'Choose what people hear', text:'Check the microphone before recording. Speak and look for movement on the meter. Turn it off to leave your voice out.', hint:'For computer sound, open Settings → Audio.'},
  {target:'stage-toolbar', icon:Scan, title:'Check the framing', text:'Use the grid to line up your shot. Fit shows the whole frame. The snapshot button saves a PNG of the preview.', hint:'Ctrl + Shift + S   ·   Save a snapshot'},
  {target:'record-bar', icon:CircleDot, title:'Record your first clip', text:'Start recording when your sources are ready. Stop to save the clip. When Pause is available, you can take a break without creating another file.', hint:'Ctrl + R   ·   Start or stop in Capture'},
  {target:'library', icon:FolderOpen, title:'Find your recordings', text:'Switch to Grid to play clips in place. Click recording names to select them, then move, copy or delete your selection.', hint:'Ctrl + F   ·   Search in Library'},
  {target:'vcam-card', icon:Camera, title:'Use your phone for calls', text:'For video calls, connect an Android phone and turn on the virtual webcam. Choose OmniCapture Camera in your meeting app.', hint:'Leave it off for ordinary recordings.'},
  {target:'menu', icon:Settings2, title:'Make it yours', text:'Open Settings to find camera profiles, recording quality and your save folder. You can replay this tour from Menu at any time.', hint:'Ctrl + ,   ·   Open Settings'},
  {target:'help', icon:Smartphone, title:'Ready to get started?', text:'Finish to return to your workspace. If you want to use an Android phone, the connection guide walks you through USB setup and checks the connection.', hint:'The question mark opens the guide anytime.'},
]

export function SpotlightTour({finish}:{finish:(guide?:boolean)=>void}) {
  const [index,setIndex]=useState(0)
  const dialog=useRef<HTMLDialogElement>(null)
  const card=useRef<HTMLElement>(null)
  const ring=useRef<HTMLDivElement>(null)
  const step=steps[index]
  const last=index===steps.length-1
  const next=()=>last?finish():setIndex(index+1)
  const back=()=>setIndex(Math.max(0,index-1))
  useLayoutEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>el.close()
  },[])
  useLayoutEffect(()=>{
    const target=document.querySelector<HTMLElement>('[data-tour="'+step.target+'"]')
    const panel=card.current!
    const focus=ring.current!
    const place=()=>{
      const r=target?.getBoundingClientRect()
      const w=panel.offsetWidth,h=panel.offsetHeight
      let x=(innerWidth-w)/2,y=(innerHeight-h)/2
      focus.hidden=!r?.width
      if(r?.width){
        const left=Math.max(3,r.left-4),top=Math.max(3,r.top-4)
        Object.assign(focus.style,{left:left+'px',top:top+'px',width:Math.min(innerWidth-3,r.right+4)-left+'px',height:Math.min(innerHeight-3,r.bottom+4)-top+'px'})
        if(r.right+w+38<=innerWidth){x=r.right+22;y=r.top+(r.height-h)/2}
        else if(r.bottom+h+38<=innerHeight){x=r.left+(r.width-w)/2;y=r.bottom+22}
        else if(r.left>w+38){x=r.left-w-22;y=r.top+(r.height-h)/2}
        else y=r.top-h-22
      }
      panel.style.left=Math.round(Math.max(14,Math.min(innerWidth-w-14,x)))+'px'
      panel.style.top=Math.round(Math.max(14,Math.min(innerHeight-h-14,y)))+'px'
    }
    target?.scrollIntoView({block:'nearest',inline:'nearest'})
    panel.querySelector<HTMLButtonElement>('.primary')?.focus({preventScroll:true})
    place()
    const observer=new ResizeObserver(place)
    observer.observe(panel)
    if(target) observer.observe(target)
    const timer=window.setTimeout(place,250)
    window.addEventListener('resize',place)
    window.addEventListener('scroll',place,true)
    return ()=>{
      observer.disconnect()
      clearTimeout(timer)
      window.removeEventListener('resize',place)
      window.removeEventListener('scroll',place,true)
    }
  },[step])
  return <dialog ref={dialog} className="walkthrough" aria-modal="true" aria-label="Demo tour"
    onCancel={()=>finish()} onKeyDown={e=>{
      e.stopPropagation()
      if(e.key==='ArrowLeft'){e.preventDefault();back()}
      if(e.key==='ArrowRight'&&!last){e.preventDefault();next()}
    }}>
    <div ref={ring} className="tour-ring" aria-hidden="true"/>
    <section ref={card} className="tour-panel">
      <header><span className="guide-symbol"><step.icon size={19}/></span>
        <span>Step {index+1} of {steps.length}</span>
        <button className="guide-link" onClick={()=>finish()}>Skip tour</button>
      </header>
      <div className="tour-track" aria-hidden="true">{steps.map((s,i)=><i key={s.target} className={i<=index?'lit':''}/>)}</div>
      <div aria-live="polite" aria-atomic="true"><h2>{step.title}</h2><p>{step.text}</p></div>
      <div className="tour-hint">{step.hint}</div>
      <footer>{index>0 && <button className="btn" onClick={back}><ArrowLeft size={14}/>Back</button>}
        {last && <button className="guide-link" onClick={()=>finish(true)}>Connect phone</button>}
        <button className="btn primary" onClick={next}>{last?'Finish':'Next'}{last?<Check size={15}/>:<ArrowRight size={15}/>}</button>
      </footer>
    </section>
  </dialog>
}
