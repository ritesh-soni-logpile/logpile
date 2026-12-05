const path = require('node:path')
const fs = require('node:fs')
const fsp = fs.promises
const { Worker } = require('node:worker_threads')
const AdmZip = require('adm-zip')
const { recordSaveBackup, getSaveBackups, deleteSaveBackup } = require('./db.cjs')
const { resolvePortablePath } = require('./pathUtils.cjs')
const { isSafeSavePath } = require('../src/main/services/pcgwService.cjs')

const MAX_BACKUPS_PER_GAME = 3
const MAX_AUTO_BACKUP_BYTES = 100 * 1024 * 1024

function getTimestampString() {
  return new Date().toISOString().replace(/:/g, '-').replace(/\..+/, '')
}

function getDirectoryStats(targetPath) {
  let totalBytes = 0
  let newestMtime = 0

  function scan(currentPath) {
    try {
      const stat = fs.statSync(currentPath)
      if (stat.mtimeMs > newestMtime) newestMtime = stat.mtimeMs
      if (stat.isDirectory()) {
        const entries = fs.readdirSync(currentPath)
        for (const entry of entries) {
          scan(path.join(currentPath, entry))
        }
      } else if (stat.isFile()) {
        totalBytes += stat.size
      }
    } catch {}
  }

  scan(targetPath)
  return { totalBytes, newestMtime }
}

async function getDirectoryStatsAsync(targetPath) {
  let totalBytes = 0
  let newestMtime = 0
  const stack = [targetPath]

  while (stack.length > 0) {
    const current = stack.pop()
    try {
      const stat = await fsp.stat(current)
      if (stat.mtimeMs > newestMtime) newestMtime = stat.mtimeMs
      if (stat.isDirectory()) {
        const entries = await fsp.readdir(current, { withFileTypes: true })
        for (const entry of entries) {
          if (entry.isSymbolicLink()) continue
          stack.push(path.join(current, entry.name))
        }
      } else if (stat.isFile()) {
        totalBytes += stat.size
      }
    } catch {}
  }

  return { totalBytes, newestMtime }
}

function runBackupWorker(workerData) {
  return new Promise((resolve) => {
    const worker = new Worker(path.join(__dirname, 'saveBackupWorker.cjs'), { workerData })
    let settled = false
    worker.once('message', (msg) => {
      if (settled) return
      settled = true
      resolve(msg)
    })
    worker.once('error', (err) => {
      if (settled) return
      settled = true
      resolve({ success: false, error: err?.message || 'Backup worker error.' })
    })
    worker.once('exit', (code) => {
      if (settled) return
      settled = true
      if (code !== 0) resolve({ success: false, error: `Backup worker exited with code ${code}` })
      else resolve({ success: false, error: 'Backup worker exited unexpectedly.' })
    })
  })
}

function enforceBackupCap(db, gameId, maxCount = MAX_BACKUPS_PER_GAME) {
  if (!db || !gameId) return
  try {
    const existing = getSaveBackups(db, gameId)
    if (existing.length > maxCount) {
      const excess = existing.slice(maxCount)
      for (const old of excess) {
        try {
          const resolvedOldPath = resolvePortablePath(old.archive_path)
          if (resolvedOldPath && fs.existsSync(resolvedOldPath)) {
            fs.unlinkSync(resolvedOldPath)
          }
        } catch {}
        deleteSaveBackup(db, old.id)
      }
    }
  } catch {}
}

async function createSaveBackup(db, gameId, userDataPath, options = {}) {
  if (!db || !gameId) {
    return { success: false, error: 'Database and gameId are required.' }
  }

  const isAuto = Boolean(options.isAuto)

  let row
  try {
    row = db.prepare('SELECT id, canonical_title, save_dir_path FROM games WHERE id = ?').get(String(gameId))
  } catch (dbErr) {
    return { success: false, error: dbErr.message }
  }

  if (!row || !row.save_dir_path) {
    return { success: false, skipped: true, reason: 'No save_dir_path configured for this game.' }
  }

  const saveDirPath = path.normalize(resolvePortablePath(row.save_dir_path.trim()))

  if (typeof isSafeSavePath === 'function' && !isSafeSavePath(saveDirPath)) {
    return { success: false, skipped: true, reason: `Unsafe save directory path: ${saveDirPath}` }
  }

  try {
    await fsp.access(saveDirPath)
  } catch {
    return { success: false, skipped: true, reason: `Save directory does not exist on disk: ${saveDirPath}` }
  }

  let archivePath = null

  try {
    let lastBackupTime = 0
    if (isAuto) {
      const existingBackups = getSaveBackups(db, gameId)
      if (existingBackups.length > 0) {
        const lastBackup = existingBackups[0]
        const resolvedLastPath = resolvePortablePath(lastBackup.archive_path)
        if (resolvedLastPath) {
          try {
            const st = await fsp.stat(resolvedLastPath)
            lastBackupTime = st.mtimeMs
          } catch {}
        }
        if (!lastBackupTime && lastBackup.timestamp) {
          lastBackupTime = new Date(lastBackup.timestamp).getTime() || 0
        }
      }
    }

    const maxBytesLimit = typeof options.maxBytes === 'number' ? options.maxBytes : MAX_AUTO_BACKUP_BYTES
    const rootData = userDataPath || path.join(process.cwd(), 'logpile_data')
    const savesDir = path.join(rootData, 'saves', String(gameId))
    const timestamp = getTimestampString()
    archivePath = path.join(savesDir, `${timestamp}.zip`)
    const maxRetries = isAuto ? 2 : 1

    const workerResult = await runBackupWorker({
      saveDirPath,
      archivePath,
      isAuto,
      lastBackupTime,
      maxBytesLimit,
      maxRetries,
    })

    if (!workerResult?.success) {
      return workerResult || { success: false, error: 'Backup failed.' }
    }

    recordSaveBackup(db, gameId, archivePath)
    enforceBackupCap(db, gameId, MAX_BACKUPS_PER_GAME)

    return {
      success: true,
      gameId,
      archivePath,
      timestamp,
      sizeBytes: workerResult.sizeBytes,
    }
  } catch (err) {
    if (archivePath) {
      try {
        const st = await fsp.stat(archivePath)
        if (st.size === 0) await fsp.unlink(archivePath)
      } catch {}
    }
    return { success: false, error: err.message }
  }
}

