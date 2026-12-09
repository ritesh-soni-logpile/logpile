import React, { useEffect } from 'react'
import { Disc, Play, Archive, BookOpen, Image as ImageIcon, ArrowLeft, FolderOpen, Clock, HardDrive } from 'lucide-react'
import { normalizeArtworkUrl } from '../../utils/artworkUrl'
import { getRomExtensionLabel } from '../../utils/emulatorMeta'

function formatPlayTime(seconds) {
  const mins = Math.round(Number(seconds || 0) / 60)
  if (mins < 1) return 'Unplayed'
  if (mins < 60) return `${mins}m`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m ? `${h}h ${m}m` : `${h}h`
}

function formatSize(bytes) {
  const num = Number(bytes || 0)
  if (!num) return '—'
  if (num < 1024 * 1024) return `${Math.max(1, Math.round(num / 1024))} KB`
  return `${(num / (1024 * 1024)).toFixed(1)} MB`
}

export function EdenSwitchView({
  games,
  selectedIndex,
  onSelectIndex,
  onLaunch,
  onBackupSaves,
  onOpenGuide,
  onOpenDossier,
  onRefetchArtwork,
  onOpenSettings,
  onBackToHub,
  emuConfig,
  backupBusyId,
  filterQuery,
  onFilterChange,
}) {
  const selectedGame = games[selectedIndex] || games[0] || null
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled Switch Software') : ''
  const sizeBytes = selectedGame ? (selectedGame.install_size_bytes ?? selectedGame.size_bytes ?? 0) : 0
  const heroSrc = selectedGame ? normalizeArtworkUrl(selectedGame.hero_url || selectedGame.cover_url) : null

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
      if (!games.length) {
        if (e.key === 'Escape') onBackToHub?.()
        return
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        onSelectIndex((selectedIndex + 1) % games.length)
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        onSelectIndex((selectedIndex - 1 + games.length) % games.length)
      } else if (e.key === 'Enter' && selectedGame) {
        e.preventDefault()
        onLaunch?.(selectedGame)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        onBackToHub?.()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [games, selectedIndex, selectedGame, onSelectIndex, onLaunch, onBackToHub])

  return (
    <div className="emu-console-root emu-horizon-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-horizon-scrim" />
        </div>
      )}

      <div className="emu-horizon-shell">
        <header className="emu-horizon-topbar">
          <div className="emu-horizon-brand">
            <button type="button" className="emu-horizon-round-btn" onClick={onBackToHub} title="Back to Emulators">
              <ArrowLeft size={16} />
            </button>
            <div className="emu-horizon-joycon-mark" aria-hidden="true">
              <span className="jc-l" />
              <span className="jc-r" />
            </div>
            <span className="emu-horizon-title">Nintendo Switch · Eden</span>
          </div>
          <div className="emu-horizon-controls">
            <input
              type="text"
              className="emu-horizon-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Filter Switch software..."
            />
            <button type="button" className="emu-horizon-pill-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} /> Paths
            </button>
          </div>
        </header>

        {games.length === 0 ? (
          <div className="emu-horizon-empty-center">
            <Disc size={44} />
            <h2>Switch Home Menu Empty</h2>
            <p>{emuConfig?.exePath ? 'Eden detected. Map your Switch ROM folder (.nsp, .xci, .nro).' : 'Configure Eden in Settings → Emulators.'}</p>
            <button type="button" className="emu-horizon-start-btn" onClick={onOpenSettings}>Open Settings → Emulators</button>
          </div>
        ) : (
          <main className="emu-horizon-stage">
            {/* Focused Title Banner Above Square Row */}
            {selectedGame && (
              <div className="emu-horizon-focused-header">
                <span className="emu-horizon-tag">NINTENDO SWITCH · {getRomExtensionLabel(selectedGame)}</span>
                <h2 className="emu-horizon-focused-title">{title}</h2>
                <div className="emu-horizon-focused-meta">
                  <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                  <span><HardDrive size={13} /> {formatSize(sizeBytes)}</span>
                </div>
              </div>
            )}

            {/* Authentic Single Horizontal Row of Square Switch Tiles */}
            <div className="emu-horizon-tile-row">
              {games.map((g, idx) => {
                const gTitle = g.canonical_title || g.title || 'Untitled'
                const thumb = normalizeArtworkUrl(g.cover_url || g.hero_url)
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`emu-horizon-square ${idx === selectedIndex ? 'is-selected' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch?.(g)}
                  >
                    {thumb ? (
                      <img src={thumb} alt={gTitle} className="emu-horizon-square-img" />
                    ) : (
                      <div className="emu-horizon-square-fallback">
                        <Disc size={42} />
                        <span>{gTitle}</span>
                      </div>
                    )}
                    <span className="emu-horizon-square-ext">{getRomExtensionLabel(g)}</span>
                  </button>
                )
              })}
            </div>

            {/* Bottom Circular Horizon System Applets & Start Row */}
            {selectedGame && (
              <footer className="emu-horizon-applet-dock">
                <div className="emu-horizon-applets">
                  <button type="button" className="emu-horizon-circle-applet" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id} title="Backup NAND Saves">
                    <Archive size={18} />
                    <span>{backupBusyId === selectedGame.id ? 'Saving' : 'NAND'}</span>
                  </button>
                  <button type="button" className="emu-horizon-circle-applet" onClick={() => onOpenGuide?.(selectedGame)} title="Strategy Guide">
                    <BookOpen size={18} />
                    <span>Guide</span>
                  </button>
                  <button type="button" className="emu-horizon-circle-applet" onClick={() => onRefetchArtwork?.(selectedGame)} title="Refetch Artwork">
                    <ImageIcon size={18} />
                    <span>Album</span>
                  </button>
                  <button type="button" className="emu-horizon-circle-applet" onClick={() => onOpenDossier?.(selectedGame)} title="Open Dossier">
                    <Disc size={18} />
                    <span>Info</span>
                  </button>
                </div>

                <button type="button" className="emu-horizon-start-btn" onClick={() => onLaunch?.(selectedGame)}>
                  <Play size={16} fill="currentColor" /> Start Software
                </button>
              </footer>
            )}
          </main>
        )}
      </div>
    </div>
  )
}
