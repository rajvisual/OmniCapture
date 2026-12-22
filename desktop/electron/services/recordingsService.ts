import { shell } from 'electron'
import fs from 'fs'
import path from 'path'
import { RecordingItem } from '../types'

export class RecordingsService {
  list(recordingsDir: string): RecordingItem[] {
    if (!fs.existsSync(recordingsDir)) return []

    const entries = fs.readdirSync(recordingsDir, { withFileTypes: true })
    const items: RecordingItem[] = []

    for (const entry of entries) {
      if (!entry.isFile()) continue
      const lower = entry.name.toLowerCase()
      if (!lower.endsWith('.mp4') && !lower.endsWith('.mkv')) continue

      const fullPath = path.join(recordingsDir, entry.name)
      try {
        const stat = fs.statSync(fullPath)
        if (stat.size <= 0) continue

        let category: RecordingItem['category'] = 'Other'
        if (entry.name.startsWith('REC_PC_SCREEN')) category = 'PC Screen'
        else if (entry.name.startsWith('REC_MOBILE_CAMERA') || entry.name.startsWith('REC_CAMERA'))
          category = 'Mobile Camera'
        else if (entry.name.startsWith('REC_MOBILE_SCREEN') || entry.name.startsWith('REC_SCREEN'))
          category = 'Mobile Screen'

        items.push({
          name: entry.name,
          path: fullPath,
          sizeBytes: stat.size,
          createdAt: stat.mtimeMs || stat.birthtimeMs,
          ext: lower.endsWith('.mkv') ? 'mkv' : 'mp4',
          category,
        })
      } catch {
        // skip unreadable files
      }
    }

    items.sort((a, b) => b.createdAt - a.createdAt)
    return items
  }

  getDiskFreeBytes(targetDir: string): number {
    try {
      const stat = fs.statfsSync(targetDir)
      return Number(stat.bavail) * Number(stat.bsize)
    } catch {
      return 0
    }
  }

  openFolder(dirPath: string) {
    fs.mkdirSync(dirPath, { recursive: true })
    shell.openPath(dirPath)
  }

  showInExplorer(filePath: string) {
    if (fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath)
    }
  }

  openExternally(filePath: string) {
    if (fs.existsSync(filePath)) {
      shell.openPath(filePath)
    }
  }

  renameFile(filePath: string, newBaseName: string): { ok: boolean; message: string; newPath?: string } {
    if (!fs.existsSync(filePath)) {
      return { ok: false, message: 'File not found.' }
    }
    const sanitized = newBaseName.trim().replace(/[<>:"/\\|?*]/g, '')
    if (!sanitized) {
      return { ok: false, message: 'Enter a valid filename.' }
    }
    const dir = path.dirname(filePath)
    const ext = path.extname(filePath)
    const targetName = sanitized.toLowerCase().endsWith(ext.toLowerCase())
      ? sanitized
      : `${sanitized}${ext}`
    const targetPath = path.join(dir, targetName)
    if (targetPath === filePath) {
      return { ok: true, message: 'Filename unchanged.', newPath: filePath }
    }
    if (fs.existsSync(targetPath)) {
      return { ok: false, message: 'A recording with that name already exists.' }
    }
    try {
      fs.renameSync(filePath, targetPath)
      return { ok: true, message: `Renamed to ${targetName}`, newPath: targetPath }
    } catch (err) {
      return { ok: false, message: `Rename failed: ${String(err)}` }
    }
  }

  async deleteFile(filePath: string): Promise<{ ok: boolean; message: string }> {
    if (!fs.existsSync(filePath)) {
      return { ok: false, message: 'File no longer exists.' }
    }
    try {
      await shell.trashItem(filePath)
      return { ok: true, message: 'Moved recording to Recycle Bin.' }
    } catch (err) {
      return { ok: false, message: 'Recycle Bin unavailable. File kept. ' + String(err) }
    }
  }

  async transfer(file: string, folder: string, move: boolean) {
    const target = path.join(folder, path.basename(file))
    // Exclusive copy works across volumes and never replaces a same-name file.
    const before = await fs.promises.stat(file)
    await fs.promises.copyFile(file, target, fs.constants.COPYFILE_EXCL)
    if (move) {
      const [source, copied] = await Promise.all([fs.promises.stat(file), fs.promises.stat(target)])
      if (source.ino !== before.ino || source.mtimeMs !== before.mtimeMs || copied.size !== before.size) {
        throw new Error('File changed while copying. Original retained.')
      }
      await fs.promises.unlink(file)
    }
  }
}
