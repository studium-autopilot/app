# Scripts: the dev tools

How to run the tools in `scripts/`, why each exists and what it proves. Every option, output and exit code is in the script's own
header; this file doesn't repeat them. A release of every platform at one version is `release.sh train` (builds the Windows Store
package, Android APK/AAB, and Philip's TestFlight binary first, without pushing OTA ahead of the stores), and `release.sh status`
shows alignment and what each channel runs (`docs/release.md`). Emergency or freeze over-the-air updates run through
`release.sh update` (`docs/device-setup.md`). TestFlight, the App Store and anything public need Philip's OK (AGENTS.md › Git).

## Mac loop: simulator screenshots

All Mac scripts run from Git Bash on the PC and drive the Mac over `ssh mac` (account `p`); a GitHub macOS runner can stand in for
it (below). The Mac is someone's daily laptop with 8 GB and is shared by every thread, so the scripts do as little there as they
can, and never the same thing twice: the native part is built once per iOS fingerprint, the JavaScript is compiled on the PC
(Metro never runs on the Mac), a shot taken by any run is never taken again, and a run that held the Mac for 10 minutes lets
waiting runs go first.

```
scripts/mac-sim-run.sh --demo --routes "/,/termine" [--devices …] [--name <run>]   # builds when needed, then shoots
scripts/mac-build-sim.sh [--clean | --fingerprint]                                 # the screenshot build alone
```
`mac-sim-run.sh` and `mac-build-sim.sh` are the ones to run (`mac-build-and-shoot.sh` is the same as `mac-sim-run.sh`); the
others are sourced or sent by them. Use these scripts rather than copies of them: a copy misses the shared shots and the turn
limit, and holds the Mac for everyone. The Mac lock gives up after 30 minutes next in line or 3 hours in all, so run the scripts
in the background when the Mac is busy.

On the Mac: the tree in `~/Developer/studium-autopilot` (native builds only), native parts in `~/Developer/studium-autopilot-native`,
apps in `~/Developer/studium-autopilot-apps`, shots in `~/Developer/studium-autopilot-shots` (three days), the UI test driver in
`~/Developer/studium-autopilot-rotator`, logs in `~/Library/Logs/agents/studium-autopilot/`.

## macOS runner

`.github/workflows/sim-shots.yml` runs `mac-build-sim.sh` and `mac-sim-run.sh` on a GitHub macOS runner, for when Sara's Mac
sleeps. It starts only by hand. Agents start it without asking (Philip, 22.11.) while the month's runs stay inside the account's
free Actions allowance and leave about 300 Linux-equivalent minutes for Checks: reaching the limit costs nothing, but then Checks
stops too. A macOS minute counts as 10 Linux ones, and each job is rounded up to whole minutes. The token can't read billing, so
estimate the month's use from job durations: for each run since the 1st (`gh api
"repos/{owner}/{repo}/actions/runs?created=>=YYYY-MM-01"`), its jobs (`…/actions/runs/<id>/jobs`), `completed_at − started_at`
rounded up per job, in every private repo of the account. GitHub starts the workflow only once the file is on main; then for any
branch:
```
MSYS_NO_PATHCONV=1 gh workflow run sim-shots.yml --ref <branch> -f routes='heute=/,/termine::tap=Seiten' \
  -f device='iPad Air 11-inch (M4)' -f appearance=light -f landscape=true \
  -f more="--first-name Alexandra --set 'colourSet=\"obsidian\"'" -f engine_probe=true     # every -f but routes is optional
