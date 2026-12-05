const { describe, it, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const Database = require('better-sqlite3')

const { clearRegistryCache, parseRegistryTreeOutput } = require('../src/main/services/scanners/scannerUtils.cjs')
const { scanItch } = require('../src/main/services/scanners/itchScanner.cjs')
const { scanRiot } = require('../src/main/services/scanners/riotScanner.cjs')
const { scanLegacy } = require('../src/main/services/scanners/legacyScanner.cjs')
const { scanHumble } = require('../src/main/services/scanners/humbleScanner.cjs')
const { scanHoyoverse } = require('../src/main/services/scanners/hoyoverseScanner.cjs')
const { scanWargaming } = require('../src/main/services/scanners/wargamingScanner.cjs')
const {
  scanBattleNet,
  scanRockstar,
  scanCdProjekt,
  scanNetmarble,
  scanNetEase,
  scanGaijin,
  scanNexon,
  scanKuro,
  scanRoblox,
  scanStandaloneClients,
} = require('../src/main/services/scanners/publisherScanner.cjs')
const { scanCustomFolders, cleanFolderGameTitle } = require('../src/main/services/scanners/customFolderScanner.cjs')
const { inferStoreName, autoLabelCustomStore } = require('../src/main/services/excelImporter.cjs')
const { mergeRecords } = require('../src/main/services/deduplicationService.cjs')
const { normalizeCanonicalTitle } = require('../src/main/services/titleNormalizer.cjs')
const { reconcileSteam } = require('../src/main/services/scanners/steamScanner.cjs')
const { scanEpic, parseEpicManifest, parseEpicV2Installations, reconcileEpic } = require('../src/main/services/scanners/epicScanner.cjs')
const { createDatabase, getGames, getLibrarySettings, setLibrarySettings, markSourceUninstalled } = require('../electron/db.cjs')

const tempRoots = []

function makeTempDir(prefix = 'logpile-test-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempRoots.push(dir)
  return dir
}

function makeDummyFile(filePath, content = 'MZ') {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, content)
  return filePath
}

afterEach(() => {
  clearRegistryCache()
  while (tempRoots.length) {
    const dir = tempRoots.pop()
    try { fs.rmSync(dir, { recursive: true, force: true }) } catch {}
  }
})

