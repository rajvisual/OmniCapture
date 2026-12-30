<div align="center">
  <a href="https://rajvisual.github.io/OmniCapture/">
    <img src="assets/logo/omnicapture-logo.svg" alt="OmniCapture Studio" width="108">
  </a>
  <h1>OmniCapture Studio</h1>
  <p><strong>Your phone is already a great camera.</strong></p>
  <p>Record your Windows screen and Android phone camera together, mirror your device, and use your phone as a webcam.</p>

  <a href="https://apps.microsoft.com/detail/9P73JF2RW3LZ?hl=en-us"><img src="https://img.shields.io/badge/Get%20it%20from-Microsoft%20Store-3000FF?style=for-the-badge&logo=microsoft&logoColor=white" alt="Get OmniCapture Studio free from the Microsoft Store"></a>
  <a href="https://rajvisual.github.io/OmniCapture/"><img src="https://img.shields.io/badge/Explore-Official%20website-171321?style=for-the-badge&logoColor=white" alt="Official website"></a>

  <p>
    <a href="#get-started"><img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?logo=windows&logoColor=white" alt="Windows 10 and 11"></a>
    <a href="#get-started"><img src="https://img.shields.io/badge/Android-11%2B-3DDC84?logo=android&logoColor=white" alt="Android 11 or later"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache--2.0-6D5EFC" alt="Apache 2.0 license"></a>
    <a href="desktop/package.json"><img src="https://img.shields.io/badge/Source-v3.0.6-6D5EFC" alt="Repository source version 3.0.6"></a>
    <a href="https://github.com/rajvisual/OmniCapture/actions/workflows/desktop-ci.yml"><img src="https://github.com/rajvisual/OmniCapture/actions/workflows/desktop-ci.yml/badge.svg?branch=main" alt="Desktop CI status"></a>
  </p>
  <p><a href="#features">Features</a> · <a href="#get-started">Setup</a> · <a href="#workspace">Screenshots</a> · <a href="#for-developers">For developers</a> · <a href="https://github.com/rajvisual/OmniCapture/issues">Support</a></p>
</div>

<p align="center"><a href="https://rajvisual.github.io/OmniCapture/"><img src="assets/screenshots/desktop-capture-dark.png" alt="OmniCapture Studio recording workspace in dark theme" width="960"></a></p>

## Meet your next recording studio

OmniCapture brings Windows screen recording and Android camera capture into one workspace. Use the camera you already own for lessons, tutorials, demos and video calls, without creating an OmniCapture account.

**Available free on the Microsoft Store.** The Store is the recommended install and update path for the desktop app. GitHub hosts source code, documentation and historical releases. The Releases sidebar may show an older build; install and update through the Store.

## Features

| Capture & camera | Studio & workflow |
| --- | --- |
| **Five capture modes** — PC screen, PC + phone camera, phone screen + camera, phone screen only, camera only. | **Recording library** — browse, search, preview and export paired recordings. |
| **Phone as webcam** — select OmniCapture Camera in compatible Windows video apps. | **Audio controls** — microphone noise suppression, system audio and sync offset. |
| **Android mirroring** — preview and control an authorized connected device. | **Cursor highlight** — make demonstrations easier to follow. |
| **Camera controls** — aspect ratios, rotation, calibration and supported lens adjustments. | **Light, dark and system themes** — compact workspace and accessible settings. |

Works with compatible apps such as Chrome, Edge, Brave, Zoom, Google Meet and OBS Studio. Camera controls depend on the capabilities of your Android device.

## Get started

### 1. Install OmniCapture Studio

