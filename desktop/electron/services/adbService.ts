import { execFile } from 'child_process'
import { promisify } from 'util'
import { AdbDevice, BatteryInfo, DeviceProperties, PreflightResult } from '../types'
import { ResolvedBinaries, runQuiet } from './binaries'

const execFileAsync = promisify(execFile)

export class AdbService {
  private cachedAdbVersion: string | null = null
  private cachedProps = new Map<string, DeviceProperties>()

  constructor(private bins: ResolvedBinaries) {}

  async getVersion(): Promise<string | null> {
    if (this.cachedAdbVersion) return this.cachedAdbVersion
    const res = await runQuiet(this.bins.adbPath, ['version'], { timeout: 5000 })
    if (res.code !== 0 || !res.stdout) return null
    this.cachedAdbVersion = res.stdout.split(/\r?\n/)[0]?.trim() || null
    return this.cachedAdbVersion
  }

  async listDevices(): Promise<AdbDevice[]> {
    const res = await runQuiet(this.bins.adbPath, ['devices', '-l'], { timeout: 6000 })
    if (res.code !== 0 || !res.stdout) return []

    const lines = res.stdout.split(/\r?\n/).slice(1)
    const devices: AdbDevice[] = []

    for (const rawLine of lines) {
      const line = rawLine.trim()
      if (!line) continue
      const parts = line.split(/\s+/)
      if (parts.length < 2) continue

      const id = parts[0]
      const state = parts[1]
      const modelMatch = line.match(/model:([^\s]+)/)
      const model = modelMatch ? modelMatch[1].replace(/_/g, ' ') : 'Android Device'
      const isWireless = id.includes(':')

      devices.push({ id, state, model, isWireless, raw: line })
    }

    return devices
  }

  async getDeviceProperties(deviceId: string): Promise<DeviceProperties> {
    const cached = this.cachedProps.get(deviceId)
    if (cached) return cached

    const res = await runQuiet(
      this.bins.adbPath,
      [
        '-s',
        deviceId,
        'shell',
        'echo "$(getprop ro.product.model)|$(getprop ro.product.brand)|$(getprop ro.build.version.release)|$(getprop ro.build.version.sdk)"',
      ],
      { timeout: 4000 }
    )
    const parts = (res.code === 0 ? res.stdout.trim() : '').split('|')
    const props: DeviceProperties = {
      model: parts[0]?.trim() || 'Android Device',
      brand: parts[1]?.trim() || '',
      androidVersion: parts[2]?.trim() || 'Unknown',
      sdkVersion: parts[3]?.trim() || 'Unknown',
    }
    if (parts[0]?.trim()) {
      this.cachedProps.set(deviceId, props)
    }
    return props
  }

  async getBatteryInfo(deviceId: string): Promise<BatteryInfo> {
    const res = await runQuiet(this.bins.adbPath, ['-s', deviceId, 'shell', 'dumpsys', 'battery'], {
      timeout: 5000,
    })
    if (res.code !== 0 || !res.stdout) {
      return { level: 'N/A', status: 'N/A', powered: 'Battery' }
    }

    let level = 'N/A'
    let status = 'N/A'
    let powered = 'Battery'

    const statusMap: Record<string, string> = {
      '2': 'Charging',
      '3': 'Discharging',
      '4': 'Not Charging',
      '5': 'Full',
    }

    for (const raw of res.stdout.split(/\r?\n/)) {
      const line = raw.trim()
      if (line.startsWith('level:')) {
        level = `${line.split(':')[1].trim()}%`
      } else if (line.startsWith('status:')) {
        const code = line.split(':')[1].trim()
        status = statusMap[code] || 'Unknown'
      } else if (
        (line.startsWith('AC powered:') ||
          line.startsWith('USB powered:') ||
          line.startsWith('Wireless powered:')) &&
        line.includes('true')
      ) {
        powered = line.split(':')[0].replace('powered', '').trim()
      }
    }

    return { level, status, powered }
  }

