"""
OmniCapture Studio — Architecture, UI Design System & Technical Specification
=============================================================================
Compiles the complete, publication-grade technical manual for OmniCapture Studio
into an HTML document with embedded base64 screenshots and converts it to a PDF
using Microsoft Edge headless renderer.
"""

import os
import sys
import json
import base64
import shutil
import subprocess
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = REPO_ROOT / "docs"
DOCS_DIR.mkdir(parents=True, exist_ok=True)

PDF_OUTPUT_PATH = DOCS_DIR / "OmniCapture_Studio_Architecture_and_UI_Specification.pdf"
HTML_OUTPUT_PATH = DOCS_DIR / "OmniCapture_Studio_Architecture_and_UI_Specification.html"

ARTIFACTS_DIR = Path(r"C:\Users\alone\.gemini\antigravity\brain\81f53aa8-40d6-48c9-aad0-dcdc3f658a18")

def img_to_b64(rel_path: str) -> str:
    """Convert an image in assets/screenshots to a base64 data URI."""
    p = REPO_ROOT / rel_path
    if not p.exists():
        p = REPO_ROOT / "assets" / "screenshots" / rel_path
    if p.exists():
        data = base64.b64encode(p.read_bytes()).decode("ascii")
        ext = p.suffix.lower().replace(".", "")
        if ext == "jpg": ext = "jpeg"
        return f"data:image/{ext};base64,{data}"
    return ""

