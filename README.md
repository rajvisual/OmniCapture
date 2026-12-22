<div align="center">

  <img src="assets/logo/omnicapture-logo.svg" alt="OmniCapture Logo" width="120" height="120" />

  # OmniCapture

  **Windows Desktop Studio & CLI for Android screen mirroring, live phone virtual webcam, and synchronized local recording.**

  [![Latest Release](https://img.shields.io/github/v/release/rajvisual/OmniCapture?color=6d5efc&logo=github&label=Desktop%20Release)](https://github.com/rajvisual/OmniCapture/releases/latest)
  [![CLI Edition](https://img.shields.io/badge/CLI-v1.1.0%20(classic--cli)-00d2ff)](https://github.com/rajvisual/OmniCapture/tree/classic-cli)
  [![Platform](https://img.shields.io/badge/Windows-10%20%7C%2011%20(x64)-0066ff)](https://microsoft.com/windows)
  [![License](https://img.shields.io/badge/License-Apache--2.0-brightgreen)](LICENSE)
  [![Privacy Policy](https://img.shields.io/badge/Privacy-Offline--First-10b981)](PRIVACY.md)

  <br />

  <img src="assets/banners/omnicapture-social-preview.png" alt="OmniCapture Banner" width="100%" />

</div>

---

## Versions

| Version | Edition | Branch / Tag | Summary |
| :--- | :--- | :--- | :--- |
| **Version 2** *(Microsoft Store & Latest)* | **OmniCapture Desktop (`v3.0.6`)** | [`main`](https://github.com/rajvisual/OmniCapture/tree/main) · [`v3.0.6`](https://github.com/rajvisual/OmniCapture/releases/tag/v3.0.6) | Electron + React + WebCodecs desktop app (`desktop/`), Live Phone Virtual Webcam (`OmniCapture Camera` + `OBS Virtual Camera`), dual PC + Phone recording, Light/Dark/System themes, and Microsoft Store APPX/MSIX packaging. |
| **Version 1** *(GitHub CLI Only)* | **OmniCapture CLI (`v1.1.0`)** | [`classic-cli`](https://github.com/rajvisual/OmniCapture/tree/classic-cli) · [`v1.1.0`](https://github.com/rajvisual/OmniCapture/releases/tag/v1.1.0) | Original Python terminal CLI (`omni.py`) archived on GitHub (not published to the Microsoft Store). |

---

## Screenshots — Desktop App (`v3.0.6`)

| Live Phone Camera & Virtual Webcam (Dark) | Phone Screen + Camera Dual Overlay (Light) |
| :---: | :---: |
| <img src="assets/screenshots/desktop-capture-dark.png" width="480" alt="Phone Camera and Virtual Webcam" /> | <img src="assets/screenshots/desktop-dual-light.png" width="480" alt="Phone Screen and Camera Dual Mode" /> |

| PC Screen + Mobile Camera | Recording Library |
| :---: | :---: |
| <img src="assets/screenshots/desktop-pc-composite.png" width="480" alt="PC Screen and Mobile Camera Composite" /> | <img src="assets/screenshots/desktop-library.png" width="480" alt="Recording Library" /> |

| Settings — General & Updates | Settings — Hardware Diagnostics |
| :---: | :---: |
| <img src="assets/screenshots/desktop-settings-general.png" width="480" alt="Settings General" /> | <img src="assets/screenshots/desktop-settings-diagnostics.png" width="480" alt="Settings Diagnostics" /> |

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

## Core Features

- **5 Capture Modes**: `Phone screen + camera` (Corner / Split / Camera / Screen), `Phone screen only`, `Camera only` (Front / Back), `PC screen`, and `PC screen + mobile camera`.
- **Live Phone Virtual Webcam**: Toggle **Live phone camera** to stream your Android camera into **Chrome, Edge, Brave, Zoom, Google Meet, and OBS Studio** (`1280×720`, `640×480`, `640×360`, `1920×1080`).
- **Low-Latency Preview & Framing**: Hardware-accelerated H.264 WebCodecs preview with `Fit`, `Grid`, `Mirror`, `Lock`, `Snapshot`, `Rotate`, `Zoom`, `Pan`, and `Fullscreen`.
- **Local MP4 / MKV Recording**: GPU-accelerated FFmpeg recording with **Pause / Resume**, PC mic + phone audio routing, and zero cloud uploads.
- **Remote Control & Wireless ADB**: Send Android `Back`, `Home`, `Screen Off`, and `Wake` over ADB; switch USB devices to Wi-Fi ADB; inspect Camera2 sensors and live logs in **Diagnostics**.
- **Store Ready**: Includes offline-first [Privacy Policy](PRIVACY.md), in-app **Check for updates**, and APPX/MSIX build config ([docs/MICROSOFT_STORE.md](docs/MICROSOFT_STORE.md)).

---

## Virtual Webcam Setup (Chrome, Edge, Zoom, Meet)

1. Connect your Android phone via USB (**USB debugging** enabled) or Wi-Fi ADB.
2. Toggle **Live phone camera** to **On** in the Capture sidebar.
3. Open **Settings → Devices** and click **Enable in Zoom** once (grants Windows/AppContainer permissions for **OmniCapture Camera**).
4. Restart your browser/Zoom and select **OmniCapture Camera** (or **OBS Virtual Camera**).

---

## Quick Start & Setup Guide

> **New Store user?** Follow the **[3-Step Setup Guide (FFmpeg, Android USB Debugging & Virtual Webcam)](docs/SETUP.md)**.

**Prerequisites:** Windows 10/11 (64-bit), Android 11+ with USB debugging, and FFmpeg (`winget install Gyan.FFmpeg`).

```powershell
# Version 2 — Desktop App
git clone https://github.com/rajvisual/OmniCapture.git
cd OmniCapture\desktop
npm install
npm run dev          # Run locally
npm run dist         # Build Windows installer
npm run dist:store   # Build Microsoft Store APPX/MSIX
```

```powershell
# Version 1 — Terminal / CLI
git clone -b classic-cli https://github.com/rajvisual/OmniCapture.git
cd OmniCapture
pip install -r requirements.txt
python omni.py
```

---

## Shortcuts

| Shortcut | Action |
| :--- | :--- |
| **`Ctrl + R`** | Start / stop recording |
| **`Ctrl + B`** | Toggle sidebar |
| **`Alt + F`** | Toggle fullscreen |
| **`Alt + H` / `Alt + B` / `Alt + S`** | Android Home / Back / Recents |
| **`Alt + O`** / **`Alt + Shift + O`** | Phone screen off / Wake screen |

---

## Troubleshooting

- **Phone not detected**: Use a data-capable USB cable, enable **USB debugging**, and accept the RSA prompt on your phone.
- **Virtual webcam not listed in Chrome/Zoom**: Click **Enable in Zoom** under **Settings → Devices** and restart the browser.
- **Camera busy**: Click **Release camera** in **Settings → Devices**, then **Reconnect stream**.
- **Xiaomi / POCO touch or screen-off blocked**: Enable **USB debugging (Security settings)** in Developer Options.

---

## License & Privacy

Licensed under **Apache-2.0** ([LICENSE](LICENSE)). All capture and recording stays strictly on your PC ([PRIVACY.md](PRIVACY.md)).
