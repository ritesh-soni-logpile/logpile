const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { toPortablePath, resolvePortablePath } = require('../../../electron/pathUtils.cjs')

/**
 * Emulator Registry:
 * v1.4.0: PCSX2 (PS2), Dolphin (Wii & GameCube), PPSSPP (PSP)
 * v1.4.1: mGBA (GB/GBC/GBA), melonDS (DS/DSi), Mesen (NES/SNES/GB/PCE), bsnes (SNES)
 */
const EMULATOR_REGISTRY = [
  {
    id: 'pcsx2',
    name: 'PCSX2',
    shortName: 'PCSX2',
    consoleId: 'ps2',
    consoleName: 'PlayStation 2',
    consoleShort: 'PS2',
    uiTheme: 'monolith',
    folderHints: ['pcsx2'],
    romSubfolderHints: ['ps2', 'playstation 2', 'playstation2', 'pcsx2'],
    exeNames: ['pcsx2-qt.exe', 'pcsx2-avx2.exe', 'pcsx2.exe'],
    extensions: ['.iso', '.chd', '.gz', '.cso', '.bin', '.elf', '.m3u'],
    saveSubpaths: ['memcards', 'sstates'],
    documentsFallback: ['PCSX2/memcards'],
    defaultLaunchFlags: ['-batch', '-fullscreen', '--'],
  },
  {
    id: 'dolphin',
    name: 'Dolphin',
    shortName: 'Dolphin',
    consoleId: 'wii-gc',
    consoleName: 'Wii & GameCube',
    consoleShort: 'Wii / GC',
    uiTheme: 'wii-grid',
    folderHints: ['dolphin'],
    romSubfolderHints: ['wii', 'gamecube', 'gc', 'ngc', 'dolphin'],
    exeNames: ['dolphin.exe'],
    extensions: ['.iso', '.rvz', '.gcz', '.wbfs', '.ciso', '.wad', '.dol', '.m3u'],
    saveSubpaths: ['User/Wii', 'User/GC', 'Wii', 'GC'],
    documentsFallback: ['Dolphin Emulator/Wii', 'Dolphin Emulator/GC'],
    defaultLaunchFlags: ['-b', '-e'],
  },
  {
    id: 'ppsspp',
    name: 'PPSSPP',
    shortName: 'PPSSPP',
    consoleId: 'psp',
    consoleName: 'PlayStation Portable',
    consoleShort: 'PSP',
    uiTheme: 'xmb',
    folderHints: ['ppsspp'],
    romSubfolderHints: ['psp', 'playstation portable', 'ppsspp'],
    exeNames: ['ppssppwindows64.exe', 'ppssppwindows.exe', 'ppsspp.exe'],
    extensions: ['.iso', '.cso', '.chd', '.pbp', '.prx', '.m3u'],
    saveSubpaths: ['memstick/PSP/SAVEDATA', 'PSP/SAVEDATA'],
    documentsFallback: ['PPSSPP/PSP/SAVEDATA'],
    defaultLaunchFlags: ['--fullscreen'],
  },
  {
    id: 'mgba',
    name: 'mGBA',
    shortName: 'mGBA',
    consoleId: 'gba',
    consoleName: 'Game Boy / GBC / GBA',
    consoleShort: 'GB / GBC / GBA',
    uiTheme: 'gba-bezel',
    folderHints: ['mgba'],
    romSubfolderHints: ['gba', 'game boy advance', 'gameboy advance', 'gbc', 'game boy color', 'gb', 'game boy', 'mgba'],
    exeNames: ['mgba.exe', 'mgba-sdl.exe'],
    extensions: ['.gba', '.gbc', '.gb', '.zip'],
    saveSubpaths: ['saves', 'Save'],
    documentsFallback: ['mGBA/saves'],
    defaultLaunchFlags: ['-f'],
  },
  {
    id: 'melonds',
    name: 'melonDS',
    shortName: 'melonDS',
    consoleId: 'nds',
    consoleName: 'Nintendo DS / DSi',
    consoleShort: 'NDS / DSi',
    uiTheme: 'ds-dual',
    folderHints: ['melonds'],
    romSubfolderHints: ['nds', 'ds', 'dsi', 'nintendo ds', 'melonds'],
    exeNames: ['melonds.exe'],
    extensions: ['.nds', '.dsi', '.zip'],
    saveSubpaths: ['saves', 'Save'],
    documentsFallback: ['melonDS/saves'],
    defaultLaunchFlags: ['-f'],
  },
  {
    id: 'mesen',
    name: 'Mesen',
    shortName: 'Mesen',
    consoleId: 'nes-pce',
    consoleName: 'NES / SNES / GB / PC Engine',
    consoleShort: 'NES / PCE',
    uiTheme: 'nes-crimson',
    folderHints: ['mesen'],
    romSubfolderHints: ['nes', 'famicom', 'fds', 'pce', 'pc engine', 'turbografx', 'turbografx-16', 'mesen'],
    exeNames: ['mesen.exe'],
    extensions: ['.nes', '.fds', '.sfc', '.smc', '.gb', '.gbc', '.pce', '.zip'],
    saveSubpaths: ['Saves', 'saves'],
    documentsFallback: ['Mesen/Saves'],
    defaultLaunchFlags: ['--fullscreen'],
  },
  {
    id: 'bsnes',
    name: 'bsnes',
    shortName: 'bsnes',
    consoleId: 'snes',
    consoleName: 'SNES / Super Famicom',
    consoleShort: 'SNES',
    uiTheme: 'snes-deck',
    folderHints: ['bsnes'],
    romSubfolderHints: ['snes', 'super nintendo', 'sfc', 'super famicom', 'bsnes'],
    exeNames: ['bsnes.exe'],
    extensions: ['.sfc', '.smc', '.zip'],
    saveSubpaths: ['Saves', 'saves'],
    documentsFallback: ['bsnes/Saves'],
    defaultLaunchFlags: ['--fullscreen'],
  },
  {
    id: 'rmg',
    name: 'RMG',
    shortName: 'RMG',
    consoleId: 'n64',
    consoleName: 'Nintendo 64',
    consoleShort: 'N64',
    uiTheme: 'n64-deck',
    folderHints: ['rmg'],
    romSubfolderHints: ['n64', 'nintendo 64', 'rmg'],
    exeNames: ['RMG.exe'],
    extensions: ['.z64', '.n64', '.v64', '.zip'],
    saveSubpaths: ['Save', 'Saves', 'save'],
    documentsFallback: ['RMG/Save'],
    defaultLaunchFlags: ['--fullscreen'],
  },
  {
    id: 'stella',
    name: 'Stella',
    shortName: 'Stella',
    consoleId: 'atari2600',
    consoleName: 'Atari 2600',
    consoleShort: '2600',
    uiTheme: 'atari-woodgrain',
    folderHints: ['stella'],
    romSubfolderHints: ['atari 2600', '2600', 'atari2600', 'stella'],
    exeNames: ['Stella.exe'],
    extensions: ['.a26', '.bin', '.zip'],
    saveSubpaths: ['state', 'saves', 'nvram'],
    documentsFallback: ['Stella'],
    defaultLaunchFlags: ['-fullscreen', '1'],
  },
  {
    id: 'a7800',
    name: 'a7800',
    shortName: 'a7800',
    consoleId: 'atari7800',
    consoleName: 'Atari 7800',
    consoleShort: '7800',
    uiTheme: 'atari-7800',
    folderHints: ['a7800'],
    romSubfolderHints: ['atari 7800', '7800', 'atari7800', 'a7800'],
    exeNames: ['a7800.exe'],
    extensions: ['.a78', '.bin', '.zip'],
    saveSubpaths: ['nvram', 'saves', 'sta'],
    documentsFallback: ['a7800'],
    defaultLaunchFlags: [],
  },
  {
    id: 'handy',
    name: 'Handy',
    shortName: 'Handy',
    consoleId: 'lynx',
    consoleName: 'Atari Lynx',
    consoleShort: 'Lynx',
    uiTheme: 'lynx-handheld',
    folderHints: ['handy'],
    romSubfolderHints: ['lynx', 'atari lynx', 'handy'],
    exeNames: ['handy.exe'],
    extensions: ['.lnx', '.zip'],
    saveSubpaths: ['saves', 'eeprom'],
    documentsFallback: ['Handy'],
    defaultLaunchFlags: [],
  },
  {
    id: 'altirra',
    name: 'Altirra',
    shortName: 'Altirra',
    consoleId: 'atari8bit',
    consoleName: 'Atari 8-bit / 5200',
    consoleShort: 'Atari 800 / 5200',
    uiTheme: 'altirra-amber',
    folderHints: ['altirra'],
    romSubfolderHints: ['atari 800', 'atari 5200', '5200', '800', 'atari8bit', 'altirra'],
    exeNames: ['Altirra64.exe', 'Altirra.exe'],
    extensions: ['.atr', '.xex', '.a52', '.car', '.bin', '.zip'],
    saveSubpaths: ['saves', 'states'],
    documentsFallback: ['Altirra'],
    defaultLaunchFlags: ['/f'],
  },
  {
    id: 'duckstation',
    name: 'DuckStation',
    shortName: 'DuckStation',
    consoleId: 'ps1',
    consoleName: 'PlayStation 1',
    consoleShort: 'PS1',
    uiTheme: 'ps1-bios',
    folderHints: ['duckstation'],
    romSubfolderHints: ['ps1', 'psx', 'playstation', 'playstation 1', 'duckstation'],
    exeNames: ['duckstation-qt-x64-ReleaseLTCG.exe', 'duckstation-qt-x64.exe'],
    extensions: ['.chd', '.cue', '.pbp', '.m3u', '.iso', '.bin'],
    saveSubpaths: ['memcards'],
    documentsFallback: ['DuckStation/memcards'],
    defaultLaunchFlags: ['-fullscreen', '-batch'],
  },
  {
    id: 'lime3ds',
    name: 'Lime 3DS',
    shortName: 'Lime 3DS',
    consoleId: '3ds',
    consoleName: 'Nintendo 3DS',
    consoleShort: '3DS',
    uiTheme: '3ds-home',
    folderHints: ['lime 3ds', 'lime3ds'],
    romSubfolderHints: ['3ds', 'nintendo 3ds', 'lime3ds', 'lime 3ds'],
    exeNames: ['lime3ds.exe'],
    extensions: ['.3ds', '.cci', '.cia', '.cxi', '.zip'],
    saveSubpaths: ['user/sdmc', 'sdmc'],
    documentsFallback: ['Lime3DS/sdmc'],
    defaultLaunchFlags: ['-f'],
  },
  {
    id: 'cemu',
    name: 'Cemu',
    shortName: 'Cemu',
    consoleId: 'wiiu',
    consoleName: 'Wii U',
    consoleShort: 'Wii U',
    uiTheme: 'wiiu-gamepad',
    folderHints: ['cemu'],
    romSubfolderHints: ['wii u', 'wiiu', 'cemu'],
    exeNames: ['Cemu.exe'],
    extensions: ['.wua', '.wux', '.wud', '.rpx', '.zip'],
    saveSubpaths: ['mlc01/usr/save', 'mlc01'],
    documentsFallback: ['Cemu/mlc01/usr/save'],
    defaultLaunchFlags: ['-f', '-g'],
  },
  {
    id: 'retroarch',
    name: 'RetroArch',
    shortName: 'RetroArch',
    consoleId: 'retroarch',
    consoleName: 'RetroArch Multi-Core',
    consoleShort: 'RetroArch',
    uiTheme: 'retroarch-ozone',
    folderHints: ['retro arch', 'retroarch'],
    romSubfolderHints: ['retroarch', 'retro arch', 'genesis', 'mega drive', 'saturn', 'dreamcast', 'arcade'],
    exeNames: ['retroarch.exe'],
    extensions: ['.lpl', '.zip', '.7z', '.md', '.gen', '.smd', '.sms', '.gg', '.pce', '.gba', '.nes', '.sfc', '.n64'],
    saveSubpaths: ['saves', 'states'],
    documentsFallback: ['RetroArch/saves'],
    defaultLaunchFlags: ['-f'],
  },
  {
    id: 'ares',
    name: 'ares',
    shortName: 'ares',
    consoleId: 'ares',
    consoleName: 'Multi-System (Genesis / Saturn / Neo Geo)',
    consoleShort: 'ares',
    uiTheme: 'ares-sega',
    folderHints: ['ares'],
    romSubfolderHints: ['ares', 'genesis', 'mega drive', 'megadrive', 'saturn', 'neo geo', 'neogeo', '32x', 'master system'],
    exeNames: ['ares.exe'],
    extensions: ['.md', '.gen', '.smd', '.sms', '.gg', '.32x', '.chd', '.cue', '.ngp', '.ngc', '.sfc', '.n64', '.zip'],
    saveSubpaths: ['Saves', 'saves'],
    documentsFallback: ['ares/Saves'],
    defaultLaunchFlags: ['--fullscreen'],
  },
  {
    id: 'bigpemu',
    name: 'BigPEmu',
    shortName: 'BigPEmu',
    consoleId: 'jaguar',
    consoleName: 'Atari Jaguar',
    consoleShort: 'Jaguar',
    uiTheme: 'jaguar-red',
    folderHints: ['bigpemu'],
    romSubfolderHints: ['jaguar', 'atari jaguar', 'bigpemu'],
    exeNames: ['BigPEmu.exe'],
    extensions: ['.j64', '.jag', '.abs', '.cof', '.rom', '.zip'],
    saveSubpaths: ['Saves', 'User'],
    documentsFallback: ['BigPEmu'],
    defaultLaunchFlags: ['-fullscreen'],
  },
  {
    id: 'xemu',
    name: 'xemu',
    shortName: 'xemu',
    consoleId: 'xbox',
    consoleName: 'Original Xbox',
    consoleShort: 'Xbox',
    uiTheme: 'xbox-og',
    folderHints: ['xemu'],
    romSubfolderHints: ['xbox', 'original xbox', 'og xbox', 'xemu'],
    exeNames: ['xemu.exe'],
    extensions: ['.iso', '.xiso'],
    saveSubpaths: ['eeprom', 'hdd', 'saves'],
    documentsFallback: ['xemu'],
    defaultLaunchFlags: ['-full-screen', '-dvd_path'],
  },
  {
    id: 'xenia',
    name: 'Xenia Canary',
    shortName: 'Xenia',
    consoleId: 'xbox360',
    consoleName: 'Xbox 360',
    consoleShort: 'Xbox 360',
    uiTheme: 'xbox360-blades',
    folderHints: ['xenia_canary', 'xenia'],
    romSubfolderHints: ['xbox 360', 'xbox360', 'x360', 'xenia'],
    exeNames: ['xenia_canary.exe', 'xenia.exe'],
    extensions: ['.iso', '.xex', '.zar'],
    saveSubpaths: ['content', 'saves'],
    documentsFallback: ['Xenia/content'],
    defaultLaunchFlags: ['--fullscreen'],
  },
  {
    id: 'rpcs3',
    name: 'RPCS3',
    shortName: 'RPCS3',
    consoleId: 'ps3',
    consoleName: 'PlayStation 3',
    consoleShort: 'PS3',
    uiTheme: 'ps3-xmb',
    folderHints: ['rpcs3'],
    romSubfolderHints: ['ps3', 'playstation 3', 'rpcs3'],
    exeNames: ['rpcs3.exe'],
    extensions: ['.iso', '.bin', '.pkg', '.self', '.edat'],
    saveSubpaths: ['dev_hdd0/home/00000001/savedata', 'dev_hdd0/savedata'],
    documentsFallback: ['RPCS3'],
    defaultLaunchFlags: ['--no-gui', '--fullscreen'],
  },
  {
    id: 'vita3k',
    name: 'Vita3K',
    shortName: 'Vita3K',
    consoleId: 'vita',
    consoleName: 'PlayStation Vita',
    consoleShort: 'PS Vita',
    uiTheme: 'vita-livearea',
    folderHints: ['vita 3k', 'vita3k'],
    romSubfolderHints: ['vita', 'ps vita', 'psvita', 'vita3k'],
    exeNames: ['Vita3K.exe'],
    extensions: ['.vpk', '.zip', '.bin'],
    saveSubpaths: ['ux0/user/00/savedata'],
    documentsFallback: ['Vita3K'],
    defaultLaunchFlags: ['-f'],
  },
  {
    id: 'eden',
    name: 'Eden',
    shortName: 'Eden',
    consoleId: 'switch',
    consoleName: 'Nintendo Switch',
    consoleShort: 'Switch',
    uiTheme: 'switch-horizon',
    folderHints: ['eden'],
    romSubfolderHints: ['switch', 'nintendo switch', 'eden'],
    exeNames: ['eden.exe', 'eden-cli.exe'],
    extensions: ['.nsp', '.xci', '.nro', '.nca'],
    saveSubpaths: ['user/nand/user/save', 'nand'],
    documentsFallback: ['eden/nand'],
    defaultLaunchFlags: ['-f', '-g'],
  },
  {
    id: 'shadps4',
    name: 'shadPS4',
    shortName: 'shadPS4',
    consoleId: 'ps4',
    consoleName: 'PlayStation 4',
    consoleShort: 'PS4',
    uiTheme: 'ps4-orbis',
    folderHints: ['shadps4'],
    romSubfolderHints: ['ps4', 'playstation 4', 'shadps4'],
    exeNames: ['shadPS4QtLauncher.exe', 'shadPS4.exe'],
    extensions: ['.pkg', '.bin', '.elf'],
    saveSubpaths: ['user/savedata', 'savedata'],
    documentsFallback: ['shadPS4'],
    defaultLaunchFlags: ['--fullscreen'],
  },
  {
    id: 'esde',
    name: 'ES-DE',
    shortName: 'ES-DE',
    consoleId: 'esde',
    consoleName: 'ES-DE Frontend',
    consoleShort: 'ES-DE',
    uiTheme: 'esde-slate',
    folderHints: ['es-de', 'esde'],
    romSubfolderHints: ['es-de', 'esde', 'emulationstation'],
    exeNames: ['ES-DE.exe'],
    extensions: ['.xml', '.sh', '.bat', '.lnk', '.zip'],
    saveSubpaths: ['ES-DE/gamelists', 'gamelists'],
    documentsFallback: ['ES-DE'],
    defaultLaunchFlags: [],
  },
]

