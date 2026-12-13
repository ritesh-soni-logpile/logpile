# Logpile — Best Free Offline PC Game Launcher & Library Manager (Playnite Alternative)
> **The lightweight, open-source PC game launcher, library manager, emulator frontend, and game saver for Windows (plus Linux Beta). Built as an offline alternative to Playnite and GOG Galaxy. Unify games across Steam, Epic, GOG, 25 console emulators, and portable SSDs with automatic save backups, HowLongToBeat backlog tracking, 66 custom HUD overlays, 2K/4K artwork compression, optional Ollama/API AI chat, and zero cloud tracking.**

[![Release](https://img.shields.io/github/v/release/ritesh-soni-logpile/logpile?style=for-the-badge&color=22c55e)](https://github.com/ritesh-soni-logpile/logpile/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%2B%20Linux%20Beta-blue?style=for-the-badge&logo=windows)](https://github.com/ritesh-soni-logpile/logpile/releases/latest)
[![License](https://img.shields.io/badge/License-MIT-purple?style=for-the-badge)](LICENSE)
[![Zero Cloud](https://img.shields.io/badge/Telemetry-0%25%20Offline-emerald?style=for-the-badge)](#)
[![Website](https://img.shields.io/badge/Website-logpile.in-00ad9f?style=for-the-badge)](https://logpile.in)
[![itch.io](https://img.shields.io/badge/itch.io-Play%20Store-fa5c5c?style=for-the-badge&logo=itchdotio)](https://logpile.itch.io/logpile)
[![AlternativeTo](https://img.shields.io/badge/AlternativeTo-Listed-267ecb?style=for-the-badge)](https://alternativeto.net/software/logpile-desktop/about/)

<p align="center">
  <a href="https://github.com/ritesh-soni-logpile/logpile/releases/download/v1.4.81/Logpile.Setup.1.4.81.exe">
    <img src="https://img.shields.io/badge/Download-Installer%20(.exe)%20--%20v1.4.81-2ea44f?style=for-the-badge&logo=windows" alt="Download Installer" />
  </a>
  &nbsp;&nbsp;
  <a href="https://github.com/ritesh-soni-logpile/logpile/releases/download/v1.4.81/Logpile-1.4.81-win.zip">
    <img src="https://img.shields.io/badge/Download-Portable%20(.zip)%20--%20v1.4.81-0969da?style=for-the-badge&logo=zip" alt="Download Portable" />
  </a>
</p>

<p align="center">
  <sub>Windows code signing via <a href="https://signpath.org/">SignPath Foundation</a> (integration in progress).</sub>
</p>

<!-- Hero Demonstration -->
<p align="center">
  <img src="docs/assets/desktop-library-kinetic.jpg" alt="Logpile Desktop Library (Kinetic Theme)" width="100%" />
</p>

## Why Gamers Choose Logpile (Playnite & GOG Galaxy Alternative)
Most PC game launchers and library managers are storefronts first. They run heavy web browsers in the background, demand account logins just to view games on your own drives, and break when Windows shifts an external SSD from `D:` to `E:`. They also leave you guessing whether a shared Steam Family title is actually free to play before you launch it.

Logpile is built for gamers who want the best offline PC game launcher, library manager, and game saver:
- **Playnite & GOG Galaxy Alternative:** Discovers and launches your installed games directly from disk without mandatory store logins, third-party sync plugins, or memory bloat. Optional owned-library sync (SteamID64 / GOG local cache) is opt-in only.
- **25 PC Storefronts + Linux Stores:** Deep scanning across Steam, Epic Games (v1 + v2), GOG, Xbox / Game Pass, EA App, Ubisoft Connect, Amazon Games, Battle.net, Riot, itch.io, Netmarble, LoadingBay, HoYoPlay, Linux Heroic/Lutris/Bottles/Flatpak, and portable SSD game directories.
- **Duplicate Installs Advisor:** Detects multi-store duplicates (e.g. Steam + Epic + Game Pass copies), advises which to keep, and shows reclaimable disk space.
- **App Data Debloat & 2K/4K Artwork Compressor:** Auto-prunes old database snapshots cleanly and lets you choose `1080p`, `2K`, or `4K` artwork quality without losing gigabytes to duplicate `.png`/`.jpg` cache files.
- **Automated Game Saver:** Automatically monitors local game save folders and creates rolling timestamped ZIP backups after play sessions.
- **Portable SSD Path Healing:** Automatically updates drive letters and portable paths so games keep working when you plug your SSD into another PC.
- **66 Themed Performance HUDs:** Custom in-game FPS and hardware telemetry overlays powered by Intel PresentMon with zero game DLL injection.
- **Optional Local or Cloud AI Chat:** Run a built-in offline `.gguf` model, connect Ollama / LM Studio, or plug in your own encrypted Gemini, OpenAI, Claude, or OpenRouter API key.
- **HowLongToBeat Backlog Tracker:** Built-in Excel and CSV backlog import with campaign debt calculation.
- **Private by Design:** Open-source MIT license, zero tracking, and zero Logpile telemetry servers.

---

## How Logpile Compares

<p align="center">
  <img width="100%" alt="Logpile Feature Comparison" src="docs/assets/comparison_table.png" />
</p>

<details>
<summary><strong>View comparison table as text</strong></summary>

| Feature | Logpile v1.4.81 | Steam | Playnite | GOG Galaxy | LaunchBox |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Local Game Detection** | **No mandatory logins:** Installed games scan drives directly; owned-game sync is optional | Store account login required | Account logins required for library sync | GOG account login required | Account logins or store tokens required |
| **PC Store & Launcher Coverage** | **25 Stores + Linux & Folders:** Steam, Epic, GOG, Xbox, EA, Ubisoft, Amazon, Itch.io, Battle.net, Riot, Heroic, Lutris, Flatpak & more | Steam only | Via store plugins | Via community integrations | Via store imports |
| **Duplicate Installs Advisor** | **Built-in:** Detects multi-store installs, suggests which to keep/uninstall & shows reclaimable GB | No | Manual / no advisor | No | No |
| **Bulk Backlog Import** | **Built-in:** Import entire uninstalled library via Excel / CSV | No (Single manual shortcut only) | Plugin required | No | Plugin required |
| **Portable Drive Path Healing** | **Built-in:** Auto-adapts when drive letters change (`D:` to `E:`) | Breaks on drive letter change | Breaks on drive letter change | Breaks on drive letter change | Breaks on drive letter change |
| **Safe Game Mover & Uninstall** | **Built-in with rollback:** Moves Steam, Epic, GOG, Amazon, itch & Riot + in-app uninstall | Move within Steam folders only | Uninstall only | Fixed install path | Manual moves |
| **Live Steam Family Status** | **Yes:** Checks if shared game is free to play before launch | In-app store client only | No live check | No live check | No live check |
| **Automated Save Backups** | **Built-in:** Automatic rolling local ZIP archives | Cloud only (for supported games) | Plugin required (e.g. Ludusavi) | Cloud only (for supported games) | Plugin required |
| **Offline Strategy Guides** | **Built-in:** Offline guide, map & tip viewer | Community web browser tabs only | External browser links only | External browser links only | External browser links only |
| **Themed Performance HUD** | **66 Custom Styles:** PresentMon + HWiNFO in-game overlays (zero DLL injection) | Basic plain text FPS counter | Third-party tools needed (RTSS) | Basic plain text FPS counter | Third-party tools needed |
| **Theme Studio & Custom CSS** | **Built-in:** Live CSS injector, natural language synthesis, 8 community themes | No | Third-party skin plugins | No | Themes via community themes |
| **Full Page & 4K Brag Snaps** | **Built-in:** Continuous vertical dossier, dashboard & settings capture + 4K UHD gallery posters | Basic desktop screenshot | Screenshot plugins | Basic screenshot | Basic screenshot |
| **Big Picture Console Mode** | **5 Theme Worlds:** Distinct 10-foot UIs, Couch OSK, Adaptive Glyphs & Voice AI | One fixed layout | Fullscreen mode (theme-dependent) | No | Paid Big Box mode |
| **Emulator Mode** | **All 25 Consoles & Frontends:** Dedicated console UIs (PS1–PS4, Switch, Xbox/360, Nintendo, Atari, RetroArch, ares, ES-DE), dual Master Roots & save ZIPs | Manual non-Steam shortcuts only | Manual emulator setup | No | Built-in importer (paid Big Box for console UI) |
| **OS & Handheld Support** | **Windows + Linux Beta:** Windows Installer/ZIP + AppImage, `.deb` & `.tar.gz` (Steam Deck / SteamOS, Bazzite) | Win, Linux, macOS, SteamOS | Windows only | Windows & macOS | Windows & Android |
| **Controller Auto-Detect** | **Yes:** Instant plug-and-play detection | Big Picture mode or manual setup | Wake-up button press required | Manual setup / limited | Wake-up button press required |
| **AI & Storage Control** | **Local + Optional APIs & Debloat:** Offline `.gguf`, Ollama, LM Studio, own API keys + `1080p/2K/4K` artwork compressor & SteamID64/GOG cache sync | Cloud saves & store sync | Third-party plugins | Account cloud sync | Manual metadata & paid features |
| **Privacy & Offline First** | **MIT Open Source:** Zero tracking, encrypted local keys, opt-in network calls only | Closed source, store accounts & tracking | Open source, relies on store logins | Closed source, accounts & telemetry | Closed source, logins for metadata |

</details>

---

## Visual Showcase & Key Features

### 1. Big Picture Console Mode: 5 Distinct Theme Worlds
Press `F11`, `Ctrl+Shift+F`, or click **Console Mode** in the top bar to switch into an authentic 10-foot couch interface. Logpile features five distinct theme worlds, full controller navigation with auto-detected Xbox, PlayStation, and Nintendo Switch glyphs, an on-screen virtual keyboard (OSK), and voice-assisted backlog prompts.

<p align="center">
  <img src="docs/assets/console-mode-kinetic.jpg" width="49%" alt="Console Mode - Kinetic Motorsport HUD" />
  <img src="docs/assets/console-mode-cinematic.jpg" width="49%" alt="Console Mode - Cinematic Screening Room" />
</p>
<p align="center">
  <img src="docs/assets/console-mode-atmospheric.jpg" width="32%" alt="Console Mode - Atmospheric Survival-Horror Ledger" />
  <img src="docs/assets/console-mode-playful.jpg" width="32%" alt="Console Mode - Playful Surprise Capsule" />
  <img src="docs/assets/console-mode-competitive.jpg" width="32%" alt="Console Mode - Competitive Match Lobby" />
</p>

- **Kinetic:** Dark asphalt motorsport telemetry strip (`HRS_LOGGED`, `EST_RUN`, `DRIVE_STATE`), 5-slot slanted Track Strip, and Starting-Grid Gantry.
- **Cinematic:** Full-bleed IMAX screening room with marquee styling, bottom title counter, and a centered Today's Pick reel.
- **Atmospheric:** Survival-horror save-room view with mist effects, 5-row sliding vertical Case Ledger, and Analog Signal Receiver.
- **Playful:** 3-slot wrap-around 16:9 landscape tile carousel with Surprise Capsule Daily Pick.
- **Competitive:** 3-zone tactical match lobby with storefront status LEDs, corner-reticle showcase, and Matchmaking Queue Scanner.

---

### 2. Dynamic Game Dossier & Save Sentinel
Selecting any game opens its dedicated Dossier stage, adapting color and styling to your active sanctuary theme.

<p align="center">
  <img src="docs/assets/game-dossier-full.png" width="82%" alt="Logpile Full Game Dossier - Middle-earth: Shadow of War (Competitive Theme)" />
</p>

- **Specs & Details:** Developer, publisher, release date, platform tags, and HowLongToBeat completion times.
- **Series & Franchise Matcher:** Intelligently groups and displays all owned titles across the same franchise.
- **Automated Rolling Save Backups:** Real-time directory monitoring with rolling timestamped ZIP archives before and after game sessions.
- **Launch Arguments & Mod Profiles:** Custom launch directives and flags persisted per title (e.g. `-dx11 -novid`).

---

### 3. Sanctuary Analytics & Duplicate Installs Advisor
Manage your library storage and gain deep visibility into your backlog distribution across stores and drives.

<p align="center">
  <img src="docs/assets/sanctuary-dashboard.jpg" alt="Sanctuary Dashboard & Storage Saver" width="100%" />
</p>

- **Duplicate Installs & Storage Saver:** Highlights titles installed on multiple stores (e.g., Steam + Epic Games), recommends which edition to keep based on save compatibility and playtime, and displays reclaimable gigabytes.
- **Backlog Campaign Debt:** Automatic HowLongToBeat campaign time calculations against your unplayed titles.

---

### 4. 66 Themed Performance HUD Overlays
Logpile includes 66 built-in in-game telemetry HUD styles powered by Intel PresentMon (DirectX 11/12 & Vulkan) on Windows and `hwmon`/battery telemetry on Linux, with zero game DLL injection and true 1% lows.

<p align="center">
  <img src="docs/assets/hud-showcase.png" alt="Logpile Themed Performance HUD Showcase" width="100%" />
</p>

- **Themed Aesthetic Overlays:** Cyberpunk Netrunner, 8-Bit GameBoy, F1 Motorsport Telemetry, Retro Winamp 1999, Silver Wolf Medallion, Vault Pip-Boy 3000, and more.
- **Custom HUD Theme Studio:** Dial in colors, font families, and telemetry gauges manually or generate styles from text prompts using offline presets.

---

### 5. 4K Ultra-Wide Brag Showcase Collage Engine
Export your game sanctuary into balanced high-resolution gallery posters across multiple sanctuary themes, accent palettes, and aspect ratios (Full Grid, 16:9, 9:16, 1:1) in a single click with automatic clipboard copy.

<p align="center">
  <img src="docs/assets/brag-showcase-amber.jpg" width="24%" alt="Logpile 4K Brag Showcase - Amber Gold" />
  <img src="docs/assets/brag-showcase-crimson.jpg" width="24%" alt="Logpile 4K Brag Showcase - Crimson Red" />
  <img src="docs/assets/brag-showcase-emerald.jpg" width="24%" alt="Logpile 4K Brag Showcase - Emerald Green" />
  <img src="docs/assets/brag-showcase-slate.jpg" width="24%" alt="Logpile 4K Brag Showcase - OLED Slate" />
</p>

- **Dynamic Aspect Ratios & Title Wrapping:** Dynamic column scaling, high-DPI aspect-fill cover rendering, and multi-line title wrapping to prevent name clipping.
- **Whole-Page Continuous Stitching:** Capture complete scrollable pages—including full game dossiers, Sanctuary Dashboard, Today's Pick, and Settings—into single seamless vertical images.

---

## What's New in v1.4.81

### Storage Debloat, 2K/4K Artwork Compressor, Multi-Provider AI & Publisher List Fix
- **App Data Debloat & 2K/4K Artwork Compressor (`Settings → Backups & Activity`):** Stopped every DB snapshot from duplicating the whole artwork cache into `backups/` (auto-capped at 10 DB snapshots), runs a non-blocking cleanup once after updating, and lets you compress artwork cleanly to **1080p**, **2K (Recommended)**, or **4K**.
- **Multi-Provider AI (`Settings → AI & Voice`):** Alongside local `.gguf` models, you can now connect **Ollama**, **LM Studio**, **Google Gemini**, **OpenAI**, **Anthropic Claude**, **OpenRouter**, or any HTTPS OpenAI-compatible server with keys encrypted locally (and never sent back to the UI).
- **Optional Owned-Library Sync (`No Passwords`):** Opt-in **SteamID64** Web API sync and local **GOG Galaxy (`galaxy-2.0.db`)** sync for importing uninstalled owned games without giving Logpile store passwords.
- **Publisher Launchers Cleanup:** Emulators now stay cleanly inside the **Emulators** view instead of cluttering the PC **Publisher Launchers** sidebar.
- **Included from `v1.4.8`:** All 25 emulators & frontends with distinct console UIs, dual Master Emulators + Master ROMs Root selectors, and Linux Beta (`AppImage`, `.deb`, `.tar.gz`).

> **Note on Emulator & Linux Testing:** All 25 emulators were tested with free homebrew ROMs and automated unit tests (`tests/emulators.test.cjs`), not full commercial game backups; Linux builds and scanners were tested via mocked unit tests (`tests/linuxPort.test.cjs`) ahead of live USB/handheld hardware testing for `v1.5.0`. If you run into any bugs with your own ROMs or Linux distro, please open an issue on GitHub.

👉 **[View Full Version History & Changelog (v1.3.5 - v1.4.81)](CHANGELOG.md)**

---

## Architecture & Tech Stack
- **Shell:** Electron 34 with strict `contextIsolation: true`, zero raw IPC leaks, and sandbox-isolated window navigation.
- **Frontend:** React 18, Vite, Tailwind CSS, virtualized catalog grid, and native 60fps Gamepad API polling that auto-pauses during gameplay.
- **In-Game Telemetry:** Integrated Intel PresentMon (MIT License) for real-time DirectX 11/12 and Vulkan frame time velocity, true 1% lows, GPU/VRAM load, and hardware engine bottleneck detection without game DLL injection.
- **Local Database:** SQLite with FTS5 full-text indexing via `better-sqlite3`.
- **Offline Intelligence:** Embedded `node-llama-cpp` for local quantized GGUF inference + offline speech recognition (STT) and Windows native SAPI (TTS).

---

## Quickstart

### For Gamers
1. Grab the latest installer, portable ZIP, or Linux Beta package from [Releases](https://github.com/ritesh-soni-logpile/logpile/releases/latest):
   - **Windows Installer:** [`Logpile.Setup.1.4.81.exe`](https://github.com/ritesh-soni-logpile/logpile/releases/download/v1.4.81/Logpile.Setup.1.4.81.exe)
   - **Windows Portable (.zip):** [`Logpile-1.4.81-win.zip`](https://github.com/ritesh-soni-logpile/logpile/releases/download/v1.4.81/Logpile-1.4.81-win.zip)
   - **Linux Beta:** Grab the `.AppImage`, `.deb`, or `.tar.gz` asset directly from [v1.4.81 Releases](https://github.com/ritesh-soni-logpile/logpile/releases/tag/v1.4.81) (built via GitHub Actions).
2. Extract or install to any internal drive or portable SSD (`logpile_data/` stores all assets self-contained).
3. *(Optional)* Drop any quantized `.gguf` model into the `/models` directory to enable offline conversational backlog guidance.

#### Recommended Offline AI Models (Optional)
Logpile runs local GGUF models via `node-llama-cpp` for conversational backlog guidance, custom HUD/CSS theme synthesis, and offline chat. Download any `.gguf` file and drop it into your `/models` folder.

| System / VRAM | Best Pick | Quant File | Approx. Size |
| :--- | :--- | :--- | :--- |
| **CPU Only (8-16 GB RAM)** | [Qwen3.5-2B EmperoAI Distill](https://huggingface.co/mradermacher/Qwen3.5-2B-EmperoAI-Qwen3.8-Distill-Heretic-Abliterated-i1-GGUF) | `Q4_K_M` or `Q5_K_M` | 1.1 - 1.4 GB |
| **CPU Only (32 GB+ RAM)** | [Qwen3.5-4B EmperoAI Distill](https://huggingface.co/mradermacher/Qwen3.5-4B-EmperoAI-Qwen3.8-Distill-Heretic-Abliterated-i1-GGUF) | `Q4_K_M` | ~2.7 GB |
| **4 GB VRAM** | [Qwen3.5-4B EmperoAI Distill](https://huggingface.co/mradermacher/Qwen3.5-4B-EmperoAI-Qwen3.8-Distill-Heretic-Abliterated-i1-GGUF) | `IQ4_XS` or `Q4_K_M` | 2.5 - 2.7 GB |
| **6 GB VRAM** | [Qwen3.5-4B EmperoAI Distill](https://huggingface.co/mradermacher/Qwen3.5-4B-EmperoAI-Qwen3.8-Distill-Heretic-Abliterated-i1-GGUF) | `Q6_K` or `Q8_0` | 3.5 - 4.5 GB |
| **8 GB VRAM** | [Qwen3.5-9B Heretic v2](https://huggingface.co/mradermacher/Qwen3.5-9B-heretic-v2-i1-GGUF) | `Q4_K_M` | ~5.5 GB |
| **12 GB VRAM** | [Qwen3.5-9B Heretic v2](https://huggingface.co/mradermacher/Qwen3.5-9B-heretic-v2-i1-GGUF) | `Q6_K` or `Q8_0` | 7.5 - 9.5 GB |
| **16 - 32 GB VRAM** | [Qwen3.5-9B Heretic v2](https://huggingface.co/mradermacher/Qwen3.5-9B-heretic-v2-i1-GGUF) | `Q8_0` or `F16` | 9.5 - 18 GB |

> **Hardware Guard Tip:** Enable automatic AI memory purge in Settings to clear loaded models from RAM/VRAM the moment a game launches.
>
> **Security & Privacy (Encrypted Key Storage):** Your SteamGridDB, IGDB, and optional Cloud AI API keys are encrypted locally using OS Keyring / Windows DPAPI (`safeStorage`, with an `enc2:` AES-256-GCM fallback if a Linux keyring daemon is absent) and stay inside the main Electron process. Remote AI endpoints enforce HTTPS (plain HTTP is allowed only for local Ollama / LM Studio on `localhost`), and production builds enforce a strict Content-Security-Policy with `sandbox: true` and `contextIsolation: true`. Even if you share your `logpile.db` for troubleshooting, DPAPI-encrypted keys cannot be decrypted by others.
>
> **Windows SmartScreen & UAC Note:** Logpile is an independent open-source project and its `.exe` installer is currently unsigned, so Windows Defender SmartScreen may show *"Windows protected your PC"* on first run (click **More info → Run anyway**). Additionally, some standalone games and native uninstallers (`unins000.exe` / `UninstallString`) require Windows Administrator privileges; Logpile never bypasses UAC—it triggers the standard Windows UAC prompt when needed (or when using **Run as Administrator**) and notifies you if admin access is cancelled or unavailable.

<details>
<summary><strong>More Compatible Models (1.5B to 9B)</strong></summary>

- **1.5B - 2B (Ultra-Fast / Low RAM):** [Qwen3.5-2B Heretic GGUF](https://huggingface.co/tvall43/Qwen3.5-2B-heretic-gguf) · [Qwen2.5-1.5B Instruct Heretic](https://huggingface.co/saidutta69/Qwen2.5-1.5B-Instruct-heretic)
- **3B - 4B (Fast & Balanced):** [Gemma-4-E4B-it Heretic GGUF](https://huggingface.co/igorls/gemma-4-E4B-it-heretic-GGUF) · [Qwen3-4B Thinking Claude-4.5-Opus Distill](https://huggingface.co/mradermacher/Qwen3-4B-Thinking-2507-Claude-4.5-Opus-High-Reasoning-Distill-Heretic-Abliterated-i1-GGUF) · [Llama-3.2-3B Instruct Heretic](https://huggingface.co/DavidAU/Llama-3.2-3B-Instruct-heretic-ablitered-uncensored)
- **7B - 8B (Strong General & Reasoning):** [Qwen3-8B Hivemind Instruct Heretic](https://huggingface.co/DavidAU/Qwen3-8B-Hivemind-Instruct-Heretic-Abliterated-Uncensored-NEO-Imatrix-GGUF) · [DeepSeek-R1-0528 Qwen3-8B Heretic](https://huggingface.co/richardyoung/DeepSeek-R1-0528-Qwen3-8B-heretic-GGUF) · [Meta-Llama-3.1-8B Instruct Heretic](https://huggingface.co/saidutta69/Meta-Llama-3.1-8B-Instruct-heretic)
- **9B (Max Quality for 8 GB+ VRAM):** [DeepSeek-V4-Pro Qwen3.5-9B Heretic](https://huggingface.co/mradermacher/DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic-i1-GGUF) · [Qwen3.5-9B The Defiant Fable Heretic](https://huggingface.co/DavidAU/Qwen3.5-9B-The-Defiant-Fable-Uncensored-Heretic-NEO-IMATRIX-MAX-MTP-GGUF)

</details>

*Note: Logpile is an independent open-source project and is not affiliated with, endorsed by, or sponsored by Hugging Face or any of the model creators listed above. All models are third-party community suggestions and remain subject to their respective licenses.*

### For Developers
```bash
git clone https://github.com/ritesh-soni-logpile/logpile.git
cd logpile
npm install
npm run electron:dev
```

---

## Author & License

Logpile is designed, architected, and tested by **Corporate Introvert Gamer (Ritesh Soni)**.

This project is licensed under the [MIT License](LICENSE).

```
Copyright (c) 2026 Corporate Introvert Gamer (Ritesh Soni)
```

### Third-Party Software & Acknowledgments
- **Intel PresentMon:** In-game graphics telemetry powered by Intel PresentMon (MIT License). Copyright (c) Intel Corporation.
- **HWiNFO:** Hardware sensor telemetry via HWiNFO's Shared Memory Support (when enabled by the user in HWiNFO).
