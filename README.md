<div align="center">

  <img src="assets/logo/omnicapture-logo.svg" alt="OmniCapture Logo" width="116" height="116" />

  # OmniCapture Studio

  **Windows x64 desktop studio for Android screen mirroring, live phone virtual webcam, and synchronized local PC + mobile recording.**

  [![Latest Release](https://img.shields.io/badge/Release-v3.0.6%20(R20)-6d5efc?logo=github)](https://github.com/rajvisual/OmniCapture/releases/tag/v3.0.6)
  [![Microsoft Store](https://img.shields.io/badge/Microsoft%20Store-3.0.6.0%20x64-0078d4?logo=microsoft)](docs/MICROSOFT_STORE.md)
  [![CLI Edition](https://img.shields.io/badge/CLI%20Archive-v1.1.0%20(classic--cli)-00d2ff)](https://github.com/rajvisual/OmniCapture/tree/classic-cli)
  [![Platform](https://img.shields.io/badge/Windows-10%20%7C%2011%20(x64)-0066ff)](https://microsoft.com/windows)
  [![License](https://img.shields.io/badge/License-Apache--2.0-brightgreen)](LICENSE)
  [![Privacy Policy](https://img.shields.io/badge/Privacy-100%25%20Local%20%26%20Offline-10b981)](PRIVACY.md)

  <br />

  <img src="assets/banners/omnicapture-social-preview.png" alt="OmniCapture Social Preview Banner" width="100%" />

</div>

---

## Editions

| Edition | Interface | Branch / Tag | Highlights |
| :--- | :--- | :--- | :--- |
| **Version 2 — OmniCapture Studio (`v3.0.6`)** *(Latest & Microsoft Store)* | Electron + React + TypeScript Desktop App (`desktop/`) | [`main`](https://github.com/rajvisual/OmniCapture/tree/main) · [`v3.0.6`](https://github.com/rajvisual/OmniCapture/releases/tag/v3.0.6) | Timed FLV muxing (`liveMux.ts`), 5 capture modes, Live Phone Virtual Webcam (`OmniCapture Camera` + `OBS Virtual Camera`), Camera/Lens calibration, WASAPI + `afftdn` audio tools, R19 Library with `1920×720` paired export, 9-section modal Settings, Light/Dark/System themes, and MSIX packaging. |
| **Version 1 — OmniCapture CLI (`v1.1.0`)** *(GitHub Archive)* | Python Terminal CLI (`omni.py`) | [`classic-cli`](https://github.com/rajvisual/OmniCapture/tree/classic-cli) · [`v1.1.0`](https://github.com/rajvisual/OmniCapture/releases/tag/v1.1.0) | Original keyboard-driven terminal console for headless ADB/scrcpy mirroring, camera capture, UHID input, and dual recording (not published to the Microsoft Store). |

---

## Visual Showcase — `v3.0.6` (Revision 20)

| Capture Studio (Dark · PC & Phone Modes) | Recording Library (R19 List & Grid) |
| :---: | :---: |
| <img src="assets/screenshots/desktop-capture-dark.png" width="480" alt="OmniCapture Studio v3.0.6 Capture Studio" /> | <img src="assets/screenshots/desktop-library.png" width="480" alt="OmniCapture Studio v3.0.6 Recording Library" /> |
| **Capture Studio** — Collapsible left sidebar (`Ctrl+B` moves controls into the header), Live Phone Virtual Webcam toggle, Highlight Cursor, audio meter, and icon stage toolbar. | **Recording Library** — Checkbox-free Windows-style multi-select, inline List/Grid preview, double-click full player, paired playback, and `1920×720` side-by-side export. |

| Modal Settings — General & Themes | Modal Settings — Hardware Diagnostics |
| :---: | :---: |
| <img src="assets/screenshots/desktop-settings-general.png" width="480" alt="OmniCapture Studio v3.0.6 Settings Modal" /> | <img src="assets/screenshots/desktop-settings-diagnostics.png" width="480" alt="OmniCapture Studio v3.0.6 Hardware Diagnostics" /> |
| **9-Section Settings Modal** — General, Profiles, Camera, Recording, Audio, Devices, Performance, Shortcuts, and Diagnostics with Light, Dark, and System themes. | **Diagnostics & Activity Log** — Live ADB version, automatic GPU encoder probe (`MediaFoundation`), Camera2 sensor enumeration, and real-time engine trace. |

| Phone Screen + Camera Dual Mode (Light) | PC Screen + Mobile Camera Composite |
| :---: | :---: |
| <img src="assets/screenshots/desktop-dual-light.png" width="480" alt="OmniCapture Phone Screen and Camera Dual Mode" /> | <img src="assets/screenshots/desktop-pc-composite.png" width="480" alt="OmniCapture PC Screen and Mobile Camera Composite" /> |

<details>
<summary><b>Version 1 — Terminal / CLI Screenshots (classic-cli)</b></summary>

| Terminal Dashboard | Camera2 Diagnostics |
| :---: | :---: |
| <img src="assets/screenshots/01-terminal-dashboard.png" width="460" alt="Terminal Dashboard" /> | <img src="assets/screenshots/02-device-diagnostics.png" width="460" alt="Device Diagnostics" /> |

| Screen Mirroring | Stealth Camera | Recording HUD |
| :---: | :---: | :---: |
| <img src="assets/screenshots/03-screen-mirroring.png" width="300" alt="Screen Mirroring" /> | <img src="assets/screenshots/04-stealth-camera.png" width="300" alt="Stealth Camera" /> | <img src="assets/screenshots/05-recording-hud.png" width="300" alt="Recording HUD" /> |

</details>

---

## Key Features (`v3.0.6`)

- **5 Capture Modes & Timed Sync Engine:** Record **PC screen**, **PC screen + mobile camera**, **Phone screen + camera** (Corner, Split, Camera, Screen), **Phone screen only**, or **Camera only** with timestamp-aligned FLV muxing (`liveMux.ts`), fresh keyframe gating, and pause/resume timing preservation.
- **Live Phone Virtual Webcam:** One-click **Live phone camera** toggle feeds DirectShow **OmniCapture Camera** and **OBS Virtual Camera** for **Chrome, Edge, Brave, Zoom, Google Meet, and OBS Studio** (`1280×720` native feed).
- **Camera & Lens Controls:** `16:9` default and sharper `4:3` (`1600×1200`), `Wide crop`, `Auto calibrate`, `Scan lens` (manual focus, ISO, shutter speed, white balance, sharpness, smoothing, contrast), `Adaptive fallback` / `Require target`, and rotation.
- **Audio, Sync & Cursor Tools:** PC mic noise suppression (`afftdn`), Windows WASAPI playback capture (separate AAC tracks), `±1000 ms` audio sync offset, 2-second mic beep test, and **Highlight cursor** click ring for PC capture.
- **Recording Library & Paired Export:** Windows-style selection (`Ctrl` / `Shift` / `Ctrl+A`), search by name/source/date, `List`/`Grid` inline playback, double-click full player, Recycle Bin deletion, paired PC + Phone playback, and `1920×720` side-by-side MP4 export.
- **Compact Workspace & Modal Settings:** `Ctrl+B` collapses the Capture sidebar to `0 px` while keeping recording controls reachable in the header; 9-section **Settings** modal (`Ctrl+,`), `Light`/`Dark`/`System` themes, and an 8-step interactive first-run tour.
- **100% Local & Offline-First:** No OmniCapture account, telemetry, or cloud uploads ([PRIVACY.md](PRIVACY.md)).

---

## Quick Start & Setup

> **New user?** Follow the **[3-Step Setup Guide (FFmpeg, Android USB Debugging & Virtual Webcam)](docs/SETUP.md)**.

**Prerequisites:** Windows 10/11 (64-bit), Android 11+ with USB debugging enabled, and **FFmpeg** installed separately:
```powershell
winget install Gyan.FFmpeg
```

### Build & Run from Source (`desktop/`)
```powershell
git clone https://github.com/rajvisual/OmniCapture.git
cd OmniCapture\desktop
npm install
npm run dev          # Run Vite + Electron locally
npm test             # Run TypeScript + verify.mjs & live.mjs tests
npm run dist         # Build Windows NSIS installer
npm run dist:store   # Build Microsoft Store MSIX package
```

### Virtual Webcam Setup (Zoom, Chrome, Edge, Meet)
1. Connect your Android phone via USB (**USB debugging** enabled) or Wi-Fi ADB.
2. Toggle **Live phone camera** to **On** in the Capture sidebar.
3. Open **Menu → Settings → Devices** and run virtual webcam registration once if **OmniCapture Camera** isn't listed yet.
4. Restart your browser/Zoom and select **OmniCapture Camera** (or **OBS Virtual Camera**).

---

## Keyboard Shortcuts

| Shortcut | Action | Context |
| :--- | :--- | :--- |
| **`Ctrl + R`** | Start / stop recording (or refresh in Library) | Global / Capture / Library |
| **`Ctrl + Shift + P`** | Pause / resume active recording | Capture |
| **`Ctrl + B`** | Collapse / expand Capture sidebar | Capture |
| **`Alt + F`** | Toggle preview fullscreen | Capture |
| **`Alt + H` / `Alt + B` / `Alt + S`** | Android Home / Back / Recents | Phone connected |
| **`Alt + O`** / **`Alt + Shift + O`** | Phone screen off / Wake screen | Phone connected |
| **`1`** / **`2`** | Switch between Capture & Library | Global |
| **`Ctrl + ,`** / **`Ctrl + /`** | Open Settings / Shortcut help | Global |
| **`Ctrl + F`** / **`Ctrl + 1`** / **`Ctrl + 2`** | Search / List view / Grid view | Library |
| **`Enter`** / **`F2`** / **`Del`** | Play / Rename / Delete selected file | Library |

---

## Troubleshooting

- **Phone not detected:** Use a data-capable USB cable, enable **USB debugging**, and approve **`Allow USB debugging`** on your phone.
- **Virtual webcam missing in Chrome/Zoom:** Register **OmniCapture Camera** under **Menu → Settings → Devices** and restart your browser.
- **Camera busy or dark/soft output:** Check **Settings → Camera** (`Auto calibrate`, `4:3 1600×1200` vs `16:9`, or `Release camera` in **Devices**).
- **Xiaomi / POCO / Redmi input blocked:** Enable **USB debugging (Security settings)** in Developer options.

---

## License, Privacy & Notices

- **License:** Apache-2.0 ([LICENSE](LICENSE))
- **Privacy Policy:** 100% local processing ([PRIVACY.md](PRIVACY.md))
- **Third-Party Notices & Store Guide:** [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) · [docs/MICROSOFT_STORE.md](docs/MICROSOFT_STORE.md)
