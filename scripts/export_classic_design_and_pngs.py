import os
import subprocess
import shutil

BASE_DIR = r"E:\github projects\OmniCapture"
DOCS_DIR = os.path.join(BASE_DIR, "docs")
SCREENSHOTS_DIR = os.path.join(DOCS_DIR, "classic_design_screens")
BRAIN_DIR = r"C:\Users\alone\.gemini\antigravity\brain\81f53aa8-40d6-48c9-aad0-dcdc3f658a18"
CHROME_PATH = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

os.makedirs(SCREENSHOTS_DIR, exist_ok=True)
os.makedirs(DOCS_DIR, exist_ok=True)

SHARED_CSS = """
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  margin: 0;
  padding: 0;
  background: #111111;
  color: #F2F2F2;
  font-family: 'Segoe UI Variable', 'Segoe UI', system-ui, -apple-system, sans-serif;
  font-size: 13px;
  line-height: 1.4;
  -webkit-font-smoothing: antialiased;
}
.n { font-family: 'Cascadia Mono', Consolas, monospace; font-variant-numeric: tabular-nums; }
.mu { color: var(--mu); }

/* Window Container */
.w {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  background: var(--bg);
  color: var(--tx);
  border: 1px solid var(--bd);
  font: 13px 'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif;
  overflow: hidden;
  position: relative;
  width: 1100px;
  height: 650px;
}
.w * { box-sizing: border-box; }

/* Themes */
.theme-dark {
  --bg: #202020;
  --sf: #2B2B2B;
  --hv: #353535;
  --pr: #404040;
  --bd: #3D3D3D;
  --tx: #F2F2F2;
  --mu: #A6A6A6;
  --ac: #2563EB;
  --lk: #60A5FA;
  --gn: #22C55E;
  --rd: #DC2626;
  --sl: #3A3A3A;
}

.theme-light {
  --bg: #F3F3F3;
  --sf: #FFFFFF;
  --hv: #EBEBEB;
  --pr: #E0E0E0;
  --bd: #D6D6D6;
  --tx: #1A1A1A;
  --mu: #5C5C5C;
  --ac: #2563EB;
  --lk: #1D4ED8;
  --gn: #15803D;
  --rd: #DC2626;
  --sl: #E4E4E4;
}

/* Chrome Title Bar */
.tb {
  height: 32px;
  display: flex;
  align-items: center;
  padding-left: 12px;
  gap: 8px;
  font-size: 12px;
  flex: none;
  user-select: none;
}
.tb i { flex: 1; }
.wb {
  width: 46px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--tx);
}

/* Menu Bar */
.mb {
  height: 28px;
  display: flex;
  gap: 4px;
  padding: 0 8px;
  flex: none;
  border-bottom: 1px solid var(--bd);
  align-items: center;
  user-select: none;
}
.m {
  background: none;
  border: 0;
  color: var(--tx);
  font: inherit;
  font-size: 12px;
  padding: 4px 8px;
  border-radius: 6px;
}
.m:hover, .b:hover { background: var(--hv); }
.m:active, .b:active { background: var(--pr); }

/* Buttons & Inputs */
.b {
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--bd);
  background: var(--sf);
  color: var(--tx);
  border-radius: 6px;
  font: inherit;
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.b:disabled, .s:disabled {
  color: var(--mu);
  opacity: 0.55;
}
.p {
  height: 44px;
  padding: 0 20px;
  background: var(--ac);
  border-color: var(--ac);
  color: #FFFFFF;
  font-size: 15px;
  font-weight: 600;
}
.p:hover { background: #1D4ED8; }
.p:active { background: #1E40AF; }
.p:disabled {
  background: var(--sl);
  border-color: var(--bd);
  color: var(--mu);
  opacity: 1;
}
.p.r {
  background: var(--rd);
  border-color: var(--rd);
}
.p.r:hover { background: #B91C1C; }

/* Segmented Control */
.sg {
  display: flex;
  border: 1px solid var(--bd);
  border-radius: 6px;
  background: var(--sf);
  padding: 2px;
  gap: 2px;
  height: 32px;
}
.s {
  border: 0;
  background: none;
  color: var(--mu);
  font: inherit;
  font-size: 13px;
  padding: 0 12px;
  border-radius: 4px;
  display: inline-flex;
  align-items: center;
}
.s.on {
  background: var(--sl);
  color: var(--tx);
  font-weight: 600;
}

/* Preview Viewport Stage */
.pv {
  flex: 1;
  min-height: 0;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  justify-content: center;
}
.sw {
  flex: 1;
  width: 100%;
  min-height: 0;
  display: flex;
  justify-content: center;
  align-items: center;
}
.st {
  height: 100%;
  aspect-ratio: 16/9;
  background: #000000;
  border-radius: 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: #A6A6A6;
  position: relative;
  font-size: 15px;
  overflow: hidden;
}
.st .b {
  background: #2B2B2B;
  color: #F2F2F2;
  border-color: #3D3D3D;
}

/* Floating OBS Zoom Pill */
.zoom-pill {
  position: absolute;
  right: 16px;
  bottom: 16px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  background: rgba(32, 32, 32, 0.9);
  border: 1px solid #3D3D3D;
  border-radius: 6px;
  font-size: 11px;
  color: #F2F2F2;
  z-index: 10;
}
.zoom-pill span {
  padding: 2px 5px;
  border-radius: 4px;
  font-size: 11px;
}

/* Control Row */
.cr {
  height: 64px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 12px;
  flex: none;
}

/* Bottom Panels */
.pn {
  flex: 1;
  border: 1px solid var(--bd);
  background: var(--sf);
  border-radius: 6px;
  padding: 8px 12px;
  height: 100px;
}
.pn h3 {
  margin: 0 0 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--mu);
}
.r1 {
  height: 32px;
  display: flex;
  align-items: center;
  gap: 8px;
}
.d {
  width: 8px;
  height: 8px;
  border-radius: 4px;
  background: var(--mu);
  flex: none;
}
.d.g { background: var(--gn); }
.d.r { background: var(--rd); }
.mt {
  flex: 1;
  height: 4px;
  background: var(--bd);
  border-radius: 2px;
}
.mt i {
  display: block;
  height: 4px;
  background: var(--mu);
  border-radius: 2px;
}
.sq {
  width: 32px;
  padding: 0;
  justify-content: center;
}

/* Status Bar */
.sb {
  height: 24px;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 0 12px;
  font-size: 12px;
  color: var(--mu);
  border-top: 1px solid var(--bd);
  flex: none;
}
.sb i { flex: 1; }
.sb a, .lk {
  color: var(--lk);
  text-decoration: underline;
}
.chip {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--tx);
}

/* Error Banner */
.er {
  height: 40px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 4px 0 12px;
  margin: 0 12px;
  border: 1px solid var(--bd);
  background: var(--sf);
  border-radius: 6px;
  flex: none;
}
.er span { flex: 1; }
.er .b { height: 32px; }

/* Dialog Modals */
.modal-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.65);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}
.dl {
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.55);
  border-radius: 8px;
  overflow: hidden;
}
.fr {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 40px;
}
.fr label { width: 150px; font-size: 13px; }
.ip {
  flex: 1;
  height: 32px;
  border: 1px solid var(--bd);
  background: var(--sf);
  border-radius: 6px;
  padding: 0 8px;
  display: flex;
  align-items: center;
  font-size: 12px;
}
.rw {
  display: grid;
  grid-template-columns: 1fr 80px 80px 100px;
  height: 32px;
  align-items: center;
  padding: 0 12px;
  border-bottom: 1px solid var(--bd);
  font-size: 13px;
}
.rw.h { color: var(--mu); font-size: 12px; }
.rw.on { background: var(--sl); }
"""

