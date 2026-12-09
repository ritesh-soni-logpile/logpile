const fs = require('node:fs')
const { IS_WIN, getLinuxMountedDisksAsync } = require('./osPlatform.cjs')
const path = require('node:path')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const { resolvePortablePath } = require('../../../electron/pathUtils.cjs')
const { getDriveLetter } = require('./scanners/scannerUtils.cjs')

const execFileAsync = promisify(execFile)

const STOREFRONT_DISPLAY = {
  steam: { label: 'Steam', color: '#3b82f6' },
  epic: { label: 'Epic Games', color: '#6366f1' },
  gog: { label: 'GOG', color: '#a855f7' },
  xbox: { label: 'Xbox', color: '#22c55e' },
  ea: { label: 'EA Games', color: '#f97316' },
  amazon: { label: 'Amazon Games', color: '#06b6d4' },
  ubisoft: { label: 'Ubisoft', color: '#0ea5e9' },
  itch: { label: 'Itch.io', color: '#f43f5e' },
  battlenet: { label: 'Battle.net', color: '#2563eb' },
  riot: { label: 'Riot Games', color: '#ef4444' },
  rockstar: { label: 'Rockstar Games', color: '#eab308' },
  hoyo: { label: 'HoYoPlay', color: '#8b5cf6' },
  wargaming: { label: 'Wargaming', color: '#f59e0b' },
  legacy: { label: 'Legacy Games', color: '#14b8a6' },
  humble: { label: 'Humble', color: '#e11d48' },
  custom: { label: 'Other Games', color: '#ec4899' },
}

const MOVE_STRATEGY_BY_STORE = {
  steam: { strategy: 'native', label: 'Native Move', canMove: true },
  epic: { strategy: 'native', label: 'Native Move', canMove: true },
  gog: { strategy: 'native', label: 'Native Move', canMove: true },
  amazon: { strategy: 'native', label: 'Native Move', canMove: true },
  itch: { strategy: 'native', label: 'Native Move', canMove: true },
  ea: { strategy: 'native', label: 'Native Move', canMove: true },
  ubisoft: { strategy: 'native', label: 'Native Move', canMove: true },
  hoyo: { strategy: 'native', label: 'Native Move', canMove: true },
  rockstar: { strategy: 'native', label: 'Native Move', canMove: true },
  riot: { strategy: 'native', label: 'Native Move', canMove: true },
  battlenet: { strategy: 'junction', label: 'Safe Link Move', canMove: true },
  xbox: { strategy: 'windows-appx', label: 'Windows Move', canMove: true },
  wargaming: { strategy: 'direct', label: 'Direct Move', canMove: true },
  legacy: { strategy: 'direct', label: 'Direct Move', canMove: true },
  humble: { strategy: 'direct', label: 'Direct Move', canMove: true },
  custom: { strategy: 'direct', label: 'Direct Move', canMove: true },
}

function normalizeStoreKey(rawStoreName, platform, idSource = '', launchUri = '') {
  const candidates = [rawStoreName, platform, idSource, launchUri]
  for (const cand of candidates) {
    const k = String(cand || '').toLowerCase().replace(/[^a-z0-9]/g, '')
    if (!k) continue
    if (k.includes('steam')) return 'steam'
    if (k.includes('epic')) return 'epic'
    if (k.includes('gog')) return 'gog'
    if (k.includes('xbox') || k.includes('microsoft') || k.includes('xbl') || k.includes('windowsstore')) return 'xbox'
    if (k === 'ea' || k.includes('eagames') || k.includes('electronicarts') || k.includes('origin')) return 'ea'
    if (k.includes('amazon') || k.includes('luna')) return 'amazon'
    if (k.includes('ubisoft') || k.includes('uplay')) return 'ubisoft'
    if (k.includes('itch')) return 'itch'
    if (k.includes('battle') || k.includes('blizzard')) return 'battlenet'
    if (k.includes('riot')) return 'riot'
    if (k.includes('rockstar')) return 'rockstar'
    if (k.includes('hoyo') || k.includes('mihoyo')) return 'hoyo'
    if (k.includes('wargaming') || k === 'wgc') return 'wargaming'
    if (k.includes('legacy')) return 'legacy'
    if (k.includes('humble')) return 'humble'
  }
  return 'custom'
}

