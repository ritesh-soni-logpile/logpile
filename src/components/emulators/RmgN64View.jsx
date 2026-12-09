import React, { useEffect } from 'react'
import { Disc, Play, Archive, BookOpen, Image as ImageIcon, ArrowLeft, FolderOpen, Clock, HardDrive, ChevronLeft, ChevronRight } from 'lucide-react'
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
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled N64 Pak') : ''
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
    <div className="emu-console-root emu-n64-carousel-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-n64-scrim" />
        </div>
      )}

      <div className="emu-n64-shell">
        <header className="emu-n64-header">
          <div className="emu-n64-brand-group">
            <button type="button" className="emu-n64-pill-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} />
              <span>Emulators</span>
            </button>
            <div className="emu-n64-logo-mark">
              <span className="n64-cube r" />
              <span className="n64-cube g" />
              <span className="n64-cube b" />
              <span className="n64-cube y" />
              <div>
                <span className="emu-n64-kicker">NINTENDO 64 · ULTRA 64 DECK</span>
                <h1 className="emu-n64-heading">RMG Cartridge Carousel</h1>
              </div>
            </div>
          </div>
          <div className="emu-n64-header-actions">
            <input
              type="text"
              className="emu-n64-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Filter N64 paks..."
            />
            <button type="button" className="emu-n64-pill-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} />
              <span>Configure RMG</span>
            </button>
          </div>
        </header>

        {games.length === 0 ? (
          <div className="emu-n64-empty-center">
            <Disc size={44} />
            <h2>No Nintendo 64 Cartridges Found</h2>
            <p>{emuConfig?.exePath ? 'RMG detected. Map your N64 ROM folder (.z64, .n64, .v64) in Settings → Emulators.' : 'Configure RMG and your N64 ROM folder in Settings → Emulators.'}</p>
            <button type="button" className="emu-n64-a-btn" onClick={onOpenSettings}>Open Settings → Emulators</button>
          </div>
        ) : (
          <main className="emu-n64-carousel-stage">
            <div className="emu-n64-carousel-track">
              {games.map((g, idx) => {
                const isSelected = idx === selectedIndex
                const cover = normalizeArtworkUrl(g.cover_url || g.hero_url)
                const gTitle = g.canonical_title || g.title || 'Untitled'
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`emu-n64-pak ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch?.(g)}
                  >
                    <div className="emu-n64-pak-grip" />
                    <div className="emu-n64-pak-art">
                      {cover ? (
                        <img src={cover} alt={gTitle} className="emu-n64-pak-img" />
                      ) : (
                        <div className="emu-n64-pak-fallback">
                          <Disc size={32} />
                          <span>{getRomExtensionLabel(g)}</span>
                        </div>
                      )}
                    </div>
                    <span className="emu-n64-pak-label">{gTitle}</span>
                  </button>
                )
              })}
            </div>

            {selectedGame && (
              <footer className="emu-n64-controller-dock">
                <div className="emu-n64-dock-info">
                  <div className="emu-n64-dock-title-row">
                    <span className="emu-n64-ext-tag">{getRomExtensionLabel(selectedGame)}</span>
                    <h2 className="emu-n64-dock-title">{title}</h2>
                  </div>
                  <div className="emu-n64-dock-meta">
                    <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                    <span><HardDrive size={13} /> {formatSize(sizeBytes)}</span>
                    <span>Slot {selectedIndex + 1} / {games.length}</span>
                  </div>
                </div>

                <div className="emu-n64-c-buttons">
                  <button type="button" className="emu-n64-a-btn" onClick={() => onLaunch?.(selectedGame)}>
                    <Play size={16} fill="currentColor" />
                    <span>A · Insert &amp; Boot</span>
                  </button>
                  <button type="button" className="emu-n64-b-btn" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                    <Archive size={14} />
                    <span>{backupBusyId === selectedGame.id ? 'Backing up...' : 'B · Pak Backup'}</span>
                  </button>
                  <button type="button" className="emu-n64-c-btn" onClick={() => onOpenGuide?.(selectedGame)}>
                    <BookOpen size={14} /> Guide
                  </button>
                  <button type="button" className="emu-n64-c-btn" onClick={() => onRefetchArtwork?.(selectedGame)}>
                    <ImageIcon size={14} /> Art
                  </button>
                  <button type="button" className="emu-n64-c-btn" onClick={() => onOpenDossier?.(selectedGame)}>
                    Dossier
                  </button>
                </div>
              </footer>
            )}
          </main>
        )}
      </div>
    </div>
  )
}
