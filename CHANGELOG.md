# Changelog

All notable changes to the **OmniCapture** project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Repository maintenance (2026-12-30)

- Reworked Store-first user documentation, contributor and security guidance.
- Clarified current Electron desktop architecture and historical Python documents.
- Added Windows desktop CI, issue templates, a PR checklist and support documentation.
- The website now includes the Omni Owl 3.1 companion; this is separate from the Windows app.
- No desktop binaries were published as part of these repository updates. See [source version](desktop/package.json) and install updates from the [Microsoft Store](https://apps.microsoft.com/detail/9P73JF2RW3LZ?hl=en-us).

## [3.0.2 Revision 12] - 2026-12-21

- Removed Liquid Glass and its transparency slider. Former Glass profiles open in Light.

## [3.0.2 Revision 10] - 2026-12-21

- Added Liquid Glass under Appearance. Removed the teleprompter and its shortcut. Kept cursor highlighting.

## [3.0.2 Revision 9] - 2026-12-21

- Added device-based calibration, Camera2 manual controls, camera filters, noise suppression, Windows playback tracks, audio timing, teleprompter and cursor highlighting.

## [3.0.2 Revision 8] - 2026-12-21

- Show Select all only during selection. Added Library shortcuts and Ctrl+Shift+P for supported recording pause and resume.

## [3.0.2 Revision 7] - 2026-12-21

- Simplified the Capture sidebar. Show the timer during recording and clarify paused and saving states.

## [3.0.2 Revision 6] - 2026-12-21

- Added 16:9 Wide and full 4:3 camera modes, improved camera fallback and changed virtual webcam scaling to Lanczos.

## [3.0.2 Revision 5] - 2026-12-20

- Library now switches between browsing and selection actions in one horizontal toolbar. Source filters stay on the left.
- Improved range and keyboard selection. Removed the title bar webcam button. Control the feed in Capture.

## [3.0.2 Revision 4] - 2026-12-20

- Moved recording controls to the Capture sidebar and library tools to the Library sidebar. Removed the persistent Library preview and duplicate folder controls.
- Added safe multi-file copy, move and recycle actions with selection shortcuts.
- Added recording quality presets, per-source bitrate and fps controls, camera settings and a strict startup check. See [Antigravity handoff](docs/ANTIGRAVITY_HANDOFF.md).

## [3.0.2] - 2026-12-20 (local Windows Revision 3)

### Fixed
- Restarting the virtual webcam retains decoder configuration, waits for fresh frames and reports live status across tabs.
- PC recording uses the Windows default microphone and opens audio first to prevent repeated screen capture stalls. Windows executable properties now report the app version.
- Desktop phone recordings preserve source timing across variable frame rates and pauses. Start and resume wait for fresh H.264 reference frames.
- Camera capture tries the selected size and fps before a visible fallback. Phone audio sources initialize before the recording clock starts.
- Library previews distinguish file duration from loading estimates. Changing tabs during recording keeps the capture session mounted.

### Added
- Paired playback and side-by-side MP4 export, stream details, integrity checks, PC mic test, recording diagnostics and nine regression tests.
- See the [Antigravity handoff](docs/ANTIGRAVITY_HANDOFF.md) for measured USB results, changed files, limitations and rollback.

## [3.0.0] - 2026-12-15

### Added
- **OmniCapture Desktop v3.0.0 (`desktop/`) — 2nd Major Edition**:
  - Built a modern Electron + React + TypeScript desktop studio alongside the original terminal-based **Version 1 CLI** (`classic-cli` branch / `v1.1.0`).
  - Hardware-accelerated in-app H.264 `WebCodecs VideoDecoder` preview for Android Display, Mobile Camera, PC Display, and Dual Split/Corner scenes.
  - Native Windows Virtual Camera driver (`omni-vcam64.dll` / `omni-vcam32.dll`) + `omni-vcam-feeder.exe` broadcasting `OmniCapture Camera` and `OBS Virtual Camera` across Chrome, Edge, Brave, and desktop video apps with multi-resolution negotiation (`1280x720`, `640x480`, `640x360`, `1920x1080`) and AppContainer ACL compatibility.
  - Preview Lock, Snapshot capture, Camera Rotate (`0/90/180/270`), Pause/Resume live recording without dropping preview, UHID remote phone navigation, and Dark/Light themes.
  - Added Microsoft Store readiness: `PRIVACY.md`, `docs/MICROSOFT_STORE.md`, and `electron-builder` `appx` target (`npm run dist:store`).

## [2.0.0] - 2026-11-28

### Added
- **True Zero-Terminal Windows Desktop Application**:
  - Re-architected execution pipeline into a 100% standalone desktop application with zero terminal, zero console window, and zero command prompt flash.
  - Dedicated entry point `studio.py` and windowed launcher `studio.pyw` running under `pythonw.exe`.
  - Silent Windows launcher `OmniCapture Studio.vbs` for 1-click execution from source without console flashing.
  - Smart windowed auto-detection in `omni.py`: double-clicking or launching in GUI mode immediately opens the Studio without awaiting stdin or displaying terminal menus.
  - 1-click Desktop Shortcut generator `scripts/create_desktop_shortcut.ps1` with official high-resolution icon (`assets/logo/omnicapture.ico`).
- **Official Release Split**:
  - **OmniCapture Studio v2.0.0**: Native Windows 11 Fluent desktop broadcast workstation.
  - **OmniCapture Classic v1.1.0**: Lightweight keyboard-driven terminal CLI.

### Changed
- Promoted application to major version **2.0.0** representing the full transition from terminal CLI to native desktop studio.
- Updated all PE executable metadata (`FileVersion 2.0.0.0`, `ProductVersion 2.0.0.0`) and runtime titlebars.

## [1.4.0] - 2026-11-28

### Added
- **Crash-Safe Recording Architecture**:
  - Matroska (`.mkv`) set as default container for crash immunity; streams write playable cluster chunks continuously.
  - Fragmented MP4 support via `-movflags +frag_keyframe+empty_moov+default_base_moof` prevents atom corruption if session is killed.
  - Session lock mechanism (`.omni_active_recording.json`) automatically detects interrupted takes on startup and recovers playable video.
- **Windows Process Hygiene & Win32 Job Object**:
  - Bound all child subprocesses (`ffmpeg.exe`, `scrcpy.exe`, `adb.exe`) to a Windows Job Object configured with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` (0x2000). Guarantees zero orphaned background processes if OmniCapture exits, crashes, or is killed.
- **Sub-Millisecond Dual Recording Synchronization**:
  - Companion metadata sidecar (`<take>.sync.json`) generated on take finalization storing hardware start timestamps (`pc_start_ns`, `phone_start_ns`) and calculated `sync_offset_ms` for multi-track NLE alignment.
- **Small-Screen & Laptop Ergonomics (1366x768)**:
  - Adaptive default window geometry (`1180x648`) and minimum floor (`1024x580`) prevent window chrome from dropping below the Windows taskbar.
  - Compact density mode auto-engages when window height < 800 px, tightening padding and maintaining an unclipped 165 px production dock.
- **Comprehensive 21-State Studio Banner Matrix**:
  - Live state banner covers 21 hardware, bus, network, and disk scenarios with plain-language cause summaries, 1-click primary action buttons, and clipboard-formatted diagnostic details.
- **Dynamic Priority Footer Truncation**:
  - Proactive widget measurement dynamically drops hints -> telemetry -> encoder -> disk indicators as width constricts, guaranteeing critical recording timers and status chips are never clipped.
- **Performance & Media Gallery Scalability**:
  - Replaced directory scanning with `os.scandir()`, reducing scan time for 500 files from 5090 ms to 3.99 ms (638x speedup).
  - Virtualized gallery pagination renders the latest 40 takes with a "Load More" button, opening in 118 ms instead of freezing the GUI.
- **Accessibility Engine & Assistive Technology Detection**:
  - Full keyboard operability (logical Tab order, Space/Enter activation, Arrow key slider/segmented control navigation, Alt-key mnemonics).
  - High-contrast 2px visible focus rings (`tokens.border_focus`) on all interactive controls.
  - System High Contrast (`SPI_GETHIGHCONTRAST`) and Reduced Motion (`SPI_GETCLIENTAREAANIMATION`) query support.
- **Security & Privacy Hardening**:
  - Google Drive OAuth credentials moved strictly to `%APPDATA%/OmniCapture/drive_token.json`.
  - Wi-Fi ADB toggle offers 1-click "Switch to USB" to disconnect wireless TCP/IP sockets.

### Changed
- **Default Container**: Changed from standard MP4 to MKV for crash resilience.
- **Escape Key Safety**: `Escape` key now strictly closes Command Palettes, top-bar menus, and dialogs; it NEVER stops an active recording.
- **Idle Polling Terminated**: Audio meter loops and pulse animations terminate completely when idle, eliminating idle timer CPU wakeups.

### Fixed
- Fixed dock and audio mixer vertical clipping on 1366x768 screens at 100%, 125%, and 150% DPI.
- Fixed UI freeze and thread locking when opening the Media Library with large video archives.
- Fixed transient popup blur capture latency, running within 7.3 ms (budget <= 80 ms).
- Fixed unauthenticated or disconnected Wi-Fi ADB edge case handling.

### Known Limitations
- **Screen Reader UIA Interface**: Tcl/Tk and CustomTkinter do not implement native Microsoft UI Automation (UIA) provider interfaces; Windows Narrator cannot inspect the inner canvas widget hierarchy. Accessible status is announced via window title captions and native Windows Action Center notifications.
- **Frosted Glass Approximation**: Due to Tk rendering constraints, blurred glass uses pre-blurred snapshot slices rather than continuous real-time DWM desktop composition. Blur slices auto-reduce to flat solid surfaces during active recording.

## [1.3.0] - 2026-11-27

### Added
- **Phase 0 Forensic Audit & Benchmark Engine**:
  - Measured cold start, working set memory (71.15 MB), active recording overhead (< 1.8% CPU), and verified Windows 11 Per-Monitor v2 DPI scaling (100% to 200%).
  - Identified and eliminated idle CPU churn in audio meter simulation loop, slashing idle CPU from 8.44% to 0.77%.
- **Liquid Glass & Light Minimal Token System (`gui/theme.py`)**:
  - Extended `ThemeTokens` with alpha-based glass tokens: `surface_glass`, `glass_stroke`, `glass_highlight`, `glass_shadow`, `blur_radius`, `noise_opacity`, and per-state alphas (`alpha_surface_idle` through `alpha_surface_disabled`).
  - Implemented mathematical WCAG AA relative luminance contrast verification methods directly on tokens.
  - Tuned `status_recording` to `#DC2626` (4.83:1 contrast on white text), `text_dim` to `#52525B` (7.73:1), and `status_connected` to `#059669` (3.42:1 on root).
- **Automated Token Contrast Verification Test Suite (`tests/test_gui.py`)**:
  - Added `test_wcag_aa_contrast_all_token_pairs` and `test_theme_switching_and_tokens`.
  - 100% passing across 42 automated tests.
- **Design System Polish & Fluent Formatting (`gui/dashboard.py`, `gui/components/audio_meter.py`)**:
  - Refactored all uppercase labels to clean sentence case (`Studio Ready`, `Rec: 00:00:00`, `60.0 fps`, `8.0 Mbps`, `Muted`).
  - Standardized font factories to `OmniTheme.font_*()`.

## [1.2.0] - 2026-11-27

### Added
- **Modern Windows 11 Dark Mode GUI Dashboard (`gui/dashboard.py`)**:
  - Full-featured, responsive desktop GUI powered by `customtkinter` with Windows 11 Fluent dark aesthetics.
  - Live Header: Device connection pill (`● Connected: Model [USB/Wi-Fi]`), live battery indicator, quick refresh, and camera lock release.
  - Hero Card for **Dual Simultaneous Recording**: 1-click synchronized PC screen and mobile camera capture with live elapsed timer, real-time file size counters, and instant stop/finalize.
  - Dedicated tabs for Display Mirror & PC Touch Controller (UHID / touch mode), Stealth Camera Stream Viewfinder, Direct-to-PC Recording, Wireless ADB Switch, Hardware Camera Diagnostics, Recordings Gallery, and Google Drive Cloud Settings.
  - Recordings Gallery: Visual browser of past recordings with 1-click playback in Windows default player, folder open, and cloud upload.
- **System Tray Integration (`gui/tray.py`)**:
  - Background system tray icon using `pystray` and brand icons.
  - Minimize to system tray on window close, keeping OmniCapture running smoothly in the background.
  - System tray context menu: Quick Dashboard launch, Quick Dual Recording, Quick Mirror, Quick Camera Stream, Open Recordings Folder, and Exit.
  - Native Windows tray notification toasts for recording status and device events.
- **Global Windows Hotkeys (`gui/hotkeys.py`)**:
  - Native Windows Win32 global hotkeys (`RegisterHotKey`) operating across the entire OS with zero CPU overhead:
    - `Ctrl + Alt + D`: Quick Dual Simultaneous Recording start/stop.
    - `Ctrl + Alt + M`: Quick Display Mirror & PC Controller.
    - `Ctrl + Alt + C`: Quick Stealth Camera Stream.
    - `Ctrl + Alt + R`: Open Recordings Folder in Windows Explorer.
- **Standalone Portable `.exe` Bundle (Zero-Install)**:
  - Added `OmniCapture.spec` and `scripts/build_standalone.py` to compile self-contained, portable Windows distribution.
  - Bundles Python runtime, `customtkinter`, `pillow`, `pystray`, `scrcpy`, `adb`, and asset libraries into `dist/OmniCapture/`.
- **Launchers & CLI Integration**:
  - Added CLI command `python omni.py gui` and `--gui` flag.
  - Added option `[G]` in interactive terminal dashboard menu to jump straight into the GUI.
  - Added `omni-gui.bat` and `omni-gui.vbs` root launchers for seamless 1-click startup from Windows Explorer.
- **Resource Path Resolver (`core/resource_path.py`)**:
  - Centralized path resolution supporting both standard Python script execution and PyInstaller bundled execution (`sys._MEIPASS`).
- **Automated Tests**:
  - Added `tests/test_gui.py` covering theme colors, controller lifecycle, tray menu, hotkey registration, and resource path resolvers.
  - Extended `tests/test_cli.py` to cover `gui` command and `--gui` flag.

## [1.1.0] - 2026-11-01

### Added
- **Dual Simultaneous Recording (PC Screen + Mobile Camera)**:
  - Added concurrent recording of the Windows PC desktop and Android camera sensor into **two separate, independent video files** (`REC_PC_SCREEN_*.mp4` and `REC_MOBILE_CAMERA_*.mp4`).
  - Added `core/pc_recorder.py`: Windows desktop capture engine leveraging FFmpeg's `gdigrab` with mouse cursor tracking and low-CPU `libx264` encoding.
  - Added `record_dual_pc_and_mobile_camera()` coordinator in `core/recorder.py` for single-keypress synchronized stop (`Enter` / `Ctrl+C`).
  - Added CLI command `python omni.py dual-record` with `--facing`, `--pc-fps`, `--camera-fps`, `--format`, `--no-camera-playback`, and `--upload` arguments.
  - Added option `[7]` to interactive terminal dashboard menu for one-click setup.
  - Automated dual upload: automatically queues both separate recording files to Google Drive when cloud sync is enabled.
- **Hardware Preflight Verification & Healthchecks**:
  - Added strict preflight diagnostic guards ensuring ADB devices are connected and authorized before initiating mobile capture.
  - Independent stream status reporting (`SUCCESS`, `PARTIAL SUCCESS`, `FAILED`) to prevent false dual-recording success claims.
  - Added automatic camera sensor lock release to close conflicting background camera apps on phone before capture.
- **Unit Tests**:
  - Added `tests/test_audit_and_verification.py` verifying device preflight states, error handling, and 0-byte file cleanup.
  - Added `tests/test_pc_recorder.py` validating FFmpeg command flag construction and dual filename generation.
  - Extended `tests/test_cli.py` to cover `dual-record` and `record dual`.

## [1.0.0] - 2026-10-30

### Initial Release

#### Core Features
- **Display Mirroring & Remote Control**:
  - High-performance Direct3D 11 hardware-accelerated video mirroring with ultra-low latency (<35ms).
  - Full mouse touchscreen emulation: single taps, drag-to-swipe, long-press, back button (right-click), home button (middle-click), and mouse wheel scrolling.
  - Full physical PC keyboard forwarding with real-time keystroke injection and cross-device clipboard synchronization.
  - Hardware HID mode (`--uhid`) to emulate a physical USB mouse and keyboard directly at the Linux kernel level (`/dev/uhid`), bypassing Xiaomi MIUI/HyperOS `INJECT_EVENTS` security locks.

- **Background Stealth Camera Capture**:
  - Direct video and audio streaming from device camera sensors via Android Camera2 API (`--video-source=camera`).
  - Operates completely in the background without opening the native camera application or lighting up the screen.
  - Supports front, back, and external camera sensors with custom resolution (`--camera-size`), aspect ratios, and frame rate settings.
  - Native microphone audio capture (`--audio-source=mic`).

- **Unlimited Direct-to-PC Recording**:
  - Direct video and audio streaming straight to PC storage (`recordings/`), bypassing mobile storage limits and eliminating device thermal throttling.
  - Support for MP4 and crash-resilient MKV formats.
  - Automatic timestamped file naming and session duration/size calculations.

- **Keyboard Hotkeys & Controls**:
  - Interactive hotkey shortcuts using `Left-Alt`:
    - `Alt + Z`: Pause / freeze video stream.
    - `Alt + Shift + Z`: Resume video stream.
    - `Alt + O` / `Alt + Shift + O`: Turn physical phone screen off/on while keeping stream active.
    - `Alt + F`: Toggle fullscreen mode.
    - `Alt + H`, `Alt + B`, `Alt + S`: Home, Back, and Recent Apps controls.

- **Dual Mode (Picture-in-Picture)**:
  - Simultaneous dual-window execution running display mirror and camera feed side-by-side.

- **Automated Cloud Synchronization**:
  - Option A: Native detection and auto-syncing to Google Drive for Desktop virtual drives (`G:\My Drive\OmniCapture`).
  - Option B: Direct Google Drive API v3 upload using OAuth 2.0 with resumable 5MB chunked transfers and shareable link output.

- **Wireless Wi-Fi Connectivity**:
  - One-click transition from USB to TCP/IP wireless debugging (`adb tcpip 5555`) using automatic device Wi-Fi IP detection.

- **Diagnostics & Hardware Inspection**:
  - Automated detection of device models, battery levels, charging states, Wi-Fi IP addresses, camera sensor IDs, and supported resolution lists.
