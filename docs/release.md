# Releasing the app

One release ships one commit of `main` at one version to every platform together (AGENTS.md › One app, one release train;
Philip, 09.12.). Philip tests every new version first in his own TestFlight group before promoting that same version to the App
Store, the Microsoft Store and the public Android APK. `release.sh train` builds and stages all three platforms; `release.sh
status` shows what each channel runs and whether they are aligned. Everything runs from Git Bash on the PC, on the commit
exported outside the repo, never on a working tree (`scripts/README.md` › Updates).

| Channel | What reaches devices | Made by | Read live from |
|---|---|---|---|
| TestFlight (Philip) | iOS binary for Philip's one internal group (tested first), and the one tester he chose | `release.sh train` / `release.sh build`, EAS | App Store Connect |
| App Store | the same iOS binary, promoted after Philip tested it | App Store Connect (Philip) | App Store Connect |
| Microsoft Store | the Windows app, JavaScript and Electron together | `release.sh train` / `npm run dist:store`; uploaded by Philip | the ledger |
| Android APK | the universal Android APK, published by Philip | `release.sh train` / `release.sh build --platform android` | the ledger |
| iOS & Android OTA | emergency same-version hotfixes or freezing an old runtime | `release.sh update [--platform android]` | the update site (`extra.release`) |

The Windows app has no over-the-air path: every version goes through a Microsoft Store submission. Over-the-air updates never
bump `version` ahead of the stores: `release.sh train` builds real store binaries for every platform instead, so every user
stays on one coherent version and Philip always gets new versions first on TestFlight.

## When to train
- **Any green commit of main.** The train refuses a commit that isn't on `origin/main`, or on which Checks hasn't passed. Work
  that isn't on main doesn't ship; a fix for one platform lands on main first.
- **Raise `version` in `app.config.ts` first.** Every release needs a version strictly higher than every earlier build, Store
  package or APK of another commit in the ledger and higher than the App Store's newest approved version
  (`scripts/testflight-check.mjs`). Raise it in its own commit on main.
- **Raise `runtimeVersion` when native code changed.** If native code changed since the current runtime's build, raise
  `RUNTIME_VERSION` (iOS) or `android.runtimeVersion` in `apps/mobile/app.config.ts` in that commit. The train refuses a commit
  whose fingerprint differs from an already-built runtime, and builds a new runtime automatically.
- **TestFlight is Philip and at most one tester** (Philip, 14.12.). The train and `release.sh build` refuse unless TestFlight has
  Philip's one internal group with him alone and at most the external group "Tester" with one tester and no public link
  (`scripts/testflight-check.mjs audience`). The train uploads to Philip's group only. A build reaches "Tester" when it is added
  to that group and Apple's beta review approved it (once per version); inviting someone there reaches another person and
  needs Philip's yes to that invitation.

## A release
```
scripts/release.sh status                          # alignment and what each channel runs, against origin/main
scripts/release.sh train --dry-run <commit>        # every gate and Windows package check, nothing uploaded or recorded
scripts/release.sh train <commit>                  # builds Windows, Android and Philip's TestFlight (needs Philip's OK)
scripts/release.sh record windows-store <appx>     # after Philip's upload in Partner Center
scripts/release.sh record apk <versionCode> <url>  # after Philip published the APK
```
`train` runs:
1. **Gates** (`scripts/release-train.mjs`, `scripts/testflight-check.mjs`, `scripts/build-order.mjs`): on `origin/main`; Checks
   passed on the commit; `version` higher than every other commit's release in the ledger; TestFlight has only Philip's one
   internal group and at most the one tester; App Store Connect accepts `version`; neither runtime is older than one already built; neither platform
   changed native code on an already-built runtime (read from the iOS export of step 2, before any build starts). A failed gate
   stops the train before anything is built.
2. **All three platforms at once.** Each installs the commit once, in parallel: the Windows Store package is built and checked
   (`npm run dist:store` in a clone of the commit at `SA_PC_CACHE/train-store`), Android builds the APK/AAB (`release.sh build
   --platform android`), and iOS builds on EAS and uploads to Philip's internal TestFlight group (`release.sh build`, on the
   export the fingerprint gate read). The `.appx` is copied and recorded in `artifacts/desktop/`. A platform that fails doesn't
   stop the others; what finished is recorded, and the next run of the same commit builds only what is missing. No OTA update is
   published. `--dry-run` builds only the Windows package: nothing is copied, built on Android/EAS, uploaded, or recorded.
