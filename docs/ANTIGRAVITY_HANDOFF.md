# OmniCapture Desktop 3.0.6 Revision 20 | Antigravity handoff

Windows x64 · local unsigned release

CaptureStudioView.tsx and index.css remove the 202px collapsed placeholder. Only mount the sidebar when expanded. The same recording controls render in the Capture header when collapsed. No capture pipeline changes.

Isolated Electron test C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\work\rev20\ui.cjs checked sidebar toggle, Ctrl+B, Library round-trip and simulated active and paused sessions. Stage width increased from 588 to 868 at 960x620 and from 994 to 1274 at 1366x720. No live recording test. All 18 existing tests passed. Unsigned MSIX contents verified.

Unsigned MSIX C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Studio-3.0.6.0-x64.msix prepared for Store submission with the original identity using C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\work\rev20\package-msix.py. SHA256 27b084058983cc80587a2551e764b8c46aa8c3c6e0a9907dc98e6f9e863b8b5b

Installer desktop/release/3.0.6-r20/OmniCapture-Desktop-v3.0.6-Setup.exe
SHA256 6BB41DB4EDC05AA5DE195A43CAE083F7A04D084F7AB35BFE9C370168C743AC9F
Packaged app.asar SHA256 C904BE344F5F2A2FFED5FE4FC65D8C72DE8ACE8E7CC2C26A26A18D10DEB06D0D

Rollback when idle by exiting OmniCapture and running the retained installer under desktop/release/3.0.5-r19. Source patch C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision20.patch. From repo root back up edits and run git apply --reverse --check with the quoted patch path before applying --reverse. Relative to the previous working tree, not HEAD.

---

# OmniCapture Desktop 3.0.5 Revision 19 | Antigravity handoff

Windows x64 · local unsigned release

LibraryStudioView.tsx and index.css implement single click, Ctrl toggle, anchored Shift ranges and additive Ctrl+Shift ranges in both layouts. Double-click opens the full player. The center play control keeps inline preview. Blank space clears selection. More actions and right-click target the selected group or select a new item. For a group only Copy, Move and Delete are available. Existing main process Recycle Bin confirmation retained. Clip info, pairing and integrity checks remain in Recording details.

Isolated Electron regression C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\work\rev19\ui.cjs uses temporary clip copies, simulated dialogs and a sandbox trash destination. List and Grid tests passed including selection, player opening, menu scope, copy, move, delete cancellation and confirmed deletion. All 18 existing tests passed. Installed over Revision 18 with settings preserved and startup smoke check passed. All 106 MSIX files verified. No live capture tests or Store submission.

Unsigned MSIX C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Studio-3.0.5.0-x64.msix prepared for Store submission with the original identity using C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\work\rev19\package-msix.py. SHA256 e17ab50043363d2244cd75095a37c1a5e333ddf3a4649df3cbe3377fa4b6956a

Installer desktop/release/3.0.5-r19/OmniCapture-Desktop-v3.0.5-Setup.exe
SHA256 F9F8821DD41DEBFEB08D5E79CC34EAB196560BE5D1ACD88A13E7E48792E13E30
Packaged app.asar SHA256 5EB51A7D8DC44D7ED99350E1191D80DCA62E686DFFFF4858351D442FC865BC57

Rollback when idle by exiting OmniCapture and running the retained installer under desktop/release/3.0.4-r18. Source patch C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision19.patch. From repo root back up edits and run git apply --reverse --check with the quoted patch path before applying --reverse. Relative to the previous working tree, not HEAD.

---

# OmniCapture Desktop 3.0.4 Revision 18 | Antigravity handoff

Windows x64 · local unsigned release

