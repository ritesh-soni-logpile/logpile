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
  {
    id: 'rmg',
    name: 'RMG',
    consoleName: 'Nintendo 64',
    shortConsole: 'N64',
    uiTheme: 'n64-deck',
    uiLabel: 'N64 Charcoal Deck',
    releaseYear: '1996',
    extensions: ['.z64', '.n64', '.v64', '.zip'],
    description: 'Charcoal N64 cartridge deck with primary-color controller accents.',
  },
  {
    id: 'stella',
    name: 'Stella',
    consoleName: 'Atari 2600',
    shortConsole: '2600',
    uiTheme: 'atari-woodgrain',
    uiLabel: '2600 Woodgrain Deck',
    releaseYear: '1977',
    extensions: ['.a26', '.bin', '.zip'],
    description: 'Walnut woodgrain & brushed metal Atari 2600 cartridge console.',
  },
  {
    id: 'a7800',
    name: 'a7800',
    consoleName: 'Atari 7800',
    shortConsole: '7800',
    uiTheme: 'atari-7800',
    uiLabel: '7800 ProSystem Deck',
    releaseYear: '1986',
    extensions: ['.a78', '.bin', '.zip'],
    description: 'Black & brushed silver ProSystem deck for Atari 7800 cartridges.',
  },
  {
    id: 'handy',
    name: 'Handy',
    consoleName: 'Atari Lynx',
    shortConsole: 'Lynx',
    uiTheme: 'lynx-handheld',
    uiLabel: 'Lynx Handheld Bezel',
    releaseYear: '1989',
    extensions: ['.lnx', '.zip'],
    description: 'Dark-slate Lynx handheld bezel with amber LED cartridge list.',
  },
  {
    id: 'altirra',
    name: 'Altirra',
    consoleName: 'Atari 8-bit / 5200',
    shortConsole: 'Atari 800 / 5200',
    uiTheme: 'altirra-amber',
    uiLabel: '800XL Cream & Brown Deck',
    releaseYear: '1979 / 1982',
    extensions: ['.atr', '.xex', '.a52', '.car', '.bin', '.zip'],
    description: 'Classic Atari 800XL cream & brown computer deck for disks and carts.',
  },
  {
    id: 'duckstation',
    name: 'DuckStation',
    consoleName: 'PlayStation 1',
    shortConsole: 'PS1',
    uiTheme: 'ps1-bios',
    uiLabel: 'PS1 Classic Grey Deck',
    releaseYear: '1994',
    extensions: ['.chd', '.cue', '.pbp', '.m3u', '.iso', '.bin'],
    description: '1994 PlayStation grey deck with multi-disc .m3u and memory card backups.',
  },
  {
    id: 'lime3ds',
    name: 'Lime 3DS',
    consoleName: 'Nintendo 3DS',
    shortConsole: '3DS',
    uiTheme: '3ds-home',
    uiLabel: '3DS Home Menu',
    releaseYear: '2011',
    extensions: ['.3ds', '.cci', '.cia', '.cxi', '.zip'],
    description: 'Crisp ice-blue 3DS Home Menu with SDMC save backups.',
  },
  {
    id: 'cemu',
    name: 'Cemu',
    consoleName: 'Wii U',
    shortConsole: 'Wii U',
    uiTheme: 'wiiu-gamepad',
    uiLabel: 'Wii U GamePad Deck',
    releaseYear: '2012',
    extensions: ['.wua', '.wux', '.wud', '.rpx', '.zip'],
    description: 'Glossy Wii U GamePad deck with mlc01 save path mapping.',
  },
  {
    id: 'retroarch',
    name: 'RetroArch',
    consoleName: 'RetroArch Multi-Core',
    shortConsole: 'RetroArch',
    uiTheme: 'retroarch-ozone',
    uiLabel: 'Ozone Multi-Core',
    releaseYear: '2010',
    extensions: ['.lpl', '.zip', '.7z', '.md', '.gen', '.smd', '.sms', '.gg', '.pce'],
    description: 'Ozone dark-slate multi-core launcher with playlist & core support.',
  },
  {
    id: 'ares',
    name: 'ares',
    consoleName: 'Multi-System (Genesis / Saturn / Neo Geo)',
    shortConsole: 'ares',
    uiTheme: 'ares-sega',
    uiLabel: 'Sega & Multi-System Deck',
    releaseYear: '2020',
    extensions: ['.md', '.gen', '.smd', '.sms', '.gg', '.32x', '.chd', '.cue', '.ngp', '.ngc', '.zip'],
    description: 'Obsidian & cobalt-blue deck for Sega Genesis, Saturn, Neo Geo & more.',
  },
  {
    id: 'bigpemu',
    name: 'BigPEmu',
    consoleName: 'Atari Jaguar',
    shortConsole: 'Jaguar',
    uiTheme: 'jaguar-red',
    uiLabel: 'Jaguar Crimson Deck',
    releaseYear: '1993',
    extensions: ['.j64', '.jag', '.abs', '.cof', '.rom', '.zip'],
    description: '1993 Atari Jaguar matte-black & crimson cartridge deck.',
  },
  {
    id: 'xemu',
    name: 'xemu',
    consoleName: 'Original Xbox',
    shortConsole: 'Xbox',
    uiTheme: 'xbox-og',
    uiLabel: 'OG Xbox Green Ring',
    releaseYear: '2001',
    extensions: ['.iso', '.xiso'],
    description: 'Original Xbox matte-black & neon-green dashboard for .xiso/.iso.',
  },
  {
    id: 'xenia',
    name: 'Xenia Canary',
    consoleName: 'Xbox 360',
    shortConsole: 'Xbox 360',
    uiTheme: 'xbox360-blades',
    uiLabel: 'Xbox 360 Blades Deck',
    releaseYear: '2005',
    extensions: ['.iso', '.xex', '.zar'],
    description: 'Xbox 360 silver & lime-green blades deck for .iso/.xex/.zar.',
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
