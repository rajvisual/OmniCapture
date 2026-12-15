<div align="center">

  <img src="assets/logo/omnicapture-logo.svg" alt="OmniCapture Logo" width="140" height="140" />

  # OmniCapture

  **High-performance Windows Studio & CLI toolkit for Android screen mirroring, live phone virtual webcam, stealth camera capture, and synchronized local recording.**

  [![Latest Release](https://img.shields.io/github/v/release/rajvisual/OmniCapture?color=6d5efc&logo=github&label=Desktop%20Release)](https://github.com/rajvisual/OmniCapture/releases/latest)
  [![Desktop Stack](https://img.shields.io/badge/Desktop-Electron%2033%20%2B%20React%2018-6d5efc?logo=electron&logoColor=white)](#quick-start--version-2-desktop-app)
  [![CLI Edition](https://img.shields.io/badge/CLI%20Edition-v1.1.0%20(classic--cli)-00d2ff?logo=python&logoColor=white)](https://github.com/rajvisual/OmniCapture/tree/classic-cli)
  [![Platform](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011%20(x64)-0066ff?logo=windows&logoColor=white)](https://microsoft.com/windows)
  [![Scrcpy Engine](https://img.shields.io/badge/scrcpy%20core-v3.3.4-00d2ff?logo=android&logoColor=white)](https://github.com/Genymobile/scrcpy)
  [![License](https://img.shields.io/badge/license-Apache--2.0-brightgreen)](LICENSE)
  [![Privacy Policy](https://img.shields.io/badge/Microsoft%20Store-Privacy%20%26%20MSIX%20Ready-10b981)](PRIVACY.md)

  <br />

  <img src="assets/banners/omnicapture-social-preview.png" alt="OmniCapture Social Preview Banner" width="100%" />

</div>

---

## ⚡ Public Versions & Editions

OmniCapture is maintained on GitHub in two public editions: the original **Terminal / CLI edition (Version 1)** and the modern **Desktop Studio application (Version 2, prepared for Microsoft Store release)**:

| Version | Edition | Interface | Branch / Tag | Highlights | Requirements |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Version 2** *(Latest)* | **OmniCapture Desktop** (`v3.0.0`) | **Electron + React + WebCodecs Desktop App** (`desktop/`) | [`main`](https://github.com/rajvisual/OmniCapture/tree/main) · [`v3.0.0`](https://github.com/rajvisual/OmniCapture/releases/tag/v3.0.0) | Low-latency WebCodecs H.264 preview canvas, **Live Phone Virtual Webcam** (`OmniCapture Camera` + `OBS Virtual Camera` bridge across Chrome/Edge/Brave/Zoom/Meet), dual PC + Mobile capture & pauseable MP4/MKV recording, Preview Lock/Zoom/Pan/Grid/Mirror/Rotate/Snapshot, Light & Dark Fluent themes, and Microsoft Store APPX/MSIX packaging. | Windows 10 / 11 (64-bit)<br>• Android phone (USB or Wi-Fi ADB)<br>• FFmpeg (`winget install Gyan.FFmpeg` or in `bin/`) |
| **Version 1** | **OmniCapture CLI** (`v1.1.0`) | **Terminal-Based CLI** | [`classic-cli`](https://github.com/rajvisual/OmniCapture/tree/classic-cli) · [`v1.1.0`](https://github.com/rajvisual/OmniCapture/releases/tag/v1.1.0) | Keyboard-driven interactive terminal console (`python omni.py`), fast headless ADB/scrcpy launch, stealth camera capture, kernel UHID touch/keyboard input, and direct-to-PC dual recording with zero GUI overhead. | Windows 10 / 11<br>• Python 3.10+<br>• Android phone (USB or Wi-Fi ADB) |

> [!NOTE]
> **Microsoft Store Publishing**: Version 2 (`desktop/`) includes `electron-builder` APPX/MSIX configuration (`npm run dist:store`), AppContainer-safe virtual camera permissions, in-app `Check for updates` and `Privacy policy` entry points, a Store checklist in [docs/MICROSOFT_STORE.md](docs/MICROSOFT_STORE.md), and a public [Privacy Policy](PRIVACY.md).

---

## 📸 Visual Showcase — Version 2: OmniCapture Desktop (`v3.0.0`)

Real captures from the live Electron + React Desktop Studio (`desktop/`):

| Phone Camera & Virtual Webcam (Dark) | Phone Screen + Camera Dual Overlay (Light) |
| :---: | :---: |
| <img src="assets/screenshots/desktop-capture-dark.png" width="480" alt="OmniCapture Desktop v3.0.0 Live Phone Camera and Virtual Webcam in Dark Theme" /> | <img src="assets/screenshots/desktop-dual-light.png" width="480" alt="OmniCapture Desktop v3.0.0 Phone Screen and Camera Dual Overlay in Light Theme" /> |
| **Live Phone Camera Studio** — Hardware H.264 canvas preview, Fit/Grid/Mirror/Lock/Snapshot/Rotate controls, Pan & Zoom, and active **OmniCapture & OBS Virtual Webcam** output. | **Dual Phone + Camera Mode (Light)** — Live Android display mirroring paired with picture-in-picture phone camera overlay, Remote Control toggle, and layout switcher. |

| PC Screen + Mobile Camera Composite | Recording Library & Local Storage |
| :---: | :---: |
| <img src="assets/screenshots/desktop-pc-composite.png" width="480" alt="OmniCapture Desktop v3.0.0 PC Screen and Mobile Camera Composite" /> | <img src="assets/screenshots/desktop-library.png" width="480" alt="OmniCapture Desktop v3.0.0 Recording Library View" /> |
| **PC Screen + Mobile Camera** — Record desktop tutorials with your Android phone acting as the live presenter overlay in Corner or Split layouts. | **Recording Library** — Searchable List & Grid browser grouped by capture source (`All recordings`, `PC screen`, `Mobile camera`) with quick folder access and details pane. |

| Settings — General, Updates & Privacy | Settings — Hardware Diagnostics & Engine Log |
| :---: | :---: |
| <img src="assets/screenshots/desktop-settings-general.png" width="480" alt="OmniCapture Desktop v3.0.0 Settings General View" /> | <img src="assets/screenshots/desktop-settings-diagnostics.png" width="480" alt="OmniCapture Desktop v3.0.0 Settings Diagnostics View" /> |
| **General Settings** — Dark/Light theme switcher, local storage folder selector, **Check for updates** (`v3.0.0`), and offline-first **Privacy policy** access. | **Diagnostics & Activity Log** — Live ADB version check, GPU FFmpeg encoder (`MediaFoundation`), Camera2 sensor probing, and real-time in-app engine trace. |

---

## 🖥️ Visual Showcase — Version 1: OmniCapture Terminal / CLI (`classic-cli`)

Preserved visual gallery from the original terminal-first CLI release (`classic-cli` / `v1.1.0`):

| Interactive Terminal Dashboard | Hardware & Camera2 Diagnostics |
| :---: | :---: |
| <img src="assets/screenshots/01-terminal-dashboard.png" width="460" alt="OmniCapture CLI Terminal Dashboard" /> | <img src="assets/screenshots/02-device-diagnostics.png" width="460" alt="OmniCapture CLI Camera2 Diagnostics" /> |

| Screen Mirroring Engine | Stealth Phone Camera Mode |
| :---: | :---: |
| <img src="assets/screenshots/03-screen-mirroring.png" width="460" alt="OmniCapture CLI Screen Mirroring" /> | <img src="assets/screenshots/04-stealth-camera.png" width="460" alt="OmniCapture CLI Stealth Camera" /> |

<div align="center">
  <img src="assets/screenshots/05-recording-hud.png" width="600" alt="OmniCapture CLI Direct Recording HUD" />
</div>

---

## ✨ Key Features

### Version 2 — OmniCapture Desktop (`desktop/`, `v3.0.0`)

- **Low-Latency WebCodecs Preview Stage**: Decodes raw H.264 Annex-B TCP streams (`scrcpy-server` v3.3.4) directly in the renderer via hardware-accelerated `VideoDecoder` (`H264StreamCanvas.tsx`) with adaptive jitter control.
- **Stage Ergonomics & Precision Controls**:
  - **Toolbar Controls**: `Fit`, `Grid` (Rule of Thirds overlay), `Mirror`, `Lock` (freezes zoom/pan gestures while capture continues), `Snapshot` (instant PNG frame export), `Rotate` (`0° / 90° / 180° / 270°` in Camera only mode), `Reconnect stream`, and `Fullscreen`.
  - **Framing Controls**: Interactive `Zoom` controls (`-` / `%` / `+`) and directional `Pan` arrows to reframe portrait/landscape feeds without stopping the stream.
- **System-Wide Live Phone Virtual Webcam**:
  - Single **Live phone camera** toggle feeds both DirectShow **OmniCapture Camera** (`omni-vcam64.dll` / `omni-vcam32.dll`) and the **OBS Virtual Camera** shared-memory bridge (`omni-vcam-feeder.exe`).
  - Automatic mode negotiation across **Google Chrome, Microsoft Edge, Brave, Zoom, Google Meet, and OBS Studio** (`1280×720`, `640×480`, `640×360`, and `1920×1080` NV12/YUY2).
  - Real-time rotation & mirror sync from the preview stage to the virtual webcam output.
- **5 Capture Workflows + Pause/Resume Recording**:
  - **Phone**: `Phone screen + camera` (Corner PiP, Split side-by-side, Camera, or Screen view), `Phone screen only`, `Camera only` (Front or Back sensor with resolution & FPS selector).
  - **PC**: `PC screen`, `PC screen + mobile camera` composite.
  - **Local MP4 / MKV Recording**: GPU-accelerated FFmpeg (`MediaFoundation` / hardware MFT / `libx264` fallback) with **Pause / Resume** state control (`Ctrl + R`), live audio level metering, PC microphone + phone audio routing, and zero cloud uploads.
- **Remote Control & Device Management**:
  - On-demand **Remote Control** panel sending Android `Back`, `Home`, `Screen Off` (continues background camera/recording cleanly), and `Wake` events over ADB.
  - Built-in **Wireless ADB** switcher (`USB → Wi-Fi` / IP connect), `Release camera` lock recovery, and **Diagnostics & activity log** (`ADB`, GPU encoder probe, Camera2 sensor & FPS enumeration).
- **Store & Compliance Polish**:
  - In-app **Check for updates** and **Privacy policy** access in the `Menu` dropdown, **Settings → General**, and **About OmniCapture** modal.

### Version 1 — OmniCapture CLI (`classic-cli`, `v1.1.0`)

- Interactive numbered terminal dashboard (`omni.py`) plus direct subcommands (`mirror`, `camera`, `record`, `dual-record`, `info`, `wireless`).
- Linux kernel **UHID** touch & keyboard emulation (`--uhid`) bypassing Xiaomi/POCO MIUI/HyperOS injected-input restrictions without root.
- Lightweight headless automation for dual recording (`REC_PC_SCREEN_*.mp4` and `REC_MOBILE_CAMERA_*.mp4`).

---

## 🎥 Live Phone Virtual Webcam Setup

Use your Android phone's back or front camera as a live webcam inside **Chrome, Edge, Brave, Zoom, Google Meet, Microsoft Teams, Discord, or OBS Studio**:

1. **Connect your Android phone** via USB (with **USB debugging** enabled) or Wireless ADB.
2. Open **OmniCapture Desktop** and toggle **Live phone camera** to **On** in the Capture sidebar.
3. **One-time browser/Zoom setup**: Go to **Settings → Devices** and click **Enable in Zoom** (`Register Virtual Webcam`) if **OmniCapture Camera** is not yet registered in Windows HKLM (`CLSID`).
   - This runs `regsvr32` for `omni-vcam64.dll` / `omni-vcam32.dll` and grants AppContainer (`S-1-15-2-1`) read permissions so Chromium browsers (`Chrome`, `Edge`, `Brave`) and Microsoft Store / UWP apps can stream the camera safely.
4. Open your video call or browser test page and select **OmniCapture Camera** (or **OBS Virtual Camera** when OBS is installed).

---

## 🚀 Installation & Quick Start

### Prerequisites

- **OS**: Windows 10 (build 19041+) or Windows 11 (64-bit).
- **Android Device**: Android 11+ (Camera2 video streaming recommended) with **Developer Options → USB debugging** enabled.
- **FFmpeg** (required for PC screen capture and Virtual Webcam encoding):
  ```powershell
  winget install Gyan.FFmpeg
  ```
  *(Or place `ffmpeg.exe` / `ffprobe.exe` inside `bin/` or ensure FFmpeg is available in system `PATH`.)*

### Quick Start — Version 2: Desktop App

```powershell
git clone https://github.com/rajvisual/OmniCapture.git
cd OmniCapture\desktop
npm install

# Run in development mode (Vite renderer + Electron main)
npm run dev

# Build production TypeScript + Vite bundle and run automated smoke tests
npm run test

# Build Windows NSIS installer (outputs to desktop/release/)
npm run dist

# Build Microsoft Store APPX/MSIX package
npm run dist:store
```

### Quick Start — Version 1: Terminal / CLI (`classic-cli`)

```powershell
git clone -b classic-cli https://github.com/rajvisual/OmniCapture.git
cd OmniCapture
pip install -r requirements.txt
python omni.py
```

---

## ⌨️ Keyboard Shortcuts

### OmniCapture Desktop (`v3.0.0`)

| Shortcut | Action | Context |
| :--- | :--- | :--- |
| **`Ctrl + R`** | Start or stop recording | Global / Capture Studio |
| **`Ctrl + B`** | Show or hide navigation sidebar | Global Studio |
| **`Alt + F`** | Toggle preview stage fullscreen | Capture Studio |
| **`Alt + H`** | Send Android `Home` | Phone connected |
| **`Alt + B`** | Send Android `Back` | Phone connected |
| **`Alt + S`** | Open Android `Recents` | Phone connected |
| **`Alt + O`** | Turn phone screen off *(keeps capture/camera alive)* | Phone connected |
| **`Alt + Shift + O`** | Wake phone screen | Phone connected |
| **`Alt + F4`** | Exit OmniCapture | Global |
| **`Alt + Z`** / **`Alt + Shift + Z`** / **`Alt + R`** | Pause / Resume / Rotate device display | Live `scrcpy` window / Shortcuts reference |

*(For Version 1 CLI hotkeys such as `Enter` synchronized dual-stop and `--uhid` controls, see the [`classic-cli`](https://github.com/rajvisual/OmniCapture/tree/classic-cli) branch or [docs/features.md](docs/features.md).)*

---

## 🏪 Microsoft Store & Privacy

OmniCapture Desktop (`desktop/`) is configured for Microsoft Store (**MSIX / APPX**) distribution alongside standalone Windows NSIS builds:

- **Offline-First Architecture**: 100% of video, camera, microphone, and snapshot data is processed and saved locally (`Videos\OmniCapture` by default). OmniCapture collects zero analytics, ads, or cloud telemetry.
- **Privacy Policy**: Published at [PRIVACY.md](PRIVACY.md) and accessible from **Menu → Privacy policy**, **Settings → General → Privacy & permissions**, and **About OmniCapture**.
- **Check for Updates**: Accessible from **Menu → Check for updates** and **Settings → General → Updates & version**.
- **Submission Checklist**: Step-by-step Store identity, Publisher CN, capability declarations (`webcam`, `microphone`, `runFullTrust`), and CI release instructions live in [docs/MICROSOFT_STORE.md](docs/MICROSOFT_STORE.md).

---

## 📁 Repository Structure

```text
OmniCapture/
├── desktop/                       # Version 2 — Electron + React + TypeScript Desktop App (v3.0.0)
│   ├── electron/
│   │   ├── main.ts                # IPC handlers, window chrome, update/privacy actions, virtual cam staging
│   │   ├── preload.ts             # Context-isolated window.omniApi bridge
│   │   └── services/              # adbService, scrcpyStreamService, ffmpegService, virtualCamService,
│   │                              # recordingsService, configService, binaries, processManager
│   ├── src/
│   │   ├── views/                 # CaptureStudioView, LibraryStudioView, SettingsStudioView
│   │   ├── components/            # H264StreamCanvas, StudioTitleBar, NavigationRail, MicMeter, RecordingTimer
│   │   └── App.tsx                # Navigation shell, Wi-Fi / Connection Guide / About modals
│   ├── scripts/
│   │   ├── omni-vcam/             # DirectShow virtual camera DLLs + FFmpeg feeder source & build scripts
│   │   ├── omni-launcher.cs       # Native Windows launcher helper
│   │   └── after-pack.js          # Stages scrcpy/ADB/vcam binaries & AppContainer assets into builds
│   ├── tests/verify.mjs           # Automated desktop build & service verification tests
│   └── package.json               # Scripts (dev, build, test, dist, dist:store) & APPX/NSIS config
├── bin/                           # Bundled runtime binaries (adb.exe, scrcpy.exe, scrcpy-server, vcam DLLs/feeder)
├── assets/
│   ├── logo/                      # Brand SVG & PNG logo marks
│   ├── banners/                   # Social preview banner
│   └── screenshots/               # Desktop v3.0.0 & CLI v1.1.0 screenshot gallery
├── core/                          # Version 1 / Legacy Python engine modules (adb, scrcpy, dual recorder)
├── gui/                           # Legacy Python studio UI & tray service
├── docs/                          # Store guide (MICROSOFT_STORE.md), version catalog, specs & troubleshooting
├── .github/workflows/             # CI/CD workflows (release.yml builds Desktop v3+ & Legacy Python v1/v2)
├── omni.py                        # Version 1 CLI entrypoint (full CLI preserved on `classic-cli` branch)
├── PRIVACY.md                     # Public Microsoft Store & user privacy policy
├── THIRD_PARTY_NOTICES.md         # Attributions for scrcpy, ADB, Electron, React, Lucide & FFmpeg
└── LICENSE                        # Apache License 2.0
```

---

## 🛠️ Troubleshooting

### Phone Not Detected
- Ensure **USB debugging** is enabled under Android **Developer Options** and confirm your USB cable supports **data transfer** (not charge-only).
- Accept the **`Allow USB debugging`** RSA prompt on your phone screen, then click **Scan** in **Settings → Devices**.

### Virtual Webcam (`OmniCapture Camera`) Missing in Chrome, Edge, Brave, or Zoom
- Confirm **Live phone camera** is toggled **On**.
- Open **Settings → Devices** and click **Enable in Zoom** (accept the Windows UAC elevation prompt once) to register `omni-vcam64.dll` / `omni-vcam32.dll` and apply AppContainer permissions.
- Restart Chrome/Zoom once after registration so the browser refreshes its DirectShow device list.

### Phone Camera Held Open / Sensor Busy
- If another phone camera app holds the Android Camera2 sensor open, click **Release camera** in **Settings → Devices** or stop background camera apps on the phone, then click **Reconnect stream**.

### Touch Injection or Screen Off Restrictions on Xiaomi / POCO / Redmi
- Enable **USB debugging (Security settings)** in MIUI/HyperOS Developer Options for remote hardware key/touch injection.
- In Version 1 CLI (`classic-cli`), pass `--uhid` (`python omni.py mirror --uhid`) to emulate kernel HID input.

For additional platform diagnostics, open **Settings → Diagnostics** inside the app or read [docs/troubleshooting.md](docs/troubleshooting.md).

---

## 🗺️ Roadmap

- [x] **v1.0.0**: Portable `scrcpy 3.3.4` + ADB CLI, 60 FPS mirroring, stealth camera streaming, UHID touch emulation.
- [x] **v1.1.0 (`classic-cli`)**: Simultaneous PC Screen + Mobile Camera dual recording with synchronized stop.
- [x] **v1.2.0 – v2.0.0**: Python CustomTkinter desktop dashboard, system tray, Light/Dark design tokens, zero-terminal launchers.
- [x] **v3.0.0 (`main` — Version 2 Desktop App)**: Modern Electron + React + WebCodecs desktop studio (`desktop/`), live **OmniCapture Camera** + **OBS Virtual Camera** bridge across browsers & Zoom (`1280×720`, `640×480`, `640×360`, `1920×1080`), Pause/Resume MP4 & MKV recording, Preview Lock/Snapshot/Rotate/Pan/Zoom, and Microsoft Store APPX/MSIX readiness ([docs/MICROSOFT_STORE.md](docs/MICROSOFT_STORE.md) · [PRIVACY.md](PRIVACY.md)).
- [ ] **Store Release**: Signed Microsoft Partner Center MSIX submission & automatic Store update channel.

---

## 📜 License, Privacy & Third-Party Notices

OmniCapture is open-source software licensed under the **Apache License 2.0**. See [LICENSE](LICENSE) for details and [PRIVACY.md](PRIVACY.md) for the offline-first privacy policy.
Third-party runtime notices and licenses (`scrcpy`, Android Debug Bridge, Electron, React, Lucide Icons, and FFmpeg) are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

<div align="center">
  <sub>Built by <a href="https://github.com/rajvisual">Rahul Raj</a> — Clean Android mirroring, live virtual webcam, and zero-telemetry local capture for Windows.</sub>
</div>
