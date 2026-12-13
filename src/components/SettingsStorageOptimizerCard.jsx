import React, { useEffect, useState } from 'react'
import { HardDrive, Minimize2, Trash2, RefreshCw, CloudDownload } from 'lucide-react'

function fmtMb(bytes) {
  const n = Number(bytes || 0)
  if (n >= 1024 * 1024 * 1024) return `${(n / (1024 ** 3)).toFixed(2)} GB`
  return `${(n / (1024 ** 2)).toFixed(1)} MB`
}

export default function SettingsStorageOptimizerCard({ onAfterChange }) {
  const api = window.api
  const [footprint, setFootprint] = useState(null)
  const [preset, setPreset] = useState('2k')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(null)
  const [notice, setNotice] = useState('')

  // Optional Library Sync (Tier 1: SteamID64 + GOG local cache)
  const [steamId, setSteamId] = useState('')
  const [steamApiKey, setSteamApiKey] = useState('')
  const [syncBusy, setSyncBusy] = useState(false)
  const [syncNotice, setSyncNotice] = useState('')

  const loadFootprint = async () => {
    try {
      const res = await api?.storageOptimizer?.getFootprint?.()
      if (res) {
        setFootprint(res.footprint)
        setPreset(res.preset || '2k')
      }
    } catch {}
  }

  useEffect(() => {
    loadFootprint()
    const unsub = api?.storageOptimizer?.onProgress?.((p) => setProgress(p))
    return () => unsub?.()
  }, [])

  const handleCompressArtwork = async () => {
    setBusy(true)
    setNotice('')
    setProgress(null)
    try {
      const res = await api?.storageOptimizer?.compressArtwork?.(preset)
      await loadFootprint()
      onAfterChange?.()
      setNotice(
        `Done: Compressed ${res?.filesCompressed || 0} images, removed ${res?.duplicatesRemoved || 0} duplicates, saved ${fmtMb(res?.bytesSaved || 0)}.`
      )
    } catch (err) {
      setNotice(err?.message || 'Artwork compression failed.')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const handlePruneBackups = async () => {
    setBusy(true)
    setNotice('')
    try {
      const res = await api?.storageOptimizer?.pruneBackups?.()
      await loadFootprint()
      onAfterChange?.()
      setNotice(`Pruned ${res?.removedFiles || 0} old DB files & ${res?.removedDirs || 0} legacy cache folders (saved ${fmtMb(res?.bytesSaved || 0)}).`)
    } catch (err) {
      setNotice(err?.message || 'Prune failed.')
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteTarget = async (key, label) => {
    setBusy(true)
    setNotice('')
    try {
      const res = await api?.storageOptimizer?.deleteTarget?.(key)
      await loadFootprint()
      setNotice(`Removed ${label}: freed ${fmtMb(res?.bytesFreed || 0)}.`)
    } catch (err) {
      setNotice(err?.message || 'Delete failed.')
    } finally {
      setBusy(false)
    }
  }

  const handleSyncSteam = async () => {
    setSyncBusy(true)
    setSyncNotice('')
    try {
      const res = await api?.storeSync?.syncSteamOwned?.({ steamId, apiKey: steamApiKey })
      setSyncNotice(`Synced ${res?.fetchedCount || 0} owned Steam titles (${res?.created || 0} new, ${res?.updated || 0} updated).`)
      onAfterChange?.()
    } catch (err) {
      setSyncNotice(err?.message || 'Steam sync failed.')
    } finally {
      setSyncBusy(false)
    }
  }

  const handleSyncGog = async () => {
    setSyncBusy(true)
    setSyncNotice('')
    try {
      const res = await api?.storeSync?.syncGogOwned?.()
      setSyncNotice(`Synced ${res?.fetchedCount || 0} owned GOG titles (${res?.created || 0} new, ${res?.updated || 0} updated).`)
      onAfterChange?.()
    } catch (err) {
      setSyncNotice(err?.message || 'GOG sync failed.')
    } finally {
      setSyncBusy(false)
    }
  }

  return (
    <>
      <div className="settings-card">
        <div className="settings-card-header">
          <div>
            <strong className="settings-card-title">App Data Footprint &amp; Artwork Compressor</strong>
            <small className="settings-card-subtitle">
              Keep crisp 2K/4K artwork without multi-gigabyte PNGs, duplicate formats, or bloated backup folders
            </small>
          </div>
          <span className="settings-card-badge">
            <HardDrive size={12} style={{ marginRight: 4 }} />
            {footprint ? fmtMb(footprint.totalTrackedBytes) : '—'}
          </span>
        </div>

        {footprint && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px', marginBottom: '14px', fontSize: '12px' }}>
            <div style={{ padding: '8px 10px', borderRadius: 6, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)' }}>
              <div style={{ opacity: 0.7 }}>Artwork Cache</div>
              <strong>{fmtMb(footprint.artwork_database?.bytes)} ({footprint.artwork_database?.files || 0})</strong>
            </div>
            <div style={{ padding: '8px 10px', borderRadius: 6, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)' }}>
              <div style={{ opacity: 0.7 }}>DB Backups</div>
              <strong>{fmtMb(footprint.backups?.bytes)} ({footprint.backups?.files || 0})</strong>
            </div>
            <div style={{ padding: '8px 10px', borderRadius: 6, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)' }}>
              <div style={{ opacity: 0.7 }}>Captures</div>
              <strong>{fmtMb(footprint.captures?.bytes)} ({footprint.captures?.files || 0})</strong>
            </div>
            <div style={{ padding: '8px 10px', borderRadius: 6, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)' }}>
              <div style={{ opacity: 0.7 }}>Local GGUF Models</div>
              <strong>{fmtMb(footprint.models?.bytes)}</strong>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div>
            <label className="settings-label">Target Artwork Quality Preset (Used for New Downloads &amp; Compressor)</label>
            <select
              className="settings-input"
              value={preset}
              onChange={(e) => {
                setPreset(e.target.value)
                api?.storageOptimizer?.setPreset?.(e.target.value)
              }}
              style={{ width: '100%' }}
            >
              <option value="1080p">1080p Space Saver (1920x1080 heroes, 480x720 covers)</option>
              <option value="2k">2K Balanced — Recommended (2560x1440 heroes, 600x900 covers)</option>
              <option value="4k">4K Sharp (3840x2160 heroes, 750x1125 covers)</option>
            </select>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="primary-button small-button" disabled={busy} onClick={handleCompressArtwork}>
              <Minimize2 size={13} />
              <span>{busy ? 'Optimizing...' : 'Compress Artwork Cache'}</span>
            </button>
            <button type="button" className="outline-button small-button" disabled={busy} onClick={handlePruneBackups}>
              <RefreshCw size={13} />
              <span>Prune Old Backups (Keep 10)</span>
            </button>
            {footprint?.artworkBackupZipBytes > 0 && (
              <button type="button" className="outline-button small-button" disabled={busy} onClick={() => handleDeleteTarget('artwork_backup_zip', 'logpile_Artwork_Backup.zip')}>
                <Trash2 size={13} />
                <span>Delete Artwork ZIP ({fmtMb(footprint.artworkBackupZipBytes)})</span>
              </button>
            )}
          </div>

          {progress && (
            <small style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
              Optimizing {progress.current}/{progress.total}: {progress.file}
            </small>
          )}
          {notice && <small style={{ color: 'var(--accent)', fontSize: '12px' }}>{notice}</small>}
        </div>
      </div>

      <div className="settings-card">
        <div className="settings-card-header">
          <div>
            <strong className="settings-card-title">Optional Owned-Library Sync (Uninstalled Games)</strong>
            <small className="settings-card-subtitle">
              Sync owned uninstalled games without storing passwords (Steam public profile or local GOG cache)
            </small>
          </div>
          <span className="settings-card-badge">Opt-In</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <input
              className="settings-input"
              type="text"
              value={steamId}
              onChange={(e) => setSteamId(e.target.value)}
              placeholder="17-digit SteamID64 (Public Profile)"
            />
            <input
              className="settings-input"
              type="password"
              value={steamApiKey}
              onChange={(e) => setSteamApiKey(e.target.value)}
              placeholder="Steam Web API Key"
            />
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="outline-button small-button" disabled={syncBusy} onClick={handleSyncSteam}>
              <CloudDownload size={13} />
              <span>Sync Steam Owned Games</span>
            </button>
            <button type="button" className="outline-button small-button" disabled={syncBusy} onClick={handleSyncGog}>
              <CloudDownload size={13} />
              <span>Sync GOG Galaxy Local Cache</span>
            </button>
          </div>
          {syncNotice && <small style={{ color: 'var(--accent)', fontSize: '12px' }}>{syncNotice}</small>}
        </div>
      </div>
    </>
  )
}
