# Logpile — Changelog & Version History

All notable changes to [Logpile](https://github.com/ritesh-soni-logpile/logpile) are documented in this file.

---

## [v1.4.83] — 2026-12-18

### Linux AppImage Startup Fix, XDG / Read-Only Mount Fallback & AppImage Naming
- **Linux AppImage & `.deb` Writable Storage Fallback (`resolveWritableAppDataDir`):**
  - Fixed immediate startup exit inside AppImage SquashFS mounts (`/tmp/.mount_*`), Firejail `--read-only`, and `/opt/Logpile` `.deb` installs by probing write access before selecting `userData`, keeping `logpile_data/` beside the `.AppImage` on writable USB/folders and falling back cleanly to `$XDG_DATA_HOME/Logpile` (`~/.local/share/Logpile`) or OS temp when read-only.
- **Linux AppImage Container & Headless Compatibility:**
  - Enabled Chromium `--no-sandbox`, `--disable-dev-shm-usage`, and `--disable-gpu-sandbox` inside Linux AppImage/container environments so SUID `chrome-sandbox` / Ubuntu 24.04 AppArmor / Firejail restrictions no longer crash Electron at boot.
  - Switched non-Windows app & tray icons from `.ico` to `icon.png`, guarded `Tray` creation and transparent overlay initialization on headless/tray-less setups, added a window-show safety fallback, unpacked `better_sqlite3.node` path lookup, and guarded SQLite WAL pragma on restricted filesystems.
- **AppImageHub File Naming (`package.json`):** Updated AppImage target output to `Logpile-${version}-${arch}.${ext}` (`Logpile-1.4.83-x86_64.AppImage` without `linux-`) and added desktop `StartupWMClass` / `executableName` metadata.

---

## [v1.4.82] — 2026-12-18

### App Bundle Debloat, Transparent PNG Logo Compression & Magnitude LAN/Tailscale Support
- **Transparent PNG Logo & Icon Compression (`1080p / 2K / 4K`):**
  - Updated `optimizeImageBuffer` and `compressArtworkCache` to resize oversized `-logo.png` and `-icon.png` assets while keeping full PNG alpha transparency (`toPNG()`), and fixed `artworkService.cjs` so newly downloaded logos stay transparent PNGs instead of turning into JPEGs.
  - Bumped startup migration (`storage_debloat_version = 1.4.82-logos`) to shrink multi-megabyte cached logos cleanly and update SQLite `logo_url` alongside `cover_url` and `hero_url`.
  - Fixed a byte-accounting bug where skipped logo/icon sizes caused repeated compression runs to report untouched files as "saved" MB (`0` real changes now honestly reports `0.0 MB saved`).
- **App Package Debloat:** Moved Vite-bundled frontend UI packages (`react`, `react-dom`, `react-icons`, `lucide-react`, `@fontsource/outfit`, `@tanstack/react-virtual`, `clsx`, `tailwind-merge`) out of runtime dependencies into `devDependencies` and excluded MSVC/C++ compiler intermediates (`obj/`, `deps/`, `*.iobj`, `*.ipdb`, `*.lib`, `*.pdb`, `*.map`, `*.d.ts`) from Electron packaging — cutting `app.asar` + `app.asar.unpacked` from **269.4 MB down to 108.7 MB** (`-160.7 MB`).
- **Magnitude, Local LAN & Tailscale AI Endpoints (`Settings → AI & Voice`):**
  - Allowed plain `http://` AI endpoints on private LAN subnets (`192.168.x.x`, `10.x.x.x`, `172.16.0.0/12`, `*.local`) and Tailscale (`100.64.0.0/10`, `*.ts.net`) alongside `localhost`, while keeping strict HTTPS enforcement for all public remote AI hosts.
  - Passed `Authorization: Bearer` headers (inline or encrypted saved key) when clicking **Fetch Models**, plus clearer `/inference/v1` and `/v1` hints on 404 responses.

---

## [v1.4.81] — 2026-12-13

### Storage Debloat, 2K/4K Artwork Compressor, Multi-Provider AI & Complete Theme Suite
- **Publisher Launchers Cleanup:** Filtered all 25 emulators out of **Publisher Launchers** and Desktop storefront dropdowns so emulators live strictly inside the **Emulators** tab without bloating the PC sidebar.
- **Storage Debloat & Atomic Artwork Compressor:**
  - Stopped `performDatabaseBackup` from copying `artwork_database` into `backups/` on every DB snapshot and capped `backups/` at the **10 newest `.db` snapshots**.
  - Added a non-blocking startup migration (`storage_debloat_version = 1.4.81`) that prunes legacy `artwork_cache-*` backup folders and shrinks oversized hero/cover/grid artwork while skipping transparent `-logo` and `-icon` files, writing atomically, updating DB URLs before cleanup, and keeping `onError` card/thumbnail fallbacks.
  - Added **App Data Footprint & Artwork Compressor** in **Settings → Backups & Activity** with **1080p Space Saver**, **2K Balanced (Recommended)**, and **4K Sharp** presets.
- **Multi-Provider AI & Library Grounding (`Settings → AI & Voice`):**
  - Added support for **Ollama**, **LM Studio**, **Google Gemini**, **OpenAI**, **Anthropic Claude**, **OpenRouter**, and **Custom OpenAI-compatible** endpoints (including NVIDIA NIM / reasoning models with `<think>` cleanup and `reasoning_content` fallback) alongside built-in offline GGUF.
  - Grounded **AI Companion** chat, **Smart Filter**, **Library Recommender**, **Theme CSS Studio**, and **FPS HUD Studio** in your selected provider and actual library inventory (with short-session installed-only picks and casual-greeting handling).
- **Complete AI Theme Suite + Welcome Splash (`Settings → Themes & Addons`):**
  - Added **Create App + Welcome + HUD (.json)** to generate and apply a full matching **App Palette + Animated Welcome Splash + FPS HUD** bundle from one prompt using any local or online model, plus JSON export and a built-in **AI Theme Schema & Prompt Guide** for external AI tools.
- **Security Hardening & Stability Fixes:**
  - Restricted saved API keys inside the Electron main process (never returned over IPC), forced `https://` for remote AI hosts, added `enc2:` machine-scoped AES-256-GCM fallback encryption when an OS keyring is unavailable, injected a strict production CSP in `app-dist/index.html`, and fixed `Settings`, `Game Dossier`, and Excel import reference crashes.
- **Optional Owned-Library Sync (No Passwords):** Added opt-in **SteamID64** Web API sync and **GOG Galaxy local cache (`galaxy-2.0.db`)** sync in **Settings → Backups & Activity** to import owned uninstalled games without storing store passwords.

---

## [v1.4.8] — 2026-12-10

### All 25 Emulators with Dedicated Console UIs, Master ROMs Root & Linux Beta
This release rolls up all emulator platform additions, UI overhauls, scanner upgrades, and Linux support since `v1.4.1` into one release.

- **18 New Emulators & Frontends with Structurally Dedicated Console UIs (25 Total):**
  - **RMG** (Nintendo 64) — Charcoal 3D cartridge carousel with C-button / A-B controller dock (`.z64`, `.n64`, `.v64`).
  - **Stella** (Atari 2600) — Walnut woodgrain & chrome switch fascia, phosphor CRT display with scanlines, and ribbed cartridge end-label rack (`.a26`, `.bin`).
  - **a7800** (Atari 7800) — Brushed-metal ProSystem rainbow stripe bar, cover strip, and console deck (`.a78`, `.bin`).
  - **Handy** (Atari Lynx) — Horizontal Lynx handheld hardware bezel with D-pad/OPT controls, amber LED, and bottom card tray (`.lnx`).
  - **Altirra** (Atari 8-bit / 5200) — Classic 800XL cream & brown fascia, silver function keys, and amber DOS `D1:` directory index (`.atr`, `.xex`, `.a52`, `.car`).
  - **DuckStation** (PlayStation 1) — 1994 BIOS geometric Memory Card 15-block grid and CD tray with multi-disc `.m3u` support (`.chd`, `.cue`, `.pbp`, `.m3u`, `.iso`, `.bin`).
  - **Lime 3DS** (Nintendo 3DS) — Glossy ceramic Home Menu with stacked 3D top banner and square Touch Screen icon grid (`.3ds`, `.cci`, `.cia`, `.cxi`).
  - **Cemu** (Wii U) — Glossy WaraWara Plaza tile grid with translucent frosted GamePad bottom dock and `mlc01` save mapping (`.wua`, `.wux`, `.wud`, `.rpx`).
  - **RetroArch** (Multi-Core) — Authentic 3-pane Ozone UI (left category rail, center `.lpl` / ROM list, right boxart inspector).
  - **ares** (Multi-System: Genesis / Saturn / Neo Geo / Master System / 32X) — Angled Cover-Flow shelf with bottom transport deck (`.md`, `.gen`, `.smd`, `.sms`, `.gg`, `.32x`, `.chd`, `.cue`, `.ngp`, `.ngc`).
  - **BigPEmu** (Atari Jaguar) — Matte-black console arch with curved 64-bit crimson trim, cart spotlight, and 12-key keypad strip (`.j64`, `.jag`, `.abs`, `.cof`).
  - **xemu** (Original Xbox) — 2001 neon-green pulsing orb backdrop, slanted translucent menu pills, and jewel detail bay (`.iso`, `.xiso`).
  - **Xenia Canary** (Xbox 360) — Metallic Guide ring header with color-coded vertical Blade spines (`Games / Saves / Setup`), cover strip, and details deck (`.iso`, `.xex`, `.zar`).
  - **RPCS3** (PlayStation 3) — Animated silk wave, horizontal XMB category bar, vertical game column, and frosted inspector panel (`.iso`, `.bin`, `.pkg`, `.self`, `.edat`).
  - **Vita3K** (PlayStation Vita) — Cobalt LiveArea glossy spherical icon bubbles and top-right peel-corner launch sheet (`.vpk`).
  - **Eden** (Nintendo Switch) — Horizon dark-charcoal single-row square tile carousel with bottom circular applet dock (`.nsp`, `.xci`, `.nro`, `.nca`).
  - **shadPS4** (PlayStation 4) — Royal-blue Orbis wave, horizontal software ribbon, and drop-down Start Application drawer (`.pkg`, `.bin`, `.elf`).
  - **ES-DE** (EmulationStation Desktop Edition) — Full marquee hero stage over a translucent bottom gamelist strip for `gamelist.xml` and direct frontend launch.
- **Game Title & File Size Bug Fix across Emulator Views:** Fixed all `v1.4.2–v1.4.6` emulator views reading `title` and `size_bytes` instead of SQLite's `canonical_title` and `install_size_bytes`, so scanned ROM titles and sizes display accurately alongside save-backup/guide/art/dossier actions.
- **Master Emulator & ROMs Root Selectors (`Settings → Emulators`):** Separate **Master Emulators Root** (`rootDir`) and **Master ROMs Root** (`romsRootDir`) selectors so you can store emulators and ROMs on different drives while auto-mapping all 25 consoles cleanly, plus collapsible per-emulator cards with `All / Configured / Missing Exe` filters.
- **Linux Beta (Desktop, Steam Deck / SteamOS, Bazzite, ChimeraOS):**
  - Added `AppImage`, `.deb`, and `.tar.gz` build targets (`npm run dist:linux`) plus an `ubuntu-latest` GitHub Actions job in `.github/workflows/release.yml` so tagging a release builds Windows and Linux together.
  - Replaced Windows-only registry/PowerShell/WMI paths (`osPlatform.cjs`) with Linux `ps`, `df -B1 -P` (including SteamOS `/run/media/` mounts), `/sys/class/hwmon`, `/sys/class/power_supply`, and `lspci`.
  - Added native Linux store scanners (`linuxStoreScanner.cjs`) for Steam (`.local/share/Steam` & Flatpak), Heroic (Epic/GOG/Amazon), Lutris, Bottles, and Flatpak, plus `.AppImage` / binary detection across all 25 emulators.
- **Descriptive GitHub Release Titles:** Updated `.github/workflows/release.yml` so GitHub Releases pull the release subtitle directly from `CHANGELOG.md` (`Logpile vX.Y.Z — <Subtitle>`).
- **Note on Emulator & Linux Testing:** All 25 emulators were tested with free homebrew ROMs and automated unit tests (`tests/emulators.test.cjs`), not full commercial game backups; Linux builds and scanners were unit-tested via mocked Linux paths (`tests/linuxPort.test.cjs`) ahead of live USB/handheld hardware testing for `v1.5.0`. If you hit issues with your own ROMs or Linux setup, open an issue on GitHub.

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
