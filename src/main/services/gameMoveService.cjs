const fs = require('node:fs')
const fsp = fs.promises
const path = require('node:path')
const os = require('node:os')
const { execFile, spawn } = require('node:child_process')
const { promisify } = require('node:util')
const Database = require('better-sqlite3')
const { toPortablePath, resolvePortablePath } = require('../../../electron/pathUtils.cjs')
const { getDriveLetter, readRegistryValue, queryRegistryTree, getUninstallRegistryEntries } = require('./scanners/scannerUtils.cjs')
const { isSafeFolderDeletionTarget } = require('./uninstallService.cjs')
const { normalizeStoreKey, STOREFRONT_DISPLAY } = require('./storageService.cjs')

const execFileAsync = promisify(execFile)

const LAUNCHER_PROCESS_DEFS = {
  steam: { name: 'Steam', processes: ['steam.exe'] },
  epic: { name: 'Epic Games Launcher', processes: ['EpicGamesLauncher.exe', 'EpicWebHelper.exe'] },
  gog: { name: 'GOG Galaxy', processes: ['GalaxyClient.exe', 'GalaxyClientService.exe'] },
  ea: { name: 'EA App', processes: ['EADesktop.exe', 'EABackgroundService.exe'] },
  ubisoft: { name: 'Ubisoft Connect', processes: ['upc.exe', 'UbisoftConnect.exe'] },
  amazon: { name: 'Amazon Games', processes: ['Amazon Games.exe'] },
  itch: { name: 'itch.io', processes: ['itch.exe'] },
  battlenet: { name: 'Battle.net', processes: ['Battle.net.exe', 'Agent.exe'] },
  riot: { name: 'Riot Client', processes: ['RiotClientServices.exe', 'RiotClientUx.exe'] },
  rockstar: { name: 'Rockstar Games Launcher', processes: ['Launcher.exe', 'RockstarService.exe'] },
  hoyo: { name: 'HoYoPlay', processes: ['HYP.exe'] },
  wargaming: { name: 'Wargaming.net Game Center', processes: ['wgc.exe'] },
}

const DEFAULT_STORE_SUBFOLDERS = {
  steam: path.join('SteamLibrary', 'steamapps', 'common'),
  epic: 'Epic Games',
  gog: 'GOG Games',
  ea: 'EA Games',
  ubisoft: path.join('Ubisoft Game Launcher', 'games'),
  amazon: path.join('Amazon Games', 'Library'),
  itch: path.join('itch', 'apps'),
}

function normalizePathKey(p) {
  return path.normalize(String(p || '')).replace(/[\\/]+$/, '').toLowerCase()
}

function replacePathPrefix(fullPath, oldPrefix, newPrefix) {
  if (!fullPath || typeof fullPath !== 'string') return fullPath
  const normFull = path.normalize(fullPath)
  const normOld = path.normalize(oldPrefix).replace(/[\\/]+$/, '')
  const normNew = path.normalize(newPrefix).replace(/[\\/]+$/, '')
  if (normFull.toLowerCase() === normOld.toLowerCase()) return normNew
  if (normFull.toLowerCase().startsWith(normOld.toLowerCase() + path.sep)) {
    return path.join(normNew, normFull.slice(normOld.length + 1))
  }
  return fullPath
}

async function listRunningProcessNamesAsync(options = {}) {
  if (typeof options.getRunningProcesses === 'function') {
    const list = await options.getRunningProcesses()
    return new Set((list || []).map((p) => String(p).toLowerCase().trim()).filter(Boolean))
  }
  if (Array.isArray(options.runningProcesses)) {
    return new Set(options.runningProcesses.map((p) => String(p).toLowerCase().trim()).filter(Boolean))
  }
  try {
    const { stdout } = await execFileAsync('tasklist', ['/NH', '/FO', 'CSV'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 4000,
    })
    const running = new Set()
    for (const line of String(stdout || '').split(/\r?\n/)) {
      const match = line.match(/^"([^"]+)"/)
      if (match && match[1]) running.add(match[1].toLowerCase().trim())
    }
    return running
  } catch {
    return new Set()
  }
}

/**
 * Checks whether the storefront launchers for the given store keys are running.
 * Never kills or modifies any process on its own.
 */
async function checkLaunchersStatus(storeKeys = [], options = {}) {
  const uniqueKeys = [...new Set((storeKeys || []).map((k) => String(k || '').toLowerCase()).filter(Boolean))]
  const runningSet = await listRunningProcessNamesAsync(options)
  const runningLaunchers = []

  for (const key of uniqueKeys) {
    const def = LAUNCHER_PROCESS_DEFS[key]
    if (!def) continue
    const activeProcs = def.processes.filter((proc) => runningSet.has(proc.toLowerCase()))
    if (activeProcs.length > 0) {
      runningLaunchers.push({
        storeKey: key,
        launcherName: def.name,
        processes: activeProcs,
      })
    }
  }

  return {
    allClosed: runningLaunchers.length === 0,
    runningLaunchers,
  }
}

/**
 * Explicitly closes storefront launchers ONLY after user clicks "Close for me".
 */
async function closeLaunchers(storeKeys = [], options = {}) {
  if (typeof options.closeHandler === 'function') {
    await options.closeHandler(storeKeys)
    return checkLaunchersStatus(storeKeys, options)
  }

  const statusBefore = await checkLaunchersStatus(storeKeys, options)
  for (const launcher of statusBefore.runningLaunchers) {
    for (const proc of launcher.processes) {
      try {
        await execFileAsync('taskkill', ['/IM', proc, '/T'], { windowsHide: true, timeout: 4000 })
      } catch {}
    }
  }

  await new Promise((r) => setTimeout(r, 900))
  const midStatus = await checkLaunchersStatus(storeKeys, options)
  for (const launcher of midStatus.runningLaunchers) {
    for (const proc of launcher.processes) {
      try {
        await execFileAsync('taskkill', ['/F', '/IM', proc, '/T'], { windowsHide: true, timeout: 4000 })
      } catch {}
    }
  }

  await new Promise((r) => setTimeout(r, 500))
  return checkLaunchersStatus(storeKeys, options)
}