# text_size defaults to large, the size most students use; -f text_size=accessibility-extra-extra-extra-large only to check fit
gh run download <run id> -n sim-shots                                                       # the PNGs; after a failure also -n sim-logs
```
`MSYS_NO_PATHCONV=1` is for Git Bash, which rewrites `-f routes=/` into `C:/Program Files/Git/`; PowerShell needs no prefix. The
inputs, and what `more` may hold, are in the workflow and `sim-shots-args.mjs`, which checks them in the run's first step.
- The runner is both sides (`SA_MAC=local`, `mac-env.sh`), with the Mac side on macOS's own tools, bash 3.2 included, as Sara's
  Mac has. A command's input arrives on a pipe, as over SSH, because bash 3.2 reading a script from a file (`bash -s < file`) goes
  on at a wrong place once the script starts a background subshell with its own `< /dev/null`, and runs parts of it twice.
- Caches: the native part per Expo fingerprint and build script, the pods for a native build and the UI test driver. DerivedData
  is not kept: with the native part kept, Xcode never builds the app, and a native build starts with `prebuild --clean` and
  `pod install`, which write every file anew, so Xcode would rebuild nearly all of it anyway. GitHub drops a cache unused for 7
  days, and a run sees only its own branch's caches and main's: after a native change, the first run on main serves every branch.
- Minutes per run, estimated from this app's EAS builds (5–6 minutes on 5 cores) and Checks' step times: about 8–13 with the
  native part kept (80–130 Linux-equivalent), about 18–34 when it is built (180–340), for one device and a handful of routes;
  each further launch (route × appearance) adds seconds. The job stops after 50 minutes (500).

## Web harness

`scripts/web-shot.mjs` runs the demo app in Chromium on the PC (react-native-web, Playwright), no Mac. Playwright's Chromium once
per PC: `npx playwright install chromium`. Every option, step and check: the script's header.
```
node scripts/web-shot.mjs --build                      # web export, then iPhone and iPad shots of Heute
node scripts/web-shot.mjs --route /studium/suche --type Makro --viewport iphone
node scripts/web-shot.mjs --no-demo --tap "Los geht"                         # the first start instead of the demo
node scripts/web-shot.mjs --route /karteikarten --tap Lernen --tap "Antwort zeigen" --tap Gut --expect-aria-not 'button "Rückgängig" [disabled]'
node scripts/web-shot.mjs --fit --route /termine --viewport iphone,ipad-narrow,ipad-portrait,ipad   # text fit: every width × 4 text sizes
```
Each run writes a shot, the accessibility tree (`.aria.txt`) and the page text (`.txt`) per viewport, and a second `….after.*`
set after its steps, so a text diff proves what a step did.

**What it proves:** screen content, routes, demo data, tap/type/long-press/scroll flows, hour-dependent lines and layout at
iPhone and iPad widths. It runs on web stand-ins (only in web bundles: `*.web.ts`, `src/data/webDb.ts`, `src/native/webFiles.ts`,
`apps/mobile/web-shims/` via `metro.config.mjs`): an in-memory sql.js database without FTS5, so **searching document text finds
nothing on web**, and in-memory files, secrets and an offline network. Alerts and action sheets show as dialogs to tap; links,
opening and sharing a document open nothing and add a line to `.txt` instead; SwiftUI controls are plain stand-ins and SF Symbols
show as the nearest Material Symbol (`web-shims/materialSymbols.js`, a symbol missing there stays empty: add it). SF Pro, the native
look of Dynamic Type and safe areas are missing (`iphone-landscape` has one, as CSS `env()`).
**What it can't:** everything native stays on the Mac or a device: the look of SwiftUI controls and system dialogs, pixel-exact
layout, navigation headers and transitions, how SwiftUI draws the widgets (the web harness draws them from their layouts' source
with stand-ins, `/debug-widgets`: what they say and where), Files, what sharing, QuickLook and Safari show, delivered
notifications, iCloud, PDF page text and the mail sockets (the demo mailbox itself runs on web).

### Export

`--build` exports one at a time per checkout: a second `--build` waits for the first, then exports itself, and a run shooting
meanwhile keeps a whole export (`web-export.mjs`). It takes 20–130 s and is stopped after `--export-limit` (default 480 s). A slow
export is most likely the PC short of memory while other threads work: Metro starts up to 15 workers here. Without `--build`,
web-shot and the journey suite shoot the last export of this tree, so run `--build` after a code change.

### Journey suite

`npm run journeys` (`scripts/web-journeys.mjs`, manifest `scripts/journeys.mjs`) runs the verification map's main journeys against
the last web export, so a screen another change broke shows without anyone running its command. Local only, no CI job: Checks
needs the Actions minutes. `npm run lint` checks the manifest (`check-feature-map.mjs`, `journey-map.mjs`): the arguments as
web-shot reads them, every `covers` id in its area's file, and every area of the map's feature table with a journey or a reason in
`UNCOVERED`. How to write a journey: the header of `journeys.mjs`.

### Text fit

`--fit` sweeps window widths and text sizes instead of shooting, and names every text that is cut, broken inside a word or out of
its frame (`docs/design.md` › Line breaks; the kinds: `fit-probe.mjs`; widths, sizes and output: `web-shot.mjs`'s header). A
failure the baseline doesn't know is probed again 0.3 s later and counts only when it is still there: a layout caught between two
passes of the app's measuring can show one once. Measured on the PC: Heute on the iPhone (121 widths × 4 sizes, 484 layouts) 24 s,
all four viewports of a route (1516 layouts) 57–181 s, the upper end while other threads built. Large sizes are swept, never shot:
screenshots stay at the default size (Philip, 23.11.).
- Before landing a change to a screen's texts, run its feature file's fit command, with `--demo worst` too (`docs/demo.md` ›
  Worst case).
- Known failures are `scripts/fit-baseline.json`, per screen and sweep. After a fix, rerun with `--fit-update-baseline` and commit
  the shorter list. It refuses a screen the baseline holds with another sweep (a narrower one would drop what it didn't reach): to
  record another sweep on purpose, delete that screen's entry first.
- Web runs a font other than SF Pro (body text in Segoe UI on this Windows PC), so a finding can be web's alone (a week box, a
  month chip measured for SF Pro): confirm those on the Mac. The baseline holds that font's widths: on another system (Linux in
  CI, a Mac's Chromium) the findings differ and need a baseline of their own.
- The probe sees layout, not wording: a text the app shortened itself ("Christi" for "Christi Himmelfahrt") fits and passes.

## Updates

`release.sh update` publishes a signed over-the-air update where the commit's `app.config.ts` points (the old host for runtime 3
and older, `updates.studium-autopilot.de` on Cloudflare Pages from runtime 4; with `--platform android` Android's, for its own
runtime line on the same site), then `update-check.mjs` reads it as a device of that platform would and fails the release if
anything is off. Before, `build-record.mjs --check` refuses a commit whose certificate isn't the one the runtime's binaries carry
(the build record's `certificates`), which the fingerprint doesn't see (`docs/device-setup.md` › Runtime versions). `%LOCALAPPDATA%\studium-autopilot\update-site` is the only copy of what Pages serves: never delete it. Setup, the
kept site, the Cloudflare login and the checks before a new address: `docs/device-setup.md` › Updates. `release.sh fingerprint
[<commit>]` prints each platform's runtime and native fingerprint beside its build's and publishes nothing: the check that a
change keeps the iOS fingerprint (`docs/device-setup.md` › Runtime versions). `release.sh update --dry-run` runs an update's
checks, makes and signs the update and checks it from a local server of a site with it alone (`update-serve.mjs`, which serves a
site's folder as Pages does), and sends nothing.

## Clean check

`scripts/clean-check.sh <name> [--patch F]... [--commit MSG] PATH...` tests, typechecks and lints HEAD plus only your paths in a
worktree of its own, then optionally commits exactly that tree: for threads sharing one checkout (header).

## Fix guard

`node scripts/check-fix-guard.mjs [--own-tests] [<commit>]` proves that a fix's test fails without the fix (AGENTS.md rule 9);
results and exit codes in its header. The checkout lacks the fix while it runs, so use a worktree of your own. A change in
`packages/core` runs about 230 test files twice (5 to 10 minutes); `--own-tests` takes seconds and misses a guard elsewhere in the
suite.

## Test queue

On Windows, `npm test` (`scripts/test-queue.mjs`) runs Vitest one run at a time per machine, so parallel runs from several
worktrees don't push the PC into paging; how it waits and when it is off: its header and AGENTS.md › Commands.

## Licence list

`node scripts/licenses.mjs` (about 3 min) writes `apps/mobile/assets/licenses.json` for Einstellungen › Lizenzen: one list for
the iOS and the Android app, from both release bundles and both platforms' autolinking. Run it after a dependency change and commit
the result; CI fails while the file is stale. A text the committed file holds for the same package and version is reused, so a run
downloads only what is new; Checks runs it with `--offline`, which downloads nothing and fails naming a package the file lacks
(GitHub's rate limits and a repo's moving default branch can't fail or change the check). A package under several licences at once (`MIT AND Apache-2.0`, such as a font
package whose code is MIT and whose font is Apache-2.0) carries every text: from its own licence files, else, only for a licence
whose text names no copyright holder (Apache-2.0), another listed package's copy; without one the script fails. A choice (`OR`)
keeps the package's one licence file. After an Expo SDK upgrade, check the versions in its `PODS` table against the new
`Podfile.lock` on the Mac.

The Maven libraries only the Android app ships (AndroidX, OkHttp, Fresco and the like) are in `apps/mobile/assets/licenses.android.json`,
which only Android's bundle holds (`mavenLicences.android.ts`): CI has no Gradle to resolve them, so `release.sh build --platform
android` checks it instead and refuses a release whose Maven modules or native libraries differ from it (`scripts/android-release.mjs`).
Its failure names the rewrite: `node scripts/android-libraries.mjs <the build's android-libraries.json>`, from the report
`scripts/android-libraries.gradle` writes in the same Gradle run, read only by that run and never applied to the app. Commit the
result. A native library no artifact brings (built from an npm package's CMake) is named in `scripts/android-release.json`'s
`nativeLibraries` with the package of `licenses.json` that builds it. Each row carries its licence's whole text (a line that only
names it is refused) and the notices: every NOTICE file in the artifact, Google's `third_party_licenses.txt`, and for Apache-2.0 the
NOTICE of its GitHub repository.

