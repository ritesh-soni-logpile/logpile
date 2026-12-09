const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const AdmZip = require('adm-zip')

const { createDatabase, getGames, consolidateDuplicateGames } = require('../electron/db.cjs')
const { createSaveBackup } = require('../electron/saveWatcher.cjs')
const {
  getEmulatorDefinitions,
  detectEmulatorsInRoot,
  detectRomFoldersInRoot,
  resolveEmulatorSaveDir,
  buildEmulatorLaunchArgs,
  saveEmulatorConfig,
  getEmulatorConfig,
} = require('../src/main/services/emulatorService.cjs')
const {
  cleanRomTitle,
  detectConsoleHintFromPath,
  parseM3uPlaylist,
  scanEmulatorRoms,
  syncEmulatorLibrary,
  linkEmulatorSaveFolder,
} = require('../src/main/services/scanners/emulatorScanner.cjs')
const { mergeRecords } = require('../src/main/services/deduplicationService.cjs')
const { reconcileAllScanners } = require('../src/main/services/reconcileService.cjs')

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function writeFile(targetPath, contents = 'dummy') {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true })
  fs.writeFileSync(targetPath, contents)
}

test('v1.4.0 Emulator Engine (PCSX2, Dolphin, PPSSPP)', async (t) => {
  await t.test('detects PCSX2, Dolphin, and PPSSPP executables and portable save folders in root', () => {
    const tmp = makeTempDir('logpile-emu-detect-')
    try {
      const pcsx2Exe = path.join(tmp, 'PCSX2', 'pcsx2-qt.exe')
      const pcsx2Memcards = path.join(tmp, 'PCSX2', 'memcards')
      const dolphinExe = path.join(tmp, 'dolphin-2609a-x64', 'Dolphin.exe')
      const dolphinSave = path.join(tmp, 'dolphin-2609a-x64', 'User', 'Wii')
      const ppssppExe = path.join(tmp, 'PPSSPP', 'PPSSPPWindows64.exe')
      const ppssppSave = path.join(tmp, 'PPSSPP', 'memstick', 'PSP', 'SAVEDATA')

      writeFile(pcsx2Exe)
      fs.mkdirSync(pcsx2Memcards, { recursive: true })
      writeFile(dolphinExe)
      fs.mkdirSync(dolphinSave, { recursive: true })
      writeFile(ppssppExe)
      fs.mkdirSync(ppssppSave, { recursive: true })

      const { detected } = detectEmulatorsInRoot(tmp, { documentsDir: path.join(tmp, 'NoDocs') })

      assert.equal(path.normalize(detected.pcsx2.exePath), path.normalize(pcsx2Exe))
      assert.equal(path.normalize(detected.pcsx2.saveDir), path.normalize(pcsx2Memcards))

      assert.equal(path.normalize(detected.dolphin.exePath), path.normalize(dolphinExe))
      assert.equal(path.normalize(detected.dolphin.saveDir), path.normalize(dolphinSave))

      assert.equal(path.normalize(detected.ppsspp.exePath), path.normalize(ppssppExe))
      assert.equal(path.normalize(detected.ppsspp.saveDir), path.normalize(ppssppSave))
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  await t.test('cleans ROM titles by stripping region, revision, disc, and dump tags', () => {
    assert.equal(cleanRomTitle('Shadow of the Colossus (USA) (En,Fr,Es).iso'), 'Shadow of the Colossus')
    assert.equal(cleanRomTitle('Super Mario Galaxy (Europe) (Rev 1) [!].rvz'), 'Super Mario Galaxy')
    assert.equal(cleanRomTitle('Final Fantasy X (USA) (v1.01).chd'), 'Final Fantasy X')
    assert.equal(cleanRomTitle('Metal Gear Solid - Peace Walker (USA) (Disc 1).cso'), 'Metal Gear Solid - Peace Walker')
    assert.equal(cleanRomTitle('Gran_Turismo_4_(USA).iso'), 'Gran Turismo 4')
    assert.equal(cleanRomTitle('K:\\Emulators\\ROMs\\PSP\\Globble\\EBOOT.PBP'), 'Globble')
    assert.equal(cleanRomTitle('K:\\Emulators\\ROMs\\Wii\\Ascii-Pong\\boot.dol'), 'Ascii-Pong')
    assert.equal(cleanRomTitle('EBOOT.PBP', 'Patapon (USA)'), 'Patapon')
  })

  await t.test('routes .elf to PCSX2, .dol to Dolphin, and prioritizes console subfolder hints on parent ROM folder', () => {
    const tmp = makeTempDir('logpile-emu-hints-')
    try {
      const romsRoot = path.join(tmp, 'ROMs')
      const ps2Elf = path.join(romsRoot, 'PS2', 'soccer_ps2.elf')
      const pspEboot = path.join(romsRoot, 'PSP', 'Globble', 'EBOOT.PBP')
      const wiiDol = path.join(romsRoot, 'Wii', 'Ascii-Pong', 'boot.dol')

      writeFile(ps2Elf, 'elf-data')
      writeFile(pspEboot, 'pbp-data')
      writeFile(wiiDol, 'dol-data')

      assert.equal(detectConsoleHintFromPath(ps2Elf), 'pcsx2')
      assert.equal(detectConsoleHintFromPath(pspEboot), 'ppsspp')
      assert.equal(detectConsoleHintFromPath(wiiDol), 'dolphin')

      const records = scanEmulatorRoms({
        emulators: {
          pcsx2: { exePath: 'C:\\pcsx2-qt.exe', romFolders: [romsRoot], enabled: true },
          dolphin: { exePath: 'C:\\Dolphin.exe', romFolders: [romsRoot], enabled: true },
          ppsspp: { exePath: 'C:\\PPSSPPWindows64.exe', romFolders: [romsRoot], enabled: true },
        },
      })

      assert.equal(records.length, 3)

      const ps2Rec = records.find((r) => r.emulatorId === 'pcsx2')
      const dolphinRec = records.find((r) => r.emulatorId === 'dolphin')
      const pspRec = records.find((r) => r.emulatorId === 'ppsspp')

      assert.equal(ps2Rec.canonicalTitle, 'soccer ps2')
      assert.equal(ps2Rec.romExtension, 'ELF')

      assert.equal(dolphinRec.canonicalTitle, 'Ascii-Pong')
      assert.equal(dolphinRec.romExtension, 'DOL')

      assert.equal(pspRec.canonicalTitle, 'Globble')
      assert.equal(pspRec.romExtension, 'PBP')
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  await t.test('auto-maps ROM subfolders in detectEmulatorsInRoot and reassigns stale DB entries on rescan', () => {
    const tmp = makeTempDir('logpile-emu-reassign-')
    const userData = path.join(tmp, 'userData')
    fs.mkdirSync(userData, { recursive: true })
    let db = null

    try {
      db = createDatabase(path.join(userData, 'logpile.db'))

      const pcsx2Exe = path.join(tmp, 'PCSX2', 'pcsx2-qt.exe')
      const dolphinExe = path.join(tmp, 'Dolphin', 'Dolphin.exe')
      const ppssppExe = path.join(tmp, 'PPSSPP', 'PPSSPPWindows64.exe')
      writeFile(pcsx2Exe)
      writeFile(dolphinExe)
      writeFile(ppssppExe)

      const ps2Elf = path.join(tmp, 'ROMs', 'PS2', 'soccer_ps2.elf')
      const wiiDol = path.join(tmp, 'ROMs', 'Wii', 'Ascii-Pong', 'boot.dol')
      const pspPbp = path.join(tmp, 'ROMs', 'PSP', 'Globble', 'EBOOT.PBP')
      writeFile(ps2Elf, 'elf')
      writeFile(wiiDol, 'dol')
      writeFile(pspPbp, 'pbp')

      // Simulate stale DB entry where soccer_ps2.elf was previously indexed under PPSSPP
      db.prepare(`
        INSERT INTO games (id, canonical_title, normalized_title, store_name, is_installed, install_path)
        VALUES ('stale-elf', 'soccer_ps2', 'soccerps2', 'PPSSPP', 1, ?)
      `).run(path.dirname(ps2Elf))
      db.prepare(`
        INSERT INTO game_sources (id, game_id, platform, platform_game_id, id_source, source_name, install_path, is_installed)
        VALUES ('stale-src', 'stale-elf', 'custom', ?, 'emulator:ppsspp', 'PPSSPP', ?, 1)
      `).run(`ppsspp::${ps2Elf.toLowerCase()}`, path.dirname(ps2Elf))

      const { detected } = detectEmulatorsInRoot(tmp, { documentsDir: path.join(tmp, 'NoDocs') })
      assert.deepEqual(detected.pcsx2.romFolders, [path.normalize(path.join(tmp, 'ROMs', 'PS2'))])
      assert.deepEqual(detected.dolphin.romFolders, [path.normalize(path.join(tmp, 'ROMs', 'Wii'))])
      assert.deepEqual(detected.ppsspp.romFolders, [path.normalize(path.join(tmp, 'ROMs', 'PSP'))])

      const cfg = saveEmulatorConfig(db, {
        rootDir: tmp,
        emulators: {
          pcsx2: { exePath: pcsx2Exe, romFolders: detected.pcsx2.romFolders, saveDir: detected.pcsx2.saveDir, enabled: true },
          dolphin: { exePath: dolphinExe, romFolders: detected.dolphin.romFolders, saveDir: detected.dolphin.saveDir, enabled: true },
          ppsspp: { exePath: ppssppExe, romFolders: detected.ppsspp.romFolders, saveDir: detected.ppsspp.saveDir, enabled: true },
        },
      })

      const res = syncEmulatorLibrary(db, cfg, { userDataPath: userData })
      assert.equal(res.scanned, 3)
      assert.equal(res.removed, 1)

      const games = getGames(db)
      const byEmu = Object.fromEntries(games.map((g) => [g.sources[0].idSource, g.canonical_title]))
      assert.equal(byEmu['emulator:pcsx2'], 'soccer ps2')
      assert.equal(byEmu['emulator:dolphin'], 'Ascii-Pong')
      assert.equal(byEmu['emulator:ppsspp'], 'Globble')

      db.close()
      db = null
    } finally {
      try { db?.close?.() } catch {}
      try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
    }
  })

  await t.test('builds accurate silent/fullscreen CLI launch flags for PCSX2, Dolphin, and PPSSPP', () => {
    const ps2Args = buildEmulatorLaunchArgs('pcsx2', 'D:\\ROMs\\PS2\\Okami (USA).iso')
    assert.equal(ps2Args, '-batch -fullscreen -- "D:\\ROMs\\PS2\\Okami (USA).iso"')

    const wiiArgs = buildEmulatorLaunchArgs('dolphin', 'D:\\ROMs\\Wii\\Metroid Prime Trilogy.rvz')
    assert.equal(wiiArgs, '-b -e "D:\\ROMs\\Wii\\Metroid Prime Trilogy.rvz"')

    const pspArgs = buildEmulatorLaunchArgs('ppsspp', 'D:\\ROMs\\PSP\\Crisis Core.cso')
    assert.equal(pspArgs, '--fullscreen "D:\\ROMs\\PSP\\Crisis Core.cso"')
  })

  await t.test('resolves save folders with portable and Documents fallbacks', () => {
    const tmp = makeTempDir('logpile-emu-save-')
    try {
      const docsDir = path.join(tmp, 'Documents')
      const dolphinDocsWii = path.join(docsDir, 'Dolphin Emulator', 'Wii')
      fs.mkdirSync(dolphinDocsWii, { recursive: true })

      const dolphinExeNoUser = path.join(tmp, 'Dolphin', 'Dolphin.exe')
      writeFile(dolphinExeNoUser)

      const resolved = resolveEmulatorSaveDir('dolphin', dolphinExeNoUser, { documentsDir: docsDir })
      assert.equal(path.normalize(resolved), path.normalize(dolphinDocsWii))
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  await t.test('groups .m3u multi-disc playlists, syncs to SQLite, links save folders, and creates ZIP backups', async () => {
    const tmp = makeTempDir('logpile-emu-sync-')
    const userData = path.join(tmp, 'userData')
    fs.mkdirSync(userData, { recursive: true })
    let db = null

    try {
      db = createDatabase(path.join(userData, 'logpile.db'))
      const pcsx2Exe = path.join(tmp, 'Emulators', 'PCSX2', 'pcsx2-qt.exe')
      const pcsx2Saves = path.join(tmp, 'Emulators', 'PCSX2', 'memcards')
      const ps2Roms = path.join(tmp, 'ROMs', 'PS2')

      writeFile(pcsx2Exe)
      writeFile(path.join(pcsx2Saves, 'Mcd001.ps2'), 'memory-card-data')

      // Multi-disc .m3u + standalone ROM
      writeFile(path.join(ps2Roms, 'Shadow Hearts (USA) (Disc 1).chd'), 'disc1-bytes')
      writeFile(path.join(ps2Roms, 'Shadow Hearts (USA) (Disc 2).chd'), 'disc2-bytes')
      writeFile(
        path.join(ps2Roms, 'Shadow Hearts (USA).m3u'),
        'Shadow Hearts (USA) (Disc 1).chd\nShadow Hearts (USA) (Disc 2).chd\n'
      )
      writeFile(path.join(ps2Roms, 'God of War (USA).iso'), 'gow-ps2-iso')

      const savedCfg = saveEmulatorConfig(db, {
        rootDir: path.join(tmp, 'Emulators'),
        emulators: {
          pcsx2: {
            exePath: pcsx2Exe,
            romFolders: [ps2Roms],
            saveDir: pcsx2Saves,
            enabled: true,
          },
        },
      })

      const loadedCfg = getEmulatorConfig(db)
      assert.equal(loadedCfg.emulators.pcsx2.romFolders.length, 1)

      const m3uDiscs = parseM3uPlaylist(path.join(ps2Roms, 'Shadow Hearts (USA).m3u'))
      assert.equal(m3uDiscs.length, 2)

      const scanned = scanEmulatorRoms(savedCfg)
      // 1 multi-disc .m3u + 1 standalone .iso = 2 titles (Disc 1 and Disc 2 are grouped)
      assert.equal(scanned.length, 2)
      assert.ok(scanned.some((r) => r.canonicalTitle === 'Shadow Hearts' && r.romExtension === 'M3U'))
      assert.ok(scanned.some((r) => r.canonicalTitle === 'God of War' && r.romExtension === 'ISO'))

      const syncRes = syncEmulatorLibrary(db, savedCfg, { userDataPath: userData })
      assert.equal(syncRes.created, 2)

      // Link save folder explicitly and verify save backup ZIP worker works
      const linkRes = linkEmulatorSaveFolder(db, 'pcsx2', pcsx2Saves)
      assert.equal(linkRes.updated, 2)

      // Verify PC game with the same title ("God of War") stays completely separate from PS2 ROM
      await mergeRecords(db, [
        {
          canonicalTitle: 'God of War',
          platform: 'steam',
          platformGameId: '1593500',
          idSource: 'steam-acf:appid',
          installPath: path.join(tmp, 'Steam', 'GodOfWar'),
          executablePath: path.join(tmp, 'Steam', 'GodOfWar', 'GoW.exe'),
          isInstalled: true,
        },
      ])

      // Verify consolidateDuplicateGames does NOT merge PS2 ROMs sharing the same ROM folder
      consolidateDuplicateGames(db)

      // Verify reconcileAllScanners does NOT delete emulator ROMs
      await reconcileAllScanners(db, { scannerResults: [], userDataPath: userData })

      const allGames = getGames(db)
      const emuGames = allGames.filter((g) => g.sources?.some((s) => String(s.idSource || '').startsWith('emulator:')))
      const pcGames = allGames.filter((g) => !g.sources?.some((s) => String(s.idSource || '').startsWith('emulator:')))

      assert.equal(emuGames.length, 2)
      assert.equal(pcGames.length, 1)
      assert.equal(pcGames[0].canonical_title, 'God of War')

      // Trigger real ZIP save backup via saveWatcher + saveBackupWorker
      const gowPs2 = emuGames.find((g) => g.canonical_title === 'God of War')
      assert.ok(gowPs2.save_dir_path)
      const backupRes = await createSaveBackup(db, gowPs2.id, userData, { isManual: true })
      assert.equal(backupRes.success, true)
      assert.ok(fs.existsSync(backupRes.archivePath))

      const zip = new AdmZip(backupRes.archivePath)
      const entryNames = zip.getEntries().map((e) => e.entryName)
      assert.ok(entryNames.some((n) => n.includes('Mcd001.ps2')))

      db.close()
      db = null
    } finally {
      try { db?.close?.() } catch {}
      try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
    }
  })

  await t.test('registry exposes all 7 v1.4.0 + v1.4.1 emulators cleanly', () => {
    const defs = getEmulatorDefinitions()
    assert.deepEqual(defs.map((d) => d.id), ['pcsx2', 'dolphin', 'ppsspp', 'mgba', 'melonds', 'mesen', 'bsnes', 'rmg', 'stella', 'a7800', 'handy', 'altirra', 'duckstation', 'lime3ds', 'cemu', 'retroarch', 'ares', 'bigpemu', 'xemu', 'xenia', 'rpcs3', 'vita3k', 'eden', 'shadps4', 'esde'])
  })

  await t.test('v1.4.1 Classic Nintendo & Handheld batch: detects mGBA, melonDS, Mesen, bsnes, maps ROM subfolders, cleans titles, builds CLI flags, and links saves', async () => {
    const tmp = makeTempDir('logpile-emu-v141-')
    const userData = path.join(tmp, 'userData')
    fs.mkdirSync(userData, { recursive: true })
    let db = null

    try {
      db = createDatabase(path.join(userData, 'logpile.db'))

      // Mock real folder structures matching K:\Emulators
      const mgbaExe = path.join(tmp, 'mGBA-0.10.5-win32', 'mGBA-0.10.5-win32', 'mGBA.exe')
      const mgbaSdl = path.join(tmp, 'mGBA-0.10.5-win32', 'mGBA-0.10.5-win32', 'mgba-sdl.exe')
      const mgbaSaves = path.join(tmp, 'mGBA-0.10.5-win32', 'mGBA-0.10.5-win32', 'saves')
      const melondsExe = path.join(tmp, 'melonDS-1.1-windows-x86_64', 'melonDS.exe')
      const melondsSaves = path.join(tmp, 'melonDS-1.1-windows-x86_64', 'saves')
      const mesenExe = path.join(tmp, 'Mesen_2.2.1_Windows', 'Mesen.exe')
      const mesenSaves = path.join(tmp, 'Mesen_2.2.1_Windows', 'Saves')
      const bsnesExe = path.join(tmp, 'bsnes-windows', 'bsnes-nightly', 'bsnes.exe')
      const bsnesSaves = path.join(tmp, 'bsnes-windows', 'bsnes-nightly', 'Saves')

      writeFile(mgbaExe)
      writeFile(mgbaSdl)
      writeFile(path.join(mgbaSaves, 'Metroid Fusion.sav'), 'gba-sram')
      writeFile(melondsExe)
      writeFile(path.join(melondsSaves, 'Mario Kart DS.sav'), 'nds-sav')
      writeFile(mesenExe)
      writeFile(path.join(mesenSaves, 'Super Mario Bros 3.sav'), 'nes-sav')
      writeFile(bsnesExe)
      writeFile(path.join(bsnesSaves, 'Chrono Trigger.srm'), 'snes-srm')

      // Mock ROM subfolders (GBA, GB, GBC, NDS, DS, NES, SNES, PCE) including .zip ROMs
      const romsRoot = path.join(tmp, 'ROMs')
      writeFile(path.join(romsRoot, 'GBA', 'Metroid Fusion (USA).gba'), 'gba')
      writeFile(path.join(romsRoot, 'GB', 'Tetris (World) (Rev 1).gb'), 'gb')
      writeFile(path.join(romsRoot, 'GBC', 'Pokemon Crystal Version (USA).zip'), 'gbc-zip')
      writeFile(path.join(romsRoot, 'NDS', 'Mario Kart DS (USA).nds'), 'nds')
      writeFile(path.join(romsRoot, 'DS', 'Castlevania - Dawn of Sorrow (USA).zip'), 'ds-zip')
      writeFile(path.join(romsRoot, 'NES', 'Super Mario Bros. 3 (USA).nes'), 'nes')
      writeFile(path.join(romsRoot, 'PCE', 'Bonks Adventure (USA).pce'), 'pce')
      writeFile(path.join(romsRoot, 'SNES', 'Chrono Trigger (USA).sfc'), 'sfc')

      const { detected } = detectEmulatorsInRoot(tmp, { documentsDir: path.join(tmp, 'NoDocs') })

      assert.equal(path.normalize(detected.mgba.exePath), path.normalize(mgbaExe))
      assert.equal(path.normalize(detected.mgba.saveDir), path.normalize(mgbaSaves))
      assert.equal(detected.mgba.romFolders.length, 3)

      assert.equal(path.normalize(detected.melonds.exePath), path.normalize(melondsExe))
      assert.equal(path.normalize(detected.melonds.saveDir), path.normalize(melondsSaves))
      assert.equal(detected.melonds.romFolders.length, 2)

      assert.equal(path.normalize(detected.mesen.exePath), path.normalize(mesenExe))
      assert.equal(path.normalize(detected.mesen.saveDir), path.normalize(mesenSaves))
      assert.equal(detected.mesen.romFolders.length, 2)

      assert.equal(path.normalize(detected.bsnes.exePath), path.normalize(bsnesExe))
      assert.equal(path.normalize(detected.bsnes.saveDir), path.normalize(bsnesSaves))
      assert.equal(detected.bsnes.romFolders.length, 1)

      // Title cleanup check
      assert.equal(cleanRomTitle('Metroid Fusion (USA).gba'), 'Metroid Fusion')
      assert.equal(cleanRomTitle('Mario Kart DS (USA).nds'), 'Mario Kart DS')
      assert.equal(cleanRomTitle('Super Mario Bros. 3 (USA).nes'), 'Super Mario Bros. 3')
      assert.equal(cleanRomTitle('Chrono Trigger (USA).sfc'), 'Chrono Trigger')
      assert.equal(cleanRomTitle('Pokemon Crystal Version (USA).zip'), 'Pokemon Crystal Version')

      // CLI fullscreen launch flags check
      assert.equal(buildEmulatorLaunchArgs('mgba', 'K:\\ROMs\\GBA\\Metroid.gba'), '-f "K:\\ROMs\\GBA\\Metroid.gba"')
      assert.equal(buildEmulatorLaunchArgs('melonds', 'K:\\ROMs\\NDS\\Mario.nds'), '-f "K:\\ROMs\\NDS\\Mario.nds"')
      assert.equal(buildEmulatorLaunchArgs('mesen', 'K:\\ROMs\\NES\\SMB3.nes'), '--fullscreen "K:\\ROMs\\NES\\SMB3.nes"')
      assert.equal(buildEmulatorLaunchArgs('bsnes', 'K:\\ROMs\\SNES\\CT.sfc'), '--fullscreen "K:\\ROMs\\SNES\\CT.sfc"')

      // Scan from shared parent ROMs/ folder and ensure zero cross-assignment of .zip / shared extensions
      const cfg = saveEmulatorConfig(db, {
        rootDir: tmp,
        emulators: {
          mgba: { exePath: mgbaExe, romFolders: [romsRoot], saveDir: mgbaSaves, enabled: true },
          melonds: { exePath: melondsExe, romFolders: [romsRoot], saveDir: melondsSaves, enabled: true },
          mesen: { exePath: mesenExe, romFolders: [romsRoot], saveDir: mesenSaves, enabled: true },
          bsnes: { exePath: bsnesExe, romFolders: [romsRoot], saveDir: bsnesSaves, enabled: true },
        },
      })

      const syncRes = syncEmulatorLibrary(db, cfg, { userDataPath: userData })
      assert.equal(syncRes.scanned, 8)
      assert.equal(syncRes.created, 8)

      const allGames = getGames(db)
      const byEmu = { mgba: [], melonds: [], mesen: [], bsnes: [] }
      for (const g of allGames) {
        const emuId = g.sources[0].idSource.replace('emulator:', '')
        if (byEmu[emuId]) byEmu[emuId].push(g.canonical_title)
      }

      assert.deepEqual(byEmu.mgba.sort(), ['Metroid Fusion', 'Pokemon Crystal Version', 'Tetris'])
      assert.deepEqual(byEmu.melonds.sort(), ['Castlevania - Dawn of Sorrow', 'Mario Kart DS'])
      assert.deepEqual(byEmu.mesen.sort(), ['Bonks Adventure', 'Super Mario Bros. 3'])
      assert.deepEqual(byEmu.bsnes.sort(), ['Chrono Trigger'])

      // Verify ZIP save backup works for bsnes .srm folder
      const chrono = allGames.find((g) => g.canonical_title === 'Chrono Trigger')
      assert.ok(chrono.save_dir_path)
      const backupRes = await createSaveBackup(db, chrono.id, userData, { isManual: true })
      assert.equal(backupRes.success, true)
      const zip = new AdmZip(backupRes.archivePath)
      assert.ok(zip.getEntries().some((e) => e.entryName.includes('Chrono Trigger.srm')))

      // Verify live K:\Emulators detection if drive K: is mounted
      if (fs.existsSync('K:\\Emulators')) {
        const liveDet = detectEmulatorsInRoot('K:\\Emulators')
        assert.ok(liveDet.detected.mgba?.exePath)
        assert.ok(liveDet.detected.melonds?.exePath)
        assert.ok(liveDet.detected.mesen?.exePath)
        assert.ok(liveDet.detected.bsnes?.exePath)
      }

      db.close()
      db = null
    } finally {
      try { db?.close?.() } catch {}
      try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
    }
  })

  await t.test('v1.4.2 N64 & Atari Classic batch: detects RMG, Stella, a7800, Handy, Altirra, maps ROM subfolders, cleans titles, and builds CLI flags', async () => {
    const tmp = makeTempDir('logpile-emu-v142-')
    try {
      const rmgExe = path.join(tmp, 'RMG-Portable-Windows64-v0.9.0', 'RMG.exe')
      const stellaExe = path.join(tmp, 'Stella-7.0c-windows', 'Stella-7.0c', 'Stella.exe')
      const a7800Exe = path.join(tmp, 'a7800-win-v5.2', 'a7800.exe')
      const handyExe = path.join(tmp, 'Handy', 'handy.exe')
      const altirraExe = path.join(tmp, 'Altirra-4.40', 'Altirra64.exe')

      writeFile(rmgExe)
      writeFile(stellaExe)
      writeFile(a7800Exe)
      writeFile(handyExe)
      writeFile(altirraExe)

      const romsRoot = path.join(tmp, 'ROMs')
      writeFile(path.join(romsRoot, 'N64', 'Super Mario 64 (USA).z64'), 'n64')
      writeFile(path.join(romsRoot, '2600', 'Pitfall! (USA).a26'), '2600')
      writeFile(path.join(romsRoot, '7800', 'Food Fight (USA).a78'), '7800')
      writeFile(path.join(romsRoot, 'Lynx', 'Chips Challenge (USA).lnx'), 'lynx')
      writeFile(path.join(romsRoot, 'Atari 800', 'Star Raiders (USA).atr'), 'atr')

      const { detected } = detectEmulatorsInRoot(tmp, { documentsDir: path.join(tmp, 'NoDocs') })

      assert.equal(path.normalize(detected.rmg.exePath), path.normalize(rmgExe))
      assert.equal(detected.rmg.romFolders.length, 1)
      assert.equal(path.normalize(detected.stella.exePath), path.normalize(stellaExe))
      assert.equal(detected.stella.romFolders.length, 1)
      assert.equal(path.normalize(detected.a7800.exePath), path.normalize(a7800Exe))
      assert.equal(detected.a7800.romFolders.length, 1)
      assert.equal(path.normalize(detected.handy.exePath), path.normalize(handyExe))
      assert.equal(detected.handy.romFolders.length, 1)
      assert.equal(path.normalize(detected.altirra.exePath), path.normalize(altirraExe))
      assert.equal(detected.altirra.romFolders.length, 1)

      assert.equal(cleanRomTitle('Super Mario 64 (USA).z64'), 'Super Mario 64')
      assert.equal(cleanRomTitle('Pitfall! (USA).a26'), 'Pitfall!')
      assert.equal(cleanRomTitle('Food Fight (USA).a78'), 'Food Fight')
      assert.equal(cleanRomTitle('Chips Challenge (USA).lnx'), 'Chips Challenge')
      assert.equal(cleanRomTitle('Star Raiders (USA).atr'), 'Star Raiders')

      assert.match(buildEmulatorLaunchArgs('rmg', 'C:\\ROMs\\N64\\SM64.z64'), /^--fullscreen "C:\\ROMs\\N64\\SM64\.z64"$/)
      assert.match(buildEmulatorLaunchArgs('stella', 'C:\\ROMs\\2600\\Pitfall.a26'), /^-fullscreen 1 "C:\\ROMs\\2600\\Pitfall\.a26"$/)
      assert.match(buildEmulatorLaunchArgs('altirra', 'C:\\ROMs\\800\\Star.atr'), /^\/f "C:\\ROMs\\800\\Star\.atr"$/)

      if (fs.existsSync('K:\\Emulators')) {
        const liveDet = detectEmulatorsInRoot('K:\\Emulators')
        assert.ok(liveDet.detected.rmg?.exePath)
        assert.ok(liveDet.detected.stella?.exePath)
        assert.ok(liveDet.detected.a7800?.exePath)
        assert.ok(liveDet.detected.handy?.exePath)
        assert.ok(liveDet.detected.altirra?.exePath)
      }
    } finally {
      try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
    }
  })

  await t.test('v1.4.3 Major Consoles batch: detects DuckStation, Lime 3DS, Cemu, maps ROM subfolders, cleans titles, and builds CLI flags', async () => {
    const tmp = makeTempDir('logpile-emu-v143-')
    try {
      const duckExe = path.join(tmp, 'DuckStation', 'duckstation-qt-x64-ReleaseLTCG.exe')
      const limeExe = path.join(tmp, 'Lime 3Ds', 'lime3ds.exe')
      const cemuExe = path.join(tmp, 'cemu-2.6-windows-x64', 'Cemu_2.6', 'Cemu.exe')

      writeFile(duckExe)
      writeFile(limeExe)
      writeFile(cemuExe)

      const romsRoot = path.join(tmp, 'ROMs')
      writeFile(path.join(romsRoot, 'PS1', 'Metal Gear Solid (USA) (Disc 1).chd'), 'ps1')
      writeFile(path.join(romsRoot, '3DS', 'The Legend of Zelda - A Link Between Worlds (USA).3ds'), '3ds')
      writeFile(path.join(romsRoot, 'Wii U', 'Mario Kart 8 (USA).wua'), 'wiiu')

      const { detected } = detectEmulatorsInRoot(tmp, { documentsDir: path.join(tmp, 'NoDocs') })

      assert.equal(path.normalize(detected.duckstation.exePath), path.normalize(duckExe))
      assert.equal(detected.duckstation.romFolders.length, 1)
      assert.equal(path.normalize(detected.lime3ds.exePath), path.normalize(limeExe))
      assert.equal(detected.lime3ds.romFolders.length, 1)
      assert.equal(path.normalize(detected.cemu.exePath), path.normalize(cemuExe))
      assert.equal(detected.cemu.romFolders.length, 1)

      assert.equal(cleanRomTitle('Metal Gear Solid (USA) (Disc 1).chd'), 'Metal Gear Solid')
      assert.equal(cleanRomTitle('The Legend of Zelda - A Link Between Worlds (USA).3ds'), 'The Legend of Zelda - A Link Between Worlds')
      assert.equal(cleanRomTitle('Mario Kart 8 (USA).wua'), 'Mario Kart 8')

      assert.match(buildEmulatorLaunchArgs('duckstation', 'C:\\ROMs\\PS1\\MGS.chd'), /^-fullscreen -batch "C:\\ROMs\\PS1\\MGS\.chd"$/)
      assert.match(buildEmulatorLaunchArgs('lime3ds', 'C:\\ROMs\\3DS\\ALBW.3ds'), /^-f "C:\\ROMs\\3DS\\ALBW\.3ds"$/)
      assert.match(buildEmulatorLaunchArgs('cemu', 'C:\\ROMs\\Wii U\\MK8.wua'), /^-f -g "C:\\ROMs\\Wii U\\MK8\.wua"$/)

      if (fs.existsSync('K:\\Emulators')) {
        const liveDet = detectEmulatorsInRoot('K:\\Emulators')
        assert.ok(liveDet.detected.duckstation?.exePath)
        assert.ok(liveDet.detected.lime3ds?.exePath)
        assert.ok(liveDet.detected.cemu?.exePath)
      }
    } finally {
      try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
    }
  })

  await t.test('v1.4.4 Multi-Core & Jaguar batch: detects RetroArch, ares, BigPEmu, maps ROM subfolders, cleans titles, and builds CLI flags', async () => {
    const tmp = makeTempDir('logpile-emu-v144-')
    try {
      const raExe = path.join(tmp, 'Retro Arch', 'retroarch.exe')
      const aresExe = path.join(tmp, 'ares-windows-x64', 'ares-v148', 'ares.exe')
      const jagExe = path.join(tmp, 'BigPEmu_v1221', 'BigPEmu.exe')

      writeFile(raExe)
      writeFile(aresExe)
      writeFile(jagExe)

      const romsRoot = path.join(tmp, 'ROMs')
      writeFile(path.join(romsRoot, 'RetroArch', 'Arcade Classics.lpl'), 'lpl')
      writeFile(path.join(romsRoot, 'Genesis', 'Sonic the Hedgehog 2 (World).md'), 'md')
      writeFile(path.join(romsRoot, 'Jaguar', 'Tempest 2000 (USA).j64'), 'j64')

      const { detected } = detectEmulatorsInRoot(tmp, { documentsDir: path.join(tmp, 'NoDocs') })

      assert.equal(path.normalize(detected.retroarch.exePath), path.normalize(raExe))
      assert.ok(detected.retroarch.romFolders.length >= 1)
      assert.equal(path.normalize(detected.ares.exePath), path.normalize(aresExe))
      assert.equal(detected.ares.romFolders.length, 1)
      assert.equal(path.normalize(detected.bigpemu.exePath), path.normalize(jagExe))
      assert.equal(detected.bigpemu.romFolders.length, 1)

      assert.equal(cleanRomTitle('Sonic the Hedgehog 2 (World).md'), 'Sonic the Hedgehog 2')
      assert.equal(cleanRomTitle('Tempest 2000 (USA).j64'), 'Tempest 2000')

      assert.match(buildEmulatorLaunchArgs('retroarch', 'C:\\ROMs\\RetroArch\\Arcade.lpl'), /^-f "C:\\ROMs\\RetroArch\\Arcade\.lpl"$/)
      assert.match(buildEmulatorLaunchArgs('ares', 'C:\\ROMs\\Genesis\\Sonic2.md'), /^--fullscreen "C:\\ROMs\\Genesis\\Sonic2\.md"$/)
      assert.match(buildEmulatorLaunchArgs('bigpemu', 'C:\\ROMs\\Jaguar\\Tempest2000.j64'), /^-fullscreen "C:\\ROMs\\Jaguar\\Tempest2000\.j64"$/)

      if (fs.existsSync('K:\\Emulators')) {
        const liveDet = detectEmulatorsInRoot('K:\\Emulators')
        assert.ok(liveDet.detected.retroarch?.exePath)
        assert.ok(liveDet.detected.ares?.exePath)
        assert.ok(liveDet.detected.bigpemu?.exePath)
      }
    } finally {
      try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
    }
  })

  await t.test('v1.4.5 Xbox Family batch: detects xemu and Xenia Canary, maps ROM subfolders, cleans titles, and builds CLI flags', async () => {
    const tmp = makeTempDir('logpile-emu-v145-')
    try {
      const xemuExe = path.join(tmp, 'xemu-0.8.139-windows-x86_64', 'xemu.exe')
      const xeniaExe = path.join(tmp, 'xenia_canary_windows', 'xenia_canary.exe')

      writeFile(xemuExe)
      writeFile(xeniaExe)

      const romsRoot = path.join(tmp, 'ROMs')
      writeFile(path.join(romsRoot, 'Xbox', 'Halo - Combat Evolved (USA).xiso'), 'xiso')
      writeFile(path.join(romsRoot, 'Xbox 360', 'Halo 3 (USA).iso'), 'x360')

      const { detected } = detectEmulatorsInRoot(tmp, { documentsDir: path.join(tmp, 'NoDocs') })

      assert.equal(path.normalize(detected.xemu.exePath), path.normalize(xemuExe))
      assert.ok(detected.xemu.romFolders.length >= 1)
      assert.equal(path.normalize(detected.xenia.exePath), path.normalize(xeniaExe))
      assert.equal(detected.xenia.romFolders.length, 1)

      assert.equal(cleanRomTitle('Halo - Combat Evolved (USA).xiso'), 'Halo - Combat Evolved')
      assert.equal(cleanRomTitle('Halo 3 (USA).iso'), 'Halo 3')

      assert.match(buildEmulatorLaunchArgs('xemu', 'C:\\ROMs\\Xbox\\Halo.xiso'), /^-full-screen -dvd_path "C:\\ROMs\\Xbox\\Halo\.xiso"$/)
      assert.match(buildEmulatorLaunchArgs('xenia', 'C:\\ROMs\\Xbox 360\\Halo3.iso'), /^--fullscreen "C:\\ROMs\\Xbox 360\\Halo3\.iso"$/)

      if (fs.existsSync('K:\\Emulators')) {
        const liveDet = detectEmulatorsInRoot('K:\\Emulators')
        assert.ok(liveDet.detected.xemu?.exePath)
        assert.ok(liveDet.detected.xenia?.exePath)
      }
    } finally {
      try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
    }
  })

  await t.test('v1.4.6 Final 5 Emulators & Frontend (RPCS3, Vita3K, Eden, shadPS4, ES-DE): detects exes, maps ROM subfolders, cleans titles, and builds CLI flags', async () => {
    const tmp = makeTempDir('logpile-emu-v146-')
    try {
      const rpcs3Exe = path.join(tmp, 'rpcs3-v0.0.43', 'rpcs3.exe')
      const vitaExe = path.join(tmp, 'Vita 3K', 'Vita3K.exe')
      const edenExe = path.join(tmp, 'Eden-Windows-v0.2.1-amd64-gcc-standard', 'eden.exe')
      const ps4Exe = path.join(tmp, 'shadPS4QtLauncher-win64-qt-2026-10-18-6f6b911', 'shadPS4QtLauncher.exe')
      const esdeExe = path.join(tmp, 'ES-DE_3.5.0-x64_Portable', 'ES-DE', 'ES-DE.exe')

      writeFile(rpcs3Exe)
      writeFile(vitaExe)
      writeFile(edenExe)
      writeFile(ps4Exe)
      writeFile(esdeExe)

      const romsRoot = path.join(tmp, 'ROMs')
      writeFile(path.join(romsRoot, 'PS3', 'Demon Souls (USA).iso'), 'ps3')
      writeFile(path.join(romsRoot, 'PS Vita', 'Persona 4 Golden (USA).vpk'), 'vpk')
      writeFile(path.join(romsRoot, 'Switch', 'Celeste (USA).nsp'), 'nsp')
      writeFile(path.join(romsRoot, 'PS4', 'Bloodborne (USA).pkg'), 'pkg')
      writeFile(path.join(romsRoot, 'ES-DE', 'gamelist.xml'), '<gameList/>')

      const { detected } = detectEmulatorsInRoot(tmp, { documentsDir: path.join(tmp, 'NoDocs') })

      assert.equal(path.normalize(detected.rpcs3.exePath), path.normalize(rpcs3Exe))
      assert.equal(detected.rpcs3.romFolders.length, 1)
      assert.equal(path.normalize(detected.vita3k.exePath), path.normalize(vitaExe))
      assert.equal(detected.vita3k.romFolders.length, 1)
      assert.equal(path.normalize(detected.eden.exePath), path.normalize(edenExe))
      assert.equal(detected.eden.romFolders.length, 1)
      assert.equal(path.normalize(detected.shadps4.exePath), path.normalize(ps4Exe))
      assert.equal(detected.shadps4.romFolders.length, 1)
      assert.equal(path.normalize(detected.esde.exePath), path.normalize(esdeExe))
      assert.equal(detected.esde.romFolders.length, 1)

      assert.equal(cleanRomTitle('Demon Souls (USA).iso'), 'Demon Souls')
      assert.equal(cleanRomTitle('Persona 4 Golden (USA).vpk'), 'Persona 4 Golden')
      assert.equal(cleanRomTitle('Celeste (USA).nsp'), 'Celeste')
      assert.equal(cleanRomTitle('Bloodborne (USA).pkg'), 'Bloodborne')

      assert.match(buildEmulatorLaunchArgs('rpcs3', 'C:\\ROMs\\PS3\\DeS.iso'), /^--no-gui --fullscreen "C:\\ROMs\\PS3\\DeS\.iso"$/)
      assert.match(buildEmulatorLaunchArgs('vita3k', 'C:\\ROMs\\PS Vita\\P4G.vpk'), /^-f "C:\\ROMs\\PS Vita\\P4G\.vpk"$/)
      assert.match(buildEmulatorLaunchArgs('eden', 'C:\\ROMs\\Switch\\Celeste.nsp'), /^-f -g "C:\\ROMs\\Switch\\Celeste\.nsp"$/)
      assert.match(buildEmulatorLaunchArgs('shadps4', 'C:\\ROMs\\PS4\\BB.pkg'), /^--fullscreen "C:\\ROMs\\PS4\\BB\.pkg"$/)

      if (fs.existsSync('K:\\Emulators')) {
        const liveDet = detectEmulatorsInRoot('K:\\Emulators')
        assert.ok(liveDet.detected.rpcs3?.exePath)
        assert.ok(liveDet.detected.vita3k?.exePath)
        assert.ok(liveDet.detected.eden?.exePath)
        assert.ok(liveDet.detected.shadps4?.exePath)
        assert.ok(liveDet.detected.esde?.exePath)
      }
    } finally {
      try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
    }
  })

  await t.test('v1.4.7 Master ROMs Root & Separate Emulator/ROM Folder Detection: maps ROMs from a separate romsRootDir and persists config', async () => {
    const tmp = makeTempDir('logpile-emu-v147-')
    const userData = path.join(tmp, 'userData')
    let db = null
    try {
      const emuRoot = path.join(tmp, 'Emulators')
      const romsRoot = path.join(tmp, 'SeparateROMs')
      const mgbaExe = path.join(emuRoot, 'mGBA-0.10.5-win32', 'mGBA.exe')
      const rmgExe = path.join(emuRoot, 'RMG-Portable-Windows64-v0.9.0', 'RMG.exe')
      writeFile(mgbaExe)
      writeFile(rmgExe)
      writeFile(path.join(romsRoot, 'GBA', 'Metroid Fusion.gba'), 'gba')
      writeFile(path.join(romsRoot, 'N64', 'Super Mario 64.z64'), 'n64')

      const romsOnly = detectRomFoldersInRoot(romsRoot)
      assert.equal(romsOnly.romFoldersByEmulator.mgba.length, 1)
      assert.equal(romsOnly.romFoldersByEmulator.rmg.length, 1)

      const combined = detectEmulatorsInRoot(emuRoot, { romsRootDir: romsRoot, documentsDir: path.join(tmp, 'NoDocs') })
      assert.equal(path.normalize(combined.detected.mgba.exePath), path.normalize(mgbaExe))
      assert.equal(combined.detected.mgba.romFolders.length, 1)
      assert.equal(combined.detected.rmg.romFolders.length, 1)

      fs.mkdirSync(userData, { recursive: true })
      db = createDatabase(path.join(userData, 'logpile.db'))
      const saved = saveEmulatorConfig(db, {
        rootDir: emuRoot,
        romsRootDir: romsRoot,
        emulators: {
          mgba: { exePath: mgbaExe, romFolders: combined.detected.mgba.romFolders },
        },
      })
      assert.equal(path.normalize(saved.rootDir), path.normalize(emuRoot))
      assert.equal(path.normalize(saved.romsRootDir), path.normalize(romsRoot))
      const reloaded = getEmulatorConfig(db)
      assert.equal(path.normalize(reloaded.romsRootDir), path.normalize(romsRoot))
      db.close()
      db = null
    } finally {
      try { db?.close?.() } catch {}
      try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
    }
  })

  await t.test('All 25 console emulator views render canonical_title and install_size_bytes safely', () => {
    const viewDir = path.join(__dirname, '..', 'src', 'components', 'emulators')
    const viewFiles = fs.readdirSync(viewDir).filter((f) => f.endsWith('.jsx'))
    assert.equal(viewFiles.length, 25, `Expected 25 emulator view files, found ${viewFiles.length}`)
    for (const file of viewFiles) {
      const code = fs.readFileSync(path.join(viewDir, file), 'utf8')
      assert.match(code, /canonical_title/, `${file} must read SQLite canonical_title`)
      assert.match(code, /install_size_bytes/, `${file} must read SQLite install_size_bytes`)
    }
  })
})
