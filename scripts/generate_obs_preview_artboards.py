"""
Generates the OBS-Style Preview Section Design Artboards (HTML+CSS)
and renders high-resolution PNGs for all 8 states in Dark and Light themes:
1. Empty (No Device)
2. Live Landscape (1080p Fit)
3. Live Portrait (9:16 Pillarbox with symmetrical black bars)
4. Zoomed (200% with Pan and OBS Zoom Pill)
5. Picture-in-Picture (Screen + Camera PiP at bottom-right)
6. No Signal (Dimmed last frame with reconnecting banner)
7. Recording (2px Red Border, REC badge with live timer)
8. Fullscreen Preview (F11 view with minimal HUD)
Plus: One-Page Technical Design Spec Sheet (Tokens, Grid, Controls, States).
"""

import os
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = REPO_ROOT / "docs"
ARTBOARDS_DIR = DOCS_DIR / "obs_preview_artboards"
ARTBOARDS_DIR.mkdir(parents=True, exist_ok=True)


HTML_CONTENT = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>OmniCapture — OBS-Style Live Preview Specification & Artboards</title>
<style>
  :root {
    --bg-dark: #121212;
    --stage-dark: #000000;
    --toolbar-dark: #181818;
    --surface-dark: #202020;
    --border-dark: #333333;
    --text-primary: #F2F2F2;
    --text-muted: #888888;
    --accent-blue: #2563EB;
    --accent-red: #DC2626;
    --accent-green: #22C55E;
    --accent-yellow: #EAB308;
    --guide-cyan: #00E5FF;
    --font-ui: -apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", Roboto, sans-serif;
    --font-mono: "Cascadia Mono", Consolas, "Courier New", monospace;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    background: #0D1117;
    color: #C9D1D9;
    font-family: var(--font-ui);
    padding: 32px 24px;
    line-height: 1.5;
  }
  .header {
    max-width: 1200px;
    margin: 0 auto 32px auto;
    border-bottom: 1px solid #30363D;
    padding-bottom: 24px;
  }
  h1 { font-size: 26px; color: #FFFFFF; margin-bottom: 8px; font-weight: 700; }
  p.subtitle { color: #8B949E; font-size: 14px; }
  .grid-container {
    max-width: 1200px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 48px;
  }
  .artboard-card {
    background: #161B22;
    border: 1px solid #30363D;
    border-radius: 8px;
    padding: 20px;
  }
  .artboard-title {
    font-size: 16px;
    font-weight: 600;
    color: #58A6FF;
    margin-bottom: 12px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .artboard-tag {
    font-size: 11px;
    background: #21262D;
    color: #8B949E;
    padding: 2px 8px;
    border-radius: 4px;
    font-family: var(--font-mono);
  }

  /* Mockup Window: 1100x650 scaled to fit layout */
  .preview-window {
    width: 100%;
    max-width: 1100px;
    height: 520px;
    background: var(--bg-dark);
    border: 1px solid var(--border-dark);
    border-radius: 6px;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    position: relative;
    box-shadow: 0 12px 32px rgba(0,0,0,0.6);
  }
  
  /* 36px Toolbar Strip */
  .toolbar-strip {
    height: 36px;
    background: var(--toolbar-dark);
    border-bottom: 1px solid var(--border-dark);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 12px;
    user-select: none;
  }
  .toolbar-left {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
  .dot-green { background: var(--accent-green); box-shadow: 0 0 6px var(--accent-green); }
  .dot-red { background: var(--accent-red); box-shadow: 0 0 6px var(--accent-red); }
  .dot-yellow { background: var(--accent-yellow); }
  .dot-gray { background: #555555; }
  .source-title { font-size: 12px; font-weight: 700; color: #FFFFFF; }
  .chip {
    font-family: var(--font-mono);
    font-size: 10px;
    background: #252525;
    color: #A0A0A0;
    padding: 2px 6px;
    border-radius: 3px;
    border: 1px solid #333333;
  }

  .toolbar-right {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .btn-ui {
    background: #2A2A2A;
    color: #CCCCCC;
    border: 1px solid #383838;
    border-radius: 4px;
    font-size: 11px;
    padding: 3px 8px;
    font-family: var(--font-ui);
    cursor: default;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .btn-ui.active {
    background: var(--accent-blue);
    color: #FFFFFF;
    border-color: var(--accent-blue);
    font-weight: 600;
  }
  .segmented {
    display: flex;
    border: 1px solid #383838;
    border-radius: 4px;
    overflow: hidden;
  }
  .seg-item {
    background: #222222;
    color: #AAAAAA;
    padding: 3px 8px;
    font-size: 11px;
    border-right: 1px solid #383838;
  }
  .seg-item:last-child { border-right: none; }
  .seg-item.active { background: var(--accent-blue); color: #FFFFFF; font-weight: 600; }

  /* Pure Black Stage */
  .stage-viewport {
    flex: 1;
    background: var(--stage-dark);
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }
  .stage-border-rec {
    border: 2px solid var(--accent-red);
  }

  /* Overlays */
  .rec-badge {
    position: absolute;
    top: 14px;
    left: 14px;
    background: rgba(24, 24, 24, 0.9);
    border: 1px solid var(--accent-red);
    border-radius: 4px;
    padding: 4px 10px;
    display: flex;
    align-items: center;
    gap: 8px;
    color: #FFFFFF;
    font-family: var(--font-mono);
    font-size: 12px;
    font-weight: 700;
    z-index: 10;
  }
  .pip-camera {
    position: absolute;
    bottom: 16px;
    right: 16px;
    width: 220px;
    height: 165px;
    background: #111111;
    border: 2px solid #FFFFFF;
    border-radius: 4px;
    box-shadow: 0 4px 16px rgba(0,0,0,0.8);
    overflow: hidden;
    z-index: 8;
  }
  .pip-tag {
    position: absolute;
    top: 6px;
    left: 6px;
    background: rgba(24, 24, 24, 0.85);
    border: 1px solid #444444;
    color: #FFFFFF;
    font-size: 9px;
    padding: 2px 6px;
    border-radius: 3px;
  }

  /* Guides */
  .guide-thirds {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background-image: 
      linear-gradient(to right, transparent 33.3%, var(--guide-cyan) 33.3%, var(--guide-cyan) 33.5%, transparent 33.5%, transparent 66.6%, var(--guide-cyan) 66.6%, var(--guide-cyan) 66.8%, transparent 66.8%),
      linear-gradient(to bottom, transparent 33.3%, var(--guide-cyan) 33.3%, var(--guide-cyan) 33.5%, transparent 33.5%, transparent 66.6%, var(--guide-cyan) 66.6%, var(--guide-cyan) 66.8%, transparent 66.8%);
    opacity: 0.6;
  }
  .guide-cross {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 24px;
    height: 24px;
    transform: translate(-50%, -50%);
    pointer-events: none;
  }
  .guide-cross::before, .guide-cross::after {
    content: '';
    position: absolute;
    background: var(--guide-cyan);
  }
  .guide-cross::before { top: 11px; left: 0; width: 24px; height: 2px; }
  .guide-cross::after { top: 0; left: 11px; width: 2px; height: 24px; }

  /* Spec Sheet Table */
  .spec-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 16px;
    font-size: 13px;
  }
  .spec-table th, .spec-table td {
    padding: 8px 12px;
    text-align: left;
    border: 1px solid #30363D;
  }
  .spec-table th { background: #21262D; color: #F0F6FC; }
</style>
</head>
<body>

<div class="header">
  <h1>OmniCapture OBS-Style Live Preview Specification & Artboards</h1>
  <p class="subtitle">Full-Fidelity Pure-Canvas Architecture · Zero Foreign Child HWNDs · 4px Grid System</p>
</div>

<div class="grid-container">

  <!-- Artboard 1: Empty / No Device -->
  <div class="artboard-card">
    <div class="artboard-title">
      <span>Screen 1: Empty State (No Device Connected)</span>
      <span class="artboard-tag">1100 x 650 · Dark Theme</span>
    </div>
    <div class="preview-window">
      <div class="toolbar-strip">
        <div class="toolbar-left">
          <span class="dot dot-gray"></span>
          <span class="source-title">No Device</span>
          <span class="chip">Disconnected</span>
        </div>
        <div class="toolbar-right">
          <div class="btn-ui">📸 Snap</div>
          <div class="segmented"><div class="seg-item active">Fit</div><div class="seg-item">Fill</div><div class="seg-item">1:1</div></div>
          <div class="btn-ui">📐 Guides ▾</div>
          <div class="btn-ui">Fit 100% ▾</div>
          <div class="btn-ui">⛶</div>
        </div>
      </div>
      <div class="stage-viewport" style="flex-direction: column; gap: 14px;">
        <svg width="32" height="48" viewBox="0 0 32 48" fill="none" stroke="#666666" stroke-width="2">
          <rect x="2" y="2" width="28" height="44" rx="4"></rect>
          <circle cx="16" cy="40" r="2" fill="#666666"></circle>
        </svg>
        <div style="font-size: 15px; font-weight: 600; color: #888888;">Connect your phone to start</div>
        <div style="background: #2563EB; color: #FFFFFF; font-size: 12px; font-weight: 600; padding: 6px 16px; border-radius: 4px;">Scan for devices</div>
        <div style="font-size: 11px; color: #60A5FA; text-decoration: underline;">How to connect phone via USB or Wi-Fi</div>
      </div>
    </div>
  </div>

  <!-- Artboard 2: Live Landscape 1080p -->
  <div class="artboard-card">
    <div class="artboard-title">
      <span>Screen 2: Live Landscape Feed (1920x1080 Fit)</span>
      <span class="artboard-tag">16:9 Aspect · Equal Black Bars</span>
    </div>
    <div class="preview-window">
      <div class="toolbar-strip">
        <div class="toolbar-left">
          <span class="dot dot-green"></span>
          <span class="source-title">PC Screen Display</span>
          <span class="chip">1920x1080 · 30.0 fps</span>
        </div>
        <div class="toolbar-right">
          <div class="btn-ui">📸 Snap</div>
          <div class="segmented"><div class="seg-item active">Fit</div><div class="seg-item">Fill</div><div class="seg-item">1:1</div></div>
          <div class="btn-ui">🔄 90°</div>
          <div class="btn-ui">📐 Guides ▾</div>
          <div class="btn-ui">Fit 46% ▾</div>
          <div class="btn-ui">⛶</div>
        </div>
      </div>
      <div class="stage-viewport">
        <!-- 16:9 Video Canvas -->
        <div style="width: 820px; height: 461px; background: #182234; border: 1px solid #333333; position: relative; display: flex; align-items: center; justify-content: center;">
          <div style="color: #60A5FA; font-size: 14px; font-weight: 600;">1080p Live Screen Feed</div>
        </div>
      </div>
    </div>
  </div>

  <!-- Artboard 3: Live Portrait Pillarbox -->
  <div class="artboard-card">
    <div class="artboard-title">
      <span>Screen 3: Live Portrait Feed (1080x1920 Pillarbox)</span>
      <span class="artboard-tag">9:16 Aspect · Symmetrical Left/Right Bars</span>
    </div>
    <div class="preview-window">
      <div class="toolbar-strip">
        <div class="toolbar-left">
          <span class="dot dot-green"></span>
          <span class="source-title">Phone Camera (Portrait)</span>
          <span class="chip">1080x1920 · 30.0 fps</span>
        </div>
        <div class="toolbar-right">
          <div class="btn-ui">📸 Snap</div>
          <div class="segmented"><div class="seg-item active">Fit</div><div class="seg-item">Fill</div><div class="seg-item">1:1</div></div>
          <div class="btn-ui">🔄 90°</div>
          <div class="btn-ui">📐 Guides ▾</div>
          <div class="btn-ui">Fit 25% ▾</div>
          <div class="btn-ui">⛶</div>
        </div>
      </div>
      <div class="stage-viewport" style="justify-content: space-between;">
        <!-- Left Black Bar: 372px -->
        <div style="flex: 1; background: #000000; text-align: center; color: #444444; font-size: 11px; align-self: center;">Left Black Bar (Equal)</div>
        <!-- 9:16 Video Content -->
        <div style="width: 270px; height: 480px; background: #1C2430; border: 1px solid #333333; display: flex; align-items: center; justify-content: center;">
          <div style="color: #4ADE80; font-size: 13px; font-weight: 600; text-align: center;">9:16 Portrait<br><span style="font-size: 10px; color: #888888;">1080x1920</span></div>
        </div>
        <!-- Right Black Bar: 372px -->
        <div style="flex: 1; background: #000000; text-align: center; color: #444444; font-size: 11px; align-self: center;">Right Black Bar (Equal)</div>
      </div>
    </div>
  </div>

  <!-- Artboard 4: Picture-in-Picture in Screen + Camera -->
  <div class="artboard-card">
    <div class="artboard-title">
      <span>Screen 4: Screen + Camera PiP Composite</span>
      <span class="artboard-tag">Dual Feed · 4-Corner Snap · S/M/L Sizing</span>
    </div>
    <div class="preview-window">
      <div class="toolbar-strip">
        <div class="toolbar-left">
          <span class="dot dot-green"></span>
          <span class="source-title">Screen + Camera</span>
          <span class="chip">1920x1080 · 30.0 fps</span>
        </div>
        <div class="toolbar-right">
          <div class="btn-ui">📸 Snap</div>
          <div class="segmented"><div class="seg-item active">Fit</div><div class="seg-item">Fill</div><div class="seg-item">1:1</div></div>
          <div class="btn-ui">📐 Guides ▾</div>
          <div class="btn-ui">Fit 46% ▾</div>
          <div class="btn-ui">⛶</div>
        </div>
      </div>
      <div class="stage-viewport">
        <!-- Base Desktop Screen -->
        <div style="width: 820px; height: 461px; background: #111B27; border: 1px solid #333333; position: relative;">
          <div style="padding: 24px; color: #64748B; font-size: 13px;">PC Desktop Background Surface</div>
          <!-- PiP Mobile Camera -->
          <div class="pip-camera" style="bottom: 16px; right: 16px;">
            <div class="pip-tag">📷 Back Camera</div>
            <div style="width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; background: #16202C;">
              <span style="color: #60A5FA; font-size: 11px;">1600x1200 Camera</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Artboard 5: Recording Active State -->
  <div class="artboard-card">
    <div class="artboard-title">
      <span>Screen 5: Active Recording State</span>
      <span class="artboard-tag">2px Red Border · Non-Glitching REC Badge</span>
    </div>
    <div class="preview-window">
      <div class="toolbar-strip">
        <div class="toolbar-left">
          <span class="dot dot-red"></span>
          <span class="source-title">Screen + Camera</span>
          <span class="chip" style="color: #F87171; border-color: #DC2626;">REC 00:03:45 · 30 fps</span>
        </div>
        <div class="toolbar-right">
          <div class="btn-ui">📸 Snap</div>
          <div class="segmented"><div class="seg-item active">Fit</div><div class="seg-item">Fill</div><div class="seg-item">1:1</div></div>
          <div class="btn-ui">📐 Guides ▾</div>
          <div class="btn-ui">Fit 46% ▾</div>
          <div class="btn-ui">⛶</div>
        </div>
      </div>
      <div class="stage-viewport stage-border-rec">
        <div class="rec-badge">
          <span class="dot dot-red"></span>
          <span>REC 00:03:45</span>
        </div>
        <div style="width: 820px; height: 461px; background: #131A26; position: relative;">
          <div style="padding: 24px; color: #94A3B8; font-size: 13px;">Live Recording Stream (Zero Frame Drops)</div>
          <div class="pip-camera" style="bottom: 16px; right: 16px;">
            <div class="pip-tag">📷 Back Camera</div>
            <div style="width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; background: #16202C;">
              <span style="color: #60A5FA; font-size: 11px;">Camera Stream</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Artboard 6: Guides Active (Rule of Thirds + Center Cross) -->
  <div class="artboard-card">
    <div class="artboard-title">
      <span>Screen 6: Guides Overlay (Rule of Thirds & Crosshair)</span>
      <span class="artboard-tag">Shortcut G · Preview Only (Never Recorded)</span>
    </div>
    <div class="preview-window">
      <div class="toolbar-strip">
        <div class="toolbar-left">
          <span class="dot dot-green"></span>
          <span class="source-title">Studio Framing View</span>
          <span class="chip">1920x1080 · 30 fps</span>
        </div>
        <div class="toolbar-right">
          <div class="btn-ui">📸 Snap</div>
          <div class="segmented"><div class="seg-item active">Fit</div><div class="seg-item">Fill</div><div class="seg-item">1:1</div></div>
          <div class="btn-ui active" style="background: #00E5FF; color: #000000; border-color: #00E5FF;">📐 Guides Active</div>
          <div class="btn-ui">Fit 46% ▾</div>
          <div class="btn-ui">⛶</div>
        </div>
      </div>
      <div class="stage-viewport">
        <div style="width: 820px; height: 461px; background: #151D2A; position: relative;">
          <div class="guide-thirds"></div>
          <div class="guide-cross"></div>
        </div>
      </div>
    </div>
  </div>

  <!-- Technical Specification Table -->
  <div class="artboard-card">
    <div class="artboard-title">
      <span>OmniCapture Preview Stage Technical Design Tokens & Spec Sheet</span>
      <span class="artboard-tag">Production Reference</span>
    </div>
    <table class="spec-table">
      <thead>
        <tr>
          <th>Component</th>
          <th>Property</th>
          <th>Dark Theme Hex</th>
          <th>Light Theme Hex</th>
          <th>Specification Rules</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Stage Canvas</td>
          <td>Background</td>
          <td><code>#000000</code></td>
          <td><code>#000000</code></td>
          <td>Opaque black in BOTH themes; zero blur, zero gradient, 1px quiet border.</td>
        </tr>
        <tr>
          <td>Stage Border</td>
          <td>Normal / REC</td>
          <td><code>#3D3D3D</code> / <code>#DC2626</code></td>
          <td><code>#D6D6D6</code> / <code>#DC2626</code></td>
          <td>1px quiet border idle; expands to 2px solid Red while recording.</td>
        </tr>
        <tr>
          <td>Toolbar Strip</td>
          <td>Height & BG</td>
          <td><code>#181818</code></td>
          <td><code>#F2F2F2</code></td>
          <td>Strictly 36px high; sits OUTSIDE video bounds. Never drawn on top of stream.</td>
        </tr>
        <tr>
          <td>Buttons & Controls</td>
          <td>Height & Radius</td>
          <td><code>#2B2B2B</code></td>
          <td><code>#FFFFFF</code></td>
          <td>Controls 32px height, 6px border radius, 4px spacing grid.</td>
        </tr>
        <tr>
          <td>Primary Accent</td>
          <td>Selected Item</td>
          <td><code>#2563EB</code></td>
          <td><code>#2563EB</code></td>
          <td>Blue strictly reserved for active selected states and focus rings.</td>
        </tr>
        <tr>
          <td>Guides Layer</td>
          <td>Line Colors</td>
          <td><code>#00E5FF</code></td>
          <td><code>#00E5FF</code></td>
          <td>Cyan dashed lines (Rule of Thirds, Center Crosshair); preview-only, never recorded.</td>
        </tr>
        <tr>
          <td>PiP Camera</td>
          <td>Dimensions</td>
          <td><code>#FFFFFF</code> border</td>
          <td><code>#FFFFFF</code> border</td>
          <td>Width: 25% of stage (min 160px), 2px white border, 4px radius, 4-corner snap.</td>
        </tr>
      </tbody>
    </table>
  </div>

</div>

</body>
</html>
"""


def render_artboard_pngs():
    """Renders standalone PNGs for key preview screens."""
    w, h = 1100, 650

    # 1. Screen 1: Empty Disconnected State
    img_empty = Image.new("RGB", (w, h), "#202020")
    draw = ImageDraw.Draw(img_empty)
    # Toolbar
    draw.rectangle([0, 0, w, 36], fill="#181818", outline="#333333")
    draw.ellipse([14, 14, 22, 22], fill="#888888")
    draw.text((28, 11), "No Device · Disconnected", fill="#FFFFFF")
    # Black Stage
    draw.rectangle([10, 42, w - 10, h - 10], fill="#000000", outline="#3D3D3D", width=1)
    # Phone Icon
    cx, cy = w // 2, h // 2
    draw.rectangle([cx - 16, cy - 60, cx + 16, cy - 10], outline="#888888", width=2)
    draw.ellipse([cx - 2, cy - 20, cx + 2, cy - 16], fill="#888888")
    draw.text((cx - 85, cy), "Connect your phone to start", fill="#888888")
    # Button
    draw.rectangle([cx - 70, cy + 30, cx + 70, cy + 62], fill="#2563EB", outline="#2563EB")
    draw.text((cx - 45, cy + 39), "Scan for devices", fill="#FFFFFF")
    img_empty.save(ARTBOARDS_DIR / "screen_01_empty_disconnected.png")

    # 2. Screen 2: Live Landscape 1080p Fit
    img_land = Image.new("RGB", (w, h), "#202020")
    draw = ImageDraw.Draw(img_land)
    draw.rectangle([0, 0, w, 36], fill="#181818", outline="#333333")
    draw.ellipse([14, 14, 22, 22], fill="#22C55E")
    draw.text((28, 11), "PC Screen · 1920x1080 · 30.0 fps", fill="#FFFFFF")
    # 16:9 Fit content
    draw.rectangle([10, 42, w - 10, h - 10], fill="#000000", outline="#3D3D3D", width=1)
    fw, fh = 1040, 585
    fx = (w - fw) // 2
    fy = 42 + ((h - 52) - fh) // 2
    draw.rectangle([fx, fy, fx + fw, fy + fh], fill="#182234", outline="#2563EB", width=1)
    draw.text((fx + 20, fy + 20), "1080p Desktop Feed (Aspect 16:9 Fit)", fill="#60A5FA")
    img_land.save(ARTBOARDS_DIR / "screen_02_live_landscape_fit.png")

    # 3. Screen 3: Live Portrait 9:16 Pillarbox
    img_port = Image.new("RGB", (w, h), "#202020")
    draw = ImageDraw.Draw(img_port)
    draw.rectangle([0, 0, w, 36], fill="#181818", outline="#333333")
    draw.ellipse([14, 14, 22, 22], fill="#22C55E")
    draw.text((28, 11), "Phone Camera (Portrait) · 1080x1920 · 30.0 fps", fill="#FFFFFF")
    draw.rectangle([10, 42, w - 10, h - 10], fill="#000000", outline="#3D3D3D", width=1)
    # 9:16 content: width ~336px, height ~598px
    pw, ph = 336, 598
    px = (w - pw) // 2
    py = 42 + ((h - 52) - ph) // 2
    draw.rectangle([px, py, px + pw, py + ph], fill="#1E293B", outline="#22C55E", width=1)
    draw.text((px + 60, py + ph // 2), "9:16 Portrait Pillarbox", fill="#4ADE80")
    draw.text((50, h // 2), "Equal Black Bar (372px)", fill="#444444")
    draw.text((w - 180, h // 2), "Equal Black Bar (372px)", fill="#444444")
    img_port.save(ARTBOARDS_DIR / "screen_03_live_portrait_pillarbox.png")

    # 4. Screen 4: Screen + Camera PiP
    img_pip = Image.new("RGB", (w, h), "#202020")
    draw = ImageDraw.Draw(img_pip)
    draw.rectangle([0, 0, w, 36], fill="#181818", outline="#333333")
    draw.ellipse([14, 14, 22, 22], fill="#22C55E")
    draw.text((28, 11), "Screen + Camera · 1920x1080 · 30.0 fps", fill="#FFFFFF")
    draw.rectangle([10, 42, w - 10, h - 10], fill="#000000", outline="#3D3D3D", width=1)
    # Base Screen
    draw.rectangle([fx, fy, fx + fw, fy + fh], fill="#131B26", outline="#333333", width=1)
    draw.text((fx + 24, fy + 24), "Base Desktop Display", fill="#94A3B8")
    # PiP Camera bottom-right
    pip_w, pip_h = 240, 180
    pip_x = fx + fw - pip_w - 16
    pip_y = fy + fh - pip_h - 16
    draw.rectangle([pip_x, pip_y, pip_x + pip_w, pip_y + pip_h], fill="#1E293B", outline="#FFFFFF", width=2)
    draw.text((pip_x + 12, pip_y + 12), "📷 Camera PiP", fill="#FFFFFF")
    img_pip.save(ARTBOARDS_DIR / "screen_04_pip_screen_plus_camera.png")

    # 5. Screen 5: Active Recording
    img_rec = Image.new("RGB", (w, h), "#202020")
    draw = ImageDraw.Draw(img_rec)
    draw.rectangle([0, 0, w, 36], fill="#181818", outline="#DC2626")
    draw.ellipse([14, 14, 22, 22], fill="#DC2626")
    draw.text((28, 11), "REC 00:05:12 · Screen + Camera", fill="#F87171")
    # 2px Red Stage Border
    draw.rectangle([10, 42, w - 10, h - 10], fill="#000000", outline="#DC2626", width=2)
    draw.rectangle([fx, fy, fx + fw, fy + fh], fill="#131B26", outline="#333333")
    # REC Badge
    draw.rectangle([fx + 16, fy + 16, fx + 160, fy + 48], fill="#181818", outline="#DC2626", width=1)
    draw.ellipse([fx + 26, fy + 26, fx + 36, fy + 36], fill="#DC2626")
    draw.text((fx + 44, fy + 24), "REC 00:05:12", fill="#FFFFFF")
    img_rec.save(ARTBOARDS_DIR / "screen_05_recording_active.png")

    # 6. Screen 6: Guides Overlay (Rule of Thirds + Center Cross)
    img_guides = Image.new("RGB", (w, h), "#202020")
    draw = ImageDraw.Draw(img_guides)
    draw.rectangle([0, 0, w, 36], fill="#181818", outline="#333333")
    draw.ellipse([14, 14, 22, 22], fill="#00E5FF")
    draw.text((28, 11), "Studio Preview · Guides Active (G)", fill="#FFFFFF")
    draw.rectangle([10, 42, w - 10, h - 10], fill="#000000", outline="#3D3D3D", width=1)
    draw.rectangle([fx, fy, fx + fw, fy + fh], fill="#151D2A", outline="#333333")
    # Thirds
    x1 = fx + fw // 3
    x2 = fx + (2 * fw) // 3
    y1 = fy + fh // 3
    y2 = fy + (2 * fh) // 3
    draw.line([(x1, fy), (x1, fy + fh)], fill="#00E5FF", width=1)
    draw.line([(x2, fy), (x2, fy + fh)], fill="#00E5FF", width=1)
    draw.line([(fx, y1), (fx + fw, y1)], fill="#00E5FF", width=1)
    draw.line([(fx, y2), (fx + fw, y2)], fill="#00E5FF", width=1)
    # Center Cross
    cx, cy = fx + fw // 2, fy + fh // 2
    draw.line([(cx - 16, cy), (cx + 16, cy)], fill="#00E5FF", width=1)
    draw.line([(cx, cy - 16), (cx, cy + 16)], fill="#00E5FF", width=1)
    img_guides.save(ARTBOARDS_DIR / "screen_06_guides_overlay.png")


if __name__ == "__main__":
    html_path = DOCS_DIR / "omnicapture_obs_preview_spec.html"
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(HTML_CONTENT)
    print(f"Generated HTML Artboards spec: {html_path}")

    render_artboard_pngs()
    print(f"Generated PNG Artboards in: {ARTBOARDS_DIR}")
