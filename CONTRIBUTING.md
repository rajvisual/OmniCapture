# Contributing to OmniCapture Studio

Thank you for helping improve OmniCapture. The current Windows studio lives in `desktop/`; the original Python implementation is retained for historical and compatibility work.

## Before you start

- Check [existing issues](https://github.com/rajvisual/OmniCapture/issues).
- For installation and phone troubleshooting, follow [the Store setup guide](docs/SETUP.md).
- For vulnerabilities, use [private security reporting](SECURITY.md), not a public issue.
- Follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## Build and test the desktop source

Use Windows 10/11 x64, Git, Node.js 22 and npm. FFmpeg and an authorized Android device are needed for relevant manual capture tests.

```powershell
git clone https://github.com/rajvisual/OmniCapture.git
cd OmniCapture/desktop
npm ci
npm run dev
```

In another terminal, from `desktop/`:

```powershell
npx tsc --noEmit
npm run build
npm test
```

The automated suite includes Windows binary checks and media regression tests. FFmpeg-dependent tests may skip if the tools are unavailable. A real device and manual virtual-camera/capture smoke test are still needed for changes to recording, ADB, permissions, or media pipelines.

## Where to work

| Area | Path |
| --- | --- |
| Renderer and UI | `desktop/src/` |
| Electron entry point and IPC | `desktop/electron/` |
| Recording and device services | `desktop/electron/services/` |
| Native helpers | `desktop/native/studio/` |
| Desktop tests | `desktop/tests/` |
| Website and Omni Owl | [gh-pages/docs](https://github.com/rajvisual/OmniCapture/tree/gh-pages/docs) |
| Original Python CLI | [classic-cli](https://github.com/rajvisual/OmniCapture/tree/classic-cli) |

## Submit a pull request

1. Fork the repository and create a focused branch.
2. Make the smallest relevant change; add regression tests where practical.
3. Run the checks above. Include screenshots for UI changes and describe device-specific limitations.
4. Explain the problem, approach, and test results in the PR. Link the relevant issue.

Do not commit personal recordings, device identifiers, environment files, OAuth credentials, tokens or signing material. Do not include secrets in logs or screenshots. Keep unrelated formatting and generated binaries out of your change.

The Microsoft Store is the recommended distribution channel. Signing, packaging and Store submissions are maintainer tasks, not required for normal contributions.

See [development and architecture](docs/development.md) for the repository map.
