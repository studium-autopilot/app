# Central data (`ecoba-daten` v1)

The author's sync publishes public study data as JSON at `https://studium-autopilot.github.io/ecoba-daten/v1/`. The app reads it;
it never writes there. The contract is `FORMAT.md` in the data repo, published with the data
([on GitHub](https://github.com/studium-autopilot/ecoba-daten/blob/main/FORMAT.md)); this page says what the app does with it
where that matters to the export or to a student, and the conventions the app reads that `FORMAT.md` doesn't spell out.

The app ignores `unterlagen` (document names by checksum: the app keeps ILIAS titles) and `gruppen` (every exercise and
tutorial group is a series of `veranstaltungen`, `docs/calendars.md`). The export keeps publishing them for the Obsidian plugin.

## Fetch
`hinweis` is shown as plain text with the central status, never in notifications, widgets or on the lock screen.

## Reading
**Storing** (app): there are no mass-removal guards: the student's own state lives in separate rows keyed by id (`EventState`),
so a bad export only hides rows until the next good one. The export has its own limits on removals (`FORMAT.md` › Pflichten des
Exports).

## Parsing
- **Links:** every link the app opens must pass `isAllowedLink`.
- Tolerated where the meaning is clear (the plugin dropped these entries); dropped are only series that would give wrong sessions.

## Adapting v1
**Courses:** the kind is `art`'s, never the title's: the export names group courses as their teachers do ("Tutorium" for S100's,
B110's, B180's and S110's groups), while Alma types and titles them all "Übung" ("Übung zu Explorative Datenanalyse").

**Source groups:** `webseiten` (Philip's D97): the export publishes a website only while its daily check passes (it answers,
isn't a login page, its title still names the page).

## Relevance
Another department's Prüfungsanmeldung or Klausurphase never leaks into a student's calendar. The groups a student follows by
default are decided when read, not written as `followedGroup` rows (the student's own synced choices), so a change of programme
applies at once.
