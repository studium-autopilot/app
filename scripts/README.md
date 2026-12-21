# Scripts: the dev tools

How to run the tools in `scripts/`, why each exists, and what it proves. Flags, outputs, and exit codes live in each script's header. Multi-platform releases run via `release.sh train` (`docs/release.md`); emergency or freeze OTA updates run via `release.sh update` (`docs/device-setup.md`). TestFlight, stores, and public pushes need Philip's OK (AGENTS.md › Git).

## Mac loop & GitHub macOS runner

Mac scripts run from Git Bash over `ssh mac` (shared 8 GB laptop — native builds cache per iOS fingerprint, JS compiles on PC, shots cache 3 days, 10 min turn limit; lock gives up after 30 min next-in-line / 3 h total, so run in background):
```
scripts/mac-sim-run.sh --demo --routes "/,/termine" [--devices …] [--name <run>]   # build if needed, then shoot
scripts/mac-build-sim.sh [--clean | --fingerprint]                                 # screenshot build alone
```
On the Mac: tree in `~/Developer/studium-autopilot`, cached native parts/apps/shots/rotator in `~/Developer/studium-autopilot-*`, logs in `~/Library/Logs/agents/studium-autopilot/`.

When the Mac sleeps, run `.github/workflows/sim-shots.yml` manually (no OK needed; public repo = free Actions minutes):
```
MSYS_NO_PATHCONV=1 gh workflow run sim-shots.yml --ref <branch> -f routes='heute=/,/termine::tap=Seiten' \
  -f device='iPad Air 11-inch (M4)' -f appearance=light -f landscape=true \
  -f more="--first-name Alexandra --set 'colourSet=\"obsidian\"'"
gh run download <run id> -n sim-shots                                              # PNGs (on failure also -n sim-logs)
```
`MSYS_NO_PATHCONV=1` prevents Git Bash from rewriting `-f routes=/` into a Windows path. Inputs are validated by `sim-shots-args.mjs`. Caches native parts, pods, and rotator (7-day retention; first run on `main` after a native change primes all branches).

## Web harness & Journey suite

`scripts/web-shot.mjs` runs the demo app in Chromium on the PC (react-native-web + Playwright; install once with `npx playwright install chromium`):
```
node scripts/web-shot.mjs --build                      # export web build, then shoot iPhone & iPad Heute
node scripts/web-shot.mjs --route /studium/suche --type Makro --viewport iphone
node scripts/web-shot.mjs --no-demo --tap "Los geht"   # first start instead of demo
npm run journeys                                       # run scripts/journeys.mjs against the last export (add -- --build to export first)
npm run journeys:smoke                                 # fast subset (SMOKE_JOURNEYS, one or two per area; PR gate in checks.yml)
```
Each run writes `.png`, `.aria.txt`, and `.txt` (plus `.after.*` after steps). `--build` serialises exports per checkout (`web-export.mjs`, default `--export-limit` 480 s); without `--build`, both `web-shot.mjs` and `npm run journeys` reuse the last export.

- **Proves:** screen content, routes, demo data/scenarios, tap/type/long-press/scroll/back flows, time-of-day lines, and iPhone/iPad responsive layout. Uses web stand-ins (`*.web.ts`, `webDb.ts` without FTS5 so **PDF text search finds nothing on web**, in-memory files/secrets, dialog stand-ins, Material Symbols via `web-shims/materialSymbols.js`).
- **Cannot prove (use Mac or device):** SwiftUI native controls/dialogs/widgets, SF Pro & Dynamic Type look, safe areas, Files/QuickLook/share sheets, delivered notifications, iCloud, PDF page text, and native mail sockets.

## Shot server: any screen within seconds

`scripts/shot.mjs` takes the web harness's shots from a server that stays running with warm pages (`shot-server.mjs`, started by
the first shot, stops after 30 idle minutes): about 1.5 s per shot instead of web-shot's 7–8 s. A shot is web-shot's with the
same arguments, pixel for pixel (checked against cold loads on 13.12.), so everything under Web harness holds for it too.
```
node scripts/shot.mjs --list                               # the screen catalog (scripts/screens*.mjs): id, area, what it shows
node scripts/shot.mjs modul-menue termine --viewport ipad  # catalog screens by id; an area by name or area:<name>
node scripts/shot.mjs all --name vorher                    # every screen, plus artifacts/web/shots-vorher/index.html to review
node scripts/shot.mjs --route /studium/S100 --tap Kursseite  # anything else: web-shot's options and steps
node scripts/shot.mjs --live modul                         # the code as saved now, without an export (design work)
node scripts/shot.mjs --status | --stop
```
- **Which build:** by default the last export (`--build` makes a new one, 75–130 s; the server picks it up). `--live` instead
  runs a Metro of the server's own (first start minutes on a cold cache): a shot right after a saved change waits for it
  (about 15 s), then shots are warm again; each line names the build (`live-3`). One server per checkout, so a before/after
  pair is two checkouts (a worktree of `origin/main`), each shooting its own.
