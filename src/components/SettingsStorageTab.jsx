import React, { useEffect, useMemo, useState, useCallback } from 'react'
import { HardDrive, RefreshCw, Search, ArrowRightLeft, X } from 'lucide-react'
import { SourceIcon } from './SourceIcons'
import {
  formatStorageGb,
  StorageStackedBar,
  StorageLegend,
  MoveGamesModal,
} from './StorageShared'

export function SettingsStorageTab({ initialDrive = null, onLibraryRefresh = null }) {
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedDrive, setSelectedDrive] = useState(initialDrive || '')
  const [storeFilter, setStoreFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [moveModalGames, setMoveModalGames] = useState(null)
  const [notice, setNotice] = useState('')

  const loadStorage = useCallback(async (forceRefresh = false) => {
    setLoading(true)
    setError('')
    try {
      const data = await window.api?.storage?.getOverview?.(forceRefresh ? { forceRefresh: true } : undefined)
      if (data && Array.isArray(data.drives)) {
        setOverview(data)
        setSelectedDrive((prev) => {
          if (initialDrive && data.drives.some((d) => d.drive === initialDrive)) return initialDrive
          if (prev && data.drives.some((d) => d.drive === prev)) return prev
          return data.drives[0]?.drive || ''
        })
      } else {
        setError('Could not load drive storage details.')
      }
    } catch (err) {
      setError(err?.message || 'Could not load storage overview.')
    } finally {
      setLoading(false)
    }
  }, [initialDrive])

  useEffect(() => {
    loadStorage(false)
  }, [loadStorage])

  useEffect(() => {
    if (initialDrive && overview?.drives?.some((d) => d.drive === initialDrive)) {
      setSelectedDrive(initialDrive)
      setStoreFilter('all')
      setSelectedIds(new Set())
    }
  }, [initialDrive, overview])

  const activeDriveObj = useMemo(
    () => (overview?.drives || []).find((d) => d.drive === selectedDrive) || overview?.drives?.[0] || null,
    [overview, selectedDrive]
  )

  const filteredGames = useMemo(() => {
    if (!activeDriveObj) return []
    const q = searchQuery.trim().toLowerCase()
    return (activeDriveObj.games || []).filter((g) => {
      if (storeFilter !== 'all' && g.storeKey !== storeFilter) return false
      if (q && !g.title.toLowerCase().includes(q) && !g.storeLabel.toLowerCase().includes(q)) return false
      return true
    })
  }, [activeDriveObj, storeFilter, searchQuery])

  const selectedGamesList = useMemo(
    () => (activeDriveObj?.games || []).filter((g) => selectedIds.has(g.id)),
    [activeDriveObj, selectedIds]
  )

  const toggleSelection = (gameId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(gameId)) next.delete(gameId)
      else next.add(gameId)
      return next
    })
  }

  const handleMoved = async (res) => {
    setSelectedIds(new Set())
    await loadStorage()
    if (onLibraryRefresh) await onLibraryRefresh()
    if (res?.movedCount > 0) {
      setNotice(`Moved ${res.movedCount} ${res.movedCount === 1 ? 'game' : 'games'} safely with zero data loss.`)
      setTimeout(() => setNotice(''), 5000)
    }
  }

  return (
    <div className="settings-tab-pane">
      {/* Steam-style Clean Drive Selector + Stacked Bar */}
      <div className="settings-card">
        <div className="settings-card-header" style={{ alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <HardDrive size={16} style={{ color: 'var(--accent, #C6A56B)' }} />
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>Drive:</span>
            <select
              value={activeDriveObj?.drive || ''}
              onChange={(e) => {
                setSelectedDrive(e.target.value)
                setStoreFilter('all')
                setSelectedIds(new Set())
              }}
              disabled={!overview?.drives?.length}
              style={{
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid var(--border-strong)',
                background: 'var(--bg-surface-elevated)',
                color: 'var(--text-primary)',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {(overview?.drives || []).map((d) => (
                <option key={d.drive} value={d.drive}>
                  {d.label} ({d.drive}){d.isOsDrive ? ' ★' : ''} — {formatStorageGb(d.freeBytes)} free
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {activeDriveObj && (
              <span style={{ fontSize: '12px', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'var(--text-primary)' }}>
                {formatStorageGb(activeDriveObj.freeBytes)} FREE OF {formatStorageGb(activeDriveObj.totalBytes)}
              </span>
            )}
            <button
              type="button"
              className="outline-button"
              onClick={() => loadStorage(true)}
              disabled={loading}
              title="Refresh drive storage"
              style={{ height: '30px', padding: '0 10px' }}
            >
              <RefreshCw size={12} className={loading ? 'spin-icon' : undefined} /> Refresh
            </button>
          </div>
        </div>

        {loading && !overview ? (
          <div style={{ padding: '20px 0', fontSize: '12px', color: 'var(--text-secondary)' }}>
            Scanning drives and launcher storage...
          </div>
        ) : error ? (
          <div style={{ padding: '12px', fontSize: '12px', color: '#f87171' }}>{error}</div>
        ) : activeDriveObj ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <StorageStackedBar
              totalBytes={activeDriveObj.totalBytes}
              byStorefront={activeDriveObj.byStorefront}
              otherBytes={activeDriveObj.otherBytes}
              freeBytes={activeDriveObj.freeBytes}
              height={14}
            />
            <StorageLegend
              byStorefront={activeDriveObj.byStorefront}
              otherBytes={activeDriveObj.otherBytes}
              freeBytes={activeDriveObj.freeBytes}
              activeStoreKey={storeFilter}
              onSelectStoreKey={setStoreFilter}
            />
          </div>
        ) : (
          <div style={{ padding: '12px', fontSize: '12px', color: 'var(--text-secondary)' }}>
            No storage drives detected.
          </div>
        )}
      </div>

      {notice && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '10px',
            border: '1px solid rgba(52, 211, 153, 0.4)',
            background: 'rgba(52, 211, 153, 0.1)',
            color: '#34d399',
            fontSize: '12px',
            fontWeight: 600,
          }}
        >
          {notice}
        </div>
      )}

      {/* Clean Games List & Move Controls */}
      {activeDriveObj && (
        <div className="settings-card" style={{ gap: '12px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '0 10px',
                  height: '32px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-app, rgba(0,0,0,0.2))',
                }}
              >
                <Search size={13} style={{ color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search games on ${activeDriveObj.drive}...`}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                    width: '185px',
                  }}
                />
              </div>

              {storeFilter !== 'all' && (
                <button
                  type="button"
                  className="outline-button"
                  style={{ height: '30px', padding: '0 10px', borderColor: 'var(--accent, #C6A56B)' }}
                  onClick={() => setStoreFilter('all')}
                >
                  <SourceIcon source={storeFilter} size={13} />
                  <span>Clear Filter</span>
                  <X size={12} />
                </button>
              )}
            </div>

            <button
              type="button"
              className="primary-button"
              disabled={selectedGamesList.length === 0}
              onClick={() => setMoveModalGames(selectedGamesList)}
            >
              <ArrowRightLeft size={13} />
              <span>Move Selected ({selectedGamesList.length})</span>
            </button>
          </div>

          <div
            style={{
              border: '1px solid var(--border-subtle)',
              borderRadius: '10px',
              overflow: 'hidden',
              background: 'var(--bg-app, rgba(0,0,0,0.15))',
            }}
          >
            {filteredGames.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', fontSize: '12px', color: 'var(--text-secondary)' }}>
                No installed games found on {activeDriveObj.drive} for this filter.
              </div>
            ) : (
              filteredGames.map((g, idx) => {
                const checked = selectedIds.has(g.id)
                return (
                  <div
                    key={g.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      padding: '10px 14px',
                      borderTop: idx > 0 ? '1px solid var(--border-subtle)' : 'none',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '1 1 260px' }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelection(g.id)}
                        style={{ width: '15px', height: '15px', cursor: 'pointer', accentColor: 'var(--accent, #C6A56B)' }}
                      />
                      <span
                        title={g.storeLabel}
                        style={{
                          width: '28px',
                          height: '28px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-card)',
                          color: g.storeColor,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <SourceIcon source={g.storeKey} size={14} />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: '13px', color: 'var(--text-primary)' }}>{g.title}</strong>
                          <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                            &middot; {g.storeLabel} ({g.moveMethodLabel})
                          </span>
                        </div>
                        <div
                          title={g.installPath}
                          style={{
                            fontSize: '11px',
                            color: 'var(--text-muted)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            maxWidth: '460px',
                          }}
                        >
                          {g.installPath}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
                      <strong style={{ fontSize: '12px', fontVariantNumeric: 'tabular-nums', color: 'var(--text-primary)' }}>
                        {formatStorageGb(g.sizeBytes)}
                      </strong>
                      <button
                        type="button"
                        className="outline-button"
                        style={{ height: '30px', padding: '0 12px' }}
                        onClick={() => setMoveModalGames([g])}
                      >
                        Move
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}

      <MoveGamesModal
        isOpen={Boolean(moveModalGames && moveModalGames.length > 0)}
        gamesToMove={moveModalGames || []}
        sourceDrive={activeDriveObj?.drive || ''}
        drives={overview?.drives || []}
        onClose={() => setMoveModalGames(null)}
        onMoved={handleMoved}
      />
    </div>
  )
}
