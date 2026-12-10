# Demo mode (`packages/demo`)

The app can run without a real university login: App Review gets a demo account, the simulator screenshots use it, and tests use
it. In demo mode every university request goes to an in-memory fake university that serves invented ILIAS, IdP and Alma
responses. Nothing leaves the device but the update check, "Fehlt etwas?" and, once the student (or App Review) links an AI
assistant in Einstellungen › KI-Assistenten, the demo's invented study data to the real connector; leaving the demo deletes that
link (docs/connector.md › The app side). Everything is relative to the injected `Clock`, so the screens always look current.

## Turning it on (app)
- **User name `demo`** with any password in the Uni-Login form, at the first start or in Einstellungen (any case, spaces
  trimmed). This is App Review's demo account; its notes live in App Store Connect (`docs/device-setup.md`).
- **`-saDemo 1`** (screenshot builds only, `src/ui/launchArgs.ts`) signs a simulator run in without typing. It signs in only an
  install not set up yet: one already in the demo keeps it. A refused `-saDemo` launch, and "Demo beenden" after one, show the
  first start, never an endless splash or the demo again. Uninstalling keeps the simulator's Keychain; the new database clears
  it (`docs/app-data.md`), so each install enters demo mode again.
- **`-saDate 2027-02-08`** (screenshot builds only) runs the app's clock on that day at the real time of day, the demo world with
  it: that date shows Heute in the exam season.
- **`-saNetwork slow|outside|offline`** (screenshot builds; web `?saNetwork=`, web-shot `--network`) moves the demo device once
  the fake ILIAS has published the second version (`demoPublished`, right after the first document sync): `slow` stays on campus
  but ILIAS and Alma answer late, as over a busy eduVPN tunnel, so a pull's sync note shows the rest of the run; outside the
  university network without eduVPN (`outside`) ILIAS and Alma time out while the IdP and the university's website answer, and
  the first refresh ends with the eduVPN notice over the data the first sync read; `offline` every host times out. A host that times out waits out the
  app's first-answer limit, as a real closed network does: about 15 s once the app hasn't heard from it for 5 minutes
  (web-shot `--clock 360000` lets the 5 minutes pass at once). The second version then never arrives: Heute shows "Keine
  Änderungen" and one new file fewer than the open demo. On the web a Uni-Login typed in the first start meets the same network.
- Then the app swaps its real transport for the demo transport, loads the demo student into its tables, uses the central-data
  snapshot in `packages/demo/data/central-v1/` instead of fetching, and shows "Demo" in Einstellungen. Everything else runs
  unchanged, so the demo proves the real code: sessions, throttles, the login flow and its policy, the ILIAS and Alma readers,
  the feeds, the ICS readers and the document sync. Only the throttles don't wait: the fake university needs no protection and
  nothing goes over the network.
- Allowed only while the app has no real login and none of the student's own data; the first-start answers alone don't count
  (App Review may tap "Später" first), and the demo student replaces them.
- "Demo beenden" in Einstellungen, or signing out of the Uni-Login in demo mode, deletes the demo data, its files and its
  Keychain entries and returns to the first start.

**What in the snapshot was added by hand.** The snapshot is a live export of the central data (its date in `manifest.json`) with
entries added by hand, which its JSON can't mark: `quellen.json`'s group websites (`webseiten`), in the export's shape, and these
invented ones, so the demo shows states the live data lacked:
- three enrollment windows (`belegfristen`): B290's exercise, E230's lecture (with an earlier, closed phase, so a tick on one
  shows the course "angemeldet" in the other), B180's Tutorium group 3;
- two cancelled groups (`abgesagt`): B180's Tutorium group 7, and S220's exercise group 4, which the demo student chose, so
  S220's group picker asks for another;
- the cohort's unofficial word (`inoffiziell`): S100's Thursday lecture in "Hörsaal 21 (Kupferbau)" on 19.11.2026, B180's
  lecture from 24.11.2026 on at 14:30, E230's Wednesday lecture cancelled on 25.11.2026, and the date "Fragestunde S100 Mathe"
  on 26.11.2026; the first three reach the week through the Alma timetable as well;
