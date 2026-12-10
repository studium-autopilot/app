# App data layer (`apps/mobile/src/data`, `state`, `services`)

How the app stores and refreshes the student's data on the device. Tables, keys and steps are in the code; this file keeps the
rules.

## Store contract (`state/store.ts`)
- Screens read one immutable snapshot and call actions. They write the German text; they never touch SQLite, the network or the
  file system.
- A database the app can't open leaves the store not ready with `failed`: `newer-data` (an app older than its data, see
  Migrations) or `storage`.

## Tables (`data/migrations.ts`)
- **Three kinds of data.** Reference data (central data, the feeds, ILIAS listings) is fetched again and may be replaced at any
  time. The student's own rows (`user_row`, `document_state`, `learning_event`) are synced between their devices (docs/sync.md).
  Device data (`device_value`, the learning log's caches, what changed on ILIAS) stays on this device.
- **Student rows are never removed, only stamped.** Every write takes its stamp from the device's one clock (rows, document
  acknowledgments and learning events alike) and names the device; a deletion is a tombstone. Sync merges by these stamps
  (docs/sync.md › Merge). A damaged value is left out when loading, never fails the whole load.
- **When a value counts from** (`user_row.origin`, `effective_at`): the student's write (Rückgängig too) from its stamp, an AI
  assistant's Lernplan change from when it was sent (docs/learning.md › Changes from an AI assistant), housekeeping (ticks moved
  or carried to another list) keeps the value's own. A null `effective_at` is `updated_at`, and an unknown `origin` reads as
  `student`: that is what rows of an older bundle are.
- **Secrets never go into the database.** The password, the feed links, the Postfach's sending address, the connector's link (and
  one waiting to be deleted), the mirror's password and the sync relay's space key and device token (`relay.space`; devices
  waiting to be deleted on the server, without the key, and the pause the server asked for their deletion, `relay.delete`) are
  in the Keychain (`native/credentials.ts`, `services/connector/keychain.ts`, `services/mirror/keychain.ts`,
  `services/relay/keychain.ts`). So is what the relay last said of this device (`relay.standing`: until when it takes no
  request or no upload, whether it no longer knows the device; no secret), so a paused or removed device sends nothing across
  launches. The relay's device value (`relay`) holds what iCloud's (`sync`) does, its switch, marks and problem, plus the consent
  version the student agreed to and how many devices the space had when last heard; never S, T or a join code, which go only to
  the sheet that asked for one.
- **Where it lies.** The database is in `Library/Application Support`: backed up, because it holds the student's own data, and
  not shown in the Files app. The search index is a database of its own in `Application Support/Search`, excluded from the
  backup and rebuilt from the PDFs (docs/documents.md › Search). On Android both are in expo-sqlite's `files/SQLite` (› Android's
  backup).

## Android's backup (`plugins/android/withBackupRules.js`)
- **Only the database, only encrypted** (Philip, 05.12.): Google's backup and a device transfer take `studium-autopilot.db` and
  its write-ahead log, nothing else. Google's backup only where it is end-to-end encrypted with the phone's screen lock (Android
  12 and later: `disableIfNoEncryptionCapabilities`; 9 to 11: `requireFlags="clientSideEncryption"`); Android 7 and 8 can't ask
  for it, so there nothing goes. A device transfer (cable or Wi-Fi, phone to phone) takes the same two files. Both syntaxes say
  the same (`backupRules.test.ts`); expo-secure-store's own rules, which take every shared preference, are off.
- **What never goes:** expo-secure-store's values (the login, the relay's S and T, the connector's link, the mirror's password,
  sealed under a Keystore key that stays on the phone anyway), every other shared preference (expo's record of the permissions it
  asked for among them), the search index, SQLite's `-shm`, the device marker (`no_backup`), caches and downloaded updates. The
  documents are in the folder the student picked, shared storage outside the app's backup.
- **A restored phone:** the database with every row and rating, under a new device id at its first launch (docs/sync.md › A
  database in another container); the login is asked again, the relay says `no-key` until the phone joins by a code, and the
  documents' folder is picked again, after which its files are checked before the first document sync.
- **25 MB:** Auto Backup takes at most 25 MB an app (database and log together); above it the backup fails (`Size quota
  exceeded`) and nothing newer is stored. Whether Google's transport then keeps the older backup is unverified; the emulator's
  local transport dropped its copy. Three heavy years (51,225 ratings, 2,000 cards with their text, the learning caches, the
  demo's documents) make a 20.8 MB database. The log keeps the size of its biggest transaction until SQLite truncates it: after
  that history went in in one transaction it was 20 MB beside it, 41 MB together, which fails.
- **The log on Android** (`data/expoDb.ts`) is cut to 4 MB at the next commit after a checkpoint (`journal_size_limit`) and
  emptied when the app goes to the background (`wal_checkpoint(TRUNCATE)`), where a backup finds it: that history then backs up
  as its database alone, 21 MB. iOS keeps SQLite's defaults, its backup has no such limit.
- **Documents are not in it.** Every downloaded document is a real file in the student's folder (docs/documents.md › Where the
  files live); the databases hold only what is derived from those files, never the only copy of a document.

