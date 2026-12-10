# Documents (`packages/uni/src/documents`)

The document sync mirrors the student's ILIAS files into `Documents/` (the app's folder in the Files app, on the device or in
iCloud Drive: "Where the files live") in exactly the ILIAS tree, keeps "new" and "new version, pages 5–7" per file, and reports
what changed. It builds on the ILIAS client (`docs/uni-access.md`) and returns data only; the app writes the sentences. Rows are
keyed by ILIAS ids, never by paths (`types.ts`), so a rename in ILIAS changes one row and one directory.

## Tree and names
```
Documents/<Code> <catalog title>/[<course title>/]<ILIAS folders, sessions, groups…>/<Code> <ILIAS title>.<ext>
Documents/<course title>/…                       a course without a module code
```
- **Module of a course:** the first module code in its title (`moduleCodeInText`), only if the bundled catalog has it. The top
  folder is named from the catalog, because course titles can carry join passwords.
- **Several courses or groups of one module** each get a subfolder with their ILIAS title; with one, its content sits directly
  in the module folder. When a second course appears, the first one's content moves into its subfolder.
- **Inside a course:** its folders (`fold`), groups (`grp`, not when `member: false`), sessions (`sess`, by their stable dated
  title), content pages (`copa`) and media pools (`mep`, with their pool folders, `mepfold`) with their ILIAS titles, in ILIAS
  order. Object-group blocks are no folders; their title is kept per row (`blockTitle`) for section headers. Links, forums, tests,
  exercises, interactive videos, a media pool's videos and snippets and groups the student can't enter have no folder or file:
  they are item rows ("Items, exercises and groups"), so the app still shows them. A media pool holds no file, so it has no
  folder on disk either.