const EMULATOR_BY_ID = new Map(EMULATOR_REGISTRY.map((e) => [e.id, e]))

function getEmulatorDefinitions() {
  return EMULATOR_REGISTRY.map((e) => ({ ...e }))
}

function getEmulatorDefinition(emuId) {
  return EMULATOR_BY_ID.get(String(emuId || '').toLowerCase()) || null
}

function fileExistsSync(targetPath) {
  try {
    return Boolean(targetPath && fs.existsSync(targetPath) && fs.statSync(targetPath).isFile())
  } catch {
    return false
  }
}

function dirExistsSync(targetPath) {
  try {
    return Boolean(targetPath && fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory())
  } catch {
    return false
  }
}

/**
 * Searches up to maxDepth inside folderPath for one of exeNames (case-insensitive)
 * or, on Linux (or when allowLinuxBins is enabled), matching .AppImage / binary names.
 */
function findExeInFolder(folderPath, exeNames, maxDepth = 2, linuxOptions = {}) {
  if (!dirExistsSync(folderPath) || !Array.isArray(exeNames) || !exeNames.length) return null
  const isLinux = process.platform === 'linux' || Boolean(linuxOptions && linuxOptions.isLinux)
  const rawHints = Array.isArray(linuxOptions) ? linuxOptions : (linuxOptions?.hints || [])
  const lowerOrder = exeNames.map((n) => n.toLowerCase())
  const linuxNames = rawHints.map((n) => n.toLowerCase())
  if (isLinux) {
    for (const n of lowerOrder) {
      const base = n.replace(/\.exe$/i, '')
      if (!linuxNames.includes(base)) linuxNames.push(base)
    }
  }
  const queue = [{ dir: folderPath, depth: 0 }]
  const foundByPriority = new Array(lowerOrder.length).fill(null)
  let foundLinuxBin = null

  while (queue.length > 0) {
    const { dir, depth } = queue.shift()
    let entries = []
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      continue
    }

    for (const entry of entries) {
      if (entry.isFile()) {
        const lowerName = entry.name.toLowerCase()
        const idx = lowerOrder.indexOf(lowerName)
        if (idx !== -1 && !foundByPriority[idx]) {
          foundByPriority[idx] = path.join(dir, entry.name)
        } else if (isLinux && !foundLinuxBin) {
          const isAppImage = lowerName.endsWith('.appimage')
          const isNonExecAsset = /\.(txt|md|json|xml|ini|cfg|png|jpg|svg|dll|so|exe|sh)$/i.test(lowerName)
          const matchesHint = linuxNames.some(
            (h) => lowerName === h || (!isNonExecAsset && lowerName.startsWith(`${h}-`)) || (isAppImage && lowerName.includes(h)),
          )
          if (matchesHint && (isAppImage || !isNonExecAsset)) {
            foundLinuxBin = path.join(dir, entry.name)
          }
        }
      } else if (entry.isDirectory() && depth < maxDepth) {
        const lowerDir = entry.name.toLowerCase()
        if (lowerDir === 'saves' || lowerDir === 'memcards' || lowerDir === 'memstick' || lowerDir === 'cache') continue
        queue.push({ dir: path.join(dir, entry.name), depth: depth + 1 })
      }
    }
  }

  return (isLinux ? foundLinuxBin : null) || foundByPriority.find(Boolean) || foundLinuxBin || null
}