def svg_app_cam():
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><rect x="3" y="6" width="13" height="12" rx="2"></rect><path d="m16 10 5-3v10l-5-3"></path></svg>'

def svg_min():
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d="M5 12h14"></path></svg>'

def svg_max():
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><rect x="5" y="5" width="14" height="14"></rect></svg>'

def svg_close():
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d="M6 6l12 12M18 6 6 18"></path></svg>'

def svg_phone_big():
    return '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><rect x="7" y="2" width="10" height="20" rx="2"></rect><path d="M11 18h2"></path></svg>'

def svg_cam_big():
    return '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d="M4 7h3l2-3h6l2 3h3v12H4z"></path><circle cx="12" cy="13" r="3.5"></circle></svg>'

def svg_chevron():
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d="m6 9 6 6 6-6"></path></svg>'

def svg_monitor():
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><rect x="3" y="4" width="18" height="12" rx="2"></rect><path d="M8 20h8M12 16v4"></path></svg>'

def svg_camera_sm():
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d="M4 7h3l2-3h6l2 3h3v12H4z"></path><circle cx="12" cy="13" r="3.5"></circle></svg>'

def svg_mic():
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><rect x="9" y="3" width="6" height="11" rx="3"></rect><path d="M5 11a7 7 0 0 0 14 0M12 18v3"></path></svg>'

def svg_speaker():
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"></path></svg>'

def svg_usb():
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><circle cx="12" cy="19" r="2"></circle><path d="M12 17V4M9 7l3-3 3 3"></path></svg>'

def svg_battery():
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><rect x="3" y="8" width="16" height="9" rx="2"></rect><path d="M22 11v3"></path></svg>'

def svg_folder():
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d="M3 6h6l2 2h10v11H3z"></path></svg>'

def svg_alert():
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#DC2626" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>'

def svg_play():
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d="M7 5v14l12-7z"></path></svg>'

def svg_trash():
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"></path></svg>'

