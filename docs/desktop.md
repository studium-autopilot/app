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
- **Refresh while closed, Store package:** the same task starts the app with `refresh`, at most once an hour, only online and never
  while Windows limits data in the background. The app shows no window, runs the phones' background refresh with its rules, and quits. A student who opens it
  meanwhile gets the window at once (`src/main/hiddenStart.ts`). Windows' own switch ends both: Settings › Apps › Installed apps ›
  Studium Autopilot › Advanced options › Background app permissions › Never. Reminders Windows already holds ring all the same.
- **Reminders, any other build:** Windows takes none for later without a package identity, so the main process keeps the plan
  (`data\reminders.json`) and shows each one while the app runs; what came due in the last 24 hours before a start shows then. Electron writes a
  Start menu shortcut and a COM entry (`HKCU\Software\Classes\CLSID`) with the first one, a build from source too.
- **"Fehlt etwas?":** the page hands the main process the request's JSON, never an address; it goes to `SUGGESTION_URL` alone. A
  missing programme a version without it kept on the PC isn't sent until the student names it again.
- **Urgent fixes of the page, between two Store versions** (`src/main/pageUpdate`): signed with the phones' key for exactly one app
  version; one start downloads it, the next shows it. It never replaces the main process, the preload, the content policy or the
  window's options. Anything wrong with it ends at the built-in page: no signature of ours, a changed file, a crash within 10 s of
  its first screen, two starts without a first screen. **The release asks for none yet** (`apps/desktop/scripts/build.mjs`); any other build takes
  them from `SA_TEST_PAGE_SITE`, signed for the certificate in the file `SA_TEST_PAGE_CERTIFICATE`.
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
