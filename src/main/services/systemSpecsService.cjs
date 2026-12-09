const os = require('os');
const { execFile } = require('child_process');
const { promisify } = require('util');
const execFileAsync = promisify(execFile);
const { IS_LINUX, getLinuxGpuNamesAsync, getLinuxMountedDisksAsync } = require('./osPlatform.cjs');

let cachedSpecs = null
let cacheTimestamp = 0
let refreshInFlight = null
const CACHE_TTL_MS = 60 * 1000

async function refreshHardwareSpecsAsync() {
  if (refreshInFlight) return refreshInFlight
  refreshInFlight = (async () => {
    let gpus = ['Graphics Device']
    if (IS_LINUX) {
      gpus = await getLinuxGpuNamesAsync()
    } else {
      try {
        const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', '(Get-CimInstance Win32_VideoController).Name'], { encoding: 'utf8', windowsHide: true, timeout: 3500 })
        const parsed = String(stdout || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean)
        if (parsed.length) gpus = parsed
      } catch {}
    }

    const gpu = gpus.find(g => /nvidia|geforce|rtx|gtx|radeon|rx\s*\d/i.test(g)) || gpus[0] || 'Unknown GPU'
    const disks = []
    let totalStorageBytes = 0
    let freeStorageBytes = 0
    if (IS_LINUX) {
      const linuxDisks = await getLinuxMountedDisksAsync()
      for (const d of linuxDisks) {
        totalStorageBytes += d.totalBytes
        freeStorageBytes += d.freeBytes
        disks.push({
          drive: d.drive,
          freeGb: Number((d.freeBytes / (1024 ** 3)).toFixed(1)),
          totalGb: Number((d.totalBytes / (1024 ** 3)).toFixed(1)),
        })
      }
    } else {
      try {
        const { stdout: rawDisks } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object { $_.DeviceID + ',' + $_.FreeSpace + ',' + $_.Size }"], { encoding: 'utf8', windowsHide: true, timeout: 3500 })
        const lines = String(rawDisks || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean)
        for (const line of lines) {
          const parts = line.split(',')
          if (parts.length >= 3) {
            const drive = parts[0]
            const free = parseInt(parts[1], 10) || 0
            const size = parseInt(parts[2], 10) || 0
            totalStorageBytes += size
            freeStorageBytes += free
            disks.push({
              drive,
              freeGb: Number((free / (1024 ** 3)).toFixed(1)),
              totalGb: Number((size / (1024 ** 3)).toFixed(1)),
            })
          }
        }
      } catch {}
    }

    const driveLetters = disks.length > 0 ? `${disks[0].drive} to ${disks[disks.length - 1].drive}` : 'All drives'
    const rawCpu = os.cpus()[0]?.model?.trim() || 'Unknown CPU'
    const cpu = rawCpu.replace(/\(R\)|\(TM\)/gi, '').replace(/@.*$/, '').replace(/\s+/g, ' ').trim()
    const totalRamGb = Math.round(os.totalmem() / (1024 ** 3))
    const freeRamGb = (os.freemem() / (1024 ** 3)).toFixed(1)

    cachedSpecs = {
      cpu,
      gpu,
      allGpus: gpus,
      ram: `${totalRamGb} GB RAM`,
      totalRamGb,
      freeRamGb,
      disks,
      driveCount: disks.length,
      driveLetters,
      totalStorageGb: Number((totalStorageBytes / (1024 ** 3)).toFixed(1)),
      freeStorageGb: Number((freeStorageBytes / (1024 ** 3)).toFixed(1)),
      usedStorageGb: Number(((totalStorageBytes - freeStorageBytes) / (1024 ** 3)).toFixed(1)),
    }
    cacheTimestamp = Date.now()
    refreshInFlight = null
    return cachedSpecs
  })()
  return refreshInFlight
}

function getSystemSpecs() {
  const now = Date.now()
  if (cachedSpecs && now - cacheTimestamp < CACHE_TTL_MS) {
    return cachedSpecs
  }

  // Trigger non-blocking background CIM refresh so main thread never freezes
  refreshHardwareSpecsAsync().catch(() => {})
  if (cachedSpecs) return cachedSpecs

  const rawCpu = os.cpus()[0]?.model?.trim() || 'Unknown CPU'
  const cpu = rawCpu
    .replace(/\(R\)|\(TM\)/gi, '')
    .replace(/@.*$/, '')
    .replace(/\s+/g, ' ')
    .trim()

  const totalRamGb = Math.round(os.totalmem() / (1024 ** 3))
  const freeRamGb = (os.freemem() / (1024 ** 3)).toFixed(1)

  return {
    cpu,
    gpu: 'Detecting GPU...',
    allGpus: [],
    ram: `${totalRamGb} GB RAM`,
    totalRamGb,
    freeRamGb,
    disks: [],
    driveCount: 0,
    driveLetters: 'All drives',
    totalStorageGb: 0,
    freeStorageGb: 0,
    usedStorageGb: 0,
  }
}

module.exports = { getSystemSpecs }
