# Central data (`ecoba-daten` v1)

The app ignores `unterlagen` (it keeps ILIAS titles) and `gruppen` (groups are series of `veranstaltungen`); the export keeps both
for the Obsidian plugin.

## Fetch
`hinweis` shows as plain text with the central status, never in notifications, widgets or on the lock screen.

## Storing
No mass-removal guards: the student's state lives in separate rows (`EventState`), so a bad export only hides rows until the next
good one.

## Reading
- A course's kind comes from `art`, never its title: Alma titles every group course "Übung".
- Default followed groups are decided when read, not stored as `followedGroup` rows, so a change of programme applies at once.
