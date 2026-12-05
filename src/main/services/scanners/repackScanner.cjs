const path = require('node:path')
const { warmUninstallRegistryCache, fileExistsAsync, getDriveLetter, emitProgress, cleanExePath, resolveGameExecutableAsync, directorySizeAsync, mapWithConcurrency } = require('./scannerUtils.cjs')

async function scanRepacks(onProgress) {
  emitProgress(onProgress, { source: 'repack', phase: 'scanning', current: 0, total: 1, message: 'Scanning for standalone game installations...' })
  
  const entries = await warmUninstallRegistryCache()
  const candidates = []

  for (const item of entries) {
    const displayName = item.DisplayName || ''
    const publisher = item.Publisher || ''
    const installLocation = item.InstallLocation || ''

    if (!displayName) continue

    const nameLower = displayName.toLowerCase()
    const pathLower = installLocation.toLowerCase()
    const pubLower = publisher.toLowerCase()
    const keyLower = String(item.key || '').toLowerCase()
    const uninstLower = String(item.UninstallString || '').toLowerCase()

    const isExcludedAppPath =
      pathLower.includes('\\program files\\') ||
      pathLower.includes('\\program files (x86)\\') ||
      pathLower.includes('\\appdata\\') ||
      pathLower.includes('\\emulators\\') ||
      pathLower.includes('\\windows\\')

    const isStandaloneInstaller =
      !isExcludedAppPath && (
        keyLower.endsWith('_is1') ||
        uninstLower.includes('unins000.exe') ||
        (!publisher && pathLower.includes('games\\'))
      )

    const isSystemOrStore =
      pubLower.includes('microsoft') ||
      pubLower.includes('nvidia') ||
      pubLower.includes('gog.com') ||
      pubLower.includes('valve') ||
      pubLower.includes('epic games') ||
      pubLower.includes('electronic arts') ||
      pubLower.includes('ubisoft') ||
      pubLower.includes('corporate introvert gamer') ||
      pathLower.includes('steamapps') ||
      nameLower.includes('driver') ||
      nameLower.includes('visual studio') ||
      nameLower.includes('logpile')

    if (isStandaloneInstaller && !isSystemOrStore) {
      candidates.push(item)
    }
  }

  const records = await mapWithConcurrency(candidates, 4, async (item) => {
    const displayName = item.DisplayName || ''
    const publisher = item.Publisher || ''
    const installLocation = item.InstallLocation || ''
    const displayIcon = item.DisplayIcon || ''

    const cleanTitle = displayName
      .replace(/\[.*?\]/gi, '')
      .replace(/\(.*?\)/gi, '')
      .replace(/v\d+(\.\d+)+/gi, '')
      .trim()

    const folderPath = installLocation || (displayIcon ? path.dirname(displayIcon.replace(/,\d+$/, '')) : null)
    const normalizedPath = folderPath ? path.normalize(folderPath) : null
    const isOnline = normalizedPath ? await fileExistsAsync(normalizedPath) : false
    const rawIconExe = cleanExePath(displayIcon)
    const iconIsValidGameExe = Boolean(rawIconExe) && !/(?:unins|setup|redist)/i.test(path.basename(rawIconExe)) && await fileExistsAsync(rawIconExe)
    const resolvedExe = iconIsValidGameExe
      ? rawIconExe
      : (isOnline ? await resolveGameExecutableAsync(normalizedPath, cleanTitle || displayName.trim(), { maxDepth: 3 }) : null)

    return {
      canonicalTitle: cleanTitle || displayName.trim(),
      normalizedTitle: cleanTitle || displayName.trim(),
      description: null,
      developer: null,
      publisher: publisher.trim() || 'Standalone',
      releaseDate: null,
      coverUrl: null,
      heroUrl: null,
      isInstalled: Boolean(isOnline),
      driveLetter: getDriveLetter(normalizedPath),
      installPath: normalizedPath,
      installSizeBytes: isOnline ? await directorySizeAsync(normalizedPath) : 0,
      playTimeSeconds: 0,
      lastPlayed: null,
      platform: 'repack',
      platformGameId: item.key.split('\\').pop(),
      platformLaunchId: item.key.split('\\').pop(),
      idSource: 'repack-registry:uninstall-key',
      launchUri: null,
      installUri: null,
      executable: resolvedExe,
      source: 'local-scan',
      driveStatus: isOnline ? 'online' : 'offline',
    }
  })

  emitProgress(onProgress, { source: 'repack', phase: 'complete', current: 1, total: 1, message: `Found ${records.length} standalone installations.` })
  return { source: 'repack', records }
}

module.exports = { scanRepacks }