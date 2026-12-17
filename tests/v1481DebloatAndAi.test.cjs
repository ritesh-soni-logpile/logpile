const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const Database = require('better-sqlite3')

const { createDatabase, getAppConfig } = require('../electron/db.cjs')
const {
  getDataFootprint,
  pruneDatabaseBackups,
  compressArtworkCache,
  runAutoStorageDebloatIfNeeded,
} = require('../src/main/services/storageOptimizerService.cjs')
const {
  AI_PROVIDER_PRESETS,
  getAiProviderConfig,
  saveAiProviderConfig,
  validateProviderEndpoint,
  listLocalServerModels,
} = require('../src/main/services/aiProviderClient.cjs')
const { getModelStatus, buildCompleteThemePackage, askGamingAssistant } = require('../src/main/services/aiService.cjs')
const { findRecommendationCandidates } = require('../src/main/services/indexerService.cjs')
const { syncGogOwnedFromLocalCache } = require('../src/main/services/storeSyncService.cjs')

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

test('v1.4.81 Storage Debloat, Multi-Provider AI & Store Sync', async (t) => {
  await t.test('pruneDatabaseBackups keeps newest 10 snapshots and removes legacy artwork_cache-* folders', async () => {
    const tmp = makeTempDir('logpile-v1481-prune-')
    try {
      const backupsDir = path.join(tmp, 'backups')
      fs.mkdirSync(backupsDir, { recursive: true })
      for (let i = 0; i < 14; i++) {
        const dbFile = path.join(backupsDir, `logpile-${String(i).padStart(2, '0')}.db`)
        fs.writeFileSync(dbFile, 'SQLite format 3\0' + 'x'.repeat(256))
        const tms = new Date(Date.now() - (20 - i) * 1000)
        fs.utimesSync(dbFile, tms, tms)
      }
      const legacyArt = path.join(backupsDir, 'artwork_cache-2026-01-01')
      fs.mkdirSync(legacyArt, { recursive: true })
      fs.writeFileSync(path.join(legacyArt, 'big.png'), 'IMGDATA'.repeat(100))

      const res = await pruneDatabaseBackups(tmp, 10)
      assert.equal(res.removedFiles, 4)
      assert.equal(res.removedDirs, 1)
      assert.equal(fs.existsSync(legacyArt), false)
      const remaining = fs.readdirSync(backupsDir).filter((f) => f.endsWith('.db'))
      assert.equal(remaining.length, 10)
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  await t.test('compressArtworkCache deduplicates format pairs and updates DB URLs, and auto-debloat marks v1.4.81', async () => {
    const tmp = makeTempDir('logpile-v1481-art-')
    let db = null
    try {
      db = createDatabase(path.join(tmp, 'logpile.db'))
      const artDir = path.join(tmp, 'artwork_database')
      fs.mkdirSync(artDir, { recursive: true })
      const jpgPath = path.join(artDir, 'pathofexile-hero.jpg')
      const pngPath = path.join(artDir, 'pathofexile-hero.png')
      const logoPngPath = path.join(artDir, 'pathofexile-logo.png')
      fs.writeFileSync(jpgPath, 'JPG_SMALL')
      fs.writeFileSync(pngPath, 'PNG_DUPLICATE')
      fs.writeFileSync(logoPngPath, 'PNG_TRANSPARENT_LOGO'.repeat(20))

      db.prepare(`
        INSERT INTO games (id, canonical_title, normalized_title, hero_url, logo_url, is_installed)
        VALUES ('1', 'Path of Exile', 'path of exile', ?, ?, 1)
      `).run(pathToFileURL(pngPath).href, pathToFileURL(logoPngPath).href)

      const res = await compressArtworkCache(db, tmp, { preset: '2k' })
      assert.equal(res.duplicatesRemoved, 1)
      assert.equal(res.bytesSaved, 'PNG_DUPLICATE'.length)
      assert.equal(fs.existsSync(pngPath), false)
      assert.equal(fs.existsSync(jpgPath), true)
      assert.equal(fs.existsSync(logoPngPath), true)

      // Second run with nothing left to compress or remove must report 0 bytes saved (not logo bytes!)
      const res2 = await compressArtworkCache(db, tmp, { preset: '2k' })
      assert.equal(res2.filesCompressed, 0)
      assert.equal(res2.duplicatesRemoved, 0)
      assert.equal(res2.bytesSaved, 0)
      const row = db.prepare('SELECT hero_url FROM games WHERE id = ?').get('1')
      assert.ok(row.hero_url.endsWith('pathofexile-hero.jpg'))

      const footprint = await getDataFootprint(tmp)
      assert.equal(footprint.artwork_database.files, 2)

      const mig1 = await runAutoStorageDebloatIfNeeded(db, tmp)
      assert.equal(mig1.skipped, false)
      assert.equal(getAppConfig(db, 'storage_debloat_version'), '1.4.82-logos')

      const mig2 = await runAutoStorageDebloatIfNeeded(db, tmp)
      assert.equal(mig2.skipped, true)
      db.close()
      db = null
    } finally {
      try { db?.close() } catch {}
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  await t.test('AI provider config persists local/Ollama/LM Studio/Cloud presets cleanly', () => {
    const tmp = makeTempDir('logpile-v1481-ai-')
    let db = null
    try {
      db = createDatabase(path.join(tmp, 'logpile.db'))
      assert.ok(AI_PROVIDER_PRESETS.ollama)
      assert.ok(AI_PROVIDER_PRESETS.lmstudio)
      assert.ok(AI_PROVIDER_PRESETS.gemini)
      assert.ok(AI_PROVIDER_PRESETS.openai)
      assert.ok(AI_PROVIDER_PRESETS.anthropic)

      saveAiProviderConfig(db, {
        provider: 'ollama',
        endpoint: 'http://localhost:11434/v1',
        model: 'qwen2.5:7b',
      })
      const loaded = getAiProviderConfig(db)
      assert.equal(loaded.provider, 'ollama')
      assert.equal(loaded.endpoint, 'http://localhost:11434/v1')
      assert.equal(loaded.model, 'qwen2.5:7b')
      db.close()
      db = null
    } finally {
      try { db?.close() } catch {}
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  await t.test('syncGogOwnedFromLocalCache imports uninstalled GOG titles without login', async () => {
    const tmp = makeTempDir('logpile-v1481-gog-')
    let db = null
    let gogDb = null
    try {
      db = createDatabase(path.join(tmp, 'logpile.db'))
      const gogDbPath = path.join(tmp, 'galaxy-2.0.db')
      gogDb = new Database(gogDbPath)
      gogDb.exec('CREATE TABLE LibraryReleases (releaseKey TEXT); CREATE TABLE LimitedDetails (productId INTEGER, title TEXT);')
      gogDb.prepare('INSERT INTO LibraryReleases (releaseKey) VALUES (?)').run('gog_1207658924')
      gogDb.prepare('INSERT INTO LimitedDetails (productId, title) VALUES (?, ?)').run(1207658924, 'The Witcher 3: Wild Hunt')
      gogDb.close()
      gogDb = null

      const stats = await syncGogOwnedFromLocalCache(db, { gogDbPath })
      assert.equal(stats.fetchedCount, 1)
      const row = db.prepare('SELECT canonical_title, is_installed FROM games WHERE canonical_title = ?').get('The Witcher 3: Wild Hunt')
      assert.equal(row.canonical_title, 'The Witcher 3: Wild Hunt')
      assert.equal(row.is_installed, 0)
      db.close()
      db = null
    } finally {
      try { gogDb?.close() } catch {}
      try { db?.close() } catch {}
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  await t.test('API key security: encrypts stored keys, strips secrets from renderer config, rejects remote http, and enables external AI status', () => {
    const tmp = makeTempDir('logpile-v1481-sec-')
    let db = null
    try {
      db = createDatabase(path.join(tmp, 'logpile.db'))
      assert.throws(() => validateProviderEndpoint('http://evil-remote-host.example/v1'), /HTTPS/i)
      assert.throws(() => validateProviderEndpoint('http://172.32.0.1/v1'), /HTTPS/i)
      assert.throws(() => validateProviderEndpoint('http://100.128.0.1/v1'), /HTTPS/i)
      assert.throws(() => validateProviderEndpoint('http://fctest.com/v1'), /HTTPS/i)
      assert.equal(validateProviderEndpoint('http://localhost:11434/v1'), 'http://localhost:11434/v1')
      assert.equal(validateProviderEndpoint('http://192.168.0.131:10100/inference/v1'), 'http://192.168.0.131:10100/inference/v1')
      assert.equal(validateProviderEndpoint('http://100.101.20.30:10100/inference/v1'), 'http://100.101.20.30:10100/inference/v1')
      assert.equal(validateProviderEndpoint('http://10.0.0.5:11434/v1'), 'http://10.0.0.5:11434/v1')
      assert.equal(validateProviderEndpoint('http://172.16.0.10:1234/v1'), 'http://172.16.0.10:1234/v1')
      assert.equal(validateProviderEndpoint('http://gpu-box.tailnet.ts.net/v1'), 'http://gpu-box.tailnet.ts.net/v1')

      const saved = saveAiProviderConfig(db, {
        provider: 'openai',
        endpoint: 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
        apiKey: 'sk-test-secret-12345',
      })
      assert.equal(saved.hasApiKey, true)
      assert.equal(saved.apiKey, undefined)

      const rendererCfg = getAiProviderConfig(db)
      assert.equal(rendererCfg.hasApiKey, true)
      assert.equal(rendererCfg.apiKey, undefined)

      const internalCfg = getAiProviderConfig(db, { includeSecret: true })
      assert.equal(internalCfg.apiKey, 'sk-test-secret-12345')

      const rawRow = db.prepare("SELECT value FROM app_settings WHERE key = 'ai_api_key'").get()
      assert.ok(rawRow.value.startsWith('enc:') || rawRow.value.startsWith('enc2:'))
      assert.ok(!rawRow.value.includes('sk-test-secret-12345'))

      const aiStatus = getModelStatus(null, db)
      assert.equal(aiStatus.installed, true)
      assert.equal(aiStatus.provider, 'openai')
      assert.equal(aiStatus.modelName, 'gpt-4o-mini')

      db.close()
      db = null
    } finally {
      try { db?.close() } catch {}
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  await t.test('AI grounding & theme suite: short-session installed picks stay installed and flat schema builds full JSON theme', async () => {
    const tmp = makeTempDir('logpile-v1481-theme-')
    let db = null
    try {
      db = createDatabase(path.join(tmp, 'logpile.db'))
      db.prepare(`
        INSERT INTO games (id, canonical_title, normalized_title, genre, hltb_main_hours, is_installed, is_utility, is_dlc, is_hidden)
        VALUES
          ('g1', 'Hades', 'hades', 'Action, Roguelike', 22, 1, 0, 0, 0),
          ('g2', 'Rocket League', 'rocket league', 'Sports, Racing', 2, 1, 0, 0, 0),
          ('g3', 'Starfield', 'starfield', 'RPG', 40, 0, 0, 0, 0)
      `).run()

      const picks = findRecommendationCandidates(db, 'idk i have 15 min and dont want to download a new game', 5)
      assert.ok(picks.length >= 1)
      assert.equal(picks.every((p) => p.isInstalled === true), true)

      const pkg = buildCompleteThemePackage({
        name: 'Crimson Ronin',
        accent: '#ef4444',
        secondaryAccent: '#f59e0b',
        baseBg: '#ffffff', // should clamp light bg back to dark mode!
        welcomeWordmark: 'CRIMSON RONIN',
        welcomeAudio: 'tactical',
        particleStyle: 'rain',
        badge: 'RONIN',
        icon: 'sword',
      })
      assert.equal(pkg.format, 'logpile-complete-theme')
      assert.equal(pkg.palette.base, '#08090d')
      assert.equal(pkg.palette.accent, '#ef4444')
      assert.equal(pkg.welcome.wordmark, 'CRIMSON RONIN')
      assert.equal(pkg.welcome.particleStyle, 'rain')
      assert.ok(pkg.customCss.includes('--accent: #ef4444'))
      assert.equal(pkg.fpsHud.badge, 'RONIN')
      assert.equal(pkg.fpsHud.icon, 'sword')

      db.close()
      db = null
    } finally {
      try { db?.close() } catch {}
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  await t.test('listLocalServerModels sends Bearer auth from inline or saved encrypted API key', async () => {
    const tmp = makeTempDir('logpile-v1481-models-')
    let db = null
    let server = null
    try {
      db = createDatabase(path.join(tmp, 'logpile.db'))
      saveAiProviderConfig(db, {
        provider: 'custom',
        endpoint: 'http://127.0.0.1:10100/inference/v1',
        model: 'qwen-35b',
        apiKey: 'mag-saved-secret',
      })

      server = http.createServer((req, res) => {
        if (req.url === '/inference/v1/models') {
          if (req.headers.authorization === 'Bearer mag-inline-key') {
            res.writeHead(200, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ data: [{ id: 'magnitude-35b-inline' }] }))
            return
          }
          if (req.headers.authorization === 'Bearer mag-saved-secret') {
            res.writeHead(200, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ data: [{ id: 'magnitude-35b-saved' }] }))
            return
          }
          res.writeHead(401, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Unauthorized' }))
          return
        }
        res.writeHead(404).end()
      })

      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
      const port = server.address().port
      const base = `http://127.0.0.1:${port}/inference/v1`

      const inlineRes = await listLocalServerModels('custom', base, { apiKey: 'mag-inline-key', db })
      assert.equal(inlineRes.success, true)
      assert.deepEqual(inlineRes.models, ['magnitude-35b-inline'])

      const savedRes = await listLocalServerModels('custom', base, { db })
      assert.equal(savedRes.success, true)
      assert.deepEqual(savedRes.models, ['magnitude-35b-saved'])

      db.close()
      db = null
    } finally {
      try { await new Promise((resolve) => server?.close(resolve) || resolve()) } catch {}
      try { db?.close() } catch {}
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })
})
