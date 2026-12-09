const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')

const execFileAsync = promisify(execFile)

const IS_WIN = process.platform === 'win32'
const IS_LINUX = process.platform === 'linux'

function parseDfPosixOutput(stdout) {
  const disks = []
  const seenMounts = new Set()
  const lines = String(stdout || '').split(/\r?\n/).slice(1)
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    // POSIX df -B1 -P: Filesystem 1B-blocks Used Available Capacity Mounted-on
    const parts = line.split(/\s+/)
    if (parts.length < 6) continue
    const fsName = parts[0]
    const totalBytes = Number(parts[1]) || 0
    const freeBytes = Number(parts[3]) || 0
    const mountPoint = parts.slice(5).join(' ')
    if (!mountPoint || totalBytes <= 0) continue
    if (/^(tmpfs|devtmpfs|udev|squashfs|overlay|efivarfs|proc|sysfs|cgroup)/i.test(fsName)) continue
    if (/^\/(snap|sys|proc|dev|boot)(\/|$)/i.test(mountPoint)) continue
    if (/^\/run(\/|$)/i.test(mountPoint) && !/^\/run\/media(\/|$)/i.test(mountPoint)) continue
    if (seenMounts.has(mountPoint)) continue
    seenMounts.add(mountPoint)
    disks.push({
      drive: mountPoint,
      label: mountPoint === '/' ? 'Root (/)' : path.basename(mountPoint) || mountPoint,
      totalBytes,
      freeBytes,
      usedBytes: Math.max(0, totalBytes - freeBytes),
      isOsDrive: mountPoint === '/',
    })
  }
  return disks
}

function parseLspciGpuOutput(stdout) {
  const gpus = []
  for (const raw of String(stdout || '').split(/\r?\n/)) {
    if (!/(VGA compatible controller|3D controller|Display controller)/i.test(raw)) continue
    const idx = raw.indexOf(':')
    const afterController = idx !== -1 ? raw.slice(raw.indexOf(':', idx + 1) + 1).trim() : raw.trim()
    if (afterController) gpus.push(afterController.replace(/\(rev [^)]+\)$/i, '').trim())
  }
  return gpus
}

function parseProcessListOutput(stdout, platform = process.platform) {
  const names = new Set()
  const lines = String(stdout || '').split(/\r?\n/)
  if (platform === 'win32') {
    for (const line of lines) {
      const m = line.match(/^"([^"]+)"/)
      if (m && m[1]) names.add(m[1].trim().toLowerCase())
    }
  } else {
    for (const line of lines) {
      const trimmed = line.trim().toLowerCase()
      if (trimmed) names.add(path.basename(trimmed))
    }
  }
  return names
}

async function getLinuxMountedDisksAsync() {
  try {
    const { stdout } = await execFileAsync('df', ['-B1', '-P'], { encoding: 'utf8', timeout: 3500 })
    return parseDfPosixOutput(stdout)
  } catch {
    return []
  }
}

async function getLinuxGpuNamesAsync() {
  try {
    const { stdout } = await execFileAsync('lspci', [], { encoding: 'utf8', timeout: 2500 })
    const gpus = parseLspciGpuOutput(stdout)
    if (gpus.length) return gpus
  } catch {}
  return ['Integrated / Linux Graphics']
}

async function getRunningProcessNamesAsync() {
  try {
    if (IS_WIN) {
      const { stdout } = await execFileAsync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true, timeout: 3500 })
      return parseProcessListOutput(stdout, 'win32')
    }
    const { stdout } = await execFileAsync('ps', ['-eo', 'comm='], { encoding: 'utf8', timeout: 3500 })
    return parseProcessListOutput(stdout, 'linux')
  } catch {
    return new Set()
  }
}

function getLinuxBatteryInfo() {
  if (!IS_LINUX) return null
  try {
    const psDir = '/sys/class/power_supply'
    if (!fs.existsSync(psDir)) return null
    const entries = fs.readdirSync(psDir)
    const bat = entries.find((e) => /^BAT\d+$/i.test(e))
    if (!bat) return null
    const capPath = path.join(psDir, bat, 'capacity')
    const statusPath = path.join(psDir, bat, 'status')
    const percent = fs.existsSync(capPath) ? parseInt(fs.readFileSync(capPath, 'utf8').trim(), 10) : null
    const status = fs.existsSync(statusPath) ? fs.readFileSync(statusPath, 'utf8').trim() : 'Unknown'
    if (!Number.isFinite(percent)) return null
    return { percent, charging: /charging|full/i.test(status) }
  } catch {
    return null
  }
}

function getLinuxThermalTemps() {
  if (!IS_LINUX) return { cpuTempC: null, gpuTempC: null }
  let cpuTempC = null
  let gpuTempC = null
  try {
    const hwmonRoot = '/sys/class/hwmon'
    if (fs.existsSync(hwmonRoot)) {
      for (const dir of fs.readdirSync(hwmonRoot)) {
        const base = path.join(hwmonRoot, dir)
        const nameFile = path.join(base, 'name')
        const tempFile = path.join(base, 'temp1_input')
        if (!fs.existsSync(nameFile) || !fs.existsSync(tempFile)) continue
        const name = fs.readFileSync(nameFile, 'utf8').trim().toLowerCase()
        const milliC = parseInt(fs.readFileSync(tempFile, 'utf8').trim(), 10)
        if (!Number.isFinite(milliC) || milliC <= 0) continue
        const c = Math.round(milliC / 1000)
        if (/k10temp|coretemp|zenpower|acpitz/.test(name) && cpuTempC === null) cpuTempC = c
        if (/amdgpu|radeon|nouveau|nvidia/.test(name) && gpuTempC === null) gpuTempC = c
      }
    }
  } catch {}
  return { cpuTempC, gpuTempC }
}

function getLinuxSteamRoots() {
  const home = os.homedir()
  const candidates = [
    path.join(home, '.local', 'share', 'Steam'),
    path.join(home, '.steam', 'steam'),
    path.join(home, '.steam', 'root'),
    path.join(home, '.var', 'app', 'com.valvesoftware.Steam', '.local', 'share', 'Steam'),
  ]
  const out = []
  const seen = new Set()
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) {
        const real = fs.realpathSync(c)
        if (!seen.has(real)) {
          seen.add(real)
          out.push(real)
        }
      }
    } catch {}
  }
  return out
}

module.exports = {
  IS_WIN,
  IS_LINUX,
  parseDfPosixOutput,
  parseLspciGpuOutput,
  parseProcessListOutput,
  getLinuxMountedDisksAsync,
  getLinuxGpuNamesAsync,
  getRunningProcessNamesAsync,
  getLinuxBatteryInfo,
  getLinuxThermalTemps,
  getLinuxSteamRoots,
}
