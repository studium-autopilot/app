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

`scripts/web-shot.mjs` runs the demo app in Chromium on the PC (react-native-web + Playwright; install once with `pnpm exec playwright install chromium`):
```
node scripts/web-shot.mjs --build                      # export web build, then shoot iPhone & iPad Heute
node scripts/web-shot.mjs --route /studium/suche --type Makro --viewport iphone
node scripts/web-shot.mjs --no-demo --tap "Los geht"   # first start instead of demo
pnpm run journeys                                      # run scripts/journeys.mjs against the last export (add -- --build to export first)
pnpm run journeys:smoke                                # fast subset (SMOKE_JOURNEYS, one or two per area; PR gate in checks.yml)
```
Each run writes `.png`, `.aria.txt`, and `.txt` (plus `.after.*` after steps). `--build` serialises exports per checkout (`web-export.mjs`, default `--export-limit` 480 s); without `--build`, both `web-shot.mjs` and `pnpm run journeys` reuse the last export.

- **Proves:** screen content, routes, demo data/scenarios, tap/type/long-press/scroll/back flows, time-of-day lines, and iPhone/iPad responsive layout. Uses web stand-ins (`*.web.ts`, `webDb.ts` without FTS5 so **PDF text search finds nothing on web**, in-memory files/secrets, dialog stand-ins, Material Symbols via `web-shims/materialSymbols.js`).
- **Cannot prove (use Mac or device):** SwiftUI native controls/dialogs/widgets, SF Pro & Dynamic Type look, safe areas, Files/QuickLook/share sheets, delivered notifications, iCloud, PDF page text, and native mail sockets.

## Updates, Clean check, Licences & Release bundles

- **Updates (`release.sh update`) & R2 backup (`release.sh backup`):** publishes a signed OTA update to the runtime's host (`updates.studium-autopilot.de` on Cloudflare Pages from runtime 4; `--platform android` for Android), after `build-record.mjs --check` verifies the signing certificate and `update-check.mjs` reads it back like a device. `%LOCALAPPDATA%\studium-autopilot\update-site` and `artifacts/builds/` back up to a private Cloudflare R2 bucket via `scripts/release-backup.mjs` (`release.sh backup push|verify|pull|status`, auto-pushed when configured; allowlisted so private keys never leave `~/.studium-autopilot/`). Use `release.sh fingerprint [<commit>]` to check native fingerprints and `release.sh update --dry-run` to test locally via `update-serve.mjs`.
- **Clean check:** `scripts/clean-check.sh <name> [--patch F]... [--commit MSG] PATH...` tests, typechecks, and lints `HEAD` plus only your paths in an isolated worktree.
- **Licence list (`node scripts/licenses.mjs`):** regenerates `apps/mobile/assets/licenses.json` for iOS + Android bundles and autolinking (run after dependency changes; CI checks with `--offline`; verify `PODS` versions against `Podfile.lock` after Expo SDK upgrades). Android Maven/native libraries live in `apps/mobile/assets/licenses.android.json`, checked by `release.sh build --platform android` (`scripts/android-release.mjs`) and updated via `node scripts/android-libraries.mjs <android-libraries.json>`.
- **Release bundles (`node scripts/release-bundle.mjs`):** `export <dir>` builds Hermes iOS/Android release bundles (`EXPO_NO_DOTENV`, no `EXPO_PUBLIC_SA_DEBUG`); `check <dir> [--platform ios|android|web]` fails if debug markers leak into a release bundle (on arm64 Linux set `REACT_NATIVE_OVERRIDE_HERMES_DIR`).
- **App Store Connect (`testflight-check.mjs`, `asc.mjs`, `downloads.mjs`):** reads keys from `~/.studium-autopilot/asc/` (`AuthKey_<id>.p8` + `config.json`, or `ASC_ISSUER_ID`, `ASC_AGENT_KEY_ID`, `ASC_SALES_KEY_ID`, `ASC_VENDOR_NUMBER`).

## Screenshot builds & Expo SDK upgrades

- **Screenshot builds:** `mac-build-sim.sh` sets `EXPO_PUBLIC_SA_DEBUG=1`, enabling `-saDemo 1`, `-saRoute <path>`, `-saConnector <state>` (`mac-sim-run.sh --connector`, using the web connector stand-in since the simulator has no App Attest), `/debug-widgets?part=widgets|week|lock`, `/debug-ui?part=tokens|primitives|rows|chrome&colourSet=obsidian|app`, `/debug-mail`, and disabling OTA updates. All release builds leave the variable unset (verified by CI's release-bundle check).
- **App Store images:** `store-shots.mjs` builds the listing's images (the style of T3 Code's listing: headline, device frame,
  pieces of the screen lifted out) from light demo shots of `sim-shots.yml` on `iPhone 18 Pro` and `iPad Pro 13-inch (M5)`, with
  `-f more='--wait 45'` (a runner's first launch is slow). Both devices say the same (`store-content.mjs`); the iPad has its own
  composition (`store-ipad.mjs`), since the phone's, scaled to a 3:4 canvas, cut the iPad in half: the whole iPad stays in view and
  the cards break out of one side of the frame. The cards sit on row borders measured from those shots (`MEASURED`,
  `IPAD_MEASURED`): after a layout change, measure them again and check that no card cuts a row. The commands are in each file's
  header. The images go to App Store Connect with the next `release.sh train` (`docs/release.md`, step 4).
- **Expo SDK upgrade:** (1) `pnpm exec expo install expo@^<new> --fix` in `apps/mobile`, then `pnpm test`, `pnpm run typecheck`, `pnpm run lint`, `pnpm run format:check`; (2) `node scripts/licenses.mjs` and check `PODS` vs new `Podfile.lock`; (3) `scripts/mac-sim-run.sh --clean --demo` across all routes on iPhone & iPad; (4) bump `runtimeVersion`, run `scripts/release.sh build`, and verify a real Uni-Login + document sync on a device.
