# Calendars: ICS, ILIAS deadlines, Alma timetable, merging

Three sources feed the timetable and the deadlines: the student's Alma timetable (ICS), the ILIAS calendar feed (ICS) and the
central data (`docs/central-data.md`). The feed links come from the university login (`packages/uni`, login); refreshing them
needs no password. Code: `packages/uni/src/ics/` (reading ICS) and `packages/core/src/sources/` (keys, groups, merging).

## ICS reader (`parseIcs`, `expandCalendar`)
A small RFC 5545 reader for the two producers, measured on their real feeds (`packages/uni/fixtures/ilias-markup.md`, calendar
feeds); there is no feature for arbitrary calendars. Anything that would change dates and isn't read is a warning (`IcsWarning`:
code, UID, the property or rule part; never text, which may hold passwords), never a silent gap.
- **Lines:** a bare LF inside a CRLF file belongs to its value (ILIAS writes them into descriptions). Of CATEGORIES only the
  first value is read (Alma's course type). No `BEGIN:VCALENDAR` → `not-calendar`; no `END:VCALENDAR` → `complete: false`.
- **Time zones:** floating times and `Europe/Berlin` are Berlin; `Z` and UTC names convert through `core/time`; any other zone
  uses its VTIMEZONE, which ILIAS writes for the zone a student set there. A zone that can't be placed: `unknown-timezone`, the
  event is left out.
- **Recurrence:** only what Alma writes: weekly rules with INTERVAL, COUNT and UNTIL, and a BYDAY only naming DTSTART's weekday.
  Instances recur in DTSTART's zone: weekly 10:00 Berlin stays 10:00 across the switch, weekly 08:00Z moves from 10:00 to 09:00.
  Open rules stop at the caller's `until`. EXDATE removes instances (reported as `excluded`); an event with the same UID and
  RECURRENCE-ID replaces one (STATUS:CANCELLED cancels it). Any other rule or rule part is `unsupported-rule` and only DTSTART is
  kept; RDATE, DURATION, EXRULE and RANGE are `unsupported-property`.
- **Durations:** DTEND − DTSTART as an exact duration, else none; all-day events span their days.

## The ILIAS calendar (`iliasCalendar`, `iliasDeadlineEvents`, `iliasDateEvents`)
- An exercise deadline is an event linking to an `exc` object (`goto.php/exc/<ref>`, the only link form ILIAS 10 writes) whose
  title ends in a kind: "(Abgabetermin)", "(Abgabe)", "(Deadline)" … → `submission`, anything with "Feedback" → `feedback`, any
  other → `other` under its title as written (counted as `unknownKind`, the sign that ILIAS renamed its suffixes). This shape is
  the plugin's. Every exercise date is kept: an all-day one at the end of its day (`allDay`), a
  cancelled one with `cancelled`, so a stored deadline shows as cancelled instead of vanishing. Unplaceable events are warnings.
  Counts and warnings of both feeds go into the refresh log (`RefreshRun.feeds`).
- **Group sign-up windows:** a group's "(Beginn der Anmeldung)" and "(Ende der Anmeldung)", paired by its ref (either may be
  missing). ILIAS lists a group's dates only for its members (Philip's feed: one group of each course's 6–10), so the student
  is in already. `iliasDateEvents` makes a quiet date of the category and topic `ilias` with a `registration` window marked
  `registered`: Anmeldungen shows it as "angemeldet", and it never rings.
- **Every other entry** is returned as written (`entries`: sessions, course and group start and end, other objects' dates;
  course titles can carry join passwords, which `withoutPassword` cuts before anything is kept). A session that the Alma or the
  central timetable has (same module, same day, `sameSlot`; `timetableSessions`, over every group) only names it: module
  teaching, which the calendar and Heute leave to the week grid, and the session sheet shows its ILIAS title and link. Every
  other entry (course and group start and end, a session no timetable has, such as an exam date) is a quiet date of the
  category and topic `ilias` ("Aus ILIAS"), which the student can hide in Termine's filter. The Alma feed is read first, so
  its sessions are fresh for this match.
