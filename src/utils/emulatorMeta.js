export const EMULATOR_CONSOLES = [
  {
    id: 'pcsx2',
    name: 'PCSX2',
    consoleName: 'PlayStation 2',
    shortConsole: 'PS2',
    uiTheme: 'monolith',
    uiLabel: 'Monolith Browser',
    releaseYear: '2000',
    extensions: ['.iso', '.chd', '.gz', '.cso', '.bin', '.elf', '.m3u'],
    description: 'Obsidian crystal pillars, disc browser, and memory card save backups.',
  },
  {
    id: 'dolphin',
    name: 'Dolphin',
    consoleName: 'Wii & GameCube',
    shortConsole: 'Wii / GC',
    uiTheme: 'wii-grid',
    uiLabel: 'Wii Channel Grid',
    releaseYear: '2001 / 2006',
    extensions: ['.iso', '.rvz', '.gcz', '.wbfs', '.ciso', '.wad', '.dol', '.m3u'],
    description: 'Ceramic channel tiles, curved action dock, and NAND / Memory Card backups.',
  },
  {
    id: 'ppsspp',
    name: 'PPSSPP',
    consoleName: 'PlayStation Portable',
    shortConsole: 'PSP',
    uiTheme: 'xmb',
    uiLabel: 'XMB Media Bar',
    releaseYear: '2004',
    extensions: ['.iso', '.cso', '.chd', '.pbp', '.prx', '.m3u'],
    description: 'XrossMediaBar horizontal categories, vertical game rail, and SAVEDATA backups.',
  },
  {
    id: 'mgba',
    name: 'mGBA',
    consoleName: 'Game Boy / GBC / GBA',
    shortConsole: 'GB / GBC / GBA',
    uiTheme: 'gba-bezel',
    uiLabel: 'GBA Handheld Bezel',
    releaseYear: '1989 / 2001',
    extensions: ['.gba', '.gbc', '.gb', '.zip'],
    description: 'Handheld GBA SP dark-slate bezel, cartridge slot list, and .sav backups.',
  },
  {
    id: 'melonds',
    name: 'melonDS',
    consoleName: 'Nintendo DS / DSi',
    shortConsole: 'NDS / DSi',
    uiTheme: 'ds-dual',
    uiLabel: 'DS Dual-Screen UI',
    releaseYear: '2004',
    extensions: ['.nds', '.dsi', '.zip'],
    description: 'Dual-panel ceramic & charcoal DS screens with touch-grid cartridge selection.',
  },
  {
    id: 'mesen',
    name: 'Mesen',
    consoleName: 'NES / SNES / GB / PC Engine',
    shortConsole: 'NES / PCE',
    uiTheme: 'nes-crimson',
    uiLabel: 'NES Crimson Deck',
    releaseYear: '1985',
    extensions: ['.nes', '.fds', '.sfc', '.smc', '.gb', '.gbc', '.pce', '.zip'],
    description: 'Classic dark-grey & crimson cartridge deck with SRAM save backups.',
  },
  {
    id: 'bsnes',
    name: 'bsnes',
    consoleName: 'SNES / Super Famicom',
    shortConsole: 'SNES',
    uiTheme: 'snes-deck',
    uiLabel: 'SNES Matte Deck',
    releaseYear: '1990',
    extensions: ['.sfc', '.smc', '.zip'],
    description: 'Classic SNES matte-grey & lavender cartridge deck with .srm backups.',
  },
]

export const EMULATOR_CONSOLE_BY_ID = Object.fromEntries(
  EMULATOR_CONSOLES.map((c) => [c.id, c])
)

const KNOWN_EMULATOR_IDS = new Set(EMULATOR_CONSOLES.map((c) => c.id))

export function getEmulatorIdForGame(game) {
  if (!game) return null
  const sources = Array.isArray(game.sources) ? game.sources : []
  for (const src of sources) {
    const idSource = String(src?.idSource || src?.id_source || '').toLowerCase()
    if (idSource.startsWith('emulator:')) {
      return idSource.slice('emulator:'.length)
    }
    const storeName = String(src?.sourceName || src?.source_name || '').toLowerCase()
    if (KNOWN_EMULATOR_IDS.has(storeName)) {
      return storeName
    }
  }
  return null
}

export function isEmulatorGame(game) {
  return Boolean(getEmulatorIdForGame(game))
}

export function getRomExtensionLabel(game) {
  const args = String(game?.launch_arguments || '')
  const match = args.match(/\.([a-z0-9]{2,4})["']?\s*$/i)
  return match ? match[1].toUpperCase() : 'ROM'
}