/**
 * Resolves the best save folder for an emulator given its exe or install directory.
 */
function resolveEmulatorSaveDir(emuDefOrId, exeOrDirPath, options = {}) {
  const emuDef = typeof emuDefOrId === 'string' ? getEmulatorDefinition(emuDefOrId) : emuDefOrId
  if (!emuDef) return null

  const resolvedBase = exeOrDirPath ? resolvePortablePath(String(exeOrDirPath)) : null
  const baseDir = resolvedBase
    ? (fileExistsSync(resolvedBase) ? path.dirname(resolvedBase) : resolvedBase)
    : null

  if (baseDir && dirExistsSync(baseDir)) {
    for (const rel of emuDef.saveSubpaths || []) {
      const candidate = path.join(baseDir, rel)
      if (dirExistsSync(candidate)) {
        return path.normalize(candidate)
      }
    }
    // Check parent directory in case exe is inside a bin/ subfolder
    const parentDir = path.dirname(baseDir)
    if (parentDir && parentDir !== baseDir && dirExistsSync(parentDir)) {
      for (const rel of emuDef.saveSubpaths || []) {
        const candidate = path.join(parentDir, rel)
        if (dirExistsSync(candidate)) {
          return path.normalize(candidate)
        }
      }
    }
  }

  const docsRoot = options.documentsDir || path.join(os.homedir(), 'Documents')
  if (dirExistsSync(docsRoot)) {
    for (const rel of emuDef.documentsFallback || []) {
      const candidate = path.join(docsRoot, rel)
      if (dirExistsSync(candidate)) {
        return path.normalize(candidate)
      }
    }
  }

  // Fallback: return first portable subpath path under baseDir if baseDir exists, even if not yet created
  if (baseDir && dirExistsSync(baseDir) && emuDef.saveSubpaths?.length) {
    return path.normalize(path.join(baseDir, emuDef.saveSubpaths[0]))
  }

  return null
}