## Migrations
- Versioned in code and tracked in `PRAGMA user_version`; each runs in its own transaction. Never edit a released migration; add
  the next one.
- A migration only adds (tables, columns with defaults, indexes) unless it is marked `breaksOlder`, which sets `schemaFloor` to
  its version. An app opens a newer database unchanged while `schemaFloor` ≤ its own version, so a bundle that over-the-air
  updates rolled back to still starts. Otherwise it stops with `newer-data` and changes nothing.

## Signing out, leaving the demo, a new install
- **Abmelden** (`services/login.ts`) deletes the login and its Keychain entries, the ILIAS and Alma data, the timetable's open
  changes, the downloaded documents and the search index. It keeps the central data and the student's own rows; files the
  student added or edited stay, and in iCloud Drive nothing is deleted.
- **Leaving the demo** (`services/reset.ts`) empties every table but `device_value` (the list is read from the schema), resets the
  device values under a new device id (docs/sync.md › A database in another container) except the appearance, the colour set,
  the schema floor, a sync switched off and the relay's switch with its consent (its space stays in the Keychain), deletes the Keychain entries and the downloaded files, and takes back the demo's connector link (docs/demo.md).
- **A new install** (a database without a device id) clears what iOS kept in the Keychain from an earlier one before anything
  reads the login: the login, the mirror's password, a connector link, which it deletes on the server, and a sync relay space,
  whose key goes at once and whose device it deletes on the server (docs/sync.md › Backend).

## Refresh (`services/refresh.ts`)
- **ILIAS and Alma are never asked at every launch.** A refresh on its own (app start, coming to the foreground) runs at most every
  15 minutes, counted from a refresh's start even when it throws. Only one killed on the way is done again at once; two unfinished
  in a row (a crash) wait the 15 minutes. The first start's central-only fetch never counts.
- **One at a time:** a second request joins the running refresh and gets its outcome.
- **Budgets:** in the foreground the documents get 5 minutes, and the background task continues what is left; the Windows app has
  no background task, so its documents run to the end. The background task's first refresh has 25 s for everything, so the
  sync between devices, the uploads and the notifications fit into the shortest window iOS grants. Only a background refresh
  notifies new documents.
- **Documents arrive without opening the app** (Philip, 08.12.): the background task doesn't stop at its first 25 s while
  documents are left (`services/backgroundRounds.ts`). Rounds of the documents alone follow, 60 s each, each ringing its new
  documents, until nothing is left, a round got nowhere (no download, no less left: a file too large for a round waits for the
  foreground), the app comes to the front, or the task has run 8 minutes (Android's WorkManager stops a job at 10). A refresh
  asked for during a round waits for it and ends the rounds; a round never stands in for a full one. A round's state is its
  task's: what the first refresh found of Alma stays shown. The refresh log keeps one line per task. iOS's expiry doesn't reach
  the JavaScript (expo-background-task drops it), so these limits, not iOS's end, keep a round short; a round iOS suspends
  ends by its budget at the next launch. The Windows app
  has no background task but keeps running behind other windows: it checks every minute whether a refresh is due (the 15
  minutes below), as at a foreground. Outside the university network every round needs eduVPN, like any refresh.
- **A failed step keeps the old state** and reports a problem; the most urgent one is shown (`services/problems.ts`).
- **A closed university network** (docs/uni-access.md › Outside the university network): a service whose step answered
  `vpn-required` or `offline` is left out for the rest of the run, since each further step would only wait out the same limit.
  Nothing is retried in between and no login is locked or paused. The hint names only the services a step found closed
  (`ClosedServices`); a refresh of the documents alone keeps Alma as the last refresh found it.
- **How long it takes to give up** (from docs/uni-access.md › Transport contract, the limits): outside the university network a
  pull ends after about 15 s; offline with connections that hang after about 40 s; a refused connection at once. A slow server
  that answers is waited for.
- **Outcome** (`done`, `partial`, `failed`, for Pull to refresh in docs/screens.md): `failed` when nothing came from ILIAS or Alma.
  A listing counts only when ILIAS served a page the app read; the central data doesn't count, since it says nothing about the
  university.

### Refresh log
The last 20 finished refreshes, newest first, kept across restarts and shown in Einstellungen. A step that threw is logged by its
step and the error's name, never its message. The sheet names only what is unusual ("Belegungen in Alma nicht erkannt").

## Demo mode
See `docs/demo.md`. It runs this same store on the fake university; nothing in the data layer is demo-only except
`services/demo.ts` and the demo central source.