src/index.css sets the default app font to Manrope (variable 200–800, bundled from https://github.com/google/fonts/tree/main/ofl/manrope with public/Manrope-OFL.txt). StudioTitleBar.tsx scopes the original Outfit SemiBold to the top-left wordmark at 12.5px with its original spacing. Version metadata updated for the MSIX upgrade. No recording or device logic changed.

Isolated Electron test C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\work\rev18\ui.cjs verified loaded faces, computed styles and compact control widths across Capture in both themes, Menu, nine Settings panels, Library list and grid, intro and guide. All 18 automated tests passed. The packaged font assets, licenses, HTML, CSS and JS matched the tested build. No live capture tests or Store submission. Installed over Revision 17 and checked settings integrity and first launch with an isolated profile.

Unsigned MSIX C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Studio-3.0.4.0-x64.msix prepared for Store submission with the original identity using C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\work\rev18\package-msix.py. SHA256 e174de2ecf04350f2494e0e92e0350062de9e40bb8d125dd9a307b50b209c514

Installer desktop/release/3.0.4-r18/OmniCapture-Desktop-v3.0.4-Setup.exe
SHA256 8DD9C8EBAF31248C7103FFD343AF64166E519C9DA891BCFB4520AE0E33D19216
Packaged app.asar SHA256 76FD896632FABA8FF96279C072B1DEC0A601524F49BF75C0F06A8517BA5DE42E

Rollback when idle by exiting OmniCapture and running the retained installer under desktop/release/3.0.3-r17. Source patch C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision18.patch. From repo root back up edits and run git apply --reverse --check with the quoted patch path before applying --reverse. Relative to the previous working tree, not HEAD.

---

# OmniCapture Desktop 3.0.3 Revision 17 | Antigravity handoff

Windows x64 · local unsigned release

App.tsx and components/SpotlightTour.tsx show the first-run dialog until Skip, Escape, Finish or Connect phone. Menu > Demo tour replays it without resetting onboardingCompleted. Eight real targets include audio, recording, Library, Menu and Help. Native dialogs isolate focus. First-run and idle Library replay show a demo stage with previews suppressed. Capture settings and Library filters are retained. Fresh profiles now default to PC screen in configService instead of requiring a connected phone. Existing saved capture modes are untouched.

components/ConnectionGuide.tsx and guidance.css provide four numbered steps, offline video on demand, Check again, current USB or Wi-Fi state, troubleshooting and links to Devices and Diagnostics. No authorization prompts are accepted by the tour. Instructions follow Android developer documentation and Xiaomi MIUI support KA-06515.

Tests use C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\work\rev17\ui.cjs with temporary profile and mocked adb:status. Tested first launch, Skip and Finish persistence across reload, menu replay, Library return, spotlight bounds at 960x620, video decoding, status changes, Diagnostics and Escape. All 18 automated tests passed. No live phone setup or recording tests in this revision. Installed over Revision 16. User settings hash preserved, app.asar matched. Verified first-launch tour on installed build with clean profile and Menu replay on existing profile. All 106 MSIX inputs verified. No Store submission or MSIX install performed.

Unsigned MSIX C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Studio-3.0.3.0-x64.msix prepared for Store submission with the original identity using C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\work\rev17\package-msix.py. SHA256 8a59b90da355303f82057c20fd834b47c306bcf84482da5adc694c7902d0ed0d

Installer desktop/release/3.0.3-r17/OmniCapture-Desktop-v3.0.3-Setup.exe
SHA256 77D23AF502558CA449352866B5D05F03587839165C8CC7BBDFB90C7915AF5B68
Packaged app.asar SHA256 FD75DA41F79E666CB67C7F9D78075814E354728A65AF50C6E150A041F0411C2A

Rollback when idle by exiting OmniCapture and running the retained installer under desktop/release/3.0.2-r16. Source patch C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision17.patch. From repo root back up edits and run git apply --reverse --check with the quoted patch path before applying --reverse. Relative to the previous working tree, not HEAD.

---

# OmniCapture Desktop 3.0.2 Revision 16 | Antigravity handoff

Windows x64 · Local unsigned build

App.tsx, StudioTitleBar and NavigationRail add functioning 1/2 workspace navigation outside fields, Ctrl+/ shortcut help, arrow-key menu navigation and non-blocking notifications. SettingsStudioView adds a local category and keyword index with Ctrl+F, Enter to jump and a temporary highlight. Keep destinations in sync with labels. Removed shortcut listings that did not have handlers. CaptureStudioView now reports preview errors and explains phone readiness before recording, defaults the PC tab to PC screen alone, and adds Ctrl+Shift+S for preview snapshots. The PC recorder remains independent of its preview.

LibraryStudioView supports combined source, filename, format and local YYYY-MM-DD modified date searches. F5 and Ctrl+R refresh Library with success/error feedback. Ctrl+R in Capture still controls recording. The layout and sort options persist in localStorage under library.view and library.order. Search terms and selections do not persist. No recording pipeline changes.

Isolated UI harness C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\work\rev16\ui.cjs uses mock display sources, temporary user data and synthetic clips. Type check, build, 18 automated tests and isolated UI tests passed. Verified navigation, preview failure status, keyboard help, settings lookup and expansion, Library search and sort, refresh feedback, inline playback and selection. Installed over Revision 15, app.asar matched, saved settings hash unchanged and isolated startup passed without console errors. No live recording tests in this revision.

Installer desktop/release/3.0.2-r16/OmniCapture-Desktop-v3.0.2-Setup.exe
SHA256 00ADA8632514C0C77ACBB19A82F7D32C8141D0870C8926DBC59A4E9E76F6AA22
Packaged app.asar SHA256 260F9DB66222B598B1EC3EBF0A7ADE81DE6063B652F0583EEB52BA2570641756

Rollback when idle by exiting OmniCapture and running the retained installer under desktop/release/3.0.2-r15. Source patch C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision16.patch. From repo root back up edits and run git apply --reverse --check with the quoted patch path before applying --reverse. Relative to the previous working tree, not HEAD.

---

# OmniCapture Desktop 3.0.2 Revision 15 | Antigravity handoff

Windows x64 · Local unsigned build

LibraryStudioView.tsx replaces checkboxes with selectable labels and highlighted rows/cards. Click the title or metadata to toggle, Shift-click for ranges, Ctrl+A for visible items, Esc to dismiss a preview or clear selection. The contextual select-all control is text. Grid uses visible-only HTML video via the existing restricted omni-media URL, a still frame and duration, a single active inline player and an expand action for the original full player. Unsupported clips retain the full player fallback. App.tsx passes overlay state to stop playback behind settings. index.css removes the checkbox column and sizes preview cards. Revision labels updated. No config or capture engine changes.

Test harness C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\work\rev15\ui.cjs uses temporary copies of synthetic MP4 clips. Checks list/grid selection, range selection, stills, playback, switching players, card overflow and list cleanup. Type check, Vite, 18 automated tests and isolated Library UI checks at 1366x720 and 960x620 passed. Installed over Revision 14 with identical settings hash. Installed app.asar matched the build. Startup passed with the existing Chromium media_stream_manager null URL warning. No live camera recording tests.

Installer desktop/release/3.0.2-r15/OmniCapture-Desktop-v3.0.2-Setup.exe
SHA256 4D94D708B441BACA9D23C62191C1FBCFDC6CCF2AFEE716E87A523930D3D3AB03
Packaged app.asar SHA256 24B5AD0710E19B8F2C20361BDE50A736AB7A084F8CD01B6B37C1BA001B1A773C

Rollback when idle by exiting OmniCapture and running the retained installer under desktop/release/3.0.2-r14. Source patch C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision15.patch. From repo root back up edits and run git apply --reverse --check with the quoted patch path before applying --reverse. Relative to the previous working tree, not HEAD.

---

# OmniCapture Desktop 3.0.2 Revision 14 | Antigravity handoff

Windows x64 · Local unsigned build

Typography update only. Outfit Latin 400/500/600/700 from OmniCapture-Brand-Kit-v2/09-fonts in desktop/src/assets. Licence in desktop/public/Outfit-OFL.txt. Segoe UI fallback for other scripts. No operating system font installation. index.css shares the family across the workspace, forms and modal. Body 12px, Settings labels 13px Medium, workspace headings 18px and settings page titles 19px SemiBold. StudioTitleBar uses the brand weight 600. Settings buttons switch theme colours together. No config or media engine changes.

Test harness C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\work\rev14\ui.cjs uses temporary profiles, simulated PC display input, dark and light screenshots and font checks. Type check, Vite, all 18 tests and nine settings overflow checks passed. All four packaged font files matched the kit. Installed over Revision 13 with identical user settings hash. Installed isolated launch passed with Chromium media_stream_manager warning about a null URL. No new live capture tests.

Installer desktop/release/3.0.2-r14/OmniCapture-Desktop-v3.0.2-Setup.exe
SHA256 1D58F73AD70E89E027536BE1AD216CC4F537BB7673ED40B9F541A56BAEF878D0
Packaged app.asar SHA256 4AD0338308961D19264CF0D07CAAB01BEDF1EE6B4134E1348C465B4A9F3D5AD0

Rollback when idle by exiting OmniCapture and running the retained installer under desktop/release/3.0.2-r13-final. Source patch C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision14.patch. From repo root back up edits and run git apply --reverse --check with the quoted patch path before applying --reverse. Relative to the previous working tree, not HEAD.

---

# OmniCapture Desktop 3.0.2 Revision 13 | Antigravity handoff

21 December 2026 · Windows x64 · Local unsigned build

Menu > Settings and Ctrl+, open a centred modal over Capture or Library. Escape or Close returns to the existing workspace. Settings is removed from NavigationRail. App.tsx handles links and System colour preference. SettingsStudioView.tsx and index.css provide the nine categories. CameraProfiles.tsx adds four starter targets and saved cameraProfiles (name, size, fps, mbps). Saving does not apply. Applying changes the next phone camera target and resets manual controls on size or fps changes. Existing camera adaptation and strict mode still govern actual output. No global shortcuts or automatic device changes added.

Performance uses the existing encoder detector. Optional pcEncoder='cpu' in both AppConfig types forces libx264 in ffmpegService for desktop streams including combined PC recording. Default auto. No changes to phone encoder or preview.

TypeScript, Vite and 18 Node tests passed. Isolated Electron with mock screen sources checked menu, Library return, Escape, Ctrl+comma, themes, custom profile creation, built-in application, CPU preference and horizontal overflow on nine pages at 960x620. No new live device or recording tests. QA harness at C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\work\rev13\ui.cjs.

Installed for the current user over idle Revision 12. Configuration hash unchanged and installed archive matched. Isolated startup passed with Windows Graphics Capture GetFrame warnings. PC preview was not verified. Reopened the installed app and verified Menu > Settings, the nine categories, Dark theme and no Settings rail entry. The earlier r13 directory is a preliminary package. Use r13-final only.

Installer desktop/release/3.0.2-r13-final/OmniCapture-Desktop-v3.0.2-Setup.exe
SHA256 D54634C97E5EC6E6E04FD9D0755DC89588EA890155560A85227E3F317B9D442D
Packaged app.asar SHA256 B5C0AC0D819D99BF0BFD23CF463C9BF78BBBBEA9D892B32D6118D933EF53C1C7

Rollback when idle by exiting OmniCapture and running the retained r12 installer under desktop/release/3.0.2-r12. Choose Light or Dark first if using System. Back up the user config and any edits. Source rollback patch C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision13.patch. From repo root use git apply --reverse --check with the quoted patch path and only apply --reverse if clean. This patch is relative to the prior working tree, not HEAD.

---

# OmniCapture Desktop 3.0.2 Revision 12 | Antigravity handoff

21 December 2026 · Windows x64 · Local unsigned build

Removed Liquid Glass and transparency controls from App.tsx, SettingsStudioView, index.css and theme types. ConfigService loads the retired glass theme as Light and discards glassTransparency. Existing Dark and Light preferences remain unchanged. The normal settings save persists the migration. No recording changes.

Type check, 17 automated tests and isolated Electron checks covered an old Glass profile, appearance options and switching between Light and Dark.

Installer desktop/release/3.0.2-r12/OmniCapture-Desktop-v3.0.2-Setup.exe
SHA256 8AD553D4E69A8BE8799C007D0EFB8759A722BFB3E4402AC40839E70DC5C2877E
Installed app.asar SHA256 04974FCEAD284825E5DF2E6DFF69B2B0A840F9E2436F65D8A28ED6EB80CF1120

Revision 11 was built but never installed. For the last installed version close capture and the webcam, exit OmniCapture and run the installer under desktop/release/3.0.2-r10-glass. The source patch reverses to the immediately preceding Revision 11 working tree. Back up edits and run git apply --reverse --check with the quoted patch path at the repo root, then git apply --reverse only if clean.

Patch C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision12.patch

---

### Earlier Revision 10 handoff

21 December 2026 · Windows x64 · Local unsigned build

Added optional Liquid Glass in General → Appearance through index.css, App, Settings and both theme types. Existing Light and Dark remain selectable. This Windows renderer theme does not include a macOS port.

Removed Teleprompter from Capture and its shortcut from Settings. Removed the script window and IPC route from studioWindows.ts, main.ts and preload.ts and the renderer type in src/types.ts. App and Settings identify Revision 10. Cursor highlighting remains. No camera or audio changes.

Type check, 17 tests and isolated Electron checks for Capture, Shortcuts, camera and audio controls and cursor highlighting passed.

Installer desktop/release/3.0.2-r10-glass/OmniCapture-Desktop-v3.0.2-Setup.exe
SHA256 79A93792708CE0A95895BA9C6F5688BD322304DFE1CD60C48752093F2FB98760
Installed app.asar SHA256 45F94B01C4F8CB6462D48ADAD3B3260C37F6998AD77C18AFD76B527F04710183

To restore Revision 9, stop capture and webcam, close OmniCapture and run the installer under desktop/release/3.0.2-r9. For source rollback back up edits and run git apply --reverse --check with the quoted patch path from the repository root. Use git apply --reverse only if clean.

Patch C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision10.patch

---

### Earlier Revision 9 handoff

21 December 2026 · Windows x64 · Local unsigned build

## Capture tools

Settings → Camera provides Auto calibrate. It chooses a compatible 16:9 size up to 1080p, 30/24/15 fps and 24 or 12 Mbps using reported sensor and H.264 encoder capabilities. It is a capability check, not an optical calibration or sustained performance guarantee. Settings are applied only on request. Run it again after changing phones. Manual controls are bound to the scanned device and facing. Changing size, frame rate or facing resets manual mode. Use Scan lens, enable supported controls and apply. Manual focus uses diopters, exposure pairs ISO and shutter time, and white balance uses supported presets. Wide crop is available with automatic controls only.

The new Camera2 helper uses the authorized ADB shell and scrcpy 3.3.4 CameraManager on Android 12+. No APK is installed. The helper and scrcpy runtime are copied to /data/local/tmp/omni-camera9.jar and omni-base9.jar on the selected phone. Manual mode uses a separate camera producer with the existing H.264 transport and timing. The normal camera path remains the default. If manual mode fails, restore auto. Filters are opt-in. Camera recording uses FFmpeg hqdn3d, eq and unsharp with libx264 CRF 17 when enabled. The virtual camera applies the same filters before scaling. Capture preview stays original. Expect CPU and bitrate changes. With filters off the recorder still copies the compressed camera track.

Settings → Audio adds microphone noise suppression via afftdn, ±1000 ms offset, and Windows playback recording via a local WASAPI helper. If both playback and the PC mic are enabled, FFmpeg writes two named AAC tracks to the PC file. Windows playback can include every app using the default output. Players often select only the first track. Phone dual audio continues to use separate display and camera files. Negative offsets trim the start and positive offsets insert silence. These controls affect new recordings. Existing clips are untouched.

Capture → Highlight cursor creates a click-through ring for PC sessions. Teleprompter opens a floating script window with speed, size, reset and Ctrl+Enter to start or pause. Text lives in memory until closed. Windows content protection is requested. Check a sample before relying on capture exclusion.

## Engineering and tests

The patch includes desktop/native/studio helper sources, local build scripts and compiled jar/exe. Rebuild with the local JBR 21, Android 37.0 platform, D8 36 and Visual Studio 18 Build Tools before packaging if editing native code. package.json includes helpers in resources/bin. The renderer uses StudioTools.tsx, SettingsStudioView, CaptureStudioView, index.css, App and types. Main, preload and electron types expose the new operations. Services studio, studioWindows, ffmpegService, processManager, scrcpyStreamService and virtualCamService implement capture and filters. tests/live.mjs adds option mapping and filter checks.

17 tests, TypeScript, renderer and isolated Electron controls passed. The M2010J19CI rear scan picked 1080p/30 at 24 Mbps. Manual focus 3 D, ISO 400, 12 ms, daylight, sharpness 2, denoise 1 and contrast +5% produced 153 frames in 5.14 seconds, 29.77 fps with no decode error. Android confirmed manual focus 3 D, ISO 400, 12 ms and daylight on a repeat test at 28.90 fps. Short tests do not establish improved sharpness under all lighting.

PC test with suppression and −50 ms trim had 5.148 s video, 5.007 s mic, 4.837 s playback. A 740 Hz test tone registered on playback, and the ring appeared around the pointer. Five video frames dropped during packaging. Exact sync and sustained frame rate are unverified. Check long sessions under normal load. No full retest of every dual mode, phone mic, filtered webcam or other device in this revision. Existing user settings preserved. New features default off.

## Revert

Installer desktop/release/3.0.2-r9/OmniCapture-Desktop-v3.0.2-Setup.exe
SHA256 AB212BD0C03FEDFADEB35D26A634843217C65627CEBFAF3E849D2B8D41503BEB
Installed app.asar SHA256 069EB5244ED3669918473519AC3DCD73E7A613F40A7D97486952B11031A56872

Stop capture and the webcam, close OmniCapture, and run the installer in desktop/release/3.0.2-r8. For source rollback back up edits then run git apply --reverse --check with the quoted patch path from the repo root. Use git apply --reverse only if clean. Preserve earlier uncommitted work.

Patch C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision9.patch

---

### Earlier Revision 8 handoff

21 December 2026 · Local unsigned Windows build

## Selection and shortcuts

In desktop/src/views/LibraryStudioView.tsx the browse toolbar has no master checkbox. Selecting a clip reveals Select all, selected count, size, Move, Copy, Delete and Clear. Select all applies to current results. Deselect all or Esc restores browsing. Ctrl+A is still available as a deliberate shortcut. desktop/src/index.css puts sorting on the left and view and folder controls on the right.

Library shortcuts include Ctrl+F for search, Ctrl+1 or Ctrl+2 for list or grid, F5 to refresh, Ctrl+Shift+O for the recordings folder, F2 to rename one selection and Enter to play one selection. Search and rename preserve editing keys. Existing Shift-click, Delete with confirmation and Escape remain available. CaptureStudioView.tsx handles Ctrl+Shift+P for supported pause and resume. SettingsStudioView.tsx documents shortcuts. App.tsx and Settings show Revision 8. No recording backend changes.

## Verification and rollback

Type check and 15 tests passed. Electron UI checks used an isolated profile, temporary clips, synthetic keys and simulated pause, resume, folder, dialog and trash responses. No live microphone or camera test in this pass.

Installer desktop/release/3.0.2-r8/OmniCapture-Desktop-v3.0.2-Setup.exe
SHA256 AD7B435EAADD352B5CD93D0E2351EC21D905C778F691F2547D92BDB0E413A776
Installed app.asar SHA256 892613E17FA9869F1F55EB269F0D7DF895615F98FF1CCB7925C10EA6F9845D3C

To restore Revision 7, stop capture and webcam, close OmniCapture and run the installer from desktop/release/3.0.2-r7-final. For source rollback back up edits, then use git apply --reverse --check with the quoted patch path from the repository root. Use git apply --reverse only if clean.

Patch C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision8.patch

---

### Earlier Revision 7 handoff

21 December 2026 · Local unsigned Windows build

## Capture controls

desktop/src/views/CaptureStudioView.tsx and desktop/src/index.css simplify the sidebar. When idle, the main action stands alone. Ctrl+R stays in its tooltip and the shortcut list. The disconnected state gives a connection prompt. Free space appears below 2 GiB when known. Live source information and Settings remain available. Active recordings show elapsed time, supported Pause or Resume, and Stop. The preview timer is reserved for fullscreen. The status badge reflects paused and saving states. Held Ctrl+R and stop while saving are guarded. App.tsx and SettingsStudioView.tsx update the revision label. No encoding or camera settings changed.

## Verification and rollback

Type checking and 15 automated tests passed. Tested panel states using simulated session events in a separate Electron profile. No new physical recording tests for this layout change.

Installer desktop/release/3.0.2-r7-final/OmniCapture-Desktop-v3.0.2-Setup.exe
SHA256 9C0EC6D6A6ED2295E937F876ED23BE7939168909E7C2F395A7F300D30AA79D07
Installed app.asar SHA256 B3F5B08A05EB0EDA12C50CB74EEBA3AB750943A9DF21747E0EBC367631F8A3D8

To restore Revision 6, stop capture and webcam, close OmniCapture and run the previous installer in desktop/release/3.0.2-r6. For source rollback, back up edits and run git apply --reverse --check with the quoted patch path from the repository root, then git apply --reverse with the same path only if clean.

Patch C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision7.patch

---

### Earlier Revision 6 handoff

21 December 2026 · Local Windows x64 build · Unsigned

## Phone camera detail

User wants to keep 16:9. Preserve the selected 1920×1080, 24 fps, 32 Mbps settings. Settings → Camera → Resolution now offers Wide (1536×864) and 4:3 (1600×1200). Wide uses a centred 1536×864 crop of 1600×1200 on Android so preview and file share the same framing. The narrower field and lower output resolution are deliberate. Test against 1080p on a stationary subject. Changing capture mode cannot repair existing clips.

- desktop/src/views/SettingsStudioView.tsx adds the choices. App.tsx and Settings show Revision 6.
- desktop/src/views/CaptureStudioView.tsx retries 4K at 24 fps when higher rates fail and retries low rates at 30 before stepping down. Require target keeps the first choice only. Retry limit now follows actual candidate count.
- desktop/electron/services/scrcpyStreamService.ts and processManager.ts translate the Wide choice into camera size and crop in both server and command-line paths. virtualCamService.ts replaces fast bilinear webcam scaling with Lanczos. Native webcam output stays 1280×720. Watch CPU use on slower PCs.

## Checks and limits

The existing 68 s rear MP4 is 1920×1080 H.264 around 30 fps and 60.6 Mbps. No evidence of VGA fallback for this file. POCO M2010J19CI rear camera tests with audio off showed finer texture in a 1600×1200 sample than 1080p at 24 Mbps and 30 fps target. 4K/24 and other attempted larger modes produced no usable sample. The new Wide mode decoded at 1536×864. At a 30 target it averaged 24.4 fps under load. With a 24 fps target Wide measured 23.62 and standard 1080p measured 23.56 fps. Both passed FFmpeg integrity checks. Framing and motion changed between samples. Motion blur remains visible. No matched native Camera sample or long run in this pass. Synthetic 1536×864 input passed through OmniCapture Camera at 1280×720, rotated 640×480, 640×360 and 1920×1080, plus OBS at 1280×720. All returned 35 frames with 27–31 distinct frames and zero decoder warnings. Installed startup and UI checks used separate profiles. Type check and 15 project tests passed.

## Rollback

Installer desktop/release/3.0.2-r6/OmniCapture-Desktop-v3.0.2-Setup.exe
SHA256 6C3F36675F8798CBD9A8662E16C42B5FEB81E6450D5C13A0E4E9A7C189A70AE8
Installed app.asar SHA256 FF6AF790593A84733D652661D81BB3E8F748D41ADE79AC5E0B92832D0C49A2D1

Before reverting, choose 1080p in Settings, stop capture and webcam and close the app. Run the previous installer in desktop/release/3.0.2-r5. For source rollback back up edits, run git apply --reverse --check with the quoted patch path from the repository root, then git apply --reverse with the same path only if clean.

Patch C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision6.patch

---

### Earlier Revision 5 handoff

20 December 2026 • Windows x64 • Local unsigned desktop update

Installed over Revision 4 on this PC. The installed archive matched the build and the saved settings file was unchanged. The live webcam was stopped for installation. Check Settings → General for Revision 5. Earlier sections below describe previous builds.

## Library and webcam

- desktop/src/views/LibraryStudioView.tsx and desktop/src/index.css move sorting, List/Grid, Open folder and Refresh into the recordings bar. Sources and storage stay on the left. Narrow windows show icons with labels available on hover and to assistive technology.
- Click rows or checkboxes to toggle. Shift-click extends from a stable anchor. Ctrl+A includes only filtered rows and works with a focused checkbox. Search text keeps its own Ctrl+A. Partial selection shows a mixed checkbox. The toolbar shows count, size, Move, Copy, Delete and Clear. Esc exits selection after closing any open dialog. Changing filters clears the selection.
- desktop/src/components/StudioTitleBar.tsx and desktop/src/App.tsx remove the webcam button. A feed can remain live while browsing. Check or stop it in Capture. SettingsStudioView.tsx and App.tsx show Revision 5. No encoder or backend changes in this revision.

## Verification and rollback

Type checking and 15 automated tests passed. Isolated Electron checks used six temporary clips at 1366 and 960 pixels, including range and keyboard selection, switching layouts, copy, move, name collisions, cancel, delete and empty state. Dialog responses and trash were simulated. No new device recording tests in this UI pass.

Installer in desktop/release/3.0.2-r5/OmniCapture-Desktop-v3.0.2-Setup.exe
Installer SHA256 167B49F7B6BC377ADD840F16DA11D7FA54C91D1A0EA5E4466821A06BE97F1A53
app.asar SHA256 1DDD6C9BB2C3AE981AC2055388BB196CA60D5AB09B2C46701BF7387EFED5A60A

To restore the previous app, stop capture and webcam, close OmniCapture and run the Revision 4 installer in desktop/release/3.0.2-r4. To revert just this source and documentation update, back up local edits and run git apply --reverse --check followed by git apply --reverse with the quoted patch path from the repository root. Stop if the check fails. Preserve the earlier uncommitted work.

Patch C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision5.patch

---

### Earlier Revision 4 handoff

20 December 2026 • Windows x64 • Local unsigned desktop update

Revision 4 replaces Revision 3 on this PC. See Settings → General for the revision. The sections after the revision history describe earlier builds. No release was published, no commit was made and the legacy Python application is unchanged.

## What moved

- Capture now reserves the lower left for the timer, state, space, shortcut and Start/Stop or supported Pause/Resume actions. The recording folder is managed in Settings → General. The camera or quality link in Capture opens Settings. Audio switches live on Capture and the mic check stays in Settings → Audio.
- The Library left sidebar owns source filters, sorting, List/Grid, Open folder and Refresh. The permanent preview and details pane are gone. Play opens on request. More (…) opens file details, rename, location, integrity and paired-file tools. The application title bar remains.
- Click rows or checkboxes, Shift-click for a range or press Ctrl+A to select the filtered list. Move and Copy use a native directory picker. Same-name files are skipped. A failed move may leave two copies if the destination succeeded but source removal failed. Delete requires confirmation and uses the Recycle Bin. Failure never triggers a permanent delete. Active recordings are excluded.
- Settings → Recording quality offers Compact 8, Balanced 16, High 32 and Maximum 80 Mbps. Each sets all three bitrate targets. FPS and dimensions remain independent. The higher settings can greatly increase file size and device load. The installer leaves saved choices in place.
- Settings → Camera adds front/rear, size up to 3840×2160, 15/24/30/60 fps, bitrate, rotation, display power and fallback policy. Require target is a start check. It requires the exact reported size and a measured rate at least 90% of target. It cannot guarantee sustained fps. Dual phone display is still capped at 30 fps. PC uses native desktop dimensions.

## Verification and limits

The main and renderer TypeScript checks and 15 Node tests passed. Disposable Electron fixtures covered folder selection, copying, a partial move with collisions, retry, cancellation, simulated recycling and preset persistence. Dialogs and the trash endpoint were substituted in the UI test. No user clips were used. The actual recycle failure path was exercised without a working shell API. The temporary profile used an offline phone state.

Three synthetic 1366×768, 30 fps, three-second test patterns used this PC's h264_mf encoder with the production output options. All decoded. Measured file rates were 7.43, 10.81 and 10.85 Mbps at requested 8, 32 and 80 Mbps. The encoder and content determine achieved rates. The quality settings increase the available bitrate budget. They cannot add detail absent from the source. The phone's 4K and 60 fps combinations and 80 Mbps mode have not been validated on hardware. For comparison, the previous Xiaomi tests are retained below.

## Code and rollback

- CaptureStudioView, LibraryStudioView, SettingsStudioView, StudioTitleBar, App and index.css implement layout, settings, transport, file actions and navigation. The main and renderer type declarations, preload and main.ts connect actions and settings.
- configService, ffmpegService, processManager and scrcpyStreamService carry the selected quality to the encoders. recordingsService implements exclusive copying, move verification and Recycle Bin handling. tests/live.mjs adds transfer and bitrate tests.
- Run the following from desktop with the existing dependencies.

```powershell
.\node_modules\.bin\tsc.cmd --noEmit
npm.cmd test
npm.cmd run build:renderer
.\node_modules\.bin\electron-builder.cmd --win nsis --x64 --publish never --config.directories.output=release/3.0.2-r4 --config.win.signAndEditExecutable=false --config.npmRebuild=false --config.compression=normal --config.electronDist=node_modules/electron/dist
```

Installer in `desktop/release/3.0.2-r4` • SHA-256 `B4F319575F8E3C872FABDBD92FFD72C0FF77AB2EEE13C670F4CB7470114802AC`

Installed archive SHA-256 `748D7131F93A093FB1208C00ED3A19F04DE5EAE629EC1A60E5F2AFB1E636DBB5`

To restore Revision 3, close OmniCapture, back up your recordings and settings and rerun `desktop/release/3.0.2-final/OmniCapture-Desktop-v3.0.2-Setup.exe`. For source rollback, preserve subsequent edits and run from the repository root. This patch includes the changelog and handoff. Earlier patches only apply after reversing Revision 4.

```powershell
$patch = 'C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-Revision4.patch'
git apply --reverse --check "$patch"
if ($LASTEXITCODE -eq 0) { git apply --reverse "$patch" }
```

## Revision history

### Earlier Revision 3 handoff

20 December 2026 • Windows x64 • Local build • Based on main at `23d13caba02a1f5d0aef963a76e66d8f82fc885b`

The project is in `E:\github projects\OmniCapture`. The changed code is under `desktop`. Git was clean at the start. Changes are in the working tree, including new files. The original 3.0.2 package was already installed at the start of the second pass. Revisions 2 and 3 were installed in place for the current Windows user. No commit, push or store submission was made. The Python editions and native virtual camera driver were left alone.

## Revision 3 status

Windows reports 3.0.2 and About identifies Revision 3. The local installer is unsigned. The revision label distinguishes this build from the first 3.0.2 package. The ASAR digest below identifies the exact installed code. Settings were backed up before setup. Tests used separate directories and the temporary camera, desktop and microphone clips were removed after analysis.

### PC, USB and webcam verification

- A real ten-minute baseline run used the installed 3.0.2 recording services, the Xiaomi back camera and a 1366×768 Windows display at a 30 fps target. Both mics were off. The Windows Media Foundation encoder was selected. The recorder ran for 600.003 s.
- Both files decoded fully and had strictly increasing decode timestamps. The PC track was 600.100 s, 17,567 frames and 29.27 fps. The 1920×1080 camera track was 600.032 s, 17,976 frames and 29.96 fps. Their durations differed by 68 ms. The longest camera frame interval was 167 ms. PC capture had one 567 ms gap at startup and reported frame drops under load. Matching durations alone cannot establish lip sync.
- A separate accelerated phone timing test simulated ten minutes of active time plus nine pauses. The 15 fps and 30 fps files measured 599.966 and 600.000 s. Both decoded. Only the PC plus phone test ran for ten real minutes.
- Reproduced a static virtual webcam after off/on. DirectShow returned 50 identical frames, and the decoder logged missing PPS. Disabling the output discarded the live preview configuration. Restart now preserves SPS/PPS for that stream and waits for a fresh keyframe. Changing streams clears the old headers. Rotation keeps the feeder running. The title bar shows Live or Waiting and offers Turn off across tabs.
- After repair, moving synthetic frames passed through OmniCapture Camera at 1280×720, 640×480 after 90° rotation, 640×360 and 1920×1080. The OBS Virtual Camera bridge passed at 1280×720. There were no decoder warnings. The native feed remains 1280×720. Negotiating larger output does not increase source detail.
- In Revision 2 the actual phone fed DirectShow with 34, 39 and 37 distinct frames out of 40 at initial enable, re-enable and Library navigation. The PC microphone had measurable AAC audio but simultaneous PC video averaged 9.66 fps. A smaller buffer alone still produced a 723 ms gap. Opening DirectShow before GDI with limited probing and a 40 ms audio buffer gave 28.76 fps and a 67 ms maximum interval in the isolated trial. Revision 3 includes this fix.
- Revision 3 with the PC mic enabled measured 29.07 fps and AAC peak −19.2 dBFS, with a 100 ms maximum PC frame interval. Camera and PC file durations differed by 42 ms. A 2.033 s camera hold followed by 1 ms intervals exposed a clock correction on late delivery. The final liveMux.ts preserves source timing through delayed batches. The test suite now covers a 2 s burst. A forced stall also coincided with an early stop. CaptureStudioView now leaves active transport teardown to the recording service instead of ending a session on a transient device poll. In the final 1.5 s forced-delay retest with mics off during packaging, DirectShow delivered 39, 37 and 38 distinct frames out of 40 across enable, restart and Library. Both outputs decoded and stopped normally. Camera measured 18.580 s and PC 18.133 s. The 447 ms difference and peak frame intervals of 400 ms on camera and 533 ms on PC remain heavy-load limits. The exact cause of the earlier disconnect was not independently isolated.

### Additional file map

| File under desktop | Change since first 3.0.2 |
|---|---|
| `electron/services/virtualCamService.ts` | Handles webcam restart, rotation, pressure on the video pipe and worker failure. Assembles NV12 frames without repeatedly copying partial buffers. |
| `electron/services/scrcpyStreamService.ts`, `src/components/H264StreamCanvas.tsx` | Preview joins on a fresh keyframe, including when the decoder falls behind. |
| `electron/main.ts`, `electron/preload.ts`, `src/types.ts` | Deliver webcam status and errors to the renderer. |
| `src/App.tsx`, `src/components/StudioTitleBar.tsx`, `src/views/CaptureStudioView.tsx` | Keep the live session mounted across tabs, show actual webcam state, prevent duplicate desktop preview requests and release superseded streams. |
| `electron/services/ffmpegService.ts`, `electron/services/processManager.ts` | Match the Windows default endpoint by GUID each time. Refuse ambiguous mic selection. Start DirectShow before GDI. Log final PC frame statistics. |
| `scripts/after-pack.js`, `src/views/SettingsStudioView.tsx` | Embed app version in Windows executable properties and show the revision in Settings. |
| `tests/live.mjs` | Three more tests cover restart and recovery, default microphone selection and audio-first argument order. |

## What the December 19 files showed

FFprobe measured these container durations. Every camera in this table was 640×480 at a reported 30 fps. Only the PC file contained AAC. The phone display files were 496×1080 labelled 60 fps.

| Pair | Display | Camera | Difference |
|---|---:|---:|---:|
| 21:13:52 phone, with pause | 4.533 s | 13.033 s | 8.500 s |
| 21:14:41 phone, continuous | 3.800 s | 7.233 s | 3.433 s |
| 21:15:25 PC + phone | 11.107 s | 8.833 s | 2.273 s |

The raw H.264 pipe discarded packet timestamps. Input frame rate was assigned from settings even when the display delivered fewer frames. The app also wrote the cached preview keyframe, skipped intervening frames and continued with new deltas. A keyframe flag at time zero therefore did not guarantee a coherent sequence. In the 21:08:07 sample, measured mean luma was 8.1 at frame zero and 108.5 by frame ten. Replaying the packet sequence in memory without the cached first image produced 108.6 for the first fresh frame. This supports a reference-frame problem. Exposure may still vary by phone. No original file was modified.

## Files and behavior

All paths below are relative to `desktop/`.

| File | Review focus |
|---|---|
| `electron/services/liveMux.ts` (new) | Parses Annex B SPS/PPS and IDR units. Sends timestamped AVC and optional AAC over an FLV pipe to FFmpeg for stream copy. Anchors source PTS to session time, subtracts pauses and records clock resets, gaps, skipped frames, first IDR and bitrate. |
| `electron/services/scrcpyStreamService.ts` | Waits for new IDRs at start, resume and configuration changes. Requests a 0.33 s interval on Android API 25+, 1 s on older systems. Reports observed packet fps, limits pipe buffering and drains on stop. Preview caching is separate. |
| `electron/services/phoneAudio.ts` (new) | Uses separate scrcpy 3.3.4 AAC tunnels on record request. Discards warmup audio and waits for samples before arming. Cleans up the specific TCP forward and child on stop. |
| `electron/services/processManager.ts` | Starts both phone tracks with one time origin after audio preparation. Routes playback to display and phone mic to camera. Fixes muted scrcpy fallback, mixed pause support, incomplete pairs and duplicate save notifications. |
| `electron/services/ffmpegService.ts` | Avoids PC file overwrite and sets the PC encoder keyframe interval from fps. |
| `electron/services/mediaInfo.ts` (new) | Probes selected files, verifies decoding and exports a new 1920×720 side-by-side MP4. Audio tracks stay separate. |
| `electron/main.ts`, `electron/preload.ts`, `src/types.ts` | Local media range requests, recording readiness, disk and duplicate-start guards, scoped file checks for probe, verification and export. Ends sessions before preview teardown. |
| `src/views/CaptureStudioView.tsx` | Requests selected camera size and fps, retries at lower settings, shows fallback and measured rate. Displays audio requests instead of a simulated active meter. Persists quality and shows preparation state. |
| `src/App.tsx` | Keeps Capture mounted during recording across tab changes. Surfaces recording warnings. |
| `src/views/LibraryStudioView.tsx` | Wraps names, shows real file properties, duration difference, loading state, linked playback, integrity check and export. Pairing uses the timestamp in original filenames. |
| `src/views/SettingsStudioView.tsx` | Explains routing and offers a user-triggered two-second PC mic input check with a short beep. |
| `tests/live.mjs` (new), `package.json`, `package-lock.json` | Six new regression tests, test command and 3.0.2 metadata. No new dependency. |

The root changelog points here. Include untracked files if preparing a commit. Use the [scrcpy protocol notes](https://github.com/Genymobile/scrcpy/blob/v3.3.4/doc/develop.md), [audio options](https://github.com/Genymobile/scrcpy/blob/v3.3.4/doc/audio.md) and [Android keyframe interval reference](https://developer.android.com/reference/android/media/MediaFormat#KEY_I_FRAME_INTERVAL) when updating the bundled server.

## First 3.0.2 verification

- TypeScript main and renderer checks, Vite production build, Windows packaging and the original ten Node tests passed. Revision 3 passes all thirteen tests. The synthetic MP4 and MKV pairs measured 3.966 and 4.000 s for 4 s active time across a 3 s pause. The export test verified separate AAC tracks and byte-identical inputs.
- Hidden Electron test with isolated settings and synthetic media confirmed wrapped names, both metadata panels, a 1 s duration difference and two advancing players. The first check at 1.1 s was too early, so the repeat waited for playback.
- USB tests ran the compiled recording services on Xiaomi M2010J19CI, API 31. The device returned MediaCodec 0xfffffff4 at 1920×1080/60 while also streaming its display. 1920×1080/30 worked. The display measured 496×1080 with a 30 fps cap. Actual average fps includes waits and variable delivery.
- An initial run exposed delayed AAC discovery. Waiting for both sources before starting fixed the missing tracks. The integrity check now preserves the source clock to avoid false duplicate-timestamp errors from FFmpeg's null output.
- The following two runs had AAC on both files, measurable signal, strictly increasing video timestamps and clean decodes. Track presence and amplitude are measured. No listening test or physical lip-sync calibration was done.

| USB run | Display video | Camera video | Display file | Camera file | Average fps, display / camera |
|---|---:|---:|---:|---:|---:|
| 11.6 s active, 2 s pause, before shorter interval | 11.651 s | 11.627 s | 11.651 s | 11.661 s | 17.77 / 22.71 |
| 8.5 s continuous, shorter interval | 8.556 s | 8.557 s | 8.710 s | 8.628 s | 28.63 / 26.18 |

In the last run, the first fresh camera frame arrived at 193 ms and the display frame at 344 ms. Camera mean luma stayed between 74.38 and 74.58 at frames 0, 1, 10, 30 and 60. No interval over 100 ms was reported during continuous delivery. Audio started at 25 ms in both files. Audio tails account for the longer container durations. The six temporary USB test clips were removed after verification.

## Limits and retest priorities

- Audio preparation took about seven seconds on this device. Wait for REC. If a requested source fails, check the warning and the resulting tracks. Android playback capture can be restricted. The device may route its own audio away from the speaker.
- Waiting for a fresh keyframe can hold an image briefly at the start or after Resume. A very short take ending before any IDR can fail. Firmware may ignore interval or fps requests. The gap count measures timing gaps, not a definitive count of dropped frames.
- Still open for broader QA are an uninterrupted ten-minute run on the final revision with mic enabled, a real ten-minute dual-phone take with multiple pauses, other phone models, unplug during capture and real Zoom, Meet and OBS sessions. The tested Windows DirectShow endpoints and OBS bridge require no meeting or transmission. The phone and PC mic tests measured tracks and levels without listening to private content.
- FFmpeg and FFprobe must be discoverable locally. The integrity scan times out at two minutes. Library pairing relies on unrenamed timestamped filenames. Play together follows the selected clip, so choose the longer clip for full playback. Side-by-side export holds the shorter picture at the end. Old timing and missing audio cannot be reconstructed by export.
- The final packaged app opened and exited cleanly with no console errors in hidden smoke mode. The installer is unsigned. Packaged launch used the hidden smoke mode, which bypasses tray and driver registration. Current-user desktop upgrades were tested. Microsoft Store packaging was not tested.

## Build and rollback

Run from `desktop` with installed dependencies. The packaged test used a separate release folder. The local icon hook ran and Windows signing was skipped.

```powershell
.\node_modules\.bin\tsc.cmd --noEmit
npm.cmd test
npm.cmd run build:renderer
.\node_modules\.bin\electron-builder.cmd --win nsis --x64 --publish never --config.directories.output=release/3.0.2-final --config.win.signAndEditExecutable=false --config.npmRebuild=false --config.compression=normal --config.electronDist=node_modules/electron/dist
```

The installed executable is `%LOCALAPPDATA%\Programs\OmniCapture\OmniCapture.exe`. The archive is `resources\app.asar` under this folder.

| Package | SHA-256 |
|---|---|
| Installed Revision 3 archive | `3DD5AD92C0C5E3C59CFC431BBCF5871FDD7D25C293DF5FDD271162F6006B15AD` |
| `desktop\release\3.0.2-final\OmniCapture-Desktop-v3.0.2-Setup.exe` | `137FD962E55564B4581B581EC36026B34C723FDF886B9988A03ED06089EA58B4` |
| First 3.0.2 installer in `desktop\release\3.0.2` | `3D65EC09E3B14834DFDE70347CC7A1101CB75497E49B7066824D547C92C02141` |
| Original 3.0.1 installer in `desktop\release` | `3707A35BBE8D1751162836037C70E7158DE2105091632164EEE3ECB4764C332F` |

To revert only the installed application, close OmniCapture, back up `%APPDATA%\omnicapture-desktop` and the recordings folder, then run the desired earlier installer. Reverting source does not change the installed software.

For source rollback, save any subsequent edits first. The default patch below reverts just the work since the first 3.0.2 package. Use OmniCapture-3.0.2.patch instead to revert both passes directly to the Git baseline. Both include the handoff and changelog. Do not apply both in sequence. From the repository root, set the patch path, run the check, and only reverse if the check succeeds. If it fails, compare later changes with the baseline and merge manually. Preserve this handoff outside the repository if needed.

```powershell
$patch = 'C:\Users\alone\Documents\Codex\2026-12-20\that-now-i-made-an-application\outputs\OmniCapture-3.0.2-r3-only.patch'
git apply --reverse --check "$patch"
if ($LASTEXITCODE -eq 0) { git apply --reverse "$patch" }
```

Rebuild after reversing. To reapply on the matching baseline, use `git apply --check` and then `git apply` with the same file. The patch excludes binaries, settings, logs and recordings.