function suggestDestinationPath(game, targetDrive, options = {}) {
  const rawInstall = String(game?.installPath || '')
  const installIsWin = /^[a-zA-Z]:[\\/]/.test(rawInstall)
  const installMod = installIsWin ? path.win32 : path
  const folderName = installMod.basename(installMod.normalize(rawInstall).replace(/[\\/]+$/, '')) || 'Game'
  if (options.targetParentDir) {
    return path.join(options.targetParentDir, folderName)
  }
  const driveClean = String(targetDrive || '').trim().toUpperCase().replace(/[\\/]+$/, '')
  const isWinDrive = /^[A-Z]:$/.test(driveClean)
  const destMod = isWinDrive ? path.win32 : path
  const driveRoot = isWinDrive ? `${driveClean}\\` : (driveClean || '/')
  const sub = DEFAULT_STORE_SUBFOLDERS[game.storeKey] || 'Games'
  return destMod.join(driveRoot, sub, folderName)
}

async function collectDirectoryManifest(dirPath) {
  const dirs = []
  const files = []
  let totalBytes = 0

  async function walk(current, relBase = '') {
    const entries = await fsp.readdir(current, { withFileTypes: true })
    for (const entry of entries) {
      const full = path.join(current, entry.name)
      const rel = relBase ? path.join(relBase, entry.name) : entry.name
      if (entry.isDirectory()) {
        dirs.push(rel)
        await walk(full, rel)
      } else if (entry.isFile()) {
        const st = await fsp.stat(full)
        totalBytes += st.size
        files.push({ rel, size: st.size })
      } else if (entry.isSymbolicLink()) {
        const linkTarget = await fsp.readlink(full)
        files.push({ rel, size: 0, symlinkTarget: linkTarget })
      }
    }
  }

  await walk(dirPath)
  return { dirs, files, totalBytes }
}

async function copyAndVerifyDirectory(srcDir, destDir, onProgress, gameMeta = {}) {
  const manifest = await collectDirectoryManifest(srcDir)
  await fsp.mkdir(destDir, { recursive: true })

  for (const relDir of manifest.dirs) {
    await fsp.mkdir(path.join(destDir, relDir), { recursive: true })
  }

  let copiedBytes = 0
  let lastEmit = 0
  const totalBytes = manifest.totalBytes || 1

  for (let i = 0; i < manifest.files.length; i++) {
    const item = manifest.files[i]
    const srcFile = path.join(srcDir, item.rel)
    const destFile = path.join(destDir, item.rel)

    if (item.symlinkTarget !== undefined) {
      try {
        await fsp.symlink(item.symlinkTarget, destFile)
      } catch {
        // Skip broken symlinks safely if non-admin
      }
      continue
    }

    await fsp.copyFile(srcFile, destFile)
    copiedBytes += item.size

    const now = Date.now()
    if (onProgress && (now - lastEmit > 150 || i === manifest.files.length - 1)) {
      lastEmit = now
      onProgress({
        phase: 'copying',
        gameId: gameMeta.id,
        title: gameMeta.title,
        percent: Math.min(75, Math.round((copiedBytes / totalBytes) * 75)),
        copiedBytes,
        totalBytes: manifest.totalBytes,
      })
    }
  }

  if (onProgress) {
    onProgress({
      phase: 'verifying',
      gameId: gameMeta.id,
      title: gameMeta.title,
      percent: 82,
      copiedBytes: manifest.totalBytes,
      totalBytes: manifest.totalBytes,
    })
  }

  for (const item of manifest.files) {
    if (item.symlinkTarget !== undefined) continue
    const destFile = path.join(destDir, item.rel)
    const st = await fsp.stat(destFile)
    if (st.size !== item.size) {
      throw new Error(`Integrity verification failed for ${item.rel} (expected ${item.size} bytes, got ${st.size}).`)
    }
  }

  return manifest
}

async function backupFileForRollback(filePath, rollbackActions) {
  if (!fs.existsSync(filePath)) {
    rollbackActions.push(async () => {
      try { if (fs.existsSync(filePath)) await fsp.unlink(filePath) } catch {}
    })
    return null
  }
  const original = await fsp.readFile(filePath)
  rollbackActions.push(async () => {
    await fsp.writeFile(filePath, original)
  })
  return original
}

async function backupSqliteWithSidecars(dbPath, rollbackActions) {
  await backupFileForRollback(dbPath, rollbackActions)
  for (const suffix of ['-wal', '-shm']) {
    const sidecarPath = `${dbPath}${suffix}`
    if (fs.existsSync(sidecarPath)) {
      await backupFileForRollback(sidecarPath, rollbackActions)
    } else {
      rollbackActions.push(async () => {
        try { if (fs.existsSync(sidecarPath)) await fsp.unlink(sidecarPath) } catch {}
      })
    }
  }
}

async function measureDirectoryBytesAsync(dirPath, maxFiles = 30000) {
  let total = 0
  let count = 0
  const stack = [dirPath]
  while (stack.length && count < maxFiles) {
    const cur = stack.pop()
    let entries = []
    try { entries = await fsp.readdir(cur, { withFileTypes: true }) } catch { continue }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue
      const full = path.join(cur, entry.name)
      if (entry.isDirectory()) {
        stack.push(full)
      } else {
        count += 1
        try { total += (await fsp.stat(full)).size } catch {}
      }
    }
  }
  return total
}

async function runRegAdd(key, valueName, data, regType = 'REG_SZ') {
  await execFileAsync('reg.exe', ['add', key, '/v', valueName, '/t', regType, '/d', String(data), '/f'], {
    windowsHide: true,
    timeout: 5000,
  })
}

