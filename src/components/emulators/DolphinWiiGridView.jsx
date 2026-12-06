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
  if (num < 1024 * 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(0)} MB`
  return `${(num / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export function DolphinWiiGridView({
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

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
      if (!games.length) {
        if (e.key === 'Escape') onBackToHub?.()
        return
      }
      const cols = 4
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        onSelectIndex((selectedIndex + 1) % games.length)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        onSelectIndex((selectedIndex - 1 + games.length) % games.length)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        onSelectIndex(Math.min(games.length - 1, selectedIndex + cols))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        onSelectIndex(Math.max(0, selectedIndex - cols))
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
    <div className="emu-console-root emu-wii-grid">
      {/* 16:9 Landscape Hero Artwork Backdrop */}
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-wii-scrim" />
        </div>
      )}

      <div className="emu-wii-shell">
        <header className="emu-wii-header">
          <div className="emu-wii-brand">
            <button type="button" className="emu-wii-pill-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} />
              <span>Emulators</span>
            </button>
            <div>
              <span className="emu-wii-tag">WII &amp; GAMECUBE · CHANNEL GRID</span>
              <h1 className="emu-wii-heading">Dolphin Channels</h1>
            </div>
          </div>

          <div className="emu-wii-header-actions">
            <input
              type="text"
              className="emu-wii-search"
              placeholder="Filter channels..."
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
            />
            <button type="button" className="emu-wii-pill-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} />
              <span>Configure Dolphin</span>
            </button>
          </div>
        </header>

        {(() => {
          const totalSlots = Math.max(8, Math.ceil(games.length / 4) * 4)
          const emptySlotCount = Math.max(0, totalSlots - games.length)
          return (
            <div className="emu-wii-stage">
              <div className="emu-wii-channel-grid" role="grid" aria-label="Dolphin Wii and GameCube Channels">
                {games.map((game, idx) => {
                  const isSelected = idx === selectedIndex
                  const thumb = normalizeArtworkUrl(game.hero_url || game.cover_url)
                  return (
                    <button
                      key={game.id}
                      type="button"
                      role="gridcell"
                      aria-selected={isSelected}
                      className={`emu-wii-channel ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => onSelectIndex(idx)}
                      onDoubleClick={() => onLaunch?.(game)}
                    >
                      <div className="emu-wii-channel-screen">
                        {thumb ? (
                          <img src={thumb} alt={game.canonical_title} className="emu-wii-channel-img" />
                        ) : (
                          <div className="emu-wii-channel-placeholder">
                            <Disc size={30} />
                            <span>{getRomExtensionLabel(game)}</span>
                          </div>
                        )}
                        <span className="emu-wii-channel-badge">{getRomExtensionLabel(game)}</span>
                      </div>
                      <div className="emu-wii-channel-label">
                        <span className="emu-wii-channel-title">{game.canonical_title}</span>
                      </div>
                    </button>
                  )
                })}

                {Array.from({ length: emptySlotCount }).map((_, i) => (
                  <div key={`blank-${i}`} className="emu-wii-channel emu-wii-channel-blank" aria-hidden="true">
                    <div className="emu-wii-channel-screen">
                      <span className="emu-wii-blank-mark">Wii</span>
                    </div>
                    <div className="emu-wii-channel-label">
                      <span className="emu-wii-channel-title">—</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Bottom Wii Curved Action Dock */}
              {selectedGame ? (
                <footer className="emu-wii-dock">
                  <div className="emu-wii-dock-info">
                    <strong className="emu-wii-dock-title">{selectedGame.canonical_title}</strong>
                    <span className="emu-wii-dock-meta">
                      <span><Clock size={12} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                      <span><HardDrive size={12} /> {formatSize(selectedGame.install_size_bytes)}</span>
                      {selectedGame.hltb_main_hours ? <span>HLTB {selectedGame.hltb_main_hours}h</span> : null}
                      <span>{selectedGame.save_dir_path ? 'Save Backup Ready' : 'No Save Folder Linked'}</span>
                    </span>
                  </div>

                  <div className="emu-wii-dock-actions">
                    <button
                      type="button"
                      className="emu-wii-dock-btn"
                      onClick={() => onRefetchArtwork?.(selectedGame)}
                      title="Fetch cover & 16:9 hero artwork"
                    >
                      <ImageIcon size={15} />
                      <span>Artwork</span>
                    </button>
                    <button
                      type="button"
                      className="emu-wii-dock-btn"
                      onClick={() => (selectedGame.has_guide ? onOpenGuide?.(selectedGame) : onOpenDossier?.(selectedGame))}
                    >
                      <BookOpen size={15} />
                      <span>{selectedGame.has_guide ? 'Guide' : 'Dossier'}</span>
                    </button>
                    <button
                      type="button"
                      className="emu-wii-dock-btn"
                      onClick={() => onBackupSaves?.(selectedGame)}
                      disabled={!selectedGame.save_dir_path || backupBusyId === selectedGame.id}
                    >
                      <Archive size={15} />
                      <span>{backupBusyId === selectedGame.id ? 'Zipping...' : 'Backup Saves'}</span>
                    </button>
                    <button
                      type="button"
                      className="emu-wii-start-btn"
                      onClick={() => onLaunch?.(selectedGame)}
                      disabled={!selectedGame.executable_path}
                    >
                      <Play size={16} fill="currentColor" />
                      <span>Start</span>
                    </button>
                  </div>
                </footer>
              ) : (
                <footer className="emu-wii-dock">
                  <div className="emu-wii-dock-info">
                    <strong className="emu-wii-dock-title">No Wii or GameCube Channels Found</strong>
                    <span className="emu-wii-dock-meta">
                      <span>
                        {emuConfig?.exePath
                          ? 'Dolphin is detected. Map a ROM folder (.iso, .rvz, .gcz, .wbfs, .dol, .m3u) in Settings → Emulators.'
                          : 'Point Logpile to your Dolphin folder and ROM directory in Settings → Emulators.'}
                      </span>
                    </span>
                  </div>
                  <div className="emu-wii-dock-actions">
                    <button type="button" className="emu-wii-start-btn" onClick={onOpenSettings}>
                      <FolderOpen size={15} />
                      <span>Settings → Emulators</span>
                    </button>
                  </div>
                </footer>
              )}
            </div>
          )
        })()}
      </div>
    </div>
  )
}