[**Get OmniCapture Studio on Microsoft Store →**](https://apps.microsoft.com/detail/9P73JF2RW3LZ?hl=en-us)

- Windows 10 or 11, 64-bit.
- Android 11 or later for phone capture; data-capable USB cable.
- FFmpeg installed separately for recording and virtual webcam.

### 2. Prepare your phone and PC

Install FFmpeg from Windows Terminal:

```powershell
winget install Gyan.FFmpeg
```

Enable USB debugging in Android Developer options. Connect the phone using a data-capable USB cable, approve the device prompt, then select **Scan phone** in Studio. Restart Studio after installing FFmpeg if necessary.

### 3. Record or go live

Choose your capture mode, configure the camera and audio, then press Record. To use the phone as a webcam, enable **Live phone camera**; register the camera under **Settings → Devices** if needed and select **OmniCapture Camera** in your call app.

See the **[complete setup guide](docs/SETUP.md)** for detailed instructions and troubleshooting.

## Workspace

| Capture Studio | Compact workspace |
| :---: | :---: |
| <img src="assets/screenshots/desktop-capture-dark.png" alt="Capture Studio" width="480"> | <img src="assets/screenshots/desktop-capture-collapsed.png" alt="Collapsed sidebar" width="480"> |
| Capture controls, audio meter and virtual camera. | Collapse the sidebar with Ctrl+B. |

| Recording library | Settings |
| :---: | :---: |
| <img src="assets/screenshots/desktop-library.png" alt="Recording library" width="480"> | <img src="assets/screenshots/desktop-settings-general.png" alt="Studio settings" width="480"> |
| Browse recordings and paired exports. | Configure the workspace, camera, audio and devices. |

<p align="center"><a href="https://rajvisual.github.io/OmniCapture/">See the interactive product showcase on the official website →</a></p>

## Privacy

OmniCapture is designed for local processing. No OmniCapture account is required, and recordings and snapshots save to your PC. Device access requires your authorization. See the [privacy policy](PRIVACY.md) and [third-party notices](THIRD_PARTY_NOTICES.md) for details.

## Frequently asked questions

<details>
<summary><strong>Is OmniCapture free?</strong></summary>

Yes. Install the current Store build from the [Microsoft Store](https://apps.microsoft.com/detail/9P73JF2RW3LZ?hl=en-us).

</details>
<details>
<summary><strong>Does it work with iPhone?</strong></summary>

The phone-capture workflow currently supports Android devices.

</details>
<details>
<summary><strong>Why is my phone not detected?</strong></summary>

Use a data-capable cable, enable USB debugging, approve the prompt on the phone, and scan again. See the [setup guide](docs/SETUP.md).

</details>
<details>
<summary><strong>Why is my virtual camera missing?</strong></summary>

Register OmniCapture Camera in **Settings → Devices**, then restart your browser or call application. Check Diagnostics if FFmpeg is missing.

</details>

## For developers

The current desktop source on the main branch is Electron, React and TypeScript, with Android connectivity through ADB/scrcpy and media processing through FFmpeg.

```powershell
git clone https://github.com/rajvisual/OmniCapture.git
cd OmniCapture\desktop
npm ci
npm run dev
npm test
```

| Command | Purpose |
| --- | --- |
| `npm run build` | Compile the desktop application |
| `npm run dist` | Build Windows NSIS installer |
| `npm run dist:store` | Generate Store packaging (maintainer workflow) |

[Changelog](CHANGELOG.md) · [GitHub releases](https://github.com/rajvisual/OmniCapture/releases) · [Store packaging guide](docs/MICROSOFT_STORE.md) · [Contributing](CONTRIBUTING.md)

The original Python CLI is archived on the [classic-cli branch](https://github.com/rajvisual/OmniCapture/tree/classic-cli). The public landing page is deployed from [gh-pages/docs](https://github.com/rajvisual/OmniCapture/tree/gh-pages/docs); Omni Owl is a website-only companion, not a desktop-app feature.

<details>
<summary><strong>Keyboard shortcuts</strong></summary>

| Shortcut | Action |
| --- | --- |
| Ctrl+R | Start/stop recording; refresh in Library |
| Ctrl+Shift+P | Pause/resume recording |
| Ctrl+B | Collapse/expand Capture sidebar |
| Alt+F | Toggle preview fullscreen |
| Alt+H / Alt+B / Alt+S | Android Home / Back / Recents |
| Alt+O / Alt+Shift+O | Phone screen off / wake |
| 1 / 2 | Capture / Library |
| Ctrl+, / Ctrl+/ | Settings / shortcut help |
| Ctrl+F / Ctrl+1 / Ctrl+2 | Search / list / grid |
| Enter / F2 / Del | Play / rename / delete selected file |

</details>

## Help and contribute

- [Report a bug or request a feature](https://github.com/rajvisual/OmniCapture/issues/new/choose)
- [Contribution guidelines](CONTRIBUTING.md) · [Developer architecture](docs/development.md) · [Support](SUPPORT.md) · [Code of conduct](CODE_OF_CONDUCT.md)
- [Security reporting](SECURITY.md)
- [Apache 2.0 license](LICENSE)

<div align="center">
  <a href="https://rajvisual.github.io/OmniCapture/">OmniCapture Studio</a> · Created by <a href="https://github.com/rajvisual">Rahul Raj / RajVisual</a>
</div>
