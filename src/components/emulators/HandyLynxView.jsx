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

export function HandyLynxView({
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
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled Lynx Card') : ''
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
    <div className="emu-console-root emu-lynx-shell-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-lynx-scrim" />
        </div>
      )}

      <div className="emu-lynx-wrapper">
        <header className="emu-lynx-header">
          <div className="emu-lynx-brand">
            <button type="button" className="emu-lynx-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} /> Emulators
            </button>
            <span className="emu-lynx-led" />
            <div>
              <span className="emu-lynx-kicker">ATARI LYNX HANDHELD · 1989</span>
              <h1 className="emu-lynx-heading">Handy Portable Deck</h1>
            </div>
          </div>
          <div className="emu-lynx-header-actions">
            <input
              type="text"
              className="emu-lynx-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Filter Lynx cards..."
            />
            <button type="button" className="emu-lynx-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} /> Paths
            </button>
          </div>
        </header>

        {/* Horizontal Lynx Handheld Console Housing */}
        <section className="emu-lynx-handheld-frame">
          <div className="emu-lynx-left-controls" aria-hidden="true">
            <div className="emu-lynx-dpad">+</div>
            <div className="emu-lynx-opt-col">
              <span>OPT 1</span>
              <span>PAUSE</span>
              <span>OPT 2</span>
            </div>
          </div>

          <div className="emu-lynx-lcd-bezel">
            {games.length === 0 ? (
              <div className="emu-lynx-lcd-empty">
                <Disc size={38} />
                <h2>No Lynx Game Cards Found</h2>
                <p>{emuConfig?.exePath ? 'Handy detected. Map your Lynx ROM folder (.lnx).' : 'Configure Handy in Settings → Emulators.'}</p>
                <button type="button" className="emu-lynx-amber-btn" onClick={onOpenSettings}>Configure Paths</button>
              </div>
            ) : selectedGame && (
              <div className="emu-lynx-lcd-content">
                <div className="emu-lynx-lcd-art">
                  {coverSrc ? <img src={coverSrc} alt={title} /> : <Disc size={44} />}
                </div>
                <div className="emu-lynx-lcd-info">
                  <span className="emu-lynx-card-pill">LYNX CARD · {getRomExtensionLabel(selectedGame)}</span>
                  <h2 className="emu-lynx-lcd-title">{title}</h2>
                  <div className="emu-lynx-lcd-meta">
                    <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                    <span><HardDrive size={13} /> {formatSize(sizeBytes)}</span>
                  </div>
                  <div className="emu-lynx-lcd-actions">
                    <button type="button" className="emu-lynx-amber-btn" onClick={() => onLaunch?.(selectedGame)}>
                      <Play size={15} fill="currentColor" /> Play Card
                    </button>
                    <button type="button" className="emu-lynx-btn" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                      <Archive size={13} /> {backupBusyId === selectedGame.id ? 'Saving...' : 'EEPROM'}
                    </button>
                    <button type="button" className="emu-lynx-btn" onClick={() => onOpenGuide?.(selectedGame)}>
                      <BookOpen size={13} /> Guide
                    </button>
                    <button type="button" className="emu-lynx-btn" onClick={() => onRefetchArtwork?.(selectedGame)}>
                      <ImageIcon size={13} /> Art
                    </button>
                    <button type="button" className="emu-lynx-btn" onClick={() => onOpenDossier?.(selectedGame)}>
                      Dossier
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="emu-lynx-right-controls" aria-hidden="true">
            <span className="emu-lynx-ab-btn">A</span>
            <span className="emu-lynx-ab-btn">B</span>
          </div>
        </section>

        {/* Bottom Slim Card Tray */}
        {games.length > 0 && (
          <div className="emu-lynx-card-tray">
            {games.map((g, idx) => {
              const gTitle = g.canonical_title || g.title || 'Untitled'
              return (
                <button
                  key={g.id}
                  type="button"
                  className={`emu-lynx-tray-item ${idx === selectedIndex ? 'is-selected' : ''}`}
                  onClick={() => onSelectIndex(idx)}
                  onDoubleClick={() => onLaunch?.(g)}
                >
                  <span className="emu-lynx-tray-title">{gTitle}</span>
                  <span className="emu-lynx-tray-ext">{getRomExtensionLabel(g)}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
