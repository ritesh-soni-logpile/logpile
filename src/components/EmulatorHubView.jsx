import React, { useEffect, useMemo, useState } from 'react'
import { Cpu, FolderCog, RefreshCw, CheckCircle2, AlertCircle, Disc, ArrowRight, Archive } from 'lucide-react'
import { EMULATOR_CONSOLES, getEmulatorIdForGame } from '../utils/emulatorMeta'
import { Pcsx2MonolithView } from './emulators/Pcsx2MonolithView'
import { DolphinWiiGridView } from './emulators/DolphinWiiGridView'
import { PpssppXmbView } from './emulators/PpssppXmbView'
import { MgbaGbaView } from './emulators/MgbaGbaView'
import { MelonDsView } from './emulators/MelonDsView'
import { MesenNesView } from './emulators/MesenNesView'
import { BsnesSnesView } from './emulators/BsnesSnesView'
import { RmgN64View } from './emulators/RmgN64View'
import { Stella2600View } from './emulators/Stella2600View'
import { A7800View } from './emulators/A7800View'
import { HandyLynxView } from './emulators/HandyLynxView'
import { AltirraView } from './emulators/AltirraView'
import { DuckStationPs1View } from './emulators/DuckStationPs1View'
import { Lime3dsView } from './emulators/Lime3dsView'
import { CemuWiiUView } from './emulators/CemuWiiUView'
import { RetroArchView } from './emulators/RetroArchView'
import { AresMultiView } from './emulators/AresMultiView'
import { BigPEmuJaguarView } from './emulators/BigPEmuJaguarView'
import { XemuXboxView } from './emulators/XemuXboxView'
import { Xenia360View } from './emulators/Xenia360View'
import { Rpcs3Ps3View } from './emulators/Rpcs3Ps3View'
import { Vita3kView } from './emulators/Vita3kView'
import { EdenSwitchView } from './emulators/EdenSwitchView'
import { ShadPs4View } from './emulators/ShadPs4View'
import { EsdeView } from './emulators/EsdeView'

