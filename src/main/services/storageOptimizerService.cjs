const fs = require('node:fs')
const fsp = fs.promises
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { getAppConfig, setAppConfig } = require('../../../electron/db.cjs')
const { resolvePortablePath, toPortablePath } = require('../../../electron/pathUtils.cjs')

const ARTWORK_QUALITY_PRESETS = {
  '1080p': {
    id: '1080p',
    label: '1080p Space Saver',
    cover: { width: 480, height: 720, quality: 84 },
    hero: { width: 1920, height: 1080, quality: 84 },
    logo: { width: 720, height: 360 },
    icon: { width: 192, height: 192 },
  },
  '2k': {
    id: '2k',
    label: '2K Balanced (Recommended)',
    cover: { width: 600, height: 900, quality: 88 },
    hero: { width: 2560, height: 1440, quality: 88 },
    logo: { width: 960, height: 480 },
    icon: { width: 256, height: 256 },
  },
  '4k': {
    id: '4k',
    label: '4K Sharp',
    cover: { width: 750, height: 1125, quality: 90 },
    hero: { width: 3840, height: 2160, quality: 90 },
    logo: { width: 1280, height: 640 },
    icon: { width: 320, height: 320 },
  },
}

const DEFAULT_PRESET_ID = '2k'
const MAX_DB_BACKUPS = 10
const COMPRESSIBLE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp'])

function getPreset(presetId) {
  const key = String(presetId || DEFAULT_PRESET_ID).toLowerCase()
  return ARTWORK_QUALITY_PRESETS[key] || ARTWORK_QUALITY_PRESETS[DEFAULT_PRESET_ID]
}

function getNativeImage() {
  try {
    const electron = require('electron')
    return electron?.nativeImage || null
  } catch {
    return null
  }
}

/**
 * Resizes and compresses an image buffer using Electron's nativeImage while preserving
 * target 1080p/2K/4K bounds. Logos and icons stay transparent PNG; covers/heroes use JPEG.
 */
function optimizeImageBuffer(buffer, kind = 'cover', presetId = DEFAULT_PRESET_ID) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { buffer, ext: null, changed: false }
  }
  const nativeImage = getNativeImage()
  if (!nativeImage) {
    return { buffer, ext: null, changed: false }
  }
  const preset = getPreset(presetId)
  const bounds = preset[kind] || preset.cover
  const keepAlphaPng = kind === 'logo' || kind === 'icon'

  let img
  try {
    img = nativeImage.createFromBuffer(buffer)
  } catch {
    return { buffer, ext: null, changed: false }
  }
  if (!img || img.isEmpty()) {
    return { buffer, ext: null, changed: false }
  }

  const size = img.getSize()
  if (!size || !size.width || !size.height) {
    return { buffer, ext: null, changed: false }
  }

  const scale = Math.min(1, bounds.width / size.width, bounds.height / size.height)
  let processed = img
  if (scale < 0.99) {
    const targetW = Math.max(1, Math.round(size.width * scale))
    const targetH = Math.max(1, Math.round(size.height * scale))
    processed = img.resize({ width: targetW, height: targetH, quality: 'better' })
  }

  if (keepAlphaPng) {
    const pngBuf = processed.toPNG()
    if (pngBuf && pngBuf.length > 0 && pngBuf.length < buffer.length * 0.92) {
      return { buffer: pngBuf, ext: 'png', changed: true }
    }
    return { buffer, ext: null, changed: false }
  }

  const jpegBuf = processed.toJPEG(bounds.quality)
  if (jpegBuf && jpegBuf.length > 0 && (scale < 0.99 || jpegBuf.length < buffer.length * 0.92)) {
    return { buffer: jpegBuf, ext: 'jpg', changed: true }
  }
  return { buffer, ext: null, changed: false }
}