function toGb(bytes) {
  return Number((Number(bytes || 0) / (1024 ** 3)).toFixed(2))
}

let cachedDrives = null
let cachedDrivesAt = 0
let drivesInFlight = null
const DRIVES_CACHE_TTL_MS = 30 * 1000

async function listLogicalDrivesAsync(options = {}) {
  if (Array.isArray(options.disks)) {
    return options.disks.map((d) => {
      const drive = String(d.drive || '').trim().toUpperCase().replace(/\\+$/, '')
      const totalBytes = Number(d.totalBytes || 0)
      const freeBytes = Number(d.freeBytes || 0)
      const usedBytes = Math.max(0, totalBytes - freeBytes)
      return {
        drive,
        label: String(d.label || 'Local Drive').trim() || 'Local Drive',
        totalBytes,
        freeBytes,
        usedBytes,
        totalGb: toGb(totalBytes),
        freeGb: toGb(freeBytes),
        usedGb: toGb(usedBytes),
        isOsDrive: Boolean(d.isOsDrive ?? (drive === (process.env.SystemDrive || 'C:').toUpperCase())),
      }
    })
  }

  const now = Date.now()
  if (!options.forceRefresh && cachedDrives && (now - cachedDrivesAt < DRIVES_CACHE_TTL_MS)) {
    return cachedDrives
  }
  if (!options.forceRefresh && drivesInFlight) {
    return drivesInFlight
  }

  drivesInFlight = (async () => {
    const osDrive = String(process.env.SystemDrive || 'C:').toUpperCase()
    const disks = []

    if (!IS_WIN) {
      const linuxDisks = await getLinuxMountedDisksAsync()
      for (const d of linuxDisks) {
        disks.push({
          drive: d.drive,
          label: d.label,
          totalBytes: d.totalBytes,
          freeBytes: d.freeBytes,
          usedBytes: d.usedBytes,
          totalGb: toGb(d.totalBytes),
          freeGb: toGb(d.freeBytes),
          usedGb: toGb(d.usedBytes),
          isOsDrive: d.isOsDrive,
        })
      }
    } else try {
      const psScript = "Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=2 OR DriveType=3' | ForEach-Object { ($_.DeviceID) + '|' + ($_.VolumeName -replace '\\|',' ') + '|' + ($_.FreeSpace) + '|' + ($_.Size) }"
      const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 4500,
      })
      for (const line of String(stdout || '').split(/\r?\n/)) {
        const trimmed = line.trim()
        if (!trimmed) continue
        const [deviceId, volName, freeStr, sizeStr] = trimmed.split('|')
        const drive = String(deviceId || '').trim().toUpperCase()
        const freeBytes = Number(freeStr) || 0
        const totalBytes = Number(sizeStr) || 0
        if (!drive || totalBytes <= 0) continue
        const usedBytes = Math.max(0, totalBytes - freeBytes)
        disks.push({
          drive,
          label: (volName && volName.trim()) ? volName.trim() : 'Local Drive',
          totalBytes,
          freeBytes,
          usedBytes,
          totalGb: toGb(totalBytes),
          freeGb: toGb(freeBytes),
          usedGb: toGb(usedBytes),
          isOsDrive: drive === osDrive,
        })
      }
    } catch {
      // Fall back to fs.statfsSync across mounted drive letters
    }

    if (disks.length === 0) {
      for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
        const drive = `${letter}:`
        const root = `${drive}\\`
        if (!IS_WIN) {
      const linuxDisks = await getLinuxMountedDisksAsync()
      for (const d of linuxDisks) {
        disks.push({
          drive: d.drive,
          label: d.label,
          totalBytes: d.totalBytes,
          freeBytes: d.freeBytes,
          usedBytes: d.usedBytes,
          totalGb: toGb(d.totalBytes),
          freeGb: toGb(d.freeBytes),
          usedGb: toGb(d.usedBytes),
          isOsDrive: d.isOsDrive,
        })
      }
    } else try {
          if (!fs.existsSync(root)) continue
          const stats = fs.statfsSync(root)
          const totalBytes = Number(stats.blocks || 0) * Number(stats.bsize || 0)
          const freeBytes = Number(stats.bavail || 0) * Number(stats.bsize || 0)
          if (totalBytes <= 0) continue
          const usedBytes = Math.max(0, totalBytes - freeBytes)
          disks.push({
            drive,
            label: 'Local Drive',
            totalBytes,
            freeBytes,
            usedBytes,
            totalGb: toGb(totalBytes),
            freeGb: toGb(freeBytes),
            usedGb: toGb(usedBytes),
            isOsDrive: drive === osDrive,
          })
        } catch {}
      }
    }

    cachedDrives = disks
    cachedDrivesAt = Date.now()
    drivesInFlight = null
    return disks
  })()

  return drivesInFlight
}

