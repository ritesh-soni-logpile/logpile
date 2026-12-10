const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const {
  getEmulatorDefinitions,
  getEmulatorDefinition,
  buildEmulatorLaunchArgs,
  resolveEmulatorSaveDir,
} = require('../emulatorService.cjs')
const { normalizeCanonicalTitle } = require('../titleNormalizer.cjs')
const { toPortablePath, resolvePortablePath } = require('../../../../electron/pathUtils.cjs')
const { getDriveLetter } = require('./scannerUtils.cjs')

function isDrivePresentSync(drive) {
  if (!drive) return true
  try {
    return fs.existsSync(`${drive}\\`)
  } catch {
    return false
  }
}

const ROM_EXT_REGEX = /\.(iso|chd|gz|cso|bin|rvz|gcz|wbfs|ciso|wad|dol|pbp|elf|prx|m3u|gba|gbc|gb|nds|dsi|nes|fds|sfc|smc|pce|z64|n64|v64|a26|a78|lnx|atr|xex|a52|car|cue|3ds|cci|cia|cxi|wua|wux|wud|rpx|lpl|7z|md|gen|smd|sms|gg|32x|ngp|ngc|j64|jag|abs|cof|rom|xiso|zar|pkg|self|edat|vpk|nsp|xci|nro|nca|xml|sh|bat|lnk|zip)$/i
const GENERIC_ROM_FILENAMES = new Set(['eboot.pbp', 'boot.dol'])
const GENERIC_CONSOLE_FOLDERS = new Set([
  'roms', 'rom', 'games', 'ps2', 'playstation 2', 'playstation2', 'pcsx2',
  'psp', 'playstation portable', 'ppsspp', 'wii', 'gamecube', 'gc', 'ngc', 'dolphin',
  'gba', 'game boy advance', 'gameboy advance', 'gbc', 'game boy color', 'gb', 'game boy', 'mgba',
  'nds', 'ds', 'dsi', 'nintendo ds', 'melonds',
  'nes', 'famicom', 'fds', 'pce', 'pc engine', 'turbografx', 'turbografx-16', 'mesen',
  'snes', 'super nintendo', 'sfc', 'super famicom', 'bsnes',
  'n64', 'nintendo 64', 'rmg', 'atari 2600', '2600', 'atari2600', 'stella',
  'atari 7800', '7800', 'atari7800', 'a7800', 'lynx', 'atari lynx', 'handy',
  'atari 800', 'atari 5200', '5200', '800', 'atari8bit', 'altirra',
  'ps1', 'psx', 'playstation', 'playstation 1', 'duckstation',
  '3ds', 'nintendo 3ds', 'lime3ds', 'lime 3ds',
  'wii u', 'wiiu', 'cemu',
  'retroarch', 'retro arch', 'genesis', 'mega drive', 'megadrive', 'saturn', 'neo geo', 'neogeo', '32x', 'master system', 'ares',
  'jaguar', 'atari jaguar', 'bigpemu',
  'xbox', 'original xbox', 'og xbox', 'xemu',
  'xbox 360', 'xbox360', 'x360', 'xenia',
  'ps3', 'playstation 3', 'rpcs3',
  'vita', 'ps vita', 'psvita', 'vita3k',
  'switch', 'nintendo switch', 'eden',
  'ps4', 'playstation 4', 'shadps4',
  'es-de', 'esde', 'emulationstation',
])

/**
 * Inspects directory segments above a ROM file for console subfolder hints
 * (e.g. \PS2\, \PSP\, \Wii\, \GameCube\) so parent-folder scans assign ROMs
 * to the right emulator.
 */
function detectConsoleHintFromPath(filePath) {
  if (!filePath || typeof filePath !== 'string') return null
  const dirPart = path.dirname(path.normalize(filePath))
  if (!dirPart || dirPart === '.' || dirPart === path.sep) return null

  const segments = dirPart.split(/[\\/]+/).filter(Boolean).reverse()
  const emuDefs = getEmulatorDefinitions()

  for (const seg of segments) {
    const lower = seg.trim().toLowerCase()
    for (const def of emuDefs) {
      const hints = def.romSubfolderHints || def.folderHints || []
      if (hints.some((h) => lower === h || lower.startsWith(`${h} `) || lower.endsWith(` ${h}`))) {
        return def.id
      }
    }
  }
  return null
}

