# OmniCapture Screenshot Gallery

Visual gallery assets used across [README.md](../../README.md) and OmniCapture documentation.

## Version 2 — OmniCapture Desktop (`v3.0.0`)

| Filename | Description | View / Mode |
| :--- | :--- | :--- |
| `desktop-capture-dark.png` | Live Phone Camera preview & Virtual Webcam active in Dark theme | Capture Studio → Phone Camera only |
| `desktop-dual-light.png` | Dual overlay combining Phone Screen + Camera PiP in Light theme | Capture Studio → Phone screen + camera |
| `desktop-pc-composite.png` | PC Display + Mobile Camera composite overlay | Capture Studio → PC screen + mobile camera |
| `desktop-library.png` | Recording Library with List/Grid views, source filters & storage bar | Library |
| `desktop-settings-general.png` | General settings with Dark/Light appearance, Update check & Privacy policy | Settings → General |
| `desktop-settings-diagnostics.png` | Hardware diagnostics (ADB, GPU FFmpeg encoder, Camera2 sensors & log) | Settings → Diagnostics |

## Version 1 — OmniCapture Terminal / CLI (`classic-cli`)

| Filename | Description | Source / Command |
| :--- | :--- | :--- |
| `01-terminal-dashboard.png` | Interactive ASCII terminal menu & device status | `omni.bat` or `python omni.py` |
| `02-device-diagnostics.png` | Camera2 API sensor diagnostics & battery details | `python omni.py info` |
| `03-screen-mirroring.png` | Live 60 FPS screen mirroring display window | `python omni.py mirror` |
| `04-stealth-camera.png` | Stealth camera stream with phone screen turned off | `python omni.py camera --turn-screen-off` |
| `05-recording-hud.png` | Direct-to-PC recording active session & hotkey HUD | `python omni.py record` |

> [!NOTE]
> Legacy Studio v2 prototype captures (`m1_*`, `m2_*`, `m5_*`, `studio_*`) are retained in this folder to keep historical design specifications in `docs/` valid.
