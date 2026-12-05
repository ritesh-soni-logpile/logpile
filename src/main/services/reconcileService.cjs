const fs = require('node:fs')
const path = require('node:path')
const { fileExistsAsync, getDriveLetter, isDriveMountedAsync } = require('./scanners/scannerUtils.cjs')
const { resolvePortablePath } = require('../../../electron/pathUtils.cjs')

/**
 * Maps each scanner source name (from scanService.cjs) to the id_source values
 * it produces in game_sources and whether uninstalled titles should be demoted
 * ('storefront' -> Ready to Install) or removed ('standalone' -> delete if no other sources).
 */
const SCANNER_SOURCE_CONFIG = {
  gog: { idSources: ['gog-registry:game-key'], mode: 'storefront' },
  amazon: { idSources: ['amazon-sqlite:product-id'], mode: 'storefront' },
  ubisoft: { idSources: ['ubisoft-registry:uninstall-key'], mode: 'storefront' },
  ea: { idSources: ['ea-registry:uninstall-key'], mode: 'storefront' },
  xbox: { idSources: ['xbox:gaming-root', 'xbox:appx-package'], mode: 'storefront' },
  itch: { idSources: ['itch-butler:game-id'], mode: 'storefront' },
  battlenet: { idSources: ['battlenet-registry:uninstall-key'], mode: 'storefront' },
  riot: { idSources: ['riot-metadata:product-settings', 'riot-registry:uninstall-key'], mode: 'storefront' },
  rockstar: { idSources: ['rockstar-registry:uninstall-key', 'rockstar-registry:install-folder'], mode: 'storefront' },
  cdprojekt: { idSources: ['cdprojekt-registry:uninstall-key'], mode: 'storefront' },
  netmarble: { idSources: ['netmarble:config', 'netmarble-registry:uninstall-key'], mode: 'storefront' },
  netease: { idSources: ['netease-loadingbay:registry', 'netease-registry:uninstall-key'], mode: 'storefront' },
  legacy: { idSources: ['legacy-appstate:game-id'], mode: 'storefront' },
  hoyo: { idSources: ['hoyo-registry:hyp', 'hoyo-registry:uninstall-key'], mode: 'storefront' },
  humble: { idSources: ['humble-config:machine-name'], mode: 'storefront' },
  wargaming: { idSources: ['wgc-apps:game-info', 'wargaming-registry:uninstall-key'], mode: 'storefront' },
  gaijin: { idSources: ['gaijin-registry:uninstall-key'], mode: 'storefront' },
  nexon: { idSources: ['nexon-registry:uninstall-key'], mode: 'storefront' },
  kuro: { idSources: ['kuro-registry:uninstall-key'], mode: 'storefront' },
  roblox: { idSources: ['roblox-registry:uninstall-key'], mode: 'storefront' },
  'standalone-clients': { idSources: ['standalone-clients-registry:uninstall-key'], mode: 'standalone' },
  repack: { idSources: ['repack-registry:uninstall-key'], mode: 'standalone' },
  'custom-folders': { idSources: ['custom-folder:path'], mode: 'standalone' },
}

const ID_SOURCE_TO_OWNER = new Map()
for (const [scannerName, cfg] of Object.entries(SCANNER_SOURCE_CONFIG)) {
  for (const idSrc of cfg.idSources) {
    ID_SOURCE_TO_OWNER.set(idSrc, { scannerName, mode: cfg.mode })
  }
}

function normalizePathLower(p) {
  if (!p) return null
  try {
    return path.normalize(String(p)).toLowerCase()
  } catch {
    return null
  }
}

function sanitizeFolderName(name) {
  return String(name || 'Game').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Game'
}

/**
 * Copies any save-game ZIP backups for a game into `<userDataPath>/archived_saves/<Game>/`
 * so users never lose save backups when a standalone game is uninstalled/removed.
 */
function archiveGameSaveBackups(db, gameId, gameTitle, userDataPath) {
  if (!db || !gameId || !userDataPath) return { archived: 0, archiveDir: null }
  let backups = []
  try {
    backups = db.prepare('SELECT id, archive_path FROM save_backups WHERE game_id = ?').all(String(gameId))
  } catch {
    backups = []
  }
  if (!backups.length) return { archived: 0, archiveDir: null }

  const archiveRoot = path.join(userDataPath, 'archived_saves')
  const gameArchiveDir = path.join(archiveRoot, sanitizeFolderName(gameTitle))
  let archived = 0

  for (const b of backups) {
    const src = resolvePortablePath(b.archive_path)
    if (!src || !fs.existsSync(src)) continue
    try {
      fs.mkdirSync(gameArchiveDir, { recursive: true })
      const base = path.basename(src)
      let dest = path.join(gameArchiveDir, base)
      if (fs.existsSync(dest)) {
        const ext = path.extname(base)
        const stem = path.basename(base, ext)
        dest = path.join(gameArchiveDir, `${stem}_${Date.now()}${ext}`)
      }
      fs.copyFileSync(src, dest)
      archived += 1
    } catch (err) {
      console.warn('[Reconcile] Could not archive save backup:', err?.message)
    }
  }

  return { archived, archiveDir: archived > 0 ? gameArchiveDir : null }
}

