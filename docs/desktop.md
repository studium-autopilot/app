# The Windows app

**Maintenance mode (Philip, 21.12.):** the Windows app ships with every release train and gets security and compatibility fixes,
but no Windows-only features.

- **Sessions:** no spellcheck dictionary download, no proxy lookup (WPAD).
- **Mail:** certificates are checked against Node's bundled Mozilla roots, never Windows' store, so a TLS-inspection root isn't
  trusted.
- **Sync relay:** a locked or unreadable `studium.db` is never taken for a new install.
- **PDF text** (search, changed pages): PDFium as WebAssembly in a process of its own, one PDF at a time, with limits on time, memory
  and size. A PDF past them counts as one without text.
- **Reminders, Store package:** Windows holds the phones' plan and shows each one, the app closed or not; `reminders.exe`
  (`src/reminders`, C# 5, compiled by Windows' own compiler) hands it over and keeps a copy (`data\windows-reminders.json`). Windows drops
  what comes due while the PC is off or signed out, and after a sleep shows only what came due in its last few minutes. A task Windows starts
  every 15 minutes shows the others afterwards as missed, for 24 hours; Windows' System log tells a dropped one from one the student wiped away.
- **Reminders, any other build:** Windows takes none for later without a package identity, so the main process keeps the plan
  (`data\reminders.json`) and shows each one while the app runs; what came due in the last 24 hours before a start shows then. Electron writes a
  Start menu shortcut and a COM entry (`HKCU\Software\Classes\CLSID`) with the first one, a build from source too.
- **"Fehlt etwas?":** the page hands the main process the request's JSON, never an address; it goes to `SUGGESTION_URL` alone. A
  missing programme a version without it kept on the PC isn't sent until the student names it again.
- **AI connector:** the page hands the main process a path below `/v1/`, never an address; it goes to `CONNECTOR_ORIGIN` alone, and
  never below `/v1/sync/`. The link's secrets lie in the vault, and the page reads them for the request that needs them.
  A PC links through `open` (`LINK_OPEN` on the server, `docs/connector.md`).
- **Links** (`studiumautopilot://termine`): the Store package and the installer register them, a start from source doesn't. Any website
  can send one, so the main process takes only the pages and parameters `linkedPage` names (`packages/bridge/src/appLink.ts`), alone on the
  command line, and refuses to start on any other. A new page that links should open gets its line there.
- **Files:** uninstalling the Store app keeps `Documents\Studium Autopilot`.

## Commands
```
pnpm --filter @studium-autopilot/desktop run build -- --web
npx electron apps/desktop
pnpm --filter @studium-autopilot/desktop run smoke
pnpm --filter @studium-autopilot/desktop run install-check
pnpm run dist:store
npx electron-fuses read --app "<exe>"
```
- **Launch arguments** (source builds only): `npx electron apps/desktop --sa-profile=<dir> --sa-query="?saDemo=1"`
- **Installer:** `pnpm --filter @studium-autopilot/desktop run dist`, before `dist:store` (it empties `artifacts/desktop/`).
- Store test-signing (it changes `LocalMachine\TrustedPeople`), the upload and the submission need Philip's OK.
