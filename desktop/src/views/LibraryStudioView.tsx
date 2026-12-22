import { createPortal } from 'react-dom'
import React, { useEffect, useMemo, useState } from 'react'
import { Camera, Monitor, Smartphone, Layers, FolderOpen, FolderInput, FileVideo, List, LayoutGrid, HardDrive, RefreshCw, Search, MoreHorizontal, Info, Pencil, ExternalLink, Play, Maximize2, X, Copy, Trash2 } from 'lucide-react'
import { ActionResult, RecordingItem, ClipInfo } from '../types'

interface LibraryStudioViewProps {
  covered: boolean
  recordings: RecordingItem[]
  recordingsDir: string
  diskFreeBytes: number
  sidebarOpen: boolean
  viewMode: 'list' | 'grid'
  selectedPath: string
  onSelectPath: (path: string) => void
  onChangeViewMode: (mode: 'list' | 'grid') => void
  onRefresh: () => Promise<void>
  onOpenFolder: () => void
  onGoToCapture: () => void
  onAction: (promise: Promise<ActionResult<unknown>>) => Promise<ActionResult<unknown>>
}

function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let val = bytes
  for (const u of units) {
    if (val < 1024) return `${val.toFixed(u === 'B' ? 0 : 1)} ${u}`
    val /= 1024
  }
  return `${val.toFixed(1)} PB`
}

