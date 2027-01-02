# Releasing the app

Philip tests each new version in his TestFlight group first, then promotes that same version to the App Store, the Microsoft
Store and Google Play together and records the uploads (Philip, 21.12.). Once it is live in the App Store, freeze the older iOS
runtime (`docs/device-setup.md` › Frozen runtimes).

Over-the-air updates only freeze old runtimes and carry emergency same-version fixes, never a new `version`: every user stays on
one version, and Philip gets each first.

Inviting anyone to TestFlight's external group "Tester" needs Philip's yes to that invitation (Philip, 14.12.).

## A release
```
scripts/release.sh train --dry-run <commit>
scripts/release.sh train <commit>                              # Philip's OK
scripts/release.sh record windows-store <appx>                 # after Philip's upload in Partner Center
scripts/release.sh record google-play <versionCode> [track]    # after Philip's upload in Play Console
scripts/release.sh record apk <versionCode> <url>
```
**App Store images** (Philip, 14.12.): when they change, render them (`scripts/store-shots.mjs`) before the train; a version
already in review keeps its old images.

**Google Play:** roll out `internal` → `closed` → `production`, recording each track. A student coming from a sideloaded APK must
uninstall it once; first confirm their data is recoverable (synced to another device, or Google's encrypted backup).

## Status
```
scripts/release.sh status [<commit>]
```

## The ledger and R2 backup
Record a Store submission made outside the train with `release.sh record windows-store <appx>`, or the next train's version gate
misses it.
```
npx wrangler r2 bucket create studium-autopilot-release-backup   # once, Philip's OK
scripts/release.sh backup push
scripts/release.sh backup verify
scripts/release.sh backup pull [--force]                         # on a new PC
```

## What needs Philip's OK
- `release.sh train` or `release.sh build` (uploads to TestFlight).
- Promoting to the App Store; each Microsoft Store upload and submission; each Google Play upload or promotion, and any public APK.
- Any emergency `release.sh update`, and anything that makes the repo or a store listing public.

## Rollback
- **Stores and APK** install only a higher version: revert on main, raise `version`, train. A submission still in review can be
  cancelled; Philip can expire a bad TestFlight build.
- **OTA:** expo-updates rolls back an update that crashes at launch; any other is replaced by publishing
  `release.sh update [--platform android] <good commit>`. Serving nothing new rolls nothing back.
- **Windows, between two Store versions:** `release.sh update --platform windows <commit>` replaces the page of exactly that version.
  The main process (sign-in, mail connection, files, sync keys) is fixed by the Store only; the script says when a fix needs it. A
  page that crashes at launch gives way to the one before by itself; any other is replaced by publishing the good commit again.
