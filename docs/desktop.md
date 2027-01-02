# The Windows app

**Maintenance mode (Philip, 21.12.):** the Windows app ships with every release train and gets security and compatibility fixes,
but no Windows-only features.

- **Sessions:** no spellcheck dictionary download, no proxy lookup (WPAD).
- **Mail:** certificates are checked against Node's bundled Mozilla roots, never Windows' store, so a TLS-inspection root isn't
  trusted.
- **Uni-Login:** after a consent page or an unclear answer, one real click or key press in the window allows one login with the stored
  password. The main process sees the press itself (`uni/press.ts`) and never takes the page's word for it.
- **Sync relay:** a locked or unreadable `studium.db` is never taken for a new install.
- **PDF text** (search, changed pages): PDFium as WebAssembly in a process of its own, one PDF at a time, with limits on time, memory
  and size. A PDF past them counts as one without text.
- **Reminders:** Windows takes none for later, so the main process keeps the phones' plan (`data\reminders.json`) and shows each one
  while the app runs; what came due in the last 24 hours before a start shows then, marked as missed. Outside the Store package,
  Electron writes a Start menu shortcut and a COM entry (`HKCU\Software\Classes\CLSID`) with the first one, a build from source too.
- **"Fehlt etwas?":** the page hands the main process the request's JSON, never an address; it goes to `SUGGESTION_URL` alone. A
  missing programme a version without it kept on the PC isn't sent until the student names it again.
- **AI connector:** the page hands the main process a path below `/v1/`, never an address; it goes to `CONNECTOR_ORIGIN` alone, and
  never below `/v1/sync/`. The link's secrets lie in the vault, and the page reads them for the request that needs them.
  A PC links through `open` (`LINK_OPEN` on the server, `docs/connector.md`).
- **Own server:** the page asks for a request, the main process sends it by the phones' rules (`packages/bridge/src/mirror/mirrorHttp.ts`), only to an
  address the student confirmed in its own window, and puts the stored password in, which the page never gets. Here alone
  Windows' authorities count beside Node's (`ownServerFetch.ts`): a home server's own works once Windows trusts it, from the app's next start.
- **Links** (`studiumautopilot://termine`): the Store package and the installer register them, a start from source doesn't. Any website
  can send one, so the main process takes only the pages and parameters `linkedPage` names (`packages/bridge/src/appLink.ts`), alone on the
  command line, and refuses to start on any other. A new page that links should open gets its line there.
- **Files:** uninstalling the Store app keeps `Documents\Studium Autopilot`.
- **Another folder** (Einstellungen › Unterlagen und Daten): Windows' folder dialog, whose answer never comes from the page. The main process
  copies everything, checks each copy, switches over (`data\folder.json`) and only then deletes the old files, each once its bytes are at the new
  place. A move that is cut off goes on at the next start; what another program holds open goes then. Both copies need room meanwhile.
  A picked folder that is gone (a drive unplugged) stops the document sync and is never made again empty.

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