def get_screen_html_raw(screen_id):
    if screen_id == "main_disconnected_dark":
        return f"""
<div class="w theme-dark">
  <div class="tb">{svg_app_cam()}<span>OmniCapture Classic</span><i></i><span class="wb">{svg_min()}</span><span class="wb">{svg_max()}</span><span class="wb close">{svg_close()}</span></div>
  <div class="mb"><button class="m">File</button><button class="m">Capture</button><button class="m">View</button><button class="m">Help</button></div>
  <div class="pv">
    <div class="sw">
      <div class="st">
        {svg_phone_big()}
        <span style="font-weight:600;font-size:15px">Connect your phone to start</span>
        <button class="b">Scan for devices</button>
        <a class="lk" href="#" style="font-size:13px">How to connect</a>
        <div class="zoom-pill">🔍 <span>[−]</span> <span>Fit ▾</span> <span>[＋]</span> <span>[Fit]</span></div>
      </div>
    </div>
  </div>
  <div class="cr">
    <button class="b p" disabled>Start recording</button>
    <span class="mu" style="font-size:12px;width:96px">Connect a phone first</span>
    <div class="sg"><button class="s on" disabled>Screen + Camera</button><button class="s" disabled>Screen only</button><button class="s" disabled>Camera only</button></div>
    <button class="b" disabled><span class="mu">Camera</span> Back {svg_chevron()}</button>
    <button class="b" disabled><span class="mu">Quality</span> 30 fps {svg_chevron()}</button>
    <button class="b" disabled><span class="mu">Format</span> MP4 {svg_chevron()}</button>
  </div>
  <div style="display:flex;gap:12px;padding:0 12px 12px;flex:none">
    <div class="pn">
      <h3>Sources</h3>
      <div class="r1"><input type="checkbox" checked aria-label="PC screen">{svg_monitor()}<span style="flex:1">PC screen</span><span class="d g"></span><span class="mu" style="font-size:12px">Ready</span></div>
      <div class="r1"><input type="checkbox" disabled aria-label="Phone camera">{svg_camera_sm()}<span style="flex:1">Phone camera</span><span class="d"></span><span class="mu" style="font-size:12px">Not connected</span></div>
    </div>
    <div class="pn">
      <h3>Audio</h3>
      <div class="r1"><button class="b sq" aria-label="Mute Phone mic" disabled>{svg_mic()}</button><span style="width:84px">Phone mic</span><div class="mt"><i style="width:0%"></i></div><span class="n mu" style="width:56px;text-align:right">-∞ dB</span></div>
      <div class="r1"><button class="b sq" aria-label="Mute Desktop sound">{svg_speaker()}</button><span style="width:84px">Desktop sound</span><div class="mt"><i style="width:18%"></i></div><span class="n" style="width:56px;text-align:right">-36 dB</span></div>
    </div>
  </div>
  <div class="sb"><span class="chip"><span class="d"></span>No device connected</span><i></i><a href="#">Open recordings folder</a></div>
</div>
"""
    elif screen_id == "connected_idle_dark":
        return f"""
<div class="w theme-dark">
  <div class="tb">{svg_app_cam()}<span>OmniCapture Classic</span><i></i><span class="wb">{svg_min()}</span><span class="wb">{svg_max()}</span><span class="wb close">{svg_close()}</span></div>
  <div class="mb"><button class="m">File</button><button class="m">Capture</button><button class="m">View</button><button class="m">Help</button></div>
  <div class="pv">
    <div class="sw">
      <div class="st">
        {svg_cam_big()}
        <span style="font-size:13px">Ready. Press Start recording.</span>
        <div class="zoom-pill">🔍 <span>[−]</span> <span>100% ▾</span> <span>[＋]</span> <span>[Fit]</span></div>
      </div>
    </div>
  </div>
  <div class="cr">
    <button class="b p">Start recording</button>
    <div class="sg"><button class="s on">Screen + Camera</button><button class="s">Screen only</button><button class="s">Camera only</button></div>
    <button class="b"><span class="mu">Camera</span> Back {svg_chevron()}</button>
    <button class="b"><span class="mu">Quality</span> 30 fps {svg_chevron()}</button>
    <button class="b"><span class="mu">Format</span> MP4 {svg_chevron()}</button>
  </div>
  <div style="display:flex;gap:12px;padding:0 12px 12px;flex:none">
    <div class="pn">
      <h3>Sources</h3>
      <div class="r1"><input type="checkbox" checked aria-label="PC screen">{svg_monitor()}<span style="flex:1">PC screen</span><span class="d g"></span><span class="mu" style="font-size:12px">Ready</span></div>
      <div class="r1"><input type="checkbox" checked aria-label="Phone camera">{svg_camera_sm()}<span style="flex:1">Phone camera</span><span class="d g"></span><span class="mu" style="font-size:12px">Connected</span></div>
    </div>
    <div class="pn">
      <h3>Audio</h3>
      <div class="r1"><button class="b sq" aria-label="Mute Phone mic">{svg_mic()}</button><span style="width:84px">Phone mic</span><div class="mt"><i style="width:10%"></i></div><span class="n" style="width:56px;text-align:right">-42 dB</span></div>
      <div class="r1"><button class="b sq" aria-label="Mute Desktop sound">{svg_speaker()}</button><span style="width:84px">Desktop sound</span><div class="mt"><i style="width:24%"></i></div><span class="n" style="width:56px;text-align:right">-32 dB</span></div>
    </div>
  </div>
  <div class="sb"><span class="chip"><span class="d g"></span>Pixel 7 · {svg_usb()} USB · {svg_battery()} <span class="n">82%</span></span><span>Encoder H.264 (NVENC)</span><span>FPS <span class="n">0</span></span><span>Free <span class="n">214 GB</span></span><span>CPU <span class="n">3%</span></span><i></i><a href="#">Open recordings folder</a></div>
</div>
"""
    elif screen_id == "recording_dark":
        return f"""
<div class="w theme-dark">
  <div class="tb">{svg_app_cam()}<span>OmniCapture Classic</span><i></i><span class="wb">{svg_min()}</span><span class="wb">{svg_max()}</span><span class="wb close">{svg_close()}</span></div>
  <div class="mb"><button class="m">File</button><button class="m">Capture</button><button class="m">View</button><button class="m">Help</button></div>
  <div class="pv">
    <div class="sw">
      <div class="st">
        {svg_cam_big()}
        <span style="font-size:13px">Phone camera preview</span>
        <div style="position:absolute;left:12px;top:12px;display:flex;gap:8px;align-items:center;font-size:12px;color:#F2F2F2"><span class="d r"></span>REC <span class="n">00:12:34</span></div>
        <div class="zoom-pill">🔍 <span>[−]</span> <span>100% ▾</span> <span>[＋]</span> <span>[Fit]</span></div>
      </div>
    </div>
  </div>
  <div class="cr">
    <button class="b p r"><span class="d" style="background:#fff"></span>Stop recording <span class="n">00:12:34</span></button>
    <div class="sg"><button class="s on" disabled>Screen + Camera</button><button class="s" disabled>Screen only</button><button class="s" disabled>Camera only</button></div>
    <button class="b" disabled><span class="mu">Camera</span> Back {svg_chevron()}</button>
    <button class="b" disabled><span class="mu">Quality</span> 30 fps {svg_chevron()}</button>
    <button class="b" disabled><span class="mu">Format</span> MP4 {svg_chevron()}</button>
  </div>
  <div style="display:flex;gap:12px;padding:0 12px 12px;flex:none">
    <div class="pn">
      <h3>Sources</h3>
      <div class="r1"><input type="checkbox" checked aria-label="PC screen">{svg_monitor()}<span style="flex:1">PC screen</span><span class="d g"></span><span class="mu" style="font-size:12px">Ready</span></div>
      <div class="r1"><input type="checkbox" checked aria-label="Phone camera">{svg_camera_sm()}<span style="flex:1">Phone camera</span><span class="d g"></span><span class="mu" style="font-size:12px">Connected</span></div>
    </div>
    <div class="pn">
      <h3>Audio</h3>
      <div class="r1"><button class="b sq" aria-label="Mute Phone mic">{svg_mic()}</button><span style="width:84px">Phone mic</span><div class="mt"><i style="width:62%"></i></div><span class="n" style="width:56px;text-align:right">-18 dB</span></div>
      <div class="r1"><button class="b sq" aria-label="Mute Desktop sound">{svg_speaker()}</button><span style="width:84px">Desktop sound</span><div class="mt"><i style="width:45%"></i></div><span class="n" style="width:56px;text-align:right">-24 dB</span></div>
    </div>
  </div>
  <div class="sb"><span class="chip"><span class="d g"></span>Pixel 7 · {svg_usb()} USB · {svg_battery()} <span class="n">82%</span></span><span>Encoder H.264 (NVENC)</span><span>FPS <span class="n">60</span></span><span>Free <span class="n">214 GB</span></span><span>CPU <span class="n">11%</span></span><i></i><a href="#">Open recordings folder</a></div>
</div>
"""
    elif screen_id == "error_banner_dark":
        return f"""
<div class="w theme-dark">
  <div class="tb">{svg_app_cam()}<span>OmniCapture Classic</span><i></i><span class="wb">{svg_min()}</span><span class="wb">{svg_max()}</span><span class="wb close">{svg_close()}</span></div>
  <div class="mb"><button class="m">File</button><button class="m">Capture</button><button class="m">View</button><button class="m">Help</button></div>
  <div class="er">
    {svg_alert()}
    <span>Device disconnected during session. Reconnect USB cable or switch to Wi-Fi.</span>
    <button class="b">Reconnect</button>
    <button class="b sq" aria-label="Dismiss error">{svg_close()}</button>
  </div>
  <div class="pv">
    <div class="sw">
      <div class="st">
        {svg_phone_big()}
        <span style="font-weight:600;font-size:15px">Connect your phone to start</span>
        <button class="b">Scan for devices</button>
        <a class="lk" href="#" style="font-size:13px">How to connect</a>
      </div>
    </div>
  </div>
  <div class="cr">
    <button class="b p" disabled>Start recording</button>
    <span class="mu" style="font-size:12px;width:96px">Connect a phone first</span>
    <div class="sg"><button class="s on" disabled>Screen + Camera</button><button class="s" disabled>Screen only</button><button class="s" disabled>Camera only</button></div>
    <button class="b" disabled><span class="mu">Camera</span> Back {svg_chevron()}</button>
    <button class="b" disabled><span class="mu">Quality</span> 30 fps {svg_chevron()}</button>
    <button class="b" disabled><span class="mu">Format</span> MP4 {svg_chevron()}</button>
  </div>
  <div style="display:flex;gap:12px;padding:0 12px 12px;flex:none">
    <div class="pn">
      <h3>Sources</h3>
      <div class="r1"><input type="checkbox" checked aria-label="PC screen">{svg_monitor()}<span style="flex:1">PC screen</span><span class="d g"></span><span class="mu" style="font-size:12px">Ready</span></div>
      <div class="r1"><input type="checkbox" disabled aria-label="Phone camera">{svg_camera_sm()}<span style="flex:1">Phone camera</span><span class="d"></span><span class="mu" style="font-size:12px">Not connected</span></div>
    </div>
    <div class="pn">
      <h3>Audio</h3>
      <div class="r1"><button class="b sq" aria-label="Mute Phone mic" disabled>{svg_mic()}</button><span style="width:84px">Phone mic</span><div class="mt"><i style="width:0%"></i></div><span class="n mu" style="width:56px;text-align:right">-∞ dB</span></div>
      <div class="r1"><button class="b sq" aria-label="Mute Desktop sound">{svg_speaker()}</button><span style="width:84px">Desktop sound</span><div class="mt"><i style="width:18%"></i></div><span class="n" style="width:56px;text-align:right">-36 dB</span></div>
    </div>
  </div>
  <div class="sb"><span class="chip"><span class="d r"></span>Connection lost</span><i></i><a href="#">Open recordings folder</a></div>
</div>
"""
    elif screen_id == "settings_dialog_dark":
        return f"""
<div class="w theme-dark" style="position:relative">
  <!-- Blurred background main window -->
  <div class="tb" style="opacity:0.35">{svg_app_cam()}<span>OmniCapture Classic</span><i></i><span class="wb">{svg_min()}</span><span class="wb">{svg_max()}</span><span class="wb">{svg_close()}</span></div>
  <div class="mb" style="opacity:0.35"><button class="m">File</button><button class="m">Capture</button><button class="m">View</button><button class="m">Help</button></div>
  <div class="pv" style="opacity:0.35"><div class="sw"><div class="st"></div></div></div>
  <div class="cr" style="opacity:0.35"></div>
  <div class="sb" style="opacity:0.35"></div>

  <!-- Modal Dialog -->
  <div class="modal-overlay">
    <div class="w dl theme-dark" style="width:700px;height:470px">
      <div class="tb">{svg_folder()}<span>Settings</span><i></i><span class="wb close">{svg_close()}</span></div>
      <div style="flex:1;padding:16px 24px">
        <div class="fr"><label>Save folder</label><div class="ip n" style="font-size:12px">C:\\Users\\Rahul\\Videos\\OmniCapture</div><button class="b">{svg_folder()}Browse</button></div>
        <div class="fr"><label>Default quality</label><button class="b"><span class="mu"></span> 30 fps {svg_chevron()}</button></div>
        <div class="fr"><label>Default format</label><button class="b"><span class="mu"></span> MP4 {svg_chevron()}</button></div>
        <div class="fr"><label>Start in tray</label><input type="checkbox" aria-label="Start in tray"></div>
        <div class="fr"><label>Theme</label><div class="sg"><button class="s">System</button><button class="s">Light</button><button class="s on">Dark</button></div></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;padding:12px 24px;border-top:1px solid var(--bd)">
        <button class="b">Cancel</button>
        <button class="b p" style="height:32px;font-size:13px">Save</button>
      </div>
    </div>
  </div>
</div>
"""
    elif screen_id == "recordings_dialog_dark":
        return f"""
<div class="w theme-dark" style="position:relative">
  <!-- Blurred background main window -->
  <div class="tb" style="opacity:0.35">{svg_app_cam()}<span>OmniCapture Classic</span><i></i><span class="wb">{svg_min()}</span><span class="wb">{svg_max()}</span><span class="wb">{svg_close()}</span></div>
  <div class="mb" style="opacity:0.35"><button class="m">File</button><button class="m">Capture</button><button class="m">View</button><button class="m">Help</button></div>
  <div class="pv" style="opacity:0.35"><div class="sw"><div class="st"></div></div></div>
  <div class="cr" style="opacity:0.35"></div>
  <div class="sb" style="opacity:0.35"></div>

  <!-- Modal Dialog -->
  <div class="modal-overlay">
    <div class="w dl theme-dark" style="width:760px;height:470px">
      <div class="tb">{svg_folder()}<span>Recordings</span><i></i><span class="wb close">{svg_close()}</span></div>
      <div style="flex:1">
        <div class="rw h" style="grid-template-columns:1fr 80px 80px 110px"><span>Name</span><span>Duration</span><span>Size</span><span>Date</span></div>
        <div class="rw on" style="grid-template-columns:1fr 80px 80px 110px"><span>Recording 2026-11-28 10-42.mp4</span><span class="n">12:34</span><span class="n">1.2 GB</span><span class="n">28 Nov 2026</span></div>
        <div class="rw" style="grid-template-columns:1fr 80px 80px 110px"><span>Recording 2026-11-27 18-05.mp4</span><span class="n">45:10</span><span class="n">3.9 GB</span><span class="n">27 Nov 2026</span></div>
        <div class="rw" style="grid-template-columns:1fr 80px 80px 110px"><span>Recording 2026-11-25 09-30.mkv</span><span class="n">03:21</span><span class="n">310 MB</span><span class="n">25 Nov 2026</span></div>
        <div class="rw" style="grid-template-columns:1fr 80px 80px 110px"><span>Recording 2026-11-20 21-14.mp4</span><span class="n">28:02</span><span class="n">2.4 GB</span><span class="n">20 Nov 2026</span></div>
      </div>
      <div style="display:flex;gap:8px;padding:12px;border-top:1px solid var(--bd)">
        <button class="b">{svg_play()}Play</button>
        <button class="b">{svg_folder()}Show in Explorer</button>
        <button class="b">{svg_trash()}Delete</button>
        <i style="flex:1"></i>
        <button class="b">Close</button>
      </div>
    </div>
  </div>
</div>
"""
    elif screen_id == "main_disconnected_light":
        return f"""
<div class="w theme-light">
  <div class="tb">{svg_app_cam()}<span>OmniCapture Classic</span><i></i><span class="wb">{svg_min()}</span><span class="wb">{svg_max()}</span><span class="wb close">{svg_close()}</span></div>
  <div class="mb"><button class="m">File</button><button class="m">Capture</button><button class="m">View</button><button class="m">Help</button></div>
  <div class="pv">
    <div class="sw">
      <div class="st">
        {svg_phone_big()}
        <span style="font-weight:600;font-size:15px">Connect your phone to start</span>
        <button class="b">Scan for devices</button>
        <a class="lk" href="#" style="font-size:13px">How to connect</a>
        <div class="zoom-pill">🔍 <span>[−]</span> <span>Fit ▾</span> <span>[＋]</span> <span>[Fit]</span></div>
      </div>
    </div>
  </div>
  <div class="cr">
    <button class="b p" disabled>Start recording</button>
    <span class="mu" style="font-size:12px;width:96px">Connect a phone first</span>
    <div class="sg"><button class="s on" disabled>Screen + Camera</button><button class="s" disabled>Screen only</button><button class="s" disabled>Camera only</button></div>
    <button class="b" disabled><span class="mu">Camera</span> Back {svg_chevron()}</button>
    <button class="b" disabled><span class="mu">Quality</span> 30 fps {svg_chevron()}</button>
    <button class="b" disabled><span class="mu">Format</span> MP4 {svg_chevron()}</button>
  </div>
  <div style="display:flex;gap:12px;padding:0 12px 12px;flex:none">
    <div class="pn">
      <h3>Sources</h3>
      <div class="r1"><input type="checkbox" checked aria-label="PC screen">{svg_monitor()}<span style="flex:1">PC screen</span><span class="d g"></span><span class="mu" style="font-size:12px">Ready</span></div>
      <div class="r1"><input type="checkbox" disabled aria-label="Phone camera">{svg_camera_sm()}<span style="flex:1">Phone camera</span><span class="d"></span><span class="mu" style="font-size:12px">Not connected</span></div>
    </div>
    <div class="pn">
      <h3>Audio</h3>
      <div class="r1"><button class="b sq" aria-label="Mute Phone mic" disabled>{svg_mic()}</button><span style="width:84px">Phone mic</span><div class="mt"><i style="width:0%"></i></div><span class="n mu" style="width:56px;text-align:right">-∞ dB</span></div>
      <div class="r1"><button class="b sq" aria-label="Mute Desktop sound">{svg_speaker()}</button><span style="width:84px">Desktop sound</span><div class="mt"><i style="width:18%"></i></div><span class="n" style="width:56px;text-align:right">-36 dB</span></div>
    </div>
  </div>
  <div class="sb"><span class="chip"><span class="d"></span>No device connected</span><i></i><a href="#">Open recordings folder</a></div>
</div>
"""
    elif screen_id == "recording_light":
        return f"""
<div class="w theme-light">
  <div class="tb">{svg_app_cam()}<span>OmniCapture Classic</span><i></i><span class="wb">{svg_min()}</span><span class="wb">{svg_max()}</span><span class="wb close">{svg_close()}</span></div>
  <div class="mb"><button class="m">File</button><button class="m">Capture</button><button class="m">View</button><button class="m">Help</button></div>
  <div class="pv">
    <div class="sw">
      <div class="st">
        {svg_cam_big()}
        <span style="font-size:13px">Phone camera preview</span>
        <div style="position:absolute;left:12px;top:12px;display:flex;gap:8px;align-items:center;font-size:12px;color:#F2F2F2"><span class="d r"></span>REC <span class="n">00:12:34</span></div>
        <div class="zoom-pill">🔍 <span>[−]</span> <span>100% ▾</span> <span>[＋]</span> <span>[Fit]</span></div>
      </div>
    </div>
  </div>
  <div class="cr">
    <button class="b p r"><span class="d" style="background:#fff"></span>Stop recording <span class="n">00:12:34</span></button>
    <div class="sg"><button class="s on" disabled>Screen + Camera</button><button class="s" disabled>Screen only</button><button class="s" disabled>Camera only</button></div>
    <button class="b" disabled><span class="mu">Camera</span> Back {svg_chevron()}</button>
    <button class="b" disabled><span class="mu">Quality</span> 30 fps {svg_chevron()}</button>
    <button class="b" disabled><span class="mu">Format</span> MP4 {svg_chevron()}</button>
  </div>
  <div style="display:flex;gap:12px;padding:0 12px 12px;flex:none">
    <div class="pn">
      <h3>Sources</h3>
      <div class="r1"><input type="checkbox" checked aria-label="PC screen">{svg_monitor()}<span style="flex:1">PC screen</span><span class="d g"></span><span class="mu" style="font-size:12px">Ready</span></div>
      <div class="r1"><input type="checkbox" checked aria-label="Phone camera">{svg_camera_sm()}<span style="flex:1">Phone camera</span><span class="d g"></span><span class="mu" style="font-size:12px">Connected</span></div>
    </div>
    <div class="pn">
      <h3>Audio</h3>
      <div class="r1"><button class="b sq" aria-label="Mute Phone mic">{svg_mic()}</button><span style="width:84px">Phone mic</span><div class="mt"><i style="width:62%"></i></div><span class="n" style="width:56px;text-align:right">-18 dB</span></div>
      <div class="r1"><button class="b sq" aria-label="Mute Desktop sound">{svg_speaker()}</button><span style="width:84px">Desktop sound</span><div class="mt"><i style="width:45%"></i></div><span class="n" style="width:56px;text-align:right">-24 dB</span></div>
    </div>
  </div>
  <div class="sb"><span class="chip"><span class="d g"></span>Pixel 7 · {svg_usb()} USB · {svg_battery()} <span class="n">82%</span></span><span>Encoder H.264 (NVENC)</span><span>FPS <span class="n">60</span></span><span>Free <span class="n">214 GB</span></span><span>CPU <span class="n">11%</span></span><i></i><a href="#">Open recordings folder</a></div>
</div>
"""
    return ""