async function runElevatedPowerShell(scriptText) {
  const tempScript = path.join(os.tmpdir(), `logpile_move_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.ps1`)
  await fsp.writeFile(tempScript, scriptText, 'utf8')
  try {
    await new Promise((resolve, reject) => {
      const child = spawn('powershell.exe', [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File "${tempScript}"' -Verb RunAs -Wait`,
      ], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
      let stderr = ''
      child.stderr?.on('data', (d) => { stderr += d.toString() })
      child.on('error', reject)
      child.on('close', (code) => {
        if (code === 0) resolve(true)
        else reject(new Error(stderr.trim() || `Elevated helper exited with code ${code}`))
      })
    })
  } finally {
    try { await fsp.unlink(tempScript) } catch {}
  }
}

async function applyRegistryPatches(patches, rollbackActions, options = {}) {
  if (!patches.length) return
  if (typeof options.registryPatcher === 'function') {
    await options.registryPatcher(patches, rollbackActions)
    return
  }

  const failedForElevation = []
  for (const p of patches) {
    const prevVal = readRegistryValue(p.key, p.valueName)
    try {
      await runRegAdd(p.key, p.valueName, p.newValue, p.regType || 'REG_SZ')
      if (prevVal !== null) {
        rollbackActions.push(async () => {
          try { await runRegAdd(p.key, p.valueName, prevVal, p.regType || 'REG_SZ') } catch {}
        })
      }
    } catch {
      failedForElevation.push({ ...p, prevVal })
    }
  }

  if (failedForElevation.length > 0) {
    if (options.allowElevation === false) {
      throw new Error('Administrator permission is required to update Windows Registry paths.')
    }
    const lines = failedForElevation.map((p) => {
      const k = p.key.replace(/^HKEY_LOCAL_MACHINE\\/i, 'HKLM:\\').replace(/^HKEY_CURRENT_USER\\/i, 'HKCU:\\').replace(/'/g, "''")
      const n = p.valueName.replace(/'/g, "''")
      const v = String(p.newValue).replace(/'/g, "''")
      return `if (Test-Path '${k}') { Set-ItemProperty -Path '${k}' -Name '${n}' -Value '${v}' }`
    })
    await runElevatedPowerShell(lines.join('\n'))
  }
}

async function patchSteamMove(game, srcDir, destDir, rollbackActions, options = {}) {
  const srcAppsDir = path.dirname(path.dirname(srcDir)) // ...\steamapps
  const destAppsDir = path.dirname(path.dirname(destDir)) // ...\steamapps
  const destLibRoot = path.dirname(destAppsDir)
  const folderName = path.basename(srcDir)

  await fsp.mkdir(destAppsDir, { recursive: true })

  let manifestFile = null
  let appId = game.platformGameId && /^\d+$/.test(String(game.platformGameId)) ? String(game.platformGameId) : null
  if (appId && fs.existsSync(path.join(srcAppsDir, `appmanifest_${appId}.acf`))) {
    manifestFile = `appmanifest_${appId}.acf`
  } else if (fs.existsSync(srcAppsDir)) {
    const entries = await fsp.readdir(srcAppsDir)
    for (const f of entries) {
      if (!/^appmanifest_\d+\.acf$/i.test(f)) continue
      const raw = await fsp.readFile(path.join(srcAppsDir, f), 'utf8')
      const m = raw.match(/"installdir"\s+"([^"]+)"/i)
      if (m && m[1].toLowerCase() === folderName.toLowerCase()) {
        manifestFile = f
        appId = f.match(/appmanifest_(\d+)\.acf/i)[1]
        break
      }
    }
  }

  if (manifestFile) {
    const srcManifest = path.join(srcAppsDir, manifestFile)
    const destManifest = path.join(destAppsDir, manifestFile)
    await backupFileForRollback(destManifest, rollbackActions)
    const rawManifest = await fsp.readFile(srcManifest, 'utf8')
    await fsp.writeFile(destManifest, rawManifest, 'utf8')
    rollbackActions.push(async () => {
      try { await fsp.writeFile(srcManifest, rawManifest, 'utf8') } catch {}
    })
  }

  const steamRoot = options.steamRoot || readRegistryValue('HKCU\\Software\\Valve\\Steam', 'SteamPath')
  const vdfPath = options.steamLibraryVdfPath || (steamRoot ? path.join(path.normalize(steamRoot), 'steamapps', 'libraryfolders.vdf') : null)
  if (vdfPath && fs.existsSync(vdfPath)) {
    const { parse } = require('vdf-parser')
    const rawVdf = await fsp.readFile(vdfPath, 'utf8')
    let parsed = null
    if (rawVdf.trim().length > 0) {
      try {
        parsed = parse(rawVdf)
      } catch (parseErr) {
        throw new Error(`Steam libraryfolders.vdf is corrupted or unreadable (${parseErr?.message || 'parse error'}). Aborting move to protect your other Steam libraries.`)
      }
      if (!parsed || typeof parsed !== 'object' || (parsed.libraryfolders && typeof parsed.libraryfolders !== 'object')) {
        throw new Error('Steam libraryfolders.vdf has an unexpected format. Aborting move to protect your other Steam libraries.')
      }
      const candidateFolders = parsed.libraryfolders || parsed
      if (Object.keys(candidateFolders).length === 0) {
        throw new Error('Steam libraryfolders.vdf parsed as empty. Aborting move to protect your other Steam libraries.')
      }
    } else {
      parsed = { libraryfolders: {} }
    }

    await backupFileForRollback(vdfPath, rollbackActions)
    const folders = parsed.libraryfolders || parsed
    const normDestLib = normalizePathKey(destLibRoot)
    const normSrcLib = normalizePathKey(path.dirname(srcAppsDir))

    let destKey = null
    let maxIdx = -1
    for (const [k, folder] of Object.entries(folders)) {
      if (/^\d+$/.test(k)) maxIdx = Math.max(maxIdx, Number(k))
      if (folder && typeof folder === 'object' && folder.path) {
        const normP = normalizePathKey(folder.path)
        if (normP === normDestLib) destKey = k
        if (normP === normSrcLib && appId && folder.apps && Object.prototype.hasOwnProperty.call(folder.apps, appId)) {
          delete folder.apps[appId]
        }
      }
    }
    if (!destKey) {
      destKey = String(maxIdx + 1)
      folders[destKey] = {
        path: destLibRoot,
        label: '',
        contentid: String(Date.now()),
        totalsize: '0',
        apps: {},
      }
    }
    if (appId) {
      folders[destKey].apps = folders[destKey].apps || {}
      folders[destKey].apps[appId] = String(game.sizeBytes || 0)
    }

    const serializeVdf = (obj, indent = 0) => {
      const pad = '\t'.repeat(indent)
      let out = ''
      for (const [k, v] of Object.entries(obj)) {
        if (v !== null && typeof v === 'object') {
          out += `${pad}"${k}"\n${pad}{\n${serializeVdf(v, indent + 1)}${pad}}\n`
        } else {
          const escaped = String(v ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')
          out += `${pad}"${k}"\t\t"${escaped}"\n`
        }
      }
      return out
    }
    const rootOut = parsed.libraryfolders ? { libraryfolders: folders } : folders
    await fsp.writeFile(vdfPath, serializeVdf(rootOut), 'utf8')
  }

  return {
    postMoveCleanup: async () => {
      if (manifestFile) {
        try { await fsp.unlink(path.join(srcAppsDir, manifestFile)) } catch {}
      }
    },
  }
}

async function patchEpicMove(game, srcDir, destDir, rollbackActions, options = {}) {
  const normSrc = normalizePathKey(srcDir)
  const programData = process.env.ProgramData || 'C:\\ProgramData'
  const manifestDir = options.epicManifestDir || path.join(programData, 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests')
  const launcherInstalledPath = options.epicLauncherInstalledPath || path.join(programData, 'Epic', 'UnrealEngineLauncher', 'LauncherInstalled.dat')
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
  const v2Path = options.epicV2InstallationsPath || path.join(localAppData, 'com.epicgames.eglv2', 'installations.jsonl')

  let matchedAny = false

  if (fs.existsSync(manifestDir)) {
    const entries = await fsp.readdir(manifestDir)
    for (const file of entries) {
      if (!file.endsWith('.item')) continue
      const fullPath = path.join(manifestDir, file)
      let manifest = null
      try {
        manifest = JSON.parse(await fsp.readFile(fullPath, 'utf8'))
      } catch {
        continue
      }
      const itemLoc = manifest?.InstallLocation ? normalizePathKey(manifest.InstallLocation) : ''
      const matchesPath = itemLoc === normSrc || itemLoc.startsWith(normSrc + path.sep)
      const matchesId = game.platformGameId && (manifest.CatalogItemId === game.platformGameId || manifest.ArtifactId === game.platformGameId || manifest.AppName === game.platformGameId)
      if (!matchesPath && !(matchesId && itemLoc === normSrc)) continue

      matchedAny = true
      await backupFileForRollback(fullPath, rollbackActions)
      manifest.InstallLocation = replacePathPrefix(manifest.InstallLocation, srcDir, destDir)
      if (manifest.ManifestLocation) {
        manifest.ManifestLocation = replacePathPrefix(manifest.ManifestLocation, srcDir, destDir)
      }
      if (manifest.StagingLocation) {
        manifest.StagingLocation = replacePathPrefix(manifest.StagingLocation, srcDir, destDir)
      }
      await fsp.writeFile(fullPath, JSON.stringify(manifest, null, '\t'), 'utf8')
    }
  }

  if (fs.existsSync(launcherInstalledPath)) {
    try {
      const raw = await fsp.readFile(launcherInstalledPath, 'utf8')
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed?.InstallationList)) {
        let changed = false
        for (const item of parsed.InstallationList) {
          if (item?.InstallLocation && normalizePathKey(item.InstallLocation).startsWith(normSrc)) {
            item.InstallLocation = replacePathPrefix(item.InstallLocation, srcDir, destDir)
            changed = true
          }
        }
        if (changed) {
          await backupFileForRollback(launcherInstalledPath, rollbackActions)
          await fsp.writeFile(launcherInstalledPath, JSON.stringify(parsed, null, '\t'), 'utf8')
          matchedAny = true
        }
      }
    } catch {}
  }

  if (fs.existsSync(v2Path)) {
    try {
      const raw = await fsp.readFile(v2Path, 'utf8')
      const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0)
      const latestByInstallId = new Map()
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line)
          if (parsed && parsed.installationId) latestByInstallId.set(String(parsed.installationId), parsed)
        } catch {}
      }
      const updates = []
      for (const entry of latestByInstallId.values()) {
        if (!entry || entry.deleted === true || !entry.dir) continue
        if (normalizePathKey(entry.dir).startsWith(normSrc)) {
          updates.push({ ...entry, dir: replacePathPrefix(entry.dir, srcDir, destDir) })
        }
      }
      if (updates.length > 0) {
        await backupFileForRollback(v2Path, rollbackActions)
        const appendBlock = updates.map((u) => JSON.stringify(u)).join('\n') + '\n'
        await fsp.appendFile(v2Path, appendBlock, 'utf8')
        matchedAny = true
      }
    } catch {}
  }

  return { matchedAny }
}

