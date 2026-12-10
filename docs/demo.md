# Demo mode (`packages/demo`)

Runs the app without a real university login (App Review, simulator screenshots, web harness, tests). Every university request goes to an in-memory fake university serving invented ILIAS, IdP, Alma, Mensa, and Mail responses relative to the injected `Clock`. Nothing leaves the device except update checks, "Fehlt etwas?", and (if linked) invented demo study data to the AI connector (deleted on leaving demo).

## Turning it on
- **User name `demo`** (any password) in Uni-Login — App Review's demo account. Allowed only with no real login or user data; otherwise rejected. Leaving via "Demo beenden" or sign-out wipes demo data, files, and Keychain entries and returns to onboarding.
- **Screenshot / harness flags:** `-saDemo 1`, `-saDate YYYY-MM-DD` (e.g. `2027-02-08` for exam season), `-saNetwork slow|outside|offline` (web `--network`; activates after revision 2 publishes).
- **Real pipeline:** swaps only the transport, central snapshot (`packages/demo/data/central-v1/`), and in-memory `Mailbox`; throttles skip waits, while sessions, login policy, readers, ICS, and document sync run unchanged.
- **Revision 2 on first refresh:** syncs revision 1, marks older files seen, publishes revision 2, and syncs again so screenshots show tinted news, changed PDF pages, and 2 Alma changes immediately; survives kills mid-refresh and compares Alma only once so moving demo dates don't spam false changes.
- **Hand-added snapshot entries:** live central snapshot plus invented `belegfristen`, `abgesagt` groups (B180 group 7, S220 group 4), `inoffiziell` hints, and `bemerkung` so demo covers states real snapshots may lack.

## Web-Harness Variants & Scenarios (`expoDeps.web.ts` only — never in device or Windows builds)
- **`--demo worst` (`?saDemo=worst`):** longest/hardest strings (and `worst-long|two|hyphen|arabic|hebrew` first names).
- **`--demo edge` (`?saDemo=edge`):** rare states (central notice, group/duplicate deadlines, resit, opening-only registration, own vs central chapters, leech, extra Alma changes).
- **`--demo done` (`?saDemo=1&saStudent=done`):** finished student ("Regelstudienzeit vorbei", Zielnote reached/missed, empty Lernplan/Anmeldungen).
- **`--demo large` (`?saDemo=large`):** full-semester course size (~80 ILIAS files + 60 own files in S110, weekly S100 sessions).
- **Scenarios:** `--central paused|stale|bundled`, `--mensa down|broken|partial`, `--mail slow|no-copy|fails|empty|edge`, `--assistant-reminder`.

## Rules
- All data is invented (no real names, matriculation numbers, grades, or course passwords; `example.org` mail).
- Never syncs with iCloud or the relay; leaving demo triggers sync so real data returns.
- Pure TypeScript; deterministic PDFs/ZIPs (no timestamps, stable SHA-256).
