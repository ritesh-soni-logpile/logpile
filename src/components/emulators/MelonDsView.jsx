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

export function MelonDsView({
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
    <div className="emu-console-root emu-ds-dual">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-ds-scrim" />
        </div>
      )}

      <div className="emu-ds-shell">
        <header className="emu-ds-header">
          <div className="emu-ds-brand">
            <button type="button" className="emu-ds-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} />
              <span>Emulators</span>
            </button>
            <div>
              <span className="emu-ds-tag">NINTENDO DS / DSi · DUAL-SCREEN SYSTEM</span>
              <h1 className="emu-ds-heading">melonDS Dual-Panel</h1>
            </div>
          </div>

          <div className="emu-ds-header-actions">
            <input
              type="text"
              className="emu-ds-search"
              placeholder="Filter DS cards..."
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
            />
            <button type="button" className="emu-ds-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} />
              <span>Configure melonDS</span>
            </button>
          </div>
        </header>

        {/* Top Screen: Focused DS Cartridge Presentation */}
        <section className="emu-ds-top-screen" aria-label="DS Top Display">
          {selectedGame ? (
            <div className="emu-ds-top-content">
              <div className="emu-ds-cover-box">
                {coverSrc ? (
                  <img src={coverSrc} alt={selectedGame.canonical_title} className="emu-ds-cover-img" />
                ) : (
                  <div className="emu-ds-cover-placeholder">
                    <Disc size={34} />
                    <span>DS CARD</span>
                  </div>
                )}
              </div>
              <div className="emu-ds-top-meta">
                <span className="emu-ds-card-pill">{getRomExtensionLabel(selectedGame)} GAME CARD</span>
                <h2 className="emu-ds-game-title">{selectedGame.canonical_title}</h2>
                <div className="emu-ds-stats">
                  <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                  <span><HardDrive size={13} /> {formatSize(selectedGame.install_size_bytes)}</span>
                  {selectedGame.hltb_main_hours ? <span>HLTB {selectedGame.hltb_main_hours}h</span> : null}
                </div>
                <p className="emu-ds-save-line">
                  <Archive size={13} />
                  <span>
                    {selectedGame.save_dir_path
                      ? `Save folder linked: ${selectedGame.save_dir_path}`
                      : 'No save folder linked (configure in Settings → Emulators)'}
                  </span>
                </p>
              </div>
            </div>
          ) : (
            <div className="emu-ds-top-empty">
              <Disc size={38} />
              <h2>No Nintendo DS / DSi Cards Found</h2>
              <p>
                {emuConfig?.exePath
                  ? 'melonDS is detected. Map an NDS / DSi ROM folder (.nds, .dsi, .zip) in Settings → Emulators.'
                  : 'Point Logpile to your melonDS folder and ROM directory in Settings → Emulators.'}
              </p>
            </div>
          )}
        </section>

        {/* DS Hinge Divider */}
        <div className="emu-ds-hinge" aria-hidden="true">
          <span className="emu-ds-hinge-mic" />
        </div>

        {/* Bottom Touch Screen: Cartridge Slot Grid + Touch Actions */}
        <section className="emu-ds-bottom-screen" aria-label="DS Touch Screen">
          {games.length === 0 ? (
            <div className="emu-ds-touch-empty">
              <button type="button" className="emu-ds-primary-btn" onClick={onOpenSettings}>
                <FolderOpen size={15} />
                <span>Open Settings → Emulators</span>
              </button>
            </div>
          ) : (
            <>
              <div className="emu-ds-card-grid" role="listbox" aria-label="DS Cartridges">
                {games.map((game, idx) => {
                  const isSelected = idx === selectedIndex
                  const thumb = normalizeArtworkUrl(game.cover_url || game.hero_url)
                  return (
                    <button
                      key={game.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`emu-ds-tile ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => onSelectIndex(idx)}
                      onDoubleClick={() => onLaunch?.(game)}
                    >
                      <span className="emu-ds-tile-thumb">
                        {thumb ? <img src={thumb} alt="" /> : <Disc size={20} />}
                      </span>
                      <span className="emu-ds-tile-info">
                        <span className="emu-ds-tile-title">{game.canonical_title}</span>
                        <span className="emu-ds-tile-meta">{getRomExtensionLabel(game)} · {formatSize(game.install_size_bytes)}</span>
                      </span>
                    </button>
                  )
                })}
              </div>

              {selectedGame && (
                <div className="emu-ds-touch-bar">
                  <button
                    type="button"
                    className="emu-ds-primary-btn"
                    onClick={() => onLaunch?.(selectedGame)}
                    disabled={!selectedGame.executable_path}
                  >
                    <Play size={15} fill="currentColor" />
                    <span>Launch DS Card</span>
                  </button>
                  <button
                    type="button"
                    className="emu-ds-btn"
                    onClick={() => onBackupSaves?.(selectedGame)}
                    disabled={!selectedGame.save_dir_path || backupBusyId === selectedGame.id}
                  >
                    <Archive size={14} />
                    <span>{backupBusyId === selectedGame.id ? 'Zipping...' : 'Backup Saves'}</span>
                  </button>
                  <button
                    type="button"
                    className="emu-ds-btn"
                    onClick={() => (selectedGame.has_guide ? onOpenGuide?.(selectedGame) : onOpenDossier?.(selectedGame))}
                  >
                    <BookOpen size={14} />
                    <span>{selectedGame.has_guide ? 'Guide' : 'Dossier'}</span>
                  </button>
                  <button type="button" className="emu-ds-btn" onClick={() => onRefetchArtwork?.(selectedGame)}>
                    <ImageIcon size={14} />
                    <span>Artwork</span>
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
