const path = require('node:path')
const fs = require('node:fs')

function getAppDriveRoot() {
  try {
    return path.parse(process.execPath).root || 'C:\\'
  } catch {
    return 'C:\\'
  }
}

function toPortablePath(targetPath) {
  if (!targetPath || typeof targetPath !== 'string') return targetPath
  const appRoot = getAppDriveRoot()
  const parsed = path.parse(targetPath)
  if (parsed.root && parsed.root.toLowerCase() === appRoot.toLowerCase()) {
    return `{{PORTABLE_ROOT}}${targetPath.slice(parsed.root.length)}`
  }
  return targetPath
}

function resolvePortablePath(storedPath) {
  if (!storedPath || typeof storedPath !== 'string') return storedPath
  const appRoot = getAppDriveRoot()

  if (storedPath.startsWith('{{PORTABLE_ROOT}}')) {
    const rel = storedPath.slice('{{PORTABLE_ROOT}}'.length).replace(/^[/\\]+/, '')
    return path.join(appRoot, rel)
  }

  if (path.isAbsolute(storedPath) && !fs.existsSync(storedPath)) {
    const parsed = path.parse(storedPath)
    if (parsed.root && parsed.root.toLowerCase() !== appRoot.toLowerCase()) {
      const candidate = path.join(appRoot, storedPath.slice(parsed.root.length))
      if (fs.existsSync(candidate)) {
        return candidate
      }
    }
  }

  return storedPath
}

function defaultCanWriteDirectory(dirPath) {
  if (!dirPath || typeof dirPath !== 'string') return false
  try {
    fs.mkdirSync(dirPath, { recursive: true })
    const probe = path.join(dirPath, `.write_probe_${process.pid}_${Date.now()}`)
    fs.writeFileSync(probe, 'ok')
    fs.unlinkSync(probe)
    return true
  } catch {
    return false
  }
}

function isReadOnlyLinuxSystemExe(exePath) {
  if (!exePath || typeof exePath !== 'string') return false
  return /^\/(?:tmp\/\.mount_|opt\/|usr\/|snap\/|var\/lib\/flatpak\/)/.test(exePath)
}

/**
 * Resolves a writable app data directory while preserving portable USB/folder storage
 * whenever possible and falling back cleanly when running from read-only mounts
 * (Linux AppImage SquashFS, Firejail --read-only, .deb /opt/, etc.).
 */
function resolveWritableAppDataDir({
  isPackaged = false,
  platform = process.platform,
  exePath = process.execPath,
  appImagePath = process.env.APPIMAGE || '',
  devRoot = path.join(__dirname, '..'),
  xdgDataHome = process.env.XDG_DATA_HOME || '',
  homeDir = '',
  appDataPath = '',
  tmpDir = '',
  canWriteDir = defaultCanWriteDirectory,
} = {}) {
  if (!isPackaged) {
    return path.join(devRoot, 'logpile_data')
  }

  const candidates = []
  if (appImagePath) {
    candidates.push(path.join(path.dirname(appImagePath), 'logpile_data'))
  } else if (!(platform === 'linux' && isReadOnlyLinuxSystemExe(exePath))) {
    candidates.push(path.join(path.dirname(exePath), 'logpile_data'))
  }

  if (platform === 'linux') {
    const xdgBase = xdgDataHome || (homeDir ? path.join(homeDir, '.local', 'share') : '')
    if (xdgBase) candidates.push(path.join(xdgBase, 'Logpile'))
  } else if (appDataPath) {
    candidates.push(path.join(appDataPath, 'Logpile'))
  }

  if (tmpDir) {
    candidates.push(path.join(tmpDir, 'logpile_data'))
  }

  for (const candidate of candidates) {
    if (canWriteDir(candidate)) return candidate
  }

  return candidates[0] || path.join(devRoot, 'logpile_data')
}

module.exports = {
  getAppDriveRoot,
  toPortablePath,
  resolvePortablePath,
  isReadOnlyLinuxSystemExe,
  resolveWritableAppDataDir,
}
