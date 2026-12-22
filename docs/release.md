# Releasing the app

One release ships one commit of `main` at one version to every platform together (AGENTS.md › One app, one release train;
Philip, 09.12.). Philip tests every new version first in his own TestFlight group before promoting that same version to the App
Store, the Microsoft Store (maintenance mode, `docs/desktop.md`) and Google Play (Philip, 21.12.: moving Android off manual
sideloaded APKs onto Play AABs). `release.sh train` builds and stages all three platforms; `release.sh status` shows what each
channel runs and whether they are aligned. Everything runs from Git Bash on the PC, on the commit exported outside the repo,
never on a working tree.

The Windows app has no over-the-air path: every version goes through a Microsoft Store submission. Over-the-air updates never
bump `version` ahead of the stores: `release.sh train` builds real store binaries for every platform instead, so every user
stays on one coherent version and Philip always gets new versions first on TestFlight.

## When to train
- **Any green commit of main.** Work that isn't on main doesn't ship; a fix for one platform lands on main first.
- **Raise `version` in `app.config.ts` first,** in its own commit on main.
- **Raise `runtimeVersion` when native code changed:** `RUNTIME_VERSION` (iOS) or `android.runtimeVersion` in
  `apps/mobile/app.config.ts`, in that commit.
- **TestFlight is Philip and at most one tester** (Philip, 14.12.). A build reaches the external group "Tester" when it is added
  to that group and Apple's beta review approved it (once per version); inviting someone there reaches another person and needs
  Philip's yes to that invitation.

## A release
```
scripts/release.sh status                          # alignment and what each channel runs, against origin/main
scripts/release.sh train --dry-run <commit>        # every gate and Windows package check, nothing uploaded or recorded
scripts/release.sh train <commit>                  # builds Windows, Android and Philip's TestFlight (needs Philip's OK)
scripts/release.sh record windows-store <appx>                     # after Philip's upload in Partner Center
scripts/release.sh record google-play <versionCode> [track]        # after Philip's upload in Play Console (default: production)
scripts/release.sh record apk <versionCode> <url>                  # optional direct APK fallback during cutover
```
The train's steps are in the header of `scripts/release-train.sh`. Around them:
- **App Store images** (Philip, 14.12.: the listing's images go with the release): render the main checkout's
  `artifacts/store/iphone` and `ipad` before the train when the images change (the commands are in the header of
  `scripts/store-shots.mjs`). Never a submission. Apple takes screenshots only before review, so a version already in review keeps
  its images.
- **Philip's two-step checklist:**
  - First, test the new version on iPhone/iPad via TestFlight (Philip only).
  - Once tested, promote that same version to the App Store, Microsoft Partner Center and Google Play Console together, then
    record the Store upload and Google Play track in the ledger. Once the new version is live in the App Store, freeze any older
    iOS runtime that no longer gets updates (`docs/device-setup.md` › Frozen runtimes).

## Android Google Play cutover
- Roll out in Play Console from `internal` → `closed` (Play's 12-tester closed test for personal accounts) → `production`,
  recording each upload with `scripts/release.sh record google-play <versionCode> <track>`.
- Students migrating from a sideloaded APK signed by the upload key must uninstall it once before installing from Google Play
  (Play App Signing re-signs with Google's app signing key). Before uninstalling, confirm the study data is recoverable:
  a second device has synced it, or Google's end-to-end encrypted backup applies.

`SA_PC_CACHE` on D: keeps the exports and the Store clone off the small C: drive.

## Status
`release.sh status [<commit>]` publishes nothing and needs no Cloudflare or Expo login; App Store Connect is read with the
agent's key (`docs/device-setup.md` › TestFlight).

## The ledger and R2 backup
`artifacts/builds/releases.jsonl` in the main checkout, beside the build records and like them outside git: one JSON line per
publish on a channel no script can read back, and per update and build for the history. Only `scripts/release-ledger.mjs` writes
it. Never edit it by hand: a wrong line is followed by a right one, since readers take the newest. A Store submission made without
the train is recorded with `release.sh record windows-store <appx>`, or the next train's version gate can't see it.

Both `artifacts/builds/` and `%LOCALAPPDATA%\studium-autopilot\update-site` back up to a private Cloudflare R2 bucket via
`scripts/release-backup.mjs` (configured once in `~/.studium-autopilot/backup.json` as `{"bucket":"<name>"}` or
`SA_BACKUP_BUCKET`, using the same Cloudflare auth as `update-pages.sh`):
```
npx wrangler r2 bucket create studium-autopilot-release-backup   # one-time bucket creation (Philip's OK)
scripts/release.sh backup push                                   # incremental sync; also runs after build/update/record/train
scripts/release.sh backup verify                                 # verify local files match remote manifest SHA-256s
scripts/release.sh backup pull [--force]                         # restore builds/ and update-site/ on a new PC
```

## What needs Philip's OK
- Running `scripts/release.sh train <commit>` or `scripts/release.sh build` (uploads to TestFlight).
- Promoting the tested build to the App Store in App Store Connect.
- Each Microsoft Store submission: the upload in Partner Center and its submission.
- Each Google Play upload / promotion (and any fallback public Android APK).
- Any emergency `scripts/release.sh update` publish or anything that makes the repo or a store listing public (AGENTS.md).

## Rollback
- **App Store, Microsoft Store and Android APK.** Stores and Android install only a higher version / versionCode, so revert on
  main, raise `version`, and train a new release. A submission still in certification or review can be cancelled in App Store
  Connect or Partner Center; a bad TestFlight build can be expired by Philip.
- **Emergency iOS and Android OTA.** An update that crashes at launch is rolled back by expo-updates. Any other OTA is taken
  back by publishing another `scripts/release.sh update [--platform android] <good commit>`. An address that serves nothing new
  doesn't roll back: expo-updates keeps launching the newest update it downloaded until a new binary replaces it.
