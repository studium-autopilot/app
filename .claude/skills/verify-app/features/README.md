# Studium Autopilot verification map

The maintained source for proving the app's user-facing behaviour. Read this index, look up the changed paths in
[`touch.md`](./touch.md), then read the feature file of every area they touch and drive its journeys. Each screen's rules and promises live in
[`docs/screens.md`](../../../../docs/screens.md), its behaviour in its code, terms in [`docs/glossary.md`](../../../../docs/glossary.md), both harnesses in
[`scripts/README.md`](../../../../scripts/README.md) and the headers of `scripts/web-shot.mjs` (every flag and step) and
`scripts/mac-sim-run.sh`.

## Harnesses

- **Web, default:** `scripts/web-shot.mjs`, the demo app in Chromium on the PC. Proves content, routes, demo data, tap / type /
  long-press / scroll / back flows, checks of what a page shows (`--expect`), the time of day, and layout at an iPhone width
  (393×852) and iPad landscape (1366×1024). About 5–50 s a run; `--build` adds the export, 20–130 s (its time limit and its
  one-at-a-time queue: `scripts/README.md` › Export).
- **Mac:** `scripts/mac-sim-run.sh`, the simulator screenshot build on the shared Mac, only for what the web can't show: device
  sizes and safe areas, SF Pro and SF Symbols, text shrinking to fit, Dynamic Type, native sheets, menus and pickers, widgets.
  The same script on a GitHub macOS runner, `.github/workflows/sim-shots.yml`, when the Mac sleeps, within the free Actions allowance:
  one device per run, a `RUN` line's options as its inputs, without their shell quotes (`scripts/README.md`, "macOS runner").
- **Unit:** `npx vitest run <path>` for logic no screen shows; the feature files name the paths.
- **Journey suite:** `npm run journeys` (`scripts/web-journeys.mjs`, manifest `scripts/journeys.mjs`), the main journeys of every
  area below as web runs with checks, against the last export, before a screen change lands (`../SKILL.md` step 3). Each journey
  names the sub-feature ids it `covers`; `npm run lint` fails on an id this map doesn't have and on an area of the table without
  a journey or a reason (`UNCOVERED`). It catches what breaks; a sub-feature's own proof is still its commands here.
- Each sub-feature is marked `web`, `Mac`, `web + Mac`, `unit`, or `device` / `nobody` / `not verified` with the reason. Prove on
  web first; take the Mac only for what is left.

## Baseline preconditions

- Always the demo: web opens `?saDemo=1`, Mac passes `--demo`. The one exception is the first start (`einrichtung.md`: web
  `--no-demo`, Mac without `--demo`). Demo dates are relative to the run's day: web `--date YYYY-MM-DD` moves it; the Mac always
  shoots today (no `-saDate`).
- `--time HH:MM` (the Berlin wall time on `--date`'s day): give it to every run whose deciding line depends on the hour, one run
  per window; without it the run has the real time. Mac shots show 9:41 but run the real clock: name the run's time.
- Notifications: web denied unless `--notifications granted`; nothing is ever delivered on web.
- Light and the default text size first, iPhone first, then iPad landscape. Web `--viewport ipad` is landscape; Mac iPads shoot
  portrait unless `--landscape` (which turns iPhones too, so the iPad landscape is a run of its own). Mac `--appearance light` for
  light alone.
- Proof shots and every shot shown to Philip use the default text size (web no `--text-scale`, Mac `large`), as most students
  do. Larger sizes (`--text-scale 1.35/2/3.12`, `extra-extra-extra-large`, AX) only check fit: report breaks, cuts and overflow as
  counts and the failing strings; show a large-size shot, named with its size, only for a finding about large text.
- Web: `node scripts/web-shot.mjs --build` once per code change, then runs without it. Mac: run in the background (the lock may
  queue it); devices `iPhone 18 Pro` and `iPad Air 11-inch (M4)`.

## Driving conventions

Web (`scripts/web-shot.mjs`): its header says what every flag, scenario, step and check does, how long each waits, what a
failure logs and the exit codes. What the map relies on besides:

- One route per run. A scenario (`--central`, `--mensa`, `--mail`: `docs/demo.md` › Scenarios; `--demo worst|edge|large|done`: its
  sections Worst case, Edge case, Real size, Finished study) is web only, and each line needing one says so. `--network` works in
  screenshot builds too (`docs/demo.md` › Turning it on), but `mac-sim-run.sh` has no flag for it. With `--no-demo`, `--route`
  is the page's own address with its query (a link the app starts from), and the files take its path alone. A malformed value is
  a usage error (exit 2), and so is a `--files` path that names no file.
- `--files` before a press fills the file chooser it opens (the journey suite's paths from the repo's root). Web reads them as
  the device does: Postfach's attachments and a module's "Datei hinzufügen" (`apps/mobile/src/ui/pickFiles.web.ts`, the files
  stand-in `apps/mobile/src/native/webFiles.ts`), Karteikarten's import (`apps/mobile/src/ui/pickText.web.ts`; `lernplan.md` ›
  `import-files`, `unterlagen.md` › `unterlagen-own-files`).
