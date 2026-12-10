# Sync between the student's devices

A student who uses the app on several devices (iPhone, iPad, Mac, the Windows app) sees the same study data on each: Deine
Angaben, modules and grades, own dates and to-dos, followed groups, the study plan, decks, notes and every rating. The devices
exchange it through files, by two ways each device turns on for itself. Through the student's own iCloud, which nobody but
Apple and the student's devices reaches, nothing goes to a server of ours. Through our relay (› The relay's switch,
docs/relay.md) the same files go to our server, but only after the student's consent on that device and sealed end to end,
under a key only the student's devices hold. The connector's upload is the snapshot built from the merged data
(docs/connector.md), never these files.

Not to be confused with the document sync (docs/documents.md), which mirrors ILIAS's files into the student's folder.

## What syncs
- Every row of `user_row` (docs/app-data.md › Tables), whatever its kind. Kinds and fields an older app doesn't know pass
  through it unchanged (the value travels as its JSON text).
- Document acknowledgments: `seenAt` and `seenSha` of `document_state`, so a file opened on the iPad no longer shows as "neu"
  on the iPhone (`newVersion` is each device's own finding and stays local).
- The learning log (`learning_event`), from which each device computes its card states and review rows again.
- Never: `device_value` (appearance, document storage, refresh state, the connector's state, the switches themselves), the
  Keychain (Uni-Login, feed links, connector link, the relay's keys), reference and crawl tables (central data, ILIAS listings,
  files), the caches `card_state` and `review_log`, mail, cookies, the search index and the downloaded documents. Every device
  logs in to the university and refreshes on its own; the mirror (docs/mirror.md) is what copies documents off the device.

## Files
In the app's iCloud container, outside `Documents/`: `Sync/<device id>/` per device. `Documents/` is what the student sees as
"iCloud Drive › Studium Autopilot"; the sync files are not in it, so the Files app doesn't show them and the documents' code never
lists, moves or deletes them. Each device writes its own folder, and copies of other folders' months whose events it holds
where a backend lacks them (› Carrying); two devices with one id write one folder (› One id on two devices).
- **`state.json`:** every synced row this device knows, its own and the ones it merged, each with its stamp
  (`core/sync/stateFile.ts`). Rewritten whole, in one coordinated atomic step, only when its hash changed. Through iCloud that
  is after every merge that changed it. Through a backend whose writes count against the student's plan (the relay,
  `SyncBackend.skipEchoWrites`) not when only a merge changed it: when every row it would hold is one it held while that
  backend's files carried its state, or one this sync read from the file that answers for that row, those files carry them
  (`coveredState`, `services/sync/covered.ts`), and the device writes it with its next change of its own. The rest of this item
  is about that backend only. The file that answers for a row is the state file of the device the row names, once this device
  has read it; for a device whose state file it hasn't read (none on that backend: bridged from the other one, or its folder
  lost; or one not read yet), every device's state file, until it reads that device's own. A row read only from a third device's
  file is written: the file of the device it names may never have held that version (a profile merged field by field names the
  device of its latest field, an acknowledgment a successor took over names the device that acknowledged the predecessor, a
  bridged row's device may keep an older file there) or may have gone back already. No other device's file answers for a row
  that names this device. That rests on the files it read still holding what they held. A device's file only grows, since it
  writes every row it holds; where one doesn't, this device writes its own whole, at that sync or, when its own file didn't come
  in this one, at the next:
  - another device's state file it read that a complete listing no longer has (a folder lost);
  - a state file it reads that lacks a row this device holds that the file answers for, or holds it in a version that doesn't
    win: two devices with one id of whose writes the cloud kept the older (› One id on two devices), an acknowledgment that
    left with its document, a file this app can't read (damaged, or a newer app's format);
  - another device's state file read while this device held another state than the covered one (a change of its own not yet
    written): that file wasn't checked against the covered state;
  - an update that reads every file anew (below), which can't tell a folder lost before it.

  So each row a device holds is in its own file or, on that backend, in a file that answers for it, as the device last read
  that file, and the device writes its own whole once it reads such a file without it. Every device's state files together hold
  every row a new device needs; the learning events stay in each device's month files, which a new device reads too.
- **`learning-YYYY-MM.jsonl`:** one device's learning events of one Berlin month (`core/sync/eventFile.ts`), written by that
  device alone. Append-only in content: a month's file is rewritten when its number of events changed; an own one that this sync
  read whole holding every own event of its month isn't.
- **`carried-YYYY-MM.jsonl`:** another device's copy of the folder's month (› Carrying, `services/sync/copyFile.ts`), in the same
  format, read as the folder's events as its own file is. Only carriers write it. Where writes count (the relay), a copy this
  sync read whole holding every own event of a month stands in for the own file the listing lacks (a carrier brought this
  device's history there first), so the device writes that month with its next rating of it, or once it reads the copy back
  without one of its events. On iCloud a copy never stands in: a device in use always writes its own file there.
- A file of another device is untrusted input: a row or event that isn't one is skipped, never guessed at. A file read in part
  (a row or line skipped: damaged, or of a kind only a newer app knows) is read again at every sync, so the update that reads the
  rest takes it in, though a month past never changes (`readMarks.test.ts`). An update that reads the files differently from
  the app before it (takes in what that one dropped while reading the rest, or fixes how it read) raises core `SYNC_FORMAT`; the
  marks of another format are dropped, so every file is read again once. An unreadable file counts as read: its device
  writes it again, a state file with its next change, a month file once it reads it back without its events. Bytes on the relay
  that will never open are read so too, and a device that finds its own state file in such bytes writes it whole at once: they
  hold none of its rows. Bytes cut on the way or opened while the platform failed are not: they are read again (› Backend › The
  relay). A file with a
  higher format number `v`, or on the relay in an envelope whose first byte this app doesn't know, was written by a newer app in
  a format this one can't read: it stays unread until this app is updated, and Einstellungen says so. A format that older apps
  can still read keeps `v` 1 and only adds; one they can't read raises it. A file name this app doesn't know is a newer app's and is left alone.

### Carrying (`services/sync/carry.ts`)
Ratings cross between iCloud and the relay, and outlive the device that made them, because devices carry each other's months:
on each backend it syncs, a device keeps every other folder it holds events of complete. It never writes another device's own
month file: it writes its copy beside it, `carried-YYYY-MM.jsonl` (› Files). For a folder F and a month m, H is what it holds
with `source = F` in m (the folder whose file brought each event), o is F's own file there and c the copy. Nothing is written
where the backend holds all of H: o or c read whole holding it, the two such reads together (which leave c's entry with H's size, so a growth of H writes c by rule 2), or o or c still at the version a
whole read found holding all of H (`SyncValues.carried`; a missing version never matches, as iCloud gives for a write or an
evicted file). Otherwise c is written
1. when this sync read c whole and c lacks some of H: c's events and H; on an id both hold, c's line is kept;
2. when c is still at the version of a whole read that found fewer of H than H holds now (it held all of H then, alone or with o read whole beside it, and H grew
   since, or it lacked some and a guard held the write back): H, which holds everything c held then;
3. never otherwise: not after a read of o or c that didn't come (pending, refused, cut at the sync's time), nor one in part, of a
   newer app's format or unreadable, since a copy built from what this app could read would lack the lines it couldn't;
