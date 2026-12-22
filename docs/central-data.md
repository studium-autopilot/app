# Central data (`ecoba-daten` v1)

The author's sync publishes public study data as JSON at `https://studium-autopilot.github.io/ecoba-daten/v1/`. The app reads it;
it never writes there. The contract is `FORMAT.md` in the data repo, published with the data
([on GitHub](https://github.com/studium-autopilot/ecoba-daten/blob/main/FORMAT.md)); this page says what the app does with it
where that matters to the export or to a student, and the conventions the app reads that `FORMAT.md` doesn't spell out. Code:
`packages/core/src/central/`. A snapshot of the files the app reads, with their manifest, is in `packages/demo/data/central-v1/` (tests and demo mode).

The app reads `termine`, `veranstaltungen`, `semester`, `kapitel`, `angebote` (only its talks), `literatur` and
`quellen`. It ignores `unterlagen` (document names by checksum: the app keeps ILIAS titles) and `gruppen` (every exercise and
tutorial group is a series of `veranstaltungen`, `docs/calendars.md`). The export keeps publishing them for the Obsidian plugin.

## Fetch
- The manifest is fetched with a cache-buster that changes once a minute, so the CDN serves a fresh one. One malformed
  checksum line rejects the whole manifest (the export is broken).
- `pause: true` is the emergency stop: nothing is fetched or applied. `hinweis` is shown as plain text with the central status,
  never in notifications, widgets or on the lock screen; a manifest without `hinweis` clears it, one that can't be read keeps
  the last.
- A file is fetched only when its checksum differs from the one this device applied last, as `?v=<first 8 hex of sha256>` so
  the CDN serves exactly that version, and counts only if its byte length and SHA-256 match the manifest.
- Files don't depend on each other, so one bad file never holds back the others. Nothing is retried within a run; a failed
  file keeps its last state and is fetched again next run because its checksum wasn't remembered.

## Reading
Of `semester` the app reads only the exam periods: semesters, breaks and days off come from the calendar bundled with the app.
Each entry in `pruefungsphasen` carries an optional `fachbereich` id (lowercase id matching `ENTRY_ID`, excluding `"alle"`;
invalid values drop the entry; absent in legacy v1 JSON means `wiwi`). A student gets only the exam periods matching one of
their programme's departments (`departmentsOf`, `examPeriodsFor`, merging overlapping periods of the same `(semester, sitting)`
for a composed degree into one union range), so Heute and the semester strip never show another department's Prüfungsphase as
theirs.
A file whose frame the reader rejects (wrong `schema`, no list, too many entries) counts as failed: it keeps its last state. The
demo mode hands the bundled snapshot's JSON to the same reader.

**Storing** (app): replace each file the reader accepted in its own transaction, together with its checksum. The
talks of `angebote` are events in a layer of their own (`offers`), so each file replaces only its rows; like central dates
they reach the study view only for followed groups (Relevance). A file missing from a valid manifest keeps the stored state.
There are no mass-removal guards: the student's own state lives in separate rows keyed by id (`EventState`), so a bad export
only hides rows until the next good one. The export has its own limits on removals: past termine's it publishes nothing, past
gruppen's, angebote's or veranstaltungen's (or over 20 series and more than half of them) it holds back only that file
(`FORMAT.md` › Pflichten des Exports); semester, kapitel, literatur and quellen have none.

**Reader version:** the device remembers which `CENTRAL_READER_VERSION` stored its data. When the app's version differs (an
adapter fix, a new field), the next refresh forgets every applied checksum and drops rows of files the app no longer reads, so
every file is fetched and read again; the old data stays until then. Bump `CENTRAL_READER_VERSION` whenever reader output changes.

## Parsing
The frame (`schema: 1`, the list, the entry limit) or the whole file is rejected; then each entry is checked on its own and a
bad one is dropped. The first entry with an id owns it; later ones are dropped, even if the first was invalid. `""` and `null`
mean "absent" everywhere. Unknown fields are ignored.

- **Text:** the app renders plain text only (no Markdown, HTML or auto-linking), so markup characters stay as they are.
  Required titles over the limit drop the entry; optional text (`ort`, `info`, `raum`, `anmeldung` …) is cut at a word instead.