/**
 * Strips ROM file extension, region/language tags, revision/version tags,
 * disc indicators, and dump flags to produce a clean game title for display & artwork matching.
 * For generic filenames like EBOOT.PBP or boot.dol, derives the title from the parent folder.
 */
function cleanRomTitle(filenameOrPath, parentFolderName = '') {
  const rawInput = String(filenameOrPath || '').trim()
  if (!rawInput) return ''

  const hasSeparator = rawInput.includes('/') || rawInput.includes('\\')
  const normalizedInput = hasSeparator ? rawInput.replace(/\\/g, '/') : rawInput
  const baseName = hasSeparator ? path.posix.basename(normalizedInput) : rawInput
  let title = baseName

  if (GENERIC_ROM_FILENAMES.has(baseName.toLowerCase())) {
    const derivedParent = parentFolderName
      ? String(parentFolderName).trim()
      : (hasSeparator ? path.posix.basename(path.posix.dirname(normalizedInput)) : '')
    if (derivedParent && derivedParent !== '.' && !GENERIC_CONSOLE_FOLDERS.has(derivedParent.toLowerCase())) {
      title = derivedParent
    }
  }

  // Strip known ROM extension if present
  title = title.replace(ROM_EXT_REGEX, '')

  // Strip bracketed dump tags like [!], [b1], [h1C], [T+Eng1.0], [SLUS-20312]
  title = title.replace(/\[[^\]]*\]/g, ' ')

  // Iteratively strip parenthesized region, revision, disc, version, and release tags
  const tagPattern = /\s*\((?:USA|Europe|Japan|World|Australia|France|Germany|Spain|Italy|Korea|China|Asia|Brazil|Canada|UK|En(?:,[A-Za-z-]+)*|Ja|Fr|De|Es|It|Pt|Zh|Ko|Nl|Sv|No|Da|Fi|Pl|Ru|NTSC|PAL|NTSC-U|NTSC-J|Rev\s*[A-Z0-9.]+|v\d+(?:\.\d+)*[a-z]?|Disc\s*\d+(?:\s*of\s*\d+)?|CD\s*\d+|Disk\s*\d+|Side\s*[AB]|Proto(?:type)?|Beta(?:\s*\d+)?|Demo|Sample|Unl|Alt(?:\s*\d+)?|Redump|Track\s*\d+)(?:[^)]*)\)/gi
  let prev
  do {
    prev = title
    title = title.replace(tagPattern, ' ')
  } while (title !== prev)

  // Also strip trailing standalone "Disc 1" / "CD 2" if outside parens
  title = title.replace(/\s+(?:Disc|Disk|CD)\s*\d+(?:\s*of\s*\d+)?\s*$/i, '')

  title = title.trim()
  // Replace underscores with spaces if title has underscores and no spaces
  if (title.includes('_') && !title.includes(' ')) {
    title = title.replace(/_/g, ' ')
  }

  return title.replace(/\s+/g, ' ').trim()
}

/**
 * Parses an .m3u playlist and returns absolute normalized paths of referenced disc files.
 */
function parseM3uPlaylist(m3uPath) {
  const discs = []
  try {
    const content = fs.readFileSync(m3uPath, 'utf8')
    const baseDir = path.dirname(m3uPath)
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim()
      if (!line || line.startsWith('#')) continue
      const resolved = path.isAbsolute(line) ? path.normalize(line) : path.normalize(path.resolve(baseDir, line))
      discs.push(resolved)
    }
  } catch {}
  return discs
}

function collectRomFiles(rootDir, allowedExts, maxDepth = 4) {
  const files = []
  if (!rootDir || !fs.existsSync(rootDir)) return files

  const stack = [{ dir: rootDir, depth: 0 }]
  while (stack.length > 0) {
    const { dir, depth } = stack.pop()
    let entries = []
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      continue
    }

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name)
      if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase()
        if (allowedExts.has(ext)) {
          files.push(path.normalize(fullPath))
        }
      } else if (entry.isDirectory() && depth < maxDepth) {
        const lower = entry.name.toLowerCase()
        if (lower === 'saves' || lower === 'savestates' || lower === 'sstates' || lower === 'memcards' || lower === 'textures') {
          continue
        }
        stack.push({ dir: fullPath, depth: depth + 1 })
      }
    }
  }
  return files
}

