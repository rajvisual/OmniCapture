import { app } from 'electron'
import fs from 'fs'
import path from 'path'
import { AppConfig } from '../types'

function getDefaultRecordingsDir(): string {
  if (!app.isPackaged) {
    const devDir = path.resolve(__dirname, '../../../recordings')
    if (fs.existsSync(path.dirname(devDir))) {
      return devDir
    }
  }
  return path.join(app.getPath('videos'), 'OmniCapture')
}

export function getDefaultConfig(): AppConfig {
  return {
    recordingsDir: getDefaultRecordingsDir(),
    defaultFormat: 'mp4',
    defaultCameraFacing: 'back',
    defaultCameraFps: 30,
    defaultCameraSize: '',
    defaultPcFps: 30,
    maxSize: 1200,
    videoBitRate: '16M',
    cameraMbps: 16,
    pcMbps: 16,
    strictCamera: false,
    maxFps: 60,
    screenOffMirror: false,
    screenOffCamera: false,
    stayAwake: false,
    uhidBypass: false,
    captureMicInCamera: true,
    capturePcMicInRecord: true,
    captureAudioInScreenRecord: true,
    showPreviewDuringRecord: true,
    captureMode: 'pc-screen',
    previewLayout: 'corner',
    cameraRotation: 0,
    onboardingCompleted: false,
    windowBounds: {
      width: 1180,
      height: 740,
      maximized: false,
    },
    theme: 'dark',
  }
}

export class ConfigService {
  private configPath: string
  private config: AppConfig

  constructor() {
    this.configPath = path.join(app.getPath('userData'), 'omnicapture-desktop-config.json')
    this.config = this.load()
    this.ensureRecordingsDir()
  }

  private ensureRecordingsDir() {
    try {
      fs.mkdirSync(this.config.recordingsDir, { recursive: true })
    } catch {
      this.config.recordingsDir = path.join(app.getPath('videos'), 'OmniCapture')
      fs.mkdirSync(this.config.recordingsDir, { recursive: true })
    }
  }

  load(): AppConfig {
    const defaults = getDefaultConfig()
    try {
      if (fs.existsSync(this.configPath)) {
        const raw = fs.readFileSync(this.configPath, 'utf-8')
        const parsed = JSON.parse(raw)
        if (parsed.theme === 'glass') parsed.theme = 'light'
        delete parsed.glassTransparency
        return { ...defaults, ...parsed }
      }
    } catch {
      // fall back to defaults
    }
    return defaults
  }

  get(): AppConfig {
    return { ...this.config }
  }

  update(partial: Partial<AppConfig>): AppConfig {
    this.config = { ...this.config, ...partial }
    this.ensureRecordingsDir()
    try {
      fs.mkdirSync(path.dirname(this.configPath), { recursive: true })
      fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), 'utf-8')
    } catch {
      // ignore write errors
    }
    return this.get()
  }
}