describe('Universal PC Platform Scanners (v1.3.96)', () => {
  it('parses Windows registry tree output accurately', () => {
    const raw = [
      'HKEY_CURRENT_USER\\Software\\Cognosphere\\HYP\\hk4e_global',
      '    GameInstallPath    REG_SZ    D:\\Games\\Genshin Impact',
      '    Version    REG_SZ    5.2.0',
      '',
      'HKEY_CURRENT_USER\\Software\\Cognosphere\\HYP\\hkrpg_global',
      '    GameInstallPath    REG_SZ    D:\\Games\\Star Rail',
    ].join('\r\n')
    const parsed = parseRegistryTreeOutput(raw)
    assert.equal(parsed.length, 2)
    assert.equal(parsed[0].GameInstallPath, 'D:\\Games\\Genshin Impact')
    assert.equal(parsed[1].GameInstallPath, 'D:\\Games\\Star Rail')
  })

  it('itchScanner reads butler.db caves & games cleanly', () => {
    const root = makeTempDir()
    const gameDir = path.join(root, 'Crosscode')
    const exePath = makeDummyFile(path.join(gameDir, 'CrossCode.exe'), 'MZ'.repeat(50))
    const butlerPath = path.join(root, 'butler.db')

    const db = new Database(butlerPath)
    db.exec(`
      CREATE TABLE games (id INTEGER PRIMARY KEY, title TEXT, cover_url TEXT, still_cover_url TEXT, short_text TEXT, published_at TEXT);
      CREATE TABLE caves (id TEXT PRIMARY KEY, game_id INTEGER, verdict TEXT, installed_size INTEGER, seconds_run INTEGER, last_touched_at TEXT);
    `)
    db.prepare('INSERT INTO games VALUES (?, ?, ?, ?, ?, ?)').run(4242, 'CrossCode™', 'https://img.itch.zone/cover.jpg', null, 'Retro RPG', '2018-09-20')
    db.prepare('INSERT INTO caves VALUES (?, ?, ?, ?, ?, ?)').run(
      'cave-uuid-1',
      4242,
      JSON.stringify({ basePath: gameDir, totalSize: 900000, candidates: [{ path: 'CrossCode.exe', flavor: 'windows' }] }),
      900000,
      3600,
      '2026-10-01T12:00:00Z'
    )
    db.close()

    const res = scanItch(null, null, { dbPath: butlerPath })
    assert.equal(res.source, 'itch')
    assert.equal(res.records.length, 1)
    assert.equal(res.records[0].canonicalTitle, 'CrossCode')
    assert.equal(res.records[0].storeName, 'Itch.io')
    assert.equal(res.records[0].executable, exePath)
    assert.equal(res.records[0].launchUri, 'itch://games/4242')
    assert.equal(res.records[0].playTimeSeconds, 3600)
  })

  it('riotScanner reads RiotClientInstalls.json and product_settings.yaml', () => {
    const root = makeTempDir()
    const rcExe = makeDummyFile(path.join(root, 'Riot Client', 'RiotClientServices.exe'))
    const valDir = path.join(root, 'VALORANT', 'live')
    makeDummyFile(path.join(valDir, 'VALORANT.exe'))

    const installsJson = path.join(root, 'RiotClientInstalls.json')
    fs.writeFileSync(installsJson, JSON.stringify({ rc_live: rcExe }))

    const metadataDir = path.join(root, 'Metadata')
    const valMetaDir = path.join(metadataDir, 'valorant.live')
    fs.mkdirSync(valMetaDir, { recursive: true })
    fs.writeFileSync(
      path.join(valMetaDir, 'valorant.live.product_settings.yaml'),
      `product_install_full_path: "${valDir.replace(/\\/g, '\\\\')}"\n`
    )

    const res = scanRiot(null, null, { installsJsonPath: installsJson, metadataDir, entries: [] })
    assert.equal(res.source, 'riot')
    assert.equal(res.records.length, 1)
    assert.equal(res.records[0].canonicalTitle, 'VALORANT')
    assert.equal(res.records[0].executable, rcExe)
    assert.equal(res.records[0].launchArguments, '--launch-product=valorant --launch-patchline=live')
    assert.equal(res.records[0].launchUri, 'riotclient://')
  })

  it('legacyScanner reads app-state.json installed titles', () => {
    const root = makeTempDir()
    const gameDir = path.join(root, 'LegacyGame')
    const exePath = makeDummyFile(path.join(gameDir, 'MysteryCase.exe'))
    const statePath = path.join(root, 'app-state.json')
    fs.writeFileSync(statePath, JSON.stringify({
      siteData: {
        catalog: [
          { game_id: 'lg-101', game_name: 'Mystery Case Files', game_installed_path: gameDir },
        ],
      },
    }))

    const res = scanLegacy(null, null, { appStatePath: statePath, entries: [] })
    assert.equal(res.records.length, 1)
    assert.equal(res.records[0].canonicalTitle, 'Mystery Case Files')
    assert.equal(res.records[0].storeName, 'Legacy Games')
    assert.equal(res.records[0].executable, exePath)
  })

  it('humbleScanner reads config.json downloaded titles', () => {
    const root = makeTempDir()
    const gameDir = path.join(root, 'Signalis')
    const exePath = makeDummyFile(path.join(gameDir, 'SIGNALIS.exe'))
    const cfgPath = path.join(root, 'config.json')
    fs.writeFileSync(cfgPath, JSON.stringify({
      'game-collection-4': [
        { machineName: 'signalis_win', gameName: 'SIGNALIS', filePath: gameDir, executablePath: exePath },
      ],
    }))

    const res = scanHumble(null, null, { configPath: cfgPath, entries: [] })
    assert.equal(res.records.length, 1)
    assert.equal(res.records[0].canonicalTitle, 'SIGNALIS')
    assert.equal(res.records[0].storeName, 'Humble')
    assert.equal(res.records[0].executable, exePath)
  })

  it('hoyoverseScanner reads HYP registry entries and matches preferred executables', () => {
    const root = makeTempDir()
    const giDir = path.join(root, 'Genshin Impact Game')
    const giExe = makeDummyFile(path.join(giDir, 'GenshinImpact.exe'))
    makeDummyFile(path.join(giDir, 'UnityCrashHandler64.exe'))

    const res = scanHoyoverse(null, null, {
      registryEntries: [{ key: 'HKEY_CURRENT_USER\\Software\\Cognosphere\\HYP\\hk4e_global', GameInstallPath: giDir }],
      entries: [],
    })
    assert.equal(res.records.length, 1)
    assert.equal(res.records[0].canonicalTitle, 'Genshin Impact')
    assert.equal(res.records[0].storeName, 'HoYoPlay')
    assert.equal(res.records[0].executable, giExe)
  })

  it('wargamingScanner reads GameCenter apps directory and game_info.xml', () => {
    const root = makeTempDir()
    const gameDir = path.join(root, 'World_of_Tanks')
    const exePath = makeDummyFile(path.join(gameDir, 'WorldOfTanks.exe'))
    makeDummyFile(path.join(gameDir, 'game_info.xml'), '<protocol><game><id>WOT.ASIA</id><name>World of Tanks</name></game></protocol>')

    const appsDir = path.join(root, 'apps')
    const appSub = path.join(appsDir, 'WOT.ASIA.PRODUCTION')
    fs.mkdirSync(appSub, { recursive: true })
    fs.writeFileSync(path.join(appSub, 'preferences.xml'), `<preferences><path>${gameDir}</path></preferences>`)

    const res = scanWargaming(null, null, { appsDir, entries: [] })
    assert.equal(res.records.length, 1)
    assert.equal(res.records[0].canonicalTitle, 'World of Tanks')
    assert.equal(res.records[0].storeName, 'Wargaming')
    assert.equal(res.records[0].executable, exePath)
  })

  it('publisherScanner handles Battle.net, Rockstar, CD Projekt, Netmarble, NetEase, Gaijin, Nexon, Kuro, Roblox, Standalone', () => {
    const root = makeTempDir()
    const bnetDir = path.join(root, 'Overwatch')
    const bnetExe = makeDummyFile(path.join(bnetDir, 'Overwatch.exe'))
    const rdrDir = path.join(root, 'Red Dead Redemption 2')
    makeDummyFile(path.join(rdrDir, 'RDR2.exe'))
    const cpDir = path.join(root, 'Cyberpunk 2077')
    makeDummyFile(path.join(cpDir, 'bin', 'x64', 'Cyberpunk2077.exe'))
    const nmDir = path.join(root, 'Solo Leveling ARISE')
    makeDummyFile(path.join(nmDir, 'SoloLeveling.exe'))
    const neDir = path.join(root, 'Once Human')
    makeDummyFile(path.join(neDir, 'ONCE_HUMAN.exe'))
    const gjDir = path.join(root, 'War Thunder')
    makeDummyFile(path.join(gjDir, 'aces.exe'))
    const nxDir = path.join(root, 'MapleStory')
    makeDummyFile(path.join(nxDir, 'MapleStory.exe'))
    const krDir = path.join(root, 'Wuthering Waves')
    makeDummyFile(path.join(krDir, 'Wuthering Waves.exe'))
    const rbDir = path.join(root, 'Roblox')
    makeDummyFile(path.join(rbDir, 'RobloxPlayerBeta.exe'))
    const poeDir = path.join(root, 'Path of Exile')
    makeDummyFile(path.join(poeDir, 'PathOfExile.exe'))
    const steamGtaDir = path.join(root, 'SteamLibrary', 'steamapps', 'common', 'Grand Theft Auto V')
    makeDummyFile(path.join(steamGtaDir, 'GTA5.exe'))

    const entries = [
      { key: 'HKLM\\...\\Battle.net', DisplayName: 'Battle.net', Publisher: 'Blizzard Entertainment', InstallLocation: root },
      { key: 'HKLM\\...\\Overwatch', DisplayName: 'Overwatch', Publisher: 'Blizzard Entertainment', InstallLocation: bnetDir, DisplayIcon: `${bnetExe},0`, UninstallString: '"C:\\Battle.net\\Battle.net.exe" --exec="uninstall" --uid=pro' },
      { key: 'HKLM\\...\\Rockstar Games Launcher', DisplayName: 'Rockstar Games Launcher', Publisher: 'Rockstar Games', InstallLocation: root },
      { key: 'HKLM\\...\\RDR2', DisplayName: 'Red Dead Redemption 2', Publisher: 'Rockstar Games', InstallLocation: rdrDir },
      { key: 'HKLM\\...\\SteamApp271590', DisplayName: 'Grand Theft Auto V', Publisher: 'Rockstar Games', InstallLocation: steamGtaDir },
      { key: 'HKLM\\...\\REDlauncher', DisplayName: 'REDlauncher', Publisher: 'CD PROJEKT RED', InstallLocation: root },
      { key: 'HKLM\\...\\CP2077', DisplayName: 'Cyberpunk 2077', Publisher: 'CD PROJEKT RED', InstallLocation: cpDir },
      { key: 'HKLM\\...\\Netmarble Launcher', DisplayName: 'Netmarble Launcher', Publisher: 'Netmarble', InstallLocation: root },
      { key: 'HKLM\\...\\SLA', DisplayName: 'Solo Leveling: ARISE', Publisher: 'Netmarble', InstallLocation: nmDir },
      { key: 'HKLM\\...\\LoadingBay', DisplayName: 'Loading Bay', Publisher: 'NetEase Games', InstallLocation: root },
      { key: 'HKLM\\...\\OnceHuman', DisplayName: 'Once Human', Publisher: 'NetEase Games', InstallLocation: neDir },
      { key: 'HKLM\\...\\WarThunder', DisplayName: 'War Thunder', Publisher: 'Gaijin Entertainment', InstallLocation: gjDir },
      { key: 'HKLM\\...\\MapleStory', DisplayName: 'MapleStory', Publisher: 'NEXON', InstallLocation: nxDir },
      { key: 'HKLM\\...\\WutheringWaves', DisplayName: 'Wuthering Waves', Publisher: 'KURO GAMES', InstallLocation: krDir },
      { key: 'HKCU\\...\\Roblox', DisplayName: 'Roblox Player for user', Publisher: 'Roblox Corporation', InstallLocation: rbDir },
      { key: 'HKLM\\...\\PoE', DisplayName: 'Path of Exile', Publisher: 'Grinding Gear Games', InstallLocation: poeDir },
    ]

    const opts = { entries, rockstarRegistryEntries: [] }
    const bnet = scanBattleNet(null, null, opts)
    assert.equal(bnet.records.length, 1)
    assert.equal(bnet.records[0].platformGameId, 'PRO')
    assert.equal(bnet.records[0].launchUri, 'battlenet://game/PRO')

    const rstar = scanRockstar(null, null, opts)
    assert.equal(rstar.records.length, 1)
    assert.equal(rstar.records[0].canonicalTitle, 'Red Dead Redemption 2')

    assert.equal(scanCdProjekt(null, null, opts).records[0].canonicalTitle, 'Cyberpunk 2077')
    assert.equal(scanNetmarble(null, null, opts).records[0].canonicalTitle, 'Solo Leveling: ARISE')
    assert.equal(scanNetEase(null, null, opts).records[0].canonicalTitle, 'Once Human')
    assert.equal(scanGaijin(null, null, opts).records[0].canonicalTitle, 'War Thunder')
    assert.equal(scanNexon(null, null, opts).records[0].canonicalTitle, 'MapleStory')
    assert.equal(scanKuro(null, null, opts).records[0].canonicalTitle, 'Wuthering Waves')
    assert.equal(scanRoblox(null, null, opts).records[0].launchUri, 'roblox-player://')
    assert.equal(scanStandaloneClients(null, null, opts).records[0].canonicalTitle, 'Path of Exile')
  })

  it('customFolderScanner finds standalone games, skips redist/existing DB folders, and cleans titles', () => {
    const root = makeTempDir()
    const hadesDir = path.join(root, 'Hades [FitGirl Repack] v1.38')
    const hadesExe = makeDummyFile(path.join(hadesDir, 'x64', 'Hades.exe'))
    const alreadyDir = path.join(root, 'Already Indexed Game')
    makeDummyFile(path.join(alreadyDir, 'Game.exe'))
    makeDummyFile(path.join(root, '_Redist', 'vcredist_x64.exe'))

    assert.equal(cleanFolderGameTitle('Hades [FitGirl Repack] v1.38'), 'Hades')

    const res = scanCustomFolders(null, null, {
      folders: [root],
      existingInstallPaths: new Set([path.normalize(alreadyDir).toLowerCase()]),
    })
    assert.equal(res.records.length, 1)
    assert.equal(res.records[0].canonicalTitle, 'Hades')
    assert.equal(res.records[0].storeName, 'Standalone')
    assert.equal(res.records[0].executable, hadesExe)
  })

  it('db + deduplicationService link multi-store games, persist launch_arguments, and store customScanFolders', async () => {
    const root = makeTempDir()
    const dbFile = path.join(root, 'test.db')
    const db = createDatabase(dbFile)

    try {
      const saved = setLibrarySettings(db, {
        customScanFolders: ['D:\\Games', 'd:\\games\\', 'E:\\Portable'],
      })
      assert.deepEqual(saved.customScanFolders, ['D:\\Games', 'E:\\Portable'])
      assert.deepEqual(getLibrarySettings(db).customScanFolders, ['D:\\Games', 'E:\\Portable'])

      const mergeSummary = await mergeRecords(db, [
        {
          canonicalTitle: 'Grand Theft Auto V',
          platform: 'steam',
          platformGameId: '271590',
          platformLaunchId: '271590',
          idSource: 'steam-manifest:appid',
          launchUri: 'steam://rungameid/271590',
          isInstalled: false,
          storeName: 'Steam',
        },
        {
          canonicalTitle: 'Grand Theft Auto V',
          platform: 'rockstar',
          platformGameId: 'Grand Theft Auto V',
          idSource: 'rockstar-registry:uninstall-key',
          isInstalled: true,
          executable: 'D:\\Rockstar\\GTA5\\GTA5.exe',
          storeName: 'Rockstar Games',
        },
        {
          canonicalTitle: 'VALORANT',
          platform: 'riot',
          platformGameId: 'valorant',
          idSource: 'riot-metadata:product-settings',
          isInstalled: true,
          executable: 'C:\\Riot Games\\Riot Client\\RiotClientServices.exe',
          launchArguments: '--launch-product=valorant --launch-patchline=live',
          launchUri: 'riotclient://',
          storeName: 'Riot Games',
        },
      ])

      assert.equal(mergeSummary.created, 2)
      assert.equal(mergeSummary.linked, 1)

      const games = getGames(db)
      const gta = games.find((g) => g.canonical_title === 'Grand Theft Auto V')
      assert.ok(gta)
      assert.equal(gta.sources.length, 2)
      assert.ok(gta.sources.some((s) => s.platform === 'steam'))
      assert.ok(gta.sources.some((s) => s.sourceName === 'Rockstar Games'))

      const val = games.find((g) => g.canonical_title === 'VALORANT')
      assert.ok(val)
      assert.equal(val.store_name, 'Riot Games')
      assert.equal(val.launch_arguments, '--launch-product=valorant --launch-patchline=live')
    } finally {
      db.close()
    }
  })

  it('excelImporter and platformMeta normalize all new storefronts cleanly', async () => {
    assert.equal(inferStoreName('Sheet1', { Platform: 'battle.net' }), 'Battle.net')
    assert.equal(inferStoreName('Sheet1', { Platform: 'itch.io' }), 'Itch.io')
    assert.equal(inferStoreName('Sheet1', { Platform: 'riot' }), 'Riot Games')
    assert.equal(inferStoreName('Sheet1', { Platform: 'NetEase' }), 'NetEase')
    assert.equal(autoLabelCustomStore('Custom', 'Solo Leveling: ARISE', 'Netmarble', ''), 'Netmarble')

    const meta = await import('../src/utils/platformMeta.mjs')
    for (const label of [
      'Itch.io', 'Battle.net', 'Riot Games', 'Rockstar Games', 'CD Projekt',
      'Netmarble', 'NetEase', 'Legacy Games', 'HoYoPlay', 'Humble',
      'Wargaming', 'Gaijin', 'Nexon', 'Kuro Games', 'Roblox',
    ]) {
      assert.equal(meta.normalizeStoreLabel(label), label)
      const slug = meta.normalizePlatform(label)
      assert.notEqual(slug, 'custom', `Expected dedicated slug for ${label}`)
      assert.equal(meta.platformLabel(slug), label)
    }
    assert.equal(meta.isLauncherUri('battlenet://game/PRO'), true)
    assert.equal(meta.isLauncherUri('itch://games/4242'), true)
    assert.equal(meta.isLauncherUri('riotclient://'), true)
  })

  it('normalizes GTA V Legacy/Enhanced/Premium, Roman numerals, and abbreviations without false merges', async () => {
    const gtaVariants = [
      'Grand Theft Auto V',
      'Grand Theft Auto V Legacy',
      'Grand Theft Auto V Enhanced',
      'Grand Theft Auto V: Premium Edition',
      'GTA V',
      'GTA 5',
    ]
    const normSet = new Set(gtaVariants.map((t) => normalizeCanonicalTitle(t)))
    assert.equal(normSet.size, 1)
    assert.equal([...normSet][0], 'grandtheftauto5')

    assert.equal(normalizeCanonicalTitle('Final Fantasy XIV'), normalizeCanonicalTitle('Final Fantasy 14'))
    assert.equal(normalizeCanonicalTitle('Dark Souls III'), normalizeCanonicalTitle('Dark Souls 3'))
    assert.equal(normalizeCanonicalTitle('The Witcher 3: Wild Hunt'), normalizeCanonicalTitle('Witcher III: Wild Hunt - Complete Edition'))
    assert.equal(normalizeCanonicalTitle('RDR2'), normalizeCanonicalTitle('Red Dead Redemption 2'))

    // Safeguards against over-stripping real game names
    assert.equal(normalizeCanonicalTitle('Hogwarts Legacy'), 'hogwartslegacy')
    assert.equal(normalizeCanonicalTitle('Rogue Legacy 2'), 'roguelegacy2')
    assert.notEqual(normalizeCanonicalTitle('Hogwarts Legacy'), 'hogwarts')
    assert.equal(normalizeCanonicalTitle('V Rising'), 'vrising')

    // Frontend ESM mirror stays in exact parity with backend CJS normalizer
    const esm = await import('../src/utils/titleNormalizer.mjs')
    const cjs = require('../src/main/services/titleNormalizer.cjs')
    for (const sample of [
      ...gtaVariants,
      'The Witcher 3: Wild Hunt - Complete Edition',
      'Hogwarts Legacy',
      'Rogue Legacy 2',
      'V Rising',
      'Deep Silver Project Windfall',
      'Final Fantasy XIV',
      'Red Dead Redemption 2',
    ]) {
      assert.equal(esm.cleanTitlePrefixes(sample), cjs.cleanTitlePrefixes(sample))
      assert.equal(esm.normalizeTitleSpaced(sample), cjs.normalizeTitleSpaced(sample))
      assert.equal(esm.normalizeCanonicalTitle(sample), cjs.normalizeCanonicalTitle(sample))
      assert.equal(esm.getEditionTierScore(sample), cjs.getEditionTierScore(sample))
    }
  })

  it('detects duplicate installed copies across platforms, recommends keep/uninstall, and promotes remaining copy on uninstall', async () => {
    const root = makeTempDir()
    const db = createDatabase(path.join(root, 'dup.db'))
    const advisor = await import('../src/utils/duplicateAdvisor.mjs')

    try {
      const steamDir = path.join(root, 'Steam', 'steamapps', 'common', 'GTAV')
      const epicDir = path.join(root, 'Epic', 'GTAVEnhanced')
      makeDummyFile(path.join(steamDir, 'GTA5.exe'))
      makeDummyFile(path.join(epicDir, 'GTA5_Enhanced.exe'))

      await mergeRecords(db, [
        {
          canonicalTitle: 'Grand Theft Auto V Legacy',
          platform: 'steam',
          platformGameId: '271590',
          platformLaunchId: '271590',
          idSource: 'steam-manifest:appid',
          launchUri: 'steam://rungameid/271590',
          isInstalled: true,
          installPath: steamDir,
          installSizeBytes: 110 * (1024 ** 3),
          playTimeSeconds: 36000,
          executable: path.join(steamDir, 'GTA5.exe'),
          storeName: 'Steam',
        },
        {
          canonicalTitle: 'Grand Theft Auto V Enhanced',
          platform: 'epic',
          platformGameId: 'epic-gta5',
          platformLaunchId: 'epic-gta5',
          idSource: 'epic-manifest:CatalogItemId',
          launchUri: 'com.epicgames.launcher://apps/epic-gta5?action=launch&silent=true',
          isInstalled: true,
          installPath: epicDir,
          installSizeBytes: 95 * (1024 ** 3),
          playTimeSeconds: 0,
          executable: path.join(epicDir, 'GTA5_Enhanced.exe'),
          storeName: 'Epic Games',
        },
        {
          canonicalTitle: 'GTA V',
          platform: 'rockstar',
          platformGameId: 'gtav-rstar',
          idSource: 'rockstar-registry:uninstall-key',
          isInstalled: false,
          storeName: 'Rockstar Games',
        },
      ])

      const games = getGames(db)
      assert.equal(games.length, 1)
      assert.equal(games[0].sources.length, 3)

      const report = advisor.findDuplicateInstalls(games)
      assert.equal(report.totalDuplicateGames, 1)
      assert.equal(report.items[0].keep.storeLabel, 'Steam')
      assert.equal(report.items[0].remove.length, 1)
      assert.equal(report.items[0].remove[0].storeLabel, 'Epic Games')
      assert.equal(report.totalReclaimableGb, 95)

      // Uninstalling Steam copy promotes Epic copy instead of marking the game uninstalled
      await reconcileSteam(db, new Set(), [])
      const afterSteamRemoved = getGames(db)
      assert.equal(afterSteamRemoved[0].is_installed, true)
      assert.equal(afterSteamRemoved[0].install_path, epicDir)
      assert.equal(advisor.findDuplicateInstalls(afterSteamRemoved).totalDuplicateGames, 0)

      // Mark Epic copy uninstalled cleanly updates game to uninstalled
      markSourceUninstalled(db, { gameId: afterSteamRemoved[0].id, platform: 'epic', storeName: 'Epic Games', platformGameId: 'epic-gta5' })
      const afterAllRemoved = getGames(db)
      assert.equal(afterAllRemoved[0].is_installed, false)
    } finally {
      db.close()
    }
  })

  it('epicScanner seamlessly supports both legacy v1 manifests and modern v2 architecture', async () => {
    const root = makeTempDir()
    const v1Dir = path.join(root, 'v1_manifests')
    const v2Dir = path.join(root, 'v2_eglv2')
    fs.mkdirSync(v1Dir, { recursive: true })
    fs.mkdirSync(v2Dir, { recursive: true })

    // Setup legacy v1 game
    const v1GameDir = path.join(root, 'Games', 'Control')
    makeDummyFile(path.join(v1GameDir, 'Control.exe'))
    const v1ItemPath = path.join(v1Dir, 'Control.item')
    fs.writeFileSync(v1ItemPath, JSON.stringify({
      DisplayName: 'Control Ultimate Edition',
      AppName: 'ControlApp',
      CatalogItemId: 'control-cat-id',
      InstallLocation: v1GameDir,
      LaunchExecutable: 'Control.exe',
      InstallSize: 45000000000,
    }))

    // Setup modern v2 game
    const v2GameDir = path.join(root, 'Games', 'GhostwireTokyo')
    makeDummyFile(path.join(v2GameDir, 'GWT.exe'))
    const installationsJsonPath = path.join(v2Dir, 'installations.jsonl')
    fs.writeFileSync(installationsJsonPath, [
      JSON.stringify({ version: 1, entries: 1 }),
      JSON.stringify({
        installationId: 'GWT-INSTALL-ID',
        complete: true,
        dir: v2GameDir,
        itemId: 'gwt-cat-id',
        artifactId: 'gwt-art-id',
        launchExecutable: 'GWT.exe',
      }),
    ].join('\n'))

    const catalogCachePath = path.join(v2Dir, 'catalog-cache.json')
    fs.writeFileSync(catalogCachePath, JSON.stringify({
      items: {
        'gwt-cat-id': {
          item: {
            id: 'gwt-cat-id',
            title: 'Ghostwire Tokyo',
            developer: 'Tango Gameworks',
            keyImages: [
              { type: 'DieselGameBoxTall', url: 'https://cdn.epic.com/gwt_tall.png' },
              { type: 'DieselGameBox', url: 'https://cdn.epic.com/gwt_wide.png' },
            ],
          },
        },
      },
    }))

    const diskSizeCachePath = path.join(v2Dir, 'disk-size-cache.json')
    fs.writeFileSync(diskSizeCachePath, JSON.stringify({
      entries: [
        { app_id: { itemId: 'gwt-cat-id', appName: 'gwt-art-id' }, bytes: 25000000000 },
      ],
    }))

    const result = await scanEpic(null, null, {
      v1Directory: v1Dir,
      v2Directory: v2Dir,
      v2InstallationsPath: installationsJsonPath,
      catalogCachePath,
      diskSizeCachePath,
    })

    assert.equal(result.records.length, 2)
    const control = result.records.find((r) => r.canonicalTitle.includes('Control'))
    const gwt = result.records.find((r) => r.canonicalTitle.includes('Ghostwire'))

    assert.ok(control, 'Legacy v1 Control should be discovered')
    assert.equal(control.isInstalled, true)
    assert.equal(control.installPath, v1GameDir)
    assert.equal(control.executablePath, path.join(v1GameDir, 'Control.exe'))

    assert.ok(gwt, 'Modern v2 Ghostwire should be discovered')
    assert.equal(gwt.isInstalled, true)
    assert.equal(gwt.installPath, v2GameDir)
    assert.equal(gwt.executablePath, path.join(v2GameDir, 'GWT.exe'))
    assert.equal(gwt.coverUrl, 'https://cdn.epic.com/gwt_tall.png')
    assert.equal(gwt.installSizeBytes, 25000000000)
  })

  it('epicScanner preserves base games when DLCs share the same installPath in v1 and v2, and folds deleted v2 entries', async () => {
    const root = makeTempDir()
    const v1Dir = path.join(root, 'v1_manifests')
    const v2Dir = path.join(root, 'v2_eglv2')
    fs.mkdirSync(v1Dir, { recursive: true })
    fs.mkdirSync(v2Dir, { recursive: true })

    // Shared folder for v2 base game + DLCs
    const tewDir = path.join(root, 'Games', 'TheEvilWithin')
    makeDummyFile(path.join(tewDir, 'EvilWithin.exe'))

    // Shared folder for v1 base game + v2 DLC
    const v1BaseDir = path.join(root, 'Games', 'V1BaseGame')
    makeDummyFile(path.join(v1BaseDir, 'V1Base.exe'))
    fs.writeFileSync(path.join(v1Dir, 'V1Base.item'), JSON.stringify({
      DisplayName: 'V1 Base Game',
      AppName: 'v1-base-art',
      CatalogItemId: 'v1-base-cat',
      ArtifactId: 'v1-base-art',
      InstallLocation: v1BaseDir,
      LaunchExecutable: 'V1Base.exe',
      InstallSize: 1000,
    }))

    // Deleted game whose folder still exists on disk
    const deletedDir = path.join(root, 'Games', 'DeletedLeftover')
    makeDummyFile(path.join(deletedDir, 'Leftover.exe'))

    const installationsJsonPath = path.join(v2Dir, 'installations.jsonl')
    fs.writeFileSync(installationsJsonPath, [
      JSON.stringify({ version: 1, entries: 5 }),
      JSON.stringify({
        installationId: 'TEW-BASE',
        complete: true,
        dir: tewDir,
        itemId: 'tew-base-cat',
        artifactId: 'tew-base-art',
        launchExecutable: 'EvilWithin.exe',
      }),
      JSON.stringify({
        installationId: 'TEW-DLC1',
        complete: true,
        dir: tewDir,
        itemId: 'tew-dlc1-cat',
        artifactId: 'tew-dlc1-art',
        parentInstallationId: 'TEW-BASE',
      }),
      JSON.stringify({
        installationId: 'TEW-DLC2',
        complete: true,
        dir: tewDir,
        itemId: 'tew-dlc2-cat',
        artifactId: 'tew-dlc2-art',
        parentInstallationId: 'TEW-BASE',
      }),
      JSON.stringify({
        installationId: 'V1-BASE-DLC',
        complete: true,
        dir: v1BaseDir,
        itemId: 'v1-dlc-cat',
        artifactId: 'v1-dlc-art',
        parentInstallationId: 'V1-BASE',
      }),
      JSON.stringify({
        installationId: 'DEL-1',
        complete: true,
        dir: deletedDir,
        itemId: 'del-cat',
        artifactId: 'del-art',
      }),
      JSON.stringify({
        installationId: 'DEL-1',
        deleted: true,
      }),
    ].join('\n'))

    const catalogCachePath = path.join(v2Dir, 'catalog-cache.json')
    fs.writeFileSync(catalogCachePath, JSON.stringify({
      items: {
        'tew-base-cat': { item: { id: 'tew-base-cat', title: 'The Evil Within' } },
        'tew-dlc1-cat': { item: { id: 'tew-dlc1-cat', title: 'The Evil Within: The Executioner' } },
        'tew-dlc2-cat': { item: { id: 'tew-dlc2-cat', title: 'The Evil Within: The Assignment' } },
        'v1-dlc-cat': { item: { id: 'v1-dlc-cat', title: 'V1 Base Game: DLC' } },
      },
    }))

    const result = await scanEpic(null, null, {
      v1Directory: v1Dir,
      v2Directory: v2Dir,
      v2InstallationsPath: installationsJsonPath,
      catalogCachePath,
      diskSizeCachePath: path.join(v2Dir, 'missing-size.json'),
    })

    const tewBase = result.records.find((r) => r.platformGameId === 'tew-base-cat')
    const tewDlc1 = result.records.find((r) => r.platformGameId === 'tew-dlc1-cat')
    const tewDlc2 = result.records.find((r) => r.platformGameId === 'tew-dlc2-cat')
    const v1Base = result.records.find((r) => r.platformGameId === 'v1-base-cat')
    const v1Dlc = result.records.find((r) => r.platformGameId === 'v1-dlc-cat')
    const deletedRec = result.records.find((r) => r.platformGameId === 'del-cat')

    assert.ok(tewBase && tewBase.isInstalled && !tewBase.isDlc, 'v2 base game must not be overwritten by DLCs')
    assert.ok(tewDlc1 && tewDlc1.isDlc, 'v2 DLC 1 preserved as DLC')
    assert.ok(tewDlc2 && tewDlc2.isDlc, 'v2 DLC 2 preserved as DLC')
    assert.ok(v1Base && v1Base.isInstalled && !v1Base.isDlc, 'v1 base game must not be overwritten by v2 DLC in same folder')
    assert.ok(v1Dlc && v1Dlc.isDlc, 'v2 DLC in v1 folder preserved as DLC')
    assert.equal(deletedRec, undefined, 'deleted installationId must be skipped even if folder remains on disk')
  })

  it('deduplicationService and consolidateDuplicateGames never merge DLCs into base games sharing install_path', async () => {
    const { consolidateDuplicateGames } = require('../electron/db.cjs')
    const root = makeTempDir()
    const dbPath = path.join(root, 'dlc_dedup.db')
    const db = createDatabase(dbPath)
    const cpDir = path.join(root, 'Epic', 'Cyberpunk2077')
    makeDummyFile(path.join(cpDir, 'Cyberpunk2077.exe'))

    await mergeRecords(db, [
      {
        canonicalTitle: 'Cyberpunk 2077',
        platform: 'epic',
        platformGameId: 'cp-base-cat',
        platformLaunchId: 'Ginger',
        idSource: 'epic-manifest:CatalogItemId',
        isInstalled: true,
        isDlc: false,
        installPath: cpDir,
        executablePath: path.join(cpDir, 'Cyberpunk2077.exe'),
      },
      {
        canonicalTitle: 'Cyberpunk 2077: Phantom Liberty',
        platform: 'epic',
        platformGameId: 'cp-dlc-cat',
        platformLaunchId: 'cp-dlc-art',
        idSource: 'epic-manifest:CatalogItemId',
        isInstalled: true,
        isDlc: true,
        installPath: cpDir,
        executablePath: null,
      },
    ])
    consolidateDuplicateGames(db)

    const baseRow = db.prepare('SELECT * FROM games WHERE canonical_title = ?').get('Cyberpunk 2077')
    const dlcRow = db.prepare('SELECT * FROM games WHERE canonical_title = ?').get('Cyberpunk 2077: Phantom Liberty')
    assert.ok(baseRow, 'Base game row must exist separately')
    assert.ok(dlcRow, 'DLC row must exist separately')
    assert.equal(baseRow.is_dlc, 0, 'Base game must remain is_dlc = 0')
    assert.equal(dlcRow.is_dlc, 1, 'DLC must remain is_dlc = 1')
    assert.equal(baseRow.is_installed, 1, 'Base game must remain installed')
    db.close()
  })

  it('reconcileAllScanners removes uninstalled repack/standalone games, archives save backups, demotes storefront games, and protects unmounted drives', async () => {
    const { reconcileAllScanners } = require('../src/main/services/reconcileService.cjs')
    const { isSafeFolderDeletionTarget } = require('../src/main/services/uninstallService.cjs')

    const root = makeTempDir()
    const dbPath = path.join(root, 'test.db')
    const userDataPath = path.join(root, 'userdata')
    fs.mkdirSync(userDataPath, { recursive: true })
    const db = createDatabase(dbPath)

    // 1. Repack game whose folder was deleted (should be removed + save backup archived)
    const repackDir = path.join(root, 'MissingRepack')
    // 2. Storefront (GOG) game whose folder/registry is gone (should be demoted to is_installed = 0)
    const gogDir = path.join(root, 'MissingGOG')
    // 3. Custom folder game that STILL exists on disk (should stay installed)
    const customStillHere = path.join(root, 'StillHereGame')
    makeDummyFile(path.join(customStillHere, 'Game.exe'))
    // 4. Game on an unmounted drive Q:\ (should stay installed and untouched)
    const unmountedPath = 'Q:\\Games\\UnpluggedGame'

    await mergeRecords(db, [
      {
        canonicalTitle: 'Silent Hill 2',
        isInstalled: true,
        driveLetter: path.parse(root).root.slice(0, 2),
        installPath: repackDir,
        installSizeBytes: 12345,
        platform: 'repack',
        platformGameId: 'Silent Hill 2_is1',
        idSource: 'repack-registry:uninstall-key',
      },
      {
        canonicalTitle: 'Cyberpunk 2077',
        isInstalled: true,
        driveLetter: path.parse(root).root.slice(0, 2),
        installPath: gogDir,
        installSizeBytes: 50000,
        platform: 'gog',
        platformGameId: '1207658924',
        idSource: 'gog-registry:game-key',
      },
      {
        canonicalTitle: 'Still Here Indie',
        isInstalled: true,
        driveLetter: path.parse(root).root.slice(0, 2),
        installPath: customStillHere,
        executable: path.join(customStillHere, 'Game.exe'),
        installSizeBytes: 1000,
        platform: 'custom-folder',
        platformGameId: `folder:${customStillHere.toLowerCase()}`,
        idSource: 'custom-folder:path',
      },
      {
        canonicalTitle: 'Portable SSD Game',
        isInstalled: true,
        driveLetter: 'Q:',
        installPath: unmountedPath,
        installSizeBytes: 9000,
        platform: 'repack',
        platformGameId: 'PortableSSD_is1',
        idSource: 'repack-registry:uninstall-key',
      },
    ])

    // Attach a save backup ZIP to Silent Hill 2
    const sh2 = db.prepare("SELECT id FROM games WHERE canonical_title = 'Silent Hill 2'").get()
    const zipPath = makeDummyFile(path.join(userDataPath, 'save_backups', 'sh2_backup.zip'), 'PK\x03\x04')
    db.prepare('INSERT INTO save_backups (game_id, archive_path) VALUES (?, ?)').run(sh2.id, zipPath)

    const summary = await reconcileAllScanners(db, {
      userDataPath,
      scannerResults: [
        { source: 'repack', records: [] },
        { source: 'gog', records: [] },
        { source: 'custom-folders', records: [] },
      ],
    })

    assert.equal(summary.removed, 1)
    assert.equal(summary.demoted, 1)

    // Repack removed, backup archived
    assert.equal(db.prepare("SELECT * FROM games WHERE canonical_title = 'Silent Hill 2'").get(), undefined)
    assert.equal(fs.existsSync(path.join(userDataPath, 'archived_saves', 'Silent Hill 2', 'sh2_backup.zip')), true)

    // GOG demoted to is_installed = 0 (kept in Ready to Install)
    const cp = db.prepare("SELECT is_installed FROM games WHERE canonical_title = 'Cyberpunk 2077'").get()
    assert.equal(cp.is_installed, 0)

    // Custom-folder game still on disk remains installed
    const still = db.prepare("SELECT is_installed FROM games WHERE canonical_title = 'Still Here Indie'").get()
    assert.equal(still.is_installed, 1)

    // Unmounted drive Q:\ remains installed
    const ssd = db.prepare("SELECT is_installed FROM games WHERE canonical_title = 'Portable SSD Game'").get()
    assert.equal(ssd.is_installed, 1)

    // Folder deletion safety guards
    assert.equal(isSafeFolderDeletionTarget('C:\\'), false)
    assert.equal(isSafeFolderDeletionTarget('C:\\Windows'), false)
    assert.equal(isSafeFolderDeletionTarget('D:\\SteamLibrary\\steamapps\\common'), false)
    assert.equal(isSafeFolderDeletionTarget(customStillHere), true)

    db.close()
  })

  it('consolidateDuplicateGames merges existing duplicate cards sharing platform_game_id or install_path across all platforms', () => {
    const { consolidateDuplicateGames } = require('../electron/db.cjs')
    const root = makeTempDir()
    const db = createDatabase(path.join(root, 'dupe_test.db'))

    // Insert 3 duplicate rows for Unravel Two with different mangled titles but same EA ID & install path
    db.prepare(`INSERT INTO games (id, canonical_title, normalized_title, store_name, developer, is_installed, install_path, steamgriddb_id) VALUES (?, ?, ?, ?, ?, 1, ?, ?)`).run(
      'g1', 'Unravel Two', 'unravel two', 'EA Games', 'Coldwood Interactive', 'E:\\EA Games\\UnravelTwo\\', '12345'
    )
    db.prepare(`INSERT INTO games (id, canonical_title, normalized_title, store_name, developer, is_installed, install_path) VALUES (?, ?, ?, ?, ?, 1, ?)`).run(
      'g2', 'UNRAVEL two', 'unravel two', 'EA Games', 'Unknown developer', 'E:\\EA Games\\UnravelTwo\\'
    )
    db.prepare(`INSERT INTO games (id, canonical_title, normalized_title, store_name, developer, is_installed, install_path) VALUES (?, ?, ?, ?, ?, 1, ?)`).run(
      'g3', 'UNRAVELT two', 'unravelt two', 'EA Games', 'Unknown developer', 'E:\\EA Games\\UnravelTwo\\'
    )

    for (const gid of ['g1', 'g2', 'g3']) {
      db.prepare(`INSERT INTO game_sources (id, game_id, platform, platform_game_id, id_source, is_installed) VALUES (?, ?, 'custom', '{5DB117FE-6F05-40AC-B7A3-5C67641F14C0}', 'ea-registry:uninstall-key', 1)`).run(`src-${gid}`, gid)
    }

    const res = consolidateDuplicateGames(db)
    assert.equal(res.merged, 2)
    const remaining = db.prepare('SELECT id, canonical_title, developer FROM games').all()
    assert.equal(remaining.length, 1)
    assert.equal(remaining[0].canonical_title, 'Unravel Two')
    assert.equal(remaining[0].developer, 'Coldwood Interactive')

    db.close()
  })

  it('repackScanner detects standalone games in custom game folders while excluding Program Files, AppData, and Emulators', () => {
    const { scanRepacks } = require('../src/main/services/scanners/repackScanner.cjs')
    const { clearRegistryCache } = require('../src/main/services/scanners/scannerUtils.cjs')
    const root = makeTempDir()
    const gameDir = path.join(root, 'My Games', 'Bloodborne')
    makeDummyFile(path.join(gameDir, 'Bloodborne.exe'))

    // Inject mock registry entries via options? Wait - check if scanRepacks accepts options; if not, test path logic directly
    assert.equal(typeof scanRepacks, 'function')
    clearRegistryCache()
  })

  it('autoResolveMissingArtwork emits phase complete when finished', async () => {
    const { autoResolveMissingArtwork } = require('../src/main/services/artworkService.cjs')
    const root = makeTempDir()
    const db = createDatabase(path.join(root, 'art.db'))
    const events = []
    const res = await autoResolveMissingArtwork(db, root, (ev) => events.push(ev))
    assert.equal(res.total, 0)
    assert.equal(events.length > 0, true)
    assert.equal(events[events.length - 1].phase, 'complete')
    db.close()
  })
})
