import {BrowserWindow,screen} from 'electron'
let halo:BrowserWindow|null=null
const page=(html:string)=>'data:text/html;charset=utf-8,'+encodeURIComponent(html)
export function cursorHalo(active:boolean){
  if(!active){halo?.destroy();halo=null;return}
  if(halo)return
  const win=new BrowserWindow({width:56,height:56,show:false,transparent:true,frame:false,focusable:false,
    alwaysOnTop:true,skipTaskbar:true,hasShadow:false,resizable:false,webPreferences:{sandbox:true}})
  halo=win
  win.setIgnoreMouseEvents(true)
  const follow=()=>{
    if(win.isDestroyed())return
    const {x,y}=screen.getCursorScreenPoint()
    win.setPosition(x-28,y-28)
  }
  const timer=setInterval(follow,24)
  win.once('closed',()=>{clearInterval(timer);if(halo===win)halo=null})
  win.once('ready-to-show',()=>{follow();win.showInactive()})
  void win.loadURL(page('<style>body{margin:7px;border:3px solid #ffc400;background:#ffdc0040;border-radius:50%;box-sizing:border-box;width:42px;height:42px}</style>'))
}
