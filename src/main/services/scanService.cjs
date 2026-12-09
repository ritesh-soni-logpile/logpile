const { scanSteam } = require('./scanners/steamScanner.cjs')
const { scanEpic } = require('./scanners/epicScanner.cjs')
const { scanGog } = require('./scanners/gogScanner.cjs')
const { scanRepacks } = require('./scanners/repackScanner.cjs')
const { scanUbisoft } = require('./scanners/ubisoftScanner.cjs')
const { scanEA } = require('./scanners/eaScanner.cjs')
const { scanXbox } = require('./scanners/xboxScanner.cjs')
const { scanAmazon } = require('./scanners/amazonScanner.cjs')
const { scanItch } = require('./scanners/itchScanner.cjs')
const { scanRiot } = require('./scanners/riotScanner.cjs')
const { scanLegacy } = require('./scanners/legacyScanner.cjs')
const { scanHumble } = require('./scanners/humbleScanner.cjs')
const { scanHoyoverse } = require('./scanners/hoyoverseScanner.cjs')
const { scanWargaming } = require('./scanners/wargamingScanner.cjs')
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
} = require('./scanners/publisherScanner.cjs')
const { scanCustomFolders } = require('./scanners/customFolderScanner.cjs')
const { scanLinuxStores } = require('./scanners/linuxStoreScanner.cjs')
const { importCatalog, importCatalogFromBuffer } = require('./excelImporter.cjs')
const { mergeRecords } = require('./deduplicationService.cjs')
const {
  relinkAllLocalArtwork,
  autoResolveMissingArtwork,
  isArtworkSyncActive,
} = require('./artworkService.cjs')
const { reconcileAllScanners } = require('./reconcileService.cjs')
const { consolidateDuplicateGames } = require('../../../electron/db.cjs')
const { emitProgress, clearRegistryCache, warmUninstallRegistryCache, setCachedInstallSizes } = require('./scanners/scannerUtils.cjs')

function buildCachedSizeMap(db) {
  const sizeMap = new Map()
  if (!db || typeof db.prepare !== 'function') return sizeMap
  try {
    const rows = db.prepare("SELECT install_path, install_size_bytes FROM games WHERE is_installed = 1 AND install_path IS NOT NULL AND install_size_bytes > 0").all()
    for (const r of rows) {
      try {
        sizeMap.set(require('node:path').normalize(r.install_path).toLowerCase(), Number(r.install_size_bytes))
      } catch {}
    }
  } catch {}
  return sizeMap
}

