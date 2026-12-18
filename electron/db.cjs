const Database = require('better-sqlite3')
const crypto = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { fileURLToPath } = require('node:url')
const { isUtilityTitle, isHiddenByDefaultTitle, isDlcTitle, isDlcException } = require('../src/main/services/utilityRules.cjs')
const { normalizeCanonicalTitle, cleanTitlePrefixes } = require('../src/main/services/deduplicationService.cjs')
const indexerService = require('../src/main/services/indexerService.cjs')
const { toPortablePath, resolvePortablePath } = require('./pathUtils.cjs')

function getElectronSafeStorage() {
  try {
    const electron = require('electron')
    if (electron?.safeStorage && electron.safeStorage.isEncryptionAvailable()) {
      return electron.safeStorage
    }
  } catch {}
  return null
}

function isSecretEncryptionAvailable() {
  return Boolean(getElectronSafeStorage())
}

function getLocalFallbackKey() {
  let userName = 'user'
  try {
    userName = os.userInfo().username || 'user'
  } catch {}
  const seed = `${os.hostname()}|${userName}|${os.homedir()}|logpile-vault-v1`
  return crypto.scryptSync(seed, 'logpile-local-salt', 32)
}

function encryptSecret(plainText) {
  const clean = String(plainText || '').trim()
  if (!clean) return ''
  if (clean.startsWith('enc:') || clean.startsWith('enc2:')) return clean
  const safeStorage = getElectronSafeStorage()
  if (safeStorage) {
    try {
      const buf = safeStorage.encryptString(clean)
      return `enc:${buf.toString('base64')}`
    } catch {}
  }
  try {
    const iv = crypto.randomBytes(12)
    const cipher = crypto.createCipheriv('aes-256-gcm', getLocalFallbackKey(), iv)
    const enc = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()])
    const tag = cipher.getAuthTag()
    return `enc2:${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`
  } catch {
    return ''
  }
}

function decryptSecret(db, settingKey, rawValue) {
  const val = String(rawValue || '').trim()
  if (!val) return ''
  const safeStorage = getElectronSafeStorage()
  if (val.startsWith('enc:')) {
    if (!safeStorage) return ''
    try {
      const buf = Buffer.from(val.slice(4), 'base64')
      return safeStorage.decryptString(buf)
    } catch {
      // Encrypted on a different Windows user/PC — fail gracefully
      return ''
    }
  }
  if (val.startsWith('enc2:')) {
    try {
      const parts = val.slice(5).split(':')
      if (parts.length !== 3) return ''
      const iv = Buffer.from(parts[0], 'base64')
      const tag = Buffer.from(parts[1], 'base64')
      const data = Buffer.from(parts[2], 'base64')
      const decipher = crypto.createDecipheriv('aes-256-gcm', getLocalFallbackKey(), iv)
      decipher.setAuthTag(tag)
      const dec = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
      // Upgrade to OS keyring / DPAPI if now available
      if (safeStorage && db && settingKey && dec) {
        try {
          const upgraded = `enc:${safeStorage.encryptString(dec).toString('base64')}`
          db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(settingKey, upgraded)
        } catch {}
      }
      return dec
    } catch {
      return ''
    }
  }
  // Auto-migrate legacy plaintext secret to encrypted storage
  if (db && settingKey) {
    try {
      const encrypted = encryptSecret(val)
      if (encrypted.startsWith('enc:') || encrypted.startsWith('enc2:')) {
        db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(settingKey, encrypted)
      }
    } catch {}
  }
  return val
}

function normalizeTitle(title) {
  return normalizeCanonicalTitle(title)
}

const PLATFORM_NAMES = new Set(['steam', 'epic', 'gog', 'custom'])
const SORT_FIELDS = new Set(['canonical_title', 'updated_at', 'install_size_bytes', 'last_played'])

function id() {
  return crypto.randomUUID()
}

function platformKeySql(column) {
  return `CASE
    WHEN LOWER(REPLACE(REPLACE(${column}, ' ', ''), '-', '')) LIKE 'steam%' THEN 'steam'
    WHEN LOWER(REPLACE(REPLACE(${column}, ' ', ''), '-', '')) LIKE 'epic%' THEN 'epic'
    WHEN LOWER(REPLACE(REPLACE(${column}, ' ', ''), '-', '')) LIKE 'gog%' THEN 'gog'
    ELSE 'custom'
  END`
}


function enforceUtilityClassification(db) {
  const update = db.prepare('UPDATE games SET is_utility = CASE WHEN @isUtility = 1 THEN 1 ELSE is_utility END, is_dlc = CASE WHEN @isUtility = 1 THEN 0 ELSE is_dlc END WHERE id = @id')
  const games = db.prepare('SELECT id, canonical_title FROM games').all()
  const migrate = db.transaction(() => {
    for (const game of games) update.run({ id: game.id, isUtility: isUtilityTitle(game.canonical_title) ? 1 : 0 })
  })
  migrate()
}

function enforceDlcClassification(db) {
  const update = db.prepare('UPDATE games SET is_dlc = @isDlc, is_utility = CASE WHEN @isDlc = 1 THEN 0 ELSE is_utility END WHERE id = @id')
  const games = db.prepare('SELECT id, canonical_title, is_dlc FROM games').all()
  const migrate = db.transaction(() => {
    for (const game of games) {
      const rawTitle = game.canonical_title || ''
      // If standalone sequel exception (Silent Hill, Evil Within, Metro base games), enforce is_dlc = 0
      if (isDlcException(rawTitle)) {
        if (game.is_dlc !== 0) {
          update.run({ id: game.id, isDlc: 0 })
        }
      } else if (isDlcTitle(rawTitle)) {
        if (game.is_dlc !== 1) {
          update.run({ id: game.id, isDlc: 1 })
        }
      }
    }
  })
  migrate()
}

function cleanupLegacyGameRecords(db) {
  try {
    const games = db.prepare("SELECT id, canonical_title, drive_letter, install_path FROM games WHERE canonical_title LIKE 'Deep Silver %' OR canonical_title LIKE '%Project Windfall%' OR canonical_title LIKE '%Xbox Game Studios%' OR (install_path IS NOT NULL AND drive_letter = 'C:' AND install_path NOT LIKE 'C:%')").all()
    if (!games || !games.length) return
    const update = db.prepare('UPDATE games SET canonical_title = @title, normalized_title = @norm, drive_letter = @drive WHERE id = @id')
    const migrate = db.transaction(() => {
      for (const g of games) {
        const cleaned = cleanTitlePrefixes ? cleanTitlePrefixes(g.canonical_title) : g.canonical_title
        const norm = normalizeCanonicalTitle(cleaned)
        let drive = g.drive_letter
        if (g.install_path && /^[a-zA-Z]:[/\\]/i.test(g.install_path)) {
          drive = `${g.install_path.charAt(0).toUpperCase()}:`
        }
        if (cleaned !== g.canonical_title || drive !== g.drive_letter) {
          update.run({ id: g.id, title: cleaned, norm, drive })
        }
      }
    })
    migrate()
  } catch {}
}

function consolidateDuplicateGames(db) {
  if (!db || typeof db.prepare !== 'function') return { merged: 0 }
  let mergedCount = 0

  try {
    const scoreCandidate = (g) => {
      let score = 0
      if (g.is_installed) score += 100
      if (g.developer && !/^unknown/i.test(String(g.developer).trim())) score += 50
      if (g.steamgriddb_id || g.hltb_id) score += 40
      if (g.cover_url || g.hero_url) score += 30
      if (Number(g.play_time_seconds || 0) > 0) score += 20
      const title = String(g.canonical_title || '')
      if (!title.includes('\uFFFD')) score += 10
      // Prefer clean mixed-case title over ALL-CAPS prefix mangling (e.g. "Unravel Two" over "UNRAVELT two")
      if (title !== title.toUpperCase() && !/^[A-Z]{4,}T\s/.test(title)) score += 15
      return score
    }

    const mergeGroup = (gameIds) => {
      const uniqueIds = [...new Set(gameIds.filter(Boolean))]
      if (uniqueIds.length < 2) return
      const placeholders = uniqueIds.map(() => '?').join(',')
      const rows = db.prepare(`SELECT * FROM games WHERE id IN (${placeholders}) ORDER BY created_at ASC`).all(...uniqueIds)
      if (rows.length < 2) return

      rows.sort((a, b) => scoreCandidate(b) - scoreCandidate(a))
      const keeper = rows[0]
      const dupes = rows.slice(1)
      const dupeIds = dupes.map((d) => d.id)

      const tx = db.transaction(() => {
        for (const d of dupes) {
          db.prepare(`
            UPDATE games SET
              is_installed = CASE WHEN is_installed = 1 OR ? = 1 THEN 1 ELSE 0 END,
              install_path = COALESCE(NULLIF(install_path, ''), ?),
              executable_path = COALESCE(NULLIF(executable_path, ''), ?),
              developer = COALESCE(NULLIF(developer, ''), ?),
              publisher = COALESCE(NULLIF(publisher, ''), ?),
              description = COALESCE(NULLIF(description, ''), ?),
              genre = COALESCE(NULLIF(genre, ''), ?),
              genres = COALESCE(NULLIF(genres, ''), ?),
              cover_url = COALESCE(NULLIF(cover_url, ''), ?),
              hero_url = COALESCE(NULLIF(hero_url, ''), ?),
              logo_url = COALESCE(NULLIF(logo_url, ''), ?),
              steamgriddb_id = COALESCE(NULLIF(steamgriddb_id, ''), ?),
              hltb_id = COALESCE(hltb_id, ?),
              hltb_main_hours = COALESCE(hltb_main_hours, ?),
              hltb_extra_hours = COALESCE(hltb_extra_hours, ?),
              hltb_completionist_hours = COALESCE(hltb_completionist_hours, ?),
              play_time_seconds = MAX(COALESCE(play_time_seconds, 0), ?),
              is_favorite = MAX(COALESCE(is_favorite, 0), ?),
              user_rating = MAX(COALESCE(user_rating, 0), ?),
              save_dir_path = COALESCE(NULLIF(save_dir_path, ''), ?),
              updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `).run(
            d.is_installed ? 1 : 0,
            d.install_path || null,
            d.executable_path || null,
            d.developer || null,
            d.publisher || null,
            d.description || null,
            d.genre || null,
            d.genres || null,
            d.cover_url || null,
            d.hero_url || null,
            d.logo_url || null,
            d.steamgriddb_id || null,
            d.hltb_id || null,
            d.hltb_main_hours || null,
            d.hltb_extra_hours || null,
            d.hltb_completionist_hours || null,
            Number(d.play_time_seconds || 0),
            Number(d.is_favorite || 0),
            Number(d.user_rating || 0),
            d.save_dir_path || null,
            keeper.id
          )

          // Move child records safely
          for (const table of ['save_backups', 'user_captures', 'game_knowledge']) {
            try {
              db.prepare(`UPDATE ${table} SET game_id = ? WHERE game_id = ?`).run(keeper.id, d.id)
            } catch {}
          }

          const dupeSources = db.prepare('SELECT * FROM game_sources WHERE game_id = ?').all(d.id)
          for (const src of dupeSources) {
            const existsOnKeeper = db.prepare(
              'SELECT id FROM game_sources WHERE game_id = ? AND platform = ? AND LOWER(platform_game_id) = LOWER(?)'
            ).get(keeper.id, src.platform, src.platform_game_id || '')
            if (!existsOnKeeper) {
              try {
                db.prepare('UPDATE game_sources SET game_id = ? WHERE id = ?').run(keeper.id, src.id)
              } catch {}
            }
          }
        }

        const dupePlaceholders = dupeIds.map(() => '?').join(',')
        db.prepare(`DELETE FROM games WHERE id IN (${dupePlaceholders})`).run(...dupeIds)
        mergedCount += dupeIds.length
      })
      tx()
    }

    // Pass 1: Merge games sharing the exact same (platform, platform_game_id) across all platforms
    const sourceGroups = new Map()
    const allSources = db.prepare(`
      SELECT game_id, platform, platform_game_id, id_source
      FROM game_sources
      WHERE platform_game_id IS NOT NULL AND TRIM(platform_game_id) != '' AND COALESCE(id_source, '') != 'title-fallback'
    `).all()
    for (const row of allSources) {
      const key = `${row.platform}::${String(row.platform_game_id).trim().toLowerCase()}`
      if (!sourceGroups.has(key)) sourceGroups.set(key, [])
      sourceGroups.get(key).push(row.game_id)
    }
    for (const ids of sourceGroups.values()) {
      if (ids.length > 1) mergeGroup(ids)
    }

    // Pass 2: Merge installed base games sharing the exact same normalized install_path (never merge DLCs or emulator ROMs sharing a ROM folder)
    const pathGroups = new Map()
    const installedGames = db.prepare(`
      SELECT g.id, g.install_path FROM games g
      WHERE g.is_installed = 1 AND g.install_path IS NOT NULL AND TRIM(g.install_path) != '' AND (g.is_dlc = 0 OR g.is_dlc IS NULL)
        AND NOT EXISTS (SELECT 1 FROM game_sources gs WHERE gs.game_id = g.id AND gs.id_source LIKE 'emulator:%')
    `).all()
    for (const g of installedGames) {
      const norm = String(g.install_path).trim().replace(/[\\/]+$/, '').toLowerCase()
      if (!norm) continue
      if (!pathGroups.has(norm)) pathGroups.set(norm, [])
      pathGroups.get(norm).push(g.id)
    }
    for (const ids of pathGroups.values()) {
      if (ids.length > 1) mergeGroup(ids)
    }
  } catch (err) {
    console.warn('[consolidateDuplicateGames] Notice:', err?.message)
  }

  return { merged: mergedCount }
}