  async getWifiIp(deviceId: string): Promise<string | null> {
    const res1 = await runQuiet(this.bins.adbPath, ['-s', deviceId, 'shell', 'ip', 'route'], {
      timeout: 4000,
    })
    if (res1.code === 0 && res1.stdout) {
      for (const line of res1.stdout.split(/\r?\n/)) {
        if (line.includes('wlan0') && line.includes('src')) {
          const parts = line.trim().split(/\s+/)
          const idx = parts.indexOf('src')
          if (idx !== -1 && parts[idx + 1]) {
            return parts[idx + 1]
          }
        }
      }
    }

    const res2 = await runQuiet(
      this.bins.adbPath,
      ['-s', deviceId, 'shell', 'ip', '-f', 'inet', 'addr', 'show', 'wlan0'],
      { timeout: 4000 }
    )
    if (res2.code === 0 && res2.stdout) {
      const m = res2.stdout.match(/inet\s+([0-9.]+)\/\d+/)
      if (m) return m[1]
    }
    return null
  }

  async preflightCheck(preferredDeviceId?: string): Promise<PreflightResult> {
    const adbVersion = await this.getVersion()
    if (!adbVersion && !this.bins.adbExists) {
      return {
        status: 'ADB NOT FOUND',
        adbPath: this.bins.adbPath,
        adbVersion: null,
        deviceId: null,
        state: null,
        properties: { model: '', brand: '', androidVersion: '', sdkVersion: '' },
        battery: { level: 'N/A', status: 'N/A', powered: 'Battery' },
        wifiIp: null,
        isWireless: false,
        devices: [],
        message: `ADB executable not found at ${this.bins.adbPath}.`,
      }
    }

    const devices = await this.listDevices()
    if (!devices.length) {
      return {
        status: 'NO DEVICE FOUND',
        adbPath: this.bins.adbPath,
        adbVersion,
        deviceId: null,
        state: null,
        properties: { model: '', brand: '', androidVersion: '', sdkVersion: '' },
        battery: { level: 'N/A', status: 'N/A', powered: 'Battery' },
        wifiIp: null,
        isWireless: false,
        devices: [],
        message: 'No Android device detected. Connect via USB cable with USB Debugging enabled.',
      }
    }

    let target = preferredDeviceId ? devices.find((d) => d.id === preferredDeviceId) : undefined
    if (!target) {
      target =
        devices.find((d) => !d.isWireless && d.state === 'device') ||
        devices.find((d) => d.state === 'device') ||
        devices[0]
    }

    if (target.state === 'unauthorized') {
      return {
        status: 'DEVICE UNAUTHORIZED',
        adbPath: this.bins.adbPath,
        adbVersion,
        deviceId: target.id,
        state: target.state,
        properties: { model: target.model, brand: '', androidVersion: '', sdkVersion: '' },
        battery: { level: 'N/A', status: 'N/A', powered: 'Battery' },
        wifiIp: null,
        isWireless: target.isWireless,
        devices,
        message: `Device [${target.id}] is unauthorized. Unlock your phone and tap "Allow USB debugging".`,
      }
    }

    if (target.state === 'offline') {
      return {
        status: 'DEVICE OFFLINE',
        adbPath: this.bins.adbPath,
        adbVersion,
        deviceId: target.id,
        state: target.state,
        properties: { model: target.model, brand: '', androidVersion: '', sdkVersion: '' },
        battery: { level: 'N/A', status: 'N/A', powered: 'Battery' },
        wifiIp: null,
        isWireless: target.isWireless,
        devices,
        message: `Device [${target.id}] is offline. Reconnect your USB cable or restart ADB.`,
      }
    }

    if (target.state !== 'device') {
      return {
        status: 'NO DEVICE FOUND',
        adbPath: this.bins.adbPath,
        adbVersion,
        deviceId: target.id,
        state: target.state,
        properties: { model: target.model, brand: '', androidVersion: '', sdkVersion: '' },
        battery: { level: 'N/A', status: 'N/A', powered: 'Battery' },
        wifiIp: null,
        isWireless: target.isWireless,
        devices,
        message: `Unexpected ADB state: ${target.state}`,
      }
    }

    const [properties, battery, wifiIp] = await Promise.all([
      this.getDeviceProperties(target.id),
      this.getBatteryInfo(target.id),
      this.getWifiIp(target.id),
    ])

    return {
      status: 'DEVICE CONNECTED',
      adbPath: this.bins.adbPath,
      adbVersion,
      deviceId: target.id,
      state: target.state,
      properties,
      battery,
      wifiIp,
      isWireless: target.isWireless,
      devices,
      message: `${properties.brand ? properties.brand.toUpperCase() + ' ' : ''}${properties.model} ready.`,
    }
  }