## Release bundles

`node scripts/release-bundle.mjs export <dir>` builds the iOS and Android release bundles as Checks does (Hermes bytecode, the
release env: `EXPO_NO_DOTENV`, no `EXPO_PUBLIC_SA_DEBUG`); `node scripts/release-bundle.mjs check <dir>` fails when either holds
a debug marker (the list and what holds each: the script). After adding debug-only code, export with `--debug` and run the check:
it must fail naming the new code's marker, or the check can't see it. `check <dir> --platform <ios|android|web>` checks one
platform: release.sh the one it exported, Checks the Windows app's page (`apps/desktop/dist/web`, the web markers only, as the
web build reads its `saDemo` and `saRoute` switches in every build). `licenses.mjs --export <dir>` reads the same export. hermesc
ships for x86-64 only: on an arm64 Linux box, point `REACT_NATIVE_OVERRIDE_HERMES_DIR` at a Hermes build of the same tag
(`<dir>/build/bin/hermesc`).

## App Store Connect

`testflight-check.mjs`, `asc.mjs` and `downloads.mjs` sign their requests with the keys in `~/.studium-autopilot/asc/`
(`AuthKey_<key id>.p8`). The account's IDs live beside them, never in the repo, in `config.json`:
`{ "issuerId": "<UUID>", "keyIds": { "agent": "<App Manager key id>", "sales": "<Sales key id>" }, "vendorNumber": "<number>" }`,
or in `ASC_ISSUER_ID`, `ASC_AGENT_KEY_ID`, `ASC_SALES_KEY_ID` and `ASC_VENDOR_NUMBER`, which win over the file. A missing one
stops the script naming it.

