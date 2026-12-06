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

export function MesenNesView({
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
    <div className="emu-console-root emu-nes-crimson">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-nes-scrim" />
        </div>
      )}

      <div className="emu-nes-stripe" aria-hidden="true" />

      <div className="emu-nes-shell">
        <header className="emu-nes-header">
          <div className="emu-nes-brand">
            <button type="button" className="emu-nes-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} />
              <span>Emulators</span>
            </button>
            <div>
              <span className="emu-nes-tag">NES / FAMICOM / PC ENGINE · 8-BIT DECK</span>
              <h1 className="emu-nes-heading">Mesen Cartridge Deck</h1>
            </div>
          </div>

          <div className="emu-nes-header-actions">
            <input
              type="text"
              className="emu-nes-search"
              placeholder="Filter 8-bit ROMs..."
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
            />
            <button type="button" className="emu-nes-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} />
              <span>Configure Mesen</span>
            </button>
          </div>
        </header>

        {games.length === 0 ? (
          <div className="emu-nes-empty">
            <Disc size={44} />
            <h2>No NES / PC Engine Cartridges Found</h2>
            <p>
              {emuConfig?.exePath
                ? 'Mesen is detected. Map an NES / PCE / SNES ROM folder (.nes, .fds, .pce, .sfc, .smc, .gb, .gbc, .zip) in Settings → Emulators.'
                : 'Point Logpile to your Mesen folder and ROM directory in Settings → Emulators.'}
            </p>
            <button type="button" className="emu-nes-primary-btn" onClick={onOpenSettings}>
              Open Settings → Emulators
            </button>
          </div>
        ) : (
          <div className="emu-nes-body">
            <div className="emu-nes-rail" role="listbox" aria-label="Mesen ROM List">
              {games.map((game, idx) => {
                const isSelected = idx === selectedIndex
                return (
                  <button
                    key={game.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`emu-nes-cart ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch?.(game)}
                  >
                    <span className="emu-nes-cart-grip" aria-hidden="true" />
                    <span className="emu-nes-cart-text">
                      <span className="emu-nes-cart-title">{game.canonical_title}</span>
                      <span className="emu-nes-cart-meta">{getRomExtensionLabel(game)} · {formatSize(game.install_size_bytes)}</span>
                    </span>
                  </button>
                )
              })}
            </div>

            {selectedGame && (
              <div className="emu-nes-stage">
                <div className="emu-nes-cover-card">
                  {coverSrc ? (
                    <img src={coverSrc} alt={selectedGame.canonical_title} className="emu-nes-cover-img" />
                  ) : (
                    <div className="emu-nes-cover-placeholder">
                      <Disc size={40} />
                      <span>8-BIT CART</span>
                    </div>
                  )}
                </div>

                <div className="emu-nes-detail">
                  <span className="emu-nes-badge">{getRomExtensionLabel(selectedGame)} CARTRIDGE</span>
                  <h2 className="emu-nes-game-title">{selectedGame.canonical_title}</h2>
                  <div className="emu-nes-stats">
                    <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                    <span><HardDrive size={13} /> {formatSize(selectedGame.install_size_bytes)}</span>
                    {selectedGame.hltb_main_hours ? <span>HLTB {selectedGame.hltb_main_hours}h</span> : null}
                  </div>
                  <p className="emu-nes-save-line">
                    <Archive size={13} />
                    <span>
                      {selectedGame.save_dir_path
                        ? `Battery Save linked: ${selectedGame.save_dir_path}`
                        : 'No save folder linked (configure in Settings → Emulators)'}
                    </span>
                  </p>
                  <div className="emu-nes-actions">
                    <button
                      type="button"
                      className="emu-nes-primary-btn"
                      onClick={() => onLaunch?.(selectedGame)}
                      disabled={!selectedGame.executable_path}
                    >
                      <Play size={15} fill="currentColor" />
                      <span>Power On</span>
                    </button>
                    <button
                      type="button"
                      className="emu-nes-btn"
                      onClick={() => onBackupSaves?.(selectedGame)}
                      disabled={!selectedGame.save_dir_path || backupBusyId === selectedGame.id}
                    >
                      <Archive size={14} />
                      <span>{backupBusyId === selectedGame.id ? 'Zipping...' : 'Backup Saves'}</span>
                    </button>
                    <button
                      type="button"
                      className="emu-nes-btn"
                      onClick={() => (selectedGame.has_guide ? onOpenGuide?.(selectedGame) : onOpenDossier?.(selectedGame))}
                    >
                      <BookOpen size={14} />
                      <span>{selectedGame.has_guide ? 'Guide' : 'Dossier'}</span>
                    </button>
                    <button type="button" className="emu-nes-btn" onClick={() => onRefetchArtwork?.(selectedGame)}>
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
  )
}