  async enableWireless(deviceId?: string, port = 5555): Promise<{ ok: boolean; message: string; endpoint?: string }> {
    const check = await this.preflightCheck(deviceId)
    if (check.status !== 'DEVICE CONNECTED' || !check.deviceId) {
      return { ok: false, message: check.message }
    }

    const ip = check.wifiIp || (await this.getWifiIp(check.deviceId))
    if (!ip) {
      return { ok: false, message: 'Could not detect phone Wi-Fi IP. Connect phone to the same Wi-Fi network.' }
    }

    const tcpip = await runQuiet(this.bins.adbPath, ['-s', check.deviceId, 'tcpip', String(port)], {
      timeout: 8000,
    })
    if (tcpip.code !== 0) {
      return { ok: false, message: `Failed to enable TCP/IP mode: ${tcpip.stderr || tcpip.stdout}` }
    }

    await new Promise((r) => setTimeout(r, 1500))
    const endpoint = `${ip}:${port}`
    const conn = await runQuiet(this.bins.adbPath, ['connect', endpoint], { timeout: 12000 })
    if (conn.stdout.toLowerCase().includes('connected to')) {
      return {
        ok: true,
        endpoint,
        message: `Connected wirelessly to ${endpoint}. You can now unplug the USB cable.`,
      }
    }
    return { ok: false, message: conn.stdout || conn.stderr || 'Wireless connection failed.' }
  }

  async connectWirelessAddress(ipOrEndpoint: string): Promise<{ ok: boolean; message: string }> {
    const cleaned = ipOrEndpoint.trim()
    if (!cleaned) return { ok: false, message: 'Enter an IP address (e.g. 192.168.1.25:5555).' }
    const endpoint = cleaned.includes(':') ? cleaned : `${cleaned}:5555`
    const res = await runQuiet(this.bins.adbPath, ['connect', endpoint], { timeout: 12000 })
    if (res.stdout.toLowerCase().includes('connected to')) {
      return { ok: true, message: `Connected wirelessly to ${endpoint}.` }
    }
    return { ok: false, message: res.stdout || res.stderr || `Could not connect to ${endpoint}.` }
  }

  async disableWireless(deviceId?: string): Promise<{ ok: boolean; message: string }> {
    if (deviceId) {
      await runQuiet(this.bins.adbPath, ['-s', deviceId, 'usb'], { timeout: 5000 })
      if (deviceId.includes(':')) {
        await runQuiet(this.bins.adbPath, ['disconnect', deviceId], { timeout: 5000 })
      } else {
        await runQuiet(this.bins.adbPath, ['disconnect'], { timeout: 5000 })
      }
    } else {
      await runQuiet(this.bins.adbPath, ['disconnect'], { timeout: 5000 })
    }
    return { ok: true, message: 'Switched back to USB-only mode and disconnected Wi-Fi ADB.' }
  }

  async releaseCameraLock(deviceId?: string): Promise<void> {
    const script =
      'for p in com.android.camera com.google.android.GoogleCamera com.sec.android.app.camera; do cp=$(pidof $p 2>/dev/null); [ -n "$cp" ] && am force-stop $p; done'
    const args = deviceId ? ['-s', deviceId, 'shell', script] : ['shell', script]
    await runQuiet(this.bins.adbPath, args, { timeout: 3000 })
  }

