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

export function BigPEmuJaguarView({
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
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled Jaguar Cart') : ''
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
    <div className="emu-console-root emu-jag-arc-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-jag-scrim" />
        </div>
      )}

      <div className="emu-jag-shell">
        <header className="emu-jag-crimson-arch">
          <button type="button" className="emu-jag-btn" onClick={onBackToHub}>
            <ArrowLeft size={15} /> Emulators
          </button>
          <div className="emu-jag-center-emblem">
            <span className="emu-jag-64-pill">64-BIT</span>
            <h1 className="emu-jag-heading">ATARI JAGUAR · BIGPEMU</h1>
          </div>
          <div className="emu-jag-controls">
            <input
              type="text"
              className="emu-jag-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Search Jaguar carts..."
            />
            <button type="button" className="emu-jag-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} /> Paths
            </button>
          </div>
        </header>

        {games.length === 0 ? (
          <div className="emu-jag-empty-center">
            <Disc size={44} />
            <h2>NO JAGUAR CARTRIDGE</h2>
            <p>{emuConfig?.exePath ? 'BigPEmu detected. Map your Jaguar ROMs (.j64, .jag, .abs).' : 'Configure BigPEmu in Settings → Emulators.'}</p>
            <button type="button" className="emu-jag-crimson-btn" onClick={onOpenSettings}>Open Settings → Emulators</button>
          </div>
        ) : (
          <div className="emu-jag-spotlight-layout">
            {selectedGame && (
              <section className="emu-jag-spotlight">
                <div className="emu-jag-cart-bay">
                  {coverSrc ? <img src={coverSrc} alt={title} /> : <Disc size={46} />}
                </div>
                <div className="emu-jag-spotlight-info">
                  <span className="emu-jag-kicker">DO THE MATH · {getRomExtensionLabel(selectedGame)}</span>
                  <h2 className="emu-jag-title">{title}</h2>
                  <div className="emu-jag-meta">
                    <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                    <span><HardDrive size={13} /> {formatSize(sizeBytes)}</span>
                  </div>
                  <div className="emu-jag-actions">
                    <button type="button" className="emu-jag-crimson-btn" onClick={() => onLaunch?.(selectedGame)}>
                      <Play size={15} fill="currentColor" /> Boot Jaguar Cart
                    </button>
                    <button type="button" className="emu-jag-btn" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                      <Archive size={13} /> {backupBusyId === selectedGame.id ? 'Backing up...' : 'EEPROM Backup'}
                    </button>
                    <button type="button" className="emu-jag-btn" onClick={() => onOpenGuide?.(selectedGame)}><BookOpen size={13} /> Guide</button>
                    <button type="button" className="emu-jag-btn" onClick={() => onRefetchArtwork?.(selectedGame)}><ImageIcon size={13} /> Art</button>
                    <button type="button" className="emu-jag-btn" onClick={() => onOpenDossier?.(selectedGame)}>Dossier</button>
                  </div>
                </div>
              </section>
            )}

            <div className="emu-jag-keypad-strip">
              {games.map((g, idx) => {
                const gTitle = g.canonical_title || g.title || 'Untitled'
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`emu-jag-key-card ${idx === selectedIndex ? 'is-selected' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch?.(g)}
                  >
                    <span className="emu-jag-key-num">{String(idx + 1).padStart(2, '0')}</span>
                    <span className="emu-jag-key-title">{gTitle}</span>
                    <span className="emu-jag-key-ext">{getRomExtensionLabel(g)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
