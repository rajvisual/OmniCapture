import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const desktopDir = path.resolve(__dirname, '..')
const releaseDir = path.join(desktopDir, 'release')
const unpackedDir = path.join(releaseDir, 'win-unpacked')
const stageDir = path.join(releaseDir, 'msix-stage')
const pkg = JSON.parse(fs.readFileSync(path.join(desktopDir, 'package.json'), 'utf8'))

const appx = pkg.build?.appx || {}
const identityName = appx.identityName || 'RajVisual.OmniCaptureStudio'
const publisher = appx.publisher || 'CN=6CD1B90F-935C-40E4-9D62-711F8242C2DE'
const publisherDisplayName = appx.publisherDisplayName || 'RajVisual'
const displayName = appx.displayName || 'OmniCapture Studio'
const appId = appx.applicationId || 'OmniCaptureDesktop'
const verParts = String(pkg.version || '3.0.0').split('.')
while (verParts.length < 4) verParts.push('0')
const msixVersion =
  process.env.MSIX_VERSION && /^\d+\.\d+\.\d+\.\d+$/.test(process.env.MSIX_VERSION)
    ? process.env.MSIX_VERSION
    : verParts.slice(0, 4).join('.')
const outMsix = path.join(releaseDir, `OmniCapture-Studio-${msixVersion}-x64.msix`)

if (!fs.existsSync(path.join(unpackedDir, 'OmniCapture.exe'))) {
  throw new Error(`Missing ${unpackedDir}\\OmniCapture.exe. Run "npm run pack" first.`)
}

function findMakeAppx() {
  const kitsRoot = 'C:\\Program Files (x86)\\Windows Kits\\10\\bin'
  if (!fs.existsSync(kitsRoot)) throw new Error('Windows 10/11 SDK not found (makeappx.exe missing).')
  const versions = fs.readdirSync(kitsRoot).filter((d) => /^\d+\./.test(d)).sort().reverse()
  for (const v of versions) {
    const candidate = path.join(kitsRoot, v, 'x64', 'makeappx.exe')
    if (fs.existsSync(candidate)) return candidate
  }
  throw new Error('makeappx.exe not found under Windows Kits\\10\\bin.')
}

fs.rmSync(stageDir, { recursive: true, force: true })
fs.mkdirSync(stageDir, { recursive: true })
fs.cpSync(unpackedDir, stageDir, { recursive: true })

const repoRoot = path.resolve(desktopDir, '..')
const licensesDir = path.join(stageDir, 'resources', 'licenses')
fs.mkdirSync(licensesDir, { recursive: true })
for (const docName of ['LICENSE', 'THIRD_PARTY_NOTICES.md', 'PRIVACY.md']) {
  const srcDoc = path.join(repoRoot, docName)
  if (fs.existsSync(srcDoc)) {
    fs.copyFileSync(srcDoc, path.join(licensesDir, docName))
  }
}

const assetsDir = path.join(stageDir, 'assets')
fs.mkdirSync(assetsDir, { recursive: true })
const iconPng = path.resolve(desktopDir, '..', 'assets', 'logo', 'omnicapture-icon.png')

const pyScript = `
from PIL import Image
src = Image.open(r"${iconPng}").convert("RGBA")
def fit_square(size, out_path):
    im = src.resize((size, size), Image.Resampling.LANCZOS)
    im.save(out_path, "PNG")
def fit_wide(w, h, out_path):
    canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    icon_sz = int(h * 0.72)
    im = src.resize((icon_sz, icon_sz), Image.Resampling.LANCZOS)
    canvas.paste(im, ((w - icon_sz) // 2, (h - icon_sz) // 2), im)
    canvas.save(out_path, "PNG")
fit_square(50, r"${path.join(assetsDir, 'StoreLogo.png')}")
fit_square(44, r"${path.join(assetsDir, 'Square44x44Logo.png')}")
fit_square(150, r"${path.join(assetsDir, 'Square150x150Logo.png')}")
fit_wide(310, 150, r"${path.join(assetsDir, 'Wide310x150Logo.png')}")
`
execFileSync('python', ['-c', pyScript], { stdio: 'inherit' })

const manifest = `<?xml version="1.0" encoding="utf-8"?>
<Package
  xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap rescap">
  <Identity
    Name="${identityName}"
    Publisher="${publisher}"
    Version="${msixVersion}"
    ProcessorArchitecture="x64" />
  <Properties>
    <DisplayName>${displayName}</DisplayName>
    <PublisherDisplayName>${publisherDisplayName}</PublisherDisplayName>
    <Logo>assets\\StoreLogo.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>
  <Resources>
    <Resource Language="en-US" />
  </Resources>
  <Applications>
    <Application
      Id="${appId}"
      Executable="OmniCapture.exe"
      EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements
        DisplayName="${displayName}"
        Description="Android screen mirroring, live phone virtual webcam, and synchronized local recording."
        BackgroundColor="transparent"
        Square150x150Logo="assets\\Square150x150Logo.png"
        Square44x44Logo="assets\\Square44x44Logo.png">
        <uap:DefaultTile Wide310x150Logo="assets\\Wide310x150Logo.png" />
      </uap:VisualElements>
    </Application>
  </Applications>
  <Capabilities>
    <rescap:Capability Name="runFullTrust" />
    <DeviceCapability Name="webcam" />
    <DeviceCapability Name="microphone" />
  </Capabilities>
</Package>
`
fs.writeFileSync(path.join(stageDir, 'AppxManifest.xml'), manifest, 'utf8')

const makeappx = findMakeAppx()
console.log(`[build-msix] Packing ${outMsix} using ${makeappx}...`)
execFileSync(makeappx, ['pack', '/d', stageDir, '/p', outMsix, '/o'], { stdio: 'inherit' })
fs.rmSync(stageDir, { recursive: true, force: true })
console.log(`[build-msix] Created ${outMsix}`)