- **Links:** `https`, a host of letters, digits, dots and dashes on `uni-tuebingen.de` or `ffwtuebingen.de` (with subdomains),
  no user info, port, backslash, quotes, spaces or control characters, ≤ 500 characters (`isAllowedLink`). A bad link drops the
  entry. Every link the app opens must pass the same check. Some files allow more hosts, each its own list: `literatur`,
  `angebote` (fewer: the university only) and `quellen`'s websites (`GROUP_LINK_DOMAINS`), whose bad link drops only itself.
- Tolerated where the meaning is clear (the plugin dropped these entries): a non-boolean `ct` is false, a cancellation date
  outside the series is ignored, unsorted cancellations are sorted, a change with `zusatz: false` or an empty room is a change,
  a room move (`raum_seit`) without `raum_vorher` or outside the series still gives the room, a semester name that doesn't match
  the dates stays. Dropped are only series that would give wrong sessions: end before start, a weekday that isn't the first
  date's, a single date with a range, a change more than 31 days outside the series. An unusable `bezeichnung` is ignored; it counts for Kolloquium, Praktikum, Kurs and Sonstige, including unknown kinds.
  A `belegfristen` window that isn't `{ beginn, ende }` as `JJJJ-MM-TTTHH:MM` with the end after the start is left out on its own;
  the series and its other windows stay.
