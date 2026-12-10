const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { shell } = require('electron')
const { getUninstallRegistryEntries, fileExistsAsync } = require('./scanners/scannerUtils.cjs')
const { reconcileSingleGame, archiveGameSaveBackups } = require('./reconcileService.cjs')
const { resolvePortablePath } = require('../../../electron/pathUtils.cjs')

const UNSAFE_DELETE_SEGMENTS = new Set([
  'windows', 'system32', 'syswow64', 'program files', 'program files (x86)', 'programw6432',
  'programdata', 'users', 'documents', 'desktop', 'downloads', 'appdata', 'local', 'roaming',
  'games', 'my games', 'pc games', 'steam', 'steamlibrary', 'steamapps', 'common',
  'epic games', 'gog games', 'ea games', 'ubisoft game launcher', 'amazon games', 'riot games',
  'xboxgames', 'modifiablewindowsapps', 'windowsapps', 'logpile', 'logpile_data',
])

const PROTECTED_USER_SUBFOLDERS = new Set([
  'documents', 'desktop', 'downloads', 'appdata', 'pictures', 'videos', 'music', 'saved games',
])

function isSafeFolderDeletionTarget(rawPath) {
  const resolved = resolvePortablePath(rawPath)
  const isWinPath = typeof resolved === 'string' && /^[a-zA-Z]:[\\/]/.test(resolved)
  const pMod = isWinPath ? path.win32 : path
  if (!resolved || !pMod.isAbsolute(resolved)) return false
  const normalized = pMod.normalize(resolved).replace(/[\\/]+$/, '')
  const parsed = pMod.parse(normalized)
  // Never allow drive root (e.g. C:\, F:\, /)
  if (!normalized || normalized.toLowerCase() === parsed.root.replace(/[\\/]+$/, '').toLowerCase()) return false
  const rel = normalized.slice(parsed.root.length)
  const parts = rel.split(/[\\/]+/).filter(Boolean)
  // Require at least 1 subfolder under root and block protected system, user, and shared store parent dirs
  if (parts.length === 0) return false
  const firstLower = parts[0].toLowerCase()
  const lastLower = parts[parts.length - 1].toLowerCase()
  if (UNSAFE_DELETE_SEGMENTS.has(lastLower)) return false
  if (parts.length === 1 && UNSAFE_DELETE_SEGMENTS.has(firstLower)) return false
  if (firstLower === 'users' && parts.length <= 2) return false
  if (firstLower === 'users' && parts.length === 3 && PROTECTED_USER_SUBFOLDERS.has(lastLower)) return false
  if (firstLower === 'programdata' && parts.length <= 2) return false
  const lowerFull = normalized.replace(/\//g, '\\').toLowerCase()
  if (
    lowerFull.includes('\\windows\\') ||
    lowerFull.endsWith('\\steamapps\\common') ||
    lowerFull.endsWith('\\ubisoft game launcher\\games') ||
    lowerFull.endsWith('\\amazon games\\library') ||
    lowerFull.endsWith('\\itch\\apps')
  ) {
    return false
  }
  return true
}

function parseUninstallCommand(rawCmd) {
  if (!rawCmd || typeof rawCmd !== 'string') return null
  const trimmed = rawCmd.trim()
  if (!trimmed) return null
  let exe = null
  let args = ''
  if (trimmed.startsWith('"')) {
    const endQuote = trimmed.indexOf('"', 1)
    if (endQuote > 1) {
      exe = trimmed.slice(1, endQuote)
      args = trimmed.slice(endQuote + 1).trim()
    }
  } else {
    const exeIdx = trimmed.toLowerCase().indexOf('.exe')
    if (exeIdx !== -1) {
      exe = trimmed.slice(0, exeIdx + 4)
      args = trimmed.slice(exeIdx + 4).trim()
    }
  }
  if (!exe || !fs.existsSync(exe)) return null
  return { exe, args }
}

function findNativeUninstaller(game, sources = []) {
  // 1. Check Windows Uninstall registry entries by key tail or InstallLocation
  const entries = getUninstallRegistryEntries()
  const gameInstallNorm = game.install_path ? path.normalize(resolvePortablePath(game.install_path) || '').toLowerCase() : null
  const sourceKeys = new Set(sources.map((s) => String(s.platform_game_id || '').toLowerCase()).filter(Boolean))

  for (const item of entries) {
    const keyTail = String(item.key || '').split('\\').pop()?.toLowerCase()
    const locNorm = item.InstallLocation ? path.normalize(item.InstallLocation).toLowerCase() : null
    const matchesKey = keyTail && sourceKeys.has(keyTail)
    const matchesLoc = gameInstallNorm && locNorm && locNorm === gameInstallNorm
    if (matchesKey || matchesLoc) {
      const parsed = parseUninstallCommand(item.UninstallString)
      if (parsed) return { ...parsed, source: 'registry' }
    }
  }

  // 2. Fallback: look for common uninstaller executables inside install_path
  const resolvedDir = resolvePortablePath(game.install_path)
  if (resolvedDir && fs.existsSync(resolvedDir)) {
    for (const candidate of ['unins000.exe', 'unins001.exe', 'uninst.exe', 'Uninstall.exe']) {
      const full = path.join(resolvedDir, candidate)
      if (fs.existsSync(full)) {
        return { exe: full, args: '', source: 'folder' }
      }
    }
  }

  return null
}

function getGameUninstallInfo(db, gameId) {
  if (!db || !gameId) throw new Error('Invalid game selection.')
  const game = db.prepare('SELECT id, canonical_title, store_name, install_path, executable_path, install_size_bytes, is_installed FROM games WHERE id = ?').get(String(gameId))
  if (!game) throw new Error('Game not found.')

  const sources = db.prepare('SELECT * FROM game_sources WHERE game_id = ?').all(String(gameId))
  const installedSources = sources.filter((s) => s.is_installed)
  const primarySource = installedSources[0] || sources[0] || null

  const steamSource = installedSources.find((s) => s.platform === 'steam' && /^\d+$/.test(String(s.platform_game_id || '')))
  const nativeUninstaller = findNativeUninstaller(game, sources)
  const resolvedInstallPath = resolvePortablePath(game.install_path)
  const installPathExists = Boolean(resolvedInstallPath && fs.existsSync(resolvedInstallPath))
  const canDeleteFolder = Boolean(installPathExists && isSafeFolderDeletionTarget(resolvedInstallPath))

  let saveBackupsCount = 0
  try {
    saveBackupsCount = db.prepare('SELECT COUNT(*) AS cnt FROM save_backups WHERE game_id = ?').get(String(gameId))?.cnt || 0
  } catch {
    saveBackupsCount = 0
  }

  const isStandaloneOnly = sources.length === 0 || sources.every((s) =>
    s.platform === 'custom' &&
    (!s.id_source || ['repack-registry:uninstall-key', 'custom-folder:path', 'title-fallback', 'standalone-clients-registry:uninstall-key'].includes(s.id_source))
  )

  return {
    gameId: game.id,
    title: game.canonical_title,
    storeName: game.store_name || primarySource?.source_name || 'Standalone',
    installPath: resolvedInstallPath || null,
    installPathExists,
    installSizeBytes: Number(game.install_size_bytes || 0),
    isInstalled: Boolean(game.is_installed),
    steamAppId: steamSource ? String(steamSource.platform_game_id) : null,
    hasNativeUninstaller: Boolean(nativeUninstaller),
    nativeUninstallerPath: nativeUninstaller?.exe || null,
    canDeleteFolder,
    saveBackupsCount,
    isStandaloneOnly,
  }
}

function launchElevatedWindowsProcess(exePath, argsString = '') {
  return new Promise((resolve, reject) => {
    const escapedExe = String(exePath).replace(/'/g, "''")
    const escapedArgs = String(argsString || '').replace(/'/g, "''")
    const psCmd = escapedArgs
      ? `Start-Process -FilePath '${escapedExe}' -ArgumentList '${escapedArgs}' -Verb RunAs -Wait`
      : `Start-Process -FilePath '${escapedExe}' -Verb RunAs -Wait`
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psCmd], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stderr = ''
    child.stderr?.on('data', (d) => { stderr += d.toString() })
    child.on('error', (err) => reject(err))
    child.on('close', (code) => {
      if (code === 0) resolve(true)
      else reject(new Error(stderr.trim() || `Process exited with code ${code}`))
    })
  })
}

async function executeGameUninstall(db, { gameId, mode, keepSaveBackups = true, userDataPath = null, onReconciled = null } = {}) {
  const info = getGameUninstallInfo(db, gameId)
  const game = db.prepare('SELECT id, canonical_title, install_path, executable_path FROM games WHERE id = ?').get(String(gameId))
  const sources = db.prepare('SELECT * FROM game_sources WHERE game_id = ?').all(String(gameId))

  if (mode === 'steam' && info.steamAppId) {
    await shell.openExternal(`steam://uninstall/${info.steamAppId}`)
    return { started: true, method: 'steam-uri', message: 'Opened Steam uninstall prompt.' }
  }

  if (mode === 'native') {
    const uninstaller = findNativeUninstaller(game, sources)
    if (!uninstaller) {
      throw new Error('Native uninstaller could not be found.')
    }
    try {
      await launchElevatedWindowsProcess(uninstaller.exe, uninstaller.args)
    } catch (err) {
      const msg = String(err?.message || '').toLowerCase()
      if (msg.includes('canceled') || msg.includes('cancelled') || msg.includes('denied') || msg.includes('elevation')) {
        throw new Error('Administrator access was cancelled or denied. The uninstaller could not start.')
      }
      throw new Error(`Could not launch uninstaller: ${err?.message || 'Unknown error'}`)
    }

    // Watch briefly for the install path to disappear so Logpile auto-reconciles this game
    const watchPath = resolvePortablePath(game.install_path)
    if (watchPath) {
      let checks = 0
      const timer = setInterval(async () => {
        checks += 1
        const stillThere = await fileExistsAsync(watchPath)
        if (!stillThere || checks >= 90) {
          clearInterval(timer)
          if (!stillThere) {
            try {
              await reconcileSingleGame(db, gameId, { userDataPath, keepSaveBackups })
              if (typeof onReconciled === 'function') onReconciled()
            } catch {}
          }
        }
      }, 2000)
      timer.unref?.()
    }

    return { started: true, method: 'native-uninstaller', message: 'Launched game uninstaller. Library will update automatically when finished.' }
  }

  if (mode === 'delete-folder') {
    if (!info.canDeleteFolder || !info.installPath) {
      throw new Error('This folder cannot be safely auto-deleted. Please open the folder and remove it manually.')
    }
    if (keepSaveBackups && userDataPath) {
      archiveGameSaveBackups(db, gameId, info.title, userDataPath)
    }
    try {
      await fs.promises.rm(info.installPath, { recursive: true, force: true })
    } catch (rmErr) {
      const code = rmErr?.code || ''
      if (code === 'EPERM' || code === 'EBUSY' || code === 'EACCES') {
        throw new Error(`Could not delete ${info.installPath} because some files are locked or need administrator access. Close any running game/launcher and try again.`)
      }
      throw rmErr
    }
    const res = await reconcileSingleGame(db, gameId, {
      userDataPath,
      keepSaveBackups: false, // already archived above if keepSaveBackups was true
      forceRemoveStandalone: true,
    })
    if (typeof onReconciled === 'function') onReconciled()
    return { started: true, method: 'delete-folder', reconciled: res, message: `Deleted ${info.title} from disk and updated library.` }
  }

  if (mode === 'remove-entry') {
    if (keepSaveBackups && userDataPath) {
      archiveGameSaveBackups(db, gameId, info.title, userDataPath)
    }
    const res = await reconcileSingleGame(db, gameId, {
      userDataPath,
      keepSaveBackups: false,
      forceRemoveStandalone: true,
    })
    if (typeof onReconciled === 'function') onReconciled()
    return { started: true, method: 'remove-entry', reconciled: res, message: `Removed ${info.title} from installed library.` }
  }

  await shell.openExternal('ms-settings:appsfeatures')
  return { started: true, method: 'windows-apps', message: 'Opened Windows Installed Apps. Rescan after uninstalling.' }
}

module.exports = {
  isSafeFolderDeletionTarget,
  getGameUninstallInfo,
  executeGameUninstall,
  launchElevatedWindowsProcess,
}