- Every ILIAS date takes its module from the course the document crawl saw the object in (`objectModules`; groups the crawl
  hasn't reached from the memberships page); a deadline the crawl hasn't seen takes a code in its title. The calendar is read
  before the documents, so when the sync learns modules it didn't know (always on the first sync, later with new objects), the
  refresh reads the calendar once more after it (one GET, not in the background task).
- ILIAS writes an end-of-day deadline as 00:00 of the next day: that is the day before at minute 1440.
- A deadline's key never holds a running number: when ILIAS drops deadlines older than 30 days, no other key changes (the
  plugin's ticks moved to other weeks). A deadline moved to another day is a new key.
- `complete: false` (cut-off download) must not count as "these deadlines are gone".

## Passwords and the lock screen
`withoutPassword` cuts a title before a clear password marker ("Passwort", "Kennwort", "PW:", "Einschreibeschlüssel", "Key:"
followed by something code-like …), keeps nothing when no clean part remains, and leaves ordinary titles alone
("Passwortsicherheit", "KW 42 Vorlesung"). ILIAS deadline titles pass through it before they are stored or hashed. On the lock
screen and in notifications only central and own titles may appear (`lockScreenTitle`); everything else is module code and
kind, plus `submissionNumber` ("Abgabe 3"). Course titles never appear there.

## Alma timetable (`almaTimetable`)
One `CourseSeries` per course (same title in one semester). Its kind comes from Alma's course type in `CATEGORIES`, else from
the title's first kind word, since Alma's titles name no kind. Each timed occurrence is a session with Alma's times; an override
or an EXDATE plus a single event that day is `changed` (with `usual`), an EXDATE without replacement `cancelled`
(`cancelledBy: "source"`), a single date beside a weekly rule at another time `extra`. A series links its course page in Alma
only when the event's `URL` leads to Alma's course details page, rebuilt from its ids so nothing else in the link rides
along (`almaCourseLink`), and keeps Alma's `DESCRIPTION` as `note`
when it says more than the course type ("Übungsteil zur Vorlesung …", not "Vorlesung"). A part of a course that Alma describes
on its own is a series of its own with that note: B110's exercise part comes as a second "Vorlesung" event with the course's
title, so one series would keep only one description. All-day entries are skipped and counted. Alma answers a dead link with a
calendar without events, so an empty feed replaces a stored timetable only after the link was renewed and Alma handed out the
same one (`services/feeds.ts`); with nothing stored it is taken as it is.

The feed holds every course the student put into the timetable, registered ("belegt") or only bookmarked ("vorgemerkt");
it doesn't say which. Alma's page "Belegungen" does (`docs/uni-access.md` → Alma). The app reads it once a day in its own
refreshes, never in the background task, whose seconds go to the documents (`services/enrollments.ts`). While the page lists
nothing for a semester, or only exam registrations, the session sheet marks that semester's Alma courses "in Alma nur
vorgemerkt". A page with any other unit gives no mark: the app doesn't model course units, so such a unit may be the course's own
enrollment; it shows on Prüfungen as an item to open in Alma and as a line in the refresh log.

## The student's group (`courseGroups`, `withMyGroups`)
The central timetable lists a course's parallel exercise or tutorial groups as one series each (a course: semester, module and
kind; parallel: two series or more that take place). A student attends one.
- **Offers:** every parallel series, at the weekday, real times and room of its first held session, in the week's order. Heute's
  week lets the student choose among them, so no group of the central data is lost. A group Alma cancelled (central
  `abgesagt`, `CourseSeries.cancelled`) holds no session; it stays an offer at the slot of its first date, `cancelled`, which the picker
  shows struck through and can't pick. A student whose group Alma cancelled (chosen, or named by ILIAS: `MyGroup.cancelled`)
  keeps it as theirs (its sessions show as cancelled) and is asked for a group again (`missingGroups`).
- **Fewer than two groups running** (`CourseGroups.parallel` false): nothing to choose. With one left it is in the week like a
  lecture; with none the course's sessions all show as cancelled; neither asks for a group. Such a course stays among the
  courses only while the student's group is one Alma cancelled, so its picker still shows that group with its tick; all its
  groups stay in the week.