4. when a complete listing lacks both o and c, on either backend (lost, a new space after "Alle Geräte trennen", the student
   deleted the app's iCloud data, or a listing behind): H.

With no c listed, a c goes beside o where o is known to lack some of H: o read whole in this sync, or still at the version of an
entry H outgrew: H. An o listed with nothing known of it gets none. An entry that can't say its file held nothing beyond H
(`licensed` false), or that the read was whole (seeded, below), licenses no write: its file is read once first.

**Whole** is a text in a format this app knows whose every line decoded to the event it says, compared by key and value: a line
skipped, a field this app doesn't know (dropped by the decoder), a clamped value or an added default makes the read part (core
`decodeEventFile`'s `altered`). Such a read keeps its read mark as before; only carrying sees it: a folder and month whose own
file or copy read so on any backend (`notWhole`, kept per backend and read together) is carried to no backend until a read of
that file there is whole. Rules 2 and 4 write H from the log, which holds each event as its first file had it: an update that
adds a field under `v` 1 takes that field into the rows already in the log during its `SYNC_FORMAT` re-read (by id, not `INSERT
OR IGNORE`) before it carries. A damaged file whose device is gone thus stays incomplete (› Limits).
- **Why a copy has its own name:** only F writes F's own files (two devices with one id both are F: › One id on two devices), so
  whether a file is its device's own or a carrier's copy is a fact of its path, which needs no word from F and no belief about
  the backends it writes. No listing a carrier sees, behind, partial, at an older version or after its read marks went, makes it
  write over an own file; a device that left the relay (its switch off, or Entfernen), or one on both whose relay writes waited,
  keeps its own iCloud file whatever a carrier read of it on the relay. A listing behind costs at most a copy beside a month it
  hid, which then covers it. A copy holds only events an own file of F held (a carrier writes what it holds and what a copy it
  read held), so a copy written from less than another one held loses an event from that backend only where F's own files there
  no longer hold it and every carrier holding it is gone before it reads the copy back (› Limits). That is why rule 4 runs on
  every complete listing, iCloud's too, with no check of where F writes: a folder whose files went comes back as copies.
- **Rejected:** what the relay's `state.json` says of its device (that it wrote the relay once, not that it doesn't write
  iCloud: a device that left the relay or whose relay writes waited has one there, and a carrier took its own iCloud file for a
  copy); a field in each device's state file naming the backends it writes, or a state file saying the device left (a device
  that leaves often can't write it: S gone with its switch, Entfernen's 401, offline, sold; one that later joins iCloud can't
  reach the stale one on the relay; waited writes write nothing); deleting a device's relay files when it leaves (breaks "a
  removed device's files stay", and carriers upload its history again at 4 to 8 a day); a mark inside the copy (a lack has no
  bytes to read); a copy per carrier (closes the gap in › Limits too, but multiplies the files by the carriers on both, per
  backend, against the relay's 400 files and PUTs, and a retired carrier's copies never merge); an hour's wait before rule 4 on
  iCloud's listing, which has no number (every new month of a relay-only device would reach iCloud's devices an hour late, for a
  gap that touches copies alone); rule 4 only for a file this device listed before (a restored database remembers its marks).
- **Guards:** carrying runs after this device's own files went; nothing while the relay's space has one device (the lone 1 MB
  stays the device's own); a folder whose device lists its `state.json` on that backend gets no write before that device had
  1 h, for a lack and a growth alike: a device on both writes the relay up to 15 minutes after iCloud (› Backend), so a second
  device on both would otherwise copy its current month at every rating session. Where writes count (the relay) at most 8
  carried files a Berlin day, a folder's current month at most once an hour and the current months at most 4 of the 8, so a
  backfill gets at least 4 a day; a refusal ends carrying for the sync as for own files. A device writes only events it holds.
  A lack a guard holds back is kept until the write goes out: the whole read that found it leaves an entry with how many of H
  its file held, which H outgrew, so rule 2 or the copy beside o writes once the guard allows. Its file isn't read again (its
  read mark is at its version), and a file whose device is gone never changes again: a lack known only from that read would be
  lost for good, and the gone device's latest rating would never reach the other backend's devices.