function listSaveBackupsForGame(db, gameId) {
  if (!db || !gameId) return []
  const rows = getSaveBackups(db, gameId)
  return rows.map((r) => {
    const resolvedPath = resolvePortablePath(r.archive_path)
    const exists = Boolean(resolvedPath && fs.existsSync(resolvedPath))
    let sizeBytes = 0
    if (exists) {
      try {
        sizeBytes = fs.statSync(resolvedPath).size
      } catch {}
    }
    return {
      ...r,
      archive_path: resolvedPath || r.archive_path,
      exists,
      sizeBytes,
    }
  })
}

function restoreSaveBackup(archivePath, targetDir) {
  const resolvedArchive = resolvePortablePath(archivePath)
  const resolvedTarget = targetDir ? path.normalize(resolvePortablePath(String(targetDir).trim())) : ''
  if (!resolvedArchive || !fs.existsSync(resolvedArchive)) {
    return { success: false, error: 'Backup archive does not exist.' }
  }
  const stat = fs.statSync(resolvedArchive)
  if (!stat.isFile() || stat.size === 0) {
    return { success: false, error: 'Backup archive is empty or invalid.' }
  }
  if (!resolvedTarget || (typeof isSafeSavePath === 'function' && !isSafeSavePath(resolvedTarget))) {
    return { success: false, error: `Unsafe target directory: ${resolvedTarget || targetDir}` }
  }

  try {
    const zip = new AdmZip(resolvedArchive)
    const fileEntries = zip.getEntries().filter((e) => !e.isDirectory)
    const targetExists = fs.existsSync(resolvedTarget)
    const targetIsExistingFile = targetExists && fs.statSync(resolvedTarget).isFile()
    const looksLikeSingleFileSave = !targetExists &&
      fileEntries.length === 1 &&
      Boolean(path.extname(resolvedTarget)) &&
      path.basename(resolvedTarget).toLowerCase() === path.basename(fileEntries[0].entryName).toLowerCase()

    if (targetIsExistingFile || looksLikeSingleFileSave) {
      const entry = fileEntries[0]
      if (!entry) {
        return { success: false, error: 'Backup archive contains no save file.' }
      }
      const parentDir = path.dirname(resolvedTarget)
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true })
      }
      fs.writeFileSync(resolvedTarget, entry.getData())
      return { success: true, targetDir: resolvedTarget, archivePath: resolvedArchive }
    }

    if (!targetExists) {
      fs.mkdirSync(resolvedTarget, { recursive: true })
    }
    zip.extractAllTo(resolvedTarget, true)
    return { success: true, targetDir: resolvedTarget, archivePath: resolvedArchive }
  } catch (err) {
    return { success: false, error: err.message }
  }
}

async function checkSaveConflict(db, gameId) {
  if (!db || !gameId) return { hasConflict: false }
  try {
    const row = db.prepare('SELECT id, canonical_title, save_dir_path FROM games WHERE id = ?').get(String(gameId))
    if (!row || !row.save_dir_path) return { hasConflict: false }

    const saveDirPath = path.normalize(resolvePortablePath(row.save_dir_path.trim()))
    const backups = getSaveBackups(db, gameId)
    if (!backups || backups.length === 0) return { hasConflict: false }

    const latest = backups[0]
    const resolvedLatestArchive = resolvePortablePath(latest.archive_path)
    if (!resolvedLatestArchive) return { hasConflict: false }

    let backupMtime = 0
    try {
      backupMtime = (await fsp.stat(resolvedLatestArchive)).mtimeMs
    } catch {
      return { hasConflict: false }
    }

    try {
      await fsp.access(saveDirPath)
    } catch {
      return {
        hasConflict: true,
        reason: 'missing_local',
        gameId,
        title: row.canonical_title,
        backupId: latest.id,
        backupPath: resolvedLatestArchive,
        backupTime: backupMtime,
        targetDir: saveDirPath,
      }
    }

    const { newestMtime } = await getDirectoryStatsAsync(saveDirPath)
    if (backupMtime > newestMtime + 2000) {
      return {
        hasConflict: true,
        reason: 'newer_backup',
        gameId,
        title: row.canonical_title,
        backupId: latest.id,
        backupPath: resolvedLatestArchive,
        backupTime: backupMtime,
        localTime: newestMtime,
        targetDir: saveDirPath,
      }
    }

    return { hasConflict: false }
  } catch (err) {
    return { hasConflict: false, error: err.message }
  }
}

module.exports = {
  createSaveBackup,
  restoreSaveBackup,
  checkSaveConflict,
  listSaveBackupsForGame,
  enforceBackupCap,
  getDirectoryStats,
  getDirectoryStatsAsync,
  MAX_BACKUPS_PER_GAME,
  MAX_AUTO_BACKUP_BYTES,
}
