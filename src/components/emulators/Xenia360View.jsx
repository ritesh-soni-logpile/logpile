import React, { useEffect, useState } from 'react'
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

const BLADES = [
  { id: 'games', label: 'Games', color: 'green' },
  { id: 'xbla', label: 'XBLA / XEX', color: 'orange' },
  { id: 'system', label: 'System', color: 'purple' },
]

export function Xenia360View({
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
  const [activeBlade, setActiveBlade] = useState('games')
  const bladeGames = activeBlade === 'xbla'
    ? games.filter((g) => getRomExtensionLabel(g) === 'XEX')
    : games
  const safeIdx = Math.min(selectedIndex, Math.max(0, bladeGames.length - 1))
  const selectedGame = bladeGames[safeIdx] || bladeGames[0] || null
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled 360 Title') : ''
  const sizeBytes = selectedGame ? (selectedGame.install_size_bytes ?? selectedGame.size_bytes ?? 0) : 0
  const heroSrc = selectedGame ? normalizeArtworkUrl(selectedGame.hero_url || selectedGame.cover_url) : null
  const coverSrc = selectedGame ? normalizeArtworkUrl(selectedGame.cover_url || selectedGame.hero_url) : null

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
      if (!bladeGames.length) {
        if (e.key === 'Escape') onBackToHub?.()
        return
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        onSelectIndex((safeIdx + 1) % bladeGames.length)
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        onSelectIndex((safeIdx - 1 + bladeGames.length) % bladeGames.length)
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
  }, [bladeGames, safeIdx, selectedGame, onSelectIndex, onLaunch, onBackToHub])

  return (
    <div className="emu-console-root emu-360-blades-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-360-scrim" />
        </div>
      )}

      <div className="emu-360-shell">
        <header className="emu-360-guide-header">
          <div className="emu-360-brand">
            <button type="button" className="emu-360-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} /> Emulators
            </button>
            <div className="emu-360-guide-ring" aria-hidden="true"><span /></div>
            <div>
              <span className="emu-360-kicker">XBOX 360 BLADES · XENIA CANARY</span>
              <h1 className="emu-360-heading">360 Guide &amp; Library</h1>
            </div>
          </div>
          <div className="emu-360-controls">
            <input
              type="text"
              className="emu-360-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Filter 360 games..."
            />
            <button type="button" className="emu-360-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} /> Paths
            </button>
          </div>
        </header>

        {/* Classic Xbox 360 Colored Blades Stack */}
        <div className="emu-360-blades-deck">
          <aside className="emu-360-blade-spines">
            {BLADES.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`emu-360-spine spine-${b.color} ${activeBlade === b.id ? 'is-active' : ''}`}
                onClick={() => {
                  if (b.id === 'system') onOpenSettings?.()
                  else { setActiveBlade(b.id); onSelectIndex(0) }
                }}
              >
                <span>{b.label}</span>
              </button>
            ))}
          </aside>

          <main className="emu-360-blade-content">
            {bladeGames.length === 0 ? (
              <div className="emu-360-empty-center">
                <Disc size={44} />
                <h2>No Xbox 360 Titles in Blade</h2>
                <p>{emuConfig?.exePath ? 'Xenia Canary detected. Map your Xbox 360 ROMs (.iso, .xex, .zar).' : 'Configure Xenia Canary in Settings → Emulators.'}</p>
                <button type="button" className="emu-360-play-btn" onClick={onOpenSettings}>Open Settings → Emulators</button>
              </div>
            ) : (
              <>
                <div className="emu-360-cover-strip">
                  {bladeGames.map((g, idx) => {
                    const gTitle = g.canonical_title || g.title || 'Untitled'
                    const thumb = normalizeArtworkUrl(g.cover_url || g.hero_url)
                    return (
                      <button
                        key={g.id}
                        type="button"
                        className={`emu-360-tile ${idx === safeIdx ? 'is-selected' : ''}`}
                        onClick={() => onSelectIndex(idx)}
                        onDoubleClick={() => onLaunch?.(g)}
                      >
                        <div className="emu-360-tile-art">
                          {thumb ? <img src={thumb} alt={gTitle} /> : <Disc size={28} />}
                        </div>
                        <span className="emu-360-tile-name">{gTitle}</span>
                      </button>
                    )
                  })}
                </div>

                {selectedGame && (
                  <section className="emu-360-focus-card">
                    <div className="emu-360-focus-cover">
                      {coverSrc ? <img src={coverSrc} alt={title} /> : <Disc size={38} />}
                    </div>
                    <div className="emu-360-focus-info">
                      <span className="emu-360-tag">XBOX 360 · {getRomExtensionLabel(selectedGame)}</span>
                      <h2 className="emu-360-title">{title}</h2>
                      <div className="emu-360-meta">
                        <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                        <span><HardDrive size={13} /> {formatSize(sizeBytes)}</span>
                      </div>
                      <div className="emu-360-actions">
                        <button type="button" className="emu-360-play-btn" onClick={() => onLaunch?.(selectedGame)}>
                          <Play size={15} fill="currentColor" /> Play Now
                        </button>
                        <button type="button" className="emu-360-btn" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                          <Archive size={13} /> {backupBusyId === selectedGame.id ? 'Backing up...' : 'Content Backup'}
                        </button>
                        <button type="button" className="emu-360-btn" onClick={() => onOpenGuide?.(selectedGame)}><BookOpen size={13} /> Guide</button>
                        <button type="button" className="emu-360-btn" onClick={() => onRefetchArtwork?.(selectedGame)}><ImageIcon size={13} /> Art</button>
                        <button type="button" className="emu-360-btn" onClick={() => onOpenDossier?.(selectedGame)}>Dossier</button>
                      </div>
                    </div>
                  </section>
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  )
}