- **Another account or space:** what a device learnt of the other folders' files there goes with its read marks, so nothing of
  the old files licenses a write of the new ones. **The update to carrying** seeds `carried` from the read marks of own files
  (no app marks a copy's name before it reads copies), which can't tell a whole read from an unreadable one: a seeded entry
  never licenses a write; a growth past it reads the file once first.
- **Older apps** (every sync build before the copy) skip a `carried-` name before they read, mark or count it, so they show no
  problem and finish a complete sync: they receive carried ratings once updated, and nothing they write of their own shrinks a
  copy. Those before carrying write no other device's folder. A build that carries under own names, before the copy, writes
  other folders' `learning-` files in iCloud: the one whose rule 4 there asks for a relay read only by rules 1 and 2 after a whole
  read, since it runs without the relay; the earlier one, whose rule 4 writes on any complete iCloud listing, would write over a
  device's own file behind a listing that lags, so no update is cut from a `main` that has it. This app takes such a file as its
  device's own: read, never written over by a carrier. **The release rule this rests on:** no build that wires the relay ships
  without the copy, so no device on the relay writes another device's own file.
- **Why not a bridge file:** the copy is a bridge file per folder rather than per bridging device: one path per folder and month
  that every carrier merges into (two carriers of one path converge as two devices with one id do; the loser rewrites the
  union), lost folders re-form by the same rule, and each backend holds at most two files per folder and month. It is a new file
  kind, which older apps skip until they are updated: that is the price of telling a device's own file from a carrier's.

## Merge
- **Rows** (`core/sync/rows.ts`): per row (kind and key) the value that counts from later wins (`user_row.effective_at`,
  docs/app-data.md), then the higher stamp `t`; equal stamps go to the higher device id, then a tombstone, then the larger value
  text, so every device that has read the same files holds the same rows, in any order and however often it merged them
  (commutative, associative, idempotent: `rows.test.ts`). The student's writes count from their stamp, so between them the later
  edit wins. An AI assistant's Lernplan change counts from when it was sent and travels as the assistant's (`origin`), so it
  gives way to the student's edit made after that on any device, as it does on the device that applied it (docs/learning.md ›
  Changes from an AI assistant); that device's clock first passes the change's `sent`, so a later edit there counts from after
  it too. A deletion is a tombstone row, counts from its stamp and wins over older edits; an edit after it brings the row back.
  A row is the unit: two devices editing different fields of one row offline keep one edit whole (for the Lernplan settings,
  whose time is the share's, the one whose share counts from later).
- **The profile merges field by field** (`core/sync/fields.ts`, `data/profileRow.ts`): its one row holds the fields where they
  always were (older bundles read them unchanged) and next to them each field's stamp; a field stamped without a value was
  cleared then. Per field the later stamp wins (the device id breaking a tie), so an edit of the Zielnote on one device and of
  the Vorname on another both stand, and a first start's answer gives way to each field another device holds without touching
  the others. A write names only the fields it changes and is merged into the stored row inside its transaction, never a whole
  profile built from memory; programme and track are always written together, so a merge never pairs one device's programme
  with another's track. A row in the whole-row form (an older bundle's write, an older state file) means what it meant: each of
  its fields written at its stamp, every other field cleared then, and that clearing survives a merge with the field form. Both
  forms merge into one, commutative, associative and idempotent (`fields.test.ts`), and a field only a newer app writes passes
  through with its own stamp.
- **One clock** (`data/stamp.ts`): rows, learning events and acknowledgments are stamped from one hybrid logical clock per
  device (`core/time/hybridClock.ts`), which takes in every stamp it merges; another device's time counts at most 10 minutes
  ahead. So a write after a merge wins over what was merged, also on a device whose clock is up to 10 minutes behind.
