import React, { useEffect, useMemo, useState } from 'react'
import {
  Cpu, FolderOpen, FolderPlus, Play, RefreshCw, Trash2, Archive,
  CheckCircle2, AlertCircle, Search, ChevronDown, ChevronRight, Disc,
} from 'lucide-react'
import { EMULATOR_CONSOLES } from '../utils/emulatorMeta'

function mergeFolders(existingFolders = [], detectedFolders = []) {
  const merged = Array.isArray(existingFolders) ? [...existingFolders] : []
  for (const df of Array.isArray(detectedFolders) ? detectedFolders : []) {
    if (!merged.some((f) => f.toLowerCase() === df.toLowerCase())) {
      merged.push(df)
    }
  }
  return merged
}

export function SettingsEmulatorsTab({ onRefresh }) {
  const [config, setConfig] = useState({ rootDir: '', romsRootDir: '', emulators: {} })
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [emuFilter, setEmuFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [expandedIds, setExpandedIds] = useState(() => new Set())

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const cfg = await window.api?.emulators?.getConfig?.()
        if (!cancelled && cfg && typeof cfg === 'object') {
          setConfig({ romsRootDir: '', ...cfg })
        }
      } catch {}
      if (!cancelled) setLoading(false)
    })()
    return () => { cancelled = true }
  }, [])

  const updateEmuField = (emuId, patch) => {
    setConfig((prev) => ({
      ...prev,
      emulators: {
        ...(prev.emulators || {}),
        [emuId]: {
          id: emuId,
          exePath: '',
          romFolders: [],
          saveDir: '',
          extraArgs: '',
          enabled: true,
          ...(prev.emulators?.[emuId] || {}),
          ...patch,
        },
      },
    }))
  }

  const runMasterEmulatorDetection = async (targetRoot) => {
    setBusy(true)
    setStatusMsg('Scanning folder across all 25 supported emulators...')
    try {
      const res = await window.api?.emulators?.detectInRoot?.(targetRoot, {
        romsRootDir: config.romsRootDir || '',
      })
      const detected = res?.detected || {}
      const nextEmulators = { ...(config.emulators || {}) }
      let foundCount = 0

      for (const emu of EMULATOR_CONSOLES) {
        const hit = detected[emu.id]
        const existing = nextEmulators[emu.id] || { id: emu.id, exePath: '', romFolders: [], saveDir: '', extraArgs: '', enabled: true }
        if (hit) {
          foundCount += 1
          nextEmulators[emu.id] = {
            ...existing,
            exePath: hit.exePath || existing.exePath,
            saveDir: hit.saveDir || existing.saveDir,
            romFolders: mergeFolders(existing.romFolders, hit.romFolders),
          }
        }
      }

      const nextCfg = {
        ...config,
        rootDir: res?.rootDir || targetRoot,
        emulators: nextEmulators,
      }
      const saved = await window.api?.emulators?.saveConfig?.(nextCfg)
      setConfig(saved || nextCfg)
      setStatusMsg(foundCount > 0 ? `Detected ${foundCount} emulator(s) and linked save folders.` : 'No supported emulators found in that folder.')
      await onRefresh?.()
    } catch (err) {
      setStatusMsg(err?.message || 'Could not scan emulator root folder.')
    } finally {
      setBusy(false)
    }
  }

  const handleBrowseRootAndDetect = async () => {
    try {
      const folder = await window.api?.scanner?.chooseFolder?.()
      if (!folder) return
      await runMasterEmulatorDetection(folder)
    } catch {}
  }

  const handleDetectCurrentRoot = async () => {
    if (!config.rootDir) {
      await handleBrowseRootAndDetect()
      return
    }
    await runMasterEmulatorDetection(config.rootDir)
  }

  const runMasterRomsDetection = async (targetRomsRoot) => {
    setBusy(true)
    setStatusMsg('Mapping console ROM subfolders across all 25 emulators...')
    try {
      const res = await window.api?.emulators?.detectRomsInRoot?.(targetRomsRoot)
      const byEmu = res?.romFoldersByEmulator || {}
      const nextEmulators = { ...(config.emulators || {}) }
      let mappedCount = 0

      for (const emu of EMULATOR_CONSOLES) {
        const hits = byEmu[emu.id]
        if (hits && hits.length > 0) {
          mappedCount += 1
          const existing = nextEmulators[emu.id] || { id: emu.id, exePath: '', romFolders: [], saveDir: '', extraArgs: '', enabled: true }
          nextEmulators[emu.id] = {
            ...existing,
            romFolders: mergeFolders(existing.romFolders, hits),
          }
        }
      }

      const nextCfg = {
        ...config,
        romsRootDir: res?.romsRootDir || targetRomsRoot,
        emulators: nextEmulators,
      }
      const saved = await window.api?.emulators?.saveConfig?.(nextCfg)
      setConfig(saved || nextCfg)
      setStatusMsg(mappedCount > 0 ? `Mapped ROM folders for ${mappedCount} emulator(s) from ${res?.romsRootDir || targetRomsRoot}.` : 'No matching console ROM subfolders found in that folder.')
      await onRefresh?.()
    } catch (err) {
      setStatusMsg(err?.message || 'Could not scan ROMs root folder.')
    } finally {
      setBusy(false)
    }
  }

  const handleBrowseRomsRootAndDetect = async () => {
    try {
      const folder = await window.api?.scanner?.chooseFolder?.()
      if (!folder) return
      await runMasterRomsDetection(folder)
    } catch {}
  }

  const handleDetectCurrentRomsRoot = async () => {
    if (!config.romsRootDir) {
      await handleBrowseRomsRootAndDetect()
      return
    }
    await runMasterRomsDetection(config.romsRootDir)
  }

  const handleBrowseExe = async (emuId) => {
    try {
      const exe = await window.api?.games?.chooseExecutable?.()
      if (!exe) return
      updateEmuField(emuId, { exePath: exe })
    } catch {}
  }

  const handleAddRomFolder = async (emuId) => {
    try {
      const folder = await window.api?.scanner?.chooseFolder?.()
      if (!folder) return
      const current = config.emulators?.[emuId]?.romFolders || []
      if (!current.some((f) => f.toLowerCase() === folder.toLowerCase())) {
        updateEmuField(emuId, { romFolders: [...current, folder] })
      }
    } catch {}
  }

  const handleRemoveRomFolder = (emuId, folderToRemove) => {
    const current = config.emulators?.[emuId]?.romFolders || []
    updateEmuField(emuId, { romFolders: current.filter((f) => f !== folderToRemove) })
  }

  const handleBrowseSaveDir = async (emuId) => {
    try {
      const folder = await window.api?.scanner?.chooseFolder?.()
      if (!folder) return
      updateEmuField(emuId, { saveDir: folder })
    } catch {}
  }

  const handleSaveAndScan = async () => {
    setBusy(true)
    setStatusMsg('Saving emulator paths, linking save folders, and scanning ROMs...')
    try {
      const saved = await window.api?.emulators?.saveConfig?.(config)
      if (saved) setConfig(saved)
      const res = await window.api?.emulators?.scanRoms?.(saved || config)
      await onRefresh?.()
      setStatusMsg(`Scan complete: ${res?.scanned || 0} ROMs indexed (${res?.created || 0} new, ${res?.updated || 0} updated, ${res?.removed || 0} removed).`)
    } catch (err) {
      setStatusMsg(err?.message || 'Failed to save and scan emulators.')
    } finally {
      setBusy(false)
    }
  }

  const toggleExpanded = (emuId) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(emuId)) next.delete(emuId)
      else next.add(emuId)
      return next
    })
  }

  const filteredConsoles = useMemo(() => {
    const q = emuFilter.trim().toLowerCase()
    return EMULATOR_CONSOLES.filter((emu) => {
      const cfg = config.emulators?.[emu.id] || {}
      const hasExe = Boolean(cfg.exePath)
      const hasRoms = Array.isArray(cfg.romFolders) && cfg.romFolders.length > 0
      if (statusFilter === 'configured' && !hasExe && !hasRoms) return false
      if (statusFilter === 'missing' && hasExe) return false
      if (!q) return true
      return (
        emu.name.toLowerCase().includes(q)
        || emu.consoleName.toLowerCase().includes(q)
        || (emu.shortConsole || '').toLowerCase().includes(q)
      )
    })
  }, [emuFilter, statusFilter, config.emulators])

  const configuredCount = useMemo(
    () => EMULATOR_CONSOLES.filter((e) => Boolean(config.emulators?.[e.id]?.exePath)).length,
    [config.emulators],
  )

  if (loading) {
    return <div className="settings-card"><p className="text-sm opacity-70">Loading emulator configuration...</p></div>
  }

  return (
    <div className="space-y-4">
      {/* Master Selectors Card */}
      <div className="settings-card space-y-3">
        <div>
          <h3 className="settings-card-title">Master Emulator &amp; ROM Folders</h3>
          <p className="settings-card-desc">
            Pick your master Emulators folder (for all 25 executables &amp; saves) and/or a separate master ROMs folder (for console subfolders like \PS2, \GBA, \Switch). Individual overrides are below.
          </p>
        </div>

        {/* Master Emulators Root */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-xs">
          <div className="min-w-0 flex-1">
            <div className="font-semibold opacity-90">Master Emulators Root</div>
            <div className="truncate opacity-70">
              {config.rootDir || 'No emulators root folder selected'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button type="button" className="outline-button whitespace-nowrap shrink-0" onClick={handleBrowseRootAndDetect} disabled={busy}>
              <FolderOpen size={14} />
              <span>Choose Emulators Root</span>
            </button>
            {config.rootDir && (
              <button type="button" className="outline-button whitespace-nowrap shrink-0" onClick={handleDetectCurrentRoot} disabled={busy}>
                <Search size={14} />
                <span>Re-Detect Exes</span>
              </button>
            )}
          </div>
        </div>

        {/* Master ROMs Root */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-xs">
          <div className="min-w-0 flex-1">
            <div className="font-semibold opacity-90">Master ROMs Root</div>
            <div className="truncate opacity-70">
              {config.romsRootDir || 'Optional separate ROMs root folder (e.g. D:\\ROMs)'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button type="button" className="outline-button whitespace-nowrap shrink-0" onClick={handleBrowseRomsRootAndDetect} disabled={busy}>
              <Disc size={14} />
              <span>Choose ROMs Root</span>
            </button>
            {config.romsRootDir && (
              <button type="button" className="outline-button whitespace-nowrap shrink-0" onClick={handleDetectCurrentRomsRoot} disabled={busy}>
                <Search size={14} />
                <span>Re-Map ROMs</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-xs opacity-75">
            {configuredCount} / {EMULATOR_CONSOLES.length} emulators mapped
          </span>
          <button
            type="button"
            className="primary-button whitespace-nowrap shrink-0"
            onClick={handleSaveAndScan}
            disabled={busy}
          >
            <RefreshCw size={14} className={busy ? 'animate-spin' : ''} />
            <span>{busy ? 'Scanning...' : 'Save & Scan ROMs'}</span>
          </button>
        </div>

        {statusMsg && (
          <p className="text-xs font-medium opacity-85">{statusMsg}</p>
        )}
      </div>

      {/* Individual Emulator Overrides Header & Filter */}
      <div className="settings-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              className="settings-input text-xs w-56"
              placeholder="Filter emulators or consoles..."
              value={emuFilter}
              onChange={(e) => setEmuFilter(e.target.value)}
            />
            <button
              type="button"
              className={`outline-button text-xs ${statusFilter === 'all' ? 'border-white/40 bg-white/10' : ''}`}
              onClick={() => setStatusFilter('all')}
            >
              All ({EMULATOR_CONSOLES.length})
            </button>
            <button
              type="button"
              className={`outline-button text-xs ${statusFilter === 'configured' ? 'border-white/40 bg-white/10' : ''}`}
              onClick={() => setStatusFilter('configured')}
            >
              Configured ({configuredCount})
            </button>
            <button
              type="button"
              className={`outline-button text-xs ${statusFilter === 'missing' ? 'border-white/40 bg-white/10' : ''}`}
              onClick={() => setStatusFilter('missing')}
            >
              Missing Exe
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="outline-button text-xs"
              onClick={() => setExpandedIds(new Set(filteredConsoles.map((e) => e.id)))}
            >
              Expand All
            </button>
            <button
              type="button"
              className="outline-button text-xs"
              onClick={() => setExpandedIds(new Set())}
            >
              Collapse All
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Per-Emulator Cards */}
      {filteredConsoles.map((emu) => {
        const cfg = config.emulators?.[emu.id] || { exePath: '', romFolders: [], saveDir: '', extraArgs: '' }
        const hasExe = Boolean(cfg.exePath)
        const hasSave = Boolean(cfg.saveDir)
        const romCount = Array.isArray(cfg.romFolders) ? cfg.romFolders.length : 0
        const isExpanded = expandedIds.has(emu.id)

        return (
          <div key={emu.id} className="settings-card space-y-3">
            <button
              type="button"
              className="flex w-full flex-wrap items-center justify-between gap-2 text-left"
              onClick={() => toggleExpanded(emu.id)}
            >
              <div className="flex items-center gap-2.5">
                {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                <Cpu size={16} />
                <div>
                  <h4 className="text-sm font-bold">{emu.name} — {emu.consoleName}</h4>
                  <p className="text-xs opacity-65">
                    {emu.uiLabel} · Formats: {emu.extensions.join(', ')}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className={`inline-flex items-center gap-1 ${hasExe ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {hasExe ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                  <span>{hasExe ? 'Exe Mapped' : 'Exe Missing'}</span>
                </span>
                <span className={`inline-flex items-center gap-1 ${romCount > 0 ? 'text-sky-400' : 'opacity-60'}`}>
                  <Disc size={13} />
                  <span>{romCount} ROM {romCount === 1 ? 'Folder' : 'Folders'}</span>
                </span>
                <span className={`inline-flex items-center gap-1 ${hasSave ? 'text-emerald-400' : 'opacity-60'}`}>
                  <Archive size={13} />
                  <span>{hasSave ? 'Save Linked' : 'No Save Folder'}</span>
                </span>
              </div>
            </button>

            {isExpanded && (
              <div className="space-y-3 border-t border-white/10 pt-3">
                {/* Executable Path */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold opacity-80">Emulator Executable (.exe)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      className="settings-input flex-1 text-xs"
                      placeholder={`Path to ${emu.name}.exe`}
                      value={cfg.exePath || ''}
                      onChange={(e) => updateEmuField(emu.id, { exePath: e.target.value })}
                    />
                    <button type="button" className="outline-button whitespace-nowrap shrink-0" onClick={() => handleBrowseExe(emu.id)}>
                      <Play size={13} />
                      <span>Browse Exe</span>
                    </button>
                  </div>
                </div>

                {/* ROM Folders */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold opacity-80">Mapped ROM Folders</label>
                    <button type="button" className="outline-button text-xs whitespace-nowrap shrink-0" onClick={() => handleAddRomFolder(emu.id)}>
                      <FolderPlus size={13} />
                      <span>Add ROM Folder</span>
                    </button>
                  </div>
                  {(!cfg.romFolders || cfg.romFolders.length === 0) ? (
                    <div className="rounded-md border border-dashed border-white/10 px-3 py-2 text-xs opacity-60">
                      No ROM folders mapped for {emu.shortConsole || emu.consoleName}.
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {cfg.romFolders.map((folder) => (
                        <div key={folder} className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-black/20 px-2.5 py-1.5 text-xs">
                          <span className="truncate">{folder}</span>
                          <button
                            type="button"
                            className="opacity-70 hover:opacity-100"
                            onClick={() => handleRemoveRomFolder(emu.id, folder)}
                            title="Remove ROM folder"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Linked Save Folder */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold opacity-80">
                    Save / Memory Card Folder (linked to background ZIP Save Backup worker)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      className="settings-input flex-1 text-xs"
                      placeholder={`Path to ${emu.name} save folder`}
                      value={cfg.saveDir || ''}
                      onChange={(e) => updateEmuField(emu.id, { saveDir: e.target.value })}
                    />
                    <button type="button" className="outline-button whitespace-nowrap shrink-0" onClick={() => handleBrowseSaveDir(emu.id)}>
                      <Archive size={13} />
                      <span>Browse Saves</span>
                    </button>
                  </div>
                </div>

                {/* Extra Launch Arguments */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold opacity-80">Extra Launch Arguments (optional)</label>
                  <input
                    type="text"
                    className="settings-input w-full text-xs"
                    placeholder="e.g. -batch or --fullscreen"
                    value={cfg.extraArgs || ''}
                    onChange={(e) => updateEmuField(emu.id, { extraArgs: e.target.value })}
                  />
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