async function patchGogMove(game, srcDir, destDir, rollbackActions, options = {}) {
  const normSrc = normalizePathKey(srcDir)
  const gameId = game.platformGameId ? String(game.platformGameId).trim() : null

  const regPatches = []
  const regRoots = [
    'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\GOG.com\\Games',
    'HKEY_LOCAL_MACHINE\\SOFTWARE\\GOG.com\\Games',
  ]
  if (gameId && !options.skipRegistry) {
    for (const root of regRoots) {
      const key = `${root}\\${gameId}`
      const curPath = readRegistryValue(key, 'path')
      if (curPath && normalizePathKey(curPath) === normSrc) {
        regPatches.push({ key, valueName: 'path', newValue: destDir })
        for (const subVal of ['workingDir', 'exe', 'launchCommand']) {
          const v = readRegistryValue(key, subVal)
          if (v && v.toLowerCase().includes(normSrc)) {
            regPatches.push({ key, valueName: subVal, newValue: replacePathPrefix(v, srcDir, destDir) })
          }
        }
      }
    }
  }
  if (!options.skipRegistry && regPatches.length > 0) {
    await applyRegistryPatches(regPatches, rollbackActions, options)
  }

  const gogDbPath = options.gogDbPath || path.join(process.env.ProgramData || 'C:\\ProgramData', 'GOG.com', 'Galaxy', 'storage', 'galaxy-2.0.db')
  if (fs.existsSync(gogDbPath)) {
    await backupSqliteWithSidecars(gogDbPath, rollbackActions)
    let db = null
    try {
      db = new Database(gogDbPath)
      const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name))
      for (const tbl of ['InstalledBaseProducts', 'InstalledProducts']) {
        if (!tables.has(tbl)) continue
        const cols = new Set(db.prepare(`PRAGMA table_info(${tbl})`).all().map((c) => c.name))
        if (!cols.has('installationPath')) continue
        const rows = db.prepare(`SELECT rowid, productId, installationPath FROM ${tbl}`).all()
        const stmt = db.prepare(`UPDATE ${tbl} SET installationPath = ? WHERE rowid = ?`)
        for (const r of rows) {
          const matchesPath = r.installationPath && normalizePathKey(r.installationPath) === normSrc
          const matchesId = gameId && String(r.productId) === gameId
          if (matchesPath || (matchesId && !r.installationPath)) {
            stmt.run(destDir, r.rowid)
          }
        }
      }
    } finally {
      if (db) try { db.close() } catch {}
    }
  }
}