- **ILIAS:** the memberships page shows the group a student joined ("Gruppe 4: Dienstag 10 - 12, Hörsaal 11").
  - `parseGroupSlot` reads weekday, time and room from title and description (tutors' names in brackets dropped); anything but
    exactly one weekday and one plausible span reads as no slot.
  - `matchMyGroup` compares it with the offers: same module, semester and weekday, start and end within the slot rule (a text on
    the full hour also as c.t.); the room (`roomKey`: "Seminarraum E 02" = "Raum E02") breaks ties, then the smaller distance.
    Groups Alma cancelled count like the others, so a student whose group Alma cancelled is found in it by its room even beside a
    running group at its time; only where room and time leave several does a running group win over cancelled ones.
    Never the group number: ILIAS and Alma count groups differently ("Gruppe 4" in ILIAS is Alma's group 5).
  - Results: `matched`; `ambiguous` (the candidates are marked for the student's choice; cancelled ones only where no running one
    fits, and the picker then marks none and says ILIAS's group is cancelled); `no-match`, `no-code`, `no-time`.
- **Mine,** per course: the group Alma's timetable lists (an Alma series of the same module, kind and semester: Alma lists only
  the student's own groups), else the ILIAS match (two at once: a running one, then the earlier in the week), else the student's
  choice (user row `groupChoice`). Alma and ILIAS win, so a choice made before the registration never outlives it; only an ILIAS
  group Alma cancelled yields to the student's choice (or `NO_GROUP`) until ILIAS names a running one, a choice made before ILIAS
  named it too. That group stays theirs beside the choice (`CourseGroups.iliasCancelled`): in the week with its cancelled dates,
  so its cancellation reaches them like any change to their sessions (`shownChanges`), and marked "laut ILIAS" in the picker,
  which says it is cancelled. The choice `NO_GROUP` ("Besuche ich nicht") marks the course `declined`: no group, and nothing
  asks for one.
- **Enrollment windows** (Alma's "Belegfrist", central `belegfristen`, on the series as `enrollment`):
  `courseRegistrationEvents` makes each a registration event (category `deadline`, place "Alma", the course's Alma page) in
  `StudyData.courseWindows`, apart from the dates: Anmeldungen, the reminders, the date sheets and the event detail show it;
  Heute, Termine, the module page and the widgets don't, where a course's title alone read like a deadline of its own. Only for
  courses the student takes, of this semester or the next (`takesCourse`: placed in the course's own semester, so a seminar's
  window shows before its semester starts; running or registered counts for this semester's courses only), or that their Alma
  timetable lists; not for a course whose groups they declined, whose Alma series they hid, or whose every central series they
  hid. One event per course (semester, module, kind and title: B321's two courses stay two) and window: a window every group of
  the course carries is the course's; one only some groups carry is each of those groups' own ("…, Gruppe 2"), and once the
  student chose a group, only that group's own windows stay. Its id keeps the course and the opening, so a window Alma extends
  stays ticked or hidden. A central entry for registering in Alma (place "Alma") of the module with the same days is one row
  under that entry's name (`registrations`); an ILIAS group's sign-up is another process and joins only by its title. A row is
  `registered` ("angemeldet", never rung) when the student is in its ILIAS group or ticked either entry off.
- **One tick per course** (Philip, 17.11.2026): each Alma window names the course it enrolls in (`enrollsIn`: semester and
  title, with the module code), and so does the export's date for a course no series carries ("Belegfrist <Code> <Titel>",
  semester = its Alma page's, the entry's `semester`; an older export without it: the one its window closes in, since an SS
  window can be open in February). A tick on any window of a course counts for all of
  them (`tickedWindows`): Alma's phases, a group's own beside the course's, the export's date beside the window the course's
  series carries later. They read "angemeldet", never ring, and leave Heute and the widgets as a ticked deadline does
  (`deadlines`); Termine strikes through only what was ticked itself. B321's two courses, the same course in another
  semester, an ILIAS group's sign-up and an exam registration stay apart; a window without a code (a UB course) counts alone.
- `withMyGroups` keeps only the student's series of each course (and their ILIAS group Alma cancelled beside their choice), with
  its cancellations and room changes, under ILIAS's name and with `myGroup` ("ilias" or "choice"); with Alma's group, none of the
  central ones (Alma's sessions show). Without one, the course's groups stay out of the week until the student picks.

## Changes between reads (`timetableChanges`, `mergeChanges`, `shownChanges`)
Whenever a refresh replaces a stored timetable, the Alma feed's or the central data's, the app compares the stored one with the new
read (`services/changes.ts`), with no request of its own. Each source with itself, never the merged timetable, so the merge's c.t.
times, the student's group and the sessions Alma takes over are no changes. Sessions pair per course, appointment and day (an
Alma session carries its VEVENT's UID as a hash, `appointment`: one per weekly rule or single date; the central data has none),
by start, then in time order. What is left pairs per course and day, a date taken out of an appointment that still has sessions
from today with a new one that day: Alma writes a moved date as an EXDATE plus a single event of its own, which reads as one
session moved (Alma's UIDs stayed the same across two exports nine days apart). From today on:
- **cancelled:** held before, and cancelled now (by the source, or by a free day it added) or no longer listed while its
  appointment has a later session (a date taken out; a date moved to another day reads as this and an added date, the added one
  told however far ahead); **reinstated:** cancelled before, held now;
- **moved:** held before and now, at another time, or in another room where both reads name one (a room announced later, dropped,
  or written another way, `titleKey`, is no move; nominal hours written c.t., 10–12 → 10:15–11:45, or back, are the same time);
- **added:** a session of a course one of whose known appointments still has a session from today (a single date beside the
  weekly rule; not the new group of a course with one title, whose old appointment ends), within 14 days (`ADDED_DAYS`): a
  timetable reaching further at a semester's turn adds nothing.

The cohort's unofficial word (`Session.unofficial`) is never a change: it stands beside the official fields, which alone are
compared, so it neither rings nor shows in Änderungen; the session shows it. Neither is Alma's remark on a date (`Session.remark`)
or on a course (`CourseSeries.note`): text that changes alone is no change. Nothing else counts: the first read (nothing stored:
after install or sign-in, a new central reader, or a new Alma reader, `ALMA_TIMETABLE_READER` against the device value
`almaReader`; raise it with any reader change that returns other sessions for the same feed) is the baseline; a course or
appointment appearing or going (booked or dropped in Alma, another group) changes nothing, nor does an appointment ending
earlier. Demo mode compares only in its first refresh (`docs/demo.md`), as its exceptions move with the week.

**Open changes** (device value `sessionChanges`): a change of a session with one open reads against what the student knew, the
slot a notification told, else the one before the open change: two edits read as one, an edit undone before a notification said
it closes it, and one undone after ("fällt aus", then held after all) is a change again ("findet doch statt"). Past days go;
signing out empties them. The screens show those the merged timetable has (`shownChanges`: a session of the series that day in
the slot, within the merge's tolerance; for a date no longer listed the series without it that day; not hidden), and the end of
each refresh drops the others (another group, a hidden course, a session Alma took over). A course's same change on several days
is one (`changeGroups`). Notifications and Heute: `docs/screens.md`.

## Merging (`sameSlot`, `mergeTimetables`)
One slot rule: start and end each within 15 minutes; a slot with nominal times and `ct` also matches its real times. One course
rule: same module (or title) and a compatible kind (exercise = tutorial; "other" fits any). Alma before central: a central
session is dropped when Alma has the same course in the same slot that day, cancelled or not; Alma's session keeps its room and
status, except that a cancellation the central data lists (`cancelledBy: "source"`, from a course mail or page) cancels it too,
since Alma often learns of it last; and the cohort's unofficial word on the central session (`Session.unofficial`) goes onto
Alma's as far as it says something else than Alma, so a student with an Alma timetable sees it too (none on a session Alma
cancelled). Alma's remark on the central session's date (`Session.remark`, central `bemerkung`) goes onto Alma's session too,
which has none of its own, and the central course's teaching language (`CourseSeries.language`, central `sprache`) goes onto
Alma's series, also from the unfiltered central timetable when parallel-group filtering drops the central groups. Alma sessions are never dropped. When Alma lists nominal hours and the dropped session ran
exactly c.t., the Alma session takes the real times. A series whose sessions were all replaced disappears.
