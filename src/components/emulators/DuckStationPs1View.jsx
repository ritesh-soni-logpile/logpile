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

export function DuckStationPs1View({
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
    <div className="emu-console-root emu-ps1-root">
      <div className="emu-hero-backdrop">
        {heroSrc && <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />}
        <div className="emu-ps1-vignette" />
      </div>

      <header className="emu-ps1-topbar">
        <div className="emu-ps1-brand">
          <button type="button" className="emu-ps1-btn" onClick={onBackToHub}>
            <ArrowLeft size={16} /> Emulators
          </button>
          <span className="emu-ps1-badge">DUCKSTATION · PLAYSTATION 1</span>
        </div>
        <div className="emu-ps1-controls">
          <input
            type="text"
            className="emu-ps1-search"
            value={filterQuery}
            onChange={(e) => onFilterChange(e.target.value)}
            placeholder="Filter PS1 discs..."
          />
          <button type="button" className="emu-ps1-btn" onClick={onOpenSettings}>
            <FolderOpen size={14} /> Paths
          </button>
        </div>
      </header>

      <div className="emu-ps1-body">
        <aside className="emu-ps1-list">
          <div className="emu-ps1-list-head">
            <span>PS1 DISCS</span>
            <span>{games.length}</span>
          </div>
          <div className="emu-ps1-list-scroll">
            {games.length === 0 ? (
              <div className="emu-ps1-empty">
                <p>No PS1 discs found.</p>
                <button type="button" className="emu-ps1-btn" onClick={onOpenSettings}>Map PS1 Folder</button>
              </div>
            ) : (
              games.map((g, idx) => (
                <button
                  key={g.id}
                  type="button"
                  className={`emu-ps1-item ${idx === selectedIndex ? 'is-active' : ''}`}
                  onClick={() => onSelectIndex(idx)}
                  onDoubleClick={() => onLaunch(g)}
                >
                  <span className="emu-ps1-item-title">{g.title}</span>
                  <span className="emu-ps1-item-ext">{getRomExtensionLabel(g)}</span>
                </button>
              ))
            )}
          </div>
        </aside>

        <main className="emu-ps1-stage">
          {selectedGame ? (
            <div className="emu-ps1-card">
              <div className="emu-ps1-cover-wrap">
                {coverSrc ? (
                  <img src={coverSrc} alt={selectedGame.title} className="emu-ps1-cover" />
                ) : (
                  <div className="emu-ps1-cover-fallback">
                    <Disc size={44} />
                    <span>{getRomExtensionLabel(selectedGame)}</span>
                  </div>
                )}
              </div>
              <div className="emu-ps1-info">
                <span className="emu-ps1-kicker">PLAYSTATION 1 · {getRomExtensionLabel(selectedGame)}</span>
                <h1 className="emu-ps1-title">{selectedGame.title}</h1>
                <div className="emu-ps1-meta">
                  <span><Clock size={14} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                  <span><HardDrive size={14} /> {formatSize(selectedGame.size_bytes)}</span>
                </div>
                <div className="emu-ps1-actions">
                  <button type="button" className="emu-ps1-play" onClick={() => onLaunch(selectedGame)}>
                    <Play size={16} fill="currentColor" /> Boot Disc
                  </button>
                  <button type="button" className="emu-ps1-btn" onClick={() => onBackupSaves(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                    <Archive size={14} /> {backupBusyId === selectedGame.id ? 'Backing up...' : 'Backup MemCards'}
                  </button>
                  <button type="button" className="emu-ps1-btn" onClick={() => onOpenGuide(selectedGame)}>
                    <BookOpen size={14} /> Guide
                  </button>
                  <button type="button" className="emu-ps1-btn" onClick={() => onRefetchArtwork(selectedGame)}>
                    <ImageIcon size={14} /> Art
                  </button>
                  <button type="button" className="emu-ps1-btn" onClick={() => onOpenDossier(selectedGame)}>
                    Dossier
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="emu-ps1-empty-stage">Select a PlayStation 1 disc to boot.</div>
          )}
        </main>
      </div>
    </div>
  )
}