async function dirStatsAsync(dirPath) {
  let files = 0
  let bytes = 0
  if (!dirPath || !fs.existsSync(dirPath)) return { files: 0, bytes: 0 }
  const stack = [dirPath]
  while (stack.length > 0) {
    const cur = stack.pop()
    let entries = []
    try {
      entries = await fsp.readdir(cur, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      const full = path.join(cur, entry.name)
      if (entry.isDirectory()) {
        stack.push(full)
      } else if (entry.isFile()) {
        try {
          const st = await fsp.stat(full)
          files += 1
          bytes += st.size
        } catch {}
      }
    }
  }
  return { files, bytes }
}

async function getDataFootprint(userDataPath) {
  const safeStatFile = async (p) => {
    try {
      if (!fs.existsSync(p)) return 0
      const st = await fsp.stat(p)
      return st.isFile() ? st.size : 0
    } catch {
      return 0
    }
  }

  const [artwork, models, backups, captures, saves, guides] = await Promise.all([
    dirStatsAsync(path.join(userDataPath, 'artwork_database')),
    dirStatsAsync(path.join(userDataPath, 'models')),
    dirStatsAsync(path.join(userDataPath, 'backups')),
    dirStatsAsync(path.join(userDataPath, 'captures')),
    dirStatsAsync(path.join(userDataPath, 'saves')),
    dirStatsAsync(path.join(userDataPath, 'guides')),
  ])

  const dbBytes =
    (await safeStatFile(path.join(userDataPath, 'logpile.db'))) +
    (await safeStatFile(path.join(userDataPath, 'logpile.db-wal'))) +
    (await safeStatFile(path.join(userDataPath, 'logpile.db-shm')))

  const artworkBackupZip = await safeStatFile(path.join(userDataPath, 'logpile_Artwork_Backup.zip'))

  return {
    artwork_database: artwork,
    models,
    backups,
    captures,
    saves,
    guides,
    databaseBytes: dbBytes,
    artworkBackupZipBytes: artworkBackupZip,
    totalTrackedBytes:
      artwork.bytes + models.bytes + backups.bytes + captures.bytes + saves.bytes + guides.bytes + dbBytes + artworkBackupZip,
  }
}

/**
 * Keeps only the newest `keepCount` .db snapshots in backups/ and removes
 * legacy bloated artwork_cache-* directories copied by older versions.
 */
async function pruneDatabaseBackups(userDataPath, keepCount = MAX_DB_BACKUPS) {
  const backupsDir = path.join(userDataPath, 'backups')
  if (!fs.existsSync(backupsDir)) {
    return { removedFiles: 0, removedDirs: 0, bytesSaved: 0 }
  }

  let removedFiles = 0
  let removedDirs = 0
  let bytesSaved = 0

  const entries = await fsp.readdir(backupsDir, { withFileTypes: true })
  const dbSnapshots = []

  for (const entry of entries) {
    const full = path.join(backupsDir, entry.name)
    if (entry.isDirectory() && entry.name.startsWith('artwork_cache-')) {
      const stats = await dirStatsAsync(full)
      try {
        await fsp.rm(full, { recursive: true, force: true })
        removedDirs += 1
        bytesSaved += stats.bytes
      } catch {}
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.db')) {
      try {
        const st = await fsp.stat(full)
        dbSnapshots.push({ name: entry.name, full, mtimeMs: st.mtimeMs, size: st.size })
      } catch {}
    }
  }

  dbSnapshots.sort((a, b) => b.mtimeMs - a.mtimeMs)
  const toDelete = dbSnapshots.slice(Math.max(0, keepCount))
  for (const snap of toDelete) {
    for (const suffix of ['', '-wal', '-shm']) {
      const target = `${snap.full}${suffix}`
      if (fs.existsSync(target)) {
        try {
          const st = await fsp.stat(target)
          await fsp.unlink(target)
          removedFiles += 1
          bytesSaved += st.size
        } catch {}
      }
    }
  }

  return { removedFiles, removedDirs, bytesSaved }
}

/**
 * Compresses oversized images inside artwork_database/ to the chosen preset (1080p/2K/4K),
 * deduplicates same-slug .png/.jpg/.webp pairs, and updates DB cover_url/hero_url paths.
 */
async function compressArtworkCache(db, userDataPath, options = {}) {
  const presetId = options.preset || DEFAULT_PRESET_ID
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null
  const artDir = path.join(userDataPath, 'artwork_database')
  if (!fs.existsSync(artDir)) {
    return { filesProcessed: 0, filesCompressed: 0, duplicatesRemoved: 0, bytesBefore: 0, bytesAfter: 0, bytesSaved: 0 }
  }

  const entries = await fsp.readdir(artDir, { withFileTypes: true })
  const files = entries.filter((e) => e.isFile()).map((e) => e.name)

  // Group by asset base key (e.g. "pathofexile-hero" from "pathofexile-hero.png" + ".jpg")
  const groups = new Map()
  let bytesBefore = 0
  let bytesAfter = 0
  for (const name of files) {
    const ext = path.extname(name).toLowerCase()
    if (!COMPRESSIBLE_EXTS.has(ext)) continue
    const full = path.join(artDir, name)
    let size = 0
    try {
      size = (await fsp.stat(full)).size
    } catch {
      continue
    }
    bytesBefore += size
    const stem = name.slice(0, -ext.length)
    const lowerStem = stem.toLowerCase()
    const kind = (lowerStem.endsWith('-hero') || lowerStem.endsWith('_hero'))
      ? 'hero'
      : (lowerStem.endsWith('-logo') || lowerStem.endsWith('_logo'))
        ? 'logo'
        : (lowerStem.endsWith('-icon') || lowerStem.endsWith('_icon'))
          ? 'icon'
          : 'cover'
    if (!groups.has(stem)) groups.set(stem, { stem, kind, items: [] })
    groups.get(stem).items.push({ name, ext, full, size })
  }

  const groupList = [...groups.values()]
  let filesProcessed = 0
  let filesCompressed = 0
  let duplicatesRemoved = 0
  const pathRemaps = []

  const priorityOrder = { '.jpg': 0, '.jpeg': 1, '.webp': 2, '.png': 3, '.bmp': 4 }
  const alphaPriorityOrder = { '.png': 0, '.webp': 1, '.jpg': 2, '.jpeg': 3, '.bmp': 4 }

  for (let i = 0; i < groupList.length; i++) {
    const grp = groupList[i]
    const order = (grp.kind === 'logo' || grp.kind === 'icon') ? alphaPriorityOrder : priorityOrder
    grp.items.sort((a, b) => (order[a.ext] ?? 9) - (order[b.ext] ?? 9))
    const primary = grp.items[0]
    filesProcessed += grp.items.length

    if (onProgress && (i % 25 === 0 || i === groupList.length - 1)) {
      onProgress({ current: i + 1, total: groupList.length, file: primary.name })
    }

    let keptPath = primary.full
    let keptSize = primary.size

    // Compress if larger than 220 KB or non-jpg > 150 KB
    if (primary.size > 150 * 1024) {
      try {
        const rawBuf = await fsp.readFile(primary.full)
        const opt = optimizeImageBuffer(rawBuf, grp.kind, presetId)
        if (opt.changed && opt.buffer && opt.buffer.length < primary.size) {
          const targetFull = path.join(artDir, `${grp.stem}.${opt.ext || 'jpg'}`)
          const tmpFull = `${targetFull}.tmp-${process.pid}`
          await fsp.writeFile(tmpFull, opt.buffer)
          await fsp.rename(tmpFull, targetFull)
          if (targetFull !== primary.full) {
            pathRemaps.push({ oldFull: primary.full, newFull: targetFull, kind: grp.kind })
          }
          keptPath = targetFull
          keptSize = opt.buffer.length
          filesCompressed += 1
        }
      } catch {}
    }

    bytesAfter += keptSize

    // Track duplicate format copies for cleanup after DB remapping
    for (let j = 1; j < grp.items.length; j++) {
      const dup = grp.items[j]
      if (dup.full !== keptPath) {
        pathRemaps.push({ oldFull: dup.full, newFull: keptPath, kind: grp.kind, deleteOld: true })
      }
    }
    if (keptPath !== primary.full) {
      pathRemaps.push({ oldFull: primary.full, newFull: keptPath, kind: grp.kind, deleteOld: true })
    }
  }

  // Update SQLite cover_url / hero_url BEFORE deleting old files so UI never sees dangling paths
  const remappedCols = new Set()
  if (db && pathRemaps.length > 0) {
    try {
      const rows = db.prepare('SELECT id, cover_url, hero_url, logo_url FROM games WHERE cover_url IS NOT NULL OR hero_url IS NOT NULL OR logo_url IS NOT NULL').all()
      const remapMap = new Map()
      for (const r of pathRemaps) {
        const newFileUrl = pathToFileURL(r.newFull).href
        remapMap.set(pathToFileURL(r.oldFull).href.toLowerCase(), newFileUrl)
        remapMap.set(r.oldFull.toLowerCase(), newFileUrl)
        remappedCols.add(r.oldFull.toLowerCase())
      }
      const updateStmt = db.prepare('UPDATE games SET cover_url = ?, hero_url = ?, logo_url = ? WHERE id = ?')
      const tx = db.transaction(() => {
        for (const row of rows) {
          let nextCover = row.cover_url
          let nextHero = row.hero_url
          let nextLogo = row.logo_url
          let changed = false
          if (row.cover_url) {
            const resolved = resolvePortablePath(row.cover_url)
            const key = String(resolved || row.cover_url).toLowerCase()
            if (remapMap.has(key)) {
              nextCover = toPortablePath(remapMap.get(key))
              changed = true
            }
          }
          if (row.hero_url) {
            const resolved = resolvePortablePath(row.hero_url)
            const key = String(resolved || row.hero_url).toLowerCase()
            if (remapMap.has(key)) {
              nextHero = toPortablePath(remapMap.get(key))
              changed = true
            }
          }
          if (row.logo_url) {
            const resolved = resolvePortablePath(row.logo_url)
            const key = String(resolved || row.logo_url).toLowerCase()
            if (remapMap.has(key)) {
              nextLogo = toPortablePath(remapMap.get(key))
              changed = true
            }
          }
          if (changed) updateStmt.run(nextCover, nextHero, nextLogo, row.id)
        }
      })
      tx()
    } catch {}
  }

  // Now safely remove superseded files once SQLite already points to keptPath
  const unlinked = new Set()
  for (const r of pathRemaps) {
    if (!r.deleteOld || r.oldFull === r.newFull || unlinked.has(r.oldFull)) continue
    unlinked.add(r.oldFull)
    try {
      if (fs.existsSync(r.oldFull)) {
        await fsp.unlink(r.oldFull)
        duplicatesRemoved += 1
      }
    } catch {}
  }

  const bytesSaved = Math.max(0, bytesBefore - bytesAfter)
  return { filesProcessed, filesCompressed, duplicatesRemoved, bytesBefore, bytesAfter, bytesSaved }
}

async function runAutoStorageDebloatIfNeeded(db, userDataPath, options = {}) {
  if (!db || !userDataPath) return { skipped: true }
  const targetVersion = '1.4.82-logos'
  const current = getAppConfig(db, 'storage_debloat_version')
  if (current === targetVersion) return { skipped: true, reason: 'already-migrated' }

  const preset = options.preset || DEFAULT_PRESET_ID
  const backupResult = await pruneDatabaseBackups(userDataPath, MAX_DB_BACKUPS)
  const artStats = await dirStatsAsync(path.join(userDataPath, 'artwork_database'))
  let artworkResult = { filesProcessed: 0, filesCompressed: 0, duplicatesRemoved: 0, bytesSaved: 0 }
  if (artStats.bytes > 250 * 1024 * 1024) {
    artworkResult = await compressArtworkCache(db, userDataPath, { preset, onProgress: options.onProgress })
  }

  try {
    setAppConfig(db, 'storage_debloat_version', targetVersion)
  } catch {}

  return {
    skipped: false,
    backupResult,
    artworkResult,
    totalBytesSaved: (backupResult.bytesSaved || 0) + (artworkResult.bytesSaved || 0),
  }
}

async function deleteCleanupTarget(userDataPath, targetKey) {
  if (!userDataPath) return { success: false, error: 'Missing userDataPath' }
  if (targetKey === 'artwork_backup_zip') {
    const p = path.join(userDataPath, 'logpile_Artwork_Backup.zip')
    if (fs.existsSync(p)) {
      const size = (await fsp.stat(p)).size
      await fsp.unlink(p)
      return { success: true, bytesFreed: size }
    }
    return { success: true, bytesFreed: 0 }
  }
  if (targetKey === 'captures') {
    const dir = path.join(userDataPath, 'captures')
    const stats = await dirStatsAsync(dir)
    if (fs.existsSync(dir)) {
      await fsp.rm(dir, { recursive: true, force: true })
      await fsp.mkdir(dir, { recursive: true })
    }
    return { success: true, bytesFreed: stats.bytes }
  }
  return { success: false, error: 'Unknown cleanup target' }
}

module.exports = {
  ARTWORK_QUALITY_PRESETS,
  DEFAULT_PRESET_ID,
  MAX_DB_BACKUPS,
  getPreset,
  optimizeImageBuffer,
  getDataFootprint,
  pruneDatabaseBackups,
  compressArtworkCache,
  runAutoStorageDebloatIfNeeded,
  deleteCleanupTarget,
}
