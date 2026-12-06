import React, { useEffect, useMemo, useState } from 'react'
import { HardDrive, Folder, AlertTriangle, CheckCircle2, X, RefreshCw } from 'lucide-react'
import { SourceIcon } from './SourceIcons'

export function formatStorageGb(bytes) {
  return `${(Number(bytes || 0) / (1024 ** 3)).toFixed(1)} GB`
}

export function StorageStackedBar({ totalBytes = 0, byStorefront = [], otherBytes = 0, freeBytes = 0, height = 12 }) {
  const safeTotal = Math.max(1, Number(totalBytes || 0))
  return (
    <div
      style={{
        width: '100%',
        height: `${height}px`,
        borderRadius: '999px',
        overflow: 'hidden',
        display: 'flex',
        background: 'var(--bg-app, rgba(0,0,0,0.28))',
        border: '1px solid var(--border-subtle)',
      }}
    >
      {byStorefront.map((s) => {
        if (!s.bytes || s.bytes <= 0) return null
        const pct = (s.bytes / safeTotal) * 100
        return (
          <div
            key={s.key}
            title={`${s.label}: ${formatStorageGb(s.bytes)} (${s.gameCount} ${s.gameCount === 1 ? 'game' : 'games'})`}
            style={{
              width: `${pct}%`,
              height: '100%',
              backgroundColor: s.color,
              transition: 'width 280ms ease',
            }}
          />
        )
      })}
      {otherBytes > 0 && (
        <div
          title={`Other (Non-Games): ${formatStorageGb(otherBytes)}`}
          style={{
            width: `${(otherBytes / safeTotal) * 100}%`,
            height: '100%',
            backgroundColor: '#ca8a04',
            transition: 'width 280ms ease',
          }}
        />
      )}
      {freeBytes > 0 && (
        <div
          title={`Free: ${formatStorageGb(freeBytes)}`}
          style={{
            width: `${(freeBytes / safeTotal) * 100}%`,
            height: '100%',
            backgroundColor: 'var(--text-muted)',
            opacity: 0.2,
            transition: 'width 280ms ease',
          }}
        />
      )}
    </div>
  )
}

export function StorageLegend({
  byStorefront = [],
  otherBytes = 0,
  freeBytes = 0,
  activeStoreKey = 'all',
  onSelectStoreKey = null,
  compact = false,
}) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: compact ? '10px' : '8px' }}>
      {byStorefront.map((s) => {
        const clickable = typeof onSelectStoreKey === 'function'
        const isActive = clickable && activeStoreKey === s.key
        const Tag = clickable ? 'button' : 'span'
        return (
          <Tag
            key={s.key}
            type={clickable ? 'button' : undefined}
            onClick={clickable ? () => onSelectStoreKey(isActive ? 'all' : s.key) : undefined}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12px',
              padding: clickable ? '4px 8px' : '2px 4px',
              borderRadius: '6px',
              border: isActive
                ? '1px solid var(--accent, #C6A56B)'
                : clickable
                  ? '1px solid var(--border-subtle)'
                  : '1px solid transparent',
              background: isActive ? 'var(--bg-surface-elevated)' : clickable ? 'var(--bg-card)' : 'transparent',
              color: 'var(--text-primary)',
              cursor: clickable ? 'pointer' : 'default',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', color: s.color }}>
              <SourceIcon source={s.key} size={13} />
            </span>
            <span style={{ color: 'var(--text-secondary)' }}>{s.label}</span>
            <strong style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{formatStorageGb(s.bytes)}</strong>
          </Tag>
        )
      })}

      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '2px 4px' }}>
        <Folder size={13} style={{ color: '#ca8a04' }} />
        <span style={{ color: 'var(--text-secondary)' }}>Other</span>
        <strong style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: 'var(--text-primary)' }}>
          {formatStorageGb(otherBytes)}
        </strong>
      </span>

      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '2px 4px' }}>
        <HardDrive size={13} style={{ color: 'var(--text-muted)' }} />
        <span style={{ color: 'var(--text-secondary)' }}>Free</span>
        <strong style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: 'var(--text-primary)' }}>
          {formatStorageGb(freeBytes)}
        </strong>
      </span>
    </div>
  )
}

