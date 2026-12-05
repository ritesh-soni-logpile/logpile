const { parentPort, workerData } = require('node:worker_threads')
const fs = require('node:fs')
const fsp = fs.promises
const path = require('node:path')
const AdmZip = require('adm-zip')

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function getDirectoryStatsWorker(targetPath) {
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

async function runBackupJob(data) {
  const {
    saveDirPath,
    archivePath,
    isAuto,
    lastBackupTime,
    maxBytesLimit,
    maxRetries,
  } = data

  const stats = await fsp.stat(saveDirPath)
  const { totalBytes, newestMtime } = await getDirectoryStatsWorker(saveDirPath)

  if (isAuto && newestMtime > 0 && lastBackupTime > 0 && newestMtime <= lastBackupTime) {
    return { success: false, skipped: true, reason: 'unmodified' }
  }

  if (isAuto && totalBytes > maxBytesLimit) {
    const sizeMb = (totalBytes / (1024 * 1024)).toFixed(1)
    return {
      success: false,
      aborted: true,
      reason: 'Too large for auto-backup',
      sizeBytes: totalBytes,
      sizeMb,
    }
  }

  await fsp.mkdir(path.dirname(archivePath), { recursive: true })

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const zip = new AdmZip()
      if (stats.isDirectory()) {
        zip.addLocalFolder(saveDirPath)
      } else if (stats.isFile()) {
        zip.addLocalFile(saveDirPath)
      } else {
        return { success: false, error: 'Save path is neither a file nor a directory.' }
      }

      await new Promise((resolve, reject) => {
        zip.writeZip(archivePath, (err) => {
          if (err) reject(err)
          else resolve()
        })
      })
      break
    } catch (zipErr) {
      const isLocked = zipErr?.code === 'EBUSY' || zipErr?.code === 'EACCES' || /busy|locked|access/i.test(zipErr?.message || '')
      if (isLocked && attempt < maxRetries) {
        try {
          if (fs.existsSync(archivePath)) await fsp.unlink(archivePath)
        } catch {}
        await delay(400)
        continue
      }
      throw zipErr
    }
  }

  const outStat = await fsp.stat(archivePath).catch(() => null)
  if (!outStat || outStat.size === 0) {
    try {
      if (fs.existsSync(archivePath)) await fsp.unlink(archivePath)
    } catch {}
    return { success: false, error: 'Failed to write valid zip archive (0 bytes or missing).' }
  }

  return {
    success: true,
    archivePath,
    sizeBytes: outStat.size,
  }
}

runBackupJob(workerData)
  .then((res) => parentPort.postMessage(res))
  .catch((err) => parentPort.postMessage({ success: false, error: err?.message || 'Backup worker failed.' }))