function formatGb(bytes: number): string {
  if (!bytes) return '—'
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

function formatFolderShort(dirPath: string): string {
  if (!dirPath) return 'Videos / OmniCapture'
  const normalized = dirPath.replace(/\\/g, '/')
  const parts = normalized.split('/').filter(Boolean)
  if (parts.length <= 2) return parts.join(' / ')
  return `${parts[parts.length - 2]} / ${parts[parts.length - 1]}`
}

function toMediaUrl(filePath: string): string {
  return `omni-media://local?path=${encodeURIComponent(filePath)}`
}

type ClipMenu = { item: RecordingItem; trigger: HTMLElement; x: number; y: number; alignRight: boolean }

function RecordingMenu({menu, close, children}: {
  menu: ClipMenu; close: () => void; children: React.ReactNode
}) {
  const panel = React.useRef<HTMLDivElement>(null)
  React.useLayoutEffect(() => {
    const node = panel.current!
    const width = node.offsetWidth, height = node.offsetHeight
    const above = menu.alignRight ? menu.trigger.getBoundingClientRect().top - 4 : menu.y
    const left = menu.alignRight ? menu.x - width : menu.x
    const top = menu.y + height + 8 > innerHeight ? above - height : menu.y
    node.style.left = Math.max(8, Math.min(left, innerWidth - width - 8)) + 'px'
    node.style.top = Math.max(8, Math.min(top, innerHeight - height - 8)) + 'px'
    node.querySelector('button')?.focus({preventScroll:true})
    const outside = (e: Event) => {
      if (!(e.target instanceof Node && (node.contains(e.target) ||
          (e.type === 'pointerdown' && menu.trigger.contains(e.target))))) close()
    }
    window.addEventListener('pointerdown',outside,true)
    window.addEventListener('scroll',outside,true)
    window.addEventListener('blur',close)
    window.addEventListener('resize',close)
    return () => {
      window.removeEventListener('pointerdown',outside,true)
      window.removeEventListener('scroll',outside,true)
      window.removeEventListener('blur',close)
      window.removeEventListener('resize',close)
    }
  },[menu,close])
  return createPortal(<div role="menu" aria-label="Recording actions" className="recording-menu card" ref={panel}
    onClick={e=>{if ((e.target as Element).closest('button')) close()}}
    onKeyDown={e=>{
      const items = Array.from(panel.current!.querySelectorAll('button'))
      const i = items.indexOf(document.activeElement as HTMLButtonElement)
      if (e.key === 'Escape' || e.key === 'Tab') {
        if (e.key === 'Escape') e.preventDefault()
        close()
        menu.trigger.focus({preventScroll:true})
      } else if (['ArrowUp','ArrowDown','Home','End'].includes(e.key)) {
        e.preventDefault()
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length-1 :
          (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
        items[next].focus()
      }
    }}>{children}</div>,document.body)
}

function GridPreview({item,active,start,stop,expand}:{
  item:RecordingItem; active:boolean; start:()=>void; stop:()=>void; expand:()=>void
}) {
  const box = React.useRef<HTMLDivElement>(null)
  const [visible,setVisible] = useState(false)
  const [failed,setFailed] = useState(false)
  const [duration,setDuration] = useState('')
  const [ready,setReady] = useState(false)
  useEffect(()=>{
    const observer = new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting))
    observer.observe(box.current!)
    return ()=>observer.disconnect()
  },[])
  useEffect(()=>{
    if (!visible && active) stop()
  },[visible,active,stop])
  const src = toMediaUrl(item.path)
  return <div ref={box} className="grid-preview" onClick={e=>{if(active)e.stopPropagation()}}>
    {visible && !failed && <video key={active?'player':'still'} src={src} playsInline
      aria-label={'Preview '+item.name} controls={active} autoPlay={active}
      preload={active?'auto':'metadata'} disablePictureInPicture
      onLoadedMetadata={e=>{
        const v=e.currentTarget
        if (!Number.isFinite(v.duration) || v.duration<=0) return
        const secs=Math.floor(v.duration)
        setDuration(Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0'))
        if (!active) v.currentTime=Math.min(1,v.duration*0.15)
      }}
      onLoadedData={()=>setReady(true)}
      onError={()=>setFailed(true)}/>}
    {failed ? <button className="preview-start fallback" onClick={e=>{e.stopPropagation();expand()}}><FileVideo size={22}/>Open full player</button>
      : !active && <><button className="preview-start" aria-label={'Play preview '+item.name} onClick={e=>{
          if(e.ctrlKey||e.metaKey||e.shiftKey)return
          e.stopPropagation()
          start()
        }}>
          <span><Play size={18} fill="currentColor"/></span>
        </button>
        {ready && duration && <small>{duration}</small>}</>}
  </div>
}

function formatRecordingTitle(item: RecordingItem): string {
  const m = item.name.match(
    /^REC_(MOBILE_CAMERA_BACK|MOBILE_CAMERA_FRONT|MOBILE_CAMERA|MOBILE_SCREEN|PC_SCREEN|PHONE_DUAL|DUAL)_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})/i
  )
  if (!m) {
    return item.name.replace(/\.[^.]+$/, '')
  }
  const kindMap: Record<string, string> = {
    MOBILE_CAMERA_BACK: 'Mobile Back Camera',
    MOBILE_CAMERA_FRONT: 'Mobile Front Camera',
    MOBILE_SCREEN: 'Mobile Screen',
    PC_SCREEN: 'PC Screen',
    PHONE_DUAL: 'Phone Screen & Camera',
    DUAL: 'PC & Mobile Camera',
  }
  const label = kindMap[m[1].toUpperCase()] || item.category
  const dt = new Date(
    Number(m[2]),
    Number(m[3]) - 1,
    Number(m[4]),
    Number(m[5]),
    Number(m[6]),
    Number(m[7])
  )
  const timeStr = dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
  return `${label} · ${timeStr}`
}

function pairedClip(item: RecordingItem | null, list: RecordingItem[]) {
  const match = /^(?:REC_MOBILE_CAMERA(?:_(?:BACK|FRONT))?|REC_(?:PC|MOBILE)_SCREEN)_(\d{8}_\d{6})\.(?:mp4|mkv)$/i
  const stamp = item?.name.match(match)?.[1]
  if (!stamp || !item) return null
  return list.find(r => r.name.match(match)?.[1] === stamp &&
    (r.category === 'Mobile Camera') !== (item.category === 'Mobile Camera')) ?? null
}

function useProbe(item: RecordingItem | null) {
  const [info, setInfo] = useState<ClipInfo | null>()
  useEffect(() => {
    let stale = false
    setInfo(undefined)
    if (item) window.omniApi.probeRecording(item.path).then(result => {
      if (!stale) setInfo(result)
    }).catch(() => { if (!stale) setInfo(null) })
    return () => { stale = true }
  }, [item?.path, item?.sizeBytes, item?.createdAt])
  return info
}