function reconcileSteamAppIds(db) {
  try {
    const rows = db.prepare(`
      SELECT s.id, g.canonical_title, s.platform_game_id
      FROM game_sources s
      JOIN games g ON g.id = s.game_id
      WHERE s.platform = 'steam' AND (s.id_source = 'title-fallback' OR s.platform_game_id NOT GLOB '[0-9]*')
    `).all()

    if (!rows || rows.length === 0) return

    const { getSteamAppCache, findSteamRoot, normalizeTitleKey } = require('../src/main/services/steamFamilyService.cjs')
    const steamRoot = findSteamRoot()
    if (!steamRoot) return
    const appCache = getSteamAppCache(steamRoot)
    if (!appCache || !appCache.titlesByAppId || Object.keys(appCache.titlesByAppId).length === 0) return

    const updateStmt = db.prepare(`
      UPDATE game_sources
      SET platform_game_id = @appId,
          platform_launch_id = @appId,
          id_source = 'steam-appinfo:appid',
          launch_uri = @launchUri,
          install_uri = @installUri
      WHERE id = @id
    `)

    const tx = db.transaction(() => {
      for (const row of rows) {
        const title = row.canonical_title
        if (!title) continue
        const norm = normalizeTitleKey(title)
        const appId = appCache.appIdsByNormTitle?.[norm] || appCache.appIdsByTitle?.[title.trim().toLowerCase()]
        if (appId) {
          updateStmt.run({
            id: row.id,
            appId,
            launchUri: `steam://rungameid/${appId}`,
            installUri: `steam://install/${appId}`,
          })
        }
      }
    })
    tx()
  } catch (err) {
    console.warn('[reconcileSteamAppIds] Notice:', err?.message)
  }
}

function getAppSetting(db, key, fallback = null) {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key)
  return row ? row.value : fallback
}

function setAppSetting(db, key, value, isSecret = false) {
  if (!db || !key) return
  const str = String(value ?? '').trim()
  const stored = isSecret && str ? encryptSecret(str) : str
  db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, stored)
}

function autoHideSupportEntriesEnabled(db) {
  return getAppSetting(db, 'auto_hide_support_entries', '1') !== '0'
}

function enforceHiddenClassification(db) {
  if (!autoHideSupportEntriesEnabled(db)) {
    db.prepare("UPDATE games SET is_hidden = 0, hidden_reason = NULL, updated_at = CURRENT_TIMESTAMP WHERE hidden_reason = 'support-component-or-addon'").run()
    return
  }
  const update = db.prepare('UPDATE games SET is_hidden = 1, hidden_reason = @reason WHERE id = @id AND is_hidden = 0 AND COALESCE(hidden_reason, \'\') <> \'user-visible\'')
  const games = db.prepare("SELECT id, canonical_title FROM games WHERE is_hidden = 0 AND COALESCE(hidden_reason, '') <> 'user-visible'").all()
  const migrate = db.transaction(() => {
    for (const game of games) {
      if (isHiddenByDefaultTitle(game.canonical_title)) update.run({ id: game.id, reason: 'support-component-or-addon' })
    }
  })
  migrate()
}

function getSqliteNativeBinding() {
  const abi = process.versions?.modules
  const isWin = process.platform === 'win32'
  const unpackedNode = process.resourcesPath
    ? path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', 'better-sqlite3', 'build', 'Release', 'better_sqlite3.node')
    : null
  const candidates = [
    isWin && abi ? path.join(__dirname, 'bin', `better_sqlite3_v${abi}.node`) : null,
    isWin ? path.join(__dirname, 'bin', 'better_sqlite3.node') : null,
    unpackedNode,
    path.join(__dirname, '..', 'node_modules', 'better-sqlite3', 'build', 'Release', 'better_sqlite3.node'),
  ].filter(Boolean)

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate
    } catch {}
  }
  return null
}

let _activeDb = null

function getActiveDatabase() {
  return _activeDb
}

function openDatabase(dbPath, options = {}) {
  const binding = getSqliteNativeBinding()
  const dbOptions = { ...options }
  if (binding && !dbOptions.nativeBinding) {
    dbOptions.nativeBinding = binding
  }
  const db = new Database(dbPath, dbOptions)
  _activeDb = db
  indexerService.setActiveDb(db)
  return db
}

