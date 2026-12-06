import React, { useEffect, useMemo, useState } from 'react'
import { Disc, Play, Archive, BookOpen, Image as ImageIcon, ArrowLeft, FolderOpen, Clock, HardDrive, Star, Gamepad2 } from 'lucide-react'
import { normalizeArtworkUrl } from '../../utils/artworkUrl'
import { getRomExtensionLabel } from '../../utils/emulatorMeta'

const XMB_CATEGORIES = [
  { id: 'all', label: 'UMD / ISO', icon: Disc },
  { id: 'favorites', label: 'Favorites', icon: Star },
  { id: 'playing', label: 'Playing', icon: Gamepad2 },
  { id: 'guides', label: 'Guides', icon: BookOpen },
]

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

export function PpssppXmbView({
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
  const activeCat = XMB_CATEGORIES[catIndex] || XMB_CATEGORIES[0]

  const catGames = useMemo(() => {
    if (activeCat.id === 'favorites') return games.filter((g) => g.is_favorite)
    if (activeCat.id === 'playing') return games.filter((g) => g.status === 'playing' || Number(g.play_time_seconds || 0) > 0)
    if (activeCat.id === 'guides') return games.filter((g) => g.has_guide)
    return games
  }, [games, activeCat.id])

  const safeIndex = Math.min(selectedIndex, Math.max(0, catGames.length - 1))
  const selectedGame = catGames[safeIndex] || null
  const heroSrc = selectedGame ? normalizeArtworkUrl(selectedGame.hero_url || selectedGame.cover_url) : null
  const coverSrc = selectedGame ? normalizeArtworkUrl(selectedGame.cover_url || selectedGame.hero_url) : null

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        setCatIndex((prev) => (prev + 1) % XMB_CATEGORIES.length)
        onSelectIndex(0)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setCatIndex((prev) => (prev - 1 + XMB_CATEGORIES.length) % XMB_CATEGORIES.length)
        onSelectIndex(0)
      } else if (e.key === 'ArrowDown' && catGames.length > 0) {
        e.preventDefault()
        onSelectIndex((safeIndex + 1) % catGames.length)
      } else if (e.key === 'ArrowUp' && catGames.length > 0) {
        e.preventDefault()
        onSelectIndex((safeIndex - 1 + catGames.length) % catGames.length)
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
  }, [catGames.length, safeIndex, selectedGame, onSelectIndex, onLaunch, onBackToHub])

  return (
    <div className="emu-console-root emu-psp-xmb">
      {/* 16:9 Landscape Hero Artwork Backdrop */}
      {heroSrc && (
        <div className="emu-hero-backdrop" aria-hidden="true">
          <img key={heroSrc} src={heroSrc} alt="" className="emu-hero-backdrop-img" />
          <div className="emu-psp-scrim" />
        </div>
      )}

      {/* Flowing Translucent XMB Silk Waves */}
      <svg className="emu-psp-wave" viewBox="0 0 1440 420" preserveAspectRatio="none" aria-hidden="true">
        <path
          className="emu-psp-wave-ribbon w1"
          fill="rgba(255,255,255,0.035)"
          d="M0,210 C280,120 560,290 880,190 C1140,110 1310,230 1440,175 L1440,420 L0,420 Z"
        />
        <path
          className="emu-psp-wave-ribbon w2"
          fill="none"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1.6"
          d="M0,210 C280,120 560,290 880,190 C1140,110 1310,230 1440,175"
        />
        <path
          className="emu-psp-wave-ribbon w3"
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1.2"
          d="M0,255 C340,175 620,320 960,220 C1210,150 1340,260 1440,215"
        />
        <path
          className="emu-psp-wave-ribbon w4"
          fill="none"
          stroke="rgba(255,255,255,0.05)"
          strokeWidth="1"
          d="M0,175 C260,250 580,115 920,205 C1180,275 1330,155 1440,195"
        />
      </svg>

      <div className="emu-psp-shell">
        <header className="emu-psp-header">
          <div className="emu-psp-brand">
            <button type="button" className="emu-console-back-btn" onClick={onBackToHub}>
              <ArrowLeft size={15} />
              <span>Emulators</span>
            </button>
            <div>
              <span className="emu-psp-tag">PLAYSTATION PORTABLE · XROSSMEDIABAR</span>
              <h1 className="emu-psp-heading">PPSSPP</h1>
            </div>
          </div>

          <div className="emu-psp-header-actions">
            <input
              type="text"
              className="emu-console-search"
              placeholder="Filter PSP titles..."
              value={filterQuery}
              onChange={(e) => onFilterChange(e.target.value)}
            />
            <button type="button" className="emu-psp-cfg-btn" onClick={onOpenSettings}>
              <FolderOpen size={14} />
              <span>Configure PPSSPP</span>
            </button>
          </div>
        </header>

        {/* True CrossMediaBar Horizontal Category Row */}
        <div className="emu-psp-xmb-stage">
          <nav className="emu-psp-crossbar" aria-label="XMB Categories">
            {XMB_CATEGORIES.map((cat, idx) => {
              const Icon = cat.icon
              const isActive = idx === catIndex
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`emu-psp-cat ${isActive ? 'is-active' : ''}`}
                  onClick={() => { setCatIndex(idx); onSelectIndex(0) }}
                >
                  <span className="emu-psp-cat-icon"><Icon size={isActive ? 30 : 22} /></span>
                  <span className="emu-psp-cat-label">{cat.label}</span>
                </button>
              )
            })}
          </nav>

          {games.length === 0 ? (
            <div className="emu-psp-empty-float">
              <Disc size={44} className="emu-psp-empty-icon" />
              <h2>No PSP Titles Found</h2>
              <p>
                {emuConfig?.exePath
                  ? 'PPSSPP is detected. Map a PSP ROM folder (.iso, .cso, .chd, .pbp, .m3u) in Settings → Emulators.'
                  : 'Point Logpile to your PPSSPP folder and ROM directory in Settings → Emulators.'}
              </p>
              <button type="button" className="emu-psp-primary-btn" onClick={onOpenSettings}>
                Open Settings → Emulators
              </button>
            </div>
          ) : catGames.length === 0 ? (
            <div className="emu-psp-empty-float">
              <Disc size={36} className="emu-psp-empty-icon" />
              <h2>No Titles in {activeCat.label}</h2>
              <p>Use Left / Right arrows to switch XMB categories.</p>
            </div>
          ) : (
            <div className="emu-psp-xmb-grid">
              {/* Borderless Vertical Stack of Game Banners */}
              <div className="emu-psp-vrail" role="listbox" aria-label="PSP Games">
                {catGames.map((game, idx) => {
                  const isSelected = idx === safeIndex
                  const thumb = normalizeArtworkUrl(game.hero_url || game.cover_url)
                  return (
                    <button
                      key={game.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`emu-psp-vitem ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => onSelectIndex(idx)}
                      onDoubleClick={() => onLaunch?.(game)}
                    >
                      <span className="emu-psp-vbanner">
                        {thumb ? (
                          <img src={thumb} alt="" className="emu-psp-vbanner-img" />
                        ) : (
                          <Disc size={20} />
                        )}
                      </span>
                      <span className="emu-psp-vtext">
                        <span className="emu-psp-vtitle">{game.canonical_title}</span>
                        <span className="emu-psp-vsub">
                          {getRomExtensionLabel(game)} · {formatSize(game.install_size_bytes)}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* Borderless Floating Focused Title Expansion */}
              {selectedGame && (
                <div className="emu-psp-focus-panel">
                  <div className="emu-psp-cover-card">
                    {coverSrc ? (
                      <img src={coverSrc} alt={selectedGame.canonical_title} className="emu-psp-cover-img" />
                    ) : (
                      <div className="emu-psp-cover-placeholder">
                        <Disc size={38} />
                        <span>UMD / ISO</span>
                      </div>
                    )}
                  </div>

                  <div className="emu-psp-detail">
                    <span className="emu-psp-format-badge">{getRomExtensionLabel(selectedGame)} · PSP</span>
                    <h2 className="emu-psp-game-title">{selectedGame.canonical_title}</h2>
                    <div className="emu-psp-meta-row">
                      <span><Clock size={13} /> {formatPlayTime(selectedGame.play_time_seconds)}</span>
                      <span><HardDrive size={13} /> {formatSize(selectedGame.install_size_bytes)}</span>
                      {selectedGame.hltb_main_hours ? <span>HLTB {selectedGame.hltb_main_hours}h</span> : null}
                    </div>
                    <p className="emu-psp-save-line">
                      <Archive size={13} />
                      <span>
                        {selectedGame.save_dir_path
                          ? `SAVEDATA: ${selectedGame.save_dir_path}`
                          : 'No SAVEDATA folder linked (configure in Settings → Emulators)'}
                      </span>
                    </p>

                    <div className="emu-psp-actions">
                      <button
                        type="button"
                        className="emu-psp-primary-btn"
                        onClick={() => onLaunch?.(selectedGame)}
                        disabled={!selectedGame.executable_path}
                      >
                        <Play size={15} fill="currentColor" />
                        <span>Start UMD</span>
                      </button>
                      <button
                        type="button"
                        className="emu-psp-secondary-btn"
                        onClick={() => onBackupSaves?.(selectedGame)}
                        disabled={!selectedGame.save_dir_path || backupBusyId === selectedGame.id}
                      >
                        <Archive size={14} />
                        <span>{backupBusyId === selectedGame.id ? 'Zipping...' : 'Backup Saves'}</span>
                      </button>
                      <button
                        type="button"
                        className="emu-psp-secondary-btn"
                        onClick={() => (selectedGame.has_guide ? onOpenGuide?.(selectedGame) : onOpenDossier?.(selectedGame))}
                      >
                        <BookOpen size={14} />
                        <span>{selectedGame.has_guide ? 'Guide' : 'Dossier'}</span>
                      </button>
                      <button
                        type="button"
                        className="emu-psp-secondary-btn"
                        onClick={() => onRefetchArtwork?.(selectedGame)}
                      >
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
