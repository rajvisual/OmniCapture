import { app } from 'electron'
import fs from 'fs'
import path from 'path'
import { execFile } from 'child_process'
import { promisify } from 'util'

const execFileAsync = promisify(execFile)

export interface ResolvedBinaries {
  binDir: string
  adbPath: string
  adbExists: boolean
  scrcpyPath: string
  scrcpyExists: boolean
  launcherPath: string
  launcherExists: boolean
  scrcpyServerPath: string
  scrcpyServerExists: boolean
  vcamDllPath: string
  vcamDllExists: boolean
  vcamDll32Path: string
  vcamDll32Exists: boolean
  vcamFeederPath: string
  vcamFeederExists: boolean
  ffmpegPath: string | null
  iconPath: string | null
  trayIconPath: string | null
}

function findFfmpegInWingetOrPath(): string | null {
  // 1. Check standard PATH via where.exe? Synchronously check common locations + PATH
  const pathEnv = process.env.PATH || ''
  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue
    const candidate = path.join(dir, 'ffmpeg.exe')
    if (fs.existsSync(candidate)) {
      return candidate
    }
  }

  // 2. Check WinGet Packages folder (common on Windows 11 when winget install Gyan.FFmpeg is used)
  const localAppData = process.env.LOCALAPPDATA
  if (localAppData) {
    const wingetDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages')
    if (fs.existsSync(wingetDir)) {
      try {
        const pkgs = fs.readdirSync(wingetDir)
        for (const pkg of pkgs) {
          if (pkg.toLowerCase().includes('ffmpeg')) {
            const pkgPath = path.join(wingetDir, pkg)
            const found = findFileRecursive(pkgPath, 'ffmpeg.exe', 3)
            if (found) return found
          }
        }
      } catch {
        // ignore permission errors
      }
    }
  }

  // 3. Check common C:\ffmpeg\bin
  const common = ['C:\\ffmpeg\\bin\\ffmpeg.exe', 'C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe']
  for (const p of common) {
    if (fs.existsSync(p)) return p
  }

  return null
}

function findFileRecursive(dir: string, filename: string, maxDepth: number): string | null {
  if (maxDepth < 0) return null
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isFile() && entry.name.toLowerCase() === filename.toLowerCase()) {
        return full
      }
      if (entry.isDirectory()) {
        const nested = findFileRecursive(full, filename, maxDepth - 1)
        if (nested) return nested
      }
    }
  } catch {
    return null
  }
  return null
}

export function resolveBinaries(): ResolvedBinaries {
  const candidates: string[] = []
  if (app?.isPackaged) {
    candidates.push(path.join(process.resourcesPath, 'bin'))
  }
  // Dev paths relative to dist-main/services/binaries.js -> desktop/ -> OmniCapture/bin
  candidates.push(path.resolve(__dirname, '../../../bin'))
  candidates.push(path.resolve(__dirname, '../../bin'))
  candidates.push(path.join(process.cwd(), 'bin'))
  candidates.push(path.join(process.cwd(), '../bin'))

  let binDir = candidates.find((d) => fs.existsSync(path.join(d, 'scrcpy.exe'))) || candidates[0]

  const adbPath = fs.existsSync(path.join(binDir, 'adb.exe'))
    ? path.join(binDir, 'adb.exe')
    : 'adb.exe'
  const scrcpyPath = fs.existsSync(path.join(binDir, 'scrcpy.exe'))
    ? path.join(binDir, 'scrcpy.exe')
    : 'scrcpy.exe'
  const launcherPath = path.join(binDir, 'omni-launcher.exe')
  const launcherExists = fs.existsSync(launcherPath)
  const scrcpyServerPath = path.join(binDir, 'scrcpy-server')
  const scrcpyServerExists = fs.existsSync(scrcpyServerPath)
  const vcamDllPath = path.join(binDir, 'omni-vcam64.dll')
  const vcamDllExists = fs.existsSync(vcamDllPath)
  const vcamDll32Path = path.join(binDir, 'omni-vcam32.dll')
  const vcamDll32Exists = fs.existsSync(vcamDll32Path)
  const vcamFeederPath = path.join(binDir, 'omni-vcam-feeder.exe')
  const vcamFeederExists = fs.existsSync(vcamFeederPath)

  const localFfmpeg = path.join(binDir, 'ffmpeg.exe')
  const ffmpegPath = fs.existsSync(localFfmpeg) ? localFfmpeg : findFfmpegInWingetOrPath()

  const iconCandidates = [
    app?.isPackaged ? path.join(process.resourcesPath, 'assets/logo/omnicapture.ico') : '',
    path.resolve(__dirname, '../../../assets/logo/omnicapture.ico'),
    path.resolve(__dirname, '../../assets/logo/omnicapture.ico'),
  ].filter(Boolean)

  const trayCandidates = [
    app?.isPackaged ? path.join(process.resourcesPath, 'assets/logo/omnicapture-icon.png') : '',
    path.resolve(__dirname, '../../../assets/logo/omnicapture-icon.png'),
    path.resolve(__dirname, '../../assets/logo/omnicapture-icon.png'),
  ].filter(Boolean)

  const iconPath = iconCandidates.find((p) => fs.existsSync(p)) || null
  const trayIconPath = trayCandidates.find((p) => fs.existsSync(p)) || iconPath

  return {
    binDir,
    adbPath,
    adbExists: adbPath !== 'adb.exe' && fs.existsSync(adbPath),
    scrcpyPath,
    scrcpyExists: scrcpyPath !== 'scrcpy.exe' && fs.existsSync(scrcpyPath),
    launcherPath,
    launcherExists,
    scrcpyServerPath,
    scrcpyServerExists,
    vcamDllPath,
    vcamDllExists,
    vcamDll32Path,
    vcamDll32Exists,
    vcamFeederPath,
    vcamFeederExists,
    ffmpegPath,
    iconPath,
    trayIconPath,
  }
}

export async function runQuiet(
  exePath: string,
  args: string[],
  options?: { timeout?: number; env?: NodeJS.ProcessEnv }
): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(exePath, args, {
      timeout: options?.timeout ?? 10000,
      windowsHide: true,
      env: options?.env || process.env,
      maxBuffer: 4 * 1024 * 1024,
    })
    return { code: 0, stdout: (stdout || '').trim(), stderr: (stderr || '').trim() }
  } catch (err: unknown) {
    const e = err as { code?: number | string; stdout?: string; stderr?: string; message?: string }
    return {
      code: typeof e.code === 'number' ? e.code : -1,
      stdout: (e.stdout || '').trim(),
      stderr: (e.stderr || e.message || '').trim(),
    }
  }
}
