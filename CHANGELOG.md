# Logpile — Changelog & Version History

All notable changes to [Logpile](https://github.com/ritesh-soni-logpile/logpile) are documented in this file.

---

## [v1.4.8] — 2026-12-10

### Linux Beta (Desktop, Steam Deck / SteamOS, Bazzite, ChimeraOS)
- **Linux Build Targets & CI:** Added `AppImage`, `.deb`, and `.tar.gz` targets (`npm run dist:linux`) plus an `ubuntu-latest` GitHub Actions job in `.github/workflows/release.yml` so pushing a tag builds Linux alongside Windows.
- **Cross-Platform Backend (`osPlatform.cjs`):** Replaced Windows-only `reg.exe`, PowerShell, `tasklist`, and `Win32_LogicalDisk` paths with Linux `ps`, `df -B1 -P` (including SteamOS `/run/media/` mounts), `/sys/class/hwmon` thermal sensors, `/sys/class/power_supply` battery reading, and `lspci` GPU detection. Safely gated Windows-only PresentMon, HWiNFO, UAC, and Speech Recognition on Linux.
- **Native Linux Store Scanners (`linuxStoreScanner.cjs`):** Discovers Linux **Steam** (`.local/share/Steam` & Flatpak), **Heroic Games Launcher** (Epic / GOG / Amazon), **Lutris**, **Bottles**, and **Flatpak** games.
- **Linux Emulator Detection:** Auto-detects `.AppImage` and native Linux binaries across all 25 supported emulators.
- **Note on Linux Build:** Built and automated-tested (`tests/linuxPort.test.cjs`) on Windows ahead of live weekend USB/pendrive testing on SteamOS/Bazzite/Linux desktop before promoting to `v1.5.0`.

---

## [v1.4.7] — 2026-12-09

### Master Emulator & ROMs Root Selectors + Clean Per-Emulator Overrides
- **Separate Master ROMs Root Selector (`Settings → Emulators`):** Added a dedicated **Master ROMs Root** (`romsRootDir`) alongside **Master Emulators Root** (`rootDir`), so you can keep your emulators on one drive and your ROMs on another while still auto-mapping all 25 consoles in one click.
- **Clean Collapsible Per-Emulator Cards:** Added search filtering, `All / Configured / Missing Exe` filter pills, `Expand All / Collapse All` toggles, and collapsible per-emulator rows keeping every individual `.exe`, ROM folder, save folder, and extra launch-arg override easy to reach without a wall of inputs.

---

## [v1.4.6] — 2026-12-09

### Final 5 Emulators & Full 25-Emulator Milestone (RPCS3, Vita3K, Eden, shadPS4, ES-DE)
- **5 New Emulators & Frontends with Console-Native UIs:**
  - **RPCS3** (PlayStation 3) — Obsidian & brushed-silver XMB deck with `savedata` backups (`.iso`, `.bin`, `.pkg`, `.self`, `.edat`).
  - **Vita3K** (PlayStation Vita) — LiveArea cobalt-blue deck for `.vpk` packages and `ux0/user/00/savedata` backups.
  - **Eden** (Nintendo Switch) — Horizon dark-charcoal & neon red/blue deck (`.nsp`, `.xci`, `.nro`, `.nca`).
  - **shadPS4** (PlayStation 4) — Orbis deep-blue & white deck with `savedata` backups (`.pkg`, `.bin`, `.elf`).
  - **ES-DE** (EmulationStation Desktop Edition) — Slate frontend bridge for `gamelist.xml` and direct ES-DE launch.
- **Full 25-Emulator Coverage:** All 25 emulators/frontends now auto-detect executables, map ROM subfolders, clean titles, and link save folders.
- **Note on Emulator Mode:** Tested with free homebrew ROMs and automated unit tests (`tests/emulators.test.cjs`), not full commercial game backups. If you hit any issues with your own ROMs or setups, open an issue on GitHub.

---

## [v1.4.5] — 2026-12-06

### Xbox Family Emulators (xemu, Xenia Canary)
- **2 New Emulators with Console-Native UIs:**
  - **xemu** (Original Xbox) — Matte-black & neon-green OG Xbox dashboard (`.iso`, `.xiso`, `-full-screen -dvd_path`).
  - **Xenia Canary** (Xbox 360) — Silver & lime-green Xbox 360 blades deck (`.iso`, `.xex`, `.zar`, `--fullscreen`).
- **ROM Extension & Subfolder Support:** Added `.xiso` and `.zar` to `cleanRomTitle` and auto-mapped `\Xbox` and `\Xbox 360` subfolders.
- **Note on Emulator Mode:** Tested with mocked ROMs and automated unit tests (`tests/emulators.test.cjs`), not full commercial game backups. If you hit any issues with your own ISOs or setups, open an issue on GitHub.

---

## [v1.4.4] — 2026-12-06

### Multi-Core Frontends & Jaguar (RetroArch, ares, BigPEmu)
- **3 New Emulators with Console-Native UIs:**
  - **RetroArch** (Multi-Core) — Ozone dark-slate & teal UI with `.lpl` playlist & ROM support.
  - **ares** (Multi-System: Genesis / Saturn / Neo Geo / Master System / 32X) — Obsidian & cobalt-blue deck (`.md`, `.gen`, `.smd`, `.sms`, `.gg`, `.32x`, `.chd`, `.cue`, `.ngp`, `.ngc`).
  - **BigPEmu** (Atari Jaguar) — Matte-black & crimson 64-bit Jaguar cartridge deck (`.j64`, `.jag`, `.abs`, `.cof`).
- **ROM Extension & Subfolder Support:** Added `.lpl`, `.7z`, `.md`, `.gen`, `.smd`, `.sms`, `.gg`, `.32x`, `.ngp`, `.ngc`, `.j64`, `.jag`, `.abs`, `.cof`, and `.rom` to `cleanRomTitle` and auto-mapped `\RetroArch`, `\Genesis`, `\Saturn`, `\Neo Geo`, and `\Jaguar` subfolders.
- **Note on Emulator Mode:** Tested with mocked ROMs and automated unit tests (`tests/emulators.test.cjs`), not full commercial game backups. If you hit any issues with your own ROMs or setups, open an issue on GitHub.

---

## [v1.4.3] — 2026-12-06

### Major Console Emulators (DuckStation, Lime 3DS, Cemu)
- **3 New Emulators with Console-Native UIs:**
  - **DuckStation** (PlayStation 1) — Classic 1994 PlayStation grey deck with multi-disc `.m3u` and memory card backups (`.chd`, `.cue`, `.pbp`, `.m3u`, `.iso`, `.bin`).
  - **Lime 3DS** (Nintendo 3DS) — Crisp ice-blue 3DS Home Menu with SDMC save backups (`.3ds`, `.cci`, `.cia`, `.cxi`).
  - **Cemu** (Wii U) — Glossy Wii U GamePad deck with `mlc01` save path mapping (`.wua`, `.wux`, `.wud`, `.rpx`).
- **ROM Extension & Subfolder Support:** Added `.cue`, `.3ds`, `.cci`, `.cia`, `.cxi`, `.wua`, `.wux`, `.wud`, and `.rpx` to `cleanRomTitle` and auto-mapped `\PS1`, `\3DS`, and `\Wii U` subfolders.
- **Note on Emulator Mode:** Tested with mocked ROMs and automated unit tests (`tests/emulators.test.cjs`), not full commercial game backups. If you hit any issues with your own ROMs or setups, open an issue on GitHub.

---

## [v1.4.2] — 2026-12-06

### N64 & Atari Classic Emulators (RMG, Stella, a7800, Handy, Altirra)
- **5 New Emulators with Console-Native UIs:**
  - **RMG** (Nintendo 64) — Charcoal N64 cartridge deck with primary-color controller accents (`.z64`, `.n64`, `.v64`).
  - **Stella** (Atari 2600) — Walnut woodgrain & brushed metal VCS deck (`.a26`, `.bin`).
  - **a7800** (Atari 7800) — Black & brushed silver ProSystem deck (`.a78`, `.bin`).
  - **Handy** (Atari Lynx) — Dark-slate handheld bezel with amber LED accents (`.lnx`).
  - **Altirra** (Atari 8-bit / 5200) — Classic 800XL cream & brown computer deck (`.atr`, `.xex`, `.a52`, `.car`).
- **ROM Extension & Subfolder Support:** Added `.z64`, `.n64`, `.v64`, `.a26`, `.a78`, `.lnx`, `.atr`, `.xex`, `.a52`, and `.car` to `cleanRomTitle` and auto-mapped `\N64`, `\2600`, `\7800`, `\Lynx`, and `\Atari 800` subfolders.
- **Note on Emulator Mode:** Tested with mocked ROMs and automated unit tests (`tests/emulators.test.cjs`), not full commercial game backups. If you hit any issues with your own ROMs or setups, open an issue on GitHub.

---

## [v1.4.1] — 2026-12-06

### Classic Nintendo & Handheld Emulators (mGBA, melonDS, Mesen, bsnes)
- **4 New Emulators with Console-Native UIs:**
  - **mGBA** (Game Boy / Game Boy Color / Game Boy Advance) — GBA SP dark-slate bezel UI with cartridge slot list and `.sav` backups.
  - **melonDS** (Nintendo DS / DSi) — Dual-panel ceramic/charcoal DS screens with touch-grid cartridge selection.
  - **Mesen** (NES / SNES / GB / PC Engine) — Classic dark-grey and crimson cartridge deck with SRAM save backups.
  - **bsnes** (SNES / Super Famicom) — Matte-grey and lavender cartridge deck with `.srm` save backups.
- **Better Auto-Detection & ROM Routing:** Automatically finds nested executables (`mGBA-0.10.5-win32\mGBA.exe`, `bsnes-nightly\bsnes.exe`), routes ROM subfolders (`\GBA`, `\GB`, `\GBC`, `\NDS`, `\DS`, `\NES`, `\SNES`, `\PCE`), and applies full-window console chrome + 16:9 hero backdrops.
- **Note on Emulator Mode:** Tested with free homebrew ROMs and automated unit tests (`tests/emulators.test.cjs`), not full commercial game backups. If you hit any issues with your own ROMs, save folders, or custom setups, open an issue on GitHub.

---

## [v1.4.0] — 2026-12-06

### Emulator Mode (PCSX2, Dolphin, and PPSSPP)
- **Dedicated Emulators Sidebar Tab & Hub:** Added an **Emulators** button in the left sidebar next to **Installed**, **All games**, and **Today's Pick**, with a **Return to Desktop** button in the titlebar. Console ROMs stay completely separate from PC games.
- **Settings → Emulators:** Added auto-detection for PCSX2, Dolphin, and PPSSPP executables, console ROM subfolders (`\PS2`, `\Wii`, `\GameCube`, `\PSP`), custom `.exe` / ROM folder mapping, and save-folder linking to the background ZIP Save Backup worker.
- **Console-Authentic UIs + 16:9 Hero Art:** Built dedicated layouts for **PCSX2** (PS2 Monolith Browser), **Dolphin** (bright ceramic/silver Wii Channel Grid), and **PPSSPP** (PSP CrossMediaBar / XMB) with full-window console chrome and 16:9 hero artwork backdrops.
- **ROM Cleanup & Multi-Disc Grouping:** Strips region/revision/dump tags, groups `.m3u` multi-disc playlists, routes `.elf` to PCSX2 and `.dol` to Dolphin, and derives clean titles from parent folders for `EBOOT.PBP` and `boot.dol`.
- **Note on Emulator Mode:** This is the first pass at emulator support (PCSX2, Dolphin, and PPSSPP). I'm not an emulator expert and tested this mostly with free homebrew files (and PCSX2 without a PS2 BIOS). If you run into any bugs with your own ISOs, save folders, or custom setups, please open an issue on GitHub so we can fix it in v1.4.1+.

---

## [v1.3.99] — 2026-12-05

### Universal Safe Game Mover, Non-Blocking Background Engine & 24-Point Stability Overhaul
- **Storage Aggregator & Universal Safe Game Mover:** Added per-drive storage breakdown by launcher (including removable USB drives) and consent-first game moving across Steam, Epic (v1 + v2), GOG, Amazon, itch.io, and Riot with file verification, automatic rollback on error, zero-size folder measurement fallback, and SQLite WAL/SHM sidecar backups.
- **Non-Blocking Save Backups & Scanner Performance:** Removed the save-backup wait loop, moved save folder scanning and ZIP compression to a background worker, added database indexes for storefront IDs and install paths, debounced scanner UI refreshes, and converted synchronous file/image checks to async.
- **Overlay, HUD & Console Mode Fixes:** Fixed In-Game Overlay IPC listeners, persisted `consoleModeShortcut`, `allowEscExitConsole`, `fpsTestMode`, and all 14 FPS HUD metric toggles, removed the hardcoded `F11` override, fixed Console Mode playtime/HLTB fields, kept `#overlay` transparent under Dark Mode, and ensured the Performance HUD renders exclusively through `#hud`.
- **24-Point Audit & Polish:** Fixed Game Dossier React hook ordering, z-index layering above Console Mode chrome, responsive `1024px–1280px` Console Mode ribbon, Dark Mode lock with improved community theme contrast, SteamGridDB **Test Key**, AI personality/filter alignment, network sync timeouts & artwork sync lock, and inline error/confirmation UI replacing native dialogs.

---

## [v1.3.98] — 2026-11-28

### In-App Uninstall, All-25-Scanner Cleanup, Steam Watcher & Security Hardening
- **In-App Game Uninstaller & Save Backup Archiving:** Added **Uninstall Game...** to the Game Detail `⋯` menu—supports Steam (`steam://uninstall/<id>`), native Windows `UninstallString` / `unins000.exe` (with automatic UAC handling and post-uninstall library reconciliation), and confirmed folder removal for portable/custom games. Games with local save-game ZIP backups offer an option to archive backups into `logpile_data/archived_saves/` (accessible from **Settings → Open Archived Saves**).
- **Universal 25-Scanner Uninstall Reconciliation:** Rescanning now reconciles uninstalled titles across all 25 scanners—removing standalone-only entries whose files are gone, moving uninstalled storefront titles to **Ready to Install**, and protecting unplugged/offline drives via `isDriveMountedAsync()`.
- **Auto-Launch `.exe` Resolution & UAC Support:** Clicking **Play** on an installed Standalone/Custom game with an unmapped executable automatically resolves its `.exe` from `install_path`, saves it, and launches it—with automatic Windows UAC retry and a **Run as Administrator** launch option.
- **Live Steam `steamapps/` Watcher:** Watches `appmanifest_*.acf` and `libraryfolders.vdf` so Steam **Move install folder**, installs, and uninstalls sync automatically without running a full 25-scanner scan.
- **Automatic Cross-Platform Duplicate Consolidation:** `consolidateDuplicateGames()` runs on startup and after scans to merge duplicate cards sharing the same store `platform_game_id` or `install_path` across all platforms.
- **Low-End PC Scan Speed:** Skips redundant recursive folder-size walks for already-indexed install paths, caps `directorySize()` walks, runs `autoResolveMissingArtwork()` non-blocking, and moves `xboxScanner` / `systemSpecsService` off synchronous PowerShell calls.
- **Epic v1/v2 Shared-Folder DLC Fix & Non-Blocking Parallel Scans:** Fixed Epic v1/v2 scanning and duplicate detection so DLCs sharing a game's install folder no longer overwrite or hijack the base game (and self-heals any previously hijacked rows on rescan), folded `installations.jsonl` by `installationId` to skip deleted entries, and made registry pre-warming, directory-size walks, and 25-scanner execution concurrent and non-blocking.
- **Security & Compliance Hardening:** Encrypted SteamGridDB and IGDB API keys at rest via Windows DPAPI (`safeStorage`), enabled `sandbox: true` on all 4 Electron windows with strict navigation guards and HTTPS-only external links, sanitized custom CSS against external `@import`/`url()`, hardened installer `reg.exe`/`net.exe` calls against shell injection, and bundled `THIRD_PARTY_LICENSES.txt` for Intel PresentMon.

---

## [v1.3.97] — 2026-11-26

### Full-Page Brag Snap Consolidation, Game Dossier Fixes & Release Alignment
- **Game Dossier Full-Page Snapshot Fix:** Enforced instant scrolling, synchronous DOM reflows, and dynamic slice accumulation so **Full View (Whole Page PNG)** captures the entire Game Dossier from Hero Stage through Overview specs without duplicating the hero banner.
- **Unified Brag Capture Controls:** Removed duplicate `Snap Hero`, `Snap Theme`, and `Snap Theme View (PNG)` buttons across the titlebar and Game Dossier action row, consolidating capture actions into the single **Brag** dropdown menu and aligning gamepad navigation indices.
- **Scoped Full View Captures:** Restricted **Full View (Whole Page PNG)** strictly to finite, non-virtualized views (**Game Dossier**, **Dashboard**, **Today's Pick**, plus **Settings** via its built-in snapshot tool) while keeping **Visible Window (PNG)** and **Showcase Collages (4K)** on Library grid views.
- **Installer Naming Alignment:** Standardized NSIS installer artifact naming (`Logpile.Setup.1.3.97.exe`) to match `latest.yml` metadata and release links.

---

## [v1.3.96] — 2026-11-26

### Epic Games v2 Migration, Native Netmarble & LoadingBay Scanners
- **Epic Games Dual-Engine (v1 + v2):** Seamlessly detects games from both legacy Epic manifests (`C:\ProgramData\Epic\EpicGamesLauncher\Data\Manifests\*.item`) and modern Epic v2 installations (`%LOCALAPPDATA%\com.epicgames.eglv2\installations.jsonl`), ensuring zero lost games during launcher updates.
- **Native Netmarble Launcher Scanner:** Directly reads Netmarble's launcher configuration (`%APPDATA%\Netmarble Launcher\config.json`) and Windows uninstall entries to discover titles like *Tower of God: NEW WORLD* and *Game of Thrones: Kingsroad*, preserving custom install paths and cover artwork.
- **Native NetEase / LoadingBay Scanner:** Deep registry indexing for LoadingBay games (`HKCU\SOFTWARE\LoadingBay\LoadingBayInstaller\game\*`) such as *Identity V* and *Once Human* with native `loadingbay://` launch URI execution.
- **Exclusion Filter Hardening:** Ignores launcher binaries (`LoadingBay.exe`, `Rockstar Games SDK`, background redistributables) so only real playable games enter the library.
- **Storefront Filter Isolation in Installed View:** Selecting a storefront filter (Steam, Epic, GOG, etc.) in the **Installed** workspace view strictly filters to copies installed on that specific storefront.
- **EA Title Cleaner:** Automatic normalization for EA titles with corrupted trademark characters (e.g. `UNRAVELT two` -> `Unravel Two`).
- **Franchise Stem Matcher Fix:** Resolved ReferenceError in franchise stem extraction during Game Dossier navigation.

---

## [v1.3.95] — 2026-11-25

### Universal PC Storefront & Custom Folder Scanning
- **20+ Supported PC Platforms & Launchers:** Automatic local detection across **Steam**, **Epic Games**, **GOG**, **Xbox / Microsoft Store**, **EA App / Origin**, **Ubisoft Connect**, **Amazon Games**, **itch.io** (`butler.db`), **Battle.net**, **Riot Games**, **Rockstar Games Launcher**, **CD Projekt REDlauncher**, **Netmarble**, **NetEase**, **Legacy Games**, **HoYoPlay (HoYoverse)**, **Humble App**, **Wargaming Game Center**, **Gaijin**, **Nexon**, **Kuro Games**, **Roblox**, and standalone MMO/repack clients.
- **Custom Game Scan Folders:** Add custom library directories (such as `D:\Games` or portable SSD game folders) in **Settings** to automatically detect DRM-free, portable, and standalone titles without adding games one by one.
- **Multi-Store Linking, Icons & Launch Support:** Distinct storefront icons, platform badges, launch argument persistence (for Riot Client & custom launchers), Excel/CSV auto-labeling, and background launcher process protection during playtime tracking.
- **Cross-Store Deduplication & Duplicate Install Advisor:** Unified matching across editions and naming styles (e.g., *GTA V* / *Grand Theft Auto V Legacy* / *Enhanced* / *Premium Edition*, Roman numerals, abbreviations) plus a **Duplicate Installs & Storage Saver** panel in the Dashboard and Game Dossier that highlights games installed on 2+ storefronts, recommends which copy to keep, and shows reclaimable GB with quick Uninstall / Open Folder controls.

---

## [v1.3.9] — 2026-11-20

### 1. Big Picture Console Mode: 5 Distinct Theme Worlds
Press `F11`, `Ctrl+Shift+F`, or click **Console Mode** in the top bar to switch into a 10-foot couch and handheld interface. Every built-in theme swaps to its own dedicated layout and its own **Today's Pick** mechanic:
- **Cinematic:** Full-bleed IMAX screening room hero with lower-left gold marquee, bottom title counter, and a centered Today's Pick card with an internal `16:9` reel.
- **Playful:** 3-slot wrap-around `16:9` landscape tile carousel over a dotted charcoal canvas with unobstructed artwork and a floating Surprise Capsule for Daily Pick.
- **Atmospheric:** Survival-horror save-room view with `16:9` landscape artwork behind drifting mist, a 5-row sliding vertical Case Ledger (`Up`/`Down`), right-side case details, and an Analog Signal Receiver + `16:9` Signal Monitor for Daily Pick.
- **Kinetic:** Dark asphalt motorsport HUD featuring a `-8deg` diagonal artwork split, speed-streak transitions, a 3-cell telemetry strip (`HRS_LOGGED`, `EST_RUN`, `DRIVE_STATE`), bounded 5-slot slanted Track Strip, and a 5-light Starting-Grid Gantry for Daily Pick.
- **Competitive:** 3-zone tactical match lobby with a 6-row left Roster Queue (storefront tags and status LEDs), corner-reticle showcase framing, bottom-right `DEPLOY NOW` / `QUEUE INSTALL` panel, and a Matchmaking Queue Scanner (`MATCH FOUND`) for Daily Pick.

### 2. Full Controller Navigation & Hardware-Adaptive Glyphs
- **End-to-End Gamepad Control:** Navigate the Desktop library, Sanctuary Spotlight, sidebar, top bar, Settings modal, and Game Dossier screens by controller, with wrap-around list stepping in Console Mode and `LT`/`RT` trigger support.
- **Auto-Detected Controller Prompts:** Automatically displays **Xbox**, **PlayStation** (`✕`, `○`, `▢`, `△`, `L1`/`R1`/`L2`/`R2`), or **Nintendo Switch** glyphs based on your connected gamepad, with manual override in Settings.
- **Uninstalled Title Triggers:** In Console Mode, `(A)` and primary action triggers route uninstalled titles directly through `installUri` (`DOWNLOAD NOW`, `DOWNLOAD`, `RETRIEVE`, `PIT INSTALL`, `QUEUE INSTALL`).
- **Multimodal Input:** Switch freely between controller, mouse, keyboard, and touch at any time.

### 3. Console Telemetry Ribbon & On-Screen Couch Keyboard
- **Top Telemetry Ribbon:** Displays category tabs (`Installed`, `Favorites`, `All Games`, `Today's Pick` / `Daily Pick`, `Search`, `AI Assistant`) via `LB`/`RB` or click, active search filter pill with one-click clear, connected controller/PC indicator, smart laptop/handheld battery readout (hidden on AC desktop PCs), 12-hour clock, Settings shortcut (`Start`), and **Return to Desktop**.
- **On-Screen Virtual Keyboard (OSK):** Search games using D-pad, mouse, or touch with live match counts, one-click clear, and simultaneous physical keyboard input.

### 4. Voice-First Console AI Companion & Privacy Controls
- **Push-to-Talk & Spoken Replies:** In Console Mode, press `[R3]` (or click the Voice orb) to dictate prompts, stream recognized speech into chat, hear TTS replies, navigate quick chips with the D-pad, or open the On-Screen Keyboard across theme-matched HUDs.
- **Enable Local Gaming AI Toggle:** Hide all AI Companion tabs and buttons cleanly across Desktop and Console modes when disabled.

---

## [v1.3.7] — 2026-11-15

### 1. Live Custom CSS Theme Studio & Synthesizer
Fine-tune sanctuary aesthetics down to the exact CSS selector. Features a real-time `<style>` injector, a natural-language theme synthesizer with instant 0ms offline keyword fallback, 8 inspiration presets (Gothic Obsidian, Cyber 2077, Nordic Frost, Synthwave Outrun, Emerald Temple, OLED Noir, Imperial Gold, Matrix Operator), monospace live editor, and 1-click `.css` file import and export.

### 2. 8 Bundled Community Themes
Eight production-grade community themes ready to activate in one click:
- **Cyberpunk 2077:** Night City canary yellow, high-tech cyan, and dark carbon cards.
- **8-Bit Game Boy:** 1989 dot-matrix spinach LCD green with retro arcade framing.
- **Matrix Digital Rain:** Terminal phosphor green over pitch-black OLED background.
- **Nord Arctic Frost:** Arctic deep slate and frosted polar blue styling.
- **Pure OLED Stealth:** True #000000 pitch-black cards with razor-sharp white accents.
- **Pip-Boy 3000 Terminal:** Fallout wasteland amber and green scanline styling.
- **Steam 2004 Nostalgia:** Half-Life 2 launch valve olive khaki and brushed steel.
- **Synthwave 80s:** Outrun hot neon magenta and cyan grid aesthetic.

### 3. Continuous Full-Page Settings Snapshot
Capture the entire scrollable Settings modal from top to bottom into a single high-resolution vertical PNG with 1:1 pixel alignment, zero horizontal seams, zero drop-shadow bleed, and clipboard copy.

### 4. 4K Ultra-Wide Brag Showcase Collage Engine
Export your game sanctuary into balanced 4K widescreen gallery posters (3840 × 6172). Features multi-line title wrapping, dynamic 10–14 column scaling, high-DPI aspect-fill poster rendering, and theme-variable color resolution.

---

## [v1.3.5] — 2026-11-10

### 1. Themed In-Game Performance HUDs
Over 50 custom HUD overlay styles matching your games—including MI6 007 Covert, Cyberpunk Netrunner, Witcher Wolf, Doom, GameBoy 8-Bit, and retro Winamp 1999.

### 2. Custom HUD Theme Studio
Build, modify, and save custom in-game performance HUDs directly inside the launcher with local models or offline presets.

### 3. Zero Desktop Idle GPU Drain & Hardware Guard
Completely halts background animation loops while idle or minimized, pulling 0.0% idle GPU power with dynamic VRAM caps and automatic AI memory purges.
