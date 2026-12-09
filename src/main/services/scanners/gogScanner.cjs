const path = require('node:path')
const { execFileSync, execFile } = require('node:child_process')
const { promisify } = require('node:util')
const execFileAsync = promisify(execFile)
const { readRegistryValueAsync, fileExists, fileExistsAsync, getDriveLetter, emitProgress, unique, fs, getCachedInstallSize, directorySizeAsync } = require('./scannerUtils.cjs')

const REGISTRY_ROOTS = [
  'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\GOG.com\\Games',
  'HKEY_LOCAL_MACHINE\\SOFTWARE\\GOG.com\\Games',
]

function registrySubkeys(root) {
  if (process.platform !== 'win32') return []
  try {
    const output = execFileSync('reg.exe', ['query', root], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    return output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.toUpperCase().startsWith('HKEY_LOCAL_MACHINE\\SOFTWARE\\'))
  } catch { return [] }
}

async function registrySubkeysAsync(root) {
  if (process.platform !== 'win32') return []
  try {
    const { stdout } = await execFileAsync('reg.exe', ['query', root], { encoding: 'utf8', windowsHide: true })
    return String(stdout || '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.toUpperCase().startsWith('HKEY_LOCAL_MACHINE\\SOFTWARE\\'))
  } catch { return [] }
}

function collectGogUserData() {
  const dataByGameId = new Map()
  const dbPath = path.join(process.env.ProgramData || 'C:\\ProgramData', 'GOG.com', 'Galaxy', 'storage', 'galaxy-2.0.db')
  if (!fileExists(dbPath)) return dataByGameId

  let db = null
  try {
    const Database = require('better-sqlite3')
    db = new Database(dbPath, { readonly: true, fileMustExist: true })
    try {
      const rows = db.prepare('SELECT releaseKey, minutesInGame FROM GameTimes WHERE minutesInGame > 0').all()
      for (const row of rows) {
        if (!row || !row.releaseKey) continue
        const match = String(row.releaseKey).match(/^gog_(\d+)$/i)
        if (match) {
          const id = match[1]
          const seconds = (Number(row.minutesInGame) || 0) * 60
          if (seconds > 0) {
            const entry = dataByGameId.get(id) || {}
            entry.playTimeSeconds = seconds
            dataByGameId.set(id, entry)
          }
        }
      }
    } catch {}

    try {
      const dateRows = db.prepare('SELECT gameReleaseKey, lastPlayedDate FROM LastPlayedDates WHERE lastPlayedDate IS NOT NULL').all()
      for (const row of dateRows) {
        if (!row || !row.gameReleaseKey) continue
        const match = String(row.gameReleaseKey).match(/^gog_(\d+)$/i)
        if (match) {
          const id = match[1]
          const rawDate = String(row.lastPlayedDate).trim()
          if (rawDate) {
            const entry = dataByGameId.get(id) || {}
            entry.lastPlayed = rawDate
            dataByGameId.set(id, entry)
          }
        }
      }
    } catch {}
  } catch {
    // Fail gracefully if GOG database is unavailable or locked
  } finally {
    if (db) {
      try { db.close() } catch {}
    }
  }
  return dataByGameId
}

async function scanGog(onProgress) {
  const rootResults = await Promise.all(REGISTRY_ROOTS.map((root) => registrySubkeysAsync(root)))
  const subkeys = unique(rootResults.flat())
  const userData = collectGogUserData()
  const records = []
  emitProgress(onProgress, { source: 'gog', phase: 'scanning', current: 0, total: subkeys.length, message: subkeys.length ? `Found ${subkeys.length} GOG registry entries.` : 'No GOG registry entries found.' })
  
  for (let index = 0; index < subkeys.length; index++) {
    const key = subkeys[index]
    const gameId = key.split('\\').pop()
    const [gameName, installPath, exe] = await Promise.all([
      readRegistryValueAsync(key, 'gameName'),
      readRegistryValueAsync(key, 'path'),
      readRegistryValueAsync(key, 'exe'),
    ])
    
    if (gameName && gameId) {
      const normalizedPath = installPath ? path.normalize(installPath) : null
      const isOnline = normalizedPath ? await fileExistsAsync(normalizedPath) : false
      const gameUserData = userData.get(gameId) || {}
      records.push({
        canonicalTitle: String(gameName).trim(),
        normalizedTitle: String(gameName).trim(),
        description: null,
        developer: null,
        publisher: null,
        releaseDate: null,
        coverUrl: null,
        heroUrl: null,
        isInstalled: Boolean(normalizedPath),
        driveLetter: getDriveLetter(normalizedPath),
        installPath: normalizedPath,
        installSizeBytes: isOnline ? await directorySizeAsync(normalizedPath) : 0,
        playTimeSeconds: gameUserData.playTimeSeconds || 0,
        lastPlayed: gameUserData.lastPlayed || null,
        platform: 'gog',
        platformGameId: gameId,
        platformLaunchId: gameId,
        idSource: 'gog-registry:game-key',
        launchUri: `goggalaxy://openGameView/${encodeURIComponent(gameId)}`,
        installUri: `goggalaxy://openGameView/${encodeURIComponent(gameId)}`,
        executable: exe || null,
        source: 'local-scan',
        driveStatus: isOnline ? 'online' : 'offline',
      })
    }
    emitProgress(onProgress, { source: 'gog', phase: 'scanning', current: index + 1, total: subkeys.length, message: `Checked ${gameName || gameId}.` })
  }
  return { source: 'gog', records }
}

function directorySize(directory, maxFiles = 25000) {
  const cached = getCachedInstallSize(directory)
  if (cached !== null) return cached
  let total = 0
  let seen = 0
  const stack = [directory]
  while (stack.length && seen < maxFiles) {
    const current = stack.pop()
    let entries = []
    try { entries = fs.readdirSync(current, { withFileTypes: true }) } catch { continue }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue
      const entryPath = path.join(current, entry.name)
      if (entry.isDirectory()) stack.push(entryPath)
      else {
        seen += 1
        try { total += fs.statSync(entryPath).size } catch { /* Ignore transient files. */ }
        if (seen >= maxFiles) break
      }
    }
  }
  return total
}

module.exports = { scanGog, registrySubkeys, directorySize, REGISTRY_ROOTS }