async function patchAmazonMove(game, srcDir, destDir, rollbackActions, options = {}) {
  const normSrc = normalizePathKey(srcDir)
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
  const candidates = options.amazonDbPath
    ? [options.amazonDbPath]
    : [
        path.join(localAppData, 'Amazon Games', 'Data', 'Games', 'Sql', 'GameInstallInfo.sqlite'),
        path.join(localAppData, 'Amazon Games', 'App', 'Data', 'Games', 'Sql', 'GameInstallInfo.sqlite'),
        path.join(process.env.ProgramData || 'C:\\ProgramData', 'Amazon Games', 'Data', 'Games', 'Sql', 'GameInstallInfo.sqlite'),
      ]
  const dbPath = candidates.find((p) => fs.existsSync(p))
  if (!dbPath) return

  await backupSqliteWithSidecars(dbPath, rollbackActions)
  let db = null
  try {
    db = new Database(dbPath)
    const rows = db.prepare('SELECT rowid, Id, InstallDirectory FROM DbSet WHERE Installed = 1').all()
    const stmt = db.prepare('UPDATE DbSet SET InstallDirectory = ? WHERE rowid = ?')
    for (const r of rows) {
      if ((r.InstallDirectory && normalizePathKey(r.InstallDirectory) === normSrc) || (game.platformGameId && String(r.Id) === String(game.platformGameId))) {
        stmt.run(destDir, r.rowid)
      }
    }
  } finally {
    if (db) try { db.close() } catch {}
  }
}

async function patchItchMove(game, srcDir, destDir, rollbackActions, options = {}) {
  const normSrc = normalizePathKey(srcDir)
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming')
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
  const candidates = options.itchDbPath
    ? [options.itchDbPath]
    : [path.join(appData, 'itch', 'db', 'butler.db'), path.join(localAppData, 'itch', 'db', 'butler.db')]
  const dbPath = candidates.find((p) => fs.existsSync(p))
  if (!dbPath) return

  await backupSqliteWithSidecars(dbPath, rollbackActions)
  let db = null
  try {
    db = new Database(dbPath)
    const cols = new Set(db.prepare('PRAGMA table_info(caves)').all().map((c) => c.name))
    const rows = db.prepare('SELECT rowid, * FROM caves').all()
    for (const r of rows) {
      let verdictObj = null
      try {
        verdictObj = typeof r.verdict === 'string' ? JSON.parse(r.verdict) : null
      } catch {}
      const baseMatch = verdictObj?.basePath && normalizePathKey(verdictObj.basePath) === normSrc
      const colMatch = (r.path && normalizePathKey(r.path) === normSrc) || (r.install_folder && normalizePathKey(r.install_folder) === normSrc)
      if (!baseMatch && !colMatch) continue

      if (verdictObj) {
        if (verdictObj.basePath) verdictObj.basePath = replacePathPrefix(verdictObj.basePath, srcDir, destDir)
        if (Array.isArray(verdictObj.candidates)) {
          verdictObj.candidates = verdictObj.candidates.map((c) => (
            c?.path && path.isAbsolute(c.path) ? { ...c, path: replacePathPrefix(c.path, srcDir, destDir) } : c
          ))
        }
        if (cols.has('verdict')) {
          db.prepare('UPDATE caves SET verdict = ? WHERE rowid = ?').run(JSON.stringify(verdictObj), r.rowid)
        }
      }
      if (cols.has('path') && r.path) {
        db.prepare('UPDATE caves SET path = ? WHERE rowid = ?').run(replacePathPrefix(r.path, srcDir, destDir), r.rowid)
      }
      if (cols.has('install_folder') && r.install_folder) {
        db.prepare('UPDATE caves SET install_folder = ? WHERE rowid = ?').run(replacePathPrefix(r.install_folder, srcDir, destDir), r.rowid)
      }
    }
  } finally {
    if (db) try { db.close() } catch {}
  }
}

