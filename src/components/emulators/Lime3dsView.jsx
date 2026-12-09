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

export function Lime3dsView({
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
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled 3DS Title') : ''
  const sizeBytes = selectedGame ? (selectedGame.install_size_bytes ?? selectedGame.size_bytes ?? 0) : 0
  const heroSrc = selectedGame ? normalizeArtworkUrl(selectedGame.hero_url || selectedGame.cover_url) : null
  const coverSrc = selectedGame ? normalizeArtworkUrl(selectedGame.cover_url || selectedGame.hero_url) : null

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
    <div className="emu-console-root emu-3ds-home-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-3ds-scrim" />
        </div>
      )}

      <div className="emu-3ds-shell">
        <header className="emu-3ds-status-strip">
          <div className="emu-3ds-brand">
            <button type="button" className="emu-3ds-pill-btn" onClick={onBackToHub}>
              <ArrowLeft size={14} /> Emulators
            </button>
            <span className="emu-3ds-streetpass-dot" />
            <span className="emu-3ds-kicker">NINTENDO 3DS HOME MENU · LIME 3DS</span>
          </div>
          <div className="emu-3ds-header-actions">
            <input
              type="text"
              className="emu-3ds-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Search Home Menu..."
            />
            <button type="button" className="emu-3ds-pill-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} /> Paths
            </button>
          </div>
        </header>

        {games.length === 0 ? (
          <div className="emu-3ds-empty-center">
            <Disc size={44} />
            <h2>3DS Home Menu Empty</h2>
            <p>{emuConfig?.exePath ? 'Lime 3DS detected. Map your 3DS ROM folder (.3ds, .cci, .cia, .cxi).' : 'Configure Lime 3DS in Settings → Emulators.'}</p>
            <button type="button" className="emu-3ds-open-btn" onClick={onOpenSettings}>Open Settings → Emulators</button>
          </div>
        ) : (
          <div className="emu-3ds-dual-screens">
            {/* Top Wide 3D Banner Display */}
            {selectedGame && (
              <section className="emu-3ds-top-banner">
                <div className="emu-3ds-3d-badge">3D</div>
                <div className="emu-3ds-banner-art">
                  {coverSrc ? <img src={coverSrc} alt={title} /> : <Disc size={42} />}
                </div>
                <div className="emu-3ds-banner-info">
                  <span className="emu-3ds-soft-tag">NINTENDO 3DS SOFTWARE · {getRomExtensionLabel(selectedGame)}</span>
                  <h2 className="emu-3ds-banner-title">{title}</h2>
                  <div className="emu-3ds-banner-meta">
                    <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                    <span><HardDrive size={13} /> {formatSize(sizeBytes)}</span>
                  </div>
                  <div className="emu-3ds-banner-actions">
                    <button type="button" className="emu-3ds-open-btn" onClick={() => onLaunch?.(selectedGame)}>
                      <Play size={15} fill="currentColor" /> Open
                    </button>
                    <button type="button" className="emu-3ds-pill-btn" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                      <Archive size={13} /> {backupBusyId === selectedGame.id ? 'Backing up...' : 'SDMC Backup'}
                    </button>
                    <button type="button" className="emu-3ds-pill-btn" onClick={() => onOpenGuide?.(selectedGame)}>
                      <BookOpen size={13} /> Manual
                    </button>
                    <button type="button" className="emu-3ds-pill-btn" onClick={() => onRefetchArtwork?.(selectedGame)}>
                      <ImageIcon size={13} /> Art
                    </button>
                    <button type="button" className="emu-3ds-pill-btn" onClick={() => onOpenDossier?.(selectedGame)}>
                      Dossier
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* Bottom Touch Icon Grid */}
            <section className="emu-3ds-touch-grid">
              {games.map((g, idx) => {
                const gTitle = g.canonical_title || g.title || 'Untitled'
                const thumb = normalizeArtworkUrl(g.cover_url || g.hero_url)
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`emu-3ds-app-tile ${idx === selectedIndex ? 'is-selected' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch?.(g)}
                  >
                    <div className="emu-3ds-app-icon">
                      {thumb ? <img src={thumb} alt={gTitle} /> : <Disc size={24} />}
                    </div>
                    <span className="emu-3ds-app-name">{gTitle}</span>
                  </button>
                )
              })}
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