export function MoveGamesModal({
  isOpen,
  gamesToMove = [],
  sourceDrive = '',
  drives = [],
  onClose,
  onMoved,
}) {
  const [targetDrive, setTargetDrive] = useState('')
  const [launcherStatus, setLauncherStatus] = useState({ checking: true, allClosed: false, runningLaunchers: [] })
  const [manualMode, setManualMode] = useState(false)
  const [closingLaunchers, setClosingLaunchers] = useState(false)
  const [moving, setMoving] = useState(false)
  const [progress, setProgress] = useState(null)
  const [resultError, setResultError] = useState('')

  const candidateDrives = useMemo(
    () => drives.filter((d) => d.drive !== sourceDrive),
    [drives, sourceDrive]
  )

  const totalMoveBytes = useMemo(
    () => gamesToMove.reduce((sum, g) => sum + Number(g.sizeBytes || 0), 0),
    [gamesToMove]
  )

  const storeKeys = useMemo(
    () => [...new Set(gamesToMove.map((g) => g.storeKey).filter(Boolean))],
    [gamesToMove]
  )

  const checkLaunchers = async () => {
    setLauncherStatus((prev) => ({ ...prev, checking: true }))
    try {
      const res = await window.api?.storage?.checkLaunchers?.(storeKeys)
      setLauncherStatus({
        checking: false,
        allClosed: Boolean(res?.allClosed),
        runningLaunchers: res?.runningLaunchers || [],
      })
    } catch {
      setLauncherStatus({ checking: false, allClosed: true, runningLaunchers: [] })
    }
  }

  useEffect(() => {
    if (!isOpen) return
    setManualMode(false)
    setMoving(false)
    setProgress(null)
    setResultError('')
    const firstFitting = candidateDrives.find((d) => d.freeBytes >= totalMoveBytes + (256 * 1024 * 1024))
    setTargetDrive((firstFitting || candidateDrives[0])?.drive || '')
    checkLaunchers()
  }, [isOpen, sourceDrive, gamesToMove.length])

  useEffect(() => {
    if (!isOpen) return undefined
    const unsub = window.api?.storage?.onMoveProgress?.((prog) => {
      setProgress(prog)
    })
    return () => unsub?.()
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return undefined
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !moving) {
        e.stopPropagation()
        onClose?.()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, moving, onClose])

  if (!isOpen) return null

  const srcDriveObj = drives.find((d) => d.drive === sourceDrive)
  const dstDriveObj = drives.find((d) => d.drive === targetDrive)
  const bufferBytes = 256 * 1024 * 1024
  const hasEnoughSpace = Boolean(dstDriveObj && dstDriveObj.freeBytes >= totalMoveBytes + bufferBytes)
  const runningNames = launcherStatus.runningLaunchers.map((l) => l.launcherName).join(', ')

  const handleAutoClose = async () => {
    setClosingLaunchers(true)
    setResultError('')
    try {
      const res = await window.api?.storage?.closeLaunchers?.(storeKeys)
      setLauncherStatus({
        checking: false,
        allClosed: Boolean(res?.allClosed),
        runningLaunchers: res?.runningLaunchers || [],
      })
      if (!res?.allClosed) {
        setManualMode(true)
        setResultError('Some launcher background processes did not exit automatically. Please close them manually from your system tray and click Re-check.')
      }
    } catch (err) {
      setResultError(err?.message || 'Could not close launcher automatically.')
    } finally {
      setClosingLaunchers(false)
    }
  }

  const handleStartMove = async () => {
    if (moving || !hasEnoughSpace || !launcherStatus.allClosed) return
    setMoving(true)
    setResultError('')
    setProgress({ phase: 'copying', percent: 5, title: gamesToMove[0]?.title || 'Games' })

    try {
      const res = await window.api?.storage?.moveGames?.({
        gameIds: gamesToMove.map((g) => g.id),
        targetDrive,
      })
      if (res?.failedCount > 0) {
        const failed = (res.results || []).filter((r) => !r.success).map((r) => r.error).filter(Boolean)
        setResultError(failed[0] || `${res.failedCount} game(s) could not be moved.`)
        if (res.movedCount > 0 && onMoved) await onMoved(res)
      } else {
        if (onMoved) await onMoved(res)
        onClose()
      }
    } catch (err) {
      setResultError(err?.message || 'Move failed.')
    } finally {
      setMoving(false)
    }
  }

  return (
    <div
      className="storage-move-modal"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1300,
        background: 'rgba(0, 0, 0, 0.72)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={() => { if (!moving) onClose() }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '540px',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          borderRadius: '14px',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
              Move {gamesToMove.length === 1 ? `"${gamesToMove[0].title}"` : `${gamesToMove.length} Games`}
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-secondary)' }}>
              Moving {formatStorageGb(totalMoveBytes)} from {sourceDrive} without losing saves or breaking launcher detection.
            </p>
          </div>
          <button
            type="button"
            className="outline-button"
            style={{ width: '30px', height: '30px', padding: 0 }}
            disabled={moving}
            onClick={onClose}
            aria-label="Close move modal"
          >
            <X size={14} />
          </button>
        </div>

        {/* Destination Drive Selection */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
            1. Choose destination drive
          </span>
          {candidateDrives.length === 0 ? (
            <div style={{ padding: '12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '12px', color: 'var(--text-secondary)' }}>
              Only one drive detected on this PC. Connect or mount another drive to move games.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {candidateDrives.map((d) => {
                const fits = d.freeBytes >= totalMoveBytes + bufferBytes
                const selected = d.drive === targetDrive
                return (
                  <button
                    key={d.drive}
                    type="button"
                    disabled={!fits || moving}
                    onClick={() => setTargetDrive(d.drive)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: selected ? '1px solid var(--accent, #C6A56B)' : '1px solid var(--border-subtle)',
                      background: selected ? 'var(--bg-surface-elevated)' : 'var(--bg-card)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      cursor: fits && !moving ? 'pointer' : 'not-allowed',
                      opacity: fits ? 1 : 0.45,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {d.label} ({d.drive})
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                        {fits ? 'Enough free space available' : 'Not enough free space'}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                      <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {formatStorageGb(d.freeBytes)} free
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        of {formatStorageGb(d.totalBytes)}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Before -> After Free Space Preview */}
        {dstDriveObj && srcDriveObj && hasEnoughSpace && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-app, rgba(0,0,0,0.18))',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              fontSize: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)' }}>{srcDriveObj.drive} free space:</span>
              <strong style={{ color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                {formatStorageGb(srcDriveObj.freeBytes)} &rarr; {formatStorageGb(srcDriveObj.freeBytes + totalMoveBytes)}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)' }}>{dstDriveObj.drive} free space:</span>
              <strong style={{ color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                {formatStorageGb(dstDriveObj.freeBytes)} &rarr; {formatStorageGb(Math.max(0, dstDriveObj.freeBytes - totalMoveBytes))}
              </strong>
            </div>
          </div>
        )}

        {/* Consent-First Launcher Shutdown Gate */}
        {!launcherStatus.checking && !launcherStatus.allClosed ? (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '10px',
              border: '1px solid rgba(245, 158, 11, 0.45)',
              background: 'rgba(245, 158, 11, 0.08)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              fontSize: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
              <AlertTriangle size={16} style={{ color: '#f59e0b', flexShrink: 0, marginTop: '2px' }} />
              <div>
                <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: '2px' }}>
                  {runningNames} must be turned off before moving
                </strong>
                <span style={{ color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  If the launcher stays open while files move, it may overwrite the path or show your game as uninstalled.
                </span>
              </div>
            </div>

            {!manualMode ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <button
                  type="button"
                  className="primary-button"
                  disabled={closingLaunchers}
                  onClick={handleAutoClose}
                >
                  {closingLaunchers ? 'Closing...' : `Close ${runningNames} for me`}
                </button>
                <button
                  type="button"
                  className="outline-button"
                  disabled={closingLaunchers}
                  onClick={() => setManualMode(true)}
                >
                  I&apos;ll close it myself
                </button>
              </div>
            ) : (
              <div
                style={{
                  padding: '10px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-card)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>
                  Close {runningNames} from your taskbar/system tray (Logpile won&apos;t touch your processes).
                </span>
                <button
                  type="button"
                  className="primary-button"
                  onClick={checkLaunchers}
                >
                  <RefreshCw size={12} /> I closed it — Re-check
                </button>
              </div>
            )}
          </div>
        ) : (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              border: '1px solid rgba(52, 211, 153, 0.35)',
              background: 'rgba(52, 211, 153, 0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              fontSize: '12px',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-primary)' }}>
              <CheckCircle2 size={14} style={{ color: '#34d399' }} />
              {launcherStatus.checking
                ? 'Checking running launchers...'
                : 'Launchers closed — safe to copy, verify integrity, and update paths.'}
            </span>
          </div>
        )}

        {/* Live Progress */}
        {progress && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                {progress.phase === 'copying' && `Copying ${progress.title || 'files'}...`}
                {progress.phase === 'verifying' && 'Verifying every file arrived intact...'}
                {progress.phase === 'updating' && 'Updating storefront launcher path...'}
                {progress.phase === 'cleaning' && 'Cleaning up old copy...'}
                {progress.phase === 'complete' && 'Move complete!'}
              </span>
              <span style={{ color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
                {progress.percent || 0}%
              </span>
            </div>
            <div
              style={{
                width: '100%',
                height: '8px',
                borderRadius: '999px',
                overflow: 'hidden',
                background: 'var(--bg-app, rgba(0,0,0,0.25))',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div
                style={{
                  width: `${progress.percent || 0}%`,
                  height: '100%',
                  background: 'var(--accent, #C6A56B)',
                  transition: 'width 180ms ease',
                }}
              />
            </div>
          </div>
        )}

        {resultError && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '8px',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              background: 'rgba(239, 68, 68, 0.08)',
              color: '#f87171',
              fontSize: '12px',
            }}
          >
            {resultError}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', paddingTop: '4px' }}>
          <button type="button" className="outline-button" disabled={moving} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="primary-button"
            disabled={moving || !hasEnoughSpace || !launcherStatus.allClosed || launcherStatus.checking}
            onClick={handleStartMove}
          >
            {moving ? 'Moving...' : 'Start Safe Move'}
          </button>
        </div>
      </div>
    </div>
  )
}