3. **App Store images** (`scripts/store-listing.mjs`; Philip, 14.12.: the listing's images go with the release): creates the App
   Store version's record for `version` if Apple has none, and makes its screenshots the ones in the main checkout's
   `artifacts/store/iphone` and `ipad`. Render both there before the train when the images change (the commands are in the
   header of `scripts/store-shots.mjs`); a device without images keeps its set, and that is no failure. A set that already
   matches is left alone; in one that differs the new images are processed before the old ones go, but for as many as Apple's
   limit of ten per set needs, and a rerun picks up where a failed one stopped. Never a submission. Apple takes screenshots only
   before review, so a version already in review keeps its images and the train says so. A failure here doesn't stop the train;
   it prints the command to run again.
4. **Philip's two-step checklist**:
   - First, test the new version on iPhone/iPad via TestFlight (Philip only).
   - Once tested, promote that same version to the App Store, Microsoft Partner Center and the public Android APK together, then
     record the Store upload and APK URL in the ledger. Once the new version is live in the App Store, freeze any older iOS
     runtime that no longer gets updates (`docs/device-setup.md` › Frozen runtimes).

`SA_PC_CACHE` on D: keeps the exports and the Store clone off the small C: drive. One train runs at a time on the PC
(`SA_PC_CACHE/train.lock`, dry runs too): trains share the Store clone and, for one commit, the exports and logs.

**An agent runs the train in the background and waits once** (Philip, 15.12.: the agent's tokens are the train's real cost). Start
it as a background command and wait for it to end, without polling, tailing the logs or sleeping in between. The train prints
one line per step; for a failed platform it prints the end of that platform's log in `SA_PC_CACHE/train-<commit>/logs/`, so read
a log only for a failure the tail doesn't explain.

## Status
`release.sh status [<commit>]` prints an alignment summary across the three production channels (`App Store`, `Windows Store`,
`Android APK`) plus Philip's TestFlight staging build and audience check, followed by one row per channel and OTA runtime
manifest. It publishes nothing and needs no Cloudflare or Expo login; App Store Connect is read with the agent's key
(`docs/device-setup.md` › TestFlight).
- Production channels and TestFlight: App Store version on sale, Philip's TestFlight build and group/tester count, Windows Store
  newest submission (noting any newer built package), and Android public APK (noting any newer built APK).
- OTA manifests: the live manifest of every recorded runtime and the target's, marking frozen runtimes and reading
  `extra.release` for the commit and version.

## The ledger
`artifacts/builds/releases.jsonl` in the main checkout, beside the build records and like them outside git: copy it along to a
new PC. One JSON line per publish on a channel no script can read back, and per update and build for the history. Only
`scripts/release-ledger.mjs` writes it, called by `release.sh update`, `build`, `train` and `record`; it refuses a line that
doesn't fit its channel. Never edit it by hand: a wrong line is followed by a right one, since readers take the newest. A Store
submission made without the train is recorded with `release.sh record windows-store <appx>`, or the next train's version gate
can't see it.

## What needs Philip's OK
- Running `scripts/release.sh train <commit>` or `scripts/release.sh build` (uploads to TestFlight).
- Promoting the tested build to the App Store in App Store Connect.
- Each Microsoft Store submission: the upload in Partner Center and its submission.
- Publishing the public Android APK.
- Any emergency `scripts/release.sh update` publish or anything that makes the repo or a store listing public (AGENTS.md › Git).

## Rollback
- **App Store, Microsoft Store and Android APK.** Stores and Android install only a higher version / versionCode, so revert on
  main, raise `version`, and train a new release. A submission still in certification or review can be cancelled in App Store
  Connect or Partner Center; a bad TestFlight build can be expired by Philip.
- **Emergency iOS and Android OTA.** An update that crashes at launch is rolled back by expo-updates. Any other OTA is taken
  back by publishing another `scripts/release.sh update [--platform android] <good commit>`. An address that serves nothing new
  doesn't roll back: expo-updates keeps launching the newest update it downloaded until a new binary replaces it.
