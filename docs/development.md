# Development and architecture

This guide describes the current Electron-based desktop source on `main`. The application distributed in Microsoft Store may be on a different version. For the original Python application, see the [classic-cli branch](https://github.com/rajvisual/OmniCapture/tree/classic-cli).

## Architecture overview

```mermaid
flowchart LR
  Phone["Authorized Android device"] --> ADB["ADB / scrcpy"]
  ADB --> Services["Electron main and media services"]
  Windows["Windows screen and audio"] --> Services
  Services --- IPC["Preload / IPC"]
  IPC --- UI["React capture, library and settings"]
  Services --> FFmpeg["FFmpeg media processing"]
  FFmpeg --> Recordings["Local recordings"]
  Services --> Camera["Windows virtual camera"]
```

## Source map

| Directory | Responsibility |
| --- | --- |
| [desktop/src](../desktop/src) | React UI, views, components and theme |
| [desktop/electron](../desktop/electron) | Main process, preload and IPC |
| [desktop/electron/services](../desktop/electron/services) | Device, capture, FFmpeg, recording-library and virtual-camera logic |
| [desktop/native/studio](../desktop/native/studio) | Native Windows and Android helpers |
| [desktop/tests](../desktop/tests) | Automated regression and media tests |
| [bin](../bin) | Bundled device and native utilities |
| [gh-pages/docs](https://github.com/rajvisual/OmniCapture/tree/gh-pages/docs) | Static website and website-only Owl SDK |

## Build and checks

Follow [Contributing](../CONTRIBUTING.md). For a clean install use `npm ci` in `desktop/`. Run renderer type checking, the main and renderer builds, and `npm test`.

Manual smoke checks for relevant changes:

- Launch in light and dark themes; confirm settings and Library navigation.
- On an authorized Android device, connect, scan, preview and disconnect.
- Test recording, pause/resume, audio synchronization and file playback.
- Test virtual camera separately in a compatible Windows video app.
- Verify that recordings and settings remain local as documented in [Privacy](../PRIVACY.md).
- Check that startup and device errors are actionable.

The [Microsoft Store packaging guide](MICROSOFT_STORE.md) is for maintainers. No packaging or Store publication is needed to test an ordinary contribution.

## Distribution

The [Microsoft Store](https://apps.microsoft.com/detail/9P73JF2RW3LZ?hl=en-us) is the recommended install/update channel. [GitHub releases](https://github.com/rajvisual/OmniCapture/releases) can contain older builds; do not assume the newest GitHub release equals the current Store version. Source versions are recorded in [desktop/package.json](../desktop/package.json).