- **`inoffiziell`** (what the cohort's chat says and no official source confirms): on a date, only `true` counts, and such a
  date is `geschätzt` too, so an app that doesn't know the field shows it as an estimate. On a series, a list of
  hints, each one day (`datum`) or from a day on (`ab`), exactly one of them, with at least one of `ausfall: true`, `raum`,
  `beginn`, `ende` (`HH:MM`, the end after the start); at most 50. A hint that isn't so is left out on its own, never the series or
  the file; a list that isn't one counts as none.
- **`bemerkung`** (Alma's remark on that row of the course's date list: "Übung" beside dates published as `Vorlesung`, the exam
  or make-up exam, "online" or "Präsenz", a room when `raum` is empty): one line of plain text, cleaned as `info` and cut at 200
  characters; an unusable value is ignored, never the series. A series without it, as in older files, gives its sessions no remark.
- **`sprache`** (Alma's teaching language for the course: "deutsch", "englisch"): one line of plain text, cleaned and cut at 40
  characters; an unusable value is ignored, never the series. German alone stays quiet in the UI; English and other languages appear
  in brackets beside the course kind.
- **`fuer`** (a date for the parallel groups of one weekday, a Tutoriumsblatt due a day and a half before one's tutorial): on a
  date, exactly `{ "art": "Übung" | "Tutorium", "tag": "Mo" … "So" }`. Anything else counts as not set and the entry stays, for
  everyone, as in older files without the field: an app that doesn't know the field shows each weekday's date as a date of its
  own, under its own title ("… (Tutorium Di)") and id. The export publishes it only where the module has a series of that kind on
  that weekday in the semester (`FORMAT.md` in `ecoba-daten`).

## Adapting v1
**Events:** a `gruppe` that isn't an id or a `thema` that isn't a known topic is ignored, the entry stays. `fuer` counts only on
a date with a module (`code`): the course whose group decides it is the module's of that kind.
v1 hides facts in prose; `adaptV1/events.ts` and `adaptV1/placeText.ts` are the one place that reads them, so the export writes
them in these forms:
- `ort` holds times and windows as parts joined by " · " (`uhrzeit` stays empty then; where it is set, its time wins): the first part
  starting with a colon time gives the start and end ("ab 17:00" opens; "bis 12:00" is a deadline's time, on an entry with `bis` the time of its last day);
  "bis 25.10., 23:59" ends a window that opens on the entry's day; "Anmeldung bis 15.11." anywhere is a registration deadline.
  A registration entry's window on its own day keeps both ends: "ab 10:00 · bis 16:00" or "ab 10:00 · bis 10.03., 16:00";
  without "ab" it is that day's deadline.
  A date without year takes the nearest year (window ends: the first on or after the entry). The rest stays as the place. After
  the time, "(c.t.)", "(s.t.)" or "(16 c.t.)" is dropped; any other remark in brackets ("ab 17:00 (Einlass)", "16:15–17:45 (Mo)
  und 12:15–13:45 (Di)") keeps the whole part in the place as written.
- A deadline whose title names a registration or enrolment ("Anmeld", "Beleg", "Einschreib", not "Abmeld") is a registration,
  for an exam when it names "Prüfung", else for a course.
- Title words: "Zwischentest" → interim test, "Nachhol" → resit (exam and deadline), "(freiwillig)" → optional,
  "(abgesagt)"/"(entfällt)" → cancelled, an Orientierungsprüfung deadline → the cohort of the semester three before
  the one it falls in (30.09.2028 → WS 2026/27). A deadline entry (no registration) whose title ends in a lower-case verb of
  looking something up ("prüfen", "überprüfen", "nachsehen", "nachschauen", "ansehen", "anschauen", "heraussuchen", "checken",
  "kontrollieren"; brackets after it aside) asks to look up a page on its day and closes nothing: "Prüfungstermine SS 2027
  prüfen" (1 of 21 Pflicht deadlines in one semester; the only kind in the data's history, once a semester). Verbs of
  handing something in ("einreichen", "anmelden", "eintragen") stay deadlines, and so does an entry with `bis`, whatever its verb:
  it closes something and keeps a period's reminders ("Klausureinsicht: Ergebnis in Alma prüfen", 10.–31.05.).

**Courses:** one series per semester, module, kind, group and title (a lecture's slots and a block
course's dates share it; the id survives changes of day, time and room). The kind is `art`'s, never the title's: the export
names group courses as their teachers do ("Tutorium" for S100's, B110's, B180's and S110's groups, its list
`gruppen/alma-quellen.txt`), while Alma types and titles them all "Übung" ("Übung zu Explorative Datenanalyse"); the session
sheet leaves out such a title (`apps/mobile/src/screens/dates/sessionHead.ts`). Sessions have real times (c.t.: start + 15, end − 15). Days without teaching
(from the semester calendar) cancel a date of the rhythm, but single dates and listed changes are never cancelled by the
calendar: the university said they happen. Before `raum_seit` the room is `raum_vorher`. A series Alma cancelled as a whole
(`abgesagt: true`; any other value counts as not set) is cancelled, and every date of it is cancelled by the source, listed
in `ausfall` or not (break days stay the break); a course of several entries is cancelled only while every entry is. Alma's
enrollment windows (`belegfristen`: the course's, or a parallel group's own on that group's series) go onto the series, each
window once, past ones too, with the Alma page (`quelle_url`); the study model makes them registrations (`docs/calendars.md`).
The cohort's word (`inoffiziell`) goes onto each session it names as `unofficial` beside the official fields, never into them: the
hints for the session's day, a later `ab` over an earlier one and a hint for the day over both, field by field; then only what
differs from the session (the same room in another form, the official start, a start after the end say nothing). Its times are
real times, as the chat writes them, without c.t. A session cancelled officially (by the source, a break or a day off) takes none.
So the merge, the changes between reads and the notifications only ever see the official timetable (`docs/calendars.md`).
Alma's remark (`bemerkung`) goes onto every session made from its entry, cancelled, changed and extra ones too, and
not onto the series: the single dates of one lecture are one series, and each keeps its own remark ("Übung", "Klausur").
Alma's teaching language (`sprache`) goes onto the series as `language`.

**Unofficial dates:** `inoffiziell: true` is always shown as an estimate too. Exams and deadlines made of such a date carry it
on, and so does a widget's row.

**Talks:** only `kategorie: "vortrag"` (library courses and sport dates come through `termine`, the Welcome Center is for
doctoral candidates), each a voluntary event of its group. Their links must be on `uni-tuebingen.de`.

**Literature:** each work gets a UB catalogue link (the record from `katalog`, else a search for `suche`); a link to one of the
module's documents (`unterlage`) keeps its text only, as the app names documents as ILIAS does. The slide references (`beleg`)
are not read. As the contract says, an invalid work, link or row drops the whole module. The app shows a module's newest list (`literatureOf`).

**Source groups:** each entry in `gruppen` carries an optional `fachbereich` id: `"alle"` or absent on a university-wide group
means university-wide (`department: undefined`), a department id (`"wiwi"`, `"informatik"` …) scopes the group to that
department, and a present invalid value drops the entry. Where a legacy v1 file omits `fachbereich`, the eleven
legacy WiWi group ids (`DEPARTMENT_GROUPS`) fall back to `wiwi` and all other groups are university-wide. A channel the app
doesn't know is skipped and the group stays; an empty list means nothing of the group is read yet. `webseiten` (Philip's D97) are the group's pages to open, in the file's order, at most five, each address once. A
website is kept only on `GROUP_LINK_DOMAINS` (the university, the Fachschaft and each group's own site, the same list as
`FORMAT.md`) and with a `titel` of 1–60 characters; any other is skipped and the group stays. The export publishes a website
only while its daily check passes (it answers, isn't a login page, its title still names the page). Unknown fields are
ignored, so the export could add `webseiten` without a new app.

## Relevance
Read time only, nothing is filtered when storing. Events: the study model's `isRelevantEvent` (one rule, including the
Orientierungsprüfung's programme and cohort). Before that, central dates and talks pass the student's interests (`isFollowed` in
`core/events/interests`, applied in `services/studyView.ts`, so Heute, Termine, reminders and widgets agree): a `required`
date with a module always passes (relevance decides by the module), and one without a module passes automatically when its group
is university-wide or belongs to one of the student's departments (`departmentsOf`), and otherwise only while they follow that
group, so another department's Prüfungsanmeldung or Klausurphase never leaks into their calendar. A date of a hidden topic never
comes; a non-`required` date of a group comes only while the student follows the group. A group the student made no choice for
follows university-wide defaults (`universitaet`) plus the student's own department(s)' `fachbereich`, `fachschaft` and
`pruefungsamt` / `pruefungsamt-*` groups (with `DEFAULT_FOLLOWED_GROUPS` as the legacy fallback before `quellen.json` arrives).
This is decided when read, not written as `followedGroup` rows (the student's own synced choices), so a change of programme
applies at once. The choices are user rows `followedGroup` and `hiddenTopic` (`apps/mobile/src/data/userRows.ts`,
`docs/app-data.md` › Tables). Central series: `isRelevantSeries` in `core/sources` (this semester, modules the study rules
place in it, or registered or running; never passed ones). Parallel exercise groups are left to the timetable merge
(`docs/calendars.md`).

**Dates per parallel group** (`forMyGroups` in `core/sources/groupDates.ts`, applied in `services/studyView.ts` after the
interests): one sheet's dates (same semester, module, kind and title without its brackets, for one week's tutorials: a date is for
the tutorial on its weekday next from its day on, and the week starts on the course's tutorial weekday after the longest pause,
so the same title a week later is another sheet, and one due on Sunday, Monday and Tuesday stays one) keep only the date of the
student's group's weekday, the group the timetable keeps for them (Alma's, ILIAS's or the one they picked, `CourseGroups.mine`);
for "Besuche ich nicht" none. While their group isn't known (`knowsGroup`: none yet, or one Alma cancelled, since the student
attends another then; nor while Alma has them in groups on two weekdays, `almaWeekdays`: keeping one group's date could drop the
one they attend), or their weekday has no date of its own, every date stays, marked `forGroups.unsure`: Termine and Heute say "je nach
Gruppe" and, while the group isn't known, the date offers the group picker (`courseToPick`, `docs/screens.md`); only the first
open one reminds (`firstUnsure`), and so does one that carries the student's ILIAS submission (`twin`). Those dates are one
hand-in (`unsureSiblings`): a tick on one counts for all (`sameSubmission`), and the detail's switch ticks them all; switched
off, on any of their rows or ILIAS's, it clears them all with their twins, after a pick also those the lists no longer show
(`StudyData.groupDates`). A sheet with two dates for one weekday's groups (two sheets under a title without their number, a
holiday move into the next week) is no one hand-in: each of its dates stands alone, unsure, and reminds on its own. Each date
keeps its own title and id, so picking a group moves no date ("verschoben" compares by title).