- Alma's remark (`bemerkung`) "Übung" on S100's Thursday lecture at 14:00.

**The first refresh brings revision 2.** A new demo syncs revision 1, marks the older files as opened, publishes revision 2
and syncs again, all in its first refresh (`publishDemoVersion`, `services/demo.ts`), so App Review and every screenshot see
the module pages' tinted news, a new version with changed pages and the week's two Alma changes from the start (with notifications allowed,
"Stundenplan geändert" rings). Later launches start in revision 2, so nothing flips back. The demo's dates and exceptions move
with the day, so it compares its Alma timetable only once, at the first read after publishing revision 2, and never tells a
central date as moved; any later comparison would report every date as changed. Killed during the sign-in or the first refresh
(App Review swipes the app away, the screenshot run relaunches it), the demo still ends in revision 2 with its changes: a kill
before the demo student is stored sets it up again at the next sign-in, one before publishing publishes at the next refresh,
one after it compares at the next Alma read. `state/appStore.killed.test.ts` kills it at each point.

## The fake university
It behaves as the measured university does (`packages/uni/fixtures/`), so the real login flow and readers run unchanged and
return `ok` for every page: the IdP and ILIAS, Alma, the university's website (the timeout probe's file alone) and the
Studierendenwerk's meal plans. The servers' own comments in `src/ilias/`, `src/alma/`, `src/website.ts` and `src/mensa.ts` say
what each answers.

## The demo Postfach
An in-memory `Mailbox` (`src/mail/`) with invented mails; nothing goes over the network and the app makes one per demo session.

## The demo student
Third study semester, Economics track: the first year passed except S100 (second attempt) and B180 (moved), the third
semester's modules running, B290 as Elective Studies with an own exam date that no central date repeats. `src/student/`
and `src/ilias/` hold the student's data, courses, files, deadlines and decks.

## Worst case (web harness only)
The text-fit sweep (`web-shot.mjs --fit --demo worst`, `scripts/README.md` › Web harness) needs the longest and hardest texts real
data brings, which the normal demo's short strings never reach. `?saDemo=worst` (web-shot `--demo worst`) adds them on top of the
normal demo (`src/worst.ts`); `worst-long`, `worst-two`, `worst-hyphen`, `worst-arabic` and `worst-hebrew` change only the first
name (`WORST_FIRST_NAMES`). Only the web build's `expoDeps.web.ts` passes it on (`AppStoreDeps.demoVariant`), so App Review and
the simulator screenshots never see it. It doesn't cover long ILIAS course, folder and file names or long meal names.

## Edge case (web harness only)
The verification map (`.claude/skills/verify-app/features/`) needs states real data brings now and then but the normal demo
never does, and whose facts App Review and the map's other lines must not see. `?saDemo=edge` (web-shot `--demo edge`) adds them
on top of the normal demo (`src/edge/`): a central notice, group-specific and duplicate deadlines, a resit date, a talk whose
registration names only its opening, E210's chapter list against an own one, a leech, and three more Alma changes. Only the web
build's `expoDeps.web.ts` passes it on: the device's `expoDeps.ts` never sets it and its `-saDemo edge` starts no demo
(`native/expoDeps.test.ts`, `ui/launchArgs.test.ts`).

It changes counts the normal demo's lines check (Heute on 16.11.: "Fristen 16", "7 Änderungen", Lernen "2 Std. 20 Min."; Termine,
Anmeldungen, Prüfungen, Lernplan, the B180 deck and Studium's S100 too), so no line of the map written for the normal demo runs
with `--demo edge`; a line that needs it says so.

## Finished study (web harness only)
The map's lines for a student who has passed everything ("Regelstudienzeit vorbei", the Zielnote "Erreicht" and "Nicht
erreicht", Lernplan without a module, Anmeldungen without a window). `?saDemo=1&saStudent=done` (web-shot `--demo done`) starts
the demo with another student (`src/done/`), everything else as the normal demo. It is no value of `saDemo`: the web build's
`launchArgs.web.ts`, which the Windows app runs too, would then start the demo for it. Only the web build's `expoDeps.web.ts`
reads `saStudent`, and only outside the Windows app (`native/expoDeps.web.test.ts`); it imports `@studium-autopilot/demo/done`
itself, so the device's bundle, which takes `src/index.ts`, never holds the student.

