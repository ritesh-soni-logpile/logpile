const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const {
  parseDfPosixOutput,
  parseLspciGpuOutput,
  parseProcessListOutput,
} = require('../src/main/services/osPlatform.cjs')
const { scanLinuxStores } = require('../src/main/services/scanners/linuxStoreScanner.cjs')
const { detectEmulatorsInRoot } = require('../src/main/services/emulatorService.cjs')
const { resolveWritableAppDataDir } = require('../electron/pathUtils.cjs')

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function writeFile(filePath, content = '') {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, content)
}

test('v1.4.8 Linux Port & Cross-Platform Support', async (t) => {
  await t.test('parses Linux df -B1 -P, lspci GPUs, and ps process output cleanly', () => {
    const dfSample = [
      'Filesystem     1B-blocks        Used    Available Capacity Mounted on',
      'tmpfs         4194304000           0   4194304000       0% /dev/shm',
      '/dev/nvme0n1p2 500000000000 100000000000 400000000000      20% /',
      '/dev/mmcblk0p1 256000000000  64000000000 192000000000      25% /run/media/mmcblk0p1',
      '/dev/sda1     1000000000000 200000000000 800000000000      20% /mnt/games',
    ].join('\n')
    const disks = parseDfPosixOutput(dfSample)
    assert.equal(disks.length, 3)
    assert.equal(disks[0].drive, '/')
    assert.equal(disks[0].isOsDrive, true)
    assert.equal(disks[1].drive, '/run/media/mmcblk0p1')
    assert.equal(disks[2].drive, '/mnt/games')

    const lspciSample = [
      '00:00.0 Host bridge: Advanced Micro Devices, Inc. [AMD] VanGogh Root Complex',
      '04:00.0 VGA compatible controller: Advanced Micro Devices, Inc. [AMD/ATI] VanGogh [AMD Custom GPU 0405] (rev ae)',
    ].join('\n')
    const gpus = parseLspciGpuOutput(lspciSample)
    assert.equal(gpus.length, 1)
    assert.match(gpus[0], /AMD Custom GPU 0405/)

    const psSample = 'systemd\nsteam\npcsx2-qt\ngamescope\n'
    const procs = parseProcessListOutput(psSample, 'linux')
    assert.ok(procs.has('steam'))
    assert.ok(procs.has('pcsx2-qt'))
    assert.ok(procs.has('gamescope'))
  })

  await t.test('scanLinuxStores discovers Steam, Heroic (Epic/GOG/Amazon), Lutris, Bottles, and Flatpak games', async () => {
    const tmp = makeTempDir('logpile-linux-stores-')
    try {
      const steamRoot = path.join(tmp, '.local', 'share', 'Steam')
      const heroicDir = path.join(tmp, '.config', 'heroic')
      const lutrisDir = path.join(tmp, '.config', 'lutris', 'games')
      const bottlesDir = path.join(tmp, '.local', 'share', 'bottles', 'bottles')
      const flatpakDir = path.join(tmp, '.local', 'share', 'flatpak', 'exports', 'share', 'applications')

      // Linux Steam
      writeFile(
        path.join(steamRoot, 'steamapps', 'libraryfolders.vdf'),
        `"libraryfolders"\n{\n\t"0"\n\t{\n\t\t"path"\t\t"${steamRoot.replace(/\\/g, '\\\\')}"\n\t}\n}`,
      )
      writeFile(
        path.join(steamRoot, 'steamapps', 'appmanifest_620.acf'),
        `"AppState"\n{\n\t"appid"\t\t"620"\n\t"name"\t\t"Portal 2"\n\t"installdir"\t\t"Portal 2"\n\t"SizeOnDisk"\t\t"12000000000"\n}`,
      )

      // Heroic (Epic + GOG + Amazon)
      writeFile(
        path.join(heroicDir, 'legendaryConfig', 'legendary', 'installed.json'),
        JSON.stringify({ Sugar: { title: 'Celeste', install_path: '/games/Celeste', install_size: 1200000 } }),
      )
      writeFile(
        path.join(heroicDir, 'gog_store', 'installed.json'),
        JSON.stringify({ installed: [{ appName: '1207658924', title: 'Hollow Knight', install_path: '/games/HollowKnight' }] }),
      )
      writeFile(
        path.join(heroicDir, 'nile_config', 'installed.json'),
        JSON.stringify([{ id: 'amzn1.game.1', title: 'Control', path: '/games/Control', size: 3500000 }]),
      )

      // Lutris
      writeFile(
        path.join(lutrisDir, 'hades-123.yml'),
        'name: Hades\ngame:\n  exe: /games/Hades/Hades.exe\n  working_dir: /games/Hades\n',
      )

      // Bottles
      writeFile(
        path.join(bottlesDir, 'GamingBottle', 'bottle.yml'),
        'Name: GamingBottle\nEnvironment: Gaming\nExternal_Programs:\n  Cuphead:\n    executable: /games/Cuphead/Cuphead.exe\n',
      )

      // Flatpak
      writeFile(
        path.join(flatpakDir, 'net.supertuxkart.SuperTuxKart.desktop'),
        '[Desktop Entry]\nName=SuperTuxKart\nCategories=Game;ArcadeGame;\n',
      )

      const records = await scanLinuxStores(null, {
        forceMock: true,
        homeDir: tmp,
        steamRoots: [steamRoot],
        heroicDirs: [heroicDir],
        lutrisDirs: [lutrisDir],
        bottlesDirs: [bottlesDir],
        flatpakDirs: [flatpakDir],
      })

      const titles = records.map((r) => `${r.platform}:${r.title}`)
      assert.ok(titles.includes('steam:Portal 2'))
      assert.ok(titles.includes('epic:Celeste'))
      assert.ok(titles.includes('gog:Hollow Knight'))
      assert.ok(titles.includes('amazon:Control'))
      assert.ok(titles.includes('lutris:Hades'))
      assert.ok(titles.includes('bottles:Cuphead (GamingBottle)'))
      assert.ok(titles.includes('flatpak:SuperTuxKart'))
    } finally {
      try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
    }
  })

  await t.test('detectEmulatorsInRoot detects Linux .AppImage and native binaries cleanly', () => {
    const tmp = makeTempDir('logpile-linux-emu-')
    try {
      const pcsx2AppImg = path.join(tmp, 'PCSX2', 'PCSX2-v2.2.0-linux-appimage-x64-Qt.AppImage')
      const dolphinBin = path.join(tmp, 'Dolphin', 'dolphin-emu')
      const mgbaAppImg = path.join(tmp, 'mGBA', 'mGBA-0.10.5.AppImage')
      writeFile(pcsx2AppImg, 'appimage')
      writeFile(dolphinBin, 'elf')
      writeFile(mgbaAppImg, 'appimage')
      writeFile(path.join(tmp, 'ROMs', 'PS2', 'Game.iso'), 'iso')

      const { detected } = detectEmulatorsInRoot(tmp, { forceLinux: true, documentsDir: path.join(tmp, 'NoDocs') })
      assert.equal(path.normalize(detected.pcsx2.exePath), path.normalize(pcsx2AppImg))
      assert.equal(path.normalize(detected.dolphin.exePath), path.normalize(dolphinBin))
      assert.equal(path.normalize(detected.mgba.exePath), path.normalize(mgbaAppImg))
      assert.equal(detected.pcsx2.romFolders.length, 1)
    } finally {
      try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
    }
  })

  await t.test('resolveWritableAppDataDir keeps AppImage portable when writable and falls back to XDG/tmp on read-only mounts', () => {
    const norm = (p) => String(p).replace(/\\/g, '/')

    // 1. Read-only Firejail --read-only=$PWD around AppImage falls back to XDG_DATA_HOME/Logpile
    const firejailFallback = resolveWritableAppDataDir({
      isPackaged: true,
      platform: 'linux',
      exePath: '/tmp/.mount_Logpil1234/logpile',
      appImagePath: '/readonly/workdir/Logpile-1.4.83-x86_64.AppImage',
      xdgDataHome: '/home/tester/.local/share',
      homeDir: '/home/tester',
      tmpDir: '/tmp',
      canWriteDir: (d) => norm(d).startsWith('/home/tester/.local/share'),
    })
    assert.equal(norm(firejailFallback), '/home/tester/.local/share/Logpile')

    // 2. Portable USB pendrive with writable AppImage parent dir keeps logpile_data beside AppImage
    const portableUsb = resolveWritableAppDataDir({
      isPackaged: true,
      platform: 'linux',
      exePath: '/tmp/.mount_Logpil9999/logpile',
      appImagePath: '/run/media/deck/USB/Logpile-1.4.83-x86_64.AppImage',
      xdgDataHome: '/home/deck/.local/share',
      homeDir: '/home/deck',
      tmpDir: '/tmp',
      canWriteDir: () => true,
    })
    assert.equal(norm(portableUsb), '/run/media/deck/USB/logpile_data')

    // 3. System .deb install in /opt/Logpile skips /opt and uses ~/.local/share/Logpile (or /tmp fallback)
    const debFallback = resolveWritableAppDataDir({
      isPackaged: true,
      platform: 'linux',
      exePath: '/opt/Logpile/logpile',
      appImagePath: '',
      homeDir: '/home/deck',
      tmpDir: '/tmp',
      canWriteDir: (d) => norm(d) === '/tmp/logpile_data',
    })
    assert.equal(norm(debFallback), '/tmp/logpile_data')
  })
})
