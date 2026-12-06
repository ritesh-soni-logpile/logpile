import React, { useEffect, useState } from 'react'
import { Cpu, FolderOpen, FolderPlus, Play, RefreshCw, Trash2, Archive, CheckCircle2, AlertCircle, Search } from 'lucide-react'
import { EMULATOR_CONSOLES } from '../utils/emulatorMeta'

export function SettingsEmulatorsTab({ onRefresh }) {
  const [config, setConfig] = useState({ rootDir: '', emulators: {} })
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const cfg = await window.api?.emulators?.getConfig?.()
        if (!cancelled && cfg && typeof cfg === 'object') {
          setConfig(cfg)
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

  const handleBrowseRootAndDetect = async () => {
    try {
      const folder = await window.api?.scanner?.chooseFolder?.()
      if (!folder) return
      setBusy(true)
      setStatusMsg('Scanning folder for PCSX2, Dolphin, and PPSSPP...')
      const res = await window.api?.emulators?.detectInRoot?.(folder)
      const detected = res?.detected || {}
      const nextEmulators = { ...(config.emulators || {}) }
      let foundCount = 0

      for (const emu of EMULATOR_CONSOLES) {
        const hit = detected[emu.id]
        const existing = nextEmulators[emu.id] || { id: emu.id, exePath: '', romFolders: [], saveDir: '', extraArgs: '', enabled: true }
        if (hit) {
          foundCount += 1
          const existingFolders = Array.isArray(existing.romFolders) ? existing.romFolders : []
          const detectedFolders = Array.isArray(hit.romFolders) ? hit.romFolders : []
          const mergedFolders = [...existingFolders]
          for (const df of detectedFolders) {
            if (!mergedFolders.some((f) => f.toLowerCase() === df.toLowerCase())) {
              mergedFolders.push(df)
            }
          }
          nextEmulators[emu.id] = {
            ...existing,
            exePath: hit.exePath || existing.exePath,
            saveDir: hit.saveDir || existing.saveDir,
            romFolders: mergedFolders,
          }
        }
      }

      const nextCfg = { rootDir: res?.rootDir || folder, emulators: nextEmulators }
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

  const handleDetectCurrentRoot = async () => {
    if (!config.rootDir) {
      await handleBrowseRootAndDetect()
      return
    }
    setBusy(true)
    setStatusMsg('Re-detecting emulators...')
    try {
      const res = await window.api?.emulators?.detectInRoot?.(config.rootDir)
      const detected = res?.detected || {}
      const nextEmulators = { ...(config.emulators || {}) }
      let foundCount = 0
      for (const emu of EMULATOR_CONSOLES) {
        const hit = detected[emu.id]
        if (hit) {
          foundCount += 1
          const existingFolders = Array.isArray(nextEmulators[emu.id]?.romFolders) ? nextEmulators[emu.id].romFolders : []
          const detectedFolders = Array.isArray(hit.romFolders) ? hit.romFolders : []
          const mergedFolders = [...existingFolders]
          for (const df of detectedFolders) {
            if (!mergedFolders.some((f) => f.toLowerCase() === df.toLowerCase())) {
              mergedFolders.push(df)
            }
          }
          nextEmulators[emu.id] = {
            ...(nextEmulators[emu.id] || { id: emu.id, romFolders: [], extraArgs: '', enabled: true }),
            exePath: hit.exePath || nextEmulators[emu.id]?.exePath || '',
            saveDir: hit.saveDir || nextEmulators[emu.id]?.saveDir || '',
            romFolders: mergedFolders,
          }
        }
      }
      const nextCfg = { ...config, emulators: nextEmulators }
      const saved = await window.api?.emulators?.saveConfig?.(nextCfg)
      setConfig(saved || nextCfg)
      setStatusMsg(`Detected ${foundCount} emulator(s) in ${config.rootDir}.`)
      await onRefresh?.()
    } catch (err) {
      setStatusMsg(err?.message || 'Detection failed.')
    } finally {
      setBusy(false)
    }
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

  if (loading) {
    return <div className="settings-card"><p className="text-sm opacity-70">Loading emulator configuration...</p></div>
  }

  return (
    <div className="space-y-4">
      {/* Root Auto-Detection Card */}
      <div className="settings-card">
        <div className="settings-card-header flex-wrap gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="settings-card-title">Emulators Root Folder</h3>
            <p className="settings-card-desc">
              Select your main Emulators folder to auto-detect PCSX2, Dolphin, and PPSSPP executables, ROM subfolders, and portable save directories.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button type="button" className="outline-button whitespace-nowrap shrink-0" onClick={handleBrowseRootAndDetect} disabled={busy}>
              <FolderOpen size={14} />
              <span>Choose Root Folder</span>
            </button>
            {config.rootDir && (
              <button type="button" className="outline-button whitespace-nowrap shrink-0" onClick={handleDetectCurrentRoot} disabled={busy}>
                <Search size={14} />
                <span>Re-Detect</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-xs">
          <span className="min-w-0 flex-1 truncate opacity-80">
            {config.rootDir ? `Root: ${config.rootDir}` : 'No root folder selected yet (you can also map each emulator below).'}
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
          <p className="mt-2 text-xs font-medium opacity-85">{statusMsg}</p>
        )}
      </div>

      {/* Per-Emulator Cards */}
      {EMULATOR_CONSOLES.map((emu) => {
        const cfg = config.emulators?.[emu.id] || { exePath: '', romFolders: [], saveDir: '' }
        const hasExe = Boolean(cfg.exePath)
        const hasSave = Boolean(cfg.saveDir)

        return (
          <div key={emu.id} className="settings-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2.5">
                <Cpu size={16} />
                <div>
                  <h4 className="text-sm font-bold">{emu.name} — {emu.consoleName}</h4>
                  <p className="text-xs opacity-65">
                    {emu.uiLabel} · Formats: {emu.extensions.join(', ')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className={`inline-flex items-center gap-1 ${hasExe ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {hasExe ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                  <span>{hasExe ? 'Exe Mapped' : 'Exe Missing'}</span>
                </span>
                <span className={`inline-flex items-center gap-1 ${hasSave ? 'text-emerald-400' : 'opacity-60'}`}>
                  <Archive size={13} />
                  <span>{hasSave ? 'ZIP Save Backup Linked' : 'No Save Folder'}</span>
                </span>
              </div>
            </div>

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
          </div>
        )
      })}
    </div>
  )
}