ALL_SCREENS = [
    ("classic_screen_01_main_disconnected_dark", "Main window, no device (dark)", "main_disconnected_dark"),
    ("classic_screen_02_connected_idle_dark", "Main window, connected (dark)", "connected_idle_dark"),
    ("classic_screen_03_recording_dark", "Main window, recording (dark)", "recording_dark"),
    ("classic_screen_04_error_banner_dark", "Error banner (dark)", "error_banner_dark"),
    ("classic_screen_05_settings_dialog_dark", "Settings dialog (dark)", "settings_dialog_dark"),
    ("classic_screen_06_recordings_dialog_dark", "Recordings dialog (dark)", "recordings_dialog_dark"),
    ("classic_screen_07_main_disconnected_light", "Main window, no device (light)", "main_disconnected_light"),
    ("classic_screen_08_recording_light", "Main window, recording (light)", "recording_light")
]

# Generate standalone HTML files for capturing 1100x650 PNGs
for slug, title, screen_id in ALL_SCREENS:
    html_content = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<style>
{SHARED_CSS}
body {{ width: 1100px; height: 650px; overflow: hidden; background: #000; margin: 0; padding: 0; }}
</style>
</head>
<body>
{get_screen_html_raw(screen_id)}
</body>
</html>
"""
    temp_html = os.path.join(SCREENSHOTS_DIR, f"{slug}.html")
    with open(temp_html, "w", encoding="utf-8") as f:
        f.write(html_content)

    png_path = os.path.join(SCREENSHOTS_DIR, f"{slug}.png")
    brain_png = os.path.join(BRAIN_DIR, f"{slug}.png")
    
    # Run Chrome headless to take exact 1100x650 screenshot
    cmd = [
        CHROME_PATH,
        "--headless",
        "--disable-gpu",
        "--hide-scrollbars",
        f"--window-size=1100,650",
        f"--screenshot={png_path}",
        temp_html
    ]
    subprocess.run(cmd, check=True)
    shutil.copy2(png_path, brain_png)
    print(f"Captured {slug}.png (1100x650)")

# Now generate the unified single-file HTML export under 800 KB
UNIFIED_EXPORT_HTML = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>OmniCapture Classic — Complete Design Handoff Export</title>
<style>
{SHARED_CSS}

/* Unified Export Navigation & Stage Container */
body {{
  background: #0D0E12;
  color: #F2F2F2;
  font-family: 'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif;
  padding: 24px;
}}
.nav-header {{
  max-width: 1100px;
  margin: 0 auto 20px auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}}
.nav-header h1 {{
  font-size: 20px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 10px;
}}
.tab-pills {{
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  background: #181920;
  padding: 6px;
  border-radius: 8px;
  border: 1px solid #2B2D38;
}}
.tab-pill {{
  padding: 6px 14px;
  border-radius: 6px;
  font-size: 12px;
  color: #A6A6A6;
  text-decoration: none;
  background: transparent;
  border: 1px solid transparent;
  transition: all 0.15s ease;
}}
.tab-pill:hover {{
  color: #FFFFFF;
  background: #252733;
}}
.tab-pill.active {{
  background: #2563EB;
  color: #FFFFFF;
  font-weight: 600;
  border-color: #3B82F6;
}}
.artboard-stage {{
  max-width: 1100px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 40px;
}}
.artboard-card {{
  border-radius: 10px;
  border: 1px solid #262833;
  background: #14151C;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: 0 12px 36px rgba(0,0,0,0.4);
}}
.artboard-title {{
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 14px;
  font-weight: 600;
  color: #A6A6A6;
}}
.artboard-title span.dim {{
  font-family: 'Cascadia Mono', Consolas, monospace;
  font-size: 11px;
  color: #6B7280;
}}
.artboard-viewport {{
  width: 1100px;
  height: 650px;
  overflow: hidden;
  border-radius: 6px;
  position: relative;
}}
</style>
</head>
<body>

<div class="nav-header">
  <h1>{svg_app_cam()} OmniCapture Classic — Complete Design Handoff Export</h1>
  <div class="tab-pills">
    <a class="tab-pill active" href="#screen1">1. Disconnected (Dark)</a>
    <a class="tab-pill" href="#screen2">2. Connected Idle (Dark)</a>
    <a class="tab-pill" href="#screen3">3. Recording (Dark)</a>
    <a class="tab-pill" href="#screen4">4. Error State (Dark)</a>
    <a class="tab-pill" href="#screen5">5. Settings Dialog (Dark)</a>
    <a class="tab-pill" href="#screen6">6. Recordings Dialog (Dark)</a>
    <a class="tab-pill" href="#screen7">7. Disconnected (Light)</a>
    <a class="tab-pill" href="#screen8">8. Recording (Light)</a>
  </div>
</div>

<div class="artboard-stage">
  <div class="artboard-card" id="screen1">
    <div class="artboard-title">
      <span>Screen 1: Main Window — No Device (Dark Theme)</span>
      <span class="dim">1100 × 650 px</span>
    </div>
    <div class="artboard-viewport">{get_screen_html_raw("main_disconnected_dark")}</div>
  </div>

  <div class="artboard-card" id="screen2">
    <div class="artboard-title">
      <span>Screen 2: Main Window — Connected Idle (Dark Theme)</span>
      <span class="dim">1100 × 650 px</span>
    </div>
    <div class="artboard-viewport">{get_screen_html_raw("connected_idle_dark")}</div>
  </div>

  <div class="artboard-card" id="screen3">
    <div class="artboard-title">
      <span>Screen 3: Main Window — Active Recording (Dark Theme)</span>
      <span class="dim">1100 × 650 px</span>
    </div>
    <div class="artboard-viewport">{get_screen_html_raw("recording_dark")}</div>
  </div>

  <div class="artboard-card" id="screen4">
    <div class="artboard-title">
      <span>Screen 4: Main Window — Error Banner Reconnect (Dark Theme)</span>
      <span class="dim">1100 × 650 px</span>
    </div>
    <div class="artboard-viewport">{get_screen_html_raw("error_banner_dark")}</div>
  </div>

  <div class="artboard-card" id="screen5">
    <div class="artboard-title">
      <span>Screen 5: Settings Dialog Modal (Dark Theme)</span>
      <span class="dim">1100 × 650 px (Modal: 700 × 470 px)</span>
    </div>
    <div class="artboard-viewport">{get_screen_html_raw("settings_dialog_dark")}</div>
  </div>

  <div class="artboard-card" id="screen6">
    <div class="artboard-title">
      <span>Screen 6: Recordings Library Modal (Dark Theme)</span>
      <span class="dim">1100 × 650 px (Modal: 760 × 470 px)</span>
    </div>
    <div class="artboard-viewport">{get_screen_html_raw("recordings_dialog_dark")}</div>
  </div>

  <div class="artboard-card" id="screen7">
    <div class="artboard-title">
      <span>Screen 7: Main Window — No Device (Light Theme)</span>
      <span class="dim">1100 × 650 px</span>
    </div>
    <div class="artboard-viewport">{get_screen_html_raw("main_disconnected_light")}</div>
  </div>

  <div class="artboard-card" id="screen8">
    <div class="artboard-title">
      <span>Screen 8: Main Window — Active Recording (Light Theme)</span>
      <span class="dim">1100 × 650 px</span>
    </div>
    <div class="artboard-viewport">{get_screen_html_raw("recording_light")}</div>
  </div>
</div>

</body>
</html>
"""

export_file = os.path.join(DOCS_DIR, "omnicapture_classic_design_export.html")
brain_export_file = os.path.join(BRAIN_DIR, "omnicapture_classic_design_export.html")

with open(export_file, "w", encoding="utf-8") as f:
    f.write(UNIFIED_EXPORT_HTML)
shutil.copy2(export_file, brain_export_file)

size_bytes = os.path.getsize(export_file)
print(f"Exported unified HTML: {export_file} ({size_bytes} bytes, {size_bytes/1024:.2f} KB)")