/**
 * Applies the uninstall outcome for a single game_sources row inside a DB transaction:
 * - standalone: deletes the source; if no sources remain, archives save backups (if requested) and deletes the game.
 * - storefront: marks the source is_installed = 0; promotes another installed source if any, else marks games.is_installed = 0.
 */
function applySourceUninstalled(db, { gameId, sourceId, gameTitle, mode, userDataPath, keepSaveBackups = true }) {
  const clearSourceStmt = db.prepare(`
    UPDATE game_sources
    SET is_installed = 0, install_path = NULL, install_size_bytes = 0, executable_path = NULL
    WHERE id = ?
  `)
  const deleteSourceStmt = db.prepare('DELETE FROM game_sources WHERE id = ?')
  const remainingSourcesCountStmt = db.prepare('SELECT COUNT(*) AS cnt FROM game_sources WHERE game_id = ?')
  const otherInstalledStmt = db.prepare(`
    SELECT install_path, install_size_bytes, executable_path, launch_arguments, source_name
    FROM game_sources
    WHERE game_id = ? AND is_installed = 1
    LIMIT 1
  `)
  const promoteStmt = db.prepare(`
    UPDATE games
    SET is_installed = 1,
        install_path = COALESCE(?, install_path),
        install_size_bytes = CASE WHEN ? > 0 THEN ? ELSE install_size_bytes END,
        executable_path = COALESCE(?, executable_path),
        launch_arguments = COALESCE(?, launch_arguments),
        store_name = COALESCE(NULLIF(?, ''), store_name),
        drive_status = 'online',
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `)
  const demoteStmt = db.prepare(`
    UPDATE games
    SET is_installed = 0,
        install_path = NULL,
        install_size_bytes = 0,
        drive_status = 'offline',
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `)
  const deleteGameStmt = db.prepare('DELETE FROM games WHERE id = ?')

  let outcome = 'demoted'

  if (mode === 'standalone') {
    if (sourceId) deleteSourceStmt.run(sourceId)
    const remainingTotal = remainingSourcesCountStmt.get(gameId)?.cnt || 0
    if (remainingTotal === 0) {
      if (keepSaveBackups && userDataPath) {
        archiveGameSaveBackups(db, gameId, gameTitle, userDataPath)
      }
      deleteGameStmt.run(gameId)
      return 'removed'
    }
  } else if (sourceId) {
    clearSourceStmt.run(sourceId)
  }

  const remainingInstalled = otherInstalledStmt.get(gameId)
  if (remainingInstalled) {
    promoteStmt.run(
      remainingInstalled.install_path,
      remainingInstalled.install_size_bytes || 0,
      remainingInstalled.install_size_bytes || 0,
      remainingInstalled.executable_path,
      remainingInstalled.launch_arguments,
      remainingInstalled.source_name,
      gameId
    )
    outcome = 'promoted'
  } else {
    demoteStmt.run(gameId)
    outcome = 'demoted'
  }

  return outcome
}

/**
 * Reconciles all non-Steam/non-Epic installed sources after scanAll() completes.
 * Protects unplugged drives via isDriveMountedAsync().
 */
