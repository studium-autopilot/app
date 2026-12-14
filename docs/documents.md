# Documents (`packages/uni/src/documents`)

Mirrors the student's ILIAS files into `Documents/` (Files app / iCloud Drive on iOS, SAF folder on Android, `Documents\Studium Autopilot` on Windows) in **exact ILIAS folder order**, tracking "neu" and changed PDF pages. Keyed by ILIAS IDs so renames update one row and directory.

## Tree and Names
```
Documents/<Code> <catalog title>/[<course title>/]<ILIAS folders, sessions, groups…>/<Code> <ILIAS title>.<ext>
Documents/<course title>/…   (course without a catalog module code)
```
- Top folder uses the catalog title (course titles may contain join passwords). Multiple courses/groups for one module get course subfolders.
- Containers: folders (`fold`), joined groups (`grp`), sessions (`sess`), content pages (`copa`), media pools (`mep`/`mepfold`, no local files/folders). Non-file objects (links, forums, tests, exercises, videos, unjoined groups, unknown types) store as `ItemRow` so nothing on ILIAS is lost.
- File names: `<Code> <ILIAS title>.<ext>` (code not doubled: a title that starts with the code as a word of its own, whole or as its handbook prints it, `MA-01` for `MEW-MA-01` (`printedModuleCode`), keeps it once), passwords stripped (`withoutPassword`), sanitised (`safeFileName`, ≤ 120 chars / 240 B), APFS-style case/normalisation-insensitive deduplication (` (2)`, ` (3)`).

## Sync Schedule, Changes and Downloads
- **Budgeted incremental runs (`syncDocuments`):** persists as it goes; prioritises never-listed containers over downloads (so large files never hide the tree) and visits due containers by staleness, not course order. Pages are fetched as many at once as the ILIAS throttle allows, and so are files, but never a page beside a file: a listing can rename, move, replace or remove the document a download is about to place. What a page says and where a file goes are applied one at a time. A listing of a folder whose parent's listing, applied first, dropped it counts for nothing. Any 429/5xx a piece got sets the backoff, the longest one when several stopped at once. Adaptive revisit interval: 1 h after a change, doubling up to 1 d (active course, activity < 60 d) or 7 d (quiet course).
- **Failure safety:** 429/5xx, auth failure, offline, `vpn-required`, budget expiry, or unrecognised HTML never marks items removed or courses complete. Only an `ok` listing marks missing children `removedAt` (keeping rows and local files). A file uploaded with the same normalised title within 14 d of a removal takes over as its successor (`newVersion`).
- **Downloads:** automatic up to 50 MB (`AUTO_DOWNLOAD_MAX_BYTES`); larger files stay `remote` until tapped (up to 2 GB). Streams to temp file, verifies byte length + SHA-256 before moving into place. Page-content videos have short-lived tokens and download in the same run (or re-list on tap).
- **Never overwrite student edits:** if size/mtime/hash shows another app edited a local file, the new version saves beside it as `<name> (neue Fassung).pdf` and the student's file leaves sync's care. Renaming/moving/deleting a file in Files marks it locally deleted (never re-downloaded until tapped; renamed/moved copies untouched). Adopting existing identical bytes (reinstall, another iCloud device) leaves the file untouched and runs platform `adopt` (Mark-of-the-Web on Windows, backup exclusion on iOS).
- **Signing out / leaving demo (`removeDownloads`):** deletes only unmodified sync downloads and resulting empty folders — never student-added or edited files, and **never** deletes files in iCloud Drive.

## States, Page Diffs, Course Pages and Text Changes
- **Acknowledged vs new version:** `seenAt`/`seenSha` sync across devices (`docs/sync.md`); `newVersion` is local and always compares against the **acknowledged** version.
- **Changed PDF pages:** a page is unchanged if its normalised text (dates, page/slide numbers, hyphenated breaks, case stripped) appears anywhere in the acknowledged version, so inserted slides mark only themselves. On Android (`PageTexts.kt`), uses system PDF text API on API 35+ (or 31–34 with PDF module) and bundled PDFium on older devices so keys stay compatible across OS upgrades.
- **Course pages & links:** extracts teacher text above items, cutting any paragraph/list/cell/column from the first password marker (`"(Passwort steht in ILIAS)"`) and stripping password-bearing URLs (`pwd=`, userinfo). Keeps `web`, `ilias`, and `mail` (addresses only) links.
- **Unseen ILIAS changes (`textChanges.ts`, `textDiff.ts`):** tracks edited page text (unit-by-unit + word diff), edited descriptions, and new folders/sessions/items (never volatile properties like unread counts; never on first sync). Bump `LISTING_VERSION` to force one re-crawl; bump `CHANGES_COMPARABLE_SINCE` / `PAGE_DESCRIPTIONS_SINCE` when parsing format changes so updates don't spam false diffs.
- **UI queries (`documentsView`):** separates `empty`, `pending` ("noch nicht abgerufen"), and `unreadable` (failed/unknown → "In ILIAS öffnen") so incomplete folders never look empty.

## Search and Student's Own Files
- **PDF Search (`search.ts`, `data/searchIndex.ts`):** separate backup-excluded SQLite FTS5 DB rebuilt from downloaded PDFs in foreground 5 s slices (never in background task). Matches substrings (case/diacritic folded), suggests 1–2 edit typo fixes, searches all listed document titles too, and explicitly reports truncation caps (300 pages / 50 docs / 5 pages per doc).
- **Own files (`ownFiles.ts`):** any file in a module folder not owned by an ILIAS row (or reserved path) is listed under **Eigene Dateien**. Adding copies via `addFile` (keeps iOS backup inclusion, never overwrites, uses ` (2)` on collision). Never touched by sync, search, or sign-out.

## Platform Storage (`modules/document-files`)
- **iOS:** local `Documents/` (downloads excluded from iCloud backup; device marker triggers `recoverAfterRestore` after restore) or iCloud Drive (`iCloud Drive › Studium Autopilot`, outside `Sync/`). Uses `NSFileCoordinator`, atomic `replaceItemAt`, and `setUbiquitous`. Switching storage moves all files (including own/edited) in foreground without re-downloading.
- **Android (SAF, `modules/document-files/android`):** student picks a local/SD folder (`Documents › Studium Autopilot`; cloud SAF providers refused). Persists URI grant across restarts; uninstalling keeps files; restore waits for re-pick before `recoverAfterRestore` + sync. Writes stage under hidden `.name.<hex>.moving` and swap with startup sweep recovery for killed runs (runs on IO pool, claimed names skipped by sweep). Opening uses `ACTION_VIEW` with read+write intent grant on the file's own content URI (in-place annotation); sharing uses `ACTION_SEND`/`ACTION_SEND_MULTIPLE` read-only; unknown types show toast instead of launching arbitrary apps.
