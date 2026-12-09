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

export function AltirraView({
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
  const title = selectedGame ? (selectedGame.canonical_title || selectedGame.title || 'Untitled Atari Disk') : ''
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
    <div className="emu-console-root emu-800xl-root">
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-800xl-scrim" />
        </div>
      )}

      <div className="emu-800xl-shell">
        {/* Cream & Brown Atari 800XL Top Bezel + Silver Function Keys */}
        <header className="emu-800xl-fascia">
          <div className="emu-800xl-brand">
            <button type="button" className="emu-800xl-silver-key" onClick={onBackToHub}>
              <ArrowLeft size={14} /> RESET / BACK
            </button>
            <div>
              <span className="emu-800xl-kicker">ATARI 800XL / 5200 · SIO DRIVE</span>
              <h1 className="emu-800xl-heading">Altirra Computer Deck</h1>
            </div>
          </div>
          <div className="emu-800xl-fn-keys">
            <input
              type="text"
              className="emu-800xl-search"
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
              placeholder="DIR D1:..."
            />
            <button type="button" className="emu-800xl-silver-key" onClick={onOpenSettings}>
              <FolderOpen size={14} /> OPTION · PATHS
            </button>
          </div>
        </header>

        {games.length === 0 ? (
          <div className="emu-800xl-empty-center">
            <Disc size={44} />
            <h2>D1: DRIVE EMPTY</h2>
            <p>{emuConfig?.exePath ? 'Altirra detected. Map your Atari 800/5200 ROMs (.atr, .xex, .a52).' : 'Configure Altirra in Settings → Emulators.'}</p>
            <button type="button" className="emu-800xl-start-key" onClick={onOpenSettings}>Configure Drives</button>
          </div>
        ) : (
          <div className="emu-800xl-workspace">
            {/* Amber BASIC/DOS Disk Directory */}
            <div className="emu-800xl-dos-list">
              <div className="emu-800xl-dos-head">
                <span>D1: DISK &amp; CART DIRECTORY</span>
                <span>{games.length} FILES</span>
              </div>
              <div className="emu-800xl-dos-rows">
                {games.map((g, idx) => {
                  const gTitle = g.canonical_title || g.title || 'Untitled'
                  return (
                    <button
                      key={g.id}
                      type="button"
                      className={`emu-800xl-dos-row ${idx === selectedIndex ? 'is-selected' : ''}`}
                      onClick={() => onSelectIndex(idx)}
                      onDoubleClick={() => onLaunch?.(g)}
                    >
                      <span className="emu-800xl-dos-idx">{String(idx + 1).padStart(2, '0')}</span>
                      <span className="emu-800xl-dos-name">{gTitle}</span>
                      <span className="emu-800xl-dos-ext">{getRomExtensionLabel(g)}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {selectedGame && (
              <aside className="emu-800xl-bay">
                <div className="emu-800xl-bay-cover">
                  {coverSrc ? <img src={coverSrc} alt={title} /> : <Disc size={40} />}
                </div>
                <span className="emu-800xl-bay-tag">ATARI XL/5200 · {getRomExtensionLabel(selectedGame)}</span>
                <h2 className="emu-800xl-bay-title">{title}</h2>
                <div className="emu-800xl-bay-meta">
                  <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                  <span><HardDrive size={13} /> {formatSize(sizeBytes)}</span>
                </div>
                <div className="emu-800xl-bay-keys">
                  <button type="button" className="emu-800xl-start-key" onClick={() => onLaunch?.(selectedGame)}>
                    <Play size={15} fill="currentColor" /> START · BOOT DISK
                  </button>
                  <button type="button" className="emu-800xl-silver-key" onClick={() => onBackupSaves?.(selectedGame)} disabled={backupBusyId === selectedGame.id}>
                    <Archive size={13} /> {backupBusyId === selectedGame.id ? 'SAVING...' : 'BACKUP'}
                  </button>
                  <button type="button" className="emu-800xl-silver-key" onClick={() => onOpenGuide?.(selectedGame)}>
                    <BookOpen size={13} /> GUIDE
                  </button>
                  <button type="button" className="emu-800xl-silver-key" onClick={() => onRefetchArtwork?.(selectedGame)}>
                    <ImageIcon size={13} /> ART
                  </button>
                  <button type="button" className="emu-800xl-silver-key" onClick={() => onOpenDossier?.(selectedGame)}>
                    DOSSIER
                  </button>
                </div>
              </aside>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
