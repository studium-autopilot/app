# Calendars: ICS, ILIAS deadlines, Alma timetable

Three sources feed the timetable and the deadlines: the student's Alma timetable (ICS), the ILIAS calendar feed (ICS) and the
central data (`docs/central-data.md`).

## ICS reader (`parseIcs`, `expandCalendar`)
A warning never carries text: titles and descriptions may hold passwords.

## The ILIAS calendar (`iliasCalendar`, `iliasDeadlineEvents`, `iliasDateEvents`)
`complete: false` (cut-off download) must not count as "these deadlines are gone".

## Alma timetable (`almaTimetable`)
The feed holds every course the student put into the timetable, registered ("belegt") or only bookmarked ("vorgemerkt");
it doesn't say which. Alma's page "Belegungen" does (docs/uni-access.md).

## The student's group (`courseGroups`, `withMyGroups`)
- Never matched by group number: ILIAS and Alma count groups differently ("Gruppe 4" in ILIAS is Alma's group 5).
- Alma and ILIAS win over the student's choice, so a choice made before the registration never outlives it.

## Changes between reads (`timetableChanges`, `mergeChanges`, `shownChanges`)
The cohort's unofficial word (`Session.unofficial`) is never a change: it stands beside the official fields, which alone are
compared, so it neither rings nor shows in Änderungen. Neither is Alma's remark on a date (`Session.remark`) or on a course
(`CourseSeries.note`): text that changes alone is no change. Raise `ALMA_TIMETABLE_READER` with any reader change that returns
other sessions for the same feed.