function infoLabel(info: ClipInfo | null | undefined) {
  if (info === undefined) return 'Reading file…'
  if (!info) return 'Media details unavailable. Check FFprobe or wait for the recording to finish.'
  return [
    info.duration ? info.duration.toFixed(2) + ' s' : 'Duration pending',
    info.width + '×' + info.height, info.codec.toUpperCase(),
    info.fps ? info.fps.toFixed(2) + ' fps' : 'Unknown fps',
    info.kbps ? info.kbps + ' kb/s' : '',
    info.audio.length ? info.audio.join(', ').toUpperCase() + ' audio' : 'No audio track',
  ].filter(Boolean).join(' · ')
}

export const LibraryStudioView: React.FC<LibraryStudioViewProps> = ({
  recordings,
  recordingsDir,
  diskFreeBytes,
  sidebarOpen,
  viewMode,
  covered,
  selectedPath,
  onSelectPath,
  onChangeViewMode,
  onRefresh,
  onOpenFolder,
  onGoToCapture,
  onAction,
}) => {
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('All recordings')
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'largest' | 'name'>(() => {
    const order = localStorage.getItem('library.order')
    return order === 'oldest' || order === 'largest' || order === 'name' ? order : 'newest'
  })
  useEffect(() => { localStorage.setItem('library.order',sortOrder) },[sortOrder])

  const [playerItem, setPlayerItem] = useState<RecordingItem | null>(null)
  const [playerError, setPlayerError] = useState<string | null>(null)
  const [renameTarget, setRenameTarget] = useState<RecordingItem | null>(null)
  const [renameInput, setRenameInput] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [details, setDetails] = useState<RecordingItem|null>(null)

  const counts = useMemo(() => {
    const pc = recordings.filter((r) => r.category === 'PC Screen').length
    const cam = recordings.filter((r) => r.category === 'Mobile Camera').length
    const mob = recordings.filter((r) => r.category === 'Mobile Screen').length
    return { all: recordings.length, pc, cam, mob }
  }, [recordings])

  const filtered = useMemo(() => {
    const terms = search.toLowerCase().trim().split(/\s+/).filter(Boolean)
    const list = recordings.filter((item) => {
      if (categoryFilter !== 'All recordings' && item.category !== categoryFilter) return false
      if (terms.length) {
        const date = new Date(item.createdAt)
        const day = [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
        const text = [item.name, formatRecordingTitle(item), item.category, day].join(' ').toLowerCase()
        if (!terms.every(term=>text.includes(term))) return false
      }
      return true
    })

    list.sort((a, b) => {
      if (sortOrder === 'name') return a.name.localeCompare(b.name,undefined,{numeric:true})
      if (sortOrder === 'oldest') return a.createdAt - b.createdAt
      if (sortOrder === 'largest') return b.sizeBytes - a.sizeBytes
      return b.createdAt - a.createdAt
    })
    return list
  }, [recordings, search, categoryFilter, sortOrder])


  const paired = pairedClip(details, recordings)
  const info = useProbe(details)
  const pairInfo = useProbe(paired)
  const playing = useProbe(playerItem)
  const [check, setCheck] = useState({ path: '', result: '' })
  const [previewDuration, setPreviewDuration] = useState(0)
  const [previewReady, setPreviewReady] = useState(false)
  const [merging, setMerging] = useState(false)
  const [showPair, setShowPair] = useState(false)
  const secondVideo = React.useRef<HTMLVideoElement>(null)
  const companion = showPair ? pairedClip(playerItem, recordings) : null
  useEffect(() => {
    setPreviewDuration(0)
    setPreviewReady(false)
    if (!playerItem) setShowPair(false)
  }, [playerItem?.path])
  const syncPair = (video: HTMLVideoElement) => {
    const other = secondVideo.current
    if (!other) return
    if (Math.abs(other.currentTime - video.currentTime) > 0.12 && video.currentTime < other.duration) {
      other.currentTime = video.currentTime
    }
    other.playbackRate = video.playbackRate
    if (video.paused || video.ended) other.pause()
    else if (other.paused && !other.ended) void other.play().catch(() => {})
  }

  const openRenameDialog = (item: RecordingItem) => {
    setRenameTarget(item)
    setRenameInput(item.name.replace(/\.(mp4|mkv)$/i, ''))
    setRenameError(null)
  }

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!renameTarget) return
    const cleaned = renameInput.trim()
    if (!cleaned) {
      setRenameError('Enter a valid file name.')
      return
    }
    const ext = `.${renameTarget.ext}`
    const finalName = cleaned.toLowerCase().endsWith(ext) ? cleaned : `${cleaned}${ext}`
    const conflict = recordings.some(
      (r) => r.path !== renameTarget.path && r.name.toLowerCase() === finalName.toLowerCase()
    )
    if (conflict) {
      setRenameError('A file already uses this name. Choose a different name.')
      return
    }

    const res = await onAction(window.omniApi.renameRecording(renameTarget.path, cleaned))
    if (res.ok) {
      setRenameTarget(null)
      setRenameError(null)
      onRefresh()
    } else {
      setRenameError(res.message || 'Could not rename recording.')
    }
  }

  const searchInput = React.useRef<HTMLInputElement>(null)
  const [marked, setMarked] = useState<string[]>([])

  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [refreshing,setRefreshing] = useState(false)
  const reload = async () => {
    if (refreshing || busy) return
    setRefreshing(true)
    try { await onRefresh(); setFeedback('Library refreshed.') }
    catch { setFeedback('Refresh failed. Check the recording folder and try again.') }
    finally { setRefreshing(false) }
  }
  useEffect(()=>{
    if (feedback !== 'Library refreshed.') return
    const timer = window.setTimeout(()=>setFeedback(''),2200)
    return ()=>window.clearTimeout(timer)
  },[feedback,refreshing])
  const [tools, setTools] = useState(false)
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (covered || playerItem || details || renameTarget || busy || viewMode !== 'grid' ||
        !filtered.some(r => r.path === preview)) setPreview('')
  }, [covered, playerItem, details, renameTarget, busy, viewMode, filtered, preview])
  const anchor = React.useRef('')
  const selectedPaths = useMemo(() => new Set(marked), [marked])
  const chosen = filtered.filter(r => selectedPaths.has(r.path))
  const clearSelection = () => {
    anchor.current = ''
    setMarked([])
  }
  const all = !!filtered.length && chosen.length === filtered.length
  const visible = filtered.map(r=>r.path)
  const total = chosen.reduce((n,r)=>n+r.sizeBytes,0)
  const sources = [
    ['All recordings', counts.all, Layers], ['PC Screen', counts.pc, Monitor],
    ['Mobile Camera', counts.cam, Camera], ['Mobile Screen', counts.mob, Smartphone],
    ['Other',counts.all-counts.pc-counts.cam-counts.mob,FileVideo],
  ] as const
  const [menu,setMenu] = useState<ClipMenu|null>(null)
  const closeMenu = React.useCallback(()=>setMenu(null),[])
  useEffect(()=>{closeMenu()},[covered,viewMode,sortOrder,search,categoryFilter,recordingsDir,closeMenu])
  useEffect(()=>{
    if (menu && !selectedPaths.has(menu.item.path)) closeMenu()
  },[menu,selectedPaths,closeMenu])
  const pick = (item:RecordingItem, range=false, toggle=false) => {
    const start = visible.indexOf(anchor.current), end = visible.indexOf(item.path)
    if (range && start >= 0) {
      const span = visible.slice(Math.min(start,end),Math.max(start,end)+1)
      setMarked(toggle ? [...new Set([...marked,...span])] : span)
    } else {
      setMarked(!toggle ? [item.path] : selectedPaths.has(item.path)
        ? marked.filter(p=>p!==item.path) : [...marked,item.path])
      anchor.current=item.path
    }
    onSelectPath(item.path)
  }
  const showMenu = (item: RecordingItem, trigger: HTMLElement, pointer?: React.MouseEvent) => {
    if (busy) return
    if (!pointer && menu?.item.path === item.path) return closeMenu()
    if (!selectedPaths.has(item.path)) pick(item)
    const rect = trigger.getBoundingClientRect()
    setMenu({item,trigger,x:pointer?.clientX ?? rect.right,y:pointer?.clientY ?? rect.bottom+4,alignRight:!pointer})
  }
  const batch = async(action:'copy'|'move'|'trash', paths=chosen.map(x=>x.path))=>{
    if(!paths.length||busy)return
    setBusy(true)
    try{
      const result=await window.omniApi.batchRecordings(action,paths)
      setFeedback(result.message)
      if(result.failed){anchor.current="";setMarked(result.failed);setDetails(null);onRefresh()}
    }catch{setFeedback('Could not complete the action. Refresh and try again.')}
    finally{setBusy(false)}
  }
  useEffect(()=>{clearSelection();setFeedback('')},[categoryFilter,search,recordingsDir])
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if (menu || covered || busy || e.defaultPrevented || e.isComposing || document.fullscreenElement) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='r') {
        e.preventDefault()
        if (!details && !playerItem && !renameTarget && !e.repeat) void reload()
        return
      }
      if (e.key === 'Escape') {
        if (playerItem) setPlayerItem(null)
        else if (renameTarget) setRenameTarget(null)
        else if (details) setDetails(null)
        else if (tools) setTools(false)
        else if (preview) setPreview('')
        else if (e.target === searchInput.current) {
          e.preventDefault()
          if (search) setSearch('')
          else searchInput.current?.blur()
        } else clearSelection()
        return
      }
      if (details || playerItem || renameTarget || tools || e.altKey) return
      const ctrl = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (ctrl && !e.shiftKey && k === 'f') {
        e.preventDefault()
        searchInput.current?.focus()
        searchInput.current?.select()
        return
      }
      if (e.target instanceof HTMLElement && (e.target.isContentEditable ||
        e.target.matches('textarea, input, video, select'))) return
      if (e.repeat) return
      if (ctrl && e.shiftKey && k === 'o') {
        e.preventDefault()
        onOpenFolder()
      } else if (ctrl && !e.shiftKey && k === 'a') {
        e.preventDefault()
        anchor.current=visible[0] ?? ''
        setMarked(visible)
      } else if (ctrl && !e.shiftKey && (k === '1' || k === '2')) {
        e.preventDefault()
        onChangeViewMode(k === '1' ? 'list' : 'grid')
      } else if (!ctrl && !e.shiftKey) {
        if (k === 'f5') {
          e.preventDefault()
          void reload()
        } else if (k === 'f2' && chosen.length === 1) {
          e.preventDefault()
          openRenameDialog(chosen[0])
        } else if (k === 'enter' && chosen.length === 1 &&
          (e.target === document.body || (e.target instanceof HTMLElement && e.target.matches('.clip-label[aria-pressed=true]')))) {
          e.preventDefault()
          play(chosen[0])
        } else if (k === 'delete' && chosen.length) {
          e.preventDefault()
          void batch('trash')
        }
      }
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  const play=(item:RecordingItem,together=false)=>{
    setDetails(null);setPlayerError(null);setShowPair(together);setPlayerItem(item)
  }
  const controls=<>
    <h1>Library</h1>
    <div className="lib-group"><span className="cap">Sources</span>
      {sources.filter(([label,n])=>label!=='Other'||n).map(([label,n,Icon])=>
       <button key={label} aria-pressed={categoryFilter===label} onClick={()=>setCategoryFilter(label)}>
         <Icon size={16}/>{label}<small>{n}</small>
       </button>)}
    </div>
    <div className="lib-storage" title={recordingsDir}><HardDrive size={16}/><div>{formatFolderShort(recordingsDir)}<small>{formatGb(diskFreeBytes)} free</small></div></div>
  </>
  return <div className="lib-shell">
    {(sidebarOpen||tools)&&<aside className={'library-side scroll'+(!sidebarOpen?' floating-side':'')}>
      {!sidebarOpen&&<button className="btn" onClick={()=>setTools(false)}>Close sources</button>}{controls}
    </aside>}
    <main id="library-page" className="lib-work">
      <header>
        {!sidebarOpen&&<button className="btn" onClick={()=>setTools(true)}>Sources</button>}
        <h2>{categoryFilter} <small>{filtered.length}</small></h2>
        <label className="lib-search"><Search size={16}/><input ref={searchInput} type="search" title="Search by name, source, format or date (YYYY-MM-DD) · Ctrl+F" aria-keyshortcuts="Control+f" placeholder="Search name, source or date" aria-label="Search recordings" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      </header>
      <section className="lib-shelf card">
        <div className="lib-selection">
          {!!chosen.length&&<>
            <button className="selection-toggle" disabled={busy} onClick={()=>all?clearSelection():setMarked(visible)}>
              {all ? 'Deselect all' : 'Select all'}
            </button>
            <small role="status">{chosen.length} selected · {formatBytes(total)}</small>
            <div className="lib-buttons">
              <button disabled={busy} onClick={()=>batch('move')}><FolderInput size={15}/>Move</button>
              <button disabled={busy} onClick={()=>batch('copy')}><Copy size={15}/>Copy</button>
              <button disabled={busy} className="trash" onClick={()=>batch('trash')}><Trash2 size={15}/>Delete</button>
              <button title="Clear selection (Esc)" aria-label="Clear selection" disabled={busy} onClick={clearSelection}><X size={15}/></button>
            </div>
          </>}
          {!chosen.length&&<div className="library-toolbar">
            <select className="sel" id="sort-files" aria-label="Sort recordings" title="Sort recordings"
              value={sortOrder} onChange={e=>setSortOrder(e.target.value as typeof sortOrder)}>
              <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
              <option value="largest">Largest first</option><option value="name">Name A–Z</option>
            </select>
            <div className="view-switch" role="group" aria-label="Recording layout">
              <button aria-label="List" title="List (Ctrl+1)" aria-pressed={viewMode==='list'} onClick={()=>onChangeViewMode('list')}><List size={16}/><span>List</span></button>
              <button aria-label="Grid" title="Grid (Ctrl+2)" aria-pressed={viewMode==='grid'} onClick={()=>onChangeViewMode('grid')}><LayoutGrid size={15}/><span>Grid</span></button>
            </div>
            <button aria-label="Open folder" onClick={onOpenFolder} title={'Open folder (Ctrl+Shift+O) · '+recordingsDir}><FolderOpen size={16}/><span>Open folder</span></button>
            <button aria-label="Refresh" title="Refresh (F5)" onClick={reload} disabled={refreshing}><RefreshCw size={15}/><span>{refreshing?'Refreshing…':'Refresh'}</span></button>
          </div>}
        </div>
        {(feedback||busy)&&<div role="status" className="lib-message">{busy?'Working…':feedback}</div>}
        {!filtered.length?<div className="lib-empty">
          <FileVideo size={34}/><h3>{recordings.length?'No matching recordings':'No recordings yet'}</h3>
          <p className="lib-empty-help">{recordings.length?'Try another name, source or date.':'Record a clip in Capture and it will appear here.'}</p>
          <button className="btn primary" onClick={recordings.length?()=>{setSearch('');setCategoryFilter('All recordings')}:onGoToCapture}>{recordings.length?'Clear filters':'Go to Capture'}</button>
        </div>:<>
        {viewMode==='list'&&<div className="lib-columns"><span>Recording</span><span>Modified</span><span>Size</span><span/></div>}
        <div className={'lib-results scroll '+viewMode} onClick={e=>{
          if (!busy && e.target===e.currentTarget) clearSelection()
        }}>
          {filtered.map(item=>{
            const checked=selectedPaths.has(item.path)
            const Icon=item.category==='PC Screen'?Monitor:item.category==='Mobile Camera'?Camera:item.category==='Mobile Screen'?Smartphone:FileVideo
            const date=new Date(item.createdAt)
            return <article key={item.path} className={'clip'+(checked?' marked':'')} onClick={e=>{if(!busy)pick(item,e.shiftKey,e.ctrlKey||e.metaKey)}}
              onDoubleClick={e=>{
                if (!busy && !e.ctrlKey && !e.metaKey && !e.shiftKey &&
                    !(e.target as Element).closest('.clip-tools, video[controls], .preview-start')) play(item)
              }}
              onContextMenu={e=>{
                if ((e.target as Element).closest('video[controls]')) return
                e.preventDefault()
                showMenu(item,e.currentTarget.querySelector('.clip-more')!,e)
              }}>
              {viewMode==='grid' && <GridPreview key={item.createdAt+'-'+item.sizeBytes}
                item={item} active={preview===item.path} start={()=>setPreview(item.path)}
                stop={()=>setPreview(p=>p===item.path?'':p)} expand={()=>play(item)}/>}
              <button type="button" className="clip-label" aria-label={'Select '+item.name} aria-pressed={checked}
                title={item.name+' · Double-click to play · Ctrl-click to toggle · Shift-click for a range'} disabled={busy}>
                <span className="clip-icon" aria-hidden="true"><Icon size={19}/></span>
                <span><strong>{formatRecordingTitle(item)}</strong><small>{item.ext.toUpperCase()} · {item.name}</small></span>
              </button>
              <time title={date.toLocaleString()}>{date.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})}</time>
              <span>{formatBytes(item.sizeBytes)}</span>
              <div className="clip-tools">
                <button title={viewMode==='grid'?'Open full player':'Play recording'} aria-label={'Play recording '+item.name} onClick={e=>{e.stopPropagation();play(item)}}>{viewMode==='grid'?<Maximize2 size={15}/>:<Play size={15}/>}</button>
                <button className="clip-more" disabled={busy} title="More actions" aria-label={'More actions for '+item.name}
                  aria-haspopup="menu" aria-expanded={menu?.item.path===item.path}
                  onClick={e=>{e.stopPropagation();showMenu(item,e.currentTarget)}}><MoreHorizontal size={18}/></button>
              </div>
            </article>
          })}
        </div></>}
      </section>
    </main>
    {menu && !covered && chosen.some(r=>r.path===menu.item.path) && <RecordingMenu menu={menu} close={closeMenu}>
      <strong title={chosen.length===1?menu.item.name:undefined}>
        {chosen.length===1?formatRecordingTitle(menu.item):chosen.length+' recordings selected'}
      </strong>
      {chosen.length===1 && <>
        <button role="menuitem" onClick={()=>play(menu.item)}><Play/>Play<kbd>Enter</kbd></button>
        <button role="menuitem" onClick={()=>window.omniApi.openRecordingExternally(menu.item.path)}><ExternalLink/>Open in default player</button>
        <button role="menuitem" onClick={()=>window.omniApi.showInExplorer(menu.item.path)}><FolderOpen/>Show in folder</button>
        <button role="menuitem" onClick={()=>setDetails(menu.item)}><Info/>Recording details</button>
        <hr/>
        <button role="menuitem" onClick={()=>openRenameDialog(menu.item)}><Pencil/>Rename<kbd>F2</kbd></button>
      </>}
      <button role="menuitem" onClick={()=>batch('copy')}><Copy/>Copy to…</button>
      <button role="menuitem" onClick={()=>batch('move')}><FolderInput/>Move to…</button>
      <hr/>
      <button role="menuitem" className="trash" onClick={()=>batch('trash')}><Trash2/>Delete…<kbd>Del</kbd></button>
    </RecordingMenu>}
    {details&&<div className="lib-cover" onClick={()=>setDetails(null)}>
      <section role="dialog" aria-modal="true" aria-label="Recording details" className="lib-dialog card scroll" onClick={e=>e.stopPropagation()}>
        <header><h2>Recording details</h2><button className="btn" onClick={()=>setDetails(null)}>Close</button></header>
        <strong>{details.name}</strong><p>{infoLabel(info)} · {formatBytes(details.sizeBytes)}</p>
        {paired&&<div className="pair-line">
          <b>Paired · {paired.category}</b><p>{infoLabel(pairInfo)}</p>
          {info?.duration&&pairInfo?.duration?<p>Duration difference · {Math.abs(info.duration-pairInfo.duration).toFixed(2)} s</p>:null}
          <button className="btn" onClick={()=>play(details,true)}>Play together</button>
          <button className="btn" disabled={merging} onClick={async()=>{
            const [screen,camera]=details.category==='Mobile Camera'?[paired,details]:[details,paired]
            setMerging(true)
            try{await onAction(window.omniApi.mergePair(screen.path,camera.path))}finally{setMerging(false)}
          }}>{merging?'Exporting…':'Export side-by-side MP4'}</button>
        </div>}
        <div className="lib-actions">
          <button className="btn primary" onClick={()=>play(details)}>Play</button>
          <button className="btn" onClick={()=>{setDetails(null);openRenameDialog(details)}}>Rename</button>
          <button className="btn" onClick={()=>window.omniApi.showInExplorer(details.path)}>File location</button>
          <button className="btn" disabled={check.result==='Checking…'} onClick={async()=>{
            const path=details.path
            setCheck({path,result:'Checking…'})
            setCheck({path,result:await window.omniApi.verifyRecording(path).catch(()=>'Check failed.')})
          }}>Check integrity</button>
        </div>
        {check.path===details.path&&<p>{check.result}</p>}
      </section>
    </div>}

      {/* VIDEO PLAYER MODAL */}
      {playerItem && (
        <div role="dialog" aria-modal="true" aria-label="Video player"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10, 11, 14, 0.86)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 80,
            padding: 28,
          }}
          onClick={() => setPlayerItem(null)}
        >
          <div
            className="card"
            style={{
              width: 'min(920px, 100%)',
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <b title={playerItem.name} style={{ overflowWrap: 'anywhere', minWidth: 0, fontSize: 15, color: 'var(--text)' }}>{playerItem.name}</b>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => window.omniApi.openRecordingExternally(playerItem.path)}
                >
                  Open in default player
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setPlayerItem(null)}
                >
                  Close
                </button>
              </div>
            </div>

            {!playerError && <div role="status" style={{ fontSize: 13 }}>
              {playing?.duration ? 'File duration · ' + playing.duration.toFixed(2) + ' s' :
                previewDuration ? 'Player estimate · ' + previewDuration.toFixed(2) + ' s' : 'Checking duration…'}
              {(!previewReady || playing === undefined || (playing?.duration && previewDuration + 0.25 < playing.duration)) ?
                ' · Loading preview, player time is provisional' : ''}
              {companion && ' · Paired preview, second clip muted'}
            </div>}
            {playerError ? (
              <div
                style={{
                  padding: 32,
                  background: '#111216',
                  borderRadius: 10,
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <b style={{ fontSize: 16 }}>This recording can’t be played</b>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                  Open the file location or preview in an external player.
                </span>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => window.omniApi.openRecordingExternally(playerItem.path)}
                  >
                    Open externally
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => window.omniApi.showInExplorer(playerItem.path)}
                  >
                    File location
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 8, gridTemplateColumns: companion ? '1fr 1fr' : '1fr' }}>
              <video
                key={playerItem.path}
                src={toMediaUrl(playerItem.path)}
                onDurationChange={e => setPreviewDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
                onCanPlay={() => setPreviewReady(true)}
                onTimeUpdate={e => syncPair(e.currentTarget)}
                onSeeked={e => syncPair(e.currentTarget)}
                onPlay={e => syncPair(e.currentTarget)}
                onPause={e => syncPair(e.currentTarget)}
                onWaiting={() => secondVideo.current?.pause()}
                controls
                autoPlay
                onError={() => setPlayerError('Format unsupported in embedded player.')}
                style={{
                  width: '100%',
                  maxHeight: '68vh',
                  background: '#0A0B0E',
                  borderRadius: 10,
                }}
              />
              {companion && <video ref={secondVideo} src={toMediaUrl(companion.path)} muted
                style={{ width: '100%', maxHeight: '68vh', background: '#0A0B0E', borderRadius: 10 }}
                onError={() => setPlayerError('Paired clip unavailable.')} />}
              </div>
            )}
          </div>
        </div>
      )}

      {/* RENAME DIALOG (7:1075) */}
      {renameTarget && (
        <div role="dialog" aria-modal="true" aria-label="Rename recording"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10, 11, 14, 0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 80,
          }}
        >
          <form
            onSubmit={handleRenameSubmit}
            className="card"
            style={{ width: 460, padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <span className="cap" style={{ color: 'var(--accent)' }}>
              Rename
            </span>
            <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Rename recording</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
              Choose a unique name. The .{renameTarget.ext} file extension is kept.
            </p>
            <input
              type="text"
              className="input"
              value={renameInput}
              onChange={(e) => {
                setRenameInput(e.target.value)
                setRenameError(null)
              }}
              autoFocus
            />
            {renameError && (
              <span style={{ fontSize: 12, color: 'var(--danger-text)' }}>{renameError}</span>
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
              <button type="submit" className="btn primary">
                Save name
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setRenameTarget(null)}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
}

