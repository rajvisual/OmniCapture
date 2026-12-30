# Microsoft Store Publishing Guide (MSIX / APPX)

**For users:** OmniCapture Studio is available free on the [Microsoft Store](https://apps.microsoft.com/detail/9P73JF2RW3LZ?hl=en-us). Install it there, then follow the [setup guide](SETUP.md). [Official website](https://rajvisual.github.io/OmniCapture/).

**For maintainers:** This document tracks the requirements and steps for preparing future Microsoft Store updates from the desktop source. The checklist below is a reference for future submissions, not a list of blockers for the live Store listing.

## 1. Partner Center Identity Setup

Before running the Store package build, reserve your app name (`OmniCapture`) in Microsoft Partner Center and replace the `build.appx` placeholder values in [desktop/package.json](../desktop/package.json):

```json
"appx": {
  "applicationId": "OmniCaptureDesktop",
  "identityName": "<YourPartnerCenterIdentityName>",
  "publisher": "CN=<YourPartnerCenterPublisherGUID>",
  "publisherDisplayName": "Rahul Raj",
  "displayName": "OmniCapture",
  "languages": ["en-US"]
}
```

## 2. Build MSIX / APPX Package

From `desktop/`:

```powershell
npx tsc --noEmit
npm run build
node --test tests/verify.mjs
npm run dist:store
```

Generated `.appx` / `.msix` packages will appear under `desktop/release/`.

## 3. Store-Specific Technical Notes Already Handled

- **Zero Startup UAC Prompts (Policy 10.2.4):** AppContainer/user-hive COM registration (`HKCU`) and DLL staging into `%LOCALAPPDATA%\OmniCapture\vcam` run automatically without requesting Administrator elevation on launch. System-wide (`HKLM`) registration is strictly optional and user-triggered from the UI button.
- **MSIX Read-Only Package Directory:** Virtual camera DLLs are copied into writable `%LOCALAPPDATA%\OmniCapture\vcam` with `ALL APPLICATION PACKAGES` (`S-1-15-2-1` / `S-1-15-2-2`) read/execute ACLs so sandboxed browsers (Chrome, Edge, Brave) can load `omni-vcam64.dll` cleanly.
- **In-App Store Update Action:** `updates:open-store` (`ms-windows-store://downloadsandupdates`) is already wired in [electron/main.ts](../desktop/electron/main.ts).
- **Privacy Policy URL:** Point Partner Center to:
  `https://github.com/rajvisual/OmniCapture/blob/main/PRIVACY.md`

## 4. Before Final Submission Checklist

- [ ] Replace `build.appx.publisher` and `build.appx.identityName` with exact Partner Center Product Identity values.
- [ ] Bundle signed/clean `ffmpeg.exe` in `bin/` (or verify external FFmpeg fallback notice in Store listing description) and keep [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) accurate.
- [ ] Run **Windows App Certification Kit (WACK)** locally against the generated `.appx` / `.msix` before uploading to Partner Center.
- [ ] Capture `1366x768`+ Light and Dark Store screenshots (`Capture Studio`, `Phone + Camera`, `Library`, `Settings`).