- **Learning events** (`services/sync/syncLearning.ts`, docs/learning.md › App integration): events the log doesn't hold yet are
  stored with the device whose file brought them, the cards they touch are replayed (an undo's card through its target) and
  their cached states and review rows overwritten; the clock takes in their times like the rows' stamps, and an open learning
  session plans again. When the merged
  `learningOptions` schedule events already applied here differently (another device changed an option before events this one
  had), every card is replayed.
- **Acknowledgments** travel as rows of kind `documentSeen` (key: the document id), stamped when this device's `seenAt` or
  `seenSha` changes. A device writes only those of documents it lists; one it doesn't list yet keeps the newer acknowledgment for
  its first listing. The document store takes another device's acknowledgment only where it wins over the one it holds, listed
  or not, and clears this device's `newVersion` only when its own file is that version. A write that carries the acknowledgment
  it read (a download setting `newVersion`, a successor taking over its predecessor's row) keeps the one held now with its
  stamp, so an acknowledgment made meanwhile stays; a successor keeps one another device made of it if that is newer. One made
  before migration V9 (before sync) takes stamp 1, below every real one, since its row's time may be a later download's: it
  passes to a device that has none and gives way to every acknowledgment made since.
- One merge is one transaction (`mergeWrite`): rows, events, the reloaded study and learning data, and the clock taking in their
  stamps before it commits. An action that writes meanwhile is never overwritten by what was read before it.
- **A local write** (`services/rowWrite.ts`) is one transaction too, which takes its stamp inside it and reads what the new value
  builds on (the module's other fields, the to-do's place, the deck's notes, today's record, the options) from the rows as
  stored, never from the copy in memory; what it needs besides them (the clock, the random source, the central chapter lists)
  is read before the call. The database runs transactions one after another, so a merge commits before such a write or after
  it: a write the student made while a merge ran keeps the fields that merge brought and is stamped after them, so every device
  keeps it (within the clock's 10 minutes, above). What enforces this, and what only review does: AGENTS.md's rules table.
- A write asks for a sync only when it changed something. A row it would leave as it is (the same value, writer and time it
  counts from: housekeeping such as moving old ticks at launch) keeps its stamp; the student's own write counts from its new
  stamp, so it is always written. No write stores a version that loses to the one held (`compareRows`), which the other devices
  would keep while this one showed its own: the student's edit counts from just after a held version that counts from later
  (› Limits), and housekeeping (a tick moved or carried to another list) and an assistant's change that would lose leave the
  row as it is (`localWrite.test.ts`); the change's line and its Rückgängig then hold only what it wrote
  (`assistantChanges.test.ts`).

## When (`state/syncWork.ts`, `state/syncWorks.ts`)
- At launch and each time the app comes to the foreground, whatever the device's clock says; 3 s after a synced write (later
  writes move it, so a few ticks give one write); right away when the app goes to the background with such a write waiting; in
  the background task, after its refresh; 1 s after another device changed a file while the app runs (this device's own uploads
  don't count; a later change moves the wait). That is iCloud's timing (`ICLOUD_TIMING`); a backend whose writes cost
  (› Backend) has its own. A minimum time between foreground syncs counts from the last one by the device's clock; a clock set
  back since (by the student, or iOS correcting one that ran ahead) makes the next one due.
- One sync at a time, across backends too (one lock); asked for while one runs, it runs once more after it. So a sync through
  one backend waits for another's: every backend call must end within a bounded time (› Backend), or one hung request would
  hold the other backend's syncs back with it. A sync reads only
  files whose version changed since it last read them, then writes this device's files if what they hold changed. Every step
  can run again: a sync killed on the way reads the same files at the next one.
- Where the backend answers a write with the file's new version, the device marks its own file read at it and never downloads
  it back; iCloud doesn't, so there each own file is read back once at the next sync. Where the backend numbers its listings,
  the device asks with the number of the listing it holds and, told nothing changed, takes that listing; it keeps its own
  writes in it only while each write's number is one above the one before (it was the only change), otherwise the next listing
  is a full one, so another device's file written meanwhile is read.
- A listed file whose bytes don't arrive from iCloud within 20 s, or that is gone when read, is read at the next sync. After one
  such read the sync waits for no other file: a file that is here is read, one that isn't starts its download for the next
  sync, so offline each evicted file doesn't hold this device's own uploads back by another 20 s. In the background task no
  read ends later than 30 s after the task began (the refresh before it may have used most of iOS's time), and none starts
  after that: what is left is read at the next sync, like a file that didn't arrive. A sync through the relay ends its reads so
  45 s after it began (`RELAY_TIMING`), so a relay that answers each read just inside its 20 s holds the one lock with its
  listing and reads for 45 s at most, not for every file's 20 s; the uploads after them keep their own limits (› Backend). After
  a read that didn't come it reads on within those 45 s (no file is ever here), so a file that never comes in time doesn't keep
  the files after it from being read. Its reads take the files that may hold news first (not read yet, or changed since) and
  those read again at every sync (read in part) after them, each in the listing's order, so slow reads of the latter can't keep
  a changed file from being read for good
  (`SyncBackend.newsFirst`). A file in a newer app's format, read at every sync too, keeps no mark and is read among the first.
  iCloud's reads have no such end outside the background task, and go in the listing's order.
- An own file is replaced only when the sync's listing shows it, so this device has read the version it replaces (in that
  sync or an earlier one), or when a complete listing (iCloud's own, not the folder's after 15 s) shows it doesn't exist: until
  then it may hold what the database doesn't, and the change waits for the next sync. What this device remembers writing
  doesn't count: a database restored from a backup remembers only what it wrote before the backup.
- Another iCloud account's files are other files: all are read and written again. The old account's marks (what was read,
  what this device wrote) are dropped and stored so before the first read, so a sync cut short keeps none of them: one left
  would make the next sync take this device's own state file in the new account for another device's and take a new id.
- A sync counts as complete (`lastSyncAt`) only when the listing was complete, every file in it was read and every own file
  that had to be written was.

## First start, demo, signing out
- A fresh install waits up to 10 s for a first sync before it shows anything. When the merged profile is `onboarded`, the first
  start is skipped and the app opens on Heute with the student's data; a first refresh follows. Without data in iCloud, or when
  it takes longer, the first start shows as usual and a later sync merges.
- What the first start answers (Studiengang, Vorname, Zielnote, then the finished start) is provisional, field by field
  (`Stamper.provisional`): stamped below every real stamp, so each field another device holds wins over it on every device and
  none of the student's fields there is lost; this device then shows those fields. That the answer is the first start's is the
  screen's word, not a guess from what the app holds when the write runs, so a merge landing in between can't make it an edit.
- Of two first starts that didn't see each other, each field goes to the higher provisional stamp. A device's first answer is
  stamped one lower for every whole second later (by its clock) it was given (`provisionalBase`), each later answer of that first
  start one above its answer before (`provisionalHeld`). So first start A keeps a field over first start B when s > b − a, with
  s the whole seconds B's first answer came after A's (by the two clocks) and a, b the answers each gave before the one that
  set the field; at s = b − a the higher device id keeps it. A first start gives a handful of answers, so the one that began
  earlier wins unless the two began within seconds of each other, and a profile in iCloud first stays when a second device's
  first sync is late.
- An edit (Einstellungen, `updateProfile`) stamps only the fields it changes for real; the other answers stay provisional. An
  answer stays provisional until the student edits that field; nothing else gives it a real stamp. So a first start on
  another device whose first sync came too late gives way to it (it began later), and the student's edit on any device beats
  it, however long after and however offline. A provisional field is a field like any other wherever the profile is read (the
  first start's check, `onboarded`, the assistant's snapshot): only the merge looks at its stamp.
- A first start done stays done: `onboarded: true` wins over every other version of that field whatever the stamps (core
  `sync/fields.ts`, also between two whole rows of an older app), so no version written before it sends a device back to the
  first start. Nothing sets it back to false on purpose: leaving the demo empties the database, "Abmelden" leaves the profile.
- A first start begun on a bundle without sync (before the update, or one that over-the-air updates rolled back to) wrote the
  whole profile at a real stamp with `onboarded` false. At each launch such a row of this device takes a provisional stamp (1,
  below every first start: `settleOlderFirstStart`), so the answers the first start gives after it replace it. Those answers
  start at `provisionalBase`, as a fresh first start's do, so the rule above for two first starts holds for this one too.
- Demo mode never syncs: nothing is read into the demo's invented data and nothing of it is written. Leaving the demo empties the
  database (docs/app-data.md › Signing out, leaving the demo, a new install) under a new device id (› A database in another
  container) and syncs, which brings the student's data back from iCloud. The switch stays as the
  student set it: switched off before the demo, nothing is read after it either; the marks go with the database, so the next
  sync reads every file again.
- Neither "Abmelden" nor leaving the demo deletes anything in iCloud.
- A database restored from a backup (onto a new iPhone, or the same one) takes a new device id at launch (› A database in another
  container). Where one keeps its id (a device kind without the marker, a container that brought the marker along), what keeps
  its data and the old device's apart is One id on two devices: its own folder holds what the old device wrote since the backup,
  which it reads and takes in like any other device's, and never writes over a file a listing shows before it has read it (›
  When; `restore.test.ts`).

## A database in another container (`services/sync/deviceId.ts`, `adoptContainer` in `services/documents.ts`)
On iOS a database that came into a container without the device marker (`native/documentFiles.ts`: a file excluded from backup,
missing after a backup restored on this or another iPhone, perhaps after a transfer) takes a new device id at launch, before its
first sync, unless the database was made in this launch. Leaving the demo, which empties the database, takes a new id too.
Under the new id the device writes its own folder anew, with every row and event it holds (the old id's among them); the old
folder is another device's from then on: read once listed, its rows and events taken in, never written as this device's own;
carriers write only their copies beside it (› Carrying), also where the old install's last relay write waited and this
database's first iCloud listing is behind that folder (`formerFolder.test.ts`). It is the step a sync takes when it finds
another device writing its folder (› One id on two devices), taken before there is anything to find.
- **Why:** the old install may have written its folder after the backup (a rating, a month file the backup never knew), and
  iCloud's first listing in a fresh container can say it is complete before those files came (› Backend › iCloud). A complete
  listing's lack licenses writing an own file (› When), so the restored database wrote over them with what it held, and ratings
  made after the backup were lost wherever no other device had read them (`ownLag.test.ts`). An emptied database keeps nothing
  of its folder, so after an iCloud sign-out and sign-in, a listing behind lost every rating only its folder held
  (`emptied.test.ts`). Under a new id the database holds everything its folder can hold: this install wrote the folder, and a
  carrier writes there only this device's own events. A listing behind, after an iCloud sign-out and sign-in, then makes the
  device write a file again with all of it, as it does after a real loss (the student deleted the app's data in iCloud).
- **Rejected:** a lack written over only for own files the database knows (it never heard of a month the old install began after
  the backup); a lack trusted only once the listing shows the own `state.json` (a listing can show it and lack a month); a lack
  written only once it lasted an hour (a listing behind for longer still writes); the Keychain as the install's fact (an item
  kept to this device comes back with a backup of the same iPhone, the marker doesn't).
- **Once per container:** `unmarkedId` holds the id the database was made with or took in a container whose marker isn't written
  yet, and goes once the marker is. A launch cut short before the marker, or a marker that can't be written (Application
  Support full or broken), takes no second id at the next launch, also after a sync's rename or leaving the demo, which carry it
  to the new id (`deviceId.test.ts`). What stays: a backup made while the marker couldn't be written and restored elsewhere keeps
  the id; then One id on two devices holds as before.
- **Its cost:** the restored device writes its history anew under the new id, on the relay as on iCloud, so the relay holds it
  twice; three heavy years with the iPhone restored stay inside the relay's caps (`matrix/heavyRestore.test.ts`). A lone space
  near its 1 MB can't take a restored device's new folder until a second device joins or the janitor removes the space: the relay
  answers `full` and the new folder waits on the device; nothing is lost.
- **Android** has the marker too: a file in the app's `no_backup` folder (the module's `DeviceMarker.kt`), which neither Google's
  backup nor a device transfer carries, while the database comes back with both (docs/app-data.md › Android's backup). The
  marker file alone decides, so a restored database takes its new id at its first launch, before the student picks the
  documents' folder again (its grant isn't restored). Only the files' check (`recoverAfterRestore`) and the marker wait for the
  folder (`DeviceMarker.folder`): until the first document sync with it, which runs that check first, or the next launch
  with it. A file the restore didn't bring into the folder then downloads again, never counts as deleted by the student
  (`appStore.restoreFolder.test.ts`). The same check runs before the first document sync after the student picks another folder,
  whose missing files download again too. Two phones restored from one backup take two new ids (`matrix/situations.test.ts`).
- **The Windows app has no marker** and keeps its id. It syncs through the relay only, whose listings are exact (› Backend), so
  a lack there is never behind; a copied database's own folder is read before it is written, and a foreign `state.json` renames
  it (› One id on two devices). The web harness has no marker either, and its iCloud stand-in (`saSync`, › Backend › In memory)
  lives and ends with the page: no database comes back to it from a backup.
- **On a device:** whether a transfer (Quick Start) brings the marker along is unverified: if it does, the two iPhones keep one
  id until a sync renames one.

## One id on two devices
A transfer from iPhone to iPhone (Quick Start, https://support.apple.com/en-us/HT210216) carries the app's container with its
database: "The bulk of your container is transferred […] It doesn't including disposable things, like temporary and cache files"
(Apple DTS, https://developer.apple.com/forums/thread/778806, April 2025); a backup restored onto another iPhone brings the
database too. A container without the device marker gives its database a new id at launch (› A database in another container);
where the marker came along, or a kind has none, two devices may come to have one device id and one database. Their data stays
apart without anything at launch telling them apart:
- **Learning events:** an event's id carries a tag the device drew for it from its random source (core `eventId`), not only the
  next number of the log, so the two iPhones never give two ratings one id. Each device reads its own folder like any other and
  takes in the events of its files, so both iPhones hold the union of both logs; one that reads back an own month file lacking
  one of its own events (the other iPhone wrote over it) writes it again. Every device ends with every rating once, whichever
  version of a file iCloud keeps, and an undo takes back the one rating it names (`runSync.sharedId.test.ts`). After each write
  of an own file the other versions iCloud keeps of it (conflicts) go (`SyncFolder.swift`): nothing reads them, and every event
  in one is in a database that writes it again.
- **In a sync**: this device's own `state.json` at a hash it neither wrote nor began to write means another device writes this
  folder. This device then takes a new id and writes nothing more in that sync; from the next one it writes its own folder
  anew under the new id through every backend it uses (each one's marks of what it wrote go), with every row and event it holds (the old id's among them, which the other devices take once). A device that carries the renamed one holds its old
  events under the old folder: in the rename's month it may write the new folder's copy without them and another rewrite the
  union, at most the day's carries; a carrier that reads the new folder's rewritten old months carries them too, so the relay may hold the
  renamed device's history twice, as iCloud does (`matrix/carry.test.ts`). Rows
  need it: of two versions of one state file, iCloud keeps one, and a row only the other held would never be written again by
  a device whose rows didn't change.

## Switch (Einstellungen › Unterlagen und Daten)
"Auf allen deinen Geräten" under "Deine Daten", on by default, per device (device value `sync`). Its second line says when the
last complete sync was or, in `warn`, a problem instead: iCloud Drive off or nobody signed in (changes wait on this device),
iCloud storage full (they upload once there is room), or another device has a newer version of the app whose files this one
can't read. Off stops reading and writing and deletes
nothing in iCloud. In demo mode the row is greyed. A binary without the iCloud functions (before runtime 6) shows no row and
never syncs.

## The relay's switch (Einstellungen › Unterlagen und Daten, `/abgleich`)
"Über unseren Server abgleichen" under "Deine Daten", below iCloud's row, off until the student sets it up, per device (device
value `relay`). The steps are `services/relay/setup.ts` and `devices.ts`, which keep the device values, over the keeper with the
space's secrets (`services/relay/keeper.ts`, in the Windows main process on a PC: docs/desktop.md › Sync relay) and the client
steps of `packages/relay` (docs/relay.md › A device's steps); the words are `screens/settings/relayText.ts`.
- **Nothing goes to the relay before the consent** on that device: the sheet `/abgleich` shows all of it (`RELAY_CONSENT_PARTS`)
  before **Zustimmen und einrichten** and **Zustimmen und verbinden**, and only those buttons start the first request. The
  version agreed to is kept in the device value (`relay.consent`, `RELAY_CONSENT_VERSION`); raise it with a part a student who
  agreed before must be told of. **Never in demo mode:** the row is greyed and every step answers without a request.
- **Einrichten** only where the device can prove itself (App Attest: iPhone and iPad); everywhere else (the Windows app too) the
  student joins with a code from a device that is set up, and the consent is worded for a device that joins
  (`relayConsentParts("joins")`: the key comes with the code). The space's key S is drawn on the device
  that sets it up. A device without a finished first start (the Windows app's welcome) waits up to 10 s for the first sync after
  it joined, as a fresh install waits at launch.
- **Gerät hinzufügen** shows a code valid 10 minutes, once; **Neuer Code** replaces it. While it is up, the sheet asks for the
  device list with `If-None-Match` every 3 s in the first minute, then every 15 s, and stops at the first join or the code's end
  (at most 56 requests, each a 304 reading 2 rows). Each side then names the other ("Neues Gerät: iPad", "Verbunden mit:
  iPhone"), so an unexpected device can be removed right there. Labels come from the device type, never typed.
- **Deine Geräte:** each device with its label and **Entfernen** (it can't sync any more, but keeps S); **Alle Geräte trennen und
  neu verbinden** deletes the space on the server and sets up a new one with a new S here, so a removed device can read nothing
  new; **Vom Server löschen** deletes the space and turns the relay off here. Both need the server; offline they change nothing.
- **The switch off** leaves the space: this device's credential is deleted on the server, the last device's with everything. S
  goes from the Keychain at once; offline, the deletion waits in `relay.delete` and goes at the next launch or foreground.
- **Its second line** says when the last complete sync was and how many devices the space has, or in `warn` why it waits:
  offline; uploads paused (`writes-paused`: the device still receives); every request paused (`paused`); the space full
  (`full`; with one device it is the lone space's 1 MB: the rest waits for a second device); this device removed (`removed`);
  the key missing (`no-key`: a restore without the Keychain item). With one device it says when the server deletes the space
  (docs/relay.md › Retention): 24 hours for a space the listing marks `open`, 7 days for any other. The consent, shown before the
  space exists, names both: a device can't know which gate will make it. A space with one device that the server took after those
  24 hours or 7 days answers as a removal; the device tells it apart by itself (the server keeps no record of a deleted
  space): `removed` while its last listing showed it alone reads as that end, with **Neu einrichten**.
- **The rows** (`RelaySettings.tsx`): not set up, one row to the sheet; set up, the switch with that line, then **Gerät
  hinzufügen** (the sheet with a code at once) and **Deine Geräte** (the sheet with the list). Removed, without its key or ended,
  **Neu verbinden** or **Neu einrichten** in their place, which open the consent again. **Alle Geräte trennen und neu verbinden**
  shows only where the device can set up a space.

## Backend (`services/sync/backend.ts`)
The merge and the service know only `SyncBackend`, so another backend changes neither. A backend may say why it can't be used
(`offline`, `removed`, `no-key`, `paused`), which becomes the sync's problem; without a reason (iCloud) the problem is
`unavailable`. A write may be refused (`paused`, `writes-paused`, `full`, `removed`): the change waits on the device and the
problem says so, `writes-paused` apart from `paused` because the device still lists and reads, so it receives; so
may a read (`removed`, `paused`: the file is read at the next sync), so a refusal that comes in the middle of a sync is that
sync's problem, not only the next one's. A write may
answer the file's new version and the listing's number, a listing may carry that number and answer `unchanged` (› When). A
backend whose writes count against the student's plan skips the echo write (`skipEchoWrites`, › Files): the relay; iCloud
doesn't.
Every call must end within a bounded time, answering `unavailable`, `pending` or `failed` when the cloud doesn't, since one
backend's sync waits for the other's (one lock): iCloud's reads wait at most 20 s and its listing 15 s, its writes work on the
device's own container; the relay puts a time limit on each request (› The relay). A device writes its state file first, then
its month files newest first, so where a cloud takes only part (the relay's lone space, its first MB) the latest ratings go up.
- **Two backends on one device:** iCloud (`deps.sync`, device value `sync`) and a second one (`deps.relay`, device value
  `relay`, off until set up, with `deps.relaySetup` for its setup steps), each with its own switch, marks, problem and status,
  under one lock (`state/syncWorks.ts`). Rows
  bridge between them: a row one brought goes up through the other, since that one's files don't carry it. Learning events
  cross as the month files of their folders, which the device on both carries (› Carrying). The second one's timing (`RELAY_TIMING`): it writes a minute after the last synced
  write and at most 15 minutes after the first, syncs at the foreground at most once a minute, and the background task runs it
  first when a write of its waits, otherwise after iCloud. No app build wires a second backend in yet.
- **iCloud** (`native/iCloudSync.ts`, `modules/document-files/ios/SyncFolder.swift`, `SyncWatcher.swift`): the listing also shows
  files whose bytes another device wrote and that aren't here yet (after 15 s without iCloud's listing, what the folder holds),
  but only those whose metadata came: a complete listing can lack another device's file (a fresh install's first gathering), so a
  lack in it licenses at most a carrier's copy, never a write over another device's own file (› Carrying, rule 4; › Limits); a
  read starts the
  download and waits for it, never reading an evicted or outdated copy; writes are coordinated and atomic. The account key is the hash of iCloud's identity token,
  as for the documents.
- **The relay** (`services/relay/relayBackend.ts`, the server: docs/relay.md): each file is sealed on the device under keys from
  the space key S, its name hidden behind a pathId; a listed name that doesn't open, or opens to another pathId, is skipped. A
  body that doesn't open is `unreadable`, read as a file this app can't read (› Files), only where the bytes alone decide it,
  since that mark keeps the file away until it changes, a past month's for good (`services/relay/opening.ts`): a tag that fails on two opens while a file sealed right then under the same key and place
  opens, and every failure after the tag verified (padding, gzip, text: what a holder of S sealed). What the transfer or the
  platform decides is `pending`, read at the next sync: no answer (a body short of its `Content-Length`, a stream that failed,
  over 5 MB), a length no sealing makes (the server stores no other, so the body was cut where no `Content-Length` judged it), a
  tag that failed only once or while the platform opened nothing (expo-crypto passes every error on as one kind, which
  `native/sealing.ts` reads as a failed tag), anything that threw. Left: a body cut, without a `Content-Length`, at exactly a
  length sealing makes counts as `unreadable`, and so does a platform that fails on both opens of a body but not on the small
  probe, or throws inside gunzip or the UTF-8 decoder on both (the package reads that as `gzip` or `text`, with no probe). An
  envelope whose first byte this app doesn't know is a newer app's (`newer`): left unread with `newer-app`, never written over. The
  Keychain holds `relay.space` (space, slot, the device token T and S): T goes only into the `Authorization` header, S into no request, neither into the database,
  the snapshot or a log. HTTP goes only to `https://mcp.studium-autopilot.de/v1/sync/` and the relay's routes
  (`native/relayHttp.ts`): no cookies, no redirect, an answer from another address, past its time, over 5 MB (its body is read no
  further than that) or ending short of its `Content-Length` counts as none. Time limits: a listing 15 s (then `offline`), a
  read what the sync gives it, at most 20 s (none is sent with less than 2 s left; then `pending`), an upload 20 s or longer by
  its size at 100 kB/s, at most 4 minutes, inside the server's 5-minute claim (then `failed`). A listing asks with
  `If-None-Match` and the number it holds; a 304 is `unchanged`. The account is the space's id. The server's refusals
  (one reading for the sync and the setup steps on every device kind: `packages/relay`'s `refusalOf`, kept by
  `services/relay/answers.ts`):
  401 is `removed`, and nothing more goes with that credential; a 503 without a scope (the brake's step 3) or a 429 for the
  device's requests or rows pauses every request (the problem `paused`), a 503 with scope `writes` (step 2) or a 429 for the
  day's uploads pauses uploads only, so the device still lists and reads (the problem `writes-paused`); each until its
  `retry-after`, at most 25 hours (one further ahead, a clock set back, has ended), kept in the Keychain's `relay.standing`
  across launches, so a paused device sends nothing. 507, 413 and `relay_storage_full` are `full`, which `full()` answers from
  the last upload without a request; a 409 (`busy`: another upload of the file runs) leaves the write for the next sync. A relay
  item an earlier install left is never used (that would skip the
  consent): a new install moves it to `relay.delete` without S, and at launch and in the foreground outside demo mode, as often as
  the relay's foreground sync (at most once a minute), its device is deleted on the server (`SyncBackend.cleanUp`), until the
  server answers that it no longer has it (204, 401, or 404 `no_device`; the 404 every path answers while the relay is switched
  off doesn't count). A pause for every request it answers with is obeyed as the sync's is, until its `retry-after` and kept in
  `relay.delete`; nothing goes either while this device's own space is paused.
- **In memory** (`services/sync/memoryCloud.ts`): devices, iCloud off, full and files not yet downloaded, for the tests and the
  web harness (`scripts/web-shot.mjs --sync`); `sequenced`, it answers writes and listings with versions and numbers, with
  reasons and refused writes, as the second backend does.

## Limits
- A row other than the profile is merged whole: two devices that change different fields of one (a module's grade and its
  status) while both are offline keep the later change whole.
- A device whose clock runs more than 10 minutes ahead (set by hand) stamps its edits ahead of the others. The student's edit
  of such a row on another device still wins: where the version held counts from later than the edit's stamp, the edit counts
  from just after it (`putRow`, `deleteRow`; a profile field is stamped just after the field held, core `writeFields`; an
  acknowledgment just after the one held, `documentRepo.putState`), the same on every device, and that device's clock stays
  where it was, also after a restart (`lastStamp` counts every acknowledgment as another device's). What stays:
  of two edits of one row made while neither device had read the other's, the one of the device whose clock runs ahead wins,
  even when it was made first. The cap keeps such a device from moving everyone's learning times; iOS sets the clock itself
  unless the student turned that off. Such an edit keeps counting from that time ahead (`effective_at`) until real time
  passes it: until then an assistant's change of that row sent before it, and housekeeping that carries an older version
  onto it (old ticks moved, a tick carried to another list), leave the row as it is.
- A sync killed after writing this device's state file but before keeping its hash, then a sync whose write of that file
  fails, leaves the file at a hash this device no longer remembers (only the last write begun is kept): the next sync takes a
  new id (› One id on two devices). Nothing is lost; the device writes its files anew under that id.
- An older app that edits a row of a kind it knows writes its own version of the value; fields only a newer app knows are lost
  in that row. Rows it doesn't edit keep them.
- A sync file's version is its size and modification time (to the millisecond): a rewrite of the same size within the same
  millisecond would go unnoticed until the next change. A device writes its files seconds apart. A file listed without them (its
  bytes aren't on the device, and the listing is what the folder holds) is read at every sync.
- Signing in to another iCloud account merges that account's files into the same database; the app doesn't separate data per
  iCloud account.
- A device's learning events are in its own month files and in the copies other devices carry (› Carrying). When the student
  deletes the app's data in iCloud (in the iOS settings, under iCloud's storage), every device still in use writes its own files
  again and carries the folders it holds events of, a device no longer in use (sold, reset, the app deleted) among them, as
  copies on every backend: its ratings reach devices that start after that while any device that read them is in use, on iCloud
  alone too. Once every device that read them is replaced by a fresh install rather than a backup, they are gone. Rows don't
  depend on their
  device: every row a device holds is in its own state file (through iCloud once its sync wrote it) or, on the relay, merged since
  its last change of its own, in a file there that answers for it (› Files), and a device that finds such a file gone or reads it
  without the row writes its own whole, so a row any device still in use had read reaches new devices too.
- On the relay only (iCloud writes after every merge): a row a device's state file leaves to another device's file (› Files)
  is in its own file only once it finds that file gone or reads it without the row: at its next sync after the change, later
  where the file's bytes don't come (a listing that isn't complete, which the relay doesn't give, isn't kept: the next sync lists
  in full). Where that file went back meanwhile (two devices with one id, the other
  erased) and this device never syncs again, the row is only on the devices that had read it.

- **Carrying:** a damaged month file (unreadable on the current app) whose device is gone stays without H on every backend that
  has no whole copy of it: writing over bytes nobody can read is what rule 3 forbids (`notWhole` holds rule 4 back there too); H
  lives on in the carriers' logs and in copies carried before the damage. On the relay a backfill goes at 4 to 8 files a day (36
  months: 5 to 9 days), a folder's current month once an hour; carried bytes stay when a space drops back to one device, so its
  1 MB fills sooner (`full`).
- **A pair's entry:** c's entry from an own file and a copy that held H only together says c holds what the pair held. Should o leave the listing, or a device with F's id rewrite it without some of them, while c stays, the events only o held reach that backend again with H's next growth, not before.
- **A copy over a copy (R1):** a carrier writes a copy from what it holds where its listing hides the copy another carrier wrote
  (rule 4), or lists it at an older version than the cloud holds (rule 2; iCloud's metadata behind its files). An event only the
  hidden copy held is then lost from that backend where F's own files there no longer hold it (lost, the app's iCloud data
  deleted, a new space) and every carrier holding it is gone before it reads the copy back; a carrier that reads it back writes
  the union again (rule 1). A device in use keeps its own files on iCloud, and on the relay writes its own month once it reads its
  copy back without one of its events (› Files), so the event is lost only where F is gone too. The likeliest shape: after the
  student deleted the app's iCloud data, a database restored from an older backup whose first gathering is behind. Closing it
  takes a copy per carrier (› Carrying, Rejected); an hour's wait for a lack on iCloud would narrow it only, and slow every copy.
- **Copies only accumulate:** no device and no janitor deletes one (a stale or redundant copy stays), so each backend holds at
  most two files per folder and month, the own file and the copy. On the relay the carry caps bound how fast they come; on iCloud
  nothing does: a restored carrier's first gathering, behind the other devices' files, writes a copy beside each folder and month
  it holds in that one sync, for three heavy years of three other devices 108 files and about 5 MB of the student's iCloud, kept
  for good.
- **Relay only:** a removed device's files stay in the space (they hold its ratings). "Alle Geräte trennen und neu verbinden" and
  a space set up anew start empty: the devices that join carry the ratings they hold of devices that aren't connected again. A
  removed device keeps S and could read new files only
  with a copy of the server's storage; only the fresh start shuts it out. With every device lost, S is gone and nothing can be
  recovered; the server deletes the space after 90 days without a sync, a space with one device after 7.

## On a device
What only devices prove (not the harnesses): two devices signed in to one iCloud account, each with the app of runtime 6:
1. Edits on one (a grade, a to-do, a rating, a deck) show on the other after it comes to the foreground; with both open, within a
   few seconds (the change notification).
2. Both offline: edits, a deletion and ratings with an undo on each; online again, both show the same data and cards.
3. A third device, a fresh install: the first start is skipped, Heute shows the student's data.
4. iCloud Drive off for the app (iOS Settings › Apple-ID › iCloud): the row's warn line; on again, it syncs.
5. iCloud full: the warn line; the changes upload once there is room.
6. The Files app shows no `Sync` folder in "iCloud Drive › Studium Autopilot"; switching document storage leaves the sync files
   alone.
7. A file evicted by iOS (`brctl evict` on a Mac) is downloaded and read at the next sync.
8. The background task syncs (a change made on another device is there before the app is opened).
9. Quick Start from an iPhone with the app to another, then launch the app on both and rate a card on each: both ratings show
   on both, once each. The Sync folder (`~/Library/Mobile Documents/iCloud~io~github~pdotwalt~studiumautopilot/Sync/` on a Mac
   in the same account) gets a new device folder once one iPhone's sync finds the other's state file (after an edit there).