- **Files** are `<Code> <ILIAS title>.<ext>` (the code isn't doubled), without a module just the title. The extension comes from
  the download (Content-Disposition, else the listing, else the content type).
- **Every name** loses a join password (`withoutPassword`) and goes through `safeFileName` (no `/`, `:`, control or invisible
  characters, no leading dot, ≤120 characters and 240 bytes). Siblings never share a name, compared case- and
  normalisation-insensitively as APFS does; a collision gets ` (2)`, ` (3)` … before the extension. Given names stay stable.
- A group from "Meine Kurse und Gruppen" is a root of its own unless a crawled course contains it; found inside a course later,
  it moves there and its files take that course's code.

## A run (`syncDocuments`)
A run has a time budget (≈25 s, then rounds of 60 s in the background task, docs/app-data.md › Refresh) and writes everything
as it happens, so the next run continues from the stored rows. The order is in `sync.ts`, the intervals in `schedule.ts`; the rules and the reasons behind them:
- **Never-listed containers before downloads:** a row for every file ILIAS has matters more than a download, which a tap does
  at once, and a queue of lecture videos must not keep the rest of the tree unread.
- **Due containers by how long they are due, not by course:** by course, the revisits of the courses higher up in "Meine Kurse
  und Gruppen" took every background run, and a lower course's folders went unread for days (S110 showed 3 of its 58 files).
- **Adaptive revisits:** ILIAS sends neither ETag nor Last-Modified, so an unchanged folder can only be skipped by not asking. A
  container is due 1 h after a change; the interval doubles while it stays unchanged, up to a day in an active course and 7 days
  in a quiet one. With a 7-day cap for all, a weekly upload showed up about 3.6 days late.
- **Active and quiet courses:** a course is active while its newest file or a change seen after its first complete listing is
  less than 60 days old (also while in its first crawl). "Meine Kurse und Gruppen" groups by location by default, not by
  semester (measured), so activity is what tells a running course from an old one.
- **Ends early** on 429/5xx (with a backoff), a failed or refused login, offline, outside the university network without eduVPN
  (`vpn-required`, no backoff), aborted, or when the budget is used up. None of these, nor an unrecognised page, ever marks
  anything removed or a course complete. A failed listing only delays that container (15 min doubling, ≤ 1 day).
- A course is **complete** once every container it would visit has been listed `ok`; one that failed 3 times in a row (a page
  the readers don't know) no longer holds it back. Files found before that are the first sync (`firstSyncDocuments`), not news.

## What a listing changes
Only an `ok` listing of a container may change its children:
- **New** items get rows; files are queued.
- **Newer upload:** same id with a different change date, size or version → downloaded again and compared by SHA-256.
- **Rename or move** (same id, new title or parent): the file or folder moves on disk; nothing is overwritten (an occupied
  target gets a free name, folder contents move one by one). The disk moves first and the row follows; until then the sync
  state holds the row (`moving`), so a run killed in between is finished at the next start, before the missing-file check would
  take the moved files for deleted ones.
- **Gone:** `removedAt` is set; the row and the file stay. Never from `unknown`, `login`, `no-access`, `not-found` or 429/5xx.
- **Successor:** a new file in the same folder with the same normalised title as one removed there within 14 days takes over
  its file, name, student state and page keys: teachers replace slides by deleting and uploading again, and that reads as a new
  version, not as "Folien (2)".

## Downloads
- Automatic up to 50 MB (`AUTO_DOWNLOAD_MAX_BYTES`, also enforced while streaming when the listing shows no size); larger files
  stay `remote` until a tap (up to 2 GB). A download starts only when it can finish in the remaining budget.
- Videos in page content carry a short-lived token: downloaded right after their listing in the same run, else left for the
  next listing; a tap lists the page again first.
- The body streams to a temporary file and moves into place only when its size equals what the transport wrote and its SHA-256
  is known. On any failure the temporary file is deleted and the row is as before; failed files retry after 1 h, doubling, up
  to 7 days.
- **The student's edits are never overwritten.** Same SHA-256 as the local file: nothing changes. A file another app changed
  (annotations in Preview, Markup, GoodNotes, PDF Expert, a Mac) is the student's (`isSyncedFile`: size and modification time,
  the content hash when only the time differs). The new version of a changed file goes next to it as
  "<name> (neue Fassung).pdf", with the "neue Fassung · S. 5–7" pill; the student's file stays and leaves the sync's care. A
  file at the path that already is the new version (another device sharing the iCloud Drive folder replaced it first, or a
  crash left the download there) is taken over in place; anything else at the target that the sync doesn't own is never
  replaced. A database that doesn't know the folder yet (a reinstall, a new device on a kept folder) finds the student's
  changed file at the download's name: when its "(neue Fassung)" holds the very same bytes, the download takes that file over
  instead of making a third copy as " (2)"; one with other bytes stays as it is, and the download goes beside them as " (2)".
  A file a download takes over (a crash, a reinstall, another device) is left as it is, not written again with the same
  bytes, so other apps see no change; it still gets what a download gets on its platform (`adopt`: the Windows app's
  Mark-of-the-Web, the backup exclusion in the iPhone's own folder).
- **Renames and moves in the Files app:** a file the sync no longer finds at its path counts as deleted by the student (below):
  no download again, also not of a new version, until a tap; the renamed or moved file is never touched. A renamed folder
  keeps its files; new files of that ILIAS folder go to a folder with the ILIAS name.
- **Renames in ILIAS** move the local file or folder. A file whose new place holds the very same bytes already (another device
  moved it first, or an earlier sign-in left it there) merges: one copy stays, and it gets what a download gets on its platform
  (`adopt`). Anything else that collides gets a free name.
- One sync at a time; a tap's download may run alongside (a lease on `downloading` rows keeps them apart).

## States and new versions
- Opening a file or "Als gelesen markieren" (a file, or a whole module) acknowledges the file on disk. The acknowledged
  version (`seenAt`, `seenSha`) syncs between the student's devices (docs/sync.md); `newVersion` stays on the device.
- A new version of an acknowledged file shows "new version" with its changed pages until the student opens it. It is always
  compared with the **acknowledged** version, not the previous download. A never-opened file just stays `new`.
- **Changed pages:** a page of the new version is unchanged when its normalised text occurs anywhere in the acknowledged
  version, so an inserted slide marks only itself. Normalising drops dates, "12 / 40", "Seite 3 von 20", "Folie 7", the page's
  own number at its start or end, hyphenated line breaks and case. Page keys are read from the old file right before it is
  replaced, so only changing documents cost a PDF text pass. Without page text on both sides: `"unknown"`. Image-only pages look
  alike and a changed picture goes unnoticed.
- **Android's page text** is PDFium's on every device (`PageTexts.kt`): Android's own text API where it has one (API 35, and 31–34
  with the PDF system update), else a copy the app bundles (PdfiumAndroid), so every supported phone shows changed pages and a
  phone updated to Android 15 still matches the keys it stored. Its line-end hyphen comes back as "-" and a line break, and a
  ligature as its letters, as PDFKit gives them; nothing else of the text is changed.
- **Local files:** a missing file was deleted by the student and stays deleted (also new versions) until tapped. Downloaded
  files are excluded from iCloud backup (Apple's storage rules: they can be downloaded again), so a restore brings the database
  back without them: the app tells a fresh or restored container by its device marker (a file in Application Support, itself
  excluded from backup) and calls `recoverAfterRestore` before any sync, which lets the missing files download again. What the
  student puts into the folder stays in the backup. Nothing is marked gone from ILIAS because of the disk.
- **Signing out** (and leaving the demo) deletes only what the sync downloaded (`removeDownloads`): every local file still as
  the sync wrote it, then the folders of the tree that are empty after that. The app's folder is the student's too, so their
  own files, a download they edited and every folder holding one of them stay. Then the rows go. In iCloud Drive signing out
  leaves every file: deleting there would take them off the student's other devices, and a later sign-in takes each one over
  when its download finds the same bytes in place.

## Report and notifications
A run's `SyncReport` holds counts and enums only; folders are named by key and module code, since a course title can carry a
join password, and lock-screen text uses the module code and counts only. Listed objects of a type the app doesn't know are
counted by type (`unknownTypes`), so a new kind of object is noticed.

Notifications come from new documents and new versions only (`newDocuments`, `newVersions`), never from the first sync or from
items. The changes a refresh recorded ring once as "Änderungen in ILIAS", a line per module: edited page texts and
descriptions and new items, not new folders or sessions, whose files ring already (`ringsInIlias` in `services/changes.ts`,
docs/screens.md → Notifications); Heute counts all open ones.

## Course pages
Every listing carries what the teacher wrote with the page editor above the items (`readCoursePage`, see uni-access.md). On a
course or group root that is the course page: often the week plan as a table, room changes in a box, how the exam works. Content
pages and folders have theirs too. A changed page is no sign of new material: it neither shortens the revisit interval nor makes
a quiet course active. Media is left out (page videos are items).

**Course passwords never reach the row.** Teachers put the password after the marker, on the next line or in a "Passwort"
column, so the reader keeps a unit's text up to the first password marker and drops the rest of that paragraph, list item or
cell; a marker in a table's first row drops the whole column. A `null` line stands where it cut, and the app writes "(Passwort
steht in ILIAS)". Measured on six course pages: a password in a table cell, a Zoom link with its passcode, and a "Kenncode"
line, each cut within its own unit.

**Links** (`ilias/pageLinks.ts`): a link keeps its text and where it leads, so the app can make that text tappable; teachers
link lecture recordings row by row in the week plan (S100's course page had 17 TIMMS links in one table), the textbook,
evaluations and the VPN pages. A target is kept as `web`, `ilias` (with the object's ref id when the address names one) or
`mail` (a `mailto:` link's addresses only, never the subject or text it presets). Any other scheme keeps its text and only the
scheme (`other`); the canary reports schemes other than mail and phone. A link whose address may carry a password (a Zoom
link's `pwd=`, user and password before the host) keeps its text and loses its target, and a password cut drops the links in
what it drops. Nothing fetches a target. A section the teacher gave a link is one link around its blocks (an E101 folder's
"Link zur Interessentenliste"). An in-page anchor or a link without text is no link: nothing of it shows on ILIAS either
(Philip, 28.11.2026: what ILIAS doesn't show isn't lost). An S110 folder's linked section held one bold non-breaking space, a
blank gap that only a desktop cursor finds. A link on an image isn't kept, since the reader leaves media out; the completeness
scan reports it as a missing target. A changed target with the same text is no page change.

**Sections and this week's rows:** a long page reads as one row per section (`pageSections.ts`: where a section starts when
teachers use no headings), and the app marks the week plan's rows whose day or range touches the current week (`weekPlan.ts`:
which dates a row may carry). Nothing is cut from the table: the row is shown as ILIAS has it.

## Items, exercises and groups
What a listing shows besides folders and files, and two things other parts of the app need, come from pages the crawl reads
anyway, at no extra request:
- **Items:** every other object of a listing (forum, test, link, interactive video, exercise, a media pool's video or snippet,
  a group with a join page or without a link, a page video on another host, any type ILIAS adds) is an `ItemRow` with ILIAS's
  title, description and properties, so nothing a page offers goes missing. Gone like files: only an `ok` listing without it
  sets `removedAt`. New text (a forum's unread count, free places) is saved but doesn't reset the revisit interval. Items are
  never visited or downloaded.
- **Descriptions in full** (`description.ts`): ILIAS's list cuts a folder's description at about 125 characters, its own page
  shows all of it; the row keeps the full text, so a later listing of the parent never puts the cut back.
- **Media pools** (`mep`): a pool and each of its pool folders is a container; every object in a pool is an item whose link is
  ILIAS's preview of it, and nothing of a pool is ever downloaded or stored as a file, nor its preview's tokenised
  `deliver.php` link. **Cost:** one listing per pool and per pool folder (S100's pool of 13 folders: 14, the root's permalink
  one redirect more), plus one per further page of rows; each pool folder then follows its own revisit schedule, not every
  run. A new video is a "new" change in the app, never a new document, so it reaches only the notification of changes in
  ILIAS, not "Neue Unterlagen".
- **Modules of ILIAS objects** (`objectModules`): every ref the crawl knows maps to its course's module code, so the ILIAS
  calendar's deadlines and dates get their module (calendars.md).
- **Listing version** (`LISTING_VERSION` in `reconcile.ts`): when a listing keeps more than before, the next run makes every
  container due once, so an updated app fills the new fields within a refresh or two instead of over the 7-day revisit
  interval. Raising it alone resets no baseline: a listing after one under a version older than `CHANGES_COMPARABLE_SINCE` is a
  baseline for the page text, what is new and the descriptions of what it lists, and for the container's own description, read
  from its own page, one older than `PAGE_DESCRIPTIONS_SINCE`. Raise `CHANGES_COMPARABLE_SINCE` with it when the new version
  reads page text, items or their descriptions differently, and `PAGE_DESCRIPTIONS_SINCE` when it reads a container's own
  description differently; otherwise an update reports every page as changed.
- **Groups** (`myIliasGroups`): from the memberships page, with the module code and semester they name; the description often
  holds the time and room. Titles and descriptions stay on the device, never on the lock screen.

## Changes the student hasn't seen (`textChanges.ts`, `textDiff.ts`)
Files have "neu" and "neue Fassung"; everything else on ILIAS can change too, and an important edit (a cancelled session, a new
room, new exam rules) must not go unnoticed in a folded page (Philip, 11.11.). From listings the crawl reads anyway, with no extra
request, one change per object and kind records:
- **page:** a container's page text differs from the stored one (course pages, folders, content pages);
- **description:** what ILIAS writes under a folder, file or item differs (never a property: unread counts and free places change
  all the time);
- **new:** a folder, session, group or item that appears in a folder listed before (new files have their own state).

A change keeps what the student last saw: a second edit still reads against it, and an edit undone before the student looked
removes it. **Baseline:** nothing counts in a container's first listing, in a course's first sync or in the first listing after
one by a reader that read text differently, so neither a new course nor an update reports every page as changed. A change is
marked seen when the student opens something new or expands an edit (Philip, 11.11.: marked "bis man ausklappt"; what was
expanded goes when the page is left). The changes stay on this device; sign-out empties them.

**Diff:** a page is compared unit by unit (heading, paragraph, list item, table row), so an edited sentence marks its paragraph,
not the page; inside an edited unit the words are compared, so "Hörsaal 9" → "Hörsaal 21" marks two words. Each change names
its section, so the app can open it.

## UI queries
`documentsView` builds everything the app shows of ILIAS from one read of the store, so it stays linear in the number of rows
(it runs after every change). **Everything ILIAS lists appears;** only what left ILIAS goes, unless a file of it is still on the
device:
- a folder or session with nothing in it is shown with `empty` (Philip, 09.11.: greyed out and compact, as ILIAS shows it); a
  session without material (never fetched) is empty;
- a folder waiting for its first listing, or holding one that does, carries `pending` and is never empty: what it holds is
  unknown. The app says "noch nicht abgerufen" (with files, "4 Unterlagen · noch nicht alles abgerufen"), and so does a module's
  head, so a module whose folders the sync hasn't reached doesn't read as complete;
- a folder whose last listing was `unknown`, or whose listings failed before it was ever read (no access, not found, another
  host: a sheet folder ILIAS lists but keeps closed until a date), carries `unreadable`: it may hold more than shown, and its row
  says so with "In ILIAS öffnen". It isn't `pending`, which would never end, and the folder holding it isn't empty;
- items keep ILIAS's type, title, description and properties, and open their own page in ILIAS, else their folder's when ILIAS
  lists them without a link; a folded row says what the properties tell (`itemFacts.ts`: unread posts, last day to join, free
  places);
- every module, folder, file and item links to ILIAS for "In ILIAS öffnen": the page the crawl itself reads (a module folder with
  several courses has none, its course subfolders do). The app opens it in Safari, which keeps its own ILIAS login. A session's
  row says "Sitzung 1 · Vektoren und Matrizen" over the date, read back from its stable title, while the Files app keeps the
  ILIAS name.

## Search (`search.ts`)
"Where was the slide on X?" across every module, as Obsidian's search over the plugin's Volltext notes answered it.
- **Index** (in the app SQLite FTS5, `data/searchIndex.ts`): the page text of every downloaded PDF, keyed by document and
  version. It lives in a database of its own in a folder excluded from the backup: it can be rebuilt from the PDFs. Signing out
  empties it. An own chapter list's suggestions read a document's first pages and page count from it
  (`services/chapterSuggestions.ts`, docs/learning.md → Own chapter lists).
- **Kept up to date** while the app is in the foreground, after each refresh and tap download, in 5 s slices, newest downloads
  first. Never in the background task, whose time belongs to the downloads. A PDF without text is not read again.
- **A query** finds every indexed word that contains a query word, case and diacritics ignored, so "kosten" finds
  "Grenzkosten" as in Obsidian's search; all words must occur on a page. A word that occurs nowhere is replaced by the most
  widespread indexed word one or two edits away, and the result names it. Titles of all listed documents count, so scans,
  non-PDFs and files not downloaded yet are found by name.
- **Limits, always said:** at most 300 matching pages are read, 50 documents and 5 pages per document shown. The result says
  what it cut: more documents beyond the 50, the page count per document, and `complete: false` when the 300 pages were reached
  (then the counts are lower bounds and a narrower query finds the rest).
- **Measured** in Node: a semester of real slides (3,343 pages, 1 KB of text each) gives a 6.3 MB index and 36–114 ms per
  query, about 150 ms with a typo; the demo's 97 pages 64 KB and 2–5 ms.

## The student's own files (`ownFiles.ts`)
The module folder is the student's too: a mail attachment saved to Files, a scan or an old exam from the Fachschaft goes next to
the course's files, added on the module page ("Datei hinzufügen") or in the Files app (feature 13, Philip 12.11.).
- **Which:** every file in the module's folder or below it whose path no row holds, downloaded or reserved for a file not
  downloaded yet. So a download the student edited counts once its new version went next to it, and a file renamed in the
  Files app counts under its new name. A name reserved for a file not downloaded yet counts as ILIAS's even before it is there:
  in an iCloud Drive folder that another device fills, its downloads would otherwise show as own files until this device has
  them. The price: a file the student named exactly as ILIAS later names a new file ("B110 Aufzeichnung.mp4") hides until that
  one downloads, next to it as " (2)". A module without an ILIAS course has a folder too (`<Code> <catalog title>`).
- **Adding:** directly into the module's folder, the picked name through `safeFileName`. **Clash rule:** never replace
  anything. A name taken there (on disk, compared as APFS does, or by an ILIAS file not downloaded yet) gets " (2)", " (3)" …
  before the extension, as the sync's own collisions do. The other way round the sync already holds: an ILIAS file whose place
  has a file the sync didn't write goes next to it as " (2)". The app moves the picker's copy there with `addFile`, not with
  the download's `move`, which would exclude it from the device's backup: an added file is the only copy. Adding never runs
  alongside a refresh or a move of the files (each waits for the other): a download checks its name and then moves onto it,
  and so does adding. A file with the very bytes ILIAS later posts under the very same name becomes that file, as a download
  another device put there does: one copy, the sync's.
- **Never touched by a sync:** the sync writes, moves and deletes only its rows' files. A second course of the module moves the
  first one's rows into its subfolder one by one; a folder ILIAS renames moves as a whole, with what the student put into it;
  signing out leaves them and the folders holding them. When the module's folder gets a new name (the catalog's title
  changed), what is left in the old one follows once no course is in it (`moveLeftovers`; a taken name gets a free one).
  Pinned by `ownFiles.test.ts` and `studentFiles.test.ts`.
- Own files aren't in the search and have no "neu", and the selection for Teilen holds ILIAS's files only.

## Where the files live
The student's folder is the app's Documents folder on the device ("Auf meinem iPad") or its folder in iCloud Drive ("iCloud Drive
› Studium Autopilot", on iPhone, iPad and Mac), chosen at setup and changeable in Einstellungen (`services/documentStorage.ts`,
device value `documentStorage`). The sync is the same in both; only the folder `Documents/…` points at changes.
- **Switching** moves everything in the folder, the student's own files and edited downloads too, in the foreground before the
  next refresh; the sync and taps wait until it is done. Nothing downloads from ILIAS again. A file at the target with the same
  bytes merges; different bytes move next to it as "<name> (2)". Files evicted from iCloud Drive download from iCloud first;
  after the first one that doesn't arrive within 60 s, the walk only starts the others, and the move goes on at the next
  foreground. A file iCloud can't hand over stays where it was, and the sync downloads it again in the new folder.
- **iCloud Drive off** (nobody signed in, or Drive off for the app): its files aren't reachable. The device's folder takes over,
  and what the sync had downloaded downloads again there, as after a restore. When iCloud Drive is back, the files move into
  it, and identical ones merge.
- **iCloud storage full:** files stay in the folder on the device and upload once there is room; the app says so.
- **Another iCloud account:** what isn't in its folder downloads again.
- **Evicted files:** iOS may evict a file in iCloud Drive to save space. It still exists for the sync; its size, time and hash
  download it first (up to 60 s, else that step fails and runs again later). QuickLook, the share sheet and PDF page texts wait
  for it too.
- **A copy on the student's own server** (docs/mirror.md): with their consent the app copies the downloaded files, as they are
  on disk, to a WebDAV server they own; it reads the files and never changes them.
- **The sync files** between the student's devices (docs/sync.md) are in the same iCloud container, under `Sync/`, outside
  `Documents/`: never listed, moved or deleted with the documents, and not shown in the Files app.
- **Several devices** in one iCloud folder each keep their own database and sync on their own, without second copies: a download
  that finds its bytes at the target (another device was first) takes the file over, and so do a new version and a rename that
  another device applied first. Before moving or merging, the app waits up to 30 s for iCloud to list the folder. Limits: each
  device downloads every file from ILIAS once (only the hash tells it the file is the same), and two devices writing the same
  new file within seconds can leave iCloud a conflict version with the same bytes.
- **Native** (`modules/document-files`): every change in the student's folder is coordinated with the other apps working on it
  (`NSFileCoordinator`); a replaced file is swapped in one step (`replaceItemAt`), never deleted first; moves into or out of
  iCloud Drive go through `setUbiquitous`.

### Android
The student's folder is one they pick in the system's picker at setup ("Ordner wählen"), through the Storage Access Framework
(`modules/document-files/android`, `native/documentFiles.android.ts`). The picker opens on `Documents › Studium Autopilot`, which
the app makes first, so one tap confirms it, as the Windows app's folder is `Dokumente › Studium Autopilot`. The sync and its
rules are the same as on iOS: the exact ILIAS tree, a file another app changed is kept and the new version goes next to it as
"(neue Fassung)".
- **Only a folder on the device or an SD card** (Android's own file-system provider). A cloud provider's folder is refused with a
  sentence: hashing, reading and page text would become network reads, and opening in place would depend on the provider. The
  mirror covers copies off the device. No iCloud Drive and no switch: `Device/…` is the same folder.
- **Other apps** open the files in place there, and uninstalling the app leaves them. The app keeps the folder's grant across
  restarts. Signing in, the demo's too, waits for a folder: without one, documents would have no place other apps reach.
- **After a reinstall** the files and the folder are still there, but the grant isn't. The setup's step shows that, and the
  picker opens on the same folder. Downloads that find their own bytes at their path take the file over, as a download does that
  another device put in place: no second copy.
- **No backup exclusion:** the picked folder is shared storage and never part of the app's backup. After a restore the database
  comes back without the folder's grant: the files' restore check waits for the folder to be picked again and runs before the
  first document sync with it, so a container that can't see its files never takes them for deleted ones (docs/sync.md › A
  database in another container).
- **No atomic replace:** the provider never replaces, and gives a taken name a new one. So a download grows under a hidden name
  next to its target (`.<name>.<12 hex>.moving`) and is renamed in; a file it replaces is renamed to a hidden name first and
  deleted once the new one has the name. A run killed in between leaves the student's file under a hidden name: before the first
  operation in the folder at every start (and after each pick) the app sweeps the folder, putting such files back and deleting
  half copies, so the launch's checks and the first sync never take the file for deleted.
- **Opening and sharing** hand another app the file's own content URI in the picked folder, never a copy, with the intent's own
  grant (`Handing.kt`). A tap opens it (`ACTION_VIEW`) in the app the student picks or set for its type, with read and write: an
  app that annotates saves into the same file, as QuickLook's markup does on iOS, and the sync keeps a file another app changed
  (its new version goes next to it). Teilen puts every chosen document into one share sheet (`ACTION_SEND_MULTIPLE`, one document
  as `ACTION_SEND`), read only. Where no app on the device opens the type, or the file has no type the device knows, the
  student is told so: the apps that take bare bytes import their own formats (Google Wallet's pass import took a note so), and
  no share sheet stands in, as it would list apps that can't open it either. Rejected: expo-file-system's preview, which grants
  with `grantUriPermission`, so every app that can show the type keeps reading the file until the device restarts.
- **Adding** ("Datei hinzufügen") opens the system's document picker; its copy in the app's cache goes into the module's folder
  as a download does (under a hidden name, renamed in, the copy deleted), with the clash rule above.
- **Calls run side by side** on the IO pool, not on Expo's one queue for all modules (a 50 MB copy or a hash there held up every
  other module). So each hidden name is claimed before the provider call that makes it, and a sweep skips claimed names.