async function scanAll(db, onProgress, userDataPath) {
  const startedAt = Date.now()
  clearRegistryCache()
  setCachedInstallSizes(buildCachedSizeMap(db))
  await warmUninstallRegistryCache()
  const results = []
  const scanners = [
    { source: 'steam', run: scanSteam },
    { source: 'epic', run: scanEpic },
    { source: 'gog', run: scanGog },
    { source: 'amazon', run: scanAmazon },
    { source: 'ubisoft', run: scanUbisoft },
    { source: 'ea', run: scanEA },
    { source: 'xbox', run: scanXbox },
    { source: 'itch', run: scanItch },
    { source: 'battlenet', run: scanBattleNet },
    { source: 'riot', run: scanRiot },
    { source: 'rockstar', run: scanRockstar },
    { source: 'cdprojekt', run: scanCdProjekt },
    { source: 'netmarble', run: scanNetmarble },
    { source: 'netease', run: scanNetEase },
    { source: 'legacy', run: scanLegacy },
    { source: 'hoyo', run: scanHoyoverse },
    { source: 'humble', run: scanHumble },
    { source: 'wargaming', run: scanWargaming },
    { source: 'gaijin', run: scanGaijin },
    { source: 'nexon', run: scanNexon },
    { source: 'kuro', run: scanKuro },
    { source: 'roblox', run: scanRoblox },
    { source: 'standalone-clients', run: scanStandaloneClients },
    { source: 'repack', run: scanRepacks },
    { source: 'custom-folders', run: scanCustomFolders },
    ...(process.platform === 'linux' ? [{ source: 'linux', run: scanLinuxStores }] : []),
  ]

  let totalCreated = 0
  let totalUpdated = 0
  let totalLinked = 0
  let totalMultiPlatformDuplicates = 0
  let completedCount = 0
  let mergeQueue = Promise.resolve()

  const runOneScanner = async (scanner) => {
    const source = scanner.source
    emitProgress(onProgress, {
      source,
      phase: 'starting',
      current: completedCount,
      total: scanners.length,
      message: `Starting ${source} scanner...`,
    })
    try {
      const result = await scanner.run(onProgress, db)
      results.push(result)

      const records = result.records || []
      if (records.length > 0) {
        // Serialize SQLite merge transactions while other scanners continue I/O in parallel
        mergeQueue = mergeQueue.then(async () => {
          const batchMerge = await mergeRecords(db, records)
          totalCreated += batchMerge.created
          totalUpdated += batchMerge.updated
          totalLinked += batchMerge.linked
          totalMultiPlatformDuplicates += batchMerge.multiPlatformDuplicates
          completedCount += 1

          emitProgress(onProgress, {
            source,
            phase: 'batch-complete',
            current: completedCount,
            total: scanners.length,
            message: `Discovered and merged ${records.length} ${source} games.`,
            type: 'batch-updated',
          })
        })
        await mergeQueue
      } else {
        completedCount += 1
      }
    } catch (error) {
      console.error(`[ScanService] Error in ${source} scanner:`, error)
      results.push({ source, records: [], error: error.message })
      completedCount += 1
    }
    await new Promise((resolve) => setImmediate(resolve))
  }

  // Run scanners with bounded concurrency so heavy I/O scanners overlap without starving the UI
  const SCAN_CONCURRENCY = 5
  let nextIdx = 0
  const workers = Array.from({ length: Math.min(SCAN_CONCURRENCY, scanners.length) }, async () => {
    while (nextIdx < scanners.length) {
      const idx = nextIdx++
      await runOneScanner(scanners[idx])
    }
  })
  await Promise.all(workers)

  // Reconcile uninstalled games across all non-Steam/non-Epic scanners (Steam & Epic reconcile inside their own scanners)
  let reconciled = { demoted: 0, removed: 0, promoted: 0 }
  try {
    reconciled = await reconcileAllScanners(db, { scannerResults: results, userDataPath })
    consolidateDuplicateGames(db)
  } catch (err) {
    console.error('[ScanService] Universal reconciliation error:', err)
  } finally {
    setCachedInstallSizes(null)
  }

  // 1. Relink any artwork already present in local disk cache
  const localArtworkRelinked = userDataPath ? relinkAllLocalArtwork(db, userDataPath) : 0

  // 2. Resolve missing artwork asynchronously so scan completion doesn't block low-end PCs
  const resolvedArtworkCount = 0
  if (userDataPath && !isArtworkSyncActive()) {
    Promise.resolve().then(() => {
      if (!isArtworkSyncActive()) return autoResolveMissingArtwork(db, userDataPath, onProgress)
    }).catch(() => {})
  }

  const allRecords = results.flatMap((result) => result.records || [])
  const offline = allRecords.filter((record) => record.isInstalled && record.driveStatus === 'offline').length
  const sources = results.map((result) => ({
    source: result.source,
    detected: (result.records || []).length,
    error: result.error || null,
  }))

  const installedInDb = db.prepare('SELECT COUNT(*) as count FROM games WHERE is_installed = 1').get()?.count || 0

  const summary = {
    type: 'scan',
    scannedInstalledGames: installedInDb,
    detectedRecords: allRecords.length,
    offlineDrives: offline,
    sources,
    created: totalCreated,
    updated: totalUpdated,
    linked: totalLinked,
    multiPlatformDuplicates: totalMultiPlatformDuplicates,
    localArtworkRelinked,
    resolvedArtworkCount,
    reconciled,
    elapsedMs: Date.now() - startedAt,
  }

  emitProgress(onProgress, {
    source: 'all',
    phase: 'complete',
    current: scanners.length,
    total: scanners.length,
    message: `Scan complete. ${summary.scannedInstalledGames} installed titles detected.`,
    type: 'scan-complete',
  })

  return summary
}

async function importFile(db, filePath, onProgress, userDataPath) {
  const imported = importCatalog(filePath, onProgress)
  return await finalizeImport(db, imported, onProgress, userDataPath)
}

async function importBuffer(db, buffer, filename, onProgress, userDataPath) {
  const imported = importCatalogFromBuffer(buffer, filename, onProgress)
  return await finalizeImport(db, imported, onProgress, userDataPath)
}

async function finalizeImport(db, imported, onProgress, userDataPath) {
  const merge = await mergeRecords(db, imported.records)
  const localArtworkRelinked = userDataPath ? relinkAllLocalArtwork(db, userDataPath) : 0
  const summary = {
    type: 'import',
    filePath: imported.filePath,
    importedCatalogGames: imported.totalRows,
    sheets: imported.sheets,
    created: merge.created,
    updated: merge.updated,
    linked: merge.linked,
    multiPlatformDuplicates: merge.multiPlatformDuplicates,
    localArtworkRelinked,
  }

  emitProgress(onProgress, {
    source: 'catalog',
    phase: 'complete',
    current: imported.sheets.length,
    total: imported.sheets.length,
    message: `Import complete. ${summary.importedCatalogGames} catalog titles processed.`,
  })

  return summary
}

module.exports = { scanAll, importFile, importBuffer }