What the fixture shows is not always what the app intends:
- Studium's fourth and fifth semester read "30 / 33 ECTS" and "30 / 36 ECTS": the model plan puts the open SQ100's ECTS there as
  planned, and the SQ courses that earned the key skills count in no semester. A real student who enters their SQ courses and
  leaves SQ100 open sees the same; whether the app should count it so is a product question.
- Anmeldungen is empty because the fixture hides every registration window (`src/done/hidden.ts`). The app shows every student
  the windows of passed modules and of no module, so a real finished student sees the tutorial sign-ups of modules they passed.
  Whether a student who is done should see those, and S100's interim tests on Prüfungen, is a product question.
- Prüfungen's "Keine Prüfungen geplant." stays out of reach: it needs a calendar without an exam period ahead.

## Scenarios (web harness only)
States the demo never reaches by itself, one switch each, on top of any demo (normal, worst, edge or done), so the normal demo App
Review and the screenshots see stays as it is and no line of the map written for it changes. Only the web build's
`expoDeps.web.ts` reads the switches and passes them as `AppStoreDeps.demoScenarios` (`src/scenario.ts` says what each does);
the device's `expoDeps.ts` and `launchArgs.ts` read none of them (`native/expoDeps.test.ts`, `ui/launchArgs.test.ts`), nor does the
Windows app, which runs the same web build behind its bridge (`native/expoDeps.web.test.ts`).
- **`?saCentral=paused|stale`** (web-shot `--central`): the central data's emergency stop, or a manifest it can't read. Only after
  the demo's first sync (a stop at the start would leave the demo without central data), so a pull or a later refresh shows them.
- **`?saCentral=bundled`** (web-shot `--central bundled`, only without the demo): the web's central-data server serves the bundled
  snapshot (`native/webCentral.ts`), so the first start fetches it through the live code and asks the interests step. Without it
  the web is offline and the step is left out, which every other `--no-demo` line of the map assumes.
- **`?saMensa=down|broken|partial`** (web-shot `--mensa`): the Studierendenwerk's feed fails, from the first fetch on.
- **`?saMail=slow|no-copy|fails|empty|edge`** (web-shot `--mail`): sending slow, without its copy or refused; an empty Postfach; or
  one more mail without a sender and with a mailto link.
- **`?saReminder=1`** (web-shot `--assistant-reminder`): Heute's card asking to link an assistant, which the demo never shows.

## Real size (web harness only)
The normal demo's courses hold about 20 files each, so a page that grows with a course never shows its real length. `?saDemo=large`
(web-shot `--demo large`; `src/large/`, passed like the worst case and never seen by App Review or the simulator screenshots)
is the normal demo with S110 running at the size of a real course late in the semester (about 80 files in object groups and
folders, 60 of the student's own files beside them) and S100 with a session for every lecture week. Its own files are written by
the app after the first sync (`services/demoOwnFiles.ts`).

## Rules
- Everything is invented: no names of people (lecturers appear as chairs or not at all), no matriculation numbers, real grades or
  course passwords; mail addresses at `example.org`. Module codes and names come from the public catalog.
- The demo never syncs with the student's other devices (`docs/sync.md` › First start, demo, signing out): nothing of iCloud is
  merged into the invented data and nothing of it is written there. Leaving the demo syncs, so a student's data in iCloud comes
  back.
- Pure TypeScript; PDFs and ZIPs are built at runtime (`src/documents`) with fixed contents and no timestamps, so a file's
  SHA-256 stays the same across runs and days and the document sync sees no change that isn't one. The PDF writer refuses
  characters its font can't show.
- Size: the source is about 105 KB and the generated files are under 100 KB in memory (the real-size demo adds about 12 KB of source and
  60 KB of files, built only when it is asked for). The central snapshot in `data/central-v1/` belongs to the central-data
  package.
