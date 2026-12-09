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

export function XemuXboxView({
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
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled Xbox Disc') : ''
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
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault()
        onSelectIndex((selectedIndex + 1) % games.length)
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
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
    <div className="emu-console-root emu-ogxbox-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-ogxbox-scrim" />
        </div>
      )}

      {/* Pulsing 2001 Xbox Green Orb & Orbital Rings */}
      <div className="emu-ogxbox-orb-backdrop" aria-hidden="true">
        <span className="emu-ogxbox-orb-core" />
        <span className="emu-ogxbox-orb-ring r1" />
        <span className="emu-ogxbox-orb-ring r2" />
      </div>

      <div className="emu-ogxbox-shell">
        <header className="emu-ogxbox-header">
          <div className="emu-ogxbox-brand">
            <button type="button" className="emu-ogxbox-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} /> Emulators
            </button>
            <div>
              <span className="emu-ogxbox-kicker">ORIGINAL XBOX · 2001 DASHBOARD</span>
              <h1 className="emu-ogxbox-heading">xemu Green Orb</h1>
            </div>
          </div>
          <div className="emu-ogxbox-controls">
            <input
              type="text"
              className="emu-ogxbox-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Filter Xbox discs..."
            />
            <button type="button" className="emu-ogxbox-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} /> Paths
            </button>
          </div>
        </header>

        {games.length === 0 ? (
          <div className="emu-ogxbox-empty-center">
            <Disc size={44} />
            <h2>Insert Original Xbox Disc</h2>
            <p>{emuConfig?.exePath ? 'xemu detected. Map your Original Xbox ISOs (.iso, .xiso).' : 'Configure xemu in Settings → Emulators.'}</p>
            <button type="button" className="emu-ogxbox-play-btn" onClick={onOpenSettings}>Open Settings → Emulators</button>
          </div>
        ) : (
          <div className="emu-ogxbox-blades-layout">
            {/* Curved Angled Green Menu Stack */}
            <div className="emu-ogxbox-curved-stack">
              {games.map((g, idx) => {
                const gTitle = g.canonical_title || g.title || 'Untitled'
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`emu-ogxbox-blade-pill ${idx === selectedIndex ? 'is-selected' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch?.(g)}
                  >
                    <span className="emu-ogxbox-blade-name">{gTitle}</span>
                    <span className="emu-ogxbox-blade-ext">{getRomExtensionLabel(g)}</span>
                  </button>
                )
              })}
            </div>

            {selectedGame && (
              <section className="emu-ogxbox-jewel-panel">
                <div className="emu-ogxbox-jewel-cover">
                  {coverSrc ? <img src={coverSrc} alt={title} /> : <Disc size={46} />}
                </div>
                <span className="emu-ogxbox-tag">XDVDFS · {getRomExtensionLabel(selectedGame)}</span>
                <h2 className="emu-ogxbox-title">{title}</h2>
                <div className="emu-ogxbox-meta">
                  <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                  <span><HardDrive size={13} /> {formatSize(sizeBytes)}</span>
                </div>
                <div className="emu-ogxbox-actions">
                  <button type="button" className="emu-ogxbox-play-btn" onClick={() => onLaunch?.(selectedGame)}>
                    <Play size={15} fill="currentColor" /> Boot Xbox Disc
                  </button>
                  <button type="button" className="emu-ogxbox-btn" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                    <Archive size={13} /> {backupBusyId === selectedGame.id ? 'Backing up...' : 'HDD Backup'}
                  </button>
                  <button type="button" className="emu-ogxbox-btn" onClick={() => onOpenGuide?.(selectedGame)}><BookOpen size={13} /> Guide</button>
                  <button type="button" className="emu-ogxbox-btn" onClick={() => onRefetchArtwork?.(selectedGame)}><ImageIcon size={13} /> Art</button>
                  <button type="button" className="emu-ogxbox-btn" onClick={() => onOpenDossier?.(selectedGame)}>Dossier</button>
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
