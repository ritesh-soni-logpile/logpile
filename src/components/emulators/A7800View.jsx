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

export function A7800View({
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
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled 7800 Cart') : ''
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
    <div className="emu-console-root emu-7800-pro-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-7800-scrim" />
        </div>
      )}

      <div className="emu-7800-shell">
        <header className="emu-7800-brushed-bar">
          <div className="emu-7800-brand">
            <button type="button" className="emu-7800-metal-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} /> Emulators
            </button>
            <div className="emu-7800-rainbow-strip" aria-hidden="true" />
            <div>
              <span className="emu-7800-kicker">ATARI 7800 PROSYSTEM · 1986</span>
              <h1 className="emu-7800-heading">a7800 Console Shelf</h1>
            </div>
          </div>
          <div className="emu-7800-actions-top">
            <input
              type="text"
              className="emu-7800-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Filter 7800 carts..."
            />
            <button type="button" className="emu-7800-metal-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} /> Paths
            </button>
          </div>
        </header>

        {games.length === 0 ? (
          <div className="emu-7800-empty-center">
            <Disc size={44} />
            <h2>No Atari 7800 Cartridges Found</h2>
            <p>{emuConfig?.exePath ? 'a7800 detected. Map your 7800 ROM folder (.a78, .bin).' : 'Configure a7800 in Settings → Emulators.'}</p>
            <button type="button" className="emu-7800-primary-btn" onClick={onOpenSettings}>Open Settings → Emulators</button>
          </div>
        ) : (
          <div className="emu-7800-main-col">
            <div className="emu-7800-grid-strip">
              {games.map((g, idx) => {
                const gTitle = g.canonical_title || g.title || 'Untitled'
                const thumb = normalizeArtworkUrl(g.cover_url || g.hero_url)
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`emu-7800-tile ${idx === selectedIndex ? 'is-selected' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch?.(g)}
                  >
                    <div className="emu-7800-tile-art">
                      {thumb ? <img src={thumb} alt={gTitle} /> : <Disc size={28} />}
                    </div>
                    <span className="emu-7800-tile-name">{gTitle}</span>
                  </button>
                )
              })}
            </div>

            {selectedGame && (
              <footer className="emu-7800-pro-deck">
                <div className="emu-7800-deck-left">
                  <div className="emu-7800-mini-cover">
                    {coverSrc ? <img src={coverSrc} alt={title} /> : <Disc size={26} />}
                  </div>
                  <div>
                    <span className="emu-7800-badge-tag">PROSYSTEM · {getRomExtensionLabel(selectedGame)}</span>
                    <h2 className="emu-7800-deck-title">{title}</h2>
                    <div className="emu-7800-deck-meta">
                      <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                      <span><HardDrive size={13} /> {formatSize(sizeBytes)}</span>
                    </div>
                  </div>
                </div>
                <div className="emu-7800-deck-btns">
                  <button type="button" className="emu-7800-primary-btn" onClick={() => onLaunch?.(selectedGame)}>
                    <Play size={15} fill="currentColor" /> Play ProSystem
                  </button>
                  <button type="button" className="emu-7800-metal-btn" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                    <Archive size={14} /> {backupBusyId === selectedGame.id ? 'Backing up...' : 'NVRAM Backup'}
                  </button>
                  <button type="button" className="emu-7800-metal-btn" onClick={() => onOpenGuide?.(selectedGame)}>
                    <BookOpen size={14} /> Guide
                  </button>
                  <button type="button" className="emu-7800-metal-btn" onClick={() => onRefetchArtwork?.(selectedGame)}>
                    <ImageIcon size={14} /> Art
                  </button>
                  <button type="button" className="emu-7800-metal-btn" onClick={() => onOpenDossier?.(selectedGame)}>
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