function detectRomSubfoldersForEmulator(rootDir, emuDef, includeDirectChildren = false) {
  const matched = []
  const hints = emuDef.romSubfolderHints || emuDef.folderHints || []
  if (!hints.length) return matched

  const candidateParents = [
    ...(includeDirectChildren ? [rootDir] : []),
    path.join(rootDir, 'ROMs'),
    path.join(rootDir, 'roms'),
    path.join(rootDir, 'Games'),
  ]
  const seen = new Set()

  for (const parent of candidateParents) {
    if (!dirExistsSync(parent)) continue
    let entries = []
    try {
      entries = fs.readdirSync(parent, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const lower = entry.name.trim().toLowerCase()
      if (hints.some((h) => lower === h || lower.startsWith(`${h} `) || lower.endsWith(` ${h}`))) {
        const full = path.normalize(path.join(parent, entry.name))
        const key = full.toLowerCase()
        if (!seen.has(key)) {
          seen.add(key)
          matched.push(full)
        }
      }
    }
  }
  return matched
}

/**
 * Auto-detects console ROM subfolders inside a separate ROMs root folder (e.g. D:\ROMs).
 */
function detectRomFoldersInRoot(romsRootDir) {
  const resolvedRoot = resolvePortablePath(String(romsRootDir || '').trim())
  if (!resolvedRoot || !dirExistsSync(resolvedRoot)) {
    return { romsRootDir: resolvedRoot || '', romFoldersByEmulator: {} }
  }
  const romFoldersByEmulator = {}
  for (const emuDef of EMULATOR_REGISTRY) {
    const folders = detectRomSubfoldersForEmulator(resolvedRoot, emuDef, true)
    if (folders.length > 0) {
      romFoldersByEmulator[emuDef.id] = folders
    }
  }
  return {
    romsRootDir: path.normalize(resolvedRoot),
    romFoldersByEmulator,
  }
}

/**
 * Auto-detects supported emulators inside a root folder (e.g. D:\Emulators).
 */
function detectEmulatorsInRoot(rootDir, options = {}) {
  const resolvedRoot = resolvePortablePath(String(rootDir || '').trim())
  if (!resolvedRoot || !dirExistsSync(resolvedRoot)) {
    return { rootDir: resolvedRoot || '', detected: {} }
  }

  let subdirs = []
  try {
    subdirs = fs.readdirSync(resolvedRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => ({ name: d.name, lower: d.name.toLowerCase(), fullPath: path.join(resolvedRoot, d.name) }))
  } catch {
    subdirs = []
  }

  const detected = {}
  for (const emuDef of EMULATOR_REGISTRY) {
    // Match folder by hint (e.g. "PCSX2", "dolphin-2609a-x64", "PPSSPP")
    const matchingDir = subdirs.find((d) => emuDef.folderHints.some((hint) => d.lower.includes(hint)))
    let exePath = null
    let installDir = matchingDir?.fullPath || null

    const linuxOptions = {
      isLinux: Boolean(options.forceLinux),
      hints: [...(emuDef.folderHints || []), ...(emuDef.exeNames || []).map((n) => n.replace(/\.exe$/i, ''))],
    }

    if (matchingDir) {
      exePath = findExeInFolder(matchingDir.fullPath, emuDef.exeNames, 2, linuxOptions)
    } else {
      // Also check if rootDir itself is the emulator folder
      exePath = findExeInFolder(resolvedRoot, emuDef.exeNames, 1, linuxOptions)
      if (exePath) installDir = resolvedRoot
    }

    const romFolders = detectRomSubfoldersForEmulator(resolvedRoot, emuDef)
    if (options?.romsRootDir) {
      const extraRomFolders = detectRomSubfoldersForEmulator(resolvePortablePath(String(options.romsRootDir).trim()), emuDef, true)
      for (const f of extraRomFolders) {
        if (!romFolders.some((existing) => existing.toLowerCase() === f.toLowerCase())) {
          romFolders.push(f)
        }
      }
    }

    if (exePath) {
      const saveDir = resolveEmulatorSaveDir(emuDef, exePath, options)
      detected[emuDef.id] = {
        id: emuDef.id,
        exePath: path.normalize(exePath),
        installDir: installDir ? path.normalize(installDir) : path.dirname(exePath),
        saveDir: saveDir ? path.normalize(saveDir) : '',
        romFolders,
      }
    }
  }

  return {
    rootDir: path.normalize(resolvedRoot),
    detected,
  }
}

/**
 * Formats CLI launch arguments for a given emulator and ROM path.
 */
function buildEmulatorLaunchArgs(emuId, romPath, extraArgs = '') {
  const emuDef = getEmulatorDefinition(emuId)
  const cleanRom = String(romPath || '').trim()
  if (!emuDef || !cleanRom) return ''

  const quotedRom = `"${cleanRom.replace(/"/g, '\\"')}"`
  const parts = [...(emuDef.defaultLaunchFlags || []), quotedRom]
  const trimmedExtra = String(extraArgs || '').trim()
  if (trimmedExtra) {
    // Insert extra args right before the ROM argument (or before '--' for PCSX2)
    const dashDashIdx = parts.indexOf('--')
    if (dashDashIdx !== -1) {
      parts.splice(dashDashIdx, 0, trimmedExtra)
    } else {
      parts.splice(parts.length - 1, 0, trimmedExtra)
    }
  }
  return parts.join(' ')
}

function createDefaultEmulatorConfig() {
  const emulators = {}
  for (const emuDef of EMULATOR_REGISTRY) {
    emulators[emuDef.id] = {
      id: emuDef.id,
      exePath: '',
      romFolders: [],
      saveDir: '',
      extraArgs: '',
      enabled: true,
    }
  }
  return {
    rootDir: '',
    romsRootDir: '',
    emulators,
  }
}

function normalizeStringArray(arr) {
  if (!Array.isArray(arr)) return []
  const seen = new Set()
  const out = []
  for (const item of arr) {
    if (typeof item !== 'string') continue
    const trimmed = item.trim()
    if (!trimmed) continue
    const norm = path.normalize(trimmed)
    const lower = norm.toLowerCase()
    if (!seen.has(lower)) {
      seen.add(lower)
      out.push(norm)
    }
  }
  return out
}

function getEmulatorConfig(db) {
  const defaults = createDefaultEmulatorConfig()
  if (!db || typeof db.prepare !== 'function') return defaults

  try {
    const row = db.prepare("SELECT value FROM app_settings WHERE key = 'emulator_config'").get()
    if (!row?.value) return defaults
    const parsed = JSON.parse(row.value)
    if (!parsed || typeof parsed !== 'object') return defaults

    const rootDir = typeof parsed.rootDir === 'string' && parsed.rootDir.trim()
      ? resolvePortablePath(parsed.rootDir.trim())
      : ''
    const romsRootDir = typeof parsed.romsRootDir === 'string' && parsed.romsRootDir.trim()
      ? resolvePortablePath(parsed.romsRootDir.trim())
      : ''

    const emulators = { ...defaults.emulators }
    for (const emuDef of EMULATOR_REGISTRY) {
      const incoming = parsed.emulators?.[emuDef.id]
      if (incoming && typeof incoming === 'object') {
        emulators[emuDef.id] = {
          id: emuDef.id,
          exePath: typeof incoming.exePath === 'string' && incoming.exePath.trim()
            ? resolvePortablePath(incoming.exePath.trim())
            : '',
          romFolders: normalizeStringArray(
            Array.isArray(incoming.romFolders) ? incoming.romFolders.map((f) => resolvePortablePath(f)) : []
          ),
          saveDir: typeof incoming.saveDir === 'string' && incoming.saveDir.trim()
            ? resolvePortablePath(incoming.saveDir.trim())
            : '',
          extraArgs: typeof incoming.extraArgs === 'string' ? incoming.extraArgs.trim() : '',
          enabled: incoming.enabled !== false,
        }
      }
    }

    return { rootDir, romsRootDir, emulators }
  } catch {
    return defaults
  }
}

function saveEmulatorConfig(db, config) {
  if (!db || typeof db.prepare !== 'function') throw new Error('Database not ready.')
  const current = getEmulatorConfig(db)
  const next = {
    rootDir: typeof config?.rootDir === 'string' ? toPortablePath(config.rootDir.trim()) : toPortablePath(current.rootDir),
    romsRootDir: typeof config?.romsRootDir === 'string' ? toPortablePath(config.romsRootDir.trim()) : toPortablePath(current.romsRootDir || ''),
    emulators: {},
  }

  for (const emuDef of EMULATOR_REGISTRY) {
    const prev = current.emulators[emuDef.id]
    const inc = config?.emulators?.[emuDef.id] || {}
    const exePathRaw = inc.exePath !== undefined ? String(inc.exePath || '').trim() : prev.exePath
    const saveDirRaw = inc.saveDir !== undefined ? String(inc.saveDir || '').trim() : prev.saveDir
    const romFoldersRaw = inc.romFolders !== undefined ? normalizeStringArray(inc.romFolders) : prev.romFolders

    next.emulators[emuDef.id] = {
      id: emuDef.id,
      exePath: exePathRaw ? toPortablePath(exePathRaw) : '',
      romFolders: romFoldersRaw.map((f) => toPortablePath(f)),
      saveDir: saveDirRaw ? toPortablePath(saveDirRaw) : '',
      extraArgs: inc.extraArgs !== undefined ? String(inc.extraArgs || '').trim() : prev.extraArgs,
      enabled: inc.enabled !== undefined ? Boolean(inc.enabled) : prev.enabled,
    }
  }

  db.prepare(
    "INSERT INTO app_settings (key, value) VALUES ('emulator_config', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(JSON.stringify(next))

  return getEmulatorConfig(db)
}

module.exports = {
  EMULATOR_REGISTRY,
  getEmulatorDefinitions,
  getEmulatorDefinition,
  findExeInFolder,
  resolveEmulatorSaveDir,
  detectEmulatorsInRoot,
  detectRomFoldersInRoot,
  buildEmulatorLaunchArgs,
  createDefaultEmulatorConfig,
  getEmulatorConfig,
  saveEmulatorConfig,
}
