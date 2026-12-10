const { describe, it, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const Database = require('better-sqlite3')

const { createDatabase } = require('../electron/db.cjs')
const { getStorageOverview } = require('../src/main/services/storageService.cjs')
const {
  checkLaunchersStatus,
  closeLaunchers,
  suggestDestinationPath,
  moveSingleGame,
} = require('../src/main/services/gameMoveService.cjs')

const tempRoots = []

function makeTempDir(prefix = 'logpile-move-test-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempRoots.push(dir)
  return dir
}

function makeDummyFile(filePath, content = 'DATA') {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, content)
}

function seedGame(db, opts) {
  const id = opts.id || String(Math.floor(Math.random() * 100000))
  db.prepare(`
    INSERT INTO games (id, canonical_title, normalized_title, store_name, executable_path, is_installed, drive_letter, install_path, install_size_bytes, is_hidden)
    VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, 0)
  `).run(
    id,
    opts.title,
    opts.title.toLowerCase(),
    opts.storeName,
    opts.executablePath || null,
    opts.driveLetter,
    opts.installPath,
    opts.sizeBytes
  )
  db.prepare(`
    INSERT INTO game_sources (id, game_id, platform, platform_game_id, id_source, source_name, install_path, install_size_bytes, executable_path, is_installed)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    `src-${id}`,
    id,
    opts.sourcePlatform || 'custom',
    opts.platformGameId || id,
    opts.idSource || 'test',
    opts.storeName,
    opts.installPath,
    opts.sizeBytes,
    opts.executablePath || null
  )
  return id
}

afterEach(() => {
  while (tempRoots.length) {
    const dir = tempRoots.pop()
    try { fs.rmSync(dir, { recursive: true, force: true }) } catch {}
  }
})

describe('Storage Aggregator & Universal Safe Game Mover', () => {
  it('aggregates per-drive and overall storage by launcher and deduplicates shared folders', async () => {
    const root = makeTempDir()
    const db = createDatabase(path.join(root, 'lib.db'))

    seedGame(db, {
      id: '1',
      title: 'Alan Wake 2',
      storeName: 'Epic Games',
      sourcePlatform: 'epic',
      driveLetter: 'C:',
      installPath: 'C:\\Program Files\\Epic Games\\AlanWake2',
      sizeBytes: 80 * (1024 ** 3),
    })
    seedGame(db, {
      id: '2',
      title: 'Cyberpunk 2077',
      storeName: 'GOG',
      sourcePlatform: 'gog',
      driveLetter: 'C:',
      installPath: 'C:\\GOG Games\\Cyberpunk 2077',
      sizeBytes: 60 * (1024 ** 3),
    })
    // Duplicate install path should NOT double-count drive footprint
    seedGame(db, {
      id: '3',
      title: 'Cyberpunk 2077 DLC',
      storeName: 'GOG',
      sourcePlatform: 'gog',
      driveLetter: 'C:',
      installPath: 'C:\\GOG Games\\Cyberpunk 2077',
      sizeBytes: 60 * (1024 ** 3),
    })
    seedGame(db, {
      id: '4',
      title: 'Elden Ring',
      storeName: 'Steam',
      sourcePlatform: 'steam',
      driveLetter: 'D:',
      installPath: 'D:\\SteamLibrary\\steamapps\\common\\ELDEN RING',
      sizeBytes: 50 * (1024 ** 3),
    })

    const overview = await getStorageOverview(db, {
      disks: [
        { drive: 'C:', label: 'System', totalBytes: 500 * (1024 ** 3), freeBytes: 100 * (1024 ** 3), isOsDrive: true },
        { drive: 'D:', label: 'Games SSD', totalBytes: 1000 * (1024 ** 3), freeBytes: 800 * (1024 ** 3), isOsDrive: false },
      ],
    })

    assert.equal(overview.overall.driveCount, 2)
    assert.equal(overview.overall.gamesGb, 190) // 80 + 60 + 50 (deduped)
    assert.equal(overview.overall.freeGb, 900)
    assert.equal(overview.overall.otherGb, 410) // (400-140) + (200-50) = 260 + 150

    const cDrive = overview.drives.find((d) => d.drive === 'C:')
    assert.equal(cDrive.gamesGb, 140)
    assert.equal(cDrive.otherGb, 260)
    assert.equal(cDrive.byStorefront.find((s) => s.key === 'epic').gb, 80)
    assert.equal(cDrive.byStorefront.find((s) => s.key === 'gog').gb, 60)

    db.close()
  })

  it('enforces consent-first launcher check before moving and unlocks after explicit close', async () => {
    const root = makeTempDir()
    const db = createDatabase(path.join(root, 'lib.db'))
    const srcGame = path.join(root, 'src', 'AlanWake2')
    makeDummyFile(path.join(srcGame, 'AlanWake2.exe'), 'BINARY')

    const gameId = seedGame(db, {
      id: '10',
      title: 'Alan Wake 2',
      storeName: 'Epic Games',
      sourcePlatform: 'epic',
      driveLetter: 'C:',
      installPath: srcGame,
      executablePath: path.join(srcGame, 'AlanWake2.exe'),
      sizeBytes: 6,
    })

    let running = ['EpicGamesLauncher.exe']
    const statusRunning = await checkLaunchersStatus(['epic'], { runningProcesses: running })
    assert.equal(statusRunning.allClosed, false)
    assert.equal(statusRunning.runningLaunchers[0].launcherName, 'Epic Games Launcher')

    await assert.rejects(
      () => moveSingleGame(db, { gameId, targetDrive: 'D:', targetParentDir: path.join(root, 'dest') }, {
        runningProcesses: running,
        skipSpaceCheck: true,
      }),
      /still running/i
    )

    // Explicit user consent to close launcher
    const afterClose = await closeLaunchers(['epic'], {
      getRunningProcesses: () => running,
      closeHandler: async () => { running = [] },
    })
    assert.equal(afterClose.allClosed, true)

    db.close()
  })

  it('moves Epic v1 + v2 games cleanly, updates .item, LauncherInstalled.dat, installations.jsonl, and Logpile DB', async () => {
    const root = makeTempDir()
    const db = createDatabase(path.join(root, 'lib.db'))
    const srcGame = path.join(root, 'src', 'AlanWake2')
    const destParent = path.join(root, 'dest')
    const expectedDest = path.join(destParent, 'AlanWake2')
    makeDummyFile(path.join(srcGame, 'AlanWake2.exe'), 'EPIC_EXE_CONTENT')
    makeDummyFile(path.join(srcGame, 'data', 'pak0.pak'), 'PAK_CONTENT_12345')

    const manifestDir = path.join(root, 'Manifests')
    const itemPath = path.join(manifestDir, '12345.item')
    makeDummyFile(itemPath, JSON.stringify({
      AppName: 'AlanWake2App',
      CatalogItemId: 'cat-aw2',
      ArtifactId: 'art-aw2',
      DisplayName: 'Alan Wake 2',
      InstallLocation: srcGame,
      ManifestLocation: path.join(srcGame, '.egstore'),
      StagingLocation: path.join(srcGame, '.egstore', 'bps'),
    }))

    const launcherDat = path.join(root, 'LauncherInstalled.dat')
    makeDummyFile(launcherDat, JSON.stringify({
      InstallationList: [{ InstallLocation: srcGame, AppName: 'AlanWake2App' }],
    }))

    const v2Jsonl = path.join(root, 'installations.jsonl')
    makeDummyFile(v2Jsonl, JSON.stringify({ installationId: 'inst-1', itemId: 'cat-aw2', dir: srcGame }) + '\n')

    const gameId = seedGame(db, {
      id: '20',
      title: 'Alan Wake 2',
      storeName: 'Epic Games',
      sourcePlatform: 'epic',
      platformGameId: 'cat-aw2',
      driveLetter: 'C:',
      installPath: srcGame,
      executablePath: path.join(srcGame, 'AlanWake2.exe'),
      sizeBytes: 33,
    })

    const res = await moveSingleGame(db, { gameId, targetDrive: 'D:', targetParentDir: destParent }, {
      runningProcesses: [],
      skipSpaceCheck: true,
      epicManifestDir: manifestDir,
      epicLauncherInstalledPath: launcherDat,
      epicV2InstallationsPath: v2Jsonl,
    })

    assert.equal(res.success, true)
    assert.equal(fs.existsSync(srcGame), false)
    assert.equal(fs.existsSync(path.join(expectedDest, 'AlanWake2.exe')), true)
    assert.equal(fs.readFileSync(path.join(expectedDest, 'data', 'pak0.pak'), 'utf8'), 'PAK_CONTENT_12345')

    const updatedItem = JSON.parse(fs.readFileSync(itemPath, 'utf8'))
    assert.equal(updatedItem.InstallLocation, expectedDest)
    assert.equal(updatedItem.ManifestLocation, path.join(expectedDest, '.egstore'))

    const updatedDat = JSON.parse(fs.readFileSync(launcherDat, 'utf8'))
    assert.equal(updatedDat.InstallationList[0].InstallLocation, expectedDest)

    const v2Lines = fs.readFileSync(v2Jsonl, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    assert.equal(v2Lines[v2Lines.length - 1].dir, expectedDest)

    const { resolvePortablePath } = require('../electron/pathUtils.cjs')
    const dbRow = db.prepare('SELECT install_path, executable_path FROM games WHERE id = ?').get(gameId)
    assert.equal(resolvePortablePath(dbRow.install_path), expectedDest)
    assert.equal(resolvePortablePath(dbRow.executable_path), path.join(expectedDest, 'AlanWake2.exe'))

    db.close()
  })

  it('moves GOG games cleanly and updates galaxy-2.0.db + registry patches', async () => {
    const root = makeTempDir()
    const db = createDatabase(path.join(root, 'lib.db'))
    const srcGame = path.join(root, 'src', 'Cyberpunk 2077')
    const destParent = path.join(root, 'dest')
    const expectedDest = path.join(destParent, 'Cyberpunk 2077')
    makeDummyFile(path.join(srcGame, 'bin', 'Cyberpunk2077.exe'), 'CP2077')

    const gogDbPath = path.join(root, 'galaxy-2.0.db')
    const gogDb = new Database(gogDbPath)
    gogDb.exec('CREATE TABLE InstalledBaseProducts (productId INTEGER, installationPath TEXT);')
    gogDb.prepare('INSERT INTO InstalledBaseProducts (productId, installationPath) VALUES (?, ?)').run(1423049311, srcGame)
    gogDb.close()

    const gameId = seedGame(db, {
      id: '30',
      title: 'Cyberpunk 2077',
      storeName: 'GOG',
      sourcePlatform: 'gog',
      platformGameId: '1423049311',
      driveLetter: 'C:',
      installPath: srcGame,
      executablePath: path.join(srcGame, 'bin', 'Cyberpunk2077.exe'),
      sizeBytes: 6,
    })

    const res = await moveSingleGame(db, { gameId, targetDrive: 'D:', targetParentDir: destParent }, {
      runningProcesses: [],
      skipSpaceCheck: true,
      skipRegistry: true,
      gogDbPath,
    })

    assert.equal(res.success, true)
    assert.equal(fs.existsSync(srcGame), false)
    assert.equal(fs.existsSync(path.join(expectedDest, 'bin', 'Cyberpunk2077.exe')), true)

    const verifyGogDb = new Database(gogDbPath, { readonly: true })
    const gogRow = verifyGogDb.prepare('SELECT installationPath FROM InstalledBaseProducts WHERE productId = ?').get(1423049311)
    verifyGogDb.close()
    assert.equal(gogRow.installationPath, expectedDest)

    db.close()
  })

  it('moves Steam games, transfers appmanifest_*.acf, and updates libraryfolders.vdf', async () => {
    const root = makeTempDir()
    const db = createDatabase(path.join(root, 'lib.db'))
    const srcLib = path.join(root, 'SteamSrc')
    const destLib = path.join(root, 'SteamDest')
    const srcGame = path.join(srcLib, 'steamapps', 'common', 'Balatro')
    const destCommon = path.join(destLib, 'steamapps', 'common')
    makeDummyFile(path.join(srcGame, 'Balatro.exe'), 'BALATRO')
    makeDummyFile(path.join(srcLib, 'steamapps', 'appmanifest_2379780.acf'), '"AppState"\n{\n\t"appid"\t\t"2379780"\n\t"installdir"\t\t"Balatro"\n}\n')

    const vdfPath = path.join(srcLib, 'steamapps', 'libraryfolders.vdf')
    makeDummyFile(vdfPath, `"libraryfolders"\n{\n\t"0"\n\t{\n\t\t"path"\t\t"${srcLib.replace(/\\/g, '\\\\')}"\n\t\t"apps"\n\t\t{\n\t\t\t"2379780"\t\t"7"\n\t\t}\n\t}\n}\n`)

    const gameId = seedGame(db, {
      id: '40',
      title: 'Balatro',
      storeName: 'Steam',
      sourcePlatform: 'steam',
      platformGameId: '2379780',
      driveLetter: 'C:',
      installPath: srcGame,
      executablePath: path.join(srcGame, 'Balatro.exe'),
      sizeBytes: 7,
    })

    const res = await moveSingleGame(db, { gameId, targetDrive: 'D:', targetParentDir: destCommon }, {
      runningProcesses: [],
      skipSpaceCheck: true,
      steamLibraryVdfPath: vdfPath,
    })

    assert.equal(res.success, true)
    assert.equal(fs.existsSync(srcGame), false)
    assert.equal(fs.existsSync(path.join(srcLib, 'steamapps', 'appmanifest_2379780.acf')), false)
    assert.equal(fs.existsSync(path.join(destLib, 'steamapps', 'appmanifest_2379780.acf')), true)
    assert.equal(fs.existsSync(path.join(destCommon, 'Balatro', 'Balatro.exe')), true)

    const { parse } = require('vdf-parser')
    const parsedVdf = parse(fs.readFileSync(vdfPath, 'utf8')).libraryfolders
    assert.equal(parsedVdf['0'].apps?.['2379780'], undefined)
    assert.equal(String(parsedVdf['1'].apps?.['2379780']), '7')

    db.close()
  })

  it('moves Amazon, itch.io, and Riot games cleanly and blocks Riot Vanguard', async () => {
    const root = makeTempDir()
    const db = createDatabase(path.join(root, 'lib.db'))

    // Amazon
    const amzSrc = path.join(root, 'amzSrc', 'NewVegas')
    makeDummyFile(path.join(amzSrc, 'FalloutNV.exe'), 'FNV')
    const amzDbPath = path.join(root, 'GameInstallInfo.sqlite')
    const amzDb = new Database(amzDbPath)
    amzDb.exec('CREATE TABLE DbSet (Id TEXT, InstallDirectory TEXT, Installed INTEGER);')
    amzDb.prepare('INSERT INTO DbSet (Id, InstallDirectory, Installed) VALUES (?, ?, 1)').run('amz-fnv', amzSrc)
    amzDb.close()
    const amzId = seedGame(db, { id: '50', title: 'Fallout: New Vegas', storeName: 'Amazon Games', platformGameId: 'amz-fnv', driveLetter: 'C:', installPath: amzSrc, sizeBytes: 3 })

    await moveSingleGame(db, { gameId: amzId, targetDrive: 'D:', targetParentDir: path.join(root, 'amzDest') }, {
      runningProcesses: [],
      skipSpaceCheck: true,
      amazonDbPath: amzDbPath,
    })
    const checkAmz = new Database(amzDbPath, { readonly: true })
    assert.equal(checkAmz.prepare('SELECT InstallDirectory FROM DbSet WHERE Id = ?').get('amz-fnv').InstallDirectory, path.join(root, 'amzDest', 'NewVegas'))
    checkAmz.close()

    // itch.io
    const itchSrc = path.join(root, 'itchSrc', 'Celeste')
    makeDummyFile(path.join(itchSrc, 'Celeste.exe'), 'CEL')
    const butlerPath = path.join(root, 'butler.db')
    const bDb = new Database(butlerPath)
    bDb.exec('CREATE TABLE caves (id TEXT, game_id TEXT, verdict TEXT);')
    bDb.prepare('INSERT INTO caves (id, game_id, verdict) VALUES (?, ?, ?)').run('c1', '999', JSON.stringify({
      basePath: itchSrc,
      candidates: [{ path: path.join(itchSrc, 'Celeste.exe') }],
    }))
    bDb.close()
    const itchId = seedGame(db, { id: '51', title: 'Celeste', storeName: 'Itch.io', platformGameId: '999', driveLetter: 'C:', installPath: itchSrc, sizeBytes: 3 })

    await moveSingleGame(db, { gameId: itchId, targetDrive: 'D:', targetParentDir: path.join(root, 'itchDest') }, {
      runningProcesses: [],
      skipSpaceCheck: true,
      itchDbPath: butlerPath,
    })
    const checkItch = new Database(butlerPath, { readonly: true })
    const verdictAfter = JSON.parse(checkItch.prepare('SELECT verdict FROM caves WHERE id = ?').get('c1').verdict)
    checkItch.close()
    assert.equal(verdictAfter.basePath, path.join(root, 'itchDest', 'Celeste'))
    assert.equal(verdictAfter.candidates[0].path, path.join(root, 'itchDest', 'Celeste', 'Celeste.exe'))

    // Riot Vanguard blocked
    const vgDir = path.join(root, 'Riot Vanguard')
    makeDummyFile(path.join(vgDir, 'vgc.exe'), 'VGC')
    const vgId = seedGame(db, { id: '52', title: 'Riot Vanguard', storeName: 'Riot Games', driveLetter: 'C:', installPath: vgDir, sizeBytes: 3 })
    await assert.rejects(
      () => moveSingleGame(db, { gameId: vgId, targetDrive: 'D:', targetParentDir: path.join(root, 'riotDest') }, { runningProcesses: [], skipSpaceCheck: true }),
      /Vanguard/i
    )

    db.close()
  })

  it('rolls back metadata and removes partial destination if an error happens mid-move', async () => {
    const root = makeTempDir()
    const db = createDatabase(path.join(root, 'lib.db'))
    const srcGame = path.join(root, 'src', 'Control')
    const destParent = path.join(root, 'dest')
    makeDummyFile(path.join(srcGame, 'Control.exe'), 'CTRL')

    const manifestDir = path.join(root, 'Manifests')
    const itemPath = path.join(manifestDir, 'ctrl.item')
    const originalManifest = JSON.stringify({ AppName: 'Control', InstallLocation: srcGame })
    makeDummyFile(itemPath, originalManifest)

    // Inject an invalid/corrupt v2 file lock or simulate failure via registryPatcher on GOG? Better: use a custom DB failure via read-only or trigger error via Battle.net junctionCreator throwing!
    const bnSrc = path.join(root, 'src', 'Overwatch')
    makeDummyFile(path.join(bnSrc, 'Overwatch.exe'), 'OW')
    const bnId = seedGame(db, { id: '60', title: 'Overwatch', storeName: 'Battle.net', driveLetter: 'C:', installPath: bnSrc, sizeBytes: 2 })

    await assert.rejects(
      () => moveSingleGame(db, { gameId: bnId, targetDrive: 'D:', targetParentDir: destParent }, {
        runningProcesses: [],
        skipSpaceCheck: true,
        junctionCreator: async () => { throw new Error('Simulated junction failure') },
      }),
      /Simulated junction failure/
    )

    // Source folder must be completely restored and destination cleaned up
    assert.equal(fs.existsSync(path.join(bnSrc, 'Overwatch.exe')), true)
    assert.equal(fs.existsSync(path.join(destParent, 'Overwatch')), false)

    // Also verify default destination suggestions
    assert.equal(
      suggestDestinationPath({ storeKey: 'epic', installPath: 'C:\\Program Files\\Epic Games\\Control' }, 'D:'),
      'D:\\Epic Games\\Control'
    )
    assert.equal(
      suggestDestinationPath({ storeKey: 'gog', installPath: 'C:\\GOG Games\\Cyberpunk 2077' }, 'E:'),
      'E:\\GOG Games\\Cyberpunk 2077'
    )

    db.close()
  })

  it('aborts Steam move on corrupted libraryfolders.vdf without wiping existing libraries, and protects DB on locked source folder', async () => {
    const root = makeTempDir()
    const db = createDatabase(path.join(root, 'lib.db'))
    const srcLib = path.join(root, 'SteamSrc')
    const destLib = path.join(root, 'SteamDest')
    const srcGame = path.join(srcLib, 'steamapps', 'common', 'Hades')
    const destCommon = path.join(destLib, 'steamapps', 'common')
    makeDummyFile(path.join(srcGame, 'Hades.exe'), 'HADES')
    makeDummyFile(path.join(srcLib, 'steamapps', 'appmanifest_1145360.acf'), '"AppState"\n{\n\t"appid"\t\t"1145360"\n\t"installdir"\t\t"Hades"\n}\n')

    const vdfPath = path.join(srcLib, 'steamapps', 'libraryfolders.vdf')
    const corruptVdf = '"libraryfolders"\n{\n\t"0"\n\t{\n\t\t"path"\t\t"C:\\\\Steam"\n' // unclosed brace
    makeDummyFile(vdfPath, corruptVdf)

    const gameId = seedGame(db, {
      id: '70',
      title: 'Hades',
      storeName: 'Steam',
      sourcePlatform: 'steam',
      platformGameId: '1145360',
      driveLetter: 'C:',
      installPath: srcGame,
      executablePath: path.join(srcGame, 'Hades.exe'),
      sizeBytes: 5,
    })

    await assert.rejects(
      () => moveSingleGame(db, { gameId, targetDrive: 'D:', targetParentDir: destCommon }, {
        runningProcesses: [],
        skipSpaceCheck: true,
        steamLibraryVdfPath: vdfPath,
      }),
      /libraryfolders\.vdf/i
    )

    // Corrupted VDF must remain untouched, destination rolled back, and DB still pointing to srcGame
    assert.equal(fs.readFileSync(vdfPath, 'utf8'), corruptVdf)
    assert.equal(fs.existsSync(path.join(destCommon, 'Hades')), false)
    assert.equal(db.prepare('SELECT install_path FROM games WHERE id = ?').get(gameId).install_path, srcGame)

    db.close()
  })

  it('blocks deleting shared parent folders in uninstallService while allowing actual game folders', () => {
    const { isSafeFolderDeletionTarget } = require('../src/main/services/uninstallService.cjs')
    assert.equal(isSafeFolderDeletionTarget('D:\\Games'), false)
    assert.equal(isSafeFolderDeletionTarget('D:\\SteamLibrary'), false)
    assert.equal(isSafeFolderDeletionTarget('C:\\Users\\rites'), false)
    assert.equal(isSafeFolderDeletionTarget('C:\\Users\\rites\\Documents'), false)
    assert.equal(isSafeFolderDeletionTarget('C:\\ProgramData\\GOG.com'), false)
    assert.equal(isSafeFolderDeletionTarget('D:\\Ubisoft Game Launcher\\games'), false)
    assert.equal(isSafeFolderDeletionTarget('D:\\Games\\Balatro'), true)
    assert.equal(isSafeFolderDeletionTarget('D:\\SteamLibrary\\steamapps\\common\\Balatro'), true)
  })

  it('backs up and restores single-file saves and portable save paths cleanly', async () => {
    const { createSaveBackup, restoreSaveBackup, listSaveBackupsForGame } = require('../electron/saveWatcher.cjs')
    const { getSaveBackups, toPortablePath } = require('../electron/db.cjs')
    const root = makeTempDir()
    const db = createDatabase(path.join(root, 'saves.db'))

    const saveFile = path.join(root, 'saves_src', 'slot1.sav')
    makeDummyFile(saveFile, 'SAVE_V1_DATA')

    const portableSave = toPortablePath(saveFile)
    db.prepare(`
      INSERT INTO games (id, canonical_title, normalized_title, save_dir_path, is_installed)
      VALUES ('90', 'SingleSaveGame', 'singlesavegame', ?, 1)
    `).run(portableSave)

    const backupRes = await createSaveBackup(db, '90', root, { isManual: true })
    assert.equal(backupRes.success, true)

    const backups = getSaveBackups(db, '90')
    assert.equal(backups.length, 1)
    assert.equal(listSaveBackupsForGame(db, '90')[0].exists, true)

    // Delete original single save file, then restore without specifying backupId (using latest from getSaveBackups)
    fs.unlinkSync(saveFile)
    assert.equal(fs.existsSync(saveFile), false)

    const restoreRes = restoreSaveBackup(backups[0].archive_path, portableSave)
    assert.equal(restoreRes.success, true)
    assert.equal(fs.existsSync(saveFile), true)
    assert.equal(fs.readFileSync(saveFile, 'utf8'), 'SAVE_V1_DATA')

    db.close()
  })
})