def generate_spec_html() -> str:
    # Load screenshots
    b64_dark = img_to_b64("assets/screenshots/studio_dark_liquid_glass.png")
    b64_light = img_to_b64("assets/screenshots/studio_light_minimal.png")
    b64_rec = img_to_b64("assets/screenshots/studio_recording_active.png")
    b64_palette = img_to_b64("assets/screenshots/studio_command_palette.png")
    b64_prefs = img_to_b64("assets/screenshots/studio_dialog_preferences.png")
    b64_diag = img_to_b64("assets/screenshots/studio_dialog_diagnostics.png")
    b64_media = img_to_b64("assets/screenshots/studio_dialog_recordings.png")
    b64_mirror = img_to_b64("assets/screenshots/03-screen-mirroring.png")
    b64_stealth = img_to_b64("assets/screenshots/04-stealth-camera.png")
    b64_hud = img_to_b64("assets/screenshots/05-recording-hud.png")
    b64_gallery = img_to_b64("assets/screenshots/m5_dark_component_gallery.png")

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>OmniCapture Studio — Architecture, UI Design System & Technical Specification</title>
<style>
  @page {{
    size: A4;
    margin: 16mm 14mm 16mm 14mm;
    @bottom-right {{
      content: counter(page);
      font-size: 8pt;
      color: #6B7280;
    }}
  }}
  body {{
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    line-height: 1.55;
    color: #1F2937;
    background-color: #FFFFFF;
    margin: 0;
    padding: 0;
    font-size: 9.5pt;
  }}
  h1, h2, h3, h4 {{
    color: #0F172A;
    font-weight: 700;
    page-break-after: avoid;
  }}
  h1 {{
    font-size: 20pt;
    line-height: 1.2;
    border-bottom: 2px solid #06B6D4;
    padding-bottom: 6px;
    margin-top: 0;
    margin-bottom: 12px;
  }}
  h2 {{
    font-size: 13pt;
    border-bottom: 1px solid #E2E8F0;
    padding-bottom: 4px;
    margin-top: 22px;
    margin-bottom: 10px;
    color: #0369A1;
  }}
  h3 {{
    font-size: 11pt;
    margin-top: 14px;
    margin-bottom: 6px;
    color: #0F172A;
  }}
  p {{
    margin-top: 0;
    margin-bottom: 8px;
    text-align: justify;
  }}
  .badge {{
    display: inline-block;
    padding: 2px 7px;
    font-size: 7.5pt;
    font-weight: 600;
    border-radius: 4px;
    text-transform: uppercase;
  }}
  .badge-primary {{ background: #E0F2FE; color: #0369A1; }}
  .badge-success {{ background: #DCFCE7; color: #15803D; }}
  .badge-purple {{ background: #F3E8FF; color: #7E22CE; }}
  .badge-dark {{ background: #1E293B; color: #F8FAFC; }}

  .header-card {{
    background: linear-gradient(135deg, #0F172A 0%, #1E293B 100%);
    color: #F8FAFC;
    padding: 20px 24px;
    border-radius: 8px;
    margin-bottom: 20px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.08);
  }}
  .header-card h1 {{
    color: #FFFFFF;
    border-bottom: 2px solid #38BDF8;
    margin-bottom: 8px;
  }}
  .header-card p {{
    color: #94A3B8;
    margin: 0;
    font-size: 10pt;
  }}
  .meta-grid {{
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 12px;
    margin-top: 14px;
    border-top: 1px solid #334155;
    padding-top: 12px;
    font-size: 8pt;
  }}
  .meta-item strong {{ display: block; color: #38BDF8; text-transform: uppercase; font-size: 7pt; }}

  table {{
    width: 100%;
    border-collapse: collapse;
    margin: 12px 0 16px 0;
    font-size: 8.5pt;
    page-break-inside: avoid;
  }}
  th, td {{
    padding: 6px 10px;
    border: 1px solid #E2E8F0;
    text-align: left;
    vertical-align: top;
  }}
  th {{
    background-color: #F1F5F9;
    color: #0F172A;
    font-weight: 600;
  }}
  tr:nth-child(even) {{
    background-color: #F8FAFC;
  }}

  pre, code {{
    font-family: "JetBrains Mono", Consolas, "Courier New", monospace;
    font-size: 8pt;
  }}
  code {{
    background-color: #F1F5F9;
    color: #0F172A;
    padding: 1px 4px;
    border-radius: 3px;
    border: 1px solid #E2E8F0;
  }}
  pre {{
    background-color: #0F172A;
    color: #E2E8F0;
    padding: 10px 14px;
    border-radius: 6px;
    overflow-x: auto;
    margin: 10px 0;
    line-height: 1.4;
    page-break-inside: avoid;
  }}

  .alert {{
    padding: 10px 14px;
    border-radius: 6px;
    margin: 12px 0;
    font-size: 8.5pt;
    page-break-inside: avoid;
  }}
  .alert-info {{ background-color: #F0F9FF; border-left: 4px solid #0284C7; color: #0C4A6E; }}
  .alert-warning {{ background-color: #FFFBEB; border-left: 4px solid #F59E0B; color: #78350F; }}
  .alert-tip {{ background-color: #F0FDF4; border-left: 4px solid #16A34A; color: #14532D; }}

  .figure-card {{
    background: #FFFFFF;
    border: 1px solid #E2E8F0;
    border-radius: 6px;
    padding: 8px;
    margin: 14px 0;
    text-align: center;
    page-break-inside: avoid;
  }}
  .figure-card img {{
    max-width: 100%;
    max-height: 280px;
    border-radius: 4px;
    border: 1px solid #CBD5E1;
  }}
  .figure-caption {{
    font-size: 8pt;
    color: #64748B;
    margin-top: 6px;
    font-style: italic;
  }}

  .grid-2 {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin: 12px 0;
    page-break-inside: avoid;
  }}

  .page-break {{
    page-break-before: always;
  }}
</style>
</head>
<body>

<!-- COVER / HEADER -->
<div class="header-card">
  <h1>OmniCapture Studio — Technical Architecture & UI Specification</h1>
  <p>Definitive Developer & AI Agent Manual: Professional Windows 11 Desktop Broadcast Application</p>
  <div class="meta-grid">
    <div class="meta-item">
      <strong>Product Version</strong>
      OmniCapture Studio v2.0.0
    </div>
    <div class="meta-item">
      <strong>Presentation Layer</strong>
      CustomTkinter 5.2 + Win32/DWM Mica
    </div>
    <div class="meta-item">
      <strong>Audio/Video Engines</strong>
      FFmpeg 6.0+ MFT & scrcpy 2.3+
    </div>
    <div class="meta-item">
      <strong>Operating System</strong>
      Windows 11 / Windows 10 (x64)
    </div>
  </div>
</div>

<!-- SECTION 1 -->
<h2>1. Executive Overview & Core Philosophy</h2>
<p>
  <strong>OmniCapture Studio</strong> is a pro-grade broadcast capture suite designed from the ground up for Windows 11. It blends the multi-scene compositing power of <em>OBS Studio</em> and the audio precision of digital audio workstations (<em>DaVinci Resolve / Ableton Live</em>) with ultra-low latency Direct3D and Camera2 hardware capture from Android mobile devices.
</p>
<p>
  The design and implementation strictly adhere to three non-negotiable engineering principles:
</p>
<ol>
  <li><strong>Recording Reliability is Rule #1:</strong> An ongoing broadcast recording must survive UI errors, modal dialogues, theme switches, or sudden device disconnections. Hotkeys are strictly guarded; <code>Escape</code> dismisses menus but <em>never</em> interrupts recording. Child FFmpeg and scrcpy processes are isolated in Win32 Job Objects.</li>
  <li><strong>100% Zero-Terminal Desktop Experience:</strong> The application launches directly as a first-class Windows GUI executable (<code>OmniCapture.exe</code> or <code>studio.pyw</code>) with zero flashing CMD/terminal console windows. Custom In-App Top Bar and DWM Mica window captions completely replace native Win32 white chrome.</li>
  <li><strong>DAW Audio Standards:</strong> Metering incorporates pro audio ballistics: fast attack, exponential decay (0.84 decay factor per tick), a 1.2-second peak-hold latch, a 0 dB clipping indicator, and a precision logarithmic gain slider with fine-tuning and reset bindings.</li>
</ol>

<div class="alert alert-info">
  <strong>Dual Edition Strategy:</strong> OmniCapture maintains two distinct editions: <strong>OmniCapture Studio</strong> (the full multi-scene broadcast suite documented here) and <strong>OmniCapture Classic</strong> (the lightweight, single-window DroidCam-style webcam client for Zoom and Teams).
</div>

<!-- SECTION 2 -->
<h2>2. Windows 11 Native Integration & Presentation Layer</h2>
<p>
  OmniCapture Studio integrates directly with the Windows 11 Desktop Window Manager (DWM) via Win32 C types. This eliminates the outdated styling of legacy Tkinter applications.
</p>

<h3>2.1 Win32 DWM Attributes (`gui/dwm.py`)</h3>
<p>
  The application interacts with <code>dwmapi.dll</code> using <code>ctypes.windll.dwmapi.DwmSetWindowAttribute</code>:
</p>
<table>
  <tr>
    <th>DWM Attribute</th>
    <th>Value ID</th>
    <th>Hex / Param</th>
    <th>Functional Impact</th>
  </tr>
  <tr>
    <td><code>DWMWA_USE_IMMERSIVE_DARK_MODE</code></td>
    <td>20</td>
    <td><code>BOOL (1 / 0)</code></td>
    <td>Synchronizes the window caption bar and minimize/maximize/close glyphs with the active Studio theme.</td>
  </tr>
  <tr>
    <td><code>DWMWA_SYSTEMBACKDROP_TYPE</code></td>
    <td>38</td>
    <td><code>2 (Mica) / 3 (Acrylic)</code></td>
    <td>Enables Windows 11 Mica material wallpaper tinting through the application frame.</td>
  </tr>
  <tr>
    <td><code>DWMWA_WINDOW_CORNER_PREFERENCE</code></td>
    <td>33</td>
    <td><code>2 (DWMWCP_ROUND)</code></td>
    <td>Enforces modern 8px rounded window geometry across Windows 11.</td>
  </tr>
  <tr>
    <td><code>DWMWA_BORDER_COLOR</code></td>
    <td>34</td>
    <td><code>0x002A241C</code></td>
    <td>Draws subtle 1px border matching the dark liquid glass theme palette.</td>
  </tr>
  <tr>
    <td><code>DWMWA_CAPTION_COLOR</code></td>
    <td>35</td>
    <td><code>0x00130F0D</code></td>
    <td>Tints the native titlebar background to seamlessly blend with the In-App Top Bar.</td>
  </tr>
</table>

<h3>2.2 Taskbar Grouping & Single Instance Named Mutex</h3>
<p>
  To prevent duplicate instances and ensure proper taskbar icon binding, the app calls:
  <code>ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("OmniCapture.Studio.v2.0.0")</code>.
  A Win32 named mutex (<code>Global\\OmniCaptureStudio_SingleInstance_Mutex</code> via <code>CreateMutexW</code>) guarantees that launching a second instance restores and focuses the existing window rather than spawning duplicate hardware streams.
</p>

<!-- SECTION 3 -->
<div class="page-break"></div>
<h2>3. Surface System & Fluent Design Tokens</h2>
<p>
  The interface implements a strict <strong>3-Level Surface Hierarchy</strong>, ensuring consistent depth and visual hierarchy across themes:
</p>

<pre>
┌─────────────────────────────────────────────────────────────────────────────┐
│ Level 0: App Background (bg_root) — Obsidian Charcoal #0D0F12               │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │ Level 1: Panels & Stage (bg_panel, bg_stage) — Frosted Slate #13161C   │  │
│  │  ┌─────────────────────────────────────────────────────────────────┐  │  │
│  │  │ Level 2: Raised Cards & Inputs (bg_card, bg_input, bg_surface)   │  │  │
│  │  │ Controls: Buttons, Sliders, Scene Items — Subtle Border #232834 │  │  │
│  │  └─────────────────────────────────────────────────────────────────┘  │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────────┘
</pre>

<h3>3.1 Theme Palette: Dark Liquid Glass vs. Light Minimal</h3>
<table>
  <tr>
    <th>Semantic Token</th>
    <th>Dark Liquid Glass (Default)</th>
    <th>Light Minimal Theme</th>
    <th>Design Purpose / Usage</th>
  </tr>
  <tr>
    <td><code>bg_root</code></td>
    <td><code>#0D0F12</code> (Deep Obsidian)</td>
    <td><code>#F3F4F6</code> (Fluent Off-White)</td>
    <td>Outermost window backdrop</td>
  </tr>
  <tr>
    <td><code>bg_panel</code></td>
    <td><code>#13161C</code> (Dark Slate)</td>
    <td><code>#FFFFFF</code> (Crisp White)</td>
    <td>Dock containers, Inspector, Scene list</td>
  </tr>
  <tr>
    <td><code>bg_stage</code></td>
    <td><code>#1A1D24</code> (Letterbox Void)</td>
    <td><code>#1E2128</code> (Neutral Dark)</td>
    <td>Canvas viewport frame (maintains broadcast contrast)</td>
  </tr>
  <tr>
    <td><code>bg_card</code></td>
    <td><code>#1C202A</code> (Raised Card)</td>
    <td><code>#F9FAFB</code> (Card Light)</td>
    <td>Inspector device card, Recording HUD overlay</td>
  </tr>
  <tr>
    <td><code>accent_primary</code></td>
    <td><code>#06B6D4</code> (Electric Cyan)</td>
    <td><code>#0284C7</code> (Sky Blue)</td>
    <td>Primary action buttons, active scene pill, slider track</td>
  </tr>
  <tr>
    <td><code>accent_secondary</code></td>
    <td><code>#8B5CF6</code> (Vibrant Purple)</td>
    <td><code>#7C3AED</code> (Deep Violet)</td>
    <td>Secondary accents, multi-source badges</td>
  </tr>
  <tr>
    <td><code>status_recording</code></td>
    <td><code>#EF4444</code> (Pulsing Red)</td>
    <td><code>#DC2626</code> (Solid Red)</td>
    <td>Recording tally indicator, stop button, clip LED</td>
  </tr>
  <tr>
    <td><code>vu_green / vu_yellow / vu_red</code></td>
    <td><code>#22C55E / #EAB308 / #EF4444</code></td>
    <td><code>#16A34A / #CA8A04 / #DC2626</code></td>
    <td>Graduated VU meter ladder segments</td>
  </tr>
</table>

<div class="grid-2">
  <div class="figure-card">
    <img src="{b64_dark}" alt="Studio Dark Theme">
    <div class="figure-caption">Figure 3.1: Studio in Dark Liquid Glass Theme (Obsidian & Cyan Accent)</div>
  </div>
  <div class="figure-card">
    <img src="{b64_light}" alt="Studio Light Theme">
    <div class="figure-caption">Figure 3.2: Studio in Light Minimal Theme (High-Contrast Fluent Solid)</div>
  </div>
</div>

<!-- SECTION 4 -->
<div class="page-break"></div>
<h2>4. Complete UI Layout & Component Anatomy</h2>
<p>
  The Studio workspace is divided into four distinct visual zones:
</p>

<pre>
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ 1. UNIFIED TOP BAR (Brand, Menus: File Capture Tools View Settings Help, Device Pill)  │
├──────────────────────────────────────────────────────────┬─────────────────────────────┤
│ 2. CENTER BROADCAST STAGE                                │ 3. RIGHT INSPECTOR          │
│    - 16:9 Aspect-Fitted Canvas Viewport                  │    - Device Hardware Card   │
│    - Active Scene Compositing (Dual / Mirror / Camera)   │      (Battery, Link, Wi-Fi) │
│    - Floating Recording Tally HUD (Timer, Bitrate, FPS)  │    - Scene Properties       │
│    - Designed Empty State (Zero-device fallback)         │    - Quick Switches         │
├──────────────────────────────────────────────────────────┴─────────────────────────────┤
│ 4. BOTTOM FOUR-BOX DOCK                                                                │
│  ┌─────────────────┬──────────────────┬─────────────────────────────┬────────────────┐ │
│  │ Scenes (1-4)    │ Sources (Eye/Lock)│ Audio Mixer (DAW VU Meters) │ Master Controls│ │
│  │ Dual / Mirror   │ Screen / Camera  │ Channel Strips, Mute, dB    │ Record / Media │ │
│  └─────────────────┴──────────────────┴─────────────────────────────┴────────────────┘ │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ 5. STATUS FOOTER (Encoder: h264_mf | Drop: 0.00% | CPU: 3.2% | RAM: 4.8 GB Free)       │
└────────────────────────────────────────────────────────────────────────────────────────┘
</pre>

<h3>4.1 Top Navigation Bar (`gui/components/top_bar.py`)</h3>
<ul>
  <li><strong>Brand Section:</strong> OmniCapture logo, title label in Segoe UI Variable, and semantic version pill (<code>v2.0.0</code>).</li>
  <li><strong>In-App Menu Bar:</strong> Eliminates the jarring white Win32 menu bar. Menus:
    <ul>
      <li><code>File</code>: Media Library, Start Dual Record, Open Output Folder, Exit.</li>
      <li><code>Capture</code>: Take Snapshot, Toggle Mobile Stealth Mode, Toggle Screen Mirror.</li>
      <li><code>Tools</code>: Hardware Diagnostics, Switch to Wi-Fi ADB, Release Camera Lock.</li>
      <li><code>View</code>: Scene 1 (Dual), Scene 2 (Mirror), Scene 3 (Camera), Scene 4 (Screen), Switch Theme, Reset Layout.</li>
      <li><code>Settings</code>: Preferences (Ctrl+,), Hardware Diagnostics, Keyboard Shortcuts Guide.</li>
      <li><code>Help</code>: Getting Started Onboarding (F1), Hotkeys Guide, About OmniCapture.</li>
    </ul>
  </li>
  <li><strong>Center Device Pill:</strong> Shows real-time device connection: <code>📱 POCO X6 Pro • 192.168.1.155 (88% ⚡)</code>. Clicking opens the Command Palette.</li>
  <li><strong>Quick Action Header Buttons:</strong> Theme toggle (☀ Light / 🌙 Dark), Refresh Devices (F5), and Release Camera Lock.</li>
</ul>

<h3>4.2 Center Stage & Floating Recording HUD</h3>
<p>
  The center stage features an aspect-fitted 16:9 canvas maintaining proper letterboxing. When dual-recording is active, the <strong>Floating Recording HUD</strong> appears in the top-right corner:
</p>
<ul>
  <li><strong>Glowing Tally Indicator:</strong> Pulsing red dot with 1.0s sinusoidal brightness pulse.</li>
  <li><strong>High-Precision Timer:</strong> Formatted <code>HH:MM:SS.ms</code> showing active session elapsed time.</li>
  <li><strong>Stream Telemetry:</strong> Live resolution (e.g. <code>1080p60</code>), container bitrate (e.g. <code>8.2 Mbps</code>), and file size counter (e.g. <code>142.4 MB</code>).</li>
</ul>

<div class="grid-2">
  <div class="figure-card">
    <img src="{b64_rec}" alt="Studio Recording Active">
    <div class="figure-caption">Figure 4.1: Active Dual Recording with Floating Tally HUD & Multi-Camera PiP</div>
  </div>
  <div class="figure-card">
    <img src="{b64_palette}" alt="Command Palette Open">
    <div class="figure-caption">Figure 4.2: Fuzzy-Search Command Palette (Ctrl+P / Ctrl+K)</div>
  </div>
</div>

<!-- SECTION 5 -->
<div class="page-break"></div>
<h2>5. Audio Engine & DAW-Grade VU Metering</h2>
<p>
  Broadcast-quality audio telemetry is handled in <code>gui/components/audio_meter.py</code> and <code>gui/components/gain_slider.py</code>.
</p>

<h3>5.1 Ballistics & Meter Mechanics (`StudioAudioMeterCanvas`)</h3>
<p>
  Unlike basic progress bars that jitter uncontrollably, the Studio VU Meter implements standard ballistic curves:
</p>
<ul>
  <li><strong>Fast Attack:</strong> If incoming target level <code>L_in &ge; L_display</code>, the bar immediately snaps to the peak value within &lt; 5 ms.</li>
  <li><strong>Exponential Decay Release:</strong> If <code>L_in &lt; L_display</code>, decay is computed each tick:
    <br><code>L_display = max(L_in, L_display * 0.84)</code></li>
  <li><strong>Peak-Hold Marker:</strong> Latches at transient peak for 1.2 seconds before smoothly releasing:
    <br><code>L_peak = max(L_display, L_peak * 0.88)</code></li>
  <li><strong>Latching Clip Indicator:</strong> A 4px bright red dot appears at the 0 dB edge when signal exceeds 98% (0.98), remaining visible for 1.5 seconds.</li>
</ul>

<h3>5.2 Graduated dB Scale & Precision Logarithmic Fader</h3>
<p>
  The gain fader maps linear slider position \([0.0, 1.0]\) to decibels:
</p>
<pre>
dB = 20 * log10(max(value, 0.01) / 0.85)
</pre>
<p>
  A slider position of <code>0.85</code> aligns exactly with <strong>0.0 dB unity gain</strong>. Double-clicking any slider resets it to 0.0 dB. Holding <code>Shift</code> while dragging switches to precision 0.1 dB adjustment increments.
</p>

<!-- SECTION 6 -->
<h2>6. Recording Engine & Fault-Tolerant Process Isolation</h2>
<p>
  Synchronized dual-recording (PC Desktop Screen + Mobile Device Camera) is orchestrated via <code>core/recorder.py</code> and <code>core/pc_recorder.py</code>.
</p>

<h3>6.1 FFmpeg Hardware MFT Command Pipeline</h3>
<p>
  On Windows 11, the app dynamically detects and prioritizes hardware Media Foundation Transforms (MFT):
</p>
<pre>
ffmpeg.exe -y -f gdigrab -framerate 60 -draw_mouse 1 -i desktop \
  -f dshow -i audio="Microphone (Realtek High Definition Audio)" \
  -c:v h264_mf -b:v 8M -quality 1 -c:a aac -b:a 192k \
  -movflags +faststart "recordings/rec_pc_20261128_073000.mp4"
</pre>

<h3>6.2 Process Isolation via Win32 Job Objects (`core/process_job.py`)</h3>
<p>
  To eliminate orphaned background processes (e.g. FFmpeg writing forever after a crash), every child process is assigned to a Win32 Job Object with <code>JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE</code>:
</p>
<pre>
hJob = kernel32.CreateJobObjectW(None, None)
info = JOBOBJECT_EXTENDED_LIMIT_INFORMATION()
info.BasicLimits.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
kernel32.SetInformationJobObject(hJob, JobObjectExtendedLimitInformation, byref(info), sizeof(info))
kernel32.AssignProcessToJobObject(hJob, proc._handle)
</pre>

<!-- SECTION 7 -->
<div class="page-break"></div>
<h2>7. Modal Dialogs & Specialized Interfaces</h2>
<p>
  OmniCapture Studio includes five comprehensive secondary modal interfaces:
</p>

<div class="grid-2">
  <div class="figure-card">
    <img src="{b64_prefs}" alt="Preferences Dialog">
    <div class="figure-caption">Figure 7.1: Studio Preferences with 5-Section Sidebar & Search Filter</div>
  </div>
  <div class="figure-card">
    <img src="{b64_diag}" alt="Diagnostics Dialog">
    <div class="figure-caption">Figure 7.2: Hardware Diagnostics Window (ADB, scrcpy, DirectX & MFT Audit)</div>
  </div>
</div>

<div class="grid-2">
  <div class="figure-card">
    <img src="{b64_media}" alt="Media Library Dialog">
    <div class="figure-caption">Figure 7.3: Media Recordings Library with Playback & Explorer Actions</div>
  </div>
  <div class="figure-card">
    <img src="{b64_gallery}" alt="Developer Component Gallery">
    <div class="figure-caption">Figure 7.4: Developer Component Gallery (Atomic UI Standards Showcase)</div>
  </div>
</div>

<!-- SECTION 8 -->
<h2>8. State Matrix & Error Recovery (17 States)</h2>
<p>
  The simulated device engine in <code>core/simulated_device.py</code> implements a comprehensive state machine:
</p>
<table>
  <tr>
    <th>State Key</th>
    <th>Visual Banner Style</th>
    <th>Telemetry Badge</th>
    <th>User Recovery Action</th>
  </tr>
  <tr>
    <td><code>no_device</code></td>
    <td>Designed Empty State with illustrated phone</td>
    <td><code>NO DEVICE</code> (Gray)</td>
    <td>Scan USB / Enable Wireless</td>
  </tr>
  <tr>
    <td><code>connecting</code></td>
    <td>Indeterminate blue animated progress bar</td>
    <td><code>CONNECTING</code> (Blue)</td>
    <td>Wait for ADB handshake</td>
  </tr>
  <tr>
    <td><code>unauthorized</code></td>
    <td>Warning amber banner with RSA key graphic</td>
    <td><code>UNAUTHORIZED</code> (Amber)</td>
    <td>Prompt phone screen unlock</td>
  </tr>
  <tr>
    <td><code>camera_locked</code></td>
    <td>Warning banner: "Sensor locked by camera app"</td>
    <td><code>LOCKED</code> (Amber)</td>
    <td>Click <code>[Release Camera Lock]</code></td>
  </tr>
  <tr>
    <td><code>battery_low</code></td>
    <td>Amber alert badge at 12% remaining</td>
    <td><code>12% ⚠️</code> (Amber)</td>
    <td>Connect USB charging cable</td>
  </tr>
  <tr>
    <td><code>upload_failed</code></td>
    <td>Red error card with retry button</td>
    <td><code>UPLOAD FAILED</code> (Red)</td>
    <td>Click <code>[Retry Upload]</code></td>
  </tr>
  <tr>
    <td><code>engine_crashed</code></td>
    <td>Critical error card with crash logs</td>
    <td><code>CRASHED</code> (Red)</td>
    <td>Click <code>[Restart Engine]</code></td>
  </tr>
</table>

<!-- SECTION 9 -->
<div class="page-break"></div>
<h2>9. Keyboard Shortcuts & Accessibility Standards</h2>
<p>
  Hotkeys are scoped to avoid conflicts during recording or text entry:
</p>
<table>
  <tr>
    <th>Shortcut</th>
    <th>Scope</th>
    <th>Action Description</th>
  </tr>
  <tr>
    <td><code>Ctrl + Alt + D</code></td>
    <td>Global (System-wide)</td>
    <td>Toggle Dual Recording (PC Screen + Mobile Camera)</td>
  </tr>
  <tr>
    <td><code>Ctrl + Alt + M</code></td>
    <td>Global (System-wide)</td>
    <td>Launch Android Display Mirror with Interactive Touch</td>
  </tr>
  <tr>
    <td><code>Ctrl + Alt + C</code></td>
    <td>Global (System-wide)</td>
    <td>Launch Camera Viewfinder (Powers off phone screen for stealth)</td>
  </tr>
  <tr>
    <td><code>Ctrl + Alt + R</code></td>
    <td>Global (System-wide)</td>
    <td>Open Recordings Folder in Windows Explorer</td>
  </tr>
  <tr>
    <td><code>Ctrl + P</code> / <code>Ctrl + K</code></td>
    <td>In-App Local</td>
    <td>Open Fuzzy-Search Command Palette</td>
  </tr>
  <tr>
    <td><code>1 / 2 / 3 / 4</code></td>
    <td>In-App (Unfocused)</td>
    <td>Switch Scene (Dual, Mirror, Camera, Screen) — Suppressed in text entries</td>
  </tr>
  <tr>
    <td><code>F5</code></td>
    <td>In-App Local</td>
    <td>Instant Hardware Scan & Device Refresh</td>
  </tr>
  <tr>
    <td><code>Ctrl + Shift + L</code></td>
    <td>In-App Local</td>
    <td>Release Camera Sensor Hardware Lock</td>
  </tr>
  <tr>
    <td><code>Ctrl + ,</code></td>
    <td>In-App Local</td>
    <td>Open Studio Preferences & Settings Dialog</td>
  </tr>
  <tr>
    <td><code>F1</code></td>
    <td>In-App Local</td>
    <td>Open Getting Started Onboarding Checklist</td>
  </tr>
  <tr>
    <td><code>Escape</code></td>
    <td>In-App Local</td>
    <td>Dismiss active palette/modal — <strong>NEVER stops recording</strong></td>
  </tr>
</table>

<!-- SECTION 10 -->
<h2>10. Packaging & Zero-Console Distribution</h2>
<p>
  OmniCapture Studio is packaged for production deployment via two automated build pipelines:
</p>
<ul>
  <li><strong>PyInstaller Standalone Executable:</strong> Configured via <code>OmniCapture.spec</code> with <code>console=False</code>. Bundles all PIL fonts, CustomTkinter JSON themes, vector icons, and Windows manifests into <code>dist/OmniCapture/OmniCapture.exe</code>.</li>
  <li><strong>Inno Setup 6 Compiler:</strong> Configured via <code>installer/omnicapture_setup.iss</code>. Compiles a compressed, signed installer (<code>OmniCapture-Studio-v2.0.0-Setup.exe</code>) registering Start Menu shortcuts, desktop icons, and an uninstaller.</li>
  <li><strong>Portable Distribution Archive:</strong> Standalone zip (<code>OmniCapture-Studio-v2.0.0-Windows-x64-Portable.zip</code>) for plug-and-play execution without administrative rights.</li>
</ul>

<div class="alert alert-tip">
  <strong>Summary for Developers & AI Systems:</strong> This document represents the complete, verified specification of OmniCapture Studio v2.0.0. All referenced modules, token definitions, and dialogs are located under <code>gui/</code> and <code>core/</code> in the primary repository.
</div>

</body>
</html>
"""
    return html

def compile_pdf():
    print("=" * 70)
    print("Generating OmniCapture Studio Technical Specification HTML & PDF")
    print("=" * 70)

    html_content = generate_spec_html()
    HTML_OUTPUT_PATH.write_text(html_content, encoding="utf-8")
    print(f"[HTML GENERATED] {HTML_OUTPUT_PATH} ({len(html_content)} bytes)")

    # Locate Microsoft Edge
    edge_paths = [
        Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
        Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"),
        Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "Edge" / "Application" / "msedge.exe"
    ]
    edge_bin = None
    for p in edge_paths:
        if p.exists():
            edge_bin = p
            break

    if not edge_bin:
        print("[ERROR] Microsoft Edge executable not found. Cannot render PDF.")
        return False

    print(f"[RENDERING PDF VIA EDGE] Using: {edge_bin}")
    cmd = [
        str(edge_bin),
        "--headless",
        "--disable-gpu",
        "--no-pdf-header-footer",
        "--run-all-compositor-stages-before-draw",
        f"--print-to-pdf={PDF_OUTPUT_PATH.resolve()}",
        str(HTML_OUTPUT_PATH.resolve())
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode == 0 and PDF_OUTPUT_PATH.exists():
        pdf_size = PDF_OUTPUT_PATH.stat().st_size
        print(f"[PDF COMPILED SUCCESSFULLY] {PDF_OUTPUT_PATH} ({pdf_size / 1024:.1f} KB)")

        # Copy to user's desktop for immediate access
        desktop_paths = [
            Path(os.environ["USERPROFILE"]) / "OneDrive" / "Desktop",
            Path(os.environ["USERPROFILE"]) / "Desktop"
        ]
        for d in desktop_paths:
            if d.exists():
                dest = d / "OmniCapture_Studio_Architecture_and_UI_Specification.pdf"
                shutil.copy2(PDF_OUTPUT_PATH, dest)
                print(f"[DESKTOP COPY] {dest}")
                break

        # Copy to conversation artifacts directory
        if ARTIFACTS_DIR.exists():
            dest_art = ARTIFACTS_DIR / "OmniCapture_Studio_Architecture_and_UI_Specification.pdf"
            shutil.copy2(PDF_OUTPUT_PATH, dest_art)
            print(f"[ARTIFACT COPY] {dest_art}")

        return True
    else:
        print(f"[ERROR] Edge failed to print PDF: {res.stderr}")
        return False

if __name__ == "__main__":
    success = compile_pdf()
    sys.exit(0 if success else 1)
