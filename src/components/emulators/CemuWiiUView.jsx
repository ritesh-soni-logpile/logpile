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

export function CemuWiiUView({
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
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled Wii U Title') : ''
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
    <div className="emu-console-root emu-wiiu-plaza-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-wiiu-scrim" />
        </div>
      )}

      <div className="emu-wiiu-shell">
        <header className="emu-wiiu-topbar">
          <div className="emu-wiiu-brand">
            <button type="button" className="emu-wiiu-pill-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} /> Emulators
            </button>
            <div>
              <span className="emu-wiiu-kicker">WII U · WARAWARA PLAZA &amp; GAMEPAD</span>
              <h1 className="emu-wiiu-heading">Cemu Channels</h1>
            </div>
          </div>
          <div className="emu-wiiu-controls">
            <input
              type="text"
              className="emu-wiiu-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Filter Wii U titles..."
            />
            <button type="button" className="emu-wiiu-pill-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} /> Paths
            </button>
          </div>
        </header>

        {games.length === 0 ? (
          <div className="emu-wiiu-empty-center">
            <Disc size={44} />
            <h2>Wii U Menu Empty</h2>
            <p>{emuConfig?.exePath ? 'Cemu detected. Map your Wii U ROM folder (.wua, .wux, .rpx).' : 'Configure Cemu in Settings → Emulators.'}</p>
            <button type="button" className="emu-wiiu-start-btn" onClick={onOpenSettings}>Open Settings → Emulators</button>
          </div>
        ) : (
          <div className="emu-wiiu-plaza-stage">
            <div className="emu-wiiu-tile-grid">
              {games.map((g, idx) => {
                const gTitle = g.canonical_title || g.title || 'Untitled'
                const thumb = normalizeArtworkUrl(g.hero_url || g.cover_url)
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`emu-wiiu-channel-tile ${idx === selectedIndex ? 'is-selected' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch?.(g)}
                  >
                    <div className="emu-wiiu-tile-screen">
                      {thumb ? <img src={thumb} alt={gTitle} /> : <Disc size={30} />}
                    </div>
                    <div className="emu-wiiu-tile-caption">
                      <span className="emu-wiiu-tile-title">{gTitle}</span>
                      <span className="emu-wiiu-tile-ext">{getRomExtensionLabel(g)}</span>
                    </div>
                  </button>
                )
              })}
            </div>

            {selectedGame && (
              <footer className="emu-wiiu-gamepad-dock">
                <div className="emu-wiiu-dock-meta">
                  <span className="emu-wiiu-dock-tag">WII U · {getRomExtensionLabel(selectedGame)}</span>
                  <h2 className="emu-wiiu-dock-title">{title}</h2>
                  <div className="emu-wiiu-dock-stats">
                    <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                    <span><HardDrive size={13} /> {formatSize(sizeBytes)}</span>
                  </div>
                </div>
                <div className="emu-wiiu-dock-actions">
                  <button type="button" className="emu-wiiu-start-btn" onClick={() => onLaunch?.(selectedGame)}>
                    <Play size={15} fill="currentColor" /> Start Software
                  </button>
                  <button type="button" className="emu-wiiu-pill-btn" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                    <Archive size={13} /> {backupBusyId === selectedGame.id ? 'Backing up...' : 'Backup mlc01'}
                  </button>
                  <button type="button" className="emu-wiiu-pill-btn" onClick={() => onOpenGuide?.(selectedGame)}>
                    <BookOpen size={13} /> Guide
                  </button>
                  <button type="button" className="emu-wiiu-pill-btn" onClick={() => onRefetchArtwork?.(selectedGame)}>
                    <ImageIcon size={13} /> Art
                  </button>
                  <button type="button" className="emu-wiiu-pill-btn" onClick={() => onOpenDossier?.(selectedGame)}>
                    Dossier
                  </button>
                </div>
              </footer>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
