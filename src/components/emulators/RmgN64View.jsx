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

export function RmgN64View({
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
    <div className="emu-console-root emu-n64-root">
      <div className="emu-hero-backdrop">
        {heroSrc && <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />}
        <div className="emu-n64-vignette" />
      </div>

      <header className="emu-n64-topbar">
        <div className="emu-n64-brand">
          <button type="button" className="emu-n64-back-btn" onClick={onBackToHub} title="Back to Emulators (Esc)">
            <ArrowLeft size={16} />
            <span>Emulators</span>
          </button>
          <div className="emu-n64-badge">
            <span className="emu-n64-dot emu-n64-dot--red" />
            <span className="emu-n64-dot emu-n64-dot--green" />
            <span className="emu-n64-dot emu-n64-dot--blue" />
            <span className="emu-n64-dot emu-n64-dot--yellow" />
            <span>RMG · NINTENDO 64</span>
          </div>
        </div>
        <div className="emu-n64-controls">
          <input
            type="text"
            className="emu-n64-search"
            value={filterQuery}
            onChange={(e) => onFilterChange(e.target.value)}
            placeholder="Filter N64 cartridges..."
          />
          <button type="button" className="emu-n64-btn" onClick={onOpenSettings}>
            <FolderOpen size={14} /> Paths
          </button>
        </div>
      </header>

      <div className="emu-n64-body">
        <aside className="emu-n64-list">
          <div className="emu-n64-list-head">
            <span>CARTRIDGE PAKS</span>
            <span>{games.length}</span>
          </div>
          <div className="emu-n64-list-scroll">
            {games.length === 0 ? (
              <div className="emu-n64-empty">
                <p>No N64 ROMs found.</p>
                <button type="button" className="emu-n64-btn" onClick={onOpenSettings}>Map N64 Folder</button>
              </div>
            ) : (
              games.map((g, idx) => {
                const active = idx === selectedIndex
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`emu-n64-item ${active ? 'is-active' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch(g)}
                  >
                    <span className="emu-n64-item-title">{g.title}</span>
                    <span className="emu-n64-item-ext">{getRomExtensionLabel(g)}</span>
                  </button>
                )
              })
            )}
          </div>
        </aside>

        <main className="emu-n64-stage">
          {selectedGame ? (
            <div className="emu-n64-card">
              <div className="emu-n64-cover-wrap">
                {coverSrc ? (
                  <img src={coverSrc} alt={selectedGame.title} className="emu-n64-cover" />
                ) : (
                  <div className="emu-n64-cover-fallback">
                    <Disc size={44} />
                    <span>{getRomExtensionLabel(selectedGame)}</span>
                  </div>
                )}
              </div>
              <div className="emu-n64-info">
                <span className="emu-n64-kicker">NINTENDO 64 · {getRomExtensionLabel(selectedGame)}</span>
                <h1 className="emu-n64-title">{selectedGame.title}</h1>
                <div className="emu-n64-meta">
                  <span><Clock size={14} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                  <span><HardDrive size={14} /> {formatSize(selectedGame.size_bytes)}</span>
                </div>
                <div className="emu-n64-actions">
                  <button type="button" className="emu-n64-play" onClick={() => onLaunch(selectedGame)}>
                    <Play size={16} fill="currentColor" /> Play Cartridge
                  </button>
                  <button
                    type="button"
                    className="emu-n64-btn"
                    onClick={() => onBackupSaves(selectedGame)}
                    disabled={backupBusyId === selectedGame.id}
                  >
                    <Archive size={14} /> {backupBusyId === selectedGame.id ? 'Backing up...' : 'Backup Saves'}
                  </button>
                  <button type="button" className="emu-n64-btn" onClick={() => onOpenGuide(selectedGame)}>
                    <BookOpen size={14} /> Guide
                  </button>
                  <button type="button" className="emu-n64-btn" onClick={() => onRefetchArtwork(selectedGame)}>
                    <ImageIcon size={14} /> Art
                  </button>
                  <button type="button" className="emu-n64-btn" onClick={() => onOpenDossier(selectedGame)}>
                    Dossier
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="emu-n64-empty-stage">Select an N64 cartridge to play.</div>
          )}
        </main>
      </div>
    </div>
  )
}