- Steps see only visible elements, the topmost open dialog first; screens underneath (a deep link mounts its parent page; a
  sheet sits on the page below) are never targets.
- `--tap` takes the first visible match silently: check the heading or changed line in `.after.*`, not only exit 0. A target
  something else still lies over (the iPad month's "+3") is pressed at the middle of its own box, and the log names what lay over
  it (`tap "+3": button "Do 29., 4 Termine" lies over it: …`).
- A checkbox inside a row button comes after the row, so a plain `--tap` presses the row (and runs the row's action); a bare
  checkbox is pressed by its name (`--tap "Bibliotheksausweis verlängern erledigt"`).
- `--long-press` on a target without a long-press action is a tap (`--route /termine --long-press "Nächster Monat"` gives
  "Dezember 2026"): check `.after.*`.
- `--back` is the student's back swipe. It closes a page or a sheet (`--route /vorname --back` → Heute); a `--route` opens over
  Heute or its parent page (`--route /mensa --back` → `heading "Guten Tag"`), so on Heute it fails, and so it does while ≡, an
  alert, an action sheet or a menu is open (a `dialog` in `.aria.txt`): close those with a `--tap` first.
- `--link /path?query` is a link from outside (`studiumautopilot://path?query`) reaching the running app; a link the app starts
  from is `--no-demo --route` (first start) or `--route` (set up).
- Checks: give the plain text (`--expect` normalises soft hyphens, word joiners and no-break spaces on both sides); a failed step
  or check doesn't stop the later steps, so after a failed `--tap` an `--expect-not` reads the unchanged page and can pass. A
  name is a whole element's: an icon button's name passes `--expect` before it is enabled too, so for a state check its line in
  `.aria.txt` (`--expect-aria 'button "Rückgängig" [disabled]'`, `'checkbox "…" [checked]'`).
- `--type`: fields that save on `onEndEditing` save when a later step takes the focus. A time or date field is named by its row's
  label and holds its value as the browser does (`textbox "Bis": 11:30`, `textbox "Datum": 2026-12-24`): `--field Bis --type
  08:00`, a date `--field Datum --type 24.12.2026` (typed as the student reads it, filled as `2026-12-24`).
- Web stand-ins (web bundles only: `apps/mobile/web-shims/react-native/`, `apps/mobile/web-shims/swift-ui.js`,
  `apps/mobile/src/ui/DateTimeRow.web.tsx`, `apps/mobile/src/ui/openDocument.web.ts`, `apps/mobile/src/native/expoDeps.web.ts`): `Alert` → `alertdialog` named by its title
  with a button per choice (and a `textbox` for a prompt); `ActionSheetIOS` → `dialog` named by its title; a SwiftUI `Menu` →
  `dialog` at its trigger, in the end of its layer (page or sheet), `option "…" [selected]` for the current one, its options
  last in `.txt`. With `--desktop` the three are the app's own dialogs, as the Windows app shows them (`src/ui/DialogHost`): an
  alert an `alertdialog`, a prompt a `dialog` with its `textbox`, a sheet a `dialog`, each named by its title inside
  react-native-web's unnamed modal `dialog`.
  Nothing leaves the page: what the app hands to the system is a line after `.txt`'s first (`# opened: <url>`, `app-settings:`
  for `openSettings`; `# opened document: <name>`; `# shared: <names>`; all of them: the header); what Safari, Maps, QuickLook or
  the share sheet show is device. States in `.aria.txt`: `[checked]`, `[selected]`, `[pressed]` (a selected button or row), `[expanded]`, `[disabled]`.
- Toasts last 4 s from when they show (`apps/mobile/src/ui/Toast.tsx#ToastProvider`); `.after.*` is taken 0.8 s after the last
  step returns. Heavy work after a step blocks the page and eats those seconds: prove such a toast in a run of its own, its step
  last, and run again before calling it missing.
- Evidence: `artifacts/web/<run>/<viewport>[_<route>].{png,aria.txt,txt}` (`<route>` with each run of other characters than
  letters and digits as `_`), `.after.*` after steps, `.errors.txt` when the page logged errors.
- `.txt` is the text as drawn: soft hyphens (U+00AD) in long words, no-break spaces (U+00A0) in meta lines and dates, word
  joiners (U+2060) around range dashes and after long words. `.aria.txt` keeps only the joiners. `--expect` normalises itself;
  before grepping a file (GNU sed, as in Git Bash): `sed 's/\xc2\xad//g; s/\xe2\x81\xa0//g; s/\xc2\xa0/ /g' <file>`. A `--tap`
  label spanning a joiner is not found: tap a plain part.

Mac (`scripts/mac-sim-run.sh`):

- `--routes` and its `::tap`, `::type`, `::scroll`, `::drag` with the shots they add: the header. No comma in a label; `::tap`
  presses buttons only, case-sensitive; `--tap`, `--type`, `--scroll`, `--drag` alone apply to every route without its own.
- Every route of one device shares one install: mutations carry over (put mutating routes last).
- `--demo` and App Store or week-grid shots: start with a warm-up of Heute, `warm=/`, and look at it before the rest. It must
  show "4 Änderungen" (Tuesday's B180 lecture "Fällt aus", E230 "HS 25 statt HS 10", "7 neue Unterlagen"): the demo's first
  refresh brings revision 2 (`docs/demo.md`), and an install that shows "Keine Änderungen" there shows the old state in every
  later shot. Then retake the device with `--fresh`.
- Shots: `artifacts/screens/<run>/<device>[-landscape]-<look>[-<text size>]-<name>.png`; the same build, day, device, settings,
  route and gestures come from the cache (`--fresh` to retake); `-leer` / `-fehler` shots are never cached.

## Proof and skip reporting

- Per sub-feature ID: the harness, the command, the artifact path and the deciding `.txt` / `.aria.txt` line or shot; for `unit`
  the `npx vitest run` command and its result.
- A changed screen: before and after, same viewport or device, look and route (web: the same command in a worktree of origin/main
  after `npm ci` and `--build` there; Mac: `--app <id>` from `scripts/mac-build-sim.sh` in that worktree).
- A journey the harness can't drive, or whose demo precondition is missing, is reported not verified with the reason. Never prove
  it through another route.

## Feature entry contract

Each feature file: an H1 and one paragraph (what the area is, its `docs/screens.md` link); `How to get to it
(user POV)`; `Sub-features`: the base commands (`WEB`, `RUN`, …) and demo facts, then per sub-feature ID its harness label, what
it is, its code anchor and its commands, each `command` → the deciding lines; Mac commands not run yet say "not run"; `Gotchas`.
Code is cited as `path#symbol` (a function, component, const, type or class declared in that file; `path#Type.member` for a
member), never `path:line`: `npm run lint` runs `scripts/check-feature-map.mjs`, which fails on a symbol that is gone, a path
that doesn't exist, a broken link or a line citation. Evidence, run logs, before/after and history stay out of the map: it
says what is true now.

## Features

| Area (`docs/screens.md` section) | Routes | Feature file |
|---|---|---|
| Navigation | ≡ on every page (`::tap=Seiten`); no own route | [navigation.md](./navigation.md) |
| First start (Einrichtung) | `/einrichtung`, shown without the demo; on web `--no-demo`, not `--route` | [einrichtung.md](./einrichtung.md) |
| Heute | `/`, `/aenderungen`, `/sitzung`, `/gruppe`, legacy `/stundenplan` | [heute.md](./heute.md) |
| Termine, Prüfungen, Anmeldungen | `/termine`, `/termine/<id>`, `/pruefungen`, `/anmeldungen`, `/termin-neu` | [termine.md](./termine.md) |
| Unterlagen aus ILIAS | `/unterlagen/neu`, `/unterlagen/<folderId>` (most of it on the module page `/studium/<code>`) | [unterlagen.md](./unterlagen.md) |
| Studium | `/studium`, `/studium/<code>`, `/studium/musterplan`, `/studium/suche`, `/modulstatus?code=<code>`, `/zielnote` (shared with Einstellungen) | [studium.md](./studium.md) |
| Lernplan, Karteikarten | `/lernplan`, `/lernplan/<code>`, `/lernplan/wochen`, `/kapitel?code=<code>`, `/karteikarten`, `/karteikarten/<deckId>`, `/karte?deck=<id>[&note=<id>]`, `/lernsitzung` (each optional: `deck=<id>`, `practice=1`, `only=failed\|leech`, `chapter=<id>`), `/import?deck=<id>` or `?obsidian=1` | [lernplan.md](./lernplan.md) |
| Postfach | `/postfach`, `/postfach/<uid>[?ordner=…]`, `/mail-neu`; `/debug-mail` (screenshot builds only, Mac) | [postfach.md](./postfach.md) |
| Kontakte & Orte | `/kontakte` | [kontakte.md](./kontakte.md) |
| Mensa | `/mensa` | [mensa.md](./mensa.md) |
| Einstellungen | `/einstellungen`, `/einstellungen/<thema>`, `/vorname`, `/zielnote`, `/uni-login`, `/studiengang`, `/urlaubssemester`, `/quellen`, `/lizenzen`, `/aktualisierungen`, `/wunsch` | [einstellungen.md](./einstellungen.md) |
| Notifications | none (system notifications; only the rows in `/einstellungen/mitteilungen` are on screen; the logic is proven by unit tests) | [notifications.md](./notifications.md) |
| Widgets | `/debug-widgets?part=widgets\|week\|lock`, `/debug-widgets` (web draws them from their layouts; SwiftUI's look on the Mac) | [widgets.md](./widgets.md) |
