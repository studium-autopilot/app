# The Windows app

`apps/desktop`: Electron around the app's web export (react-native-web through Expo), with everything device-specific in
Electron's main process. Same screens, same data model, same document tree as on iOS. The page gets no Node and reaches the main
process only through the preload's named calls, and the main process keeps AGENTS.md rule 10 whatever the page asks; the tests that
hold it to that are in AGENTS.md's rules table. The keys of our sync relay live in the main process too, and never reach the page
(› Sync relay).

## How it is put together

- **Pages** come from the app's own scheme `app://studium/`, served from the web export (a release export, without the debug
  screens), never from `file://`, which could read the disk. Every page has a Content-Security-Policy: only the app's own scripts,
  no connection but to itself and its own `blob:` data.
- **Window:** `contextIsolation`, no `nodeIntegration`, the renderer sandboxed, no `<webview>`. It never leaves `app://studium`:
  https links open in the student's browser; a link the page opens on purpose (its `Linking.openURL` asks for a new window, which
  the main process refuses and hands to Windows: `main/window.ts`) may also be plain http (a mail's), a bare `mailto:` address or
  a `tel:` number, for the mail program or the program for calls; other navigations and new windows are refused, and no
  permission is granted. The welcome has no "Von Obsidian umsteigen": the app registers no link Obsidian could answer with.
- **Sessions** (`apps/desktop/src/main/sessions.ts`): every Electron session, the default one and any made later, is set up before
  the start loads a page: no permission, and no spellchecker. On Windows Electron would otherwise download Hunspell dictionaries
  from Google's CDN (`redirector.gvt1.com`) into the profile's `Dictionaries` folder for languages Windows' own spellchecker lacks,
  in some versions even with `spellcheck: false` (electron/electron#55408); the download address points at port 1 of this PC,
  which Chromium never connects to, the language list is empty and the spellchecker is off. Chromium also runs with
  `--no-proxy-server`, appended before `ready`: it would otherwise look for a proxy script (WPAD: a DHCP query and DNS lookups of
  `wpad`, with UDP connects to Google's public DNS) and fetch one from any host that answers `wpad`. Only the app's own
  pages go through Chromium; the university, the central data and mail use Node's fetch and sockets, which never read its proxy.
- **Bridge:** one named function per call (`apps/desktop/src/channels.ts`). There is no generic invoke, no "fetch any URL" and no
  "read any path". The main process answers only the app's own page and checks every argument before anything runs. It sends the
  page three messages, which reach only the listeners the page gave: sync now and the window closes, without arguments, and a
  uni request's id as the university's answer to it and then its bytes arrive (so the page's session knows ILIAS answers while a
  large file still arrives, `native/desktopTransport.ts`), nothing of the answer.

## What the screens do differently

The screens ask `desktopScreens()`; iOS never takes these branches. The web harness shows them with `--desktop`, on the demo's data.
- **Refreshing:** a mouse can't pull, so "Aktualisieren" stands left of ≡ on every page, in the sync note's place. F5 and Ctrl+R
  (also with Shift or Ctrl) start the same full refresh from anywhere, a text field included. The app has no menu, so none of
  Electron's default shortcuts exists: nothing reloads the page, and no key opens the developer tools.
- **Keys for what a finger does:** Esc and Alt+Left go back as the back swipe does: a page or a sheet closes, also from an empty
  text field, as Esc cancels a Windows dialog. Never from a field holding text (no sheet asks before dropping it), nor Esc from a
  date or time field, whose picker it closes; while a dialog, menu or ≡'s pages are open, Esc closes those. In a learning
  session Space shows the answer and 1 to 4 press the ratings, as in Anki.
- **Size:** Windows has no text size the app could follow as iOS's Dynamic Type, so the window zooms as a browser does: Strg +
  Plus, Strg + Minus and Strg + 0, Strg with the wheel, and Darstellung › Größe (80 % to 200 %). Chromium keeps the size for the
  app's origin across restarts. The window's least width grows with the size, so the page is never narrower than at 100 %.
- **Words:** the documents are "Auf diesem PC", in `Dokumente › Studium Autopilot`, with nothing to choose and no iCloud notice.
  eduVPN's button opens the download of its Windows client instead of the App Store.
- **Text fields** (the web build, so the harness too): each is named by its label for a screen reader, and the uni password asks a
  password manager for the saved one.
- **Darstellung:** react-native-web can't set the page's appearance, so Hell and Dunkel set the window's (the bridge's
  `window.setAppearance`, Electron's `nativeTheme.themeSource`), whose `prefers-color-scheme` the page follows; Automatisch hands it
  back to Windows. The page sends it as it starts, from the stored setting.
- **Dates and times** (the web build): the browser's own date and time fields where the iPhone has SwiftUI's compact picker, typed
  digit by digit or picked from the calendar or time list (`ui/DateTimeRow.web.tsx`). Chromium runs in German (`--lang=de-DE`,
  `main/sessions.ts`, and the harness's Chromium too), so they read and show `TT.MM.JJJJ` and 24 hours on any Windows.

## What runs in the main process

The page's `AppStoreDeps` (`apps/mobile/src/native/desktopDeps.ts`) are answered by the main process:
- **Where things are:** the app's data (the databases `studium.db` and `search.db`, `secrets.json`, `login-state.json`, downloads in
  flight in `tmp\`) in `%APPDATA%\Studium Autopilot`, the documents in `Documents\Studium Autopilot`, opened mail attachments in
  `%TEMP%\Studium Autopilot\postfach` (› Mail).
- **Secrets** are each sealed with Electron's `safeStorage` (DPAPI: readable by this Windows user on this PC only); none is on disk
  in plain text.
- **SQL:** the renderer sends raw statements, but SQLite's authorizer refuses `ATTACH` (also inside `VACUUM INTO`), PRAGMAs the app
  doesn't use and `load_extension`, so the renderer's SQL reaches no file but the two databases.
- **Central data** (docs/central-data.md), the one request besides the university, its mail servers and the Studierendenwerk's
  meal plans: only the URLs `fetchCentralData` builds, each redirect hop checked the same way; no cookies, no header but `accept`,
  size and time limits as on the iPhone.
- **Sync relay:** the relay's keys, its sealing and its requests (› Sync relay).

**University (AGENTS.md rule 10, enforced here whatever the renderer asks):**
- One session per service, chosen by the URL's host on that service's allowlist. The session checks the request and the final URL,
  and the fetch under it every redirect hop, so a redirect never reaches a host off the list, or another service's host. One
  throttle per service: ILIAS ≤ 2 at once and ≥ 400 ms apart, Alma 1 per 2 s. Cookies stay in the main process; the renderer's
  headers are dropped.
- **The stored password never reaches the renderer.** Reading it there gives a placeholder that is random per run. The main process
  puts the password in its place only inside the login form POST (the IdP's `/idp/profile/…` with plain path segments only, or
  Alma's `/alma/rds`, each POST without following redirects), reading it from the vault right before that request. A placeholder
  anywhere else, or a password field sent anywhere else, ends as `blocked-host` and nothing is sent. A password the student just
  typed (the check of a new login) has to pass the same target check.
- **Login rules:** packages/uni's policy, applied by the main process to the answer to the POST that carried the stored password,
  or to the page its redirect led to, judged by packages/uni's own page classifiers. A rejection locks the stored password. An
  unclear answer, or a redirect after the POST whose target was never fetched, pauses that service for 24 h; a POST that got no
  answer at all changes nothing, as on the phone. A consent or second-factor page holds it back until a login works. Saving a
  password starts the rules over. This is stricter than the phone: the main process can't tell a tap from a background refresh, so
  a tap after an unclear answer also waits, and after a consent page a tap never gets the stored password going again. Entering the
  password again does, at once, and the Windows app says so: "Im Browser bei ILIAS bestätigen, dann Passwort neu eingeben".

**Files:** the student's folder is `Documents\Studium Autopilot`; there is no iCloud Drive here. The renderer names only app paths
`Documents/…` (also `Device/…`) and `tmp/…`. Refused before anything is touched: `..`, `.` and empty segments, backslashes, colons,
drive and UNC paths, controls, Windows device names, trailing dots and spaces, and a junction or link inside the folder that leads
elsewhere. Only `tmp/` is written directly. Documents get into the folder by the sync's move, so the tree and names are exactly
those of docs/documents.md, and size, time and hash are the real file's, so a file the student changed is kept as on iOS.
- **Mark-of-the-Web:** every download gets it (`Zone.Identifier`, `ZoneId=3`, no address, since ILIAS addresses name the course and
  can carry a session) before it shows in the folder, as a browser's download does: Office opens it in Protected View, SmartScreen
  checks it, Explorer passes it on to what is unpacked from a zip. A download the sync keeps in place, since the file there holds
  its bytes already (copied from another PC or a backup), gets it then, unless it has it (writing it changes the file's time). A
  volume that keeps no streams (FAT32, exFAT, some network shares) refuses the mark; the file arrives all the same, without it.
- **No half files:** when Documents is on another drive than the app data, the move copies the download into a staging file next to
  its target, hidden before its first byte, marks it, makes it visible and renames it into place, so neither the app nor Explorer
  shows half a file. A staging file a crash left behind is removed at the next start; only that pattern, never a student's file.
- **Files of one's own** ("Datei hinzufügen"): the page reads the file the chooser gave through its `blob:` address (the page's
  CSP allows `connect-src blob:`, the page's own memory), writes it into `tmp/` in 4 MB chunks and moves it into the module's
  folder as a download is moved, so it gets the Mark-of-the-Web too: the app can't tell where the file came from. Never onto a
  file there.
- **Opening and sharing:** opening a document uses the program Windows has for its type, and sharing selects the files in Explorer.
  Both take only `file://` URIs inside the folder. Whoever uploads to ILIAS picks a file's name and content, so only document types
  that can't run anything open (PDF, Office without macros, text, pictures, audio, video, zip), and Word, Excel and PowerPoint files
  and `.csv` (Excel opens it by default) only with the mark, since without it Protected View is off and their remote templates and
  links reach the network. A zip opens only with the mark too: Explorer passes a zip's mark on to what is unpacked from it, so one
  without would hand out unmarked Office files. Every other file, `.exe` to `.docm`, the slide show `.ppsx`, Markdown (its default
  program may be an editor that follows what a file links to), and an Office file or zip without the mark (on such a volume,
  unblocked or saved again by the student), is shown selected in Explorer, never started.

## Sync relay

Our relay (docs/relay.md) runs in the main process (`apps/desktop/src/main/relay/`): the app's own relay backend and setup steps
(`services/relay/keeper.ts`), the ones the iPhone runs, over the main process's vault and HTTP. The page gets the backend as a
`SyncBackend` and the setup steps as a `RelayKeeper`, whose calls are channels (`native/desktopRelay.ts`,
`native/desktopRelayKeeper.ts`): the files' plain text, listings, versions, reasons, outcomes and the device list with its labels
cross, and a code only to the call that asked for one ("Gerät hinzufügen"); nothing else does.
- **The keys stay here.** The space key S and the device token T are in `relay.space` in the vault (`safeStorage`), read right
  before the work that needs them; T goes only into a request's `Authorization` header, S into none. No channel takes or returns
  either, and the page's secret calls refuse every `relay.*` name in any letter case (`MAIN_PROCESS_SECRET`); the page's own
  wrapper reads them as none, so the start's clearing of an earlier install goes on. When the app's data is new at a start (no
  `studium.db`, or one without a device id, as the page decides it: an install that kept its app data, a database the student
  deleted, a first start that ended before its id was kept), the main process takes a space it finds there over never: the key
  goes and the device waits to be deleted on the server, as on the iPhone. A `studium.db` that is there but can't be read (another
  program still holds it after about 2 s of reads, or it is damaged) is not new, so `relay.space` stays: a scanner's or a backup
  tool's lock must never cost a live space its key, which nothing could bring back. Until the vault took that write, no call reads
  the space and no join is taken (that clearing would take the space just joined for the old one).
- **HTTP:** only `https://mcp.studium-autopilot.de/v1/sync/` and the relay's routes (the iPhone's `relayHttp` over Node's fetch,
  the address written into the main process), no cookies, no `Origin`, no redirect followed, an answer from another address
  counts as none, a time limit on every request and its body, at most 5 MB read.
- **When it syncs:** at start, a minute after a change (the store's timing, as on the iPhone), and when the window is shown
  again (restored from the taskbar, or a window that covered it gone), at most once in 5 minutes (`WINDOW_SYNC_EVERY_MS`). The
  relay sends no word of other devices' changes and the Windows app has no poll: a local timer on `powerMonitor`'s idle time asks
  the page for a sync when input returns after at least 5 minutes away, or after the PC woke or was unlocked, at most once in 5
  minutes, and the window's focus asks at most once in 5 minutes too (once a minute, a student who switches windows all day would
  pass the device's 400 requests a day). Each of these limits counts on its own, so a restore from the taskbar can ask twice (the
  window shown and its focus): at most about 24 relay requests an hour from them. The timer sends nothing itself, and asks only on
  a PC in a space.
- **Closing the window** (which quits the app) asks the page to send what waits and holds the close for that and every upload in
  flight, at most 5 s; a PC in no space closes at once.
- **Joining** is the welcome's "Ich nutze die App schon auf einem anderen Gerät" or Einstellungen' row, both only in a build whose
  deps have the relay: a sheet with the consent
  of a device that joins before the code field, and **Zustimmen und verbinden**. The code, this PC's label and the consent's
  version go to the main process (`relay:join`), which takes the join only with the version the app shows, claims it, keeps S and T
  in the vault before anything else goes with them, and sends its label; the page keeps the consent in the device value `relay`.
  From the welcome, the first sync follows within 10 s, and a finished first start on the other devices skips this one's. The consent
  belongs to the page: the main process checks only that the version is the one the app shows, and holds S and T whatever the
  page asks. A PC in no space sends nothing to the relay.
- **Managing it** goes through the same channels as on the iPhone: a code for another device, the device list with **Entfernen**,
  the switch off (the last device's deletes everything on the server) and **Vom Server löschen**. The Windows app has no creation
  gate, so it can't set a space up: **Einrichten** and **Alle Geräte trennen und neu verbinden** don't show, as on an iPhone
  without App Attest.

## Mail

The Postfach works as on the phone (docs/mail.md: packages/uni's IMAP and SMTP in the renderer, loads when opened, nothing in the
background, no notifications); the iPhone's native socket module is replaced by two connections the main process makes. Rule 10 is
kept there, whatever the renderer sends:
- **Where it connects:** the renderer names "imap" or "smtp", never a host. The main process dials only
  `mailserv.uni-tuebingen.de:993` with TLS from the first byte, or `smtpserv.uni-tuebingen.de:587` in plain text until STARTTLS. The
  certificate is checked by Node for that host against the Mozilla root certificates Node bundles, not Windows' store, so roots added
  to Windows by the student, an employer or a TLS inspection tool aren't trusted; a connection that isn't authorized is dropped
  before a byte goes either way. At most two connections per server at a time, one the renderer closed included while it still
  waits for a login's answer.
- **What may be written:** before STARTTLS and before the login only a few harmless commands, as whole lines (the list:
  `apps/desktop/src/main/mail/writeGuard.ts`), and the one login. STARTTLS starts only with nothing unread, since bytes slipped in
  before TLS would read as the server's.
- **The password.** The renderer holds only the placeholder, so packages/uni's login is `AUTHENTICATE PLAIN` / `AUTH PLAIN` with
  `base64("\0user\0<placeholder>")`. The main process takes that write only as one whole line, before any command but those above,
  and requires an empty authorisation name, the stored user name and exactly the placeholder. Then it asks the login rules, reads
  the stored login from the vault and writes the line itself with the password, on a connection that is TLS. Every other login (IMAP
  `LOGIN`, another mechanism, a password of the renderer's own, a second login) and the placeholder anywhere else, plain or in
  base64 at any offset, also split across writes, in a command, a mail or DATA, end the connection with `blocked-host` before that
  write goes out.
- **What comes back:** from the login up to and including the server's answer to it, the password and the PLAIN credential are
  overwritten with `*` of the same length in everything the renderer reads (a server echoing the login line). Then the main process
  stops masking and zeroes its copies of both, also when no answer comes: masking later bytes would let the renderer append a mail of
  guesses, fetch it back and see which one came back as `*`.
- **Login rules:** as for ILIAS and Alma, service "mail", and as strict: a rejection locks the stored password everywhere, any other
  answer or an outage pauses mail logins for 24 h, also the student's own taps, until the password is entered again; a lock from
  ILIAS or Alma holds for mail too. The main process reads the answer itself; when the renderer closes before it came, the connection
  stays open for it (at most a minute from the login). A server that goes away first changes nothing, as on the phone. While one
  login with the stored password waits for its answer, another one (on any connection) is refused and counts as unclear, so mail
  pauses for 24 h. The renderer's own policy runs on top, as on the phone; where only the main process refuses, the Postfach shows
  the failure as "unavailable".

**Attachments:** a tap writes the attachment into the app's own folder `%TEMP%\Studium Autopilot\postfach` (the renderer's
`tmp/postfach/…`), never the student's folder and never the mirror. Not in the app data: the Store package's app data is redirected
into the package, where Explorer and programs started outside it find no file (› Microsoft Store package); Windows' temporary
folder isn't redirected and, at its default place in the user's profile, is the signed-in user's as the app data is (a
`TMP` moved outside the profile, such as `C:\Temp`, would let other accounts on the PC read opened attachments). The main process marks each file with the Mark-of-the-Web as it writes it, and that write is the only way a
file gets into the folder, so none there lacks the mark. Opening and showing follow the documents' allowlist and take only URIs
inside the student's folder and that attachment folder; the app data (downloads in flight) is refused. The mail page
deletes its files when it closes (a file another program still holds stays), the app empties the folder on signing out, and the
main process at every start.

## Not in the Windows app yet

These stay off or work as on web, so nothing leaves the PC except requests to the university, its two mail servers, the
Studierendenwerk's meal plans and the central data: "Fehlt etwas?" (not offered: no row in Über, no "Quelle fehlt?"; "Mein
Studiengang fehlt" keeps the name on the PC and promises no request), notifications (denied; Mitteilungen say the Windows app has
none), PDF page text (changed pages read as unknown, and document search finds nothing), the AI connector, the mirror to the
student's server, sync between devices, widgets and updates. Sync between devices goes only through our relay (› Sync relay): sealed sync files from a PC in a space,
to `https://mcp.studium-autopilot.de/v1/sync/` only, and a PC is in a space only after the student agreed on the join sheet.

## Commands

```
npm run build -w apps/desktop -- --web    # main process, preload and the web export into apps/desktop/dist
npx electron apps/desktop                 # start it (real profile: app data and Documents\Studium Autopilot)
npx electron apps/desktop --sa-profile=<folder> --sa-query="?saDemo=1"   # a throwaway profile, demo mode (from source only)
npm run smoke -w apps/desktop             # smoke test (below); add -- --web to export first
npm run dist -w apps/desktop              # the installer (below), from a clean checkout only
npm run install-check -w apps/desktop     # install it silently, start it with a throwaway profile, uninstall it
npm run dist:store                        # the Microsoft Store package (below), from a clean checkout only
npm run dist:store -- --placeholder-identity   # the same with the placeholder identity: checks the structure, never submitted
```

The Microsoft Store listing (texts, certification notes, age rating, screenshots and how to take them again) is in
`apps/desktop/store/`.

**Smoke test** (`apps/desktop/scripts/smoke.mjs`, what it checks is in its header): about 30 s after an export, from source with a
throwaway profile in demo mode, so the real app data and Documents stay untouched, and with the main process's `shell` replaced, so
it starts no program. Exit 0 or 1. Not in CI: it needs a display and the Electron binary (about 360 MB, which Electron downloads on
first use rather than at `npm ci`, so CI never fetches it).

The main process's parts have Vitest tests in Node (`apps/desktop/src/**/*.test.ts`, part of `npm test`); the mail connections are
proven there against local fake servers, since demo mode never reaches a mail server. Electron's main process has the same Node as
the repo, with `node:sqlite`, so what runs there in Electron runs the same under Vitest.

## Installer

`npm run dist -w apps/desktop` builds an unsigned NSIS installer for testers. It refuses a working tree with any change or untracked
file, and a tracked file flagged assume-unchanged or skip-worktree (`git status` hides its changes), so an installer is exactly one
commit; it exports the web build again (release, no debug screens, no `.env`), then runs electron-builder. It writes
`artifacts/desktop/Studium-Autopilot-Setup-<version>-<commit>.exe` (git-ignored) and prints the path, the size and the sha256 to
pass on with it. The version is the iPhone app's, so a tester's report names the same one. The first build downloads Electron and
NSIS into `%LOCALAPPDATA%\electron-builder\Cache` and `%LOCALAPPDATA%\electron\Cache`; it takes a few minutes, so it is not in CI.

**Launch arguments** (`apps/desktop/src/main/launch.ts`): the shipped app takes none, so whoever can start it with arguments can't
point it at another profile, give the page a query of their own (demo mode, another date) or attach a debugger to the student's
page, whose bridge makes uni requests with the stored password. Which build takes them is written in at build time (`SA_BUILD`,
`scripts/build.mjs`), so nothing at run time switches it:
- **From source** (`npm run build`, the smoke test, `npx electron apps/desktop`): `--sa-profile=<folder>` keeps app data and
  documents in that folder, `--sa-query=<query>` opens the page with the web harness's query. Chromium's own switches work as in any
  Electron app.
- **The release** (`dist`'s `--release`, and any packaged build but the check's): only what Windows passes, a file path (a file
  dropped on it, ignored) or nothing; the Store's alias passes the same. On anything else it exits with 64 before it is ready, so
  before a window, a port or a profile exists: an allowlist, not a list of bad switches, since Chromium reads `--x`, `-x` and `/x`
  in any case and has more switches than anyone lists. Chromium's own reading of the line is asked too, for the doors `launch.ts`
  names, should it ever split the line differently from `process.argv`. The folder `--user-data-dir` names, which Chromium makes
  before the main script runs, is removed again while it is empty. It holds with the exe renamed to Electron's (`app.isPackaged`
  false), since the release is written into `main.cjs`.