async function patchRiotMove(game, srcDir, destDir, rollbackActions, options = {}) {
  const normSrc = normalizePathKey(srcDir)
  const metaRoot = options.riotMetadataDir || path.join(process.env.ProgramData || 'C:\\ProgramData', 'Riot Games', 'Metadata')
  if (!fs.existsSync(metaRoot)) return

  const productDirs = await fsp.readdir(metaRoot, { withFileTypes: true })
  for (const dir of productDirs) {
    if (!dir.isDirectory()) continue
    const folder = path.join(metaRoot, dir.name)
    const files = await fsp.readdir(folder)
    for (const file of files) {
      if (!file.endsWith('.product_settings.yaml')) continue
      const fullPath = path.join(folder, file)
      const content = await fsp.readFile(fullPath, 'utf8')
      if (!content.toLowerCase().includes(normSrc)) continue
      await backupFileForRollback(fullPath, rollbackActions)
      const updated = content
        .replace(/(product_install_full_path\s*:\s*["']?)([^"'\r\n]+)(["']?)/gi, (_, a, val, c) => `${a}${replacePathPrefix(val.trim(), srcDir, destDir)}${c}`)
        .replace(/(product_install_root\s*:\s*["']?)([^"'\r\n]+)(["']?)/gi, (_, a, val, c) => `${a}${replacePathPrefix(val.trim(), srcDir, destDir)}${c}`)
      await fsp.writeFile(fullPath, updated, 'utf8')
    }
  }
}

async function patchRegistryStoreMove(game, srcDir, destDir, rollbackActions, options = {}) {
  if (options.skipRegistry) return
  const normSrc = normalizePathKey(srcDir)
  const patches = []

  // Update matching Uninstall registry keys
  const uninstallEntries = getUninstallRegistryEntries()
  for (const item of uninstallEntries) {
    if (item.InstallLocation && normalizePathKey(item.InstallLocation) === normSrc) {
      patches.push({ key: item.key, valueName: 'InstallLocation', newValue: destDir })
    }
    if (item.DisplayIcon && item.DisplayIcon.toLowerCase().includes(normSrc)) {
      patches.push({ key: item.key, valueName: 'DisplayIcon', newValue: replacePathPrefix(item.DisplayIcon, srcDir, destDir) })
    }
  }

  // Store-specific registry roots
  const storeRoots = {
    ubisoft: ['HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs'],
    ea: ['HKEY_LOCAL_MACHINE\\SOFTWARE\\EA Games', 'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\EA Games'],
    hoyo: ['HKEY_CURRENT_USER\\Software\\Cognosphere\\HYP', 'HKEY_CURRENT_USER\\Software\\miHoYo\\HYP'],
    rockstar: ['HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Rockstar Games', 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Rockstar Games'],
  }[game.storeKey] || []

  for (const root of storeRoots) {
    for (const entry of queryRegistryTree(root)) {
      for (const field of ['InstallDir', 'Install Dir', 'GameInstallPath', 'InstallPath', 'InstallFolder']) {
        if (entry[field] && normalizePathKey(entry[field]) === normSrc) {
          patches.push({ key: entry.key, valueName: field, newValue: destDir })
        }
      }
    }
  }

  await applyRegistryPatches(patches, rollbackActions, options)
}

async function moveXboxPackageAsync(game, targetDrive, onProgress, options = {}) {
  const drive = String(targetDrive || '').trim().toUpperCase().replace(/[\\/]+$/, '')
  if (typeof options.xboxMover === 'function') {
    return options.xboxMover(game, drive)
  }
  const folderName = path.basename(game.installPath)
  const psScript = `
    $pkg = Get-AppxPackage | Where-Object {
      ($_.InstallLocation -and $_.InstallLocation -like '*${folderName.replace(/'/g, "''")}*') -or
      ($_.PackageFamilyName -eq '${String(game.platformGameId || '').replace(/'/g, "''")}')
    } | Select-Object -First 1
    if (-not $pkg) { throw 'Xbox package not found in Windows AppX registry.' }
    $vol = Get-AppxVolume | Where-Object { $_.MountPoint -like '${drive}*' } | Select-Object -First 1
    if (-not $vol) { throw 'Target drive is not configured as a Windows Xbox app volume yet. Open Xbox App -> Settings -> General to enable this drive.' }
    Move-AppxPackage -Package $pkg.PackageFullName -Volume $vol
    $updated = Get-AppxPackage -Name $pkg.Name | Select-Object -First 1
    Write-Output $updated.InstallLocation
  `
  if (onProgress) {
    onProgress({ phase: 'copying', gameId: game.id, title: game.title, percent: 45 })
  }
  const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 180000,
  })
  const newLoc = String(stdout || '').trim().split(/\r?\n/).pop()?.trim()
  return newLoc && fs.existsSync(newLoc) ? newLoc : suggestDestinationPath(game, drive)
}

