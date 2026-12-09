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

export function Stella2600View({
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
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled VCS Cart') : ''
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
    <div className="emu-console-root emu-2600-wood-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-2600-scrim" />
        </div>
      )}

      {/* Top Woodgrain & Chrome Switch Console Panel */}
      <div className="emu-2600-console-shell">
        <header className="emu-2600-woodgrain-fascia">
          <div className="emu-2600-switch-group">
            <button type="button" className="emu-2600-chrome-switch" onClick={onBackToHub}>
              <ArrowLeft size={14} />
              <span>POWER · BACK</span>
            </button>
            <div className="emu-2600-badge-plate">
              <span className="emu-2600-kicker">ATARI 2600 VCS · 1977</span>
              <h1 className="emu-2600-heading">STELLA WOODGRAIN CONSOLE</h1>
            </div>
          </div>
          <div className="emu-2600-switch-group">
            <input
              type="text"
              className="emu-2600-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Search VCS carts..."
            />
            <button type="button" className="emu-2600-chrome-switch" onClick={onOpenSettings}>
              <FolderOpen size={14} />
              <span>SELECT · PATHS</span>
            </button>
          </div>
        </header>

        {games.length === 0 ? (
          <div className="emu-2600-empty-center">
            <Disc size={44} />
            <h2>No Atari 2600 Cartridges Inserted</h2>
            <p>{emuConfig?.exePath ? 'Stella is ready. Map your 2600 ROMs folder (.a26, .bin).' : 'Configure Stella in Settings → Emulators.'}</p>
            <button type="button" className="emu-2600-orange-btn" onClick={onOpenSettings}>Open Settings → Emulators</button>
          </div>
        ) : (
          <div className="emu-2600-crt-and-rack">
            {/* CRT Monitor Frame */}
            {selectedGame && (
              <section className="emu-2600-crt-bezel">
                <div className="emu-2600-crt-screen">
                  <div className="emu-2600-crt-scanlines" aria-hidden="true" />
                  <div className="emu-2600-crt-art">
                    {coverSrc ? (
                      <img src={coverSrc} alt={title} className="emu-2600-crt-cover" />
                    ) : (
                      <div className="emu-2600-crt-fallback">
                        <Disc size={48} />
                        <span>{getRomExtensionLabel(selectedGame)}</span>
                      </div>
                    )}
                  </div>
                  <div className="emu-2600-crt-details">
                    <span className="emu-2600-silver-label">ATARI VCS CARTRIDGE · {getRomExtensionLabel(selectedGame)}</span>
                    <h2 className="emu-2600-crt-title">{title}</h2>
                    <div className="emu-2600-crt-meta">
                      <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                      <span><HardDrive size={13} /> {formatSize(sizeBytes)}</span>
                    </div>
                    <div className="emu-2600-crt-actions">
                      <button type="button" className="emu-2600-orange-btn" onClick={() => onLaunch?.(selectedGame)}>
                        <Play size={15} fill="currentColor" /> Game Reset (Boot)
                      </button>
                      <button type="button" className="emu-2600-chrome-switch" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                        <Archive size={13} /> {backupBusyId === selectedGame.id ? 'Saving...' : 'Save State'}
                      </button>
                      <button type="button" className="emu-2600-chrome-switch" onClick={() => onOpenGuide?.(selectedGame)}>
                        <BookOpen size={13} /> Manual
                      </button>
                      <button type="button" className="emu-2600-chrome-switch" onClick={() => onRefetchArtwork?.(selectedGame)}>
                        <ImageIcon size={13} /> Art
                      </button>
                      <button type="button" className="emu-2600-chrome-switch" onClick={() => onOpenDossier?.(selectedGame)}>
                        Dossier
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Bottom Ribbed Cartridge Slot Rack */}
            <div className="emu-2600-cart-rack">
              {games.map((g, idx) => {
                const gTitle = g.canonical_title || g.title || 'Untitled'
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`emu-2600-cart-slot ${idx === selectedIndex ? 'is-selected' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch?.(g)}
                  >
                    <span className="emu-2600-cart-endlabel">{gTitle}</span>
                    <span className="emu-2600-cart-ext">{getRomExtensionLabel(g)}</span>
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
