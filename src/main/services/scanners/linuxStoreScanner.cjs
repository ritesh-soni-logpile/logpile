const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const vdf = require('vdf-parser')
const { normalizeCanonicalTitle } = require('../titleNormalizer.cjs')
const { artworkUrls, emitProgress } = require('./scannerUtils.cjs')

function safeReadText(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8')
  } catch {
    return ''
  }
}

function safeReadJson(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8')
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function scanLinuxSteam(steamRoots = []) {
  const records = []
  const seenAppIds = new Set()

  for (const root of steamRoots) {
    if (!root || !fs.existsSync(root)) continue
    const libVdfPath = path.join(root, 'steamapps', 'libraryfolders.vdf')
    const libPaths = new Set([root])

    if (fs.existsSync(libVdfPath)) {
      try {
        const parsed = vdf.parse(safeReadText(libVdfPath))
        const folders = parsed?.libraryfolders || parsed?.LibraryFolders || {}
        for (const val of Object.values(folders)) {
          if (val && typeof val === 'object' && val.path && fs.existsSync(val.path)) {
            libPaths.add(val.path)
          }
        }
      } catch {}
    }

    for (const libPath of libPaths) {
      const steamappsDir = path.join(libPath, 'steamapps')
      if (!fs.existsSync(steamappsDir)) continue
      let files = []
      try {
        files = fs.readdirSync(steamappsDir)
      } catch {
        continue
      }

      for (const file of files) {
        if (!/^appmanifest_\d+\.acf$/i.test(file)) continue
        try {
          const parsed = vdf.parse(safeReadText(path.join(steamappsDir, file)))
          const appState = parsed?.AppState || parsed?.appstate
          if (!appState?.appid || !appState?.name || !appState?.installdir) continue
          const appId = String(appState.appid).trim()
          if (seenAppIds.has(appId)) continue
          seenAppIds.add(appId)
          if (/^(Steamworks Common|Proton|Steam Linux Runtime)/i.test(appState.name)) continue

          const installPath = path.join(steamappsDir, 'common', String(appState.installdir))
          const { coverUrl, heroUrl } = artworkUrls(appId)
          records.push({
            title: String(appState.name).trim(),
            canonicalTitle: normalizeCanonicalTitle(appState.name),
            platform: 'steam',
            platformGameId: appId,
            launchUri: `steam://rungameid/${appId}`,
            installPath,
            installSizeBytes: Number(appState.SizeOnDisk || 0) || 0,
            isInstalled: true,
            coverUrl,
            heroUrl,
          })
        } catch {}
      }
    }
  }
  return records
}

function scanHeroicConfigDirs(heroicDirs = []) {
  const records = []
  const seenKeys = new Set()

  for (const hDir of heroicDirs) {
    if (!hDir || !fs.existsSync(hDir)) continue

    // Epic (legendary)
    const legendaryPath = path.join(hDir, 'legendaryConfig', 'legendary', 'installed.json')
    const legJson = safeReadJson(legendaryPath)
    if (legJson && typeof legJson === 'object') {
      for (const [appName, entry] of Object.entries(legJson)) {
        if (!entry || typeof entry !== 'object' || !entry.install_path) continue
        const key = `epic:${appName}`
        if (seenKeys.has(key)) continue
        seenKeys.add(key)
        const title = String(entry.title || appName).trim()
        records.push({
          title,
          canonicalTitle: normalizeCanonicalTitle(title),
          platform: 'epic',
          platformGameId: String(appName),
          launchUri: `heroic://launch/legendary/${appName}`,
          installPath: entry.install_path,
          installSizeBytes: Number(entry.install_size || 0) || 0,
          isInstalled: true,
        })
      }
    }

    // GOG (gog_store/installed.json)
    const gogPath = path.join(hDir, 'gog_store', 'installed.json')
    const gogJson = safeReadJson(gogPath)
    const gogList = Array.isArray(gogJson?.installed) ? gogJson.installed : []
    for (const entry of gogList) {
      if (!entry || !entry.appName || !entry.install_path) continue
      const key = `gog:${entry.appName}`
      if (seenKeys.has(key)) continue
      seenKeys.add(key)
      const title = String(entry.title || path.basename(entry.install_path) || entry.appName).trim()
      records.push({
        title,
        canonicalTitle: normalizeCanonicalTitle(title),
        platform: 'gog',
        platformGameId: String(entry.appName),
        launchUri: `heroic://launch/gog/${entry.appName}`,
        installPath: entry.install_path,
        installSizeBytes: 0,
        isInstalled: true,
      })
    }

    // Amazon (nile_config/installed.json or array)
    const nilePath = path.join(hDir, 'nile_config', 'installed.json')
    const nileJson = safeReadJson(nilePath)
    const nileList = Array.isArray(nileJson) ? nileJson : []
    for (const entry of nileList) {
      if (!entry || !entry.id || !entry.path) continue
      const key = `amazon:${entry.id}`
      if (seenKeys.has(key)) continue
      seenKeys.add(key)
      const title = String(entry.title || path.basename(entry.path) || entry.id).trim()
      records.push({
        title,
        canonicalTitle: normalizeCanonicalTitle(title),
        platform: 'amazon',
        platformGameId: String(entry.id),
        launchUri: `heroic://launch/nile/${entry.id}`,
        installPath: entry.path,
        installSizeBytes: Number(entry.size || 0) || 0,
        isInstalled: true,
      })
    }
  }
  return records
}

function scanLutrisConfigs(lutrisDirs = []) {
  const records = []
  const seen = new Set()
  for (const dir of lutrisDirs) {
    if (!dir || !fs.existsSync(dir)) continue
    let files = []
    try {
      files = fs.readdirSync(dir).filter((f) => /\.ya?ml$/i.test(f))
    } catch {
      continue
    }
    for (const file of files) {
      const content = safeReadText(path.join(dir, file))
      const slug = file.replace(/\.ya?ml$/i, '').replace(/-\d+$/, '')
      const nameMatch = content.match(/^name:\s*(.+)$/m)
      const dirMatch = content.match(/^\s*dir:\s*(.+)$/m) || content.match(/^\s*working_dir:\s*(.+)$/m)
      const exeMatch = content.match(/^\s*exe:\s*(.+)$/m)
      const title = (nameMatch ? nameMatch[1] : slug).replace(/^['"]|['"]$/g, '').trim()
      if (!title || seen.has(slug)) continue
      seen.add(slug)
      const exePath = exeMatch ? exeMatch[1].replace(/^['"]|['"]$/g, '').trim() : ''
      const installPath = dirMatch
        ? dirMatch[1].replace(/^['"]|['"]$/g, '').trim()
        : (exePath ? path.dirname(exePath) : '')
      records.push({
        title,
        canonicalTitle: normalizeCanonicalTitle(title),
        platform: 'lutris',
        platformGameId: slug,
        launchUri: `lutris:rungame/${slug}`,
        installPath: installPath || dir,
        executablePath: exePath || null,
        isInstalled: true,
      })
    }
  }
  return records
}

function scanBottlesDirs(bottlesDirs = []) {
  const records = []
  for (const root of bottlesDirs) {
    if (!root || !fs.existsSync(root)) continue
    let entries = []
    try {
      entries = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory())
    } catch {
      continue
    }
    for (const entry of entries) {
      const bottleDir = path.join(root, entry.name)
      const ymlPath = path.join(bottleDir, 'bottle.yml')
      if (!fs.existsSync(ymlPath)) continue
      const yml = safeReadText(ymlPath)
      const nameMatch = yml.match(/^Name:\s*(.+)$/m)
      const bottleName = (nameMatch ? nameMatch[1] : entry.name).replace(/^['"]|['"]$/g, '').trim()
      const envMatch = yml.match(/^Environment:\s*(.+)$/m)
      const env = envMatch ? envMatch[1].trim() : ''
      if (env && !/gaming/i.test(env) && !/External_Programs:/m.test(yml)) continue

      // Parse External_Programs entries if present
      const progMatches = [...yml.matchAll(/^\s{2,}([a-zA-Z0-9_-]+):\s*\r?\n(?:[\s\S]*?)^\s+executable:\s*(.+)$/gm)]
      for (const m of progMatches) {
        const progName = m[1].trim()
        const exe = m[2].replace(/^['"]|['"]$/g, '').trim()
        if (!progName || !exe) continue
        records.push({
          title: `${progName} (${bottleName})`,
          canonicalTitle: normalizeCanonicalTitle(progName),
          platform: 'bottles',
          platformGameId: `${entry.name}:${progName}`,
          installPath: bottleDir,
          executablePath: exe,
          isInstalled: true,
        })
      }
    }
  }
  return records
}

function scanFlatpakDesktopGames(appDirs = []) {
  const records = []
  const seenIds = new Set()
  for (const dir of appDirs) {
    if (!dir || !fs.existsSync(dir)) continue
    let files = []
    try {
      files = fs.readdirSync(dir).filter((f) => f.endsWith('.desktop'))
    } catch {
      continue
    }
    for (const file of files) {
      const content = safeReadText(path.join(dir, file))
      const catMatch = content.match(/^Categories=(.+)$/m)
      if (!catMatch || !/(?:^|;)Game(?:;|$)/i.test(catMatch[1])) continue
      const appId = file.replace(/\.desktop$/i, '')
      if (seenIds.has(appId)) continue
      seenIds.add(appId)
      const nameMatch = content.match(/^Name=(.+)$/m)
      const title = (nameMatch ? nameMatch[1] : appId).trim()
      if (/^(Steam|Heroic|Lutris|Bottles|RetroArch|ES-DE|PCSX2|Dolphin|PPSSPP|RPCS3|Vita3K|Cemu|DuckStation|mGBA|melonDS|Mesen|bsnes|xemu)/i.test(title)) continue
      records.push({
        title,
        canonicalTitle: normalizeCanonicalTitle(title),
        platform: 'flatpak',
        platformGameId: appId,
        executablePath: 'flatpak',
        launchArguments: `run ${appId}`,
        installPath: dir,
        isInstalled: true,
      })
    }
  }
  return records
}

async function scanLinuxStores(onProgress, options = {}) {
  if (!options.forceMock && process.platform !== 'linux') return []
  emitProgress(onProgress, { source: 'linux', phase: 'scanning', current: 0, total: 1, message: 'Scanning Linux storefronts (Steam, Heroic, Lutris, Bottles, Flatpak)...' })

  const home = options.homeDir || os.homedir()
  const steamRoots = options.steamRoots || [
    path.join(home, '.local', 'share', 'Steam'),
    path.join(home, '.steam', 'steam'),
    path.join(home, '.var', 'app', 'com.valvesoftware.Steam', '.local', 'share', 'Steam'),
  ]
  const heroicDirs = options.heroicDirs || [
    path.join(home, '.config', 'heroic'),
    path.join(home, '.var', 'app', 'com.heroicgameslauncher.hgl', 'config', 'heroic'),
  ]
  const lutrisDirs = options.lutrisDirs || [
    path.join(home, '.config', 'lutris', 'games'),
    path.join(home, '.local', 'share', 'lutris', 'games'),
  ]
  const bottlesDirs = options.bottlesDirs || [
    path.join(home, '.local', 'share', 'bottles', 'bottles'),
    path.join(home, '.var', 'app', 'com.usebottles.bottles', 'data', 'bottles', 'bottles'),
  ]
  const flatpakDirs = options.flatpakDirs || [
    path.join(home, '.local', 'share', 'flatpak', 'exports', 'share', 'applications'),
    '/var/lib/flatpak/exports/share/applications',
  ]

  const records = [
    ...scanLinuxSteam(steamRoots),
    ...scanHeroicConfigDirs(heroicDirs),
    ...scanLutrisConfigs(lutrisDirs),
    ...scanBottlesDirs(bottlesDirs),
    ...scanFlatpakDesktopGames(flatpakDirs),
  ]

  emitProgress(onProgress, { source: 'linux', phase: 'complete', current: records.length, total: records.length })
  return records
}

module.exports = {
  scanLinuxSteam,
  scanHeroicConfigDirs,
  scanLutrisConfigs,
  scanBottlesDirs,
  scanFlatpakDesktopGames,
  scanLinuxStores,
}
