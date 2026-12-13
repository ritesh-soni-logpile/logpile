const fs = require('node:fs')
const path = require('node:path')
const Database = require('better-sqlite3')
const { mergeRecords } = require('./deduplicationService.cjs')
const { normalizeCanonicalTitle } = require('./titleNormalizer.cjs')

/**
 * Syncs owned (including uninstalled) Steam games using a public SteamID64
 * and Steam Web API key — no Steam password or cookies required.
 */
async function syncSteamOwnedBySteamId(db, { steamId, apiKey } = {}) {
  const cleanId = String(steamId || '').trim()
  const cleanKey = String(apiKey || '').trim()
  if (!/^\d{17}$/.test(cleanId)) {
    throw new Error('Enter a valid 17-digit SteamID64.')
  }
  if (!cleanKey) {
    throw new Error('Steam Web API Key is required.')
  }

  const url = `https://api.steampowered.com/IPlayerService/GetOwnedGames/v0001/?key=${encodeURIComponent(cleanKey)}&steamid=${encodeURIComponent(cleanId)}&include_appinfo=1&include_played_free_games=1&format=json`
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (!res.ok) {
    throw new Error(`Steam Web API returned HTTP ${res.status}. Verify your API key and public profile Game Details.`)
  }
  const data = await res.json()
  const owned = data?.response?.games
  if (!Array.isArray(owned)) {
    throw new Error('Steam returned no games. Ensure your Steam Profile "Game details" privacy setting is Public.')
  }

  const records = owned
    .filter((g) => g?.appid && g?.name)
    .map((g) => ({
      canonicalTitle: String(g.name).trim(),
      normalizedTitle: normalizeCanonicalTitle(String(g.name)),
      platform: 'steam',
      sourceName: 'Steam',
      platformGameId: String(g.appid),
      idSource: 'steam-web-api',
      launchUri: `steam://rungameid/${g.appid}`,
      installUri: `steam://install/${g.appid}`,
      playtimeMinutes: Math.max(0, Number(g.playtime_forever || 0)),
      isInstalled: false,
      coverUrl: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${g.appid}/library_600x900_2x.jpg`,
      heroUrl: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${g.appid}/library_hero.jpg`,
    }))

  const stats = await mergeRecords(db, records)
  return {
    success: true,
    fetchedCount: records.length,
    ...stats,
  }
}

/**
 * Reads owned-but-uninstalled GOG titles from GOG Galaxy's local SQLite cache
 * (no login prompt or password needed when GOG Galaxy is signed in on PC).
 */
async function syncGogOwnedFromLocalCache(db, options = {}) {
  const programData = process.env.ProgramData || 'C:\\ProgramData'
  const gogDbPath = options.gogDbPath || path.join(programData, 'GOG.com', 'Galaxy', 'storage', 'galaxy-2.0.db')
  if (!fs.existsSync(gogDbPath)) {
    throw new Error('GOG Galaxy local database (galaxy-2.0.db) was not found.')
  }

  let gogDb = null
  try {
    gogDb = new Database(gogDbPath, { readonly: true, fileMustExist: true })
    const rows = gogDb.prepare(`
      SELECT DISTINCT lr.releaseKey, ld.title
      FROM LibraryReleases lr
      JOIN LimitedDetails ld ON ld.productId = CAST(REPLACE(lr.releaseKey, 'gog_', '') AS INTEGER)
      WHERE lr.releaseKey LIKE 'gog_%' AND ld.title IS NOT NULL AND TRIM(ld.title) <> ''
    `).all()

    const records = rows.map((r) => {
      const productId = String(r.releaseKey || '').replace(/^gog_/i, '').trim()
      const title = String(r.title || '').trim()
      return {
        canonicalTitle: title,
        normalizedTitle: normalizeCanonicalTitle(title),
        platform: 'gog',
        sourceName: 'GOG',
        platformGameId: productId,
        idSource: 'galaxy-2.0-owned',
        launchUri: `goggalaxy://openGameView/${productId}`,
        installUri: `goggalaxy://openGameView/${productId}`,
        isInstalled: false,
      }
    }).filter((r) => r.platformGameId && r.canonicalTitle)

    const stats = await mergeRecords(db, records)
    return {
      success: true,
      fetchedCount: records.length,
      ...stats,
    }
  } finally {
    try { gogDb?.close() } catch {}
  }
}

module.exports = {
  syncSteamOwnedBySteamId,
  syncGogOwnedFromLocalCache,
}
