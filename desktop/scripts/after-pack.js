const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

function findRcedit() {
  const localAppData = process.env.LOCALAPPDATA
  if (!localAppData) return null
  const cacheDir = path.join(localAppData, 'electron-builder', 'Cache', 'winCodeSign')
  if (!fs.existsSync(cacheDir)) return null
  for (const entry of fs.readdirSync(cacheDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const cand = path.join(cacheDir, entry.name, 'rcedit-x64.exe')
    if (fs.existsSync(cand)) return cand
  }
  return null
}

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return
  const exePath = path.join(context.appOutDir, 'OmniCapture.exe')
  const icoPath = path.resolve(context.packager.projectDir, '../assets/logo/omnicapture.ico')
  const rcedit = findRcedit()
  if (!rcedit || !fs.existsSync(exePath) || !fs.existsSync(icoPath)) {
    console.warn('[afterPack] Skipping icon patch (missing rcedit, exe, or ico)')
    return
  }
  execFileSync(rcedit, [
    exePath,
    '--set-file-version',
    context.packager.appInfo.version,
    '--set-product-version',
    context.packager.appInfo.version,
    '--set-icon',
    icoPath,
    '--set-version-string',
    'ProductName',
    'OmniCapture',
    '--set-version-string',
    'FileDescription',
    'OmniCapture Desktop',
  ])
  console.log('[afterPack] Embedded OmniCapture icon into', exePath)
}
