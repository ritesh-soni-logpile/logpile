import React, { useEffect } from 'react'
import { Gamepad2, Play, Archive, BookOpen, Image as ImageIcon, ArrowLeft, FolderOpen, Clock, HardDrive } from 'lucide-react'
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

export function MgbaGbaView({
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
    <div className="emu-console-root emu-gba-bezel">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-gba-scrim" />
        </div>
      )}

      <div className="emu-gba-shell">
        <header className="emu-gba-header">
          <div className="emu-gba-brand">
            <button type="button" className="emu-console-back-btn emu-gba-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} />
              <span>Emulators</span>
            </button>
            <div>
              <span className="emu-gba-tag">GAME BOY / GBC / GBA · SP HANDHELD BEZEL</span>
              <h1 className="emu-gba-heading">mGBA Handheld</h1>
            </div>
          </div>

          <div className="emu-gba-header-actions">
            <input
              type="text"
              className="emu-console-search emu-gba-search"
              placeholder="Filter cartridges..."
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
            />
            <button type="button" className="emu-gba-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} />
              <span>Configure mGBA</span>
            </button>
          </div>
        </header>

        {/* GBA SP Bezel Frame */}
        <div className="emu-gba-frame">
          <div className="emu-gba-lens-top">
            <span className="emu-gba-led" aria-hidden="true" />
            <span className="emu-gba-lens-label">GAME BOY ADVANCE SP</span>
            <span className="emu-gba-speaker" aria-hidden="true">••• •••</span>
          </div>

          {games.length === 0 ? (
            <div className="emu-gba-empty">
              <Gamepad2 size={42} />
              <h2>No Game Boy / GBA Cartridges Found</h2>
              <p>
                {emuConfig?.exePath
                  ? 'mGBA is detected. Map a GB / GBC / GBA ROM folder (.gba, .gbc, .gb, .zip) in Settings → Emulators.'
                  : 'Point Logpile to your mGBA folder and ROM directory in Settings → Emulators.'}
              </p>
              <button type="button" className="emu-gba-primary-btn" onClick={onOpenSettings}>
                Open Settings → Emulators
              </button>
            </div>
          ) : (
            <div className="emu-gba-body">
              <div className="emu-gba-rail" role="listbox" aria-label="Game Boy Advance Cartridges">
                {games.map((game, idx) => {
                  const isSelected = idx === selectedIndex
                  return (
                    <button
                      key={game.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`emu-gba-cart-item ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => onSelectIndex(idx)}
                      onDoubleClick={() => onLaunch?.(game)}
                    >
                      <span className="emu-gba-cart-notch">{getRomExtensionLabel(game)}</span>
                      <span className="emu-gba-cart-text">
                        <span className="emu-gba-cart-title">{game.canonical_title}</span>
                        <span className="emu-gba-cart-meta">{formatSize(game.install_size_bytes)}</span>
                      </span>
                    </button>
                  )
                })}
              </div>

              {selectedGame && (
                <div className="emu-gba-stage">
                  <div className="emu-gba-cover-card">
                    {coverSrc ? (
                      <img src={coverSrc} alt={selectedGame.canonical_title} className="emu-gba-cover-img" />
                    ) : (
                      <div className="emu-gba-cover-placeholder">
                        <Gamepad2 size={38} />
                        <span>{getRomExtensionLabel(selectedGame)} PAK</span>
                      </div>
                    )}
                  </div>

                  <div className="emu-gba-detail">
                    <span className="emu-gba-pak-badge">{getRomExtensionLabel(selectedGame)} CARTRIDGE</span>
                    <h2 className="emu-gba-game-title">{selectedGame.canonical_title}</h2>
                    <div className="emu-gba-stats">
                      <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                      <span><HardDrive size={13} /> {formatSize(selectedGame.install_size_bytes)}</span>
                      {selectedGame.hltb_main_hours ? <span>HLTB {selectedGame.hltb_main_hours}h</span> : null}
                    </div>
                    <p className="emu-gba-save-line">
                      <Archive size={13} />
                      <span>
                        {selectedGame.save_dir_path
                          ? `Cartridge SRAM linked: ${selectedGame.save_dir_path}`
                          : 'No save folder linked (configure in Settings → Emulators)'}
                      </span>
                    </p>
                    <div className="emu-gba-actions">
                      <button
                        type="button"
                        className="emu-gba-primary-btn"
                        onClick={() => onLaunch?.(selectedGame)}
                        disabled={!selectedGame.executable_path}
                      >
                        <Play size={15} fill="currentColor" />
                        <span>Boot Cartridge</span>
                      </button>
                      <button
                        type="button"
                        className="emu-gba-btn"
                        onClick={() => onBackupSaves?.(selectedGame)}
                        disabled={!selectedGame.save_dir_path || backupBusyId === selectedGame.id}
                      >
                        <Archive size={14} />
                        <span>{backupBusyId === selectedGame.id ? 'Zipping...' : 'Backup Saves'}</span>
                      </button>
                      <button
                        type="button"
                        className="emu-gba-btn"
                        onClick={() => (selectedGame.has_guide ? onOpenGuide?.(selectedGame) : onOpenDossier?.(selectedGame))}
                      >
                        <BookOpen size={14} />
                        <span>{selectedGame.has_guide ? 'Guide' : 'Dossier'}</span>
                      </button>
                      <button type="button" className="emu-gba-btn" onClick={() => onRefetchArtwork?.(selectedGame)}>
                        <ImageIcon size={14} />
                        <span>Artwork</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
