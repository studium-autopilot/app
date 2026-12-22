# Sync between the student's devices

A student using the app on several devices (iPhone, iPad, Mac, Windows, Android) shares study data (`user_row`, document acknowledgments `seenAt`/`seenSha`, and `learning_event`) through per-device files over two opt-in backends:
- **iCloud** (on by default on Apple devices): inside the app's iCloud container, outside `Documents/`, so the Files app never shows sync files and document sync never touches them. Nothing reaches our servers.
- **Sync relay** (`docs/relay.md`, off until consent on each device): the same files sealed end to end under keys derived from the space secret S, which the server never receives.

Never synced: `device_value`, Keychain/vault secrets (Uni-Login, feed links, connector link, relay keys), reference/crawl tables, derived caches (`card_state`, `review_log`), mail, cookies, search index, and downloaded documents.

## Files and Carrying (`core/sync/`, `services/sync/carry.ts`)
- **`carried-` files** are a carrier's copy of another device's month, so ratings bridge between iCloud and the relay and survive a retired or lost device. Carriers **never** overwrite another device's own `learning-` file: ownership is in the filename. Older pre-copy apps ignore `carried-` names cleanly; **release rule:** no build wiring the relay ships without `carried-` support.
- **Untrusted input & versioning:** invalid rows and lines are skipped and re-read on later syncs; bumping core `SYNC_FORMAT` drops read marks so everything is re-read once; a file of an unknown version stays unread and prompts the student to update (`newer-app`).

## Merge and Transactions (`core/sync/`, `services/rowWrite.ts`)
- **Rows:** student edits use their stamp; assistant Lernplan changes use their `sent` timestamp, so later student edits always win. Unknown kinds and fields pass through unchanged.
- **Grades:** a module's grade and the Zielnote are plain numbers, read on the scale of
  the module's part and of the degree. So a catalog's scale never changes once shipped (it would re-read every stored grade), and
  a catalog on juristische Punkte ships only in an app that knows the scale: an older app has no such catalog, keeps the rows of
  its unknown modules untouched (as any unknown module's), so it never reads a module's Punkte as a German grade. A Zielnote in
  Punkten synced to an older app is a bare number there and stays unchanged unless the student edits it. The Zielnote carries no
  scale, so the app reads it by range: one outside the current scale's (more than 4 Punkte in a German degree, better than 4,0 on Punkte) is shown
  and counted as none, never changed, so switching back restores it. Only 4 lies on both; it means "pass" on both, so it is kept
  as the new programme's.
- **Profile (`core/sync/fields.ts`):** programme, `parts` and track are written together under one stamp, so a merge keeps one write's three or none. First-start answers are provisional, so existing devices and earlier first starts win and any real edit in Einstellungen beats them for good; an answer that reaches the write once the stored profile is onboarded is dropped: that first start is over.
- **Learning events & acknowledgments:** `documentSeen` rows from before sync get stamp 1; `newVersion` stays local and clears only when the device's own file matches `seenSha`.
- **Transactions:** merges and local synced writes stamp inside one DB transaction and read base state from stored rows, never from stale in-memory copies.

## Timing, Restores and Shared Device IDs
- **Cadence:** one sync lock across all backends, and every backend call must be time-bounded.
- **First start, demo & sign-out:** a fresh install waits up to 10 s for a first sync and skips onboarding if `onboarded: true`. Demo mode never syncs; leaving demo empties the DB under a new device id and re-syncs. Neither signing out nor leaving demo deletes cloud files.
- **Restored container (`services/sync/deviceId.ts`):** the device marker doesn't travel in backups, so a restored database takes a new device id before syncing and never overwrites files the old device wrote after the backup behind a lagging first iCloud listing; the old folder becomes a foreign read-only one.
- **One id on two devices** (Quick Start, a copied Windows database): learning event ids carry a random tag, so ratings never collide.

## Switches and Backends
- **iCloud (`Einstellungen › Unterlagen und Daten`):** per device. Turning it off stops syncing and deletes nothing.
- **Relay (`/abgleich`):** off until explicit consent on each device. Turning the switch off removes this device's slot (the last device deletes the space) and removes S at once. `Alle Geräte trennen und neu verbinden` rotates the space and S.

## Limits and Device Verification
- **Known limits:** non-profile rows merge whole (concurrent offline edits to different fields keep one whole); a clock > 10 min ahead wins concurrent offline edits until caught up; signing into another iCloud account merges into the same DB; carried copies accumulate (at most 2 files per folder/month); a copy-over-copy overwrite behind a lagging listing (R1) can lose an event only if the origin device and every carrier holding it disappear before reading the copy back; a removed relay device keeps S until `Alle Geräte trennen und neu verbinden`; losing all devices loses S permanently.
- **Device-only iCloud checks (two devices, same Apple ID):** foreground + live edits converge; offline edits/undo converge; fresh third device skips onboarding; iCloud off / full warnings; no `Sync` folder visible in Files app; `brctl evict` re-downloads on sync; background task syncs; Quick Start onto a second iPhone triggers automatic device-id rename without losing ratings.