## Expo SDK upgrade

A few times a year; Hermes, React Native and the pods change only then:
1. `npx expo install expo@^<new> --fix` in `apps/mobile`, then `npm test`, `npm run typecheck`, `npm run lint`.
2. `node scripts/licenses.mjs`, and the `PODS` versions in it against the new `Podfile.lock` (after step 3's prebuild).
3. `scripts/mac-sim-run.sh --clean --demo` with all routes: every screen on iPhone and iPad.
4. Raise `runtimeVersion` and build (`scripts/release.sh build`); on the device, a real Uni-Login and one document sync, the only
   check of the native transport.

## Screenshot builds

`mac-build-sim.sh` sets `EXPO_PUBLIC_SA_DEBUG=1`. Only these builds read the launch arguments `-saDemo 1` (a fresh install signs
in to the demo university) and `-saRoute <path>` (the screen to open), and only they have the widget preview:
`-saRoute "/debug-widgets?part=widgets"` (small and medium), `?part=week` (large) or `?part=lock` (the lock-screen sizes, on a
dark backdrop), drawn by `modules/widget-preview` because the simulator can't place widgets on the home screen. They also turn
over-the-air updates off, so they show the code they were built from. Every other build and every update leaves the variable
unset; then Metro drops that code and `app.config.ts` leaves the module out of the Podfile. CI fails if the iOS or Android
release bundle still contains it (Release bundles, above).
