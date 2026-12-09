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
  backupBusyId,
  filterQuery,
  onFilterChange,
}) {
  const selectedGame = games[selectedIndex] || games[0] || null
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
        onLaunch(selectedGame)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        onBackToHub?.()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [games, selectedIndex, selectedGame, onSelectIndex, onLaunch, onBackToHub])

  return (
    <div className="emu-console-root emu-esde-root">
      <div className="emu-hero-backdrop">
        {heroSrc && <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />}
        <div className="emu-esde-vignette" />
      </div>

      <header className="emu-esde-topbar">
        <div className="emu-esde-brand">
          <button type="button" className="emu-esde-btn" onClick={onBackToHub}>
            <ArrowLeft size={16} /> Emulators
          </button>
          <span className="emu-esde-badge">ES-DE · EMULATIONSTATION BRIDGE</span>
        </div>
        <div className="emu-esde-controls">
          <input
            type="text"
            className="emu-esde-search"
            value={filterQuery}
            onChange={(e) => onFilterChange(e.target.value)}
            placeholder="Filter ES-DE entries..."
          />
          <button type="button" className="emu-esde-btn" onClick={onOpenSettings}>
            <FolderOpen size={14} /> Paths
          </button>
        </div>
      </header>

      <div className="emu-esde-body">
        <aside className="emu-esde-list">
          <div className="emu-esde-list-head">
            <span>ES-DE GAMELISTS</span>
            <span>{games.length}</span>
          </div>
          <div className="emu-esde-list-scroll">
            {games.length === 0 ? (
              <div className="emu-esde-empty">
                <p>No ES-DE gamelist entries found.</p>
                <button type="button" className="emu-esde-btn" onClick={onOpenSettings}>Map ES-DE Folder</button>
              </div>
            ) : (
              games.map((g, idx) => (
                <button
                  key={g.id}
                  type="button"
                  className={`emu-esde-item ${idx === selectedIndex ? 'is-active' : ''}`}
                  onClick={() => onSelectIndex(idx)}
                  onDoubleClick={() => onLaunch(g)}
                >
                  <span className="emu-esde-item-title">{g.title}</span>
                  <span className="emu-esde-item-ext">{getRomExtensionLabel(g)}</span>
                </button>
              ))
            )}
          </div>
        </aside>

        <main className="emu-esde-stage">
          {selectedGame ? (
            <div className="emu-esde-card">
              <div className="emu-esde-cover-wrap">
                {coverSrc ? (
                  <img src={coverSrc} alt={selectedGame.title} className="emu-esde-cover" />
                ) : (
                  <div className="emu-esde-cover-fallback">
                    <Disc size={44} />
                    <span>{getRomExtensionLabel(selectedGame)}</span>
                  </div>
                )}
              </div>
              <div className="emu-esde-info">
                <span className="emu-esde-kicker">ES-DE FRONTEND · {getRomExtensionLabel(selectedGame)}</span>
                <h1 className="emu-esde-title">{selectedGame.title}</h1>
                <div className="emu-esde-meta">
                  <span><Clock size={14} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                  <span><HardDrive size={14} /> {formatSize(selectedGame.size_bytes)}</span>
                </div>
                <div className="emu-esde-actions">
                  <button type="button" className="emu-esde-play" onClick={() => onLaunch(selectedGame)}>
                    <Play size={16} fill="currentColor" /> Launch ES-DE
                  </button>
                  <button type="button" className="emu-esde-btn" onClick={() => onBackupSaves(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                    <Archive size={14} /> {backupBusyId === selectedGame.id ? 'Backing up...' : 'Backup Gamelists'}
                  </button>
                  <button type="button" className="emu-esde-btn" onClick={() => onOpenGuide(selectedGame)}>
                    <BookOpen size={14} /> Guide
                  </button>
                  <button type="button" className="emu-esde-btn" onClick={() => onRefetchArtwork(selectedGame)}>
                    <ImageIcon size={14} /> Art
                  </button>
                  <button type="button" className="emu-esde-btn" onClick={() => onOpenDossier(selectedGame)}>
                    Dossier
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="emu-esde-empty-stage">Select an ES-DE entry to launch.</div>
          )}
        </main>
      </div>
    </div>
  )
}