function buildStorefrontList(storeMap) {
  return [...storeMap.entries()]
    .filter(([, entry]) => entry.bytes > 0 || entry.gameCount > 0)
    .map(([key, entry]) => {
      const meta = STOREFRONT_DISPLAY[key] || STOREFRONT_DISPLAY.custom
      return {
        key,
        label: meta.label,
        color: meta.color,
        bytes: entry.bytes,
        gb: toGb(entry.bytes),
        gameCount: entry.gameCount,
      }
    })
    .sort((a, b) => b.bytes - a.bytes || b.gameCount - a.gameCount)
}

/**
 * Aggregates storage usage across all fixed Windows drives and per launcher,
 * matching Steam's storage breakdown while deduplicating shared install paths.
 */
async function getStorageOverview(db, options = {}) {
  const disks = await listLogicalDrivesAsync(options)
  const driveBuckets = new Map()
  for (const d of disks) {
    driveBuckets.set(d.drive, {
      ...d,
      storeMap: new Map(),
      gamesBytes: 0,
      games: [],
    })
  }

  const rows = db
    ? db.prepare(`
        SELECT
          g.id,
          g.canonical_title,
          g.store_name,
          g.install_path,
          g.drive_letter,
          g.executable_path,
          g.install_size_bytes,
          g.is_installed,
          g.is_dlc,
          g.is_utility,
          g.is_hidden,
          gs.platform AS source_platform,
          gs.source_name AS source_name,
          gs.platform_game_id AS platform_game_id,
          gs.platform_launch_id AS platform_launch_id,
          gs.id_source AS id_source,
          gs.launch_uri AS launch_uri,
          gs.install_path AS source_install_path,
          gs.install_size_bytes AS source_install_size_bytes,
          gs.executable_path AS source_executable_path
        FROM games g
        LEFT JOIN game_sources gs ON gs.game_id = g.id AND gs.is_installed = 1
        WHERE g.is_installed = 1 AND COALESCE(g.is_hidden, 0) = 0
        ORDER BY g.install_size_bytes DESC, g.canonical_title ASC
      `).all()
    : []

  const seenGamePathKeys = new Set()
  const seenDiskPaths = new Set()

  for (const row of rows) {
    if (!row) continue

    const resolvedPath = resolvePortablePath(row.source_install_path || row.install_path)
    if (!resolvedPath) continue

    const normPathKey = path.normalize(resolvedPath).replace(/[\\/]+$/, '').toLowerCase()
    const gamePathKey = `${row.id}::${normPathKey}`
    if (seenGamePathKeys.has(gamePathKey)) continue
    seenGamePathKeys.add(gamePathKey)

    const drive = (getDriveLetter(resolvedPath) || String(row.drive_letter || '').trim()).toUpperCase()
    if (!drive || !driveBuckets.has(drive)) continue

    const storeKey = normalizeStoreKey(row.source_name || row.store_name, row.source_platform, row.id_source, row.launch_uri)
    const meta = STOREFRONT_DISPLAY[storeKey] || STOREFRONT_DISPLAY.custom
    const moveInfo = MOVE_STRATEGY_BY_STORE[storeKey] || MOVE_STRATEGY_BY_STORE.custom
    const rawSizeBytes = Math.max(0, Number(row.source_install_size_bytes || row.install_size_bytes || 0))

    // Deduplicate physical folder path when computing drive space totals
    const isDuplicateFolder = seenDiskPaths.has(normPathKey)
    if (!isDuplicateFolder) {
      seenDiskPaths.add(normPathKey)
    }

    const bucket = driveBuckets.get(drive)
    const countedBytes = isDuplicateFolder ? 0 : rawSizeBytes

    const prevStore = bucket.storeMap.get(storeKey) || { bytes: 0, gameCount: 0 }
    prevStore.bytes += countedBytes
    prevStore.gameCount += 1
    bucket.storeMap.set(storeKey, prevStore)

    bucket.gamesBytes += countedBytes
    bucket.games.push({
      id: String(row.id),
      title: String(row.canonical_title || 'Untitled Game'),
      storeKey,
      storeLabel: meta.label,
      storeColor: meta.color,
      platformGameId: row.platform_game_id ? String(row.platform_game_id) : null,
      platformLaunchId: row.platform_launch_id ? String(row.platform_launch_id) : null,
      installPath: resolvedPath,
      driveLetter: drive,
      executablePath: resolvePortablePath(row.source_executable_path || row.executable_path) || null,
      sizeBytes: rawSizeBytes,
      sizeGb: toGb(rawSizeBytes),
      isDlc: Boolean(row.is_dlc),
      isUtility: Boolean(row.is_utility),
      moveStrategy: moveInfo.strategy,
      moveMethodLabel: moveInfo.label,
      canMove: moveInfo.canMove,
    })
  }

  const overallStoreMap = new Map()
  let overallTotalBytes = 0
  let overallFreeBytes = 0
  let overallUsedBytes = 0
  let overallGamesBytes = 0

  const driveList = []
  for (const bucket of driveBuckets.values()) {
    const cappedGamesBytes = Math.min(bucket.gamesBytes, bucket.usedBytes)
    const otherBytes = Math.max(0, bucket.usedBytes - cappedGamesBytes)

    overallTotalBytes += bucket.totalBytes
    overallFreeBytes += bucket.freeBytes
    overallUsedBytes += bucket.usedBytes
    overallGamesBytes += cappedGamesBytes

    for (const [k, v] of bucket.storeMap.entries()) {
      const prev = overallStoreMap.get(k) || { bytes: 0, gameCount: 0 }
      prev.bytes += v.bytes
      prev.gameCount += v.gameCount
      overallStoreMap.set(k, prev)
    }

    driveList.push({
      drive: bucket.drive,
      label: bucket.label,
      isOsDrive: bucket.isOsDrive,
      totalBytes: bucket.totalBytes,
      freeBytes: bucket.freeBytes,
      usedBytes: bucket.usedBytes,
      gamesBytes: bucket.gamesBytes,
      otherBytes,
      totalGb: toGb(bucket.totalBytes),
      freeGb: toGb(bucket.freeBytes),
      usedGb: toGb(bucket.usedBytes),
      gamesGb: toGb(bucket.gamesBytes),
      otherGb: toGb(otherBytes),
      byStorefront: buildStorefrontList(bucket.storeMap),
      games: bucket.games,
    })
  }

  const overallOtherBytes = Math.max(0, overallUsedBytes - Math.min(overallGamesBytes, overallUsedBytes))

  return {
    overall: {
      driveCount: driveList.length,
      totalBytes: overallTotalBytes,
      freeBytes: overallFreeBytes,
      usedBytes: overallUsedBytes,
      gamesBytes: overallGamesBytes,
      otherBytes: overallOtherBytes,
      totalGb: toGb(overallTotalBytes),
      freeGb: toGb(overallFreeBytes),
      usedGb: toGb(overallUsedBytes),
      gamesGb: toGb(overallGamesBytes),
      otherGb: toGb(overallOtherBytes),
      byStorefront: buildStorefrontList(overallStoreMap),
    },
    drives: driveList,
  }
}

module.exports = {
  STOREFRONT_DISPLAY,
  MOVE_STRATEGY_BY_STORE,
  normalizeStoreKey,
  listLogicalDrivesAsync,
  getStorageOverview,
}