  private formatInputResult(res: { code: number | null; stdout: string; stderr: string }, okMessage: string): { ok: boolean; message: string } {
    if (res.code === 0) return { ok: true, message: okMessage }
    const errText = `${res.stderr}\n${res.stdout}`
    if (/INJECT_EVENTS/i.test(errText)) {
      return {
        ok: false,
        message: 'Phone blocked ADB input (INJECT_EVENTS). Enable "USB debugging (Security settings)" or keep the phone screen stream active.',
      }
    }
    return { ok: false, message: errText.trim() || 'Phone input command failed.' }
  }

  async turnScreenOff(deviceId?: string): Promise<{ ok: boolean; message: string }> {
    const args = deviceId ? ['-s', deviceId, 'shell', 'input', 'keyevent', '223'] : ['shell', 'input', 'keyevent', '223']
    const res = await runQuiet(this.bins.adbPath, args, { timeout: 3000 })
    return this.formatInputResult(res, 'Phone display turned off.')
  }

  async wakeScreen(deviceId?: string): Promise<{ ok: boolean; message: string }> {
    const args = deviceId ? ['-s', deviceId, 'shell', 'input', 'keyevent', '224'] : ['shell', 'input', 'keyevent', '224']
    const res = await runQuiet(this.bins.adbPath, args, { timeout: 3000 })
    return this.formatInputResult(res, 'Phone display woken up.')
  }

  async sendKeyEvent(deviceId: string | undefined, keyCode: number): Promise<{ ok: boolean; message: string }> {
    const args = deviceId
      ? ['-s', deviceId, 'shell', 'input', 'keyevent', String(keyCode)]
      : ['shell', 'input', 'keyevent', String(keyCode)]
    const res = await runQuiet(this.bins.adbPath, args, { timeout: 3000 })
    return this.formatInputResult(res, `Sent keyevent ${keyCode}`)
  }

  async sendTap(deviceId: string | undefined, x: number, y: number): Promise<{ ok: boolean; message: string }> {
    const rx = Math.max(0, Math.round(x))
    const ry = Math.max(0, Math.round(y))
    const args = deviceId
      ? ['-s', deviceId, 'shell', 'input', 'tap', String(rx), String(ry)]
      : ['shell', 'input', 'tap', String(rx), String(ry)]
    const res = await runQuiet(this.bins.adbPath, args, { timeout: 3000 })
    return this.formatInputResult(res, 'Tap sent')
  }

  async sendSwipe(
    deviceId: string | undefined,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    durationMs = 220
  ): Promise<{ ok: boolean; message: string }> {
    const sx1 = Math.max(0, Math.round(x1))
    const sy1 = Math.max(0, Math.round(y1))
    const sx2 = Math.max(0, Math.round(x2))
    const sy2 = Math.max(0, Math.round(y2))
    const dur = Math.max(60, Math.min(1200, Math.round(durationMs)))
    const args = deviceId
      ? ['-s', deviceId, 'shell', 'input', 'swipe', String(sx1), String(sy1), String(sx2), String(sy2), String(dur)]
      : ['shell', 'input', 'swipe', String(sx1), String(sy1), String(sx2), String(sy2), String(dur)]
    const res = await runQuiet(this.bins.adbPath, args, { timeout: 3500 })
    return this.formatInputResult(res, 'Swipe sent')
  }

  async captureScreenDataUrl(deviceId: string): Promise<string | null> {
    try {
      const { stdout } = await execFileAsync(
        this.bins.adbPath,
        ['-s', deviceId, 'exec-out', 'screencap', '-p'],
        {
          timeout: 3000,
          windowsHide: true,
          encoding: 'buffer',
          maxBuffer: 12 * 1024 * 1024,
        }
      )
      if (stdout && stdout.length > 512) {
        return `data:image/png;base64,${stdout.toString('base64')}`
      }
      return null
    } catch {
      return null
    }
  }
}