function createDatabase(dbPath) {
  const db = openDatabase(dbPath)
  db.pragma('foreign_keys = ON')
  try { db.pragma('journal_mode = WAL') } catch {}
  db.exec(`
    CREATE TABLE IF NOT EXISTS games (
      id TEXT PRIMARY KEY,
      canonical_title TEXT NOT NULL,
      normalized_title TEXT NOT NULL,
      description TEXT,
      genre TEXT,
      genres TEXT,
      purchase_price REAL DEFAULT 0,
      developer TEXT,
      publisher TEXT,
      release_date TEXT,
      cover_url TEXT,
      hero_url TEXT,
      logo_url TEXT,
      store_name TEXT,
      executable_path TEXT,
      launch_arguments TEXT,
      tags TEXT,
      steamgriddb_id TEXT,
      metadata_sync_status TEXT DEFAULT 'pending',
      is_installed INTEGER DEFAULT 0,
      drive_letter TEXT,
      install_path TEXT,
      install_size_bytes INTEGER DEFAULT 0,
      play_time_seconds INTEGER DEFAULT 0,
      last_played TEXT,
      backlog_status TEXT DEFAULT 'unplayed' CHECK(backlog_status IN ('unplayed', 'playing', 'completed', 'dropped')),
      status TEXT DEFAULT 'unplayed' CHECK(status IN ('unplayed', 'playing', 'paused', 'completed')),
      completed_at TEXT,
      user_rating REAL DEFAULT 0,
      is_favorite INTEGER DEFAULT 0,
      is_utility INTEGER DEFAULT 0,
      is_dlc INTEGER DEFAULT 0,
      is_hidden INTEGER DEFAULT 0,
      hidden_reason TEXT,
      save_dir_path TEXT,
      active_mod_profile TEXT,
      drive_status TEXT DEFAULT 'online' CHECK(drive_status IN ('online', 'offline')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS game_sources (
      id TEXT PRIMARY KEY,
      game_id TEXT NOT NULL,
      platform TEXT NOT NULL CHECK(platform IN ('steam', 'epic', 'gog', 'custom')),
      platform_game_id TEXT NOT NULL,
      platform_launch_id TEXT,
      id_source TEXT DEFAULT 'unknown',
      launch_uri TEXT,
      install_uri TEXT,
      play_time_seconds INTEGER DEFAULT 0,
      source_name TEXT,
      ownership_status TEXT DEFAULT 'owned',
      FOREIGN KEY(game_id) REFERENCES games(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_games_canonical_title ON games(canonical_title);
    CREATE INDEX IF NOT EXISTS idx_games_normalized_title ON games(normalized_title);
    CREATE INDEX IF NOT EXISTS idx_games_is_installed ON games(is_installed);
    CREATE INDEX IF NOT EXISTS idx_games_is_utility ON games(is_utility);
    CREATE INDEX IF NOT EXISTS idx_sources_game_id ON game_sources(game_id);
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS app_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS activity_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      game_id INTEGER,
      timestamp INTEGER,
      details TEXT
    );
    CREATE TABLE IF NOT EXISTS network_activity_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp INTEGER NOT NULL,
      service TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      method TEXT NOT NULL DEFAULT 'GET',
      status_code INTEGER DEFAULT 200,
      bytes_transferred INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER DEFAULT 0,
      game_id TEXT,
      game_title TEXT,
      asset_type TEXT,
      status TEXT NOT NULL DEFAULT 'success',
      details TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_network_activity_timestamp ON network_activity_log(timestamp DESC);
    CREATE INDEX IF NOT EXISTS idx_network_activity_service ON network_activity_log(service);
    CREATE TABLE IF NOT EXISTS user_captures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id TEXT NOT NULL,
      file_path TEXT NOT NULL,
      caption TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(game_id) REFERENCES games(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_user_captures_game_id ON user_captures(game_id);

    CREATE TABLE IF NOT EXISTS game_knowledge (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id TEXT NOT NULL,
      canonical_title TEXT NOT NULL,
      section_title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(game_id) REFERENCES games(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_game_knowledge_game_id ON game_knowledge(game_id);

    CREATE VIRTUAL TABLE IF NOT EXISTS game_knowledge_fts USING fts5(
      section_title,
      content,
      game_id UNINDEXED,
      content='game_knowledge',
      content_rowid='id'
    );

    CREATE TRIGGER IF NOT EXISTS game_knowledge_ai AFTER INSERT ON game_knowledge BEGIN
      INSERT INTO game_knowledge_fts(rowid, section_title, content, game_id) VALUES (new.id, new.section_title, new.content, new.game_id);
    END;

    CREATE TRIGGER IF NOT EXISTS game_knowledge_ad AFTER DELETE ON game_knowledge BEGIN
      INSERT INTO game_knowledge_fts(game_knowledge_fts, rowid, section_title, content, game_id) VALUES('delete', old.id, old.section_title, old.content, old.game_id);
    END;

    CREATE TRIGGER IF NOT EXISTS game_knowledge_au AFTER UPDATE ON game_knowledge BEGIN
      INSERT INTO game_knowledge_fts(game_knowledge_fts, rowid, section_title, content, game_id) VALUES('delete', old.id, old.section_title, old.content, old.game_id);
      INSERT INTO game_knowledge_fts(rowid, section_title, content, game_id) VALUES (new.id, new.section_title, new.content, new.game_id);
    END;

    CREATE TABLE IF NOT EXISTS save_backups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id TEXT NOT NULL,
      archive_path TEXT NOT NULL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(game_id) REFERENCES games(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_save_backups_game_id ON save_backups(game_id);

    CREATE VIRTUAL TABLE IF NOT EXISTS tech_knowledge_fts USING fts5(
      game_id UNINDEXED,
      section_title,
      content,
      tokenize = 'porter unicode61'
    );
  `)
  db.prepare("INSERT OR IGNORE INTO app_settings (key, value) VALUES ('auto_hide_support_entries', '1')").run()
  try {
    const ftsCols = db.prepare('PRAGMA table_info(game_knowledge_fts)').all().map((c) => c.name)
    if (ftsCols.length > 0 && !ftsCols.includes('game_id')) {
      db.exec(`
        DROP TABLE IF EXISTS game_knowledge_fts;
        DROP TRIGGER IF EXISTS game_knowledge_ai;
        DROP TRIGGER IF EXISTS game_knowledge_ad;
        DROP TRIGGER IF EXISTS game_knowledge_au;
        CREATE VIRTUAL TABLE game_knowledge_fts USING fts5(
          section_title,
          content,
          game_id UNINDEXED,
          content='game_knowledge',
          content_rowid='id'
        );
        INSERT INTO game_knowledge_fts(game_knowledge_fts) VALUES('rebuild');
        CREATE TRIGGER IF NOT EXISTS game_knowledge_ai AFTER INSERT ON game_knowledge BEGIN
          INSERT INTO game_knowledge_fts(rowid, section_title, content, game_id) VALUES (new.id, new.section_title, new.content, new.game_id);
        END;
        CREATE TRIGGER IF NOT EXISTS game_knowledge_ad AFTER DELETE ON game_knowledge BEGIN
          INSERT INTO game_knowledge_fts(game_knowledge_fts, rowid, section_title, content, game_id) VALUES('delete', old.id, old.section_title, old.content, old.game_id);
        END;
        CREATE TRIGGER IF NOT EXISTS game_knowledge_au AFTER UPDATE ON game_knowledge BEGIN
          INSERT INTO game_knowledge_fts(game_knowledge_fts, rowid, section_title, content, game_id) VALUES('delete', old.id, old.section_title, old.content, old.game_id);
          INSERT INTO game_knowledge_fts(rowid, section_title, content, game_id) VALUES (new.id, new.section_title, new.content, new.game_id);
        END;
      `)
    }
  } catch {}
  const activityCols = db.prepare('PRAGMA table_info(activity_log)').all().map((c) => c.name)
  if (!activityCols.includes('event_type')) db.exec("ALTER TABLE activity_log ADD COLUMN event_type TEXT NOT NULL DEFAULT 'scan'")
  if (!activityCols.includes('game_id')) db.exec('ALTER TABLE activity_log ADD COLUMN game_id INTEGER')
  if (!activityCols.includes('timestamp')) {
    db.exec('ALTER TABLE activity_log ADD COLUMN timestamp INTEGER')
    if (activityCols.includes('created_at')) {
      db.exec("UPDATE activity_log SET timestamp = CAST(strftime('%s', created_at) AS INTEGER) * 1000 WHERE timestamp IS NULL")
    }
  }
  if (!activityCols.includes('details')) {
    db.exec('ALTER TABLE activity_log ADD COLUMN details TEXT')
    if (activityCols.includes('details_json')) {
      db.exec('UPDATE activity_log SET details = details_json WHERE details IS NULL')
    }
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_activity_log_timestamp ON activity_log(timestamp DESC)')
  const columns = db.prepare('PRAGMA table_info(games)').all().map((column) => column.name)
  const sourceColumns = db.prepare('PRAGMA table_info(game_sources)').all().map((column) => column.name)
  if (!sourceColumns.includes('platform_launch_id')) db.exec('ALTER TABLE game_sources ADD COLUMN platform_launch_id TEXT')
  if (!sourceColumns.includes('id_source')) db.exec("ALTER TABLE game_sources ADD COLUMN id_source TEXT DEFAULT 'unknown'")
  if (!sourceColumns.includes('play_time_seconds')) db.exec('ALTER TABLE game_sources ADD COLUMN play_time_seconds INTEGER DEFAULT 0')
  if (!sourceColumns.includes('source_name')) db.exec('ALTER TABLE game_sources ADD COLUMN source_name TEXT')
  if (!sourceColumns.includes('install_path')) db.exec('ALTER TABLE game_sources ADD COLUMN install_path TEXT')
  if (!sourceColumns.includes('install_size_bytes')) db.exec('ALTER TABLE game_sources ADD COLUMN install_size_bytes INTEGER DEFAULT 0')
  if (!sourceColumns.includes('executable_path')) db.exec('ALTER TABLE game_sources ADD COLUMN executable_path TEXT')
  if (!sourceColumns.includes('launch_arguments')) db.exec('ALTER TABLE game_sources ADD COLUMN launch_arguments TEXT')
  if (!sourceColumns.includes('is_installed')) db.exec('ALTER TABLE game_sources ADD COLUMN is_installed INTEGER DEFAULT 0')
  if (!columns.includes('genre')) db.exec('ALTER TABLE games ADD COLUMN genre TEXT')
  if (!columns.includes('genres')) db.exec('ALTER TABLE games ADD COLUMN genres TEXT')
  if (!columns.includes('is_dlc')) db.exec('ALTER TABLE games ADD COLUMN is_dlc INTEGER DEFAULT 0')
  if (!columns.includes('purchase_price')) db.exec('ALTER TABLE games ADD COLUMN purchase_price REAL DEFAULT 0')
  if (!columns.includes('logo_url')) db.exec('ALTER TABLE games ADD COLUMN logo_url TEXT')
  if (!columns.includes('store_name')) db.exec('ALTER TABLE games ADD COLUMN store_name TEXT')
  if (!columns.includes('executable_path')) db.exec('ALTER TABLE games ADD COLUMN executable_path TEXT')
  if (!columns.includes('launch_arguments')) db.exec('ALTER TABLE games ADD COLUMN launch_arguments TEXT')
  if (!columns.includes('tags')) db.exec('ALTER TABLE games ADD COLUMN tags TEXT')
  if (!columns.includes('steamgriddb_id')) db.exec('ALTER TABLE games ADD COLUMN steamgriddb_id TEXT')
  if (!columns.includes('metadata_sync_status')) db.exec("ALTER TABLE games ADD COLUMN metadata_sync_status TEXT DEFAULT 'pending'")
  if (!columns.includes('is_hidden')) db.exec('ALTER TABLE games ADD COLUMN is_hidden INTEGER DEFAULT 0')
  if (!columns.includes('hidden_reason')) db.exec('ALTER TABLE games ADD COLUMN hidden_reason TEXT')
  if (!columns.includes('status')) db.exec("ALTER TABLE games ADD COLUMN status TEXT DEFAULT 'unplayed'")
  if (!columns.includes('completed_at')) db.exec('ALTER TABLE games ADD COLUMN completed_at TEXT')
  if (!columns.includes('hltb_id')) db.exec('ALTER TABLE games ADD COLUMN hltb_id INTEGER')
  if (!columns.includes('hltb_main_hours')) db.exec('ALTER TABLE games ADD COLUMN hltb_main_hours REAL')
  if (!columns.includes('hltb_extra_hours')) db.exec('ALTER TABLE games ADD COLUMN hltb_extra_hours REAL')
  if (!columns.includes('hltb_completionist_hours')) db.exec('ALTER TABLE games ADD COLUMN hltb_completionist_hours REAL')
  if (!columns.includes('hltb_score')) db.exec('ALTER TABLE games ADD COLUMN hltb_score INTEGER')
  if (!columns.includes('has_guide')) db.exec('ALTER TABLE games ADD COLUMN has_guide INTEGER DEFAULT 0')
  if (!columns.includes('save_dir_path')) db.exec('ALTER TABLE games ADD COLUMN save_dir_path TEXT')
  if (!columns.includes('active_mod_profile')) db.exec('ALTER TABLE games ADD COLUMN active_mod_profile TEXT')
  if (!columns.includes('last_checkpoint_note')) db.exec('ALTER TABLE games ADD COLUMN last_checkpoint_note TEXT')
  if (!columns.includes('last_checkpoint_at')) db.exec('ALTER TABLE games ADD COLUMN last_checkpoint_at DATETIME')
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS save_backups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        game_id TEXT NOT NULL,
        archive_path TEXT NOT NULL,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(game_id) REFERENCES games(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_save_backups_game_id ON save_backups(game_id);

      CREATE VIRTUAL TABLE IF NOT EXISTS tech_knowledge_fts USING fts5(
        game_id UNINDEXED,
        section_title,
        content,
        tokenize = 'porter unicode61'
      );
    `)
  } catch {}
  try {
    db.prepare("UPDATE games SET status = COALESCE(NULLIF(status, ''), backlog_status, 'unplayed') WHERE status IS NULL OR status = ''").run()
  } catch {}
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_games_is_dlc ON games(is_dlc);
    CREATE INDEX IF NOT EXISTS idx_games_install_path ON games(install_path);
    CREATE INDEX IF NOT EXISTS idx_games_is_hidden ON games(is_hidden);
    CREATE INDEX IF NOT EXISTS idx_sources_platform_gid ON game_sources(platform, LOWER(platform_game_id));
    CREATE INDEX IF NOT EXISTS idx_knowledge_canonical_title ON game_knowledge(canonical_title);
  `)
  enforceUtilityClassification(db)
  enforceHiddenClassification(db)
  db.prepare("UPDATE games SET genres = genre WHERE (genres IS NULL OR TRIM(genres) = '') AND genre IS NOT NULL AND TRIM(genre) <> ''").run()
  cleanupLegacyGameRecords(db)
  enforceDlcClassification(db)
  reconcileSteamAppIds(db)
  consolidateDuplicateGames(db)
  return db
}

function seedIfEmpty(db) {
  const count = db?.prepare ? (db.prepare('SELECT COUNT(*) AS count FROM games').get()?.count || 0) : 0
  return { seeded: false, count }
}

function getGames(db, filters = {}, sort = {}) {
  const where = []
  const params = {}
  if (filters.search) {
    where.push('(g.canonical_title LIKE @search OR g.developer LIKE @search)')
    params.search = `%${String(filters.search).slice(0, 80)}%`
  }
  if (filters.installed === true || filters.installed === false) {
    where.push('g.is_installed = @installed')
    params.installed = filters.installed ? 1 : 0
  }
  if (filters.missingArtwork === true) {
    where.push("(NULLIF(TRIM(g.cover_url), '') IS NULL OR LOWER(TRIM(g.cover_url)) IN ('null', 'undefined') OR LOWER(TRIM(g.cover_url)) LIKE '%.svg')")
  }
  if (filters.missingIds === true) {
    where.push("(NULLIF(TRIM(g.steamgriddb_id), '') IS NULL OR LOWER(TRIM(g.steamgriddb_id)) IN ('null', 'undefined'))")
  }
  if (filters.utility === true) {
    where.push('g.is_utility = 1')
  } else if (filters.dlc === true) {
    where.push('g.is_utility = 0')
    where.push('g.is_dlc = 1')
  } else {
    where.push('g.is_utility = 0')
    if (!filters.includeDlc) where.push('g.is_dlc = 0')
  }
  if (filters.hiddenOnly) where.push('g.is_hidden = 1')
  else if (!filters.includeHidden) where.push('g.is_hidden = 0')
  if (filters.platform && PLATFORM_NAMES.has(filters.platform)) {
    where.push(`EXISTS (SELECT 1 FROM game_sources filter_source WHERE filter_source.game_id = g.id AND ${platformKeySql('filter_source.platform')} = @platform)`)
    params.platform = filters.platform
  }
  const orderField = SORT_FIELDS.has(sort.field) ? sort.field : 'canonical_title'
  const direction = sort.direction === 'desc' ? 'DESC' : 'ASC'
  const rows = db.prepare(`
    SELECT g.*,
      COALESCE(json_group_array(json_object(
        'platform', ${platformKeySql('gs.platform')},
        'platformGameId', gs.platform_game_id,
        'platformLaunchId', gs.platform_launch_id,
        'idSource', gs.id_source,
        'launchUri', gs.launch_uri,
        'installUri', gs.install_uri,
        'playTimeSeconds', gs.play_time_seconds,
        'sourceName', gs.source_name,
        'ownershipStatus', gs.ownership_status,
        'installPath', gs.install_path,
        'installSizeBytes', COALESCE(gs.install_size_bytes, 0),
        'executablePath', gs.executable_path,
        'launchArguments', gs.launch_arguments,
        'isInstalled', COALESCE(gs.is_installed, 0)
      )), '[]') AS sources_json
    FROM games g
    LEFT JOIN game_sources gs ON gs.game_id = g.id
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    GROUP BY g.id
    ORDER BY g.${orderField} ${direction}, g.canonical_title ASC
  `).all(params)
  return rows.map((row) => ({
    ...row,
    executable_path: resolvePortablePath(row.executable_path),
    install_path: resolvePortablePath(row.install_path),
    status: row.status || row.backlog_status || 'unplayed',
    completed_at: row.completed_at || null,
    is_installed: Boolean(row.is_installed),
    is_favorite: Boolean(row.is_favorite),
    is_utility: Boolean(row.is_utility),
    is_dlc: Boolean(row.is_dlc),
    is_hidden: Boolean(row.is_hidden),
    has_guide: Boolean(row.has_guide),
    save_dir_path: row.save_dir_path || null,
    active_mod_profile: row.active_mod_profile || null,
    last_checkpoint_note: row.last_checkpoint_note || null,
    last_checkpoint_at: row.last_checkpoint_at || null,
    sources: JSON.parse(row.sources_json)
      .filter((source) => source.platform !== null)
      .map((source) => ({
        ...source,
        installPath: resolvePortablePath(source.installPath),
        executablePath: resolvePortablePath(source.executablePath),
        isInstalled: Boolean(source.isInstalled),
      })),
    install_size_gb: Number((row.install_size_bytes / (1024 ** 3)).toFixed(2)),
  }))
}

function setGameHidden(db, gameId, hidden) {
  const value = hidden ? 1 : 0
  const result = db.prepare("UPDATE games SET is_hidden = ?, hidden_reason = CASE WHEN ? = 1 THEN COALESCE(hidden_reason, 'manual') ELSE 'user-visible' END, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(value, value, gameId)
  if (!result.changes) throw new Error('The selected game could not be updated.')
  return db.prepare('SELECT id, canonical_title, is_hidden, hidden_reason FROM games WHERE id = ?').get(gameId)
}

function updateGameStatus(db, gameId, status) {
  if (!gameId) throw new Error('Game ID is required')
  const allowed = ['unplayed', 'playing', 'paused', 'completed']
  const cleanStatus = String(status || '').trim().toLowerCase()
  if (!allowed.includes(cleanStatus)) {
    throw new Error(`Invalid status: ${status}. Must be one of: ${allowed.join(', ')}`)
  }

  const current = db.prepare('SELECT id, status, backlog_status, completed_at FROM games WHERE id = ?').get(gameId)
  if (!current) throw new Error(`Game not found: ${gameId}`)

  const completedAt = cleanStatus === 'completed'
    ? (current.completed_at || new Date().toISOString())
    : null

  const backlogVal = ['unplayed', 'playing', 'completed'].includes(cleanStatus)
    ? cleanStatus
    : (current.backlog_status === 'dropped' ? 'dropped' : 'playing')

  db.prepare(`
    UPDATE games SET
      status = ?,
      backlog_status = ?,
      completed_at = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(cleanStatus, backlogVal, completedAt, gameId)

  const updatedRow = db.prepare(`
    SELECT g.*,
      COALESCE(json_group_array(json_object(
        'platform', ${platformKeySql('gs.platform')},
        'platformGameId', gs.platform_game_id,
        'platformLaunchId', gs.platform_launch_id,
        'idSource', gs.id_source,
        'launchUri', gs.launch_uri,
        'installUri', gs.install_uri,
        'playTimeSeconds', gs.play_time_seconds,
        'sourceName', gs.source_name,
        'ownershipStatus', gs.ownership_status,
        'installPath', gs.install_path,
        'installSizeBytes', COALESCE(gs.install_size_bytes, 0),
        'executablePath', gs.executable_path,
        'launchArguments', gs.launch_arguments,
        'isInstalled', COALESCE(gs.is_installed, 0)
      )), '[]') AS sources_json
    FROM games g
    LEFT JOIN game_sources gs ON gs.game_id = g.id
    WHERE g.id = ?
    GROUP BY g.id
  `).get(gameId)

  if (!updatedRow) return db.prepare('SELECT * FROM games WHERE id = ?').get(gameId)

  return {
    ...updatedRow,
    executable_path: resolvePortablePath(updatedRow.executable_path),
    install_path: resolvePortablePath(updatedRow.install_path),
    status: updatedRow.status || updatedRow.backlog_status || 'unplayed',
    completed_at: updatedRow.completed_at || null,
    is_installed: Boolean(updatedRow.is_installed),
    is_favorite: Boolean(updatedRow.is_favorite),
    is_utility: Boolean(updatedRow.is_utility),
    is_dlc: Boolean(updatedRow.is_dlc),
    is_hidden: Boolean(updatedRow.is_hidden),
    sources: JSON.parse(updatedRow.sources_json)
      .filter((source) => source.platform !== null)
      .map((source) => ({
        ...source,
        installPath: resolvePortablePath(source.installPath),
        executablePath: resolvePortablePath(source.executablePath),
        isInstalled: Boolean(source.isInstalled),
      })),
    install_size_gb: Number((updatedRow.install_size_bytes / (1024 ** 3)).toFixed(2)),
  }
}

function recordPlaySession(db, gameId, elapsedSeconds) {
  if (!gameId || typeof elapsedSeconds !== 'number' || elapsedSeconds <= 0) return null
  const now = new Date().toISOString()
  db.prepare(`
    UPDATE games SET
      play_time_seconds = COALESCE(play_time_seconds, 0) + ?,
      last_played = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(elapsedSeconds, now, gameId)

  try {
    db.prepare(`
      UPDATE game_sources SET
        play_time_seconds = COALESCE(play_time_seconds, 0) + ?
      WHERE game_id = ?
    `).run(elapsedSeconds, gameId)
  } catch {}

  return db.prepare('SELECT id, canonical_title, play_time_seconds, last_played FROM games WHERE id = ?').get(gameId)
}

function getLibrarySettings(db) {
  const storedKey = decryptSecret(db, 'steamgriddb_api_key', getAppSetting(db, 'steamgriddb_api_key', ''))
  const storedIgdbId = getAppSetting(db, 'igdb_client_id', '')
  const storedIgdbSecret = decryptSecret(db, 'igdb_client_secret', getAppSetting(db, 'igdb_client_secret', ''))
  const storedHeroRes = getAppSetting(db, 'hero_resolution', '2.5k')
  const storedPreferAnimated = getAppSetting(db, 'prefer_animated_artwork', 'false')
  const storedPreferAnimatedCovers = getAppSetting(db, 'prefer_animated_covers', 'false')
  const storedMinimizeToTray = getAppSetting(db, 'minimize_to_tray', 'false')
  const storedOverlayShortcut = getAppSetting(db, 'overlay_shortcut', 'CommandOrControl+Shift+Space')
  const storedFpsShortcut = getAppSetting(db, 'fps_shortcut', 'CommandOrControl+Shift+F')
  const storedSearchShortcut = getAppSetting(db, 'search_shortcut', 'CommandOrControl+F')
  const storedConsoleModeShortcut = getAppSetting(db, 'console_mode_shortcut', 'F11')
  const storedAllowEscExitConsole = getAppSetting(db, 'allow_esc_exit_console', 'false')
  const storedFpsEnabled = getAppSetting(db, 'fps_enabled', 'false')
  const storedFpsPosition = getAppSetting(db, 'fps_position', 'top-right')
  const storedFpsOrientation = getAppSetting(db, 'fps_orientation', 'horizontal')
  const storedFpsOpacity = getAppSetting(db, 'fps_opacity', '80')
  const storedFpsStyle = getAppSetting(db, 'fps_style', 'minimalist-pill')
  const storedFpsTestMode = getAppSetting(db, 'fps_test_mode', 'true')
  const storedFpsMetrics = getAppSetting(db, 'fps_metrics', null)
  const storedCustomScanFolders = getAppSetting(db, 'custom_scan_folders', '[]')
  let parsedCustomScanFolders = []
  try {
    const parsed = JSON.parse(storedCustomScanFolders)
    if (Array.isArray(parsed)) {
      parsedCustomScanFolders = parsed.filter((f) => typeof f === 'string' && f.trim())
    }
  } catch {}
  let parsedFpsMetrics = {
    fps: true,
    onePercentLow: true,
    frametime: true,
    bottleneck: true,
    gpu: true,
    gpuTemp: true,
    gpuClock: false,
    vram: true,
    cpu: true,
    cpuClock: false,
    ram: true,
    clock: true,
    battery: false,
    hwinfoCpuTemp: false,
  }
  if (storedFpsMetrics) {
    try {
      const parsed = JSON.parse(storedFpsMetrics)
      if (parsed && typeof parsed === 'object') {
        parsedFpsMetrics = { ...parsedFpsMetrics, ...parsed }
      }
    } catch {}
  }
  return {
    autoHideSupportEntries: Boolean(autoHideSupportEntriesEnabled(db)),
    steamGridDbApiKey: typeof storedKey === 'string' ? storedKey : '',
    igdbClientId: typeof storedIgdbId === 'string' ? storedIgdbId : '',
    igdbClientSecret: typeof storedIgdbSecret === 'string' ? storedIgdbSecret : '',
    heroResolution: typeof storedHeroRes === 'string' && storedHeroRes ? storedHeroRes : '2.5k',
    preferAnimatedArtwork: storedPreferAnimated === 'true' || storedPreferAnimated === '1',
    preferAnimatedCovers: storedPreferAnimatedCovers === 'true' || storedPreferAnimatedCovers === '1',
    minimizeToTray: storedMinimizeToTray === 'true' || storedMinimizeToTray === '1',
    overlayShortcut: typeof storedOverlayShortcut === 'string' && storedOverlayShortcut ? storedOverlayShortcut : 'CommandOrControl+Shift+Space',
    fpsShortcut: typeof storedFpsShortcut === 'string' && storedFpsShortcut ? storedFpsShortcut : 'CommandOrControl+Shift+F',
    searchShortcut: typeof storedSearchShortcut === 'string' && storedSearchShortcut ? storedSearchShortcut : 'CommandOrControl+F',
    consoleModeShortcut: typeof storedConsoleModeShortcut === 'string' && storedConsoleModeShortcut ? storedConsoleModeShortcut : 'F11',
    allowEscExitConsole: storedAllowEscExitConsole === 'true' || storedAllowEscExitConsole === '1',
    fpsEnabled: storedFpsEnabled === 'true' || storedFpsEnabled === '1',
    fpsPosition: typeof storedFpsPosition === 'string' && storedFpsPosition ? storedFpsPosition : 'top-right',
    fpsOrientation: typeof storedFpsOrientation === 'string' && storedFpsOrientation ? storedFpsOrientation : 'horizontal',
    fpsOpacity: Number(storedFpsOpacity) || 80,
    fpsStyle: typeof storedFpsStyle === 'string' && storedFpsStyle ? storedFpsStyle : 'minimalist-pill',
    fpsTestMode: storedFpsTestMode === 'true' || storedFpsTestMode === '1',
    fpsMetrics: parsedFpsMetrics,
    customScanFolders: parsedCustomScanFolders,
  }
}

function setLibrarySettings(db, settings = {}) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) throw new Error('Invalid library settings.')
  if (settings.autoHideSupportEntries !== undefined && typeof settings.autoHideSupportEntries !== 'boolean') throw new Error('Invalid auto-hide setting.')
  if (settings.steamGridDbApiKey !== undefined && (typeof settings.steamGridDbApiKey !== 'string' || settings.steamGridDbApiKey.length > 300)) throw new Error('Invalid SteamGridDB API key.')
  if (settings.igdbClientId !== undefined && (typeof settings.igdbClientId !== 'string' || settings.igdbClientId.length > 300)) throw new Error('Invalid IGDB Client ID.')
  if (settings.igdbClientSecret !== undefined && (typeof settings.igdbClientSecret !== 'string' || settings.igdbClientSecret.length > 300)) throw new Error('Invalid IGDB Client Secret.')
  if (settings.heroResolution !== undefined && typeof settings.heroResolution !== 'string') throw new Error('Invalid hero resolution.')
  if (settings.preferAnimatedArtwork !== undefined && typeof settings.preferAnimatedArtwork !== 'boolean') throw new Error('Invalid prefer-animated setting.')
  if (settings.preferAnimatedCovers !== undefined && typeof settings.preferAnimatedCovers !== 'boolean') throw new Error('Invalid prefer-animated-covers setting.')
  if (settings.minimizeToTray !== undefined && typeof settings.minimizeToTray !== 'boolean') throw new Error('Invalid minimize-to-tray setting.')
  if (settings.overlayShortcut !== undefined && (typeof settings.overlayShortcut !== 'string' || settings.overlayShortcut.length > 100)) throw new Error('Invalid overlay shortcut.')
  if (settings.fpsShortcut !== undefined && (typeof settings.fpsShortcut !== 'string' || settings.fpsShortcut.length > 100)) throw new Error('Invalid FPS shortcut.')
  if (settings.searchShortcut !== undefined && (typeof settings.searchShortcut !== 'string' || settings.searchShortcut.length > 100)) throw new Error('Invalid search shortcut.')
  if (settings.consoleModeShortcut !== undefined && (typeof settings.consoleModeShortcut !== 'string' || settings.consoleModeShortcut.length > 100)) throw new Error('Invalid console mode shortcut.')
  if (settings.allowEscExitConsole !== undefined && typeof settings.allowEscExitConsole !== 'boolean') throw new Error('Invalid Esc exit console setting.')
  if (settings.fpsEnabled !== undefined && typeof settings.fpsEnabled !== 'boolean') throw new Error('Invalid FPS enabled setting.')
  if (settings.fpsPosition !== undefined && typeof settings.fpsPosition !== 'string') throw new Error('Invalid FPS position.')
  if (settings.fpsOrientation !== undefined && typeof settings.fpsOrientation !== 'string') throw new Error('Invalid FPS orientation.')
  if (settings.fpsOpacity !== undefined && (typeof settings.fpsOpacity !== 'number' || isNaN(settings.fpsOpacity))) throw new Error('Invalid FPS opacity.')
  if (settings.fpsStyle !== undefined && typeof settings.fpsStyle !== 'string') throw new Error('Invalid FPS style.')
  if (settings.fpsTestMode !== undefined && typeof settings.fpsTestMode !== 'boolean') throw new Error('Invalid FPS test mode setting.')
  if (settings.customScanFolders !== undefined && !Array.isArray(settings.customScanFolders)) throw new Error('Invalid custom scan folders setting.')

  if (settings.autoHideSupportEntries !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('auto_hide_support_entries', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(settings.autoHideSupportEntries ? '1' : '0')
  if (settings.steamGridDbApiKey !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('steamgriddb_api_key', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(encryptSecret(settings.steamGridDbApiKey))
  if (settings.igdbClientId !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('igdb_client_id', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(settings.igdbClientId).trim())
  if (settings.igdbClientSecret !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('igdb_client_secret', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(encryptSecret(settings.igdbClientSecret))
  if (settings.heroResolution !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('hero_resolution', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(settings.heroResolution).trim())
  if (settings.preferAnimatedArtwork !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('prefer_animated_artwork', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(settings.preferAnimatedArtwork ? 'true' : 'false')
  if (settings.preferAnimatedCovers !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('prefer_animated_covers', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(settings.preferAnimatedCovers ? 'true' : 'false')
  if (settings.minimizeToTray !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('minimize_to_tray', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(settings.minimizeToTray ? 'true' : 'false')
  if (settings.overlayShortcut !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('overlay_shortcut', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(settings.overlayShortcut).trim())
  if (settings.fpsShortcut !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('fps_shortcut', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(settings.fpsShortcut).trim())
  if (settings.searchShortcut !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('search_shortcut', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(settings.searchShortcut).trim())
  if (settings.consoleModeShortcut !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('console_mode_shortcut', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(settings.consoleModeShortcut).trim() || 'F11')
  if (settings.allowEscExitConsole !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('allow_esc_exit_console', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(settings.allowEscExitConsole ? 'true' : 'false')
  if (settings.fpsEnabled !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('fps_enabled', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(settings.fpsEnabled ? 'true' : 'false')
  if (settings.fpsPosition !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('fps_position', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(settings.fpsPosition).trim())
  if (settings.fpsOrientation !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('fps_orientation', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(settings.fpsOrientation).trim())
  if (settings.fpsOpacity !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('fps_opacity', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(Math.min(100, Math.max(30, settings.fpsOpacity))))
  if (settings.fpsStyle !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('fps_style', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(settings.fpsStyle).trim())
  if (settings.fpsTestMode !== undefined) db.prepare("INSERT INTO app_settings (key, value) VALUES ('fps_test_mode', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(settings.fpsTestMode ? 'true' : 'false')
  if (settings.fpsMetrics !== undefined && typeof settings.fpsMetrics === 'object') db.prepare("INSERT INTO app_settings (key, value) VALUES ('fps_metrics', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify(settings.fpsMetrics))
  if (settings.customScanFolders !== undefined) {
    const seen = new Set()
    const cleanFolders = []
    for (const raw of settings.customScanFolders) {
      if (typeof raw !== 'string') continue
      const trimmed = raw.trim()
      if (!trimmed || trimmed.length > 500) continue
      let norm = path.normalize(trimmed)
      if (norm.length > 3) norm = norm.replace(/[\\/]+$/, '')
      const lower = norm.toLowerCase()
      if (!seen.has(lower)) {
        seen.add(lower)
        cleanFolders.push(norm)
      }
      if (cleanFolders.length >= 30) break
    }
    db.prepare("INSERT INTO app_settings (key, value) VALUES ('custom_scan_folders', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify(cleanFolders))
  }

  if (settings.autoHideSupportEntries !== undefined) enforceHiddenClassification(db)
  return getLibrarySettings(db)
}

function updateGameMetadata(db, gameId, fields = {}) {
  if (typeof gameId !== 'string' || gameId.length < 1 || gameId.length > 120) throw new Error('Invalid game selection.')
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) throw new Error('Invalid metadata update.')
  const current = db.prepare('SELECT * FROM games WHERE id = ?').get(gameId)
  if (!current) throw new Error('The selected game could not be found.')
  const value = (key, limit, snakeKey) => {
    const val = fields[key] !== undefined ? fields[key] : (snakeKey && fields[snakeKey] !== undefined ? fields[snakeKey] : (current[snakeKey || key] ?? current[key] ?? ''))
    return String(val || '').trim().slice(0, limit)
  }
  const title = value('title', 240, 'canonical_title') || current.canonical_title
  if (!title) throw new Error('Title cannot be empty.')
  const description = value('description', 12000, 'description')
  const genres = value('genres', 500, 'genres') || value('genre', 500, 'genre')
  const developer = value('developer', 500, 'developer')
  const publisher = value('publisher', 500, 'publisher')
  const releaseDate = value('releaseDate', 120, 'release_date')
  const storeName = value('storeName', 120, 'store_name')
  let rawExecutablePath = fields.executablePath !== undefined ? fields.executablePath : (fields.executable_path !== undefined ? fields.executable_path : (current.executable_path || ''))
  let executablePath = toPortablePath(String(rawExecutablePath || '').replace(/^["']|["']$/g, '').trim().slice(0, 1000))
  if (executablePath && !/\.exe$/i.test(executablePath)) {
    // Discard non-executable files (like .ico or directory paths) rather than failing metadata edits
    executablePath = null
  }
  const launchArguments = value('launchArguments', 2000, 'launch_arguments')
  const tags = value('tags', 500, 'tags')
  const hasFavorite = fields.is_favorite !== undefined || fields.isFavorite !== undefined
  const isFavorite = hasFavorite ? (Boolean(fields.is_favorite ?? fields.isFavorite) ? 1 : 0) : (current.is_favorite ? 1 : 0)
  const hasBacklog = fields.backlog_status !== undefined || fields.backlogStatus !== undefined
  const backlogStatus = hasBacklog ? String(fields.backlog_status ?? fields.backlogStatus).trim().toLowerCase() : (current.backlog_status || 'unplayed')
  const hasPlayTime = fields.play_time_seconds !== undefined || fields.playTimeSeconds !== undefined
  const playTimeSeconds = hasPlayTime ? Math.max(0, parseInt(fields.play_time_seconds ?? fields.playTimeSeconds, 10) || 0) : (current.play_time_seconds || 0)
  const hasSteamGridDbField = fields.steamGridDbId !== undefined || fields.steamgriddbId !== undefined
  const steamGridDbId = hasSteamGridDbField ? String(fields.steamGridDbId ?? fields.steamgriddbId ?? '').trim().slice(0, 120) : String(current.steamgriddb_id || '')
  const steamGridDbIdChanged = hasSteamGridDbField && steamGridDbId !== String(current.steamgriddb_id || '')
  const explicitCover = fields.coverUrl !== undefined || fields.cover_url !== undefined ? String(fields.coverUrl ?? fields.cover_url ?? '').trim() : null
  db.prepare(`UPDATE games SET
    canonical_title = @title,
    normalized_title = @normalizedTitle,
    description = @description,
    genres = @genres,
    genre = @genres,
    developer = @developer,
    publisher = @publisher,
    release_date = @releaseDate,
    store_name = @storeName,
    executable_path = @executablePath,
    launch_arguments = @launchArguments,
    tags = @tags,
    steamgriddb_id = @steamGridDbId,
    is_favorite = @isFavorite,
    play_time_seconds = CASE WHEN @hasPlayTime = 1 THEN @playTimeSeconds ELSE play_time_seconds END,
    backlog_status = CASE WHEN @backlogStatus IN ('unplayed', 'playing', 'completed', 'dropped') THEN @backlogStatus ELSE backlog_status END,
    cover_url = CASE 
      WHEN @explicitCover IS NOT NULL AND @explicitCover != '' THEN @explicitCover
      WHEN @steamGridDbIdChanged AND @steamGridDbId = '' THEN NULL 
      ELSE cover_url 
    END,
    metadata_sync_status = CASE WHEN @steamGridDbIdChanged THEN 'pending' ELSE metadata_sync_status END,
    updated_at = CURRENT_TIMESTAMP
    WHERE id = @id`).run({ id: gameId, title, normalizedTitle: normalizeTitle(title), description, genres, developer, publisher, releaseDate, storeName, executablePath, launchArguments, tags, steamGridDbId, steamGridDbIdChanged: steamGridDbIdChanged ? 1 : 0, explicitCover, isFavorite, backlogStatus, hasPlayTime: hasPlayTime ? 1 : 0, playTimeSeconds })
  if (hasPlayTime) {
    try {
      db.prepare('UPDATE game_sources SET play_time_seconds = ? WHERE game_id = ?').run(playTimeSeconds, gameId)
    } catch {}
  }
  return db.prepare('SELECT * FROM games WHERE id = ?').get(gameId)
}

function updateGameHltb(db, gameId, stats) {
  if (!db || !gameId || !stats) return null
  db.prepare(`UPDATE games SET
    hltb_id = @hltbId,
    hltb_main_hours = @mainHours,
    hltb_extra_hours = @extraHours,
    hltb_completionist_hours = @completionistHours,
    hltb_score = @score,
    updated_at = CURRENT_TIMESTAMP
    WHERE id = @id`).run({
      id: gameId,
      hltbId: stats.hltbId ?? null,
      mainHours: stats.mainHours ?? null,
      extraHours: stats.extraHours ?? null,
      completionistHours: stats.completionistHours ?? null,
      score: stats.score ?? null,
    })
  return db.prepare('SELECT * FROM games WHERE id = ?').get(gameId)
}

function getAppConfig(db, key, fallback = null) {
  try {
    const row = db.prepare('SELECT value FROM app_config WHERE key = ?').get(key)
    return row ? row.value : fallback
  } catch {
    return fallback
  }
}

function setAppConfig(db, key, value) {
  try {
    db.prepare('INSERT INTO app_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value))
  } catch {}
}

const activityLegacySchemaCache = new WeakMap()

function logActivity(db, eventType, gameId = null, details = null) {
  if (!db) return
  const now = Date.now()
  let detailsStr = '{}'
  if (typeof details === 'string') {
    detailsStr = details
  } else if (details && typeof details === 'object') {
    try { detailsStr = JSON.stringify(details) } catch { detailsStr = '{}' }
  }

  const validTypes = new Set(['scan', 'metadata_update', 'artwork_update', 'game_launch', 'backup', 'game_moved'])
  const safeEventType = validTypes.has(eventType) ? eventType : String(eventType || 'scan')
  const safeGameId = (gameId !== null && gameId !== undefined && String(gameId).trim()) ? String(gameId).trim() : null

  try {
    let hasLegacy = activityLegacySchemaCache.get(db)
    if (hasLegacy === undefined) {
      const cols = db.prepare('PRAGMA table_info(activity_log)').all().map((c) => c.name)
      hasLegacy = cols.includes('title') && cols.includes('status')
      activityLegacySchemaCache.set(db, hasLegacy)
    }
    if (hasLegacy) {
      let title = safeEventType
      let message = ''
      try {
        const parsed = typeof details === 'object' && details !== null ? details : JSON.parse(detailsStr)
        title = parsed.title || parsed.gameTitle || parsed.message || safeEventType
        message = parsed.message || ''
      } catch {}
      db.prepare(`
        INSERT INTO activity_log (event_type, game_id, timestamp, details, title, status, message, details_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        safeEventType,
        safeGameId,
        now,
        detailsStr,
        String(title).slice(0, 300),
        'completed',
        String(message).slice(0, 1000),
        detailsStr
      )
    } else {
      db.prepare(`
        INSERT INTO activity_log (event_type, game_id, timestamp, details)
        VALUES (?, ?, ?, ?)
      `).run(safeEventType, safeGameId, now, detailsStr)
    }
  } catch {}
}

function getActivityLog(db, limit = 50) {
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50))
  const rows = db.prepare('SELECT * FROM activity_log ORDER BY id DESC LIMIT ?').all(safeLimit) || []
  return rows.map((row) => {
    let details = {}
    const raw = row.details || row.details_json
    if (raw) {
      try {
        const parsed = JSON.parse(raw)
        details = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
      } catch {
        details = {}
      }
    }
    const timestamp = row.timestamp ? Number(row.timestamp) : (row.created_at ? new Date(row.created_at).getTime() : Date.now())
    return {
      id: row.id,
      event_type: row.event_type || 'scan',
      game_id: row.game_id,
      timestamp,
      details,
    }
  })
}

function logNetworkActivity(db, item = {}) {
  if (!db) return null
  const now = Number(item.timestamp) || Date.now()
  const service = String(item.service || 'Network').slice(0, 100)
  const endpoint = String(item.endpoint || '').slice(0, 2000)
  const method = String(item.method || 'GET').toUpperCase().slice(0, 10)
  const statusCode = typeof item.statusCode === 'number' ? item.statusCode : 200
  const bytes = Math.max(0, Number(item.bytesTransferred || item.bytes) || 0)
  const durationMs = Math.max(0, Number(item.durationMs) || 0)
  const gameId = item.gameId !== undefined && item.gameId !== null ? String(item.gameId) : null
  const gameTitle = item.gameTitle ? String(item.gameTitle).slice(0, 300) : null
  const assetType = item.assetType ? String(item.assetType).slice(0, 100) : null
  const status = String(item.status || 'success').slice(0, 50)
  const details = typeof item.details === 'string' ? item.details : item.details ? JSON.stringify(item.details) : null

  try {
    const stmt = db.prepare(`
      INSERT INTO network_activity_log (
        timestamp, service, endpoint, method, status_code, bytes_transferred,
        duration_ms, game_id, game_title, asset_type, status, details
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    return stmt.run(now, service, endpoint, method, statusCode, bytes, durationMs, gameId, gameTitle, assetType, status, details)
  } catch {
    return null
  }
}

function getNetworkActivityLog(db, limit = 100) {
  if (!db) return []
  const safeLimit = Math.max(1, Math.min(1000, Number(limit) || 100))
  try {
    return db.prepare('SELECT * FROM network_activity_log ORDER BY id DESC LIMIT ?').all(safeLimit) || []
  } catch {
    return []
  }
}

function getNetworkActivityStats(db) {
  if (!db) return { totalRequests: 0, totalBytesTransferred: 0, serviceBreakdown: [] }
  try {
    const totalRow = db.prepare('SELECT COUNT(*) as count, SUM(bytes_transferred) as totalBytes FROM network_activity_log').get()
    const breakdown = db.prepare('SELECT service, COUNT(*) as count, SUM(bytes_transferred) as bytes FROM network_activity_log GROUP BY service').all()
    return {
      totalRequests: totalRow?.count || 0,
      totalBytesTransferred: totalRow?.totalBytes || 0,
      serviceBreakdown: breakdown || [],
    }
  } catch {
    return { totalRequests: 0, totalBytesTransferred: 0, serviceBreakdown: [] }
  }
}

function clearNetworkActivityLog(db) {
  if (!db) return { cleared: 0 }
  try {
    const info = db.prepare('DELETE FROM network_activity_log').run()
    return { cleared: info.changes || 0 }
  } catch {
    return { cleared: 0 }
  }
}

const {
  insertKnowledgeChunk,
  searchGameKnowledge,
  hasGuide,
  deleteGameKnowledge,
  findRecommendationCandidates,
  resolveGameByQuery,
  findGameEntityInText,
} = indexerService

function getLibraryHealth(db) {
  const totalRow = db.prepare('SELECT COUNT(*) AS total, SUM(is_installed) AS installed FROM games').get()
  let artworkCovered = 0
  let installedWithExecutable = 0
  try {
    const artRow = db.prepare(`SELECT SUM(CASE 
      WHEN cover_url IS NOT NULL 
       AND TRIM(cover_url) != '' 
       AND LOWER(TRIM(cover_url)) NOT IN ('null', 'undefined')
       AND LOWER(cover_url) NOT LIKE '%.ico%' 
       AND LOWER(cover_url) NOT LIKE '%.exe%' 
       AND LOWER(cover_url) NOT LIKE '%.svg%' 
       AND LOWER(cover_url) NOT LIKE '%fallback%' 
       AND LOWER(cover_url) NOT LIKE '%-icon.png%' 
       AND LOWER(cover_url) NOT LIKE '%icon_cache%' 
      THEN 1 ELSE 0 
    END) AS covered FROM games`).get()
    artworkCovered = artRow?.covered || 0
  } catch {}
  try {
    const pathRow = db.prepare("SELECT SUM(CASE WHEN executable_path IS NOT NULL AND TRIM(executable_path) != '' THEN 1 ELSE 0 END) AS with_path FROM games WHERE is_installed = 1").get()
    installedWithExecutable = pathRow?.with_path || 0
  } catch {}
  const lastBackupTimestamp = getAppConfig(db, 'last_backup_timestamp', null)
  const lastBackupPath = getAppConfig(db, 'last_backup_path', null)
  const lastScanTimestamp = getAppConfig(db, 'last_scan_timestamp', null)
  let integrity = 'OK'
  try {
    const check = db.prepare('PRAGMA quick_check(1)').get()
    integrity = check && Object.values(check)[0] === 'ok' ? 'OK' : 'Warning'
  } catch {}
  const total = totalRow?.total || 0
  const installed = totalRow?.installed || 0
  return {
    totalGames: total,
    installedGames: installed,
    artworkCovered,
    missingArtworkCount: Math.max(0, total - artworkCovered),
    installedWithExecutable,
    integrity,
    lastBackupTimestamp: lastBackupTimestamp ? Number(lastBackupTimestamp) : null,
    lastBackupPath,
    lastScanTimestamp: lastScanTimestamp ? Number(lastScanTimestamp) : null,
  }
}

function normalizeBulkGameIds(gameIds) {
  if (!Array.isArray(gameIds) || gameIds.length < 1 || gameIds.length > 500) throw new Error('Select between 1 and 500 library entries.')
  const ids = [...new Set(gameIds.map((gameId) => String(gameId || '').trim()))]
  if (ids.some((gameId) => !gameId || gameId.length > 120)) throw new Error('Invalid library selection.')
  return ids
}

function deleteGames(db, gameIds) {
  const ids = normalizeBulkGameIds(gameIds)
  const placeholders = ids.map(() => '?').join(',')
  const result = db.transaction(() => db.prepare(`DELETE FROM games WHERE id IN (${placeholders})`).run(...ids))()
  return { deletedGames: result.changes, gameIds: ids }
}

function bulkUpdateGames(db, gameIds, fields = {}) {
  const ids = normalizeBulkGameIds(gameIds)
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) throw new Error('Invalid bulk edit request.')
  const hasStore = fields.storeName !== undefined
  const hasTags = fields.tags !== undefined
  if (!hasStore && !hasTags) throw new Error('Choose a store or tag value to apply.')
  const storeName = hasStore ? String(fields.storeName || '').trim().slice(0, 120) : null
  const tags = hasTags ? String(fields.tags || '').trim().slice(0, 500) : null
  const update = db.prepare(`UPDATE games SET
    store_name = CASE WHEN @hasStore THEN @storeName ELSE store_name END,
    tags = CASE WHEN @hasTags THEN @tags ELSE tags END,
    updated_at = CURRENT_TIMESTAMP
    WHERE id = @id`)
  const updated = db.transaction(() => ids.reduce((count, id) => count + update.run({ id, hasStore: hasStore ? 1 : 0, storeName, hasTags: hasTags ? 1 : 0, tags }).changes, 0))()
  return { updatedGames: updated, gameIds: ids }
}

function moveGameCategory(db, gameId, category) {
  if (typeof gameId !== 'string' || gameId.length < 1 || gameId.length > 120) throw new Error('Invalid game selection.')
  const values = { main: [0, 0], dlc: [1, 0], utility: [0, 1] }[category]
  if (!values) throw new Error('Invalid library category.')
  const result = db.prepare('UPDATE games SET is_dlc = ?, is_utility = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(values[0], values[1], gameId)
  if (!result.changes) throw new Error('The selected game could not be found.')
  return db.prepare('SELECT * FROM games WHERE id = ?').get(gameId)
}

function bulkMoveGameCategory(db, gameIds, category) {
  const ids = normalizeBulkGameIds(gameIds)
  const values = { main: [0, 0], dlc: [1, 0], utility: [0, 1] }[category]
  if (!values) throw new Error('Invalid library category.')
  const placeholders = ids.map(() => '?').join(',')
  const result = db.transaction(() => db.prepare(`UPDATE games SET is_dlc = ?, is_utility = ?, updated_at = CURRENT_TIMESTAMP WHERE id IN (${placeholders})`).run(values[0], values[1], ...ids))()
  return { updatedGames: result.changes, gameIds: ids, category }
}

function bulkSetGameHidden(db, gameIds, hidden) {
  const ids = normalizeBulkGameIds(gameIds)
  if (typeof hidden !== 'boolean') throw new Error('Invalid hidden-game request.')
  const placeholders = ids.map(() => '?').join(',')
  const value = hidden ? 1 : 0
  const reason = hidden ? 'manual' : 'user-visible'
  const result = db.transaction(() => db.prepare(`UPDATE games SET is_hidden = ?, hidden_reason = CASE WHEN ? = 1 THEN COALESCE(hidden_reason, 'manual') ELSE 'user-visible' END, updated_at = CURRENT_TIMESTAMP WHERE id IN (${placeholders})`).run(value, value, ...ids))()
  return { updatedGames: result.changes, gameIds: ids, hidden }
}

function getRandomInstalledGame(db) {
  const row = db.prepare(`
    SELECT g.*,
      COALESCE((SELECT json_group_array(json_object(
        'id', gs.id,
        'platform', gs.platform,
        'platformGameId', gs.platform_game_id,
        'platformLaunchId', gs.platform_launch_id,
        'idSource', gs.id_source,
        'launchUri', gs.launch_uri,
        'installUri', gs.install_uri,
        'sourceName', gs.source_name,
        'ownershipStatus', gs.ownership_status,
        'installPath', gs.install_path,
        'executablePath', gs.executable_path,
        'launchArguments', gs.launch_arguments,
        'isInstalled', gs.is_installed
      )) FROM game_sources gs WHERE gs.game_id = g.id), '[]') AS sources_json
    FROM games g
    WHERE g.is_installed = 1 AND g.is_utility = 0 AND g.is_dlc = 0 AND COALESCE(g.is_hidden, 0) = 0
    ORDER BY RANDOM()
    LIMIT 1
  `).get()
  if (!row) return null
  return {
    ...row,
    executable_path: resolvePortablePath(row.executable_path),
    install_path: resolvePortablePath(row.install_path),
    status: row.status || row.backlog_status || 'unplayed',
    completed_at: row.completed_at || null,
    is_installed: Boolean(row.is_installed),
    is_favorite: Boolean(row.is_favorite),
    is_utility: Boolean(row.is_utility),
    is_dlc: Boolean(row.is_dlc),
    is_hidden: Boolean(row.is_hidden),
    has_guide: Boolean(row.has_guide),
    save_dir_path: row.save_dir_path || null,
    active_mod_profile: row.active_mod_profile || null,
    last_checkpoint_note: row.last_checkpoint_note || null,
    last_checkpoint_at: row.last_checkpoint_at || null,
    sources: JSON.parse(row.sources_json)
      .filter((source) => source.platform !== null)
      .map((source) => ({
        ...source,
        installPath: resolvePortablePath(source.installPath),
        executablePath: resolvePortablePath(source.executablePath),
        isInstalled: Boolean(source.isInstalled),
      })),
    install_size_gb: Number((row.install_size_bytes / (1024 ** 3)).toFixed(2)),
  }
}

function hasArtworkValue(value) { return typeof value === 'string' && value.trim().length > 0 }
function localArtworkExists(value) {
  if (!value) return false
  try {
    let candidate = String(value).trim()
    if (candidate.startsWith('local-file://')) {
      const parsedUrl = new URL(candidate)
      if (process.platform === 'win32') {
        if (/^[a-zA-Z]$/.test(parsedUrl.host)) {
          candidate = `${parsedUrl.host.toUpperCase()}:${decodeURIComponent(parsedUrl.pathname)}`
        } else if (/^[a-zA-Z]:/.test(parsedUrl.pathname.replace(/^\/+/, ''))) {
          candidate = decodeURIComponent(parsedUrl.pathname.replace(/^\/+/, ''))
        } else {
          candidate = decodeURIComponent(candidate.replace(/^local-file:\/\//i, '')).replace(/^\/+([a-zA-Z]:)/, '$1')
        }
      } else {
        candidate = decodeURIComponent(parsedUrl.pathname)
      }
    } else if (candidate.startsWith('file:')) {
      candidate = fileURLToPath(candidate)
    }
    return path.isAbsolute(candidate) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()
  } catch { return false }
}
function csvCell(value) { return `"${String(value ?? '').replace(/"/g, '""')}"` }
function exportLibraryCsv(db, destinationPath) {
  if (typeof destinationPath !== 'string' || !path.isAbsolute(destinationPath)) throw new Error('Invalid CSV export path.')
  const rows = db.prepare(`SELECT g.*, GROUP_CONCAT(DISTINCT COALESCE(NULLIF(gs.source_name, ''), NULLIF(g.store_name, ''), gs.platform)) AS source_names,
    GROUP_CONCAT(DISTINCT gs.platform_game_id) AS source_ids
    FROM games g LEFT JOIN game_sources gs ON gs.game_id = g.id GROUP BY g.id ORDER BY g.canonical_title COLLATE NOCASE`).all()
  const header = ['Title', 'Source', 'Playtime_Hours', 'Is_Installed', 'Is_DLC', 'Is_Utility', 'SteamGridDB_ID', 'Description', 'Developer', 'Publisher', 'Release_Date', 'Executable_Path', 'Has_Artwork']
  const lines = [header.map(csvCell).join(',')]
  for (const row of rows) {
    const hasArtwork = localArtworkExists(row.cover_url) || localArtworkExists(row.hero_url) || (hasArtworkValue(row.cover_url) && !row.cover_url.startsWith('file:') && !row.cover_url.startsWith('local-file:'))
    lines.push([row.canonical_title, row.source_names || '', (Number(row.play_time_seconds || 0) / 3600).toFixed(2), row.is_installed ? 'true' : 'false', row.is_dlc ? 'true' : 'false', row.is_utility ? 'true' : 'false', row.steamgriddb_id || '', row.description || '', row.developer || '', row.publisher || '', row.release_date || '', row.executable_path || '', hasArtwork ? 'true' : 'false'].map(csvCell).join(','))
  }
  fs.writeFileSync(destinationPath, `${lines.join('\r\n')}\r\n`, 'utf8')
  return { savedPath: destinationPath, rows: rows.length }
}
function artworkStatus(row) {
  const values = [row.cover_url, row.hero_url].map((value) => String(value || '').trim()).filter(Boolean)
  if (values.some((value) => /\.svg(?:$|[?#])/i.test(value))) return 'Placeholder SVG'
  const hasLocal = values.some((val) => (val.startsWith('file:') || val.startsWith('local-file:')) && localArtworkExists(val))
  if (hasLocal) return 'Available'
  const hasRemote = values.some((val) => (val.startsWith('http:') || val.startsWith('https:')) && !val.includes('.svg'))
  if (hasRemote) return 'Available'
  return 'Missing'
}

function exportSelectedCsv(db, destinationPath, gameIds) {
  if (typeof destinationPath !== 'string' || !path.isAbsolute(destinationPath)) throw new Error('Invalid CSV export path.')
  const ids = normalizeBulkGameIds(gameIds)
  const placeholders = ids.map(() => '?').join(',')
  const rows = db.prepare(`SELECT g.*, GROUP_CONCAT(DISTINCT COALESCE(NULLIF(gs.source_name, ''), NULLIF(g.store_name, ''), gs.platform)) AS source_names,
    GROUP_CONCAT(DISTINCT gs.platform_game_id) AS source_ids
    FROM games g LEFT JOIN game_sources gs ON gs.game_id = g.id
    WHERE g.id IN (${placeholders}) GROUP BY g.id ORDER BY g.canonical_title COLLATE NOCASE`).all(...ids)
  const header = ['Title', 'Source', 'Storefront ID', 'Artwork Status']
  const lines = [header.map(csvCell).join(',')]
  for (const row of rows) lines.push([row.canonical_title, row.source_names || row.store_name || '', row.source_ids || '', artworkStatus(row)].map(csvCell).join(','))
  fs.writeFileSync(destinationPath, `${String.fromCharCode(0xFEFF)}${lines.join(String.fromCharCode(13, 10))}${String.fromCharCode(13, 10)}`, 'utf8')
  return { savedPath: destinationPath, rows: rows.length, gameIds: ids }
}

function purgeLibrary(db) {
  const result = db.transaction(() => {
    const games = db.prepare('SELECT COUNT(*) AS count FROM games').get().count
    const sources = db.prepare('SELECT COUNT(*) AS count FROM game_sources').get().count
    db.prepare('DELETE FROM games').run()
    db.prepare("INSERT INTO app_settings (key, value) VALUES ('library_purged', '1') ON CONFLICT(key) DO UPDATE SET value = '1'").run()
    return { deletedGames: games, deletedSources: sources, cachePreserved: true }
  })()
  return result
}

function getLibraryStats(db) {
  const totals = db.prepare(`SELECT COUNT(*) AS total, SUM(is_installed) AS installed,
    SUM(is_utility) AS utilities,
    SUM(CASE WHEN is_utility = 1 AND is_installed = 1 THEN 1 ELSE 0 END) AS installedUtilities,
    SUM(CASE WHEN is_utility = 0 AND is_dlc = 0 AND is_hidden = 0 THEN 1 ELSE 0 END) AS visibleGames,
    SUM(CASE WHEN is_utility = 0 AND is_dlc = 0 AND is_hidden = 0 AND is_installed = 1 THEN 1 ELSE 0 END) AS visibleInstalledGames,
    SUM(CASE WHEN is_dlc = 1 AND is_utility = 0 AND is_hidden = 0 THEN 1 ELSE 0 END) AS dlcGames,
    SUM(CASE WHEN is_dlc = 1 AND is_utility = 0 AND is_hidden = 0 AND is_installed = 1 THEN 1 ELSE 0 END) AS installedDlc,
    SUM(CASE WHEN is_hidden = 1 AND is_utility = 0 AND is_dlc = 0 THEN 1 ELSE 0 END) AS hidden,
    SUM(CASE WHEN is_hidden = 1 AND is_utility = 0 AND is_dlc = 0 AND is_installed = 1 THEN 1 ELSE 0 END) AS hiddenInstalled,
    SUM(CASE WHEN is_hidden = 1 AND is_utility = 0 AND is_dlc = 1 THEN 1 ELSE 0 END) AS hiddenDlc,
    SUM(CASE WHEN is_hidden = 1 AND is_utility = 0 AND is_dlc = 1 AND is_installed = 1 THEN 1 ELSE 0 END) AS hiddenInstalledDlc,
    SUM(CASE WHEN is_installed = 0 AND is_utility = 0 AND is_dlc = 0 AND is_hidden = 0 THEN 1 ELSE 0 END) AS readyToInstall,
    SUM(CASE WHEN (has_guide = 1 OR id IN (SELECT DISTINCT game_id FROM game_knowledge)) AND is_utility = 0 AND is_dlc = 0 AND is_hidden = 0 THEN 1 ELSE 0 END) AS gamesWithGuides,
    SUM(CASE WHEN (has_guide = 1 OR id IN (SELECT DISTINCT game_id FROM game_knowledge)) AND is_utility = 0 AND is_dlc = 0 AND is_hidden = 0 AND is_installed = 1 THEN 1 ELSE 0 END) AS installedWithGuides,
    SUM(CASE 
      WHEN cover_url IS NOT NULL 
       AND TRIM(cover_url) != '' 
       AND LOWER(TRIM(cover_url)) NOT IN ('null', 'undefined')
       AND LOWER(cover_url) NOT LIKE '%.ico%' 
       AND LOWER(cover_url) NOT LIKE '%.exe%' 
       AND LOWER(cover_url) NOT LIKE '%.svg%' 
       AND LOWER(cover_url) NOT LIKE '%fallback%' 
       AND LOWER(cover_url) NOT LIKE '%-icon.png%' 
       AND LOWER(cover_url) NOT LIKE '%icon_cache%' 
      THEN 1 ELSE 0 
    END) AS artworkCovered,
    SUM(install_size_bytes) AS bytes FROM games`).get()
  const platforms = db.prepare(`SELECT ${platformKeySql('gs.platform')} AS platform, COUNT(DISTINCT gs.game_id) AS count
    FROM game_sources gs GROUP BY ${platformKeySql('gs.platform')} ORDER BY count DESC`).all()

  let totalKnowledgeChunks = 0
  try {
    totalKnowledgeChunks = db.prepare('SELECT COUNT(*) as cnt FROM game_knowledge').get()?.cnt || 0
  } catch {}

  return {
    totalGames: totals.total || 0,
    installedGames: totals.installed || 0,
    utilityTools: totals.utilities || 0,
    installedUtilities: totals.installedUtilities || 0,
    visibleGames: totals.visibleGames || 0,
    visibleInstalledGames: totals.visibleInstalledGames || 0,
    dlcGames: totals.dlcGames || 0,
    installedDlc: totals.installedDlc || 0,
    hiddenGames: totals.hidden || 0,
    hiddenInstalledGames: totals.hiddenInstalled || 0,
    hiddenDlc: totals.hiddenDlc || 0,
    hiddenInstalledDlc: totals.hiddenInstalledDlc || 0,
    readyToInstallCount: totals.readyToInstall || 0,
    artworkCovered: totals.artworkCovered || 0,
    missingArtwork: Math.max(0, (totals.total || 0) - (totals.artworkCovered || 0)),
    gamesWithGuides: totals.gamesWithGuides || 0,
    missingGuidesCount: Math.max(0, (totals.visibleGames || 0) - (totals.gamesWithGuides || 0)),
    installedWithGuides: totals.installedWithGuides || 0,
    missingInstalledGuidesCount: Math.max(0, (totals.visibleInstalledGames || 0) - (totals.installedWithGuides || 0)),
    totalKnowledgeChunks,
    totalStorageGb: Number(((totals.bytes || 0) / (1024 ** 3)).toFixed(2)),
    platformBreakdown: platforms,
  }
}

function getUserCaptures(db, gameId) {
  if (!gameId || typeof gameId !== 'string') return []
  try {
    return db.prepare('SELECT * FROM user_captures WHERE game_id = ? ORDER BY id DESC').all(gameId)
  } catch {
    return []
  }
}

function addUserCapture(db, gameId, filePath, caption = '') {
  if (!gameId || !filePath) throw new Error('gameId and filePath are required')
  const stmt = db.prepare('INSERT INTO user_captures (game_id, file_path, caption) VALUES (?, ?, ?)')
  const info = stmt.run(gameId, filePath, caption || null)
  return db.prepare('SELECT * FROM user_captures WHERE id = ?').get(info.lastInsertRowid)
}

function deleteUserCapture(db, captureId) {
  if (!captureId) throw new Error('captureId is required')
  return db.prepare('DELETE FROM user_captures WHERE id = ?').run(captureId)
}

function insertTechKnowledge(db, gameId, sectionTitle, content) {
  const targetDb = db || getActiveDatabase()
  if (!targetDb || !gameId || !content) return null
  try {
    targetDb.prepare('DELETE FROM tech_knowledge_fts WHERE game_id = ? AND section_title = ?').run(String(gameId), String(sectionTitle))
  } catch {}
  try {
    const stmt = targetDb.prepare('INSERT INTO tech_knowledge_fts (game_id, section_title, content) VALUES (?, ?, ?)')
    stmt.run(String(gameId), String(sectionTitle), String(content))
    return true
  } catch {
    return false
  }
}

function searchTechKnowledge(db, gameId, query) {
  const targetDb = db || getActiveDatabase()
  if (!targetDb || !query) return []
  const cleanQ = String(query).replace(/["*]/g, '').trim()
  if (!cleanQ) return []
  try {
    if (gameId) {
      return targetDb.prepare('SELECT section_title, content FROM tech_knowledge_fts WHERE game_id = ? AND tech_knowledge_fts MATCH ? LIMIT 10').all(String(gameId), cleanQ)
    }
    return targetDb.prepare('SELECT game_id, section_title, content FROM tech_knowledge_fts WHERE tech_knowledge_fts MATCH ? LIMIT 10').all(cleanQ)
  } catch {
    return []
  }
}

function recordSaveBackup(db, gameId, archivePath) {
  const targetDb = db || getActiveDatabase()
  if (!targetDb || !gameId || !archivePath) return null
  try {
    const stmt = targetDb.prepare('INSERT INTO save_backups (game_id, archive_path) VALUES (?, ?)')
    const res = stmt.run(String(gameId), String(archivePath))
    return { id: res.lastInsertRowid, game_id: gameId, archive_path: archivePath }
  } catch {
    return null
  }
}

function getSaveBackups(db, gameId) {
  const targetDb = db || getActiveDatabase()
  if (!targetDb || !gameId) return []
  try {
    return targetDb.prepare('SELECT id, game_id, archive_path, timestamp FROM save_backups WHERE game_id = ? ORDER BY id DESC').all(String(gameId))
  } catch {
    return []
  }
}

function updateGameSavePath(db, gameId, saveDirPath) {
  const targetDb = db || getActiveDatabase()
  if (!targetDb || !gameId) return null
  try {
    targetDb.prepare('UPDATE games SET save_dir_path = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(saveDirPath || null, String(gameId))
    return true
  } catch {
    return false
  }
}

function updateGameModProfile(db, gameId, activeModProfile) {
  const targetDb = db || getActiveDatabase()
  if (!targetDb || !gameId) return null
  try {
    targetDb.prepare('UPDATE games SET active_mod_profile = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(activeModProfile || null, String(gameId))
    return true
  } catch {
    return false
  }
}

function updateCheckpointNote(db, gameId, note) {
  const targetDb = db || getActiveDatabase()
  if (!targetDb || !gameId) return null
  try {
    targetDb.prepare('UPDATE games SET last_checkpoint_note = ?, last_checkpoint_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(note || null, String(gameId))
    return true
  } catch {
    return false
  }
}

function deleteSaveBackup(db, backupId) {
  const targetDb = db || getActiveDatabase()
  if (!targetDb || !backupId) return false
  try {
    targetDb.prepare('DELETE FROM save_backups WHERE id = ?').run(Number(backupId))
    return true
  } catch {
    return false
  }
}

function markSourceUninstalled(db, { gameId, platform, storeName, platformGameId } = {}) {
  if (!db || !gameId) return { updated: false }
  const sources = db.prepare('SELECT * FROM game_sources WHERE game_id = ?').all(String(gameId))
  const normTargetStore = String(storeName || '').trim().toLowerCase()

  const target = sources.find((s) => {
    if (platformGameId && s.platform_game_id === platformGameId && (!platform || s.platform === platform)) return true
    if (normTargetStore && String(s.source_name || '').trim().toLowerCase() === normTargetStore) return true
    if (platform && s.platform === platform && platform !== 'custom') return true
    return false
  })

  const tx = db.transaction(() => {
    if (target) {
      db.prepare('UPDATE game_sources SET is_installed = 0, install_path = NULL, install_size_bytes = 0, executable_path = NULL WHERE id = ?').run(target.id)
    }
    const remaining = db.prepare('SELECT * FROM game_sources WHERE game_id = ? AND is_installed = 1 LIMIT 1').get(String(gameId))
    if (remaining) {
      db.prepare(`UPDATE games SET
        is_installed = 1,
        install_path = COALESCE(?, install_path),
        install_size_bytes = CASE WHEN ? > 0 THEN ? ELSE install_size_bytes END,
        executable_path = COALESCE(?, executable_path),
        launch_arguments = COALESCE(?, launch_arguments),
        store_name = COALESCE(NULLIF(?, ''), store_name),
        drive_status = 'online',
        updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`).run(remaining.install_path, remaining.install_size_bytes || 0, remaining.install_size_bytes || 0, remaining.executable_path, remaining.launch_arguments, remaining.source_name, String(gameId))
    } else {
      db.prepare("UPDATE games SET is_installed = 0, install_path = NULL, install_size_bytes = 0, drive_status = 'offline', updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(String(gameId))
    }
  })
  tx()
  return { updated: true }
}

module.exports = { createDatabase, openDatabase, getActiveDatabase, seedIfEmpty, getGames, setGameHidden, updateGameStatus, updateGameMetadata, updateGameHltb, recordPlaySession, deleteGames, bulkUpdateGames, moveGameCategory, bulkMoveGameCategory, bulkSetGameHidden, getLibrarySettings, setLibrarySettings, getAppSetting, setAppSetting, encryptSecret, decryptSecret, isSecretEncryptionAvailable, getActivityLog, logActivity, logNetworkActivity, getNetworkActivityLog, getNetworkActivityStats, clearNetworkActivityLog, insertKnowledgeChunk, searchGameKnowledge, hasGuide, deleteGameKnowledge, findRecommendationCandidates, resolveGameByQuery, findGameEntityInText, getAppConfig, setAppConfig, getLibraryHealth, getRandomInstalledGame, getLibraryStats, exportLibraryCsv, exportSelectedCsv, purgeLibrary, enforceUtilityClassification, enforceDlcClassification, reconcileSteamAppIds, consolidateDuplicateGames, getUserCaptures, addUserCapture, deleteUserCapture, insertTechKnowledge, searchTechKnowledge, recordSaveBackup, getSaveBackups, deleteSaveBackup, updateGameSavePath, updateGameModProfile, updateCheckpointNote, markSourceUninstalled, toPortablePath, resolvePortablePath }
