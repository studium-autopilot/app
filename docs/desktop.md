# The Windows app

**Maintenance mode (Philip, 21.12.):** the Windows app ships with every release train and gets security and compatibility fixes,
but no Windows-only features.

- **Sessions:** no spellcheck dictionary download, no proxy lookup (WPAD).
- **Mail:** certificates are checked against Node's bundled Mozilla roots, never Windows' store, so a TLS-inspection root isn't
  trusted.
- **Sync relay:** a locked or unreadable `studium.db` is never taken for a new install.
- **PDF text** (search, changed pages): PDFium as WebAssembly in a process of its own, one PDF at a time, with limits on time, memory
  and size. A PDF past them counts as one without text.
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
