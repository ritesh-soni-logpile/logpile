import React, { useEffect, useState } from 'react'
import { Disc, Play, Archive, BookOpen, Image as ImageIcon, ArrowLeft, FolderOpen, Clock, HardDrive, Layers, List, Settings } from 'lucide-react'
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

const OZONE_TABS = [
  { id: 'all', label: 'Main Library', Icon: Layers },
  { id: 'playlists', label: 'Playlists (.lpl)', Icon: List },
  { id: 'unplayed', label: 'Never Played', Icon: Disc },
]

export function RetroArchView({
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
  const [tab, setTab] = useState('all')
  const visibleGames = games.filter((g) => {
    if (tab === 'playlists') return getRomExtensionLabel(g) === 'LPL'
    if (tab === 'unplayed') return Number(g.play_time_seconds || 0) < 60
    return true
  })
  const safeIdx = Math.min(selectedIndex, Math.max(0, visibleGames.length - 1))
  const selectedGame = visibleGames[safeIdx] || visibleGames[0] || null
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled Content') : ''
  const sizeBytes = selectedGame ? (selectedGame.install_size_bytes ?? selectedGame.size_bytes ?? 0) : 0
  const heroSrc = selectedGame ? normalizeArtworkUrl(selectedGame.hero_url || selectedGame.cover_url) : null
  const coverSrc = selectedGame ? normalizeArtworkUrl(selectedGame.cover_url || selectedGame.hero_url) : null

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
      if (!visibleGames.length) {
        if (e.key === 'Escape') onBackToHub?.()
        return
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        onSelectIndex((safeIdx + 1) % visibleGames.length)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        onSelectIndex((safeIdx - 1 + visibleGames.length) % visibleGames.length)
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
  }, [visibleGames, safeIdx, selectedGame, onSelectIndex, onLaunch, onBackToHub])

  return (
    <div className="emu-console-root emu-ozone-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-ozone-scrim" />
        </div>
      )}

      <div className="emu-ozone-shell">
        <header className="emu-ozone-topbar">
          <div className="emu-ozone-brand">
            <button type="button" className="emu-ozone-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} /> Emulators
            </button>
            <span className="emu-ozone-title">RetroArch · Ozone</span>
          </div>
          <div className="emu-ozone-controls">
            <input
              type="text"
              className="emu-ozone-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Search playlists & cores..."
            />
            <button type="button" className="emu-ozone-btn" onClick={onOpenSettings}>
              <Settings size={14} /> Core Paths
            </button>
          </div>
        </header>

        {/* Authentic 3-Pane Ozone Layout */}
        <div className="emu-ozone-panes">
          {/* Left Ozone Navigation Rail */}
          <nav className="emu-ozone-nav">
            {OZONE_TABS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`emu-ozone-nav-item ${tab === id ? 'is-selected' : ''}`}
                onClick={() => { setTab(id); onSelectIndex(0) }}
              >
                <Icon size={15} />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          {/* Center Content List */}
          <section className="emu-ozone-content-list">
            {visibleGames.length === 0 ? (
              <div className="emu-ozone-empty">
                <p>{emuConfig?.exePath ? 'No content in this category.' : 'Configure RetroArch in Settings → Emulators.'}</p>
                <button type="button" className="emu-ozone-btn" onClick={onOpenSettings}>Configure Paths</button>
              </div>
            ) : (
              visibleGames.map((g, idx) => {
                const gTitle = g.canonical_title || g.title || 'Untitled'
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`emu-ozone-entry ${idx === safeIdx ? 'is-selected' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch?.(g)}
                  >
                    <span className="emu-ozone-entry-name">{gTitle}</span>
                    <span className="emu-ozone-entry-badge">{getRomExtensionLabel(g)}</span>
                  </button>
                )
              })
            )}
          </section>

          {/* Right Ozone Metadata Sidebar */}
          <aside className="emu-ozone-inspector">
            {selectedGame ? (
              <>
                <div className="emu-ozone-boxart">
                  {coverSrc ? <img src={coverSrc} alt={title} /> : <Disc size={40} />}
                </div>
                <span className="emu-ozone-kicker">RETROARCH · {getRomExtensionLabel(selectedGame)}</span>
                <h2 className="emu-ozone-game-title">{title}</h2>
                <div className="emu-ozone-meta-rows">
                  <div><span>Playtime</span><strong>{formatPlayTime(selectedGame.play_time_seconds)}</strong></div>
                  <div><span>File Size</span><strong>{formatSize(sizeBytes)}</strong></div>
                </div>
                <div className="emu-ozone-actions">
                  <button type="button" className="emu-ozone-run-btn" onClick={() => onLaunch?.(selectedGame)}>
                    <Play size={15} fill="currentColor" /> Run Content
                  </button>
                  <button type="button" className="emu-ozone-btn" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                    <Archive size={13} /> {backupBusyId === selectedGame.id ? 'Backing up...' : 'Backup Saves'}
                  </button>
                  <div className="emu-ozone-sub-actions">
                    <button type="button" className="emu-ozone-btn" onClick={() => onOpenGuide?.(selectedGame)}><BookOpen size={13} /> Guide</button>
                    <button type="button" className="emu-ozone-btn" onClick={() => onRefetchArtwork?.(selectedGame)}><ImageIcon size={13} /> Art</button>
                    <button type="button" className="emu-ozone-btn" onClick={() => onOpenDossier?.(selectedGame)}>Dossier</button>
                  </div>
                </div>
              </>
            ) : (
              <div className="emu-ozone-empty">Select content to inspect.</div>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}
