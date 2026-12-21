---
name: verify-app
description: Use when proving or checking a change to the Studium Autopilot app's screens or behaviour (before reporting it done, reviewing it or landing it). Covers the web harness on the PC, the journey suite, Mac simulator / macOS runner, and Android emulator checks.
---

# Verify the app

## Workflow

1. **Identify touched areas:** list changed and untracked paths (`git diff --name-only $(git merge-base origin/main HEAD)` and `git ls-files --others --exclude-standard`) and map them to routes in [`areas.md`](./areas.md).
2. **Web first (PC):** build the web export once per code change (`node scripts/web-shot.mjs --build`), then shoot each affected route and interaction. Prefer `node scripts/shot.mjs` (same arguments and shots as `web-shot.mjs`, ~1.5 s each from a warm server; named screens via `--list`; `--live` follows saved code without an export, see [`scripts/README.md`](../../../scripts/README.md) › Shot server). Check the deciding lines in `.txt` / `.aria.txt` and visual layout in `.png`.
   - For any screen change, capture before/after at the same viewport, appearance and route (using a separate `origin/main` worktree after `npm ci` and `--build`); `shot.mjs <area> --name before|after` in each gives a gallery page per run.
   - A new screen, sheet or dialog gets an entry in the screen catalog (`scripts/screens*.mjs`) in the same change.
   - Before landing a screen or behaviour change, run `npm run journeys` against the export and confirm every journey is `ok`. Update `scripts/journeys.mjs` in the same commit when a change intentionally alters a flow or wording; fix any other failure as a regression.
3. **Unit tests:** run targeted `npx vitest run <path>` for logic no screen shows (scheduling, notifications, sync, widgets props, university access).
4. **Mac simulator (native look only):** run `scripts/mac-sim-run.sh` (or `.github/workflows/sim-shots.yml` via `gh workflow run` when the Mac sleeps; no OK needed) only for what web cannot prove: SF Pro and SF Symbols, Dynamic Type, safe areas, native sheets/pickers/menus, SwiftUI widgets, `/debug-mail`.
5. **Android emulator (by hand):** only for Android-native behaviours (SAF document folder, content URIs & share, PDFium/PDF text, Auto Backup & restore, lock-screen notification privacy, background refresh, Postfach attachments). See [`areas.md`](./areas.md) › Native checks.
6. **Report honestly:** for each verified area report harness, command, artifact path and deciding `.txt` / `.aria.txt` line or shot, plus the journey suite's last line. Report anything no harness reaches as not verified with the reason — never prove a journey through an unrelated route.

## Baseline preconditions

- **Demo by default:** web uses `?saDemo=1` (pass `--no-demo` for first start `/einrichtung`), Mac passes `--demo`. Demo dates are relative to the run's day: pass `--date YYYY-MM-DD` on web; Mac always shoots today.
- **Time:** pass `--time HH:MM` (Berlin wall time) whenever the deciding line depends on the hour (greetings, Mensa, Kontakte, Postfach, Today).
- **Viewports & text size:** light mode and default text size first, iPhone (`393×852`) then iPad landscape (`1366×1024`). Proof shots shown to Philip always use the default text size (no `--text-scale`, Mac `large`). On Mac, `--landscape` rotates iPhones too, so run iPad landscape separately.
- **Notifications on web:** denied unless `--notifications granted`; nothing is ever delivered on web.

## Web harness conventions (`scripts/web-shot.mjs`)

See the header of `scripts/web-shot.mjs` for every flag, step, timeout and exit code, and `docs/demo.md` for scenarios (`--demo worst|edge|large|done`, `--central`, `--mensa`, `--mail`, `--network`, `--desktop`).

- **Visibility & matching:** steps target only visible elements in the topmost open dialog/sheet/page. `--tap` picks the first visible substring match silently (use `--tap-exact` or `--role` when a heading or sibling shares the text, and verify the new heading in `.after.aria.txt`). A checkbox inside a row button comes after the row, so tap the checkbox by `--role checkbox` or its exact accessible name.
- **Inputs & navigation:** `--files <path>` before a tap fills the file chooser it opens. `--back` simulates back swipe (fails on Heute or while a dialog/menu is open). `--link /path?query` sends a deep link to the running app. Date/time fields take student format (`--field Datum --type 24.12.2026`, `--field Bis --type 08:00`).
- **Web stand-ins:** `Alert` renders as `alertdialog`, `ActionSheetIOS` and SwiftUI `Menu` as `dialog` (with `--desktop`, the Windows `DialogHost` dialogs). System handoffs log a header line in `.txt` (`# opened: <url>`, `# opened document: <name>`, `# shared: <names>`).
- **Text normalisation:** `.txt` contains soft hyphens (U+00AD), no-break spaces (U+00A0) and word joiners (U+2060). `--expect` normalises them automatically; before grepping `.txt`, strip them (`sed 's/\xc2\xad//g; s/\xe2\x81\xa0//g; s/\xc2\xa0/ /g'`). Avoid `--tap` labels spanning a word joiner.
- **Toasts:** last 4 s; `.after.*` captures 0.8 s after the last step. Verify a toast right after the step that triggers it, in a run of its own if heavy work follows.
- **Artifacts:** `artifacts/web/<run>/<viewport>[_<route>].{png,aria.txt,txt}` and `.after.*` (plus `.errors.txt` on console/page errors).

## Mac simulator conventions (`scripts/mac-sim-run.sh`)

- Devices: `iPhone 18 Pro`, `iPad Air 11-inch (M4)`. Run in the background (the shared Mac lock queues runs).
- All routes in one device run share one install — put mutating routes last. `::tap` presses buttons only (case-sensitive, no commas).
- **Demo warm-up:** before week-grid or App Store shots, warm up Heute (`warm=/`) and confirm it shows "4 Änderungen" (demo revision 2); otherwise retake with `--fresh`.
- Shots cache by build/day/device/settings/route (`--fresh` to retake); `-leer` / `-fehler` shots are never cached.
