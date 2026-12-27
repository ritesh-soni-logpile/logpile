# Security Policy

## Supported Versions
Security fixes are applied to the current `v1.4.x` release line on Windows and Linux Beta.

| Version | Supported |
| :--- | :--- |
| `v1.4.x` (Latest) | Yes |
| `< v1.4.0` | No (please update to latest release) |

## Architecture Safeguards
- **Renderer Isolation:** Strict `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and production Content-Security-Policy (`script-src 'self'; object-src 'none'; frame-src 'none'`).
- **Local Secret Storage:** API keys (SteamGridDB, IGDB, and optional Cloud AI providers) are encrypted locally via OS Keyring / Windows DPAPI (`safeStorage`, with `enc2:` AES-256-GCM fallback on keyring-less Linux setups) and stay inside the Electron main process — never returned back to the UI.
- **Transport Rules:** Public remote AI endpoints enforce `https://` (plain `http://` is permitted only for loopback, private LAN subnets, and Tailscale).
- **Local Media Serving:** `local-file://` checks extensions and restricts access to `logpile_data` and tracked install directories.

## Reporting a Vulnerability
If you find a security issue in Logpile or on `logpile.in`, please report it privately instead of opening a public issue:

- **Security:** `security@logpile.in`
- **Privacy:** `privacy@logpile.in`
- **General Support:** `support@logpile.in`

Please include the Logpile version, OS (`Windows` or Linux distro / AppImage / `.deb`), and clear reproduction steps.
