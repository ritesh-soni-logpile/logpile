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
]

export const EMULATOR_CONSOLE_BY_ID = Object.fromEntries(
  EMULATOR_CONSOLES.map((c) => [c.id, c])
)

export function getEmulatorIdForGame(game) {
  if (!game) return null
  const sources = Array.isArray(game.sources) ? game.sources : []
  for (const src of sources) {
    const idSource = String(src?.idSource || src?.id_source || '').toLowerCase()
    if (idSource.startsWith('emulator:')) {
      return idSource.slice('emulator:'.length)
    }
    const storeName = String(src?.sourceName || src?.source_name || '').toLowerCase()
    if (storeName === 'pcsx2' || storeName === 'dolphin' || storeName === 'ppsspp') {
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