- **Catalog:** every screen, sheet and dialog the demo reaches, on its reference day at 10:00, so two runs show the same data.
  An entry that taps checks where it landed; a screen added to the app gets an entry in the same change.
- **Memory:** each warm page holds about 200 MB; the server keeps at most 6 and stops when idle. `--stop` frees them at once.

## Updates, Clean check, Licences & Release bundles

- **Updates (`release.sh update`):** publishes a signed OTA update to the runtime's host (`updates.studium-autopilot.de` on Cloudflare Pages from runtime 4; `--platform android` for Android), after `build-record.mjs --check` verifies the signing certificate and `update-check.mjs` reads it back like a device. `%LOCALAPPDATA%\studium-autopilot\update-site` is the **only copy** of the live Pages site — never delete it. Use `release.sh fingerprint [<commit>]` to check native fingerprints and `release.sh update --dry-run` to test locally via `update-serve.mjs`.
- **Clean check:** `scripts/clean-check.sh <name> [--patch F]... [--commit MSG] PATH...` tests, typechecks, and lints `HEAD` plus only your paths in an isolated worktree.
- **Licence list (`node scripts/licenses.mjs`):** regenerates `apps/mobile/assets/licenses.json` for iOS + Android bundles and autolinking (run after dependency changes; CI checks with `--offline`; verify `PODS` versions against `Podfile.lock` after Expo SDK upgrades). Android Maven/native libraries live in `apps/mobile/assets/licenses.android.json`, checked by `release.sh build --platform android` (`scripts/android-release.mjs`) and updated via `node scripts/android-libraries.mjs <android-libraries.json>`.
- **Release bundles (`node scripts/release-bundle.mjs`):** `export <dir>` builds Hermes iOS/Android release bundles (`EXPO_NO_DOTENV`, no `EXPO_PUBLIC_SA_DEBUG`); `check <dir> [--platform ios|android|web]` fails if debug markers leak into a release bundle (on arm64 Linux set `REACT_NATIVE_OVERRIDE_HERMES_DIR`).
- **App Store Connect (`testflight-check.mjs`, `asc.mjs`, `downloads.mjs`):** reads keys from `~/.studium-autopilot/asc/` (`AuthKey_<id>.p8` + `config.json`, or `ASC_ISSUER_ID`, `ASC_AGENT_KEY_ID`, `ASC_SALES_KEY_ID`, `ASC_VENDOR_NUMBER`).

## Screenshot builds & Expo SDK upgrades

- **Screenshot builds:** `mac-build-sim.sh` sets `EXPO_PUBLIC_SA_DEBUG=1`, enabling `-saDemo 1`, `-saRoute <path>`, `-saConnector <state>` (`mac-sim-run.sh --connector`, using the web connector stand-in since the simulator has no App Attest), `/debug-widgets?part=widgets|week|lock`, `/debug-ui?part=tokens|primitives|rows|chrome&colourSet=obsidian|app`, `/debug-mail`, and disabling OTA updates. All release builds leave the variable unset (verified by CI's release-bundle check).
- **App Store images:** `store-shots.mjs` builds the listing's images (the style of T3 Code's listing: headline, device frame,
  pieces of the screen lifted out) from light demo shots of `sim-shots.yml` on `iPhone 18 Pro` and `iPad Pro 13-inch (M5)`, with
  `-f more='--wait 45'` (a runner's first launch is slow). The cards sit on row borders measured from those shots (`MEASURED`):
  after a layout change, measure them again and check that no card cuts a row. The commands are in its header. The images go to
  App Store Connect with the next `release.sh train` (`docs/release.md`, step 4).
- **Expo SDK upgrade:** (1) `npx expo install expo@^<new> --fix` in `apps/mobile`, then `npm test`, `npm run typecheck`, `npm run lint`; (2) `node scripts/licenses.mjs` and check `PODS` vs new `Podfile.lock`; (3) `scripts/mac-sim-run.sh --clean --demo` across all routes on iPhone & iPad; (4) bump `runtimeVersion`, run `scripts/release.sh build`, and verify a real Uni-Login + document sync on a device.
