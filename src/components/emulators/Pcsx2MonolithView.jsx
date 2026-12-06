import React, { useEffect } from 'react'
import { Disc, Play, Archive, BookOpen, Image as ImageIcon, ArrowLeft, Clock, HardDrive, FolderOpen } from 'lucide-react'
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

export function Pcsx2MonolithView({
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
    <div className="emu-console-root emu-ps2-monolith">
      {/* 16:9 Landscape Hero Artwork Backdrop */}
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-ps2-scrim" />
        </div>
      )}

      {/* Floating Translucent PS2 Crystal Monolith Towers */}
      <div className="emu-ps2-pillars" aria-hidden="true">
        <span className="emu-ps2-pillar p1" />
        <span className="emu-ps2-pillar p2" />
        <span className="emu-ps2-pillar p3" />
        <span className="emu-ps2-pillar p4" />
        <span className="emu-ps2-pillar p5" />
        <span className="emu-ps2-pillar p6" />
        <span className="emu-ps2-orb" />
      </div>

      <div className="emu-ps2-shell">
        <header className="emu-ps2-header">
          <div className="emu-ps2-brand">
            <button type="button" className="emu-console-back-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} />
              <span>Emulators</span>
            </button>
            <div className="emu-ps2-title-group">
              <span className="emu-ps2-system-tag">PLAYSTATION 2 · MONOLITH BROWSER</span>
              <h1 className="emu-ps2-heading">PCSX2 Library</h1>
            </div>
          </div>

          <div className="emu-ps2-header-actions">
            <input
              type="text"
              className="emu-console-search"
              placeholder="Filter PS2 discs..."
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
            />
            <button type="button" className="emu-ps2-cfg-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} />
              <span>Configure PCSX2</span>
            </button>
          </div>
        </header>

        {games.length === 0 ? (
          <div className="emu-console-empty">
            <Disc size={44} className="emu-ps2-empty-icon" />
            <h2>No PlayStation 2 ROMs Found</h2>
            <p>
              {emuConfig?.exePath
                ? 'PCSX2 is detected. Map a PS2 ROM folder (.iso, .chd, .gz, .cso, .bin, .elf, .m3u) in Settings → Emulators.'
                : 'Point Logpile to your PCSX2 folder and ROM directory in Settings → Emulators.'}
            </p>
            <button type="button" className="emu-ps2-primary-btn" onClick={onOpenSettings}>
              Open Settings → Emulators
            </button>
          </div>
        ) : (
          <div className="emu-ps2-body">
            {/* Left Monolith Disc Rail */}
            <div className="emu-ps2-rail" role="listbox" aria-label="PlayStation 2 Games">
              {games.map((game, idx) => {
                const isSelected = idx === selectedIndex
                return (
                  <button
                    key={game.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`emu-ps2-rail-item ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch?.(game)}
                  >
                    <span className="emu-ps2-disc-icon">
                      <Disc size={16} />
                    </span>
                    <span className="emu-ps2-rail-text">
                      <span className="emu-ps2-rail-title">{game.canonical_title}</span>
                      <span className="emu-ps2-rail-meta">
                        {getRomExtensionLabel(game)} · {formatSize(game.install_size_bytes)}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Right Borderless Floating PS2 Browser Inspector */}
            {selectedGame && (
              <div className="emu-ps2-inspector">
                <div className="emu-ps2-inspector-top">
                  <div className="emu-ps2-cover-stage">
                    <div className="emu-ps2-disc-glow" aria-hidden="true" />
                    <div className="emu-ps2-cover-frame">
                      {coverSrc ? (
                        <img src={coverSrc} alt={selectedGame.canonical_title} className="emu-ps2-cover-img" />
                      ) : (
                        <div className="emu-ps2-cover-placeholder">
                          <Disc size={46} />
                          <span>PS2 DISC</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="emu-ps2-meta-col">
                    <div className="emu-ps2-browser-badges">
                      <span className="emu-ps2-format-pill">{getRomExtensionLabel(selectedGame)} DISC</span>
                      <span className="emu-ps2-memcard-pill">
                        <Archive size={12} />
                        <span>{selectedGame.save_dir_path ? 'MEMORY CARD (PS2) READY' : 'NO MEMORY CARD'}</span>
                      </span>
                    </div>
                    <h2 className="emu-ps2-game-title">{selectedGame.canonical_title}</h2>
                    <div className="emu-ps2-stats-row">
                      <span><Clock size={14} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                      <span><HardDrive size={14} /> {formatSize(selectedGame.install_size_bytes)}</span>
                      {selectedGame.hltb_main_hours ? (
                        <span>HLTB {selectedGame.hltb_main_hours}h</span>
                      ) : null}
                    </div>

                    {selectedGame.save_dir_path && (
                      <div className="emu-ps2-save-status">
                        <span>{selectedGame.save_dir_path}</span>
                      </div>
                    )}

                    <div className="emu-ps2-actions">
                      <button
                        type="button"
                        className="emu-ps2-primary-btn"
                        onClick={() => onLaunch?.(selectedGame)}
                        disabled={!selectedGame.executable_path}
                        title={selectedGame.executable_path ? 'Boot fullscreen in PCSX2' : 'PCSX2 executable not configured'}
                      >
                        <Play size={16} fill="currentColor" />
                        <span>Boot Disc</span>
                      </button>

                      <button
                        type="button"
                        className="emu-ps2-secondary-btn"
                        onClick={() => onBackupSaves?.(selectedGame)}
                        disabled={!selectedGame.save_dir_path || backupBusyId === selectedGame.id}
                      >
                        <Archive size={15} />
                        <span>{backupBusyId === selectedGame.id ? 'Zipping...' : 'Memory Card'}</span>
                      </button>

                      <button
                        type="button"
                        className="emu-ps2-secondary-btn"
                        onClick={() => (selectedGame.has_guide ? onOpenGuide?.(selectedGame) : onOpenDossier?.(selectedGame))}
                      >
                        <BookOpen size={15} />
                        <span>{selectedGame.has_guide ? 'Strategy Guide' : 'Dossier'}</span>
                      </button>

                      <button
                        type="button"
                        className="emu-ps2-secondary-btn"
                        onClick={() => onRefetchArtwork?.(selectedGame)}
                        title="Fetch cover & 16:9 hero artwork"
                      >
                        <ImageIcon size={15} />
                        <span>Artwork</span>
                      </button>
                    </div>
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