export function EmulatorHubView({
  games = [],
  emulatorConfig,
  activeEmulatorId: controlledEmulatorId,
  onSelectEmulator,
  onLaunchGame,
  onBackupSaves,
  onOpenGuide,
  onOpenDossier,
  onRefetchArtwork,
  onOpenEmulatorSettings,
  onRescanEmulators,
  rescanBusy = false,
  backupBusyId = null,
}) {
  const [internalEmulatorId, setInternalEmulatorId] = useState(null)
  const activeEmulatorId = controlledEmulatorId !== undefined ? controlledEmulatorId : internalEmulatorId
  const setActiveEmulatorId = (id) => {
    setInternalEmulatorId(id)
    onSelectEmulator?.(id)
  }
  const [hubFocusIndex, setHubFocusIndex] = useState(0)
  const [selectedGameIndex, setSelectedGameIndex] = useState(0)
  const [filterQuery, setFilterQuery] = useState('')

  const gamesByEmulator = useMemo(() => {
    const grouped = Object.fromEntries(EMULATOR_CONSOLES.map((c) => [c.id, []]))
    for (const game of games) {
      const emuId = getEmulatorIdForGame(game)
      if (emuId && grouped[emuId]) {
        grouped[emuId].push(game)
      }
    }
    for (const key of Object.keys(grouped)) {
      grouped[key].sort((a, b) => String(a.canonical_title || '').localeCompare(String(b.canonical_title || '')))
    }
    return grouped
  }, [games])

  const activeGames = useMemo(() => {
    if (!activeEmulatorId) return []
    const list = gamesByEmulator[activeEmulatorId] || []
    const q = filterQuery.trim().toLowerCase()
    if (!q) return list
    return list.filter((g) => String(g.canonical_title || '').toLowerCase().includes(q))
  }, [activeEmulatorId, gamesByEmulator, filterQuery])

  useEffect(() => {
    setSelectedGameIndex(0)
    setFilterQuery('')
  }, [activeEmulatorId])

  useEffect(() => {
    if (selectedGameIndex >= activeGames.length && activeGames.length > 0) {
      setSelectedGameIndex(0)
    }
  }, [activeGames.length, selectedGameIndex])

  useEffect(() => {
    if (activeEmulatorId) return
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        setHubFocusIndex((prev) => (prev + 1) % EMULATOR_CONSOLES.length)
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        setHubFocusIndex((prev) => (prev - 1 + EMULATOR_CONSOLES.length) % EMULATOR_CONSOLES.length)
      } else if (e.key === 'Enter') {
        e.preventDefault()
        const target = EMULATOR_CONSOLES[hubFocusIndex]
        if (target) setActiveEmulatorId(target.id)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeEmulatorId, hubFocusIndex])

  if (activeEmulatorId === 'pcsx2') {
    return (
      <Pcsx2MonolithView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.pcsx2}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'dolphin') {
    return (
      <DolphinWiiGridView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.dolphin}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'ppsspp') {
    return (
      <PpssppXmbView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.ppsspp}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'mgba') {
    return (
      <MgbaGbaView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.mgba}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'melonds') {
    return (
      <MelonDsView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.melonds}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'mesen') {
    return (
      <MesenNesView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.mesen}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'bsnes') {
    return (
      <BsnesSnesView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.bsnes}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'rmg') {
    return (
      <RmgN64View
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.rmg}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'stella') {
    return (
      <Stella2600View
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.stella}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'a7800') {
    return (
      <A7800View
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.a7800}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'handy') {
    return (
      <HandyLynxView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.handy}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'altirra') {
    return (
      <AltirraView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.altirra}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'duckstation') {
    return (
      <DuckStationPs1View
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.duckstation}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'lime3ds') {
    return (
      <Lime3dsView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.lime3ds}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'cemu') {
    return (
      <CemuWiiUView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.cemu}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'retroarch') {
    return (
      <RetroArchView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.retroarch}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'ares') {
    return (
      <AresMultiView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.ares}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'bigpemu') {
    return (
      <BigPEmuJaguarView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.bigpemu}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'xemu') {
    return (
      <XemuXboxView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.xemu}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'xenia') {
    return (
      <Xenia360View
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.xenia}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'rpcs3') {
    return (
      <Rpcs3Ps3View
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.rpcs3}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'vita3k') {
    return (
      <Vita3kView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.vita3k}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'eden') {
    return (
      <EdenSwitchView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.eden}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'shadps4') {
    return (
      <ShadPs4View
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.shadps4}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  if (activeEmulatorId === 'esde') {
    return (
      <EsdeView
        games={activeGames}
        selectedIndex={selectedGameIndex}
        onSelectIndex={setSelectedGameIndex}
        onLaunch={onLaunchGame}
        onBackupSaves={onBackupSaves}
        onOpenGuide={onOpenGuide}
        onOpenDossier={onOpenDossier}
        onRefetchArtwork={onRefetchArtwork}
        onOpenSettings={onOpenEmulatorSettings}
        onBackToHub={() => setActiveEmulatorId(null)}
        emuConfig={emulatorConfig?.emulators?.esde}
        backupBusyId={backupBusyId}
        filterQuery={filterQuery}
        onFilterChange={setFilterQuery}
      />
    )
  }

  const totalRoms = games.length

  return (
    <div className="emu-hub-root">
      <div className="emu-hub-inner">
        <header className="emu-hub-header">
          <div>
            <span className="emu-hub-eyebrow">CONSOLE SHELF · V1.4.82</span>
            <h1 className="emu-hub-title">Select an Emulator</h1>
            <p className="emu-hub-subtitle">
              Each console launches in its own authentic system interface, isolated from your PC library.
            </p>
          </div>

          <div className="emu-hub-toolbar">
            <span className="emu-hub-total-pill">
              <Disc size={14} />
              <span>{totalRoms} {totalRoms === 1 ? 'ROM' : 'ROMs'} indexed</span>
            </span>
            <button
              type="button"
              className="emu-hub-tool-btn"
              onClick={onRescanEmulators}
              disabled={rescanBusy}
            >
              <RefreshCw size={14} className={rescanBusy ? 'animate-spin' : ''} />
              <span>{rescanBusy ? 'Scanning...' : 'Scan ROMs'}</span>
            </button>
            <button
              type="button"
              className="emu-hub-tool-btn emu-hub-tool-primary"
              onClick={onOpenEmulatorSettings}
            >
              <FolderCog size={14} />
              <span>Settings → Emulators</span>
            </button>
          </div>
        </header>

        <div className="emu-hub-grid" role="list" aria-label="Supported Emulators">
          {EMULATOR_CONSOLES.map((consoleDef, idx) => {
            const cfg = emulatorConfig?.emulators?.[consoleDef.id] || {}
            const romCount = (gamesByEmulator[consoleDef.id] || []).length
            const hasExe = Boolean(cfg.exePath)
            const hasSave = Boolean(cfg.saveDir)
            const isFocused = idx === hubFocusIndex

            return (
              <button
                key={consoleDef.id}
                type="button"
                role="listitem"
                data-console={consoleDef.id}
                className={`emu-hub-card ${isFocused ? 'is-focused' : ''}`}
                onMouseEnter={() => setHubFocusIndex(idx)}
                onClick={() => setActiveEmulatorId(consoleDef.id)}
              >
                <div className="emu-hub-card-top">
                  <span className="emu-hub-console-chip">{consoleDef.shortConsole}</span>
                  <span className="emu-hub-ui-tag">{consoleDef.uiLabel}</span>
                </div>

                <div className="emu-hub-card-body">
                  <div className="emu-hub-card-icon">
                    <Cpu size={24} />
                  </div>
                  <h2 className="emu-hub-card-name">{consoleDef.name}</h2>
                  <p className="emu-hub-card-console">{consoleDef.consoleName} ({consoleDef.releaseYear})</p>
                  <p className="emu-hub-card-desc">{consoleDef.description}</p>
                </div>

                <div className="emu-hub-card-status">
                  <span className={hasExe ? 'status-ok' : 'status-warn'}>
                    {hasExe ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                    <span>{hasExe ? 'Emulator Ready' : 'Exe Not Mapped'}</span>
                  </span>
                  <span className={hasSave ? 'status-ok' : 'status-muted'}>
                    <Archive size={13} />
                    <span>{hasSave ? 'Save Backup Linked' : 'No Save Folder'}</span>
                  </span>
                </div>

                <div className="emu-hub-card-footer">
                  <span className="emu-hub-rom-count">{romCount} {romCount === 1 ? 'Title' : 'Titles'}</span>
                  <span className="emu-hub-enter">
                    <span>Enter Console</span>
                    <ArrowRight size={14} />
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