function updateLogpileDatabaseAfterMove(db, game, srcDir, destDir) {
  if (!db) return
  const driveLetter = getDriveLetter(destDir)
  const portableDest = toPortablePath(destDir)
  const newExe = game.executablePath ? toPortablePath(replacePathPrefix(game.executablePath, srcDir, destDir)) : null
  const normSrc = normalizePathKey(srcDir)

  const tx = db.transaction(() => {
    const gameRow = db.prepare('SELECT install_path FROM games WHERE id = ?').get(String(game.id))
    const resolvedGamePath = gameRow?.install_path ? resolvePortablePath(gameRow.install_path) : null
    if (!resolvedGamePath || normalizePathKey(resolvedGamePath) === normSrc) {
      db.prepare(`
        UPDATE games
        SET install_path = ?, drive_letter = ?, executable_path = COALESCE(?, executable_path), updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(portableDest, driveLetter, newExe, String(game.id))
    }

    const installedSources = db.prepare('SELECT id, platform, platform_game_id, install_path, executable_path FROM game_sources WHERE game_id = ? AND is_installed = 1').all(String(game.id))
    const updateSourceStmt = db.prepare('UPDATE game_sources SET install_path = ?, executable_path = COALESCE(?, executable_path) WHERE id = ?')
    for (const src of installedSources) {
      const resolvedSourcePath = src.install_path ? resolvePortablePath(src.install_path) : null
      const pathMatches = resolvedSourcePath && normalizePathKey(resolvedSourcePath) === normSrc
      const storeMatches = (!resolvedSourcePath) && game.platformGameId && String(src.platform_game_id || '') === String(game.platformGameId)
      if (pathMatches || storeMatches) {
        const nextSourceExe = src.executable_path
          ? toPortablePath(replacePathPrefix(resolvePortablePath(src.executable_path) || src.executable_path, srcDir, destDir))
          : newExe
        updateSourceStmt.run(portableDest, nextSourceExe, src.id)
      }
    }

    try {
      db.prepare(`
        INSERT INTO activity_log (event_type, game_id, timestamp, details)
        VALUES ('game_moved', ?, ?, ?)
      `).run(String(game.id), Date.now(), JSON.stringify({ title: game.title, from: srcDir, to: destDir, store: game.storeLabel }))
    } catch {}
  })
  tx()
}

function fetchGameMoveTarget(db, gameId) {
  const row = db.prepare(`
    SELECT g.*, gs.platform AS source_platform, gs.source_name, gs.platform_game_id, gs.id_source, gs.launch_uri
    FROM games g
    LEFT JOIN game_sources gs ON gs.game_id = g.id AND gs.is_installed = 1
    WHERE g.id = ?
  `).get(String(gameId))
  if (!row) throw new Error('Game not found in library.')
  const installPath = resolvePortablePath(row.install_path)
  if (!row.is_installed || !installPath) throw new Error(`"${row.canonical_title}" is not currently installed.`)
  const storeKey = normalizeStoreKey(row.store_name || row.source_name, row.source_platform, row.id_source, row.launch_uri)
  return {
    id: String(row.id),
    title: String(row.canonical_title || 'Game'),
    storeKey,
    storeLabel: (STOREFRONT_DISPLAY[storeKey] || STOREFRONT_DISPLAY.custom).label,
    platformGameId: row.platform_game_id ? String(row.platform_game_id) : null,
    installPath,
    executablePath: resolvePortablePath(row.executable_path) || null,
    sizeBytes: Number(row.install_size_bytes || 0),
  }
}

/**
 * Safely moves one installed game to a target drive/folder using a transactional
 * copy -> verify -> patch storefront metadata -> update Logpile DB -> delete source workflow.
 */
async function moveSingleGame(db, payload = {}, options = {}) {
  const { gameId, targetDrive, targetParentDir, onProgress } = payload
  const game = fetchGameMoveTarget(db, gameId)
  const srcDir = path.normalize(game.installPath)

  if (!fs.existsSync(srcDir)) {
    throw new Error(`Source folder not found on disk: ${srcDir}`)
  }
  if (!isSafeFolderDeletionTarget(srcDir)) {
    throw new Error(`Protected or unsafe system folder cannot be moved: ${srcDir}`)
  }
  if (/riot\s*vanguard/i.test(game.title) || normalizePathKey(srcDir).includes('riot vanguard')) {
    throw new Error('Riot Vanguard anti-cheat must remain on C:\\ and cannot be moved.')
  }

  // Enforce consent-first launcher shutdown check
  const launcherStatus = await checkLaunchersStatus([game.storeKey], options)
  if (!launcherStatus.allClosed) {
    const names = launcherStatus.runningLaunchers.map((l) => l.launcherName).join(', ')
    throw new Error(`${names} is still running. Close it before moving "${game.title}".`)
  }

  const driveNorm = String(targetDrive || '').trim().toUpperCase().replace(/[\\/]+$/, '')
  if (!/^[A-Z]:$/.test(driveNorm)) {
    throw new Error(`Invalid target drive: ${targetDrive}`)
  }
  if (getDriveLetter(srcDir)?.toUpperCase() === driveNorm && !targetParentDir) {
    throw new Error(`"${game.title}" is already installed on ${driveNorm}.`)
  }

  // Xbox / Microsoft Store uses Windows AppX Move instead of raw folder copy
  if (game.storeKey === 'xbox') {
    const newXboxPath = await moveXboxPackageAsync(game, driveNorm, onProgress, options)
    updateLogpileDatabaseAfterMove(db, game, srcDir, newXboxPath)
    if (onProgress) {
      onProgress({ phase: 'complete', gameId: game.id, title: game.title, percent: 100 })
    }
    return { success: true, gameId: game.id, title: game.title, from: srcDir, to: newXboxPath, strategy: 'windows-appx' }
  }

  const destDir = path.normalize(suggestDestinationPath(game, driveNorm, { targetParentDir }))
  if (normalizePathKey(destDir) === normalizePathKey(srcDir)) {
    throw new Error('Destination folder is the same as the current folder.')
  }
  if (normalizePathKey(destDir).startsWith(normalizePathKey(srcDir) + path.sep)) {
    throw new Error('Destination folder cannot be inside the source folder.')
  }
  if (fs.existsSync(destDir)) {
    const existing = await fsp.readdir(destDir)
    if (existing.length > 0) {
      throw new Error(`Destination folder already exists and is not empty: ${destDir}`)
    }
  }

  // Check free space on destination drive (measuring folder on disk if DB size is 0)
  if (!options.skipSpaceCheck) {
    let freeBytes = 0
    if (typeof options.freeBytesOverride === 'number') {
      freeBytes = options.freeBytesOverride
    } else {
      try {
        const stats = fs.statfsSync(`${driveNorm}\\`)
        freeBytes = Number(stats.bavail || 0) * Number(stats.bsize || 0)
      } catch (err) {
        throw new Error(`Destination drive ${driveNorm} is not accessible or offline (${err?.message || 'disk unavailable'}).`)
      }
    }
    const requiredGameBytes = game.sizeBytes > 0 ? game.sizeBytes : await measureDirectoryBytesAsync(srcDir)
    const bufferBytes = 256 * 1024 * 1024
    if (freeBytes < (requiredGameBytes + bufferBytes)) {
      throw new Error(`Not enough free space on ${driveNorm} (need ${((requiredGameBytes + bufferBytes) / (1024 ** 3)).toFixed(1)} GB including safety buffer).`)
    }
  }

  const rollbackActions = []
  let destCreated = false
  let postMoveCleanup = null

  try {
    await copyAndVerifyDirectory(srcDir, destDir, onProgress, game)
    destCreated = true

    if (onProgress) {
      onProgress({ phase: 'updating', gameId: game.id, title: game.title, percent: 90 })
    }

    if (game.storeKey === 'steam') {
      const res = await patchSteamMove(game, srcDir, destDir, rollbackActions, options)
      postMoveCleanup = res?.postMoveCleanup
    } else if (game.storeKey === 'epic') {
      await patchEpicMove(game, srcDir, destDir, rollbackActions, options)
    } else if (game.storeKey === 'gog') {
      await patchGogMove(game, srcDir, destDir, rollbackActions, options)
    } else if (game.storeKey === 'amazon') {
      await patchAmazonMove(game, srcDir, destDir, rollbackActions, options)
    } else if (game.storeKey === 'itch') {
      await patchItchMove(game, srcDir, destDir, rollbackActions, options)
    } else if (game.storeKey === 'riot') {
      await patchRiotMove(game, srcDir, destDir, rollbackActions, options)
      await patchRegistryStoreMove(game, srcDir, destDir, rollbackActions, options)
    } else if (game.storeKey === 'battlenet') {
      // Stage old folder aside, create NTFS junction at old path, then remove staged backup
      const tempOld = `${srcDir}.__logpile_moving_${Date.now()}`
      await fsp.rename(srcDir, tempOld)
      rollbackActions.push(async () => {
        try {
          if (fs.existsSync(srcDir)) await fsp.rm(srcDir, { recursive: true, force: true })
        } catch {}
        try {
          if (fs.existsSync(tempOld)) await fsp.rename(tempOld, srcDir)
        } catch {}
      })
      if (typeof options.junctionCreator === 'function') {
        await options.junctionCreator(srcDir, destDir)
      } else {
        await execFileAsync('cmd.exe', ['/c', 'mklink', '/J', srcDir, destDir], { windowsHide: true, timeout: 8000 })
      }
      postMoveCleanup = async () => {
        if (fs.existsSync(tempOld)) await fsp.rm(tempOld, { recursive: true, force: true })
      }
    } else {
      await patchRegistryStoreMove(game, srcDir, destDir, rollbackActions, options)
    }

    if (game.storeKey !== 'battlenet' && fs.existsSync(srcDir)) {
      // Atomically stage old folder aside before touching Logpile DB so locked files never leave DB pointing at a rolled-back dest
      const tempOld = `${srcDir}.__logpile_moving_${Date.now()}`
      await fsp.rename(srcDir, tempOld)
      rollbackActions.push(async () => {
        try {
          if (!fs.existsSync(srcDir) && fs.existsSync(tempOld)) {
            await fsp.rename(tempOld, srcDir)
          }
        } catch {}
      })
      const prevPostCleanup = postMoveCleanup
      postMoveCleanup = async () => {
        if (prevPostCleanup) await prevPostCleanup()
        if (fs.existsSync(tempOld)) {
          await fsp.rm(tempOld, { recursive: true, force: true })
        }
      }
    }

    updateLogpileDatabaseAfterMove(db, game, srcDir, destDir)

    if (onProgress) {
      onProgress({ phase: 'cleaning', gameId: game.id, title: game.title, percent: 96 })
    }

    if (postMoveCleanup) await postMoveCleanup()

    if (onProgress) {
      onProgress({ phase: 'complete', gameId: game.id, title: game.title, percent: 100 })
    }

    return {
      success: true,
      gameId: game.id,
      title: game.title,
      storeKey: game.storeKey,
      from: srcDir,
      to: destDir,
      strategy: game.storeKey === 'battlenet' ? 'junction' : 'native',
    }
  } catch (err) {
    // Roll back metadata mutations in reverse order, then clean partial destination copy
    for (let i = rollbackActions.length - 1; i >= 0; i--) {
      try { await rollbackActions[i]() } catch {}
    }
    if (destCreated && fs.existsSync(destDir) && fs.existsSync(srcDir)) {
      try { await fsp.rm(destDir, { recursive: true, force: true }) } catch {}
    }
    throw err
  }
}

async function moveGamesBatch(db, payload = {}, options = {}) {
  const { gameIds = [], targetDrive, targetParentDir, onProgress } = payload
  if (!Array.isArray(gameIds) || gameIds.length === 0) {
    throw new Error('Select at least one game to move.')
  }

  const results = []
  for (let i = 0; i < gameIds.length; i++) {
    const gameId = gameIds[i]
    try {
      const res = await moveSingleGame(db, {
        gameId,
        targetDrive,
        targetParentDir,
        onProgress: (prog) => {
          if (onProgress) {
            onProgress({
              ...prog,
              batchIndex: i + 1,
              batchTotal: gameIds.length,
            })
          }
        },
      }, options)
      results.push(res)
    } catch (err) {
      results.push({ success: false, gameId: String(gameId), error: err?.message || 'Move failed.' })
    }
  }

  return {
    success: results.every((r) => r.success),
    movedCount: results.filter((r) => r.success).length,
    failedCount: results.filter((r) => !r.success).length,
    results,
  }
}

module.exports = {
  LAUNCHER_PROCESS_DEFS,
  checkLaunchersStatus,
  closeLaunchers,
  suggestDestinationPath,
  moveSingleGame,
  moveGamesBatch,
}