/**
 * Scans mapped ROM folders for all configured v1.4.0 emulators.
 */
function scanEmulatorRoms(emulatorConfig, onProgress = null) {
  const records = []
  const emuDefs = getEmulatorDefinitions()
  const emuMap = emulatorConfig?.emulators || {}

  for (const emuDef of emuDefs) {
    const cfg = emuMap[emuDef.id]
    if (!cfg || cfg.enabled === false) continue

    const romFolders = Array.isArray(cfg.romFolders) ? cfg.romFolders : []
    if (romFolders.length === 0) continue

    const exePath = cfg.exePath ? resolvePortablePath(cfg.exePath) : ''
    const resolvedSaveDir = cfg.saveDir
      ? resolvePortablePath(cfg.saveDir)
      : (exePath ? resolveEmulatorSaveDir(emuDef, exePath) : '')

    const allowedExts = new Set((emuDef.extensions || []).map((e) => e.toLowerCase()))
    const allFiles = []
    const seenPaths = new Set()

    for (const folder of romFolders) {
      const resolvedFolder = resolvePortablePath(folder)
      if (!resolvedFolder || !fs.existsSync(resolvedFolder)) continue
      for (const filePath of collectRomFiles(resolvedFolder, allowedExts, 4)) {
        const key = filePath.toLowerCase()
        if (!seenPaths.has(key)) {
          seenPaths.add(key)
          allFiles.push(filePath)
        }
      }
    }

    // Track discs referenced by .m3u playlists so they aren't listed separately
    const m3uReferencedDiscs = new Set()
    const m3uDiscSizes = new Map()
    for (const filePath of allFiles) {
      if (path.extname(filePath).toLowerCase() === '.m3u') {
        const discs = parseM3uPlaylist(filePath)
        let totalDiscBytes = 0
        for (const discPath of discs) {
          m3uReferencedDiscs.add(discPath.toLowerCase())
          try {
            if (fs.existsSync(discPath)) totalDiscBytes += fs.statSync(discPath).size
          } catch {}
        }
        m3uDiscSizes.set(filePath.toLowerCase(), totalDiscBytes)
      }
    }

    for (const filePath of allFiles) {
      const lowerPath = filePath.toLowerCase()
      const ext = path.extname(filePath).toLowerCase()
      if (ext !== '.m3u' && m3uReferencedDiscs.has(lowerPath)) {
        continue
      }

      // If the ROM sits inside a console-specific subfolder (e.g. \PS2\, \PSP\, \Wii\, \GBA\, \NDS\, \NES\, \SNES\),
      // only claim it for the matching emulator when scanning a broader parent folder.
      // (If the user explicitly mapped that exact subfolder to this emulator, allow it.)
      const pathHintEmuId = detectConsoleHintFromPath(filePath)
      if (pathHintEmuId && pathHintEmuId !== emuDef.id) {
        const explicitlyMappedSubfolder = romFolders.some((rf) => {
          const resolvedRf = resolvePortablePath(rf)
          return resolvedRf && detectConsoleHintFromPath(path.join(resolvedRf, 'dummy.rom')) === pathHintEmuId
        })
        if (!explicitlyMappedSubfolder) {
          continue
        }
      }

      const canonicalTitle = cleanRomTitle(filePath) || path.basename(filePath, ext)
      let sizeBytes = 0
      if (ext === '.m3u') {
        sizeBytes = m3uDiscSizes.get(lowerPath) || 0
        if (sizeBytes === 0) {
          try { sizeBytes = fs.statSync(filePath).size } catch {}
        }
      } else {
        try { sizeBytes = fs.statSync(filePath).size } catch {}
      }

      const launchArgs = buildEmulatorLaunchArgs(emuDef.id, filePath, cfg.extraArgs || '')
      const idSource = `emulator:${emuDef.id}`
      const platformGameId = `${emuDef.id}::${lowerPath}`

      records.push({
        canonicalTitle,
        normalizedTitle: normalizeCanonicalTitle(canonicalTitle),
        platform: 'custom',
        storeName: emuDef.shortName,
        idSource,
        platformGameId,
        emulatorId: emuDef.id,
        consoleId: emuDef.consoleId,
        consoleName: emuDef.consoleName,
        romPath: filePath,
        romExtension: ext.replace(/^\./, '').toUpperCase(),
        installPath: path.dirname(filePath),
        executablePath: exePath || null,
        launchArguments: launchArgs || null,
        saveDirPath: resolvedSaveDir || null,
        installSizeBytes: sizeBytes,
        driveLetter: getDriveLetter(filePath) || 'C:',
        isInstalled: true,
      })
    }

    if (typeof onProgress === 'function') {
      onProgress({
        emulatorId: emuDef.id,
        name: emuDef.name,
        count: records.filter((r) => r.emulatorId === emuDef.id).length,
      })
    }
  }

  return records
}

