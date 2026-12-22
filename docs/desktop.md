# The Windows app

`apps/desktop`: Electron around the app's web export, with all device-specific access (university HTTP, SQLite, DPAPI secrets, student documents, mail sockets, sync relay) in Electron's main process behind a narrow preload bridge. The renderer has no Node access, and the main process enforces AGENTS.md rule 10 regardless of what the renderer requests.

**Maintenance mode (Philip, 21.12.):** the Windows app stays on the unified release train (Microsoft Store packages continue to build, pass `storeCheck.mjs` and ship with each release, and security/compatibility fixes remain maintained), with no new desktop-specific UI or feature investment. Shared mobile/web improvements still reach Windows through the common codebase.

## Architecture and Sandboxing
- **CSP:** own scripts only, connections only to self and `blob:`.
- **Sessions:** no spellchecker dictionary downloads (the Hunspell URL points to `127.0.0.1:1`), `--no-proxy-server` (no WPAD queries) and `--lang=de-DE`.

## Desktop UI Differences (`desktopScreens()`)
Previewable in the web harness with `--desktop`. An "Aktualisieren" button sits beside ≡, since a mouse can't pull; going back by key never discards typed text. No "Von Obsidian umsteigen" (no custom protocol registered).

## Main-Process Services (AGENTS.md Rule 10)
- **University HTTP & login:** central data fetches only `fetchCentralData` URLs (no cookies, size and time limits).
- **Files & Mark-of-the-Web:** Office, CSV and zip files open only with Mark-of-the-Web, so Protected View and SmartScreen apply.
- **Sync relay (`main/relay/`):** a locked or unreadable `studium.db` is never treated as a new install.
- **Mail (`main/mail/`):** certificates are checked against Node's bundled Mozilla CAs, ignoring the Windows trust store and TLS-inspection CAs. Attachments go to `%TEMP%\Studium Autopilot\postfach`, not `%APPDATA%`, which Store builds redirect away from external viewers.
- **Not in Windows app:** "Fehlt etwas?", notifications, PDF page text/search, AI connector, WebDAV mirror, iCloud sync, widgets, and self-updater.

## Commands
```
pnpm --filter @studium-autopilot/desktop run build -- --web    # build main, preload and web export
npx electron apps/desktop                 # run against real profile
npx electron apps/desktop --sa-profile=<dir> --sa-query="?saDemo=1"   # throwaway demo (source build only)
pnpm --filter @studium-autopilot/desktop run smoke             # headless-shell smoke test (needs display + Electron binary; CI runs it with -- --web)
pnpm --filter @studium-autopilot/desktop run dist              # unsigned NSIS tester installer (clean tree only)
pnpm --filter @studium-autopilot/desktop run install-check     # silent install, verify launch lock & screens, silent uninstall
pnpm run dist:store                        # Microsoft Store x64 AppX (clean tree only; --placeholder-identity for dry check)
```
Store listing texts, certification notes, and screenshots live in `apps/desktop/store/`.

## Packaging, Launch Lock and Store Submission
- **Launch arguments (`main/launch.ts`):** release builds accept no switches, so nobody points the shipped app at another profile, passes harness queries or attaches a debugger. Only source builds and the internal `--check` copy accept `--sa-profile` / `--sa-query`.
- **Electron fuses:** inspect with `npx electron-fuses read --app "<exe>"`.
- **NSIS tester installer:** needs a clean git tree (assume-unchanged and skip-worktree included). Installs per-user without admin; uninstall keeps `%APPDATA%` and `Documents\Studium Autopilot`. Unsigned (SmartScreen warning; Smart App Control blocks it).
- **Microsoft Store AppX:** the Partner Center identity lives only in `apps/desktop/scripts/storeIdentity.mjs`. Build the Store package after NSIS (`dist` empties `artifacts/desktop/`).
- **Store runtime notes:** the Store signs, hosts and updates the app. Uninstall deletes `%LOCALAPPDATA%\Packages\…` app data (keeping `Documents\Studium Autopilot`). Uninstall any NSIS build and clear `%APPDATA%\Studium Autopilot` before installing from the Store. Local test-signing changes `LocalMachine\TrustedPeople` and needs Philip's OK, as do uploading and submitting. WACK passes; its optional "Blocked executables" warning on Electron strings and ILIAS `cmd=` params is expected and non-blocking.
