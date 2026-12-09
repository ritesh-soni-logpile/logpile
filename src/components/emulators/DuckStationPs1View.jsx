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

export function DuckStationPs1View({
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
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled PS1 Disc') : ''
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
    <div className="emu-console-root emu-ps1-bios-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-ps1-scrim" />
        </div>
      )}

      <div className="emu-ps1-shell">
        {/* Classic 1994 PlayStation BIOS Header */}
        <header className="emu-ps1-bios-header">
          <div className="emu-ps1-brand">
            <button type="button" className="emu-ps1-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} /> Emulators
            </button>
            <div className="emu-ps1-symbols" aria-hidden="true">
              <span className="ps-sym tri">△</span>
              <span className="ps-sym cir">○</span>
              <span className="ps-sym crs">×</span>
              <span className="ps-sym sq">□</span>
            </div>
            <div>
              <span className="emu-ps1-kicker">PLAYSTATION 1 · BIOS CD &amp; MEMCARD</span>
              <h1 className="emu-ps1-heading">DuckStation Browser</h1>
            </div>
          </div>
          <div className="emu-ps1-controls">
            <input
              type="text"
              className="emu-ps1-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Filter PS1 discs..."
            />
            <button type="button" className="emu-ps1-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} /> Paths
            </button>
          </div>
        </header>

        {games.length === 0 ? (
          <div className="emu-ps1-empty-center">
            <Disc size={44} />
            <h2>Insert PlayStation Disc</h2>
            <p>{emuConfig?.exePath ? 'DuckStation detected. Map your PS1 ROMs (.chd, .cue, .pbp, .m3u).' : 'Configure DuckStation in Settings → Emulators.'}</p>
            <button type="button" className="emu-ps1-boot-btn" onClick={onOpenSettings}>Open Settings → Emulators</button>
          </div>
        ) : (
          <div className="emu-ps1-bios-layout">
            {/* Two Classic PS1 BIOS Panels: Memory Card Disc Blocks + CD Player Focus */}
            <section className="emu-ps1-memcard-grid">
              {games.map((g, idx) => {
                const gTitle = g.canonical_title || g.title || 'Untitled'
                const thumb = normalizeArtworkUrl(g.cover_url || g.hero_url)
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`emu-ps1-block ${idx === selectedIndex ? 'is-selected' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch?.(g)}
                  >
                    <div className="emu-ps1-block-icon">
                      {thumb ? <img src={thumb} alt={gTitle} /> : <Disc size={28} />}
                    </div>
                    <span className="emu-ps1-block-title">{gTitle}</span>
                    <span className="emu-ps1-block-ext">{getRomExtensionLabel(g)}</span>
                  </button>
                )
              })}
            </section>

            {selectedGame && (
              <footer className="emu-ps1-cd-tray">
                <div className="emu-ps1-cd-cover">
                  {coverSrc ? <img src={coverSrc} alt={title} /> : <Disc size={34} />}
                </div>
                <div className="emu-ps1-cd-info">
                  <span className="emu-ps1-cd-tag">CD-ROM · {getRomExtensionLabel(selectedGame)}</span>
                  <h2 className="emu-ps1-cd-title">{title}</h2>
                  <div className="emu-ps1-cd-meta">
                    <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                    <span><HardDrive size={13} /> {formatSize(sizeBytes)}</span>
                  </div>
                </div>
                <div className="emu-ps1-cd-actions">
                  <button type="button" className="emu-ps1-boot-btn" onClick={() => onLaunch?.(selectedGame)}>
                    <Play size={15} fill="currentColor" /> Boot Disc
                  </button>
                  <button type="button" className="emu-ps1-btn" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                    <Archive size={13} /> {backupBusyId === selectedGame.id ? 'Backing up...' : 'MemCard Backup'}
                  </button>
                  <button type="button" className="emu-ps1-btn" onClick={() => onOpenGuide?.(selectedGame)}>
                    <BookOpen size={13} /> Guide
                  </button>
                  <button type="button" className="emu-ps1-btn" onClick={() => onRefetchArtwork?.(selectedGame)}>
                    <ImageIcon size={13} /> Art
                  </button>
                  <button type="button" className="emu-ps1-btn" onClick={() => onOpenDossier?.(selectedGame)}>
                    Dossier
                  </button>
                </div>
              </footer>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