/**
 * Syncs scanned emulator ROMs into SQLite cleanly, completely isolated from PC games.
 */
function syncEmulatorLibrary(db, emulatorConfig, options = {}) {
  if (!db || typeof db.prepare !== 'function') {
    throw new Error('Database not ready.')
  }

  const records = scanEmulatorRoms(emulatorConfig, options.onProgress)
  const activeKeySet = new Set(records.map((r) => `${r.idSource}::${r.platformGameId.toLowerCase()}`))

  let created = 0
  let updated = 0
  let removed = 0

  const findExistingSource = db.prepare(`
    SELECT gs.id AS source_id, gs.game_id, gs.id_source, gs.platform_game_id
    FROM game_sources gs
    WHERE gs.id_source = ? AND LOWER(gs.platform_game_id) = LOWER(?)
    LIMIT 1
  `)

  const insertGame = db.prepare(`
    INSERT INTO games (
      id, canonical_title, normalized_title, store_name, is_installed,
      install_path, install_size_bytes, executable_path, launch_arguments,
      save_dir_path, drive_letter, is_utility, is_dlc, is_hidden,
      hidden_reason, updated_at
    ) VALUES (
      @id, @canonicalTitle, @normalizedTitle, @storeName, 1,
      @installPath, @installSizeBytes, @executablePath, @launchArguments,
      @saveDirPath, @driveLetter, 0, 0, 0,
      'user-visible', CURRENT_TIMESTAMP
    )
  `)

  const updateGame = db.prepare(`
    UPDATE games SET
      canonical_title = @canonicalTitle,
      normalized_title = @normalizedTitle,
      store_name = @storeName,
      is_installed = 1,
      install_path = @installPath,
      install_size_bytes = @installSizeBytes,
      executable_path = @executablePath,
      launch_arguments = @launchArguments,
      save_dir_path = COALESCE(NULLIF(@saveDirPath, ''), save_dir_path),
      drive_letter = @driveLetter,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = @id
  `)

  const insertSource = db.prepare(`
    INSERT INTO game_sources (
      id, game_id, platform, platform_game_id, id_source, source_name,
      install_path, install_size_bytes, executable_path, launch_arguments,
      is_installed
    ) VALUES (
      @id, @gameId, 'custom', @platformGameId, @idSource, @storeName,
      @installPath, @installSizeBytes, @executablePath, @launchArguments,
      1
    )
  `)

  const updateSource = db.prepare(`
    UPDATE game_sources SET
      source_name = @storeName,
      install_path = @installPath,
      install_size_bytes = @installSizeBytes,
      executable_path = @executablePath,
      launch_arguments = @launchArguments,
      is_installed = 1
    WHERE id = @id
  `)

  const tx = db.transaction(() => {
    for (const rec of records) {
      const portableInstallPath = toPortablePath(rec.installPath)
      const portableExePath = rec.executablePath ? toPortablePath(rec.executablePath) : null
      const portableSaveDir = rec.saveDirPath ? toPortablePath(rec.saveDirPath) : null

      const existing = findExistingSource.get(rec.idSource, rec.platformGameId)
      if (existing) {
        updateGame.run({
          id: existing.game_id,
          canonicalTitle: rec.canonicalTitle,
          normalizedTitle: rec.normalizedTitle,
          storeName: rec.storeName,
          installPath: portableInstallPath,
          installSizeBytes: rec.installSizeBytes,
          executablePath: portableExePath,
          launchArguments: rec.launchArguments,
          saveDirPath: portableSaveDir,
          driveLetter: rec.driveLetter,
        })
        updateSource.run({
          id: existing.source_id,
          storeName: rec.storeName,
          installPath: portableInstallPath,
          installSizeBytes: rec.installSizeBytes,
          executablePath: portableExePath,
          launchArguments: rec.launchArguments,
        })
        updated += 1
      } else {
        const gameId = crypto.randomUUID()
        const sourceId = crypto.randomUUID()
        insertGame.run({
          id: gameId,
          canonicalTitle: rec.canonicalTitle,
          normalizedTitle: rec.normalizedTitle,
          storeName: rec.storeName,
          installPath: portableInstallPath,
          installSizeBytes: rec.installSizeBytes,
          executablePath: portableExePath,
          launchArguments: rec.launchArguments,
          saveDirPath: portableSaveDir,
          driveLetter: rec.driveLetter,
        })
        insertSource.run({
          id: sourceId,
          gameId,
          platformGameId: rec.platformGameId,
          idSource: rec.idSource,
          storeName: rec.storeName,
          installPath: portableInstallPath,
          installSizeBytes: rec.installSizeBytes,
          executablePath: portableExePath,
          launchArguments: rec.launchArguments,
        })
        created += 1
      }
    }

    // Remove stale emulator ROMs whose files are no longer present in mapped folders
    const existingEmuSources = db.prepare(`
      SELECT gs.id AS source_id, gs.game_id, gs.id_source, gs.platform_game_id, gs.install_path
      FROM game_sources gs
      WHERE gs.id_source LIKE 'emulator:%'
    `).all()

    const deleteSource = db.prepare('DELETE FROM game_sources WHERE id = ?')
    const countSources = db.prepare('SELECT COUNT(*) AS cnt FROM game_sources WHERE game_id = ?')
    const deleteGame = db.prepare('DELETE FROM games WHERE id = ?')

    for (const row of existingEmuSources) {
      const emuId = String(row.id_source || '').replace(/^emulator:/, '')
      const cfg = emulatorConfig?.emulators?.[emuId]
      const romFolders = Array.isArray(cfg?.romFolders) ? cfg.romFolders : []
      // Only prune if emulator has mapped folders (or user cleared all folders) and drive is mounted
      const resolvedPath = resolvePortablePath(row.install_path)
      const drive = getDriveLetter(resolvedPath)
      if (drive && !isDrivePresentSync(drive)) continue

      // If any configured ROM folder for this emulator is on an unmounted drive, skip pruning for this emulator
      const hasUnmountedRomFolder = romFolders.some((f) => {
        const d = getDriveLetter(resolvePortablePath(f))
        return d && !isDrivePresentSync(d)
      })
      if (hasUnmountedRomFolder) continue

      const key = `${row.id_source}::${String(row.platform_game_id || '').toLowerCase()}`
      if (!activeKeySet.has(key)) {
        deleteSource.run(row.source_id)
        const rem = countSources.get(row.game_id)?.cnt || 0
        if (rem === 0) {
          deleteGame.run(row.game_id)
        }
        removed += 1
      }
    }
  })

  tx()

  return {
    scanned: records.length,
    created,
    updated,
    removed,
    records,
  }
}

/**
 * Updates save_dir_path on all games belonging to a given emulator so the
 * existing saveWatcher/saveBackupWorker can zip-backup their saves automatically.
 */
function linkEmulatorSaveFolder(db, emuId, saveDirPath) {
  if (!db || typeof db.prepare !== 'function' || !emuId) return { updated: 0 }
  const def = getEmulatorDefinition(emuId)
  if (!def) return { updated: 0 }
  const idSource = `emulator:${def.id}`
  const storedSave = saveDirPath ? toPortablePath(path.normalize(String(saveDirPath).trim())) : null
  const result = db.prepare(`
    UPDATE games
    SET save_dir_path = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id IN (SELECT game_id FROM game_sources WHERE id_source = ?)
  `).run(storedSave, idSource)
  return { updated: result.changes || 0 }
}

module.exports = {
  cleanRomTitle,
  detectConsoleHintFromPath,
  parseM3uPlaylist,
  scanEmulatorRoms,
  syncEmulatorLibrary,
  linkEmulatorSaveFolder,
}
