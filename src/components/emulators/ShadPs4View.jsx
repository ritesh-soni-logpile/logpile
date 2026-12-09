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

export function ShadPs4View({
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
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled PS4 App') : ''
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
    <div className="emu-console-root emu-orbis-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-orbis-scrim" />
        </div>
      )}

      {/* PS4 Royal Blue Flowing Wave */}
      <svg className="emu-orbis-wave-svg" viewBox="0 0 1440 420" preserveAspectRatio="none" aria-hidden="true">
        <path fill="rgba(59,130,246,0.08)" d="M0,190 C380,80 780,310 1440,140 L1440,420 L0,420 Z" />
        <path fill="none" stroke="rgba(147,197,253,0.22)" strokeWidth="2" d="M0,190 C380,80 780,310 1440,140" />
      </svg>

      <div className="emu-orbis-shell">
        <header className="emu-orbis-topbar">
          <div className="emu-orbis-brand">
            <button type="button" className="emu-orbis-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} /> Emulators
            </button>
            <span className="emu-orbis-badge">PS4 ORBIS · SHADPS4</span>
          </div>
          <div className="emu-orbis-controls">
            <input
              type="text"
              className="emu-orbis-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Filter PS4 library..."
            />
            <button type="button" className="emu-orbis-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} /> Paths
            </button>
          </div>
        </header>

        {games.length === 0 ? (
          <div className="emu-orbis-empty-center">
            <Disc size={44} />
            <h2>PS4 Content Area Empty</h2>
            <p>{emuConfig?.exePath ? 'shadPS4 detected. Map your PS4 packages (.pkg, .bin, .elf).' : 'Configure shadPS4 in Settings → Emulators.'}</p>
            <button type="button" className="emu-orbis-start-btn" onClick={onOpenSettings}>Open Settings → Emulators</button>
          </div>
        ) : (
          <main className="emu-orbis-stage">
            {/* Horizontal Square PS4 Content Ribbon */}
            <div className="emu-orbis-ribbon">
              {games.map((g, idx) => {
                const gTitle = g.canonical_title || g.title || 'Untitled'
                const thumb = normalizeArtworkUrl(g.cover_url || g.hero_url)
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`emu-orbis-tile ${idx === selectedIndex ? 'is-selected' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch?.(g)}
                  >
                    <div className="emu-orbis-tile-art">
                      {thumb ? <img src={thumb} alt={gTitle} /> : <Disc size={38} />}
                    </div>
                    <span className="emu-orbis-tile-label">{gTitle}</span>
                  </button>
                )
              })}
            </div>

            {/* Orbis Drop-Down Start Sheet */}
            {selectedGame && (
              <section className="emu-orbis-sheet">
                <div className="emu-orbis-sheet-meta">
                  <span className="emu-orbis-tag">PLAYSTATION 4 · {getRomExtensionLabel(selectedGame)}</span>
                  <h2 className="emu-orbis-title">{title}</h2>
                  <div className="emu-orbis-stats">
                    <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                    <span><HardDrive size={13} /> {formatSize(sizeBytes)}</span>
                  </div>
                </div>
                <div className="emu-orbis-actions">
                  <button type="button" className="emu-orbis-start-btn" onClick={() => onLaunch?.(selectedGame)}>
                    <Play size={16} fill="currentColor" /> Start
                  </button>
                  <button type="button" className="emu-orbis-btn" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                    <Archive size={14} /> {backupBusyId === selectedGame.id ? 'Backing up...' : 'Savedata'}
                  </button>
                  <button type="button" className="emu-orbis-btn" onClick={() => onOpenGuide?.(selectedGame)}><BookOpen size={14} /> Guide</button>
                  <button type="button" className="emu-orbis-btn" onClick={() => onRefetchArtwork?.(selectedGame)}><ImageIcon size={14} /> Art</button>
                  <button type="button" className="emu-orbis-btn" onClick={() => onOpenDossier?.(selectedGame)}>Overview</button>
                </div>
              </section>
            )}
          </main>
        )}
      </div>
    </div>
  )
}