- **The install check's copy** (`--check`): the release with that one value changed, unpacked, never an installer, never passed on.

The page reads the web harness's switches (`saDemo`, `saDate`, `saNetwork`, `saDesktop`, …) from its address, which in the release
is `app://studium/` without a query: `--sa-query` is refused, the page's own navigations to an address with a query are refused
(`main/window.ts`), and there is no debugging port to start one through. A second start's command line is never read; it only brings
the window to the front. Environment variables (`ELECTRON_*`) aren't checked: setting them takes a program running as the student
already, which can read the DPAPI-sealed vault itself.

- **Installs** for the signed-in Windows user only, without admin rights and without a question: the app into
  `%LOCALAPPDATA%\Programs\studium-autopilot\`, a Start-menu and a desktop shortcut "Studium Autopilot", and an entry under Apps
  (Windows settings) with its uninstaller. The copy of itself electron-builder's installer leaves for an updater is deleted right
  away (`apps/desktop/installer.nsh`).
- **Uninstall** removes the install folder and the shortcuts. It keeps the app data (`%APPDATA%\Studium Autopilot`: the database,
  the sealed password, the login state), so installing again carries on where the student was, and it never touches the student's
  `Documents\Studium Autopilot`.
- **No updates and no calls home.** No updater, no update address, no `app-update.yml`, no block map: a new version is a new
  installer. In demo mode the app connects nowhere; otherwise only where the source build does (› Not in the Windows app yet).
- **Electron's fuses** in the exe: no start as plain Node (`ELECTRON_RUN_AS_NODE`), no `NODE_OPTIONS`, no `--inspect` into the main
  process; the app loads only from its `app.asar`, which Electron checks against the hash in the exe; cookies are encrypted. Reasons
  per fuse: `apps/desktop/scripts/installer.mjs`. The window keeps its options from › How it is put together. To read the fuses
  from an exe (the `@electron/fuses` package's command): `npx electron-fuses read --app "<path to Studium Autopilot.exe>"`.
- **Unsigned:** Windows doesn't know the publisher. SmartScreen shows "Der Computer wurde durch Windows geschützt"; testers click
  "Weitere Informationen", then "Trotzdem ausführen" ("More info" → "Run anyway"). A PC with Smart App Control on blocks it with no
  way past; that PC needs a signed installer. Signing, a download host, updates and the Store need Philip's OK.

**Install check** (`apps/desktop/scripts/install-check.mjs`, what it checks is in its header): a few minutes, over twenty on a busy
PC. The shipped app takes no switch, so the check splits: on the installed bits it checks what the installer made and that every
switch is refused (exit 64, no port, no folder); the screens it drives, through Chrome's debugging port with a throwaway profile in
demo mode (the fuses shut out Playwright's Electron driver), on the copy `npm run dist` packs next to the installer
(`artifacts/desktop-check`), after proving that copy is the installed release but for `SA_BUILD`. Then it uninstalls silently. It
refuses to run when the app is installed already or the real `Documents\Studium Autopilot` or `%APPDATA%\Studium Autopilot` exists
(a start the lock failed to refuse would write into them), and checks both are still absent at the end.

## Microsoft Store package

The Windows app reaches students through the Microsoft Store: the Store signs the package, hosts it and updates installed copies,
so there is no certificate, download host or updater of ours. The NSIS installer above stays the tester build.

`npm run dist:store` builds the package as `npm run dist` builds the installer (the same clean-tree refusal, release environment,
web export and release main process), but as an unsigned x64 AppX (electron-builder's `appx` target): the same packed files, fuses
and icon, no `publish`, no installer script (`installer.nsh` is NSIS's). It then unpacks the package and checks it
(`apps/desktop/scripts/storeCheck.mjs`), and only then copies it to `artifacts/desktop/Studium-Autopilot-<version>-<commit>.appx`
and prints the path, size and sha256 to upload in Partner Center. Its working folder is `artifacts/desktop-store/` (the unpacked
package stays there for a look); `npm run dist` empties `artifacts/desktop/`, so build the Store package after the installer.

- **Identity:** Partner Center's values (Product management › Product identity: `Package/Identity/Name`, `Publisher`,
  `PublisherDisplayName`, the package family name, the Store ID) and the reserved name live in one module,
  `apps/desktop/scripts/storeIdentity.mjs`; nothing else names them. `dist:store` refuses while one still holds the placeholder,
  and refuses values whose shapes don't fit or that don't belong together: the family name is the identity name, `_` and the id
  Windows derives from the publisher (`store.mjs`, `publisherId`). `--placeholder-identity` builds with the placeholder identity
  on purpose, to check the structure; that package is named `…-placeholder-identity-not-for-submission.appx` and stays in
  `artifacts/desktop-store/`.
- **Manifest:** Application Id `StudiumAutopilot` (the identity name may start with digits, the Id may not), the reserved name
  as the app's name, the App Store's subtitle as its description ("Skripte, Fristen, Karteikarten", not package.json's text
  for developers), German only (`de-DE`), Windows 10 2004 (`10.0.19041.0`) or later, x64. Capabilities: only `runFullTrust`,
  which every Electron app needs and which the submission asks a reason for ("Win32 desktop app built with Electron"). No
  extensions: no startup task, no protocol, no file types.
- **Version:** the iPhone app's `x.y.z` from `apps/mobile/app.config.ts` with a fourth part 0, which the Store reserves
  (`1.0.1` → `1.0.1.0`), so both apps carry one version number (the Windows app's own reports say `windows`, not a version). The
  Store takes a package only with a version higher than any it had, so each Store submission needs an app version no submission
  had: raise `version` in `app.config.ts` first (`release.sh train` refuses otherwise, docs/release.md). That needs no new iPhone binary, since the version isn't part of the native
  fingerprint (`runtimeVersion` stays), but iPhones show the new version in Über once the next over-the-air update ships. The parts must be
  at most 65535 and the first at least 1.
- **Tiles:** drawn from `apps/mobile/assets/icon.png` at build time (`apps/desktop/scripts/tiles.mjs`): the four images the
  manifest names at 100 % and 200 %, and the app icon at the target sizes Windows uses in the taskbar and Start (16 to 256,
  plated and unplated), each the icon centred on its own background colour, which is also the manifest's. Without them
  electron-builder packs sample images, which the Store rejects (policy 10.1.1); the check refuses any image that isn't one of
  the drawn ones.
- **What the check proves on the built package:** the manifest as above with the identity it was built for; exactly the drawn
  images at their sizes; `app.asar` holding only what the installer packs; `main.cjs` built as the release, so the launch lock
  (› Launch arguments) holds however Windows starts it; every fuse as `installer.mjs` sets it in the packaged exe; no
  signature and no `app-update.yml`.
- **Signing and trying it out:** the Store signs what Partner Center accepts. Installing the package on a PC takes a signature
  that PC trusts: a throwaway self-signed certificate whose subject is the package's `Publisher`, its private key deleted right
  after signing a copy, its public part in `LocalMachine\TrustedPeople` until the test is over. That changes the PC, so it needs
  Philip's OK each time; uploading and submitting need it too.

**Installed from the Store** (proved with the placeholder package, test-signed, on Windows 11 26H2):
- **Where things are:** Windows runs it as a packaged full-trust app and redirects its app data. What the code writes to
  `%APPDATA%\Studium Autopilot` (› What runs in the main process) lands in
  `%LOCALAPPDATA%\Packages\<package family name>\LocalCache\Roaming\Studium Autopilot\`, and `%APPDATA%` gets no folder. Anything
  outside the app that names the app-data path (support answers, the privacy policy) has to name that folder for the Store
  build. `Documents\Studium Autopilot` and `%TEMP%` aren't redirected: the documents are real files with the mark, and Explorer
  and other programs find the opened attachments (› Mail). Windows starts the program that opens an attachment outside the
  package by default (Microsoft: a packaged app's child processes break away unless a policy says otherwise; Electron sets
  none), which is why attachments are in `%TEMP%`; a handler launched by a real tap hasn't been observed yet.
- **Launch:** from Start; the exe and an activation of the package with arguments end with 64 as in › Launch arguments. In demo
  mode it connects nowhere; the first start fetches the central data, as every build does.
- **Uninstall** (Windows' settings › Apps) removes the package and its app data: databases, the sealed password, the login state.
  A new install starts at the first start. `Documents\Studium Autopilot` stays, and the next sync takes its files over by hash
  (docs/documents.md).
- **Updates** come from the Store; the app has no updater.
- **WACK** (`appcert.exe test -appxpackagepath <signed copy>`, elevated) passes. Its optional test "Blocked executables" fails
  on strings such as `cmd` and `reg` in Electron's binaries and paks and on ILIAS's `cmd=` URL parameters in `app.asar`, as it
  does for every Electron app; optional tests don't block a submission.
- **One or the other:** the installer's build and the Store package use the same folder names. Uninstall the installer's build
  and delete `%APPDATA%\Studium Autopilot` before installing from the Store; the documents stay and are taken over.
