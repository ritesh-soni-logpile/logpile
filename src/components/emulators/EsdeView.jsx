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

export function EsdeView({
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
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled ES-DE Entry') : ''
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
    <div className="emu-console-root emu-esde-bridge-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-esde-scrim" />
        </div>
      )}

      <div className="emu-esde-shell">
        <header className="emu-esde-marquee-bar">
          <div className="emu-esde-brand">
            <button type="button" className="emu-esde-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} /> Emulators
            </button>
            <span className="emu-esde-system-pill">ES-DE FRONTEND BRIDGE</span>
          </div>
          <div className="emu-esde-controls">
            <input
              type="text"
              className="emu-esde-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Filter gamelist..."
            />
            <button type="button" className="emu-esde-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} /> Paths
            </button>
          </div>
        </header>

        {games.length === 0 ? (
          <div className="emu-esde-empty-center">
            <Disc size={44} />
            <h2>No ES-DE Gamelist Entries</h2>
            <p>{emuConfig?.exePath ? 'ES-DE detected. Map your ES-DE folder (gamelist.xml) in Settings → Emulators.' : 'Configure ES-DE in Settings → Emulators.'}</p>
            <button type="button" className="emu-esde-launch-btn" onClick={onOpenSettings}>Open Settings → Emulators</button>
          </div>
        ) : (
          <main className="emu-esde-marquee-stage">
            {selectedGame && (
              <section className="emu-esde-hero-panel">
                <div className="emu-esde-boxart">
                  {coverSrc ? <img src={coverSrc} alt={title} /> : <Disc size={48} />}
                </div>
                <div className="emu-esde-hero-details">
                  <span className="emu-esde-kicker">EMULATIONSTATION DESKTOP · {getRomExtensionLabel(selectedGame)}</span>
                  <h2 className="emu-esde-title">{title}</h2>
                  <div className="emu-esde-meta">
                    <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                    <span><HardDrive size={13} /> {formatSize(sizeBytes)}</span>
                  </div>
                  <div className="emu-esde-actions">
                    <button type="button" className="emu-esde-launch-btn" onClick={() => onLaunch?.(selectedGame)}>
                      <Play size={15} fill="currentColor" /> Launch ES-DE
                    </button>
                    <button type="button" className="emu-esde-btn" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                      <Archive size={13} /> {backupBusyId === selectedGame.id ? 'Backing up...' : 'Backup Gamelists'}
                    </button>
                    <button type="button" className="emu-esde-btn" onClick={() => onOpenGuide?.(selectedGame)}><BookOpen size={13} /> Guide</button>
                    <button type="button" className="emu-esde-btn" onClick={() => onRefetchArtwork?.(selectedGame)}><ImageIcon size={13} /> Media</button>
                    <button type="button" className="emu-esde-btn" onClick={() => onOpenDossier?.(selectedGame)}>Dossier</button>
                  </div>
                </div>
              </section>
            )}

            <div className="emu-esde-bottom-strip">
              {games.map((g, idx) => {
                const gTitle = g.canonical_title || g.title || 'Untitled'
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`emu-esde-strip-pill ${idx === selectedIndex ? 'is-selected' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch?.(g)}
                  >
                    <span>{gTitle}</span>
                    <span className="emu-esde-strip-ext">{getRomExtensionLabel(g)}</span>
                  </button>
                )
              })}
            </div>
          </main>
        )}
      </div>
    </div>
  )
}