async function reconcileAllScanners(db, { scannerResults = [], userDataPath = null, checkManualCustom = true } = {}) {
  if (!db || typeof db.prepare !== 'function') return { demoted: 0, removed: 0, promoted: 0 }

  const succeededScanners = new Set()
  const activeKeys = new Set()
  const activeInstallPaths = new Set()

  for (const res of scannerResults) {
    if (!res || res.error) continue
    if (res.source) succeededScanners.add(res.source)
    for (const rec of res.records || []) {
      if (!rec || !rec.isInstalled) continue
      const idSrc = String(rec.idSource || '').trim()
      const pGameId = String(rec.platformGameId || rec.canonicalTitle || '').trim()
      if (idSrc && pGameId) {
        activeKeys.add(`${idSrc}::${pGameId.toLowerCase()}`)
      }
      const normPath = normalizePathLower(rec.installPath)
      if (normPath) activeInstallPaths.add(normPath)
    }
  }

  const installedRows = db.prepare(`
    SELECT
      g.id AS game_id,
      g.canonical_title,
      g.install_path AS game_install_path,
      g.executable_path AS game_exe_path,
      g.drive_letter,
      s.id AS source_id,
      s.platform,
      s.platform_game_id,
      s.id_source,
      s.install_path AS source_install_path,
      s.executable_path AS source_exe_path
    FROM games g
    JOIN game_sources s ON s.game_id = g.id
    WHERE (g.is_installed = 1 OR s.is_installed = 1)
      AND s.platform NOT IN ('steam', 'epic')
  `).all()

  const actions = []

  for (const row of installedRows) {
    const rawPath = row.source_install_path || row.game_install_path || row.source_exe_path || row.game_exe_path
    const resolvedPath = resolvePortablePath(rawPath)
    const drive = getDriveLetter(resolvedPath || row.drive_letter)
    if (drive && !(await isDriveMountedAsync(drive))) {
      continue
    }

    const idSource = String(row.id_source || '').trim()
    const owner = ID_SOURCE_TO_OWNER.get(idSource)

    // 1. Custom-folder or manual Add Custom Game: verify directly on disk since customFolderScanner skips existing paths
    if (idSource === 'custom-folder:path' || (checkManualCustom && row.platform === 'custom' && idSource === 'title-fallback')) {
      const exeResolved = resolvePortablePath(row.source_exe_path || row.game_exe_path)
      const dirResolved = resolvePortablePath(row.source_install_path || row.game_install_path)
      const exeExists = exeResolved ? await fileExistsAsync(exeResolved) : false
      const dirExists = dirResolved ? await fileExistsAsync(dirResolved) : false
      if ((exeResolved || dirResolved) && !exeExists && !dirExists) {
        actions.push({
          gameId: row.game_id,
          sourceId: row.source_id,
          gameTitle: row.canonical_title,
          mode: 'standalone',
        })
      }
      continue
    }

    if (!owner) continue
    if (!succeededScanners.has(owner.scannerName)) continue

    const pGameId = String(row.platform_game_id || '').trim().toLowerCase()
    const keyMatch = pGameId ? activeKeys.has(`${idSource}::${pGameId}`) : false
    const normResolved = normalizePathLower(resolvedPath)
    const pathMatch = normResolved ? activeInstallPaths.has(normResolved) : false

    if (!keyMatch && !pathMatch) {
      actions.push({
        gameId: row.game_id,
        sourceId: row.source_id,
        gameTitle: row.canonical_title,
        mode: owner.mode,
      })
    }
  }

  let demoted = 0
  let removed = 0
  let promoted = 0

  if (actions.length > 0) {
    const tx = db.transaction(() => {
      for (const act of actions) {
        const res = applySourceUninstalled(db, {
          ...act,
          userDataPath,
          keepSaveBackups: true,
        })
        if (res === 'removed') removed += 1
        else if (res === 'promoted') promoted += 1
        else demoted += 1
      }
    })
    tx()
  }

  return { demoted, removed, promoted }
}

/**
 * Reconciles a single game on demand (used right after an in-app uninstall finishes).
 */
async function reconcileSingleGame(db, gameId, { userDataPath = null, keepSaveBackups = true, forceRemoveStandalone = false } = {}) {
  if (!db || !gameId) return { updated: false }
  const game = db.prepare('SELECT id, canonical_title, install_path, executable_path, drive_letter FROM games WHERE id = ?').get(String(gameId))
  if (!game) return { updated: false, removed: true }

  const sources = db.prepare('SELECT * FROM game_sources WHERE game_id = ?').all(String(gameId))
  const results = { demoted: 0, removed: 0, promoted: 0 }

  for (const src of sources) {
    if (!src.is_installed && !forceRemoveStandalone) continue
    const rawPath = src.install_path || src.executable_path || (sources.length <= 1 ? (game.install_path || game.executable_path) : null)
    const resolved = resolvePortablePath(rawPath)
    const drive = getDriveLetter(resolved || game.drive_letter)
    if (drive && !(await isDriveMountedAsync(drive))) continue

    const exists = resolved ? await fileExistsAsync(resolved) : false
    if (!exists || forceRemoveStandalone) {
      const owner = ID_SOURCE_TO_OWNER.get(String(src.id_source || '').trim())
      const isStandalone = owner ? owner.mode === 'standalone' : (src.platform === 'custom' && (!src.id_source || src.id_source === 'title-fallback' || src.id_source === 'repack-registry:uninstall-key' || src.id_source === 'custom-folder:path'))
      const mode = isStandalone ? 'standalone' : 'storefront'
      const outcome = db.transaction(() => applySourceUninstalled(db, {
        gameId: game.id,
        sourceId: src.id,
        gameTitle: game.canonical_title,
        mode,
        userDataPath,
        keepSaveBackups,
      }))()
      if (outcome === 'removed') {
        results.removed += 1
        break
      }
      if (outcome === 'promoted') results.promoted += 1
      else results.demoted += 1
    }
  }

  return { updated: true, ...results }
}

module.exports = {
  SCANNER_SOURCE_CONFIG,
  ID_SOURCE_TO_OWNER,
  archiveGameSaveBackups,
  applySourceUninstalled,
  reconcileAllScanners,
  reconcileSingleGame,
}
