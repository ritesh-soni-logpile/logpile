import React, { useEffect, useState } from 'react'
import { Disc, Play, Archive, BookOpen, Image as ImageIcon, ArrowLeft, FolderOpen, Clock, HardDrive, Gamepad2, Settings } from 'lucide-react'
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

const PS3_CATEGORIES = [
  { id: 'game', label: 'Game', Icon: Gamepad2 },
  { id: 'pkg', label: 'PKG / PSN', Icon: Disc },
  { id: 'savedata', label: 'Saved Data', Icon: Archive },
  { id: 'settings', label: 'Settings', Icon: Settings },
]

export function Rpcs3Ps3View({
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
  const [catIndex, setCatIndex] = useState(0)
  const activeCat = PS3_CATEGORIES[catIndex] || PS3_CATEGORIES[0]
  const catGames = activeCat.id === 'pkg'
    ? games.filter((g) => getRomExtensionLabel(g) === 'PKG')
    : games
  const safeIdx = Math.min(selectedIndex, Math.max(0, catGames.length - 1))
  const selectedGame = catGames[safeIdx] || catGames[0] || null
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled PS3 Title') : ''
  const sizeBytes = selectedGame ? (selectedGame.install_size_bytes ?? selectedGame.size_bytes ?? 0) : 0
  const heroSrc = selectedGame ? normalizeArtworkUrl(selectedGame.hero_url || selectedGame.cover_url) : null
  const coverSrc = selectedGame ? normalizeArtworkUrl(selectedGame.cover_url || selectedGame.hero_url) : null

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        setCatIndex((p) => (p + 1) % PS3_CATEGORIES.length)
        onSelectIndex(0)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setCatIndex((p) => (p - 1 + PS3_CATEGORIES.length) % PS3_CATEGORIES.length)
        onSelectIndex(0)
      } else if (e.key === 'ArrowDown' && catGames.length) {
        e.preventDefault()
        onSelectIndex((safeIdx + 1) % catGames.length)
      } else if (e.key === 'ArrowUp' && catGames.length) {
        e.preventDefault()
        onSelectIndex((safeIdx - 1 + catGames.length) % catGames.length)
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
  }, [catGames.length, safeIdx, selectedGame, onSelectIndex, onLaunch, onBackToHub])

  return (
    <div className="emu-console-root emu-ps3-xmb-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-ps3-scrim" />
        </div>
      )}

      {/* PS3 Flowing Obsidian Wave */}
      <svg className="emu-ps3-wave-svg" viewBox="0 0 1440 420" preserveAspectRatio="none" aria-hidden="true">
        <path fill="rgba(226,232,240,0.04)" d="M0,240 C320,120 680,320 1040,180 C1240,100 1360,210 1440,160 L1440,420 L0,420 Z" />
        <path fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" d="M0,240 C320,120 680,320 1040,180 C1240,100 1360,210 1440,160" />
      </svg>

      <div className="emu-ps3-shell">
        <header className="emu-ps3-topbar">
          <div className="emu-ps3-brand">
            <button type="button" className="emu-ps3-pill-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} /> Emulators
            </button>
            <span className="emu-ps3-badge">PLAYSTATION 3 · RPCS3 XMB</span>
          </div>
          <div className="emu-ps3-controls">
            <input
              type="text"
              className="emu-ps3-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="Filter XMB..."
            />
            <button type="button" className="emu-ps3-pill-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} /> Paths
            </button>
          </div>
        </header>

        {/* Horizontal XMB Category Bar */}
        <nav className="emu-ps3-xmb-bar">
          {PS3_CATEGORIES.map(({ id, label, Icon }, idx) => (
            <button
              key={id}
              type="button"
              className={`emu-ps3-xmb-cat ${idx === catIndex ? 'is-active' : ''}`}
              onClick={() => {
                if (id === 'settings') onOpenSettings?.()
                else { setCatIndex(idx); onSelectIndex(0) }
              }}
            >
              <span className="emu-ps3-xmb-icon"><Icon size={20} /></span>
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {catGames.length === 0 ? (
          <div className="emu-ps3-empty-center">
            <Disc size={44} />
            <h2>No PlayStation 3 Titles Found</h2>
            <p>{emuConfig?.exePath ? 'RPCS3 detected. Map your PS3 ROM folder (.iso, .bin, .pkg, .self).' : 'Configure RPCS3 in Settings → Emulators.'}</p>
            <button type="button" className="emu-ps3-play-btn" onClick={onOpenSettings}>Open Settings → Emulators</button>
          </div>
        ) : (
          <div className="emu-ps3-xmb-stage">
            <div className="emu-ps3-xmb-column">
              {catGames.map((g, idx) => {
                const gTitle = g.canonical_title || g.title || 'Untitled'
                const thumb = normalizeArtworkUrl(g.cover_url || g.hero_url)
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`emu-ps3-xmb-row ${idx === safeIdx ? 'is-selected' : ''}`}
                    onClick={() => onSelectIndex(idx)}
                    onDoubleClick={() => onLaunch?.(g)}
                  >
                    <span className="emu-ps3-xmb-thumb">
                      {thumb ? <img src={thumb} alt="" /> : <Disc size={18} />}
                    </span>
                    <span className="emu-ps3-xmb-row-title">{gTitle}</span>
                    <span className="emu-ps3-xmb-row-ext">{getRomExtensionLabel(g)}</span>
                  </button>
                )
              })}
            </div>

            {selectedGame && (
              <aside className="emu-ps3-detail-glass">
                <div className="emu-ps3-cover-frame">
                  {coverSrc ? <img src={coverSrc} alt={title} /> : <Disc size={44} />}
                </div>
                <span className="emu-ps3-kicker">PS3 XMB · {getRomExtensionLabel(selectedGame)}</span>
                <h2 className="emu-ps3-title">{title}</h2>
                <div className="emu-ps3-meta">
                  <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                  <span><HardDrive size={13} /> {formatSize(sizeBytes)}</span>
                </div>
                <div className="emu-ps3-actions">
                  <button type="button" className="emu-ps3-play-btn" onClick={() => onLaunch?.(selectedGame)}>
                    <Play size={15} fill="currentColor" /> Boot PS3 Game
                  </button>
                  <button type="button" className="emu-ps3-pill-btn" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                    <Archive size={13} /> {backupBusyId === selectedGame.id ? 'Backing up...' : 'Savedata'}
                  </button>
                  <button type="button" className="emu-ps3-pill-btn" onClick={() => onOpenGuide?.(selectedGame)}><BookOpen size={13} /> Guide</button>
                  <button type="button" className="emu-ps3-pill-btn" onClick={() => onRefetchArtwork?.(selectedGame)}><ImageIcon size={13} /> Art</button>
                  <button type="button" className="emu-ps3-pill-btn" onClick={() => onOpenDossier?.(selectedGame)}>Dossier</button>
                </div>
              </aside>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
