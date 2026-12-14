# Screens

User-facing promises and non-obvious behavioural rules per screen. Exact layouts and labels live in `apps/mobile/app` and `apps/mobile/src/screens/`; visual rules live in `docs/design.md`.

## Across screens
- **Nothing on ILIAS or Alma gets lost:** every read item appears or links to ILIAS/Alma; unknown kinds render as "Eintrag" and are logged.
- **No silent clipping (`docs/design.md` › Line breaks):** titles and meta lines wrap at whole words or use shorter whole forms (widgets fall back to `…` only after shorter forms).
- **Single column on reading pages** (Termine, Prüfungen, Studium, module Lernplan, Karteikarten — Philip, 11.11.).
- **Unofficial cohort info (`unofficial` — Philip, 17.11.):** shown neutrally bound to the official value with tappable `ⓘ` (opening the explanation alert), or worded `"inoffiziell"` on non-interactive surfaces; never triggers notifications.
- **Lock screen privacy (AGENTS.md rule 10):** notifications and lock-screen widgets never show course, session, or assignment titles, rooms, mail subjects, or senders — only module code + kind (public central and own titles stay).
- **Required (`Pflicht`) dates** can never be hidden by calendar filters.

## Navigation and Refresh
- **≡** bottom right lists all pages flat (with collapsible **Module** and **Einstellungen**); details push, forms are sheets, no native page nav bars. Legacy routes redirect via `replacedPath` (`/stundenplan` → Heute, etc.).
- **Back:** on iOS/web, picking a page in ≡ moves it to the top of history without duplicates (Heute at bottom). On Android, top-level pages from ≡ sit on Heute (Back → Heute → exit); links inside a page return to that page on all platforms.
- **Pull to refresh (`ui/usePull.tsx`, `ui/syncNote.ts`):** one place for the whole refresh (Philip, 14.12.). On ILIAS/Alma pages the spinner only answers the pull and folds a moment after the note is up; `SyncNoteView` beside ≡ is up from the refresh's start to its end: "Suche nach Neuem …" with a bar that waits until ILIAS or Alma answers, then fills by how far the whole refresh is and never goes back, "Lade 3 von 12 …" once every folder it knows of is read, then "Aktualisiert · 12 Unterlagen geladen" or the problem with ✕/⚠ (VoiceOver hears every ending). The downloads never hold the page down (Philip, 24.11.). Mensa and Postfach, whose refreshes have no note, keep the spinner until the end and a red ✕ on failure. Only student-initiated refreshes show the note.

## First start ("Einrichtung")
One decision per screen (`screens/onboarding`): only applicable steps appear and count in the progress bar. Without Uni-Login, central dates work and university areas show a lock card.
- **Studiengang and Prüfungsordnung** (Philip, 12.12.): the picker lists each programme once, grouped by faculty in a tab with several; the PO step comes only where the study start leaves two POs (`docs/study-model.md` › Two POs), with the start's own preselected. Einstellungen › Deine Angaben offers the same choice.
- **"Mein Studiengang fehlt"** (Philip, 05.12.): requires a programme picked from the university's list, queues a Studiengang wish offline until connected, stores `OTHER_PROGRAMME`, and hides regulation-dependent pages (Lernplan, Prüfungen, Anmeldungen, Kontakte & Orte, grades/ECTS) instead of guessing; picking a real programme later restores everything.
- **Studiengang is picked, never typed (Philip, 12.12.: typed names brought requests for programmes Tübingen doesn't have):** "Mein Studiengang fehlt" and every Studiengang in "Fehlt etwas?" search the university's programmes (`packages/core/data/tuebingen-programmes.json`: the official directory, with its sources and date) and send the list's name, never another: a typed name an earlier version kept waiting offline is deleted unsent, and the student picks again. There is no free-text fallback. A programme the app has is marked and leads to its normal setup, never to a request: the catalogs alone decide what the app has, and `universityProgrammes.test.ts` fails when a catalog's name matches no list entry. Refresh the list by hand from the sources the file names; a degree no official page names stays "Master"/"Bachelor", never guessed.
- **Obsidian import (`obsidianLink.ts`, Philip, 30.11.):** reads `v=1` answers individually (dropping invalid ones, never carrying a password); skips already-answered steps; ignored once onboarded. Windows welcome also offers joining an existing relay space via consent + code.
- **Existing iCloud user:** fresh install waits up to 10 s for iCloud sync and skips onboarding if `onboarded: true`.
- **Demo mode (`docs/demo.md`):** username `demo` (any password) activates demo mode only on a clean install with no stored login or user data; elsewhere rejected.

## Heute
- **Head:** Berlin time greeting + first name (never clipped; drops to compact date / own line before shrinking ≤ 92%); date top right.
- **Notices:** eduVPN banner (`VpnNotice`) names only timed-out services while keeping cached data; central notice below it. Optional `AssistantReminder` card (every 14 days, never in demo or Windows) links to AI connector consent.
- **Layout:** iPad landscape puts week grid beside tabbed lists (Fristen 60 d, Termine 4 w, To-dos) in one non-scrolling screen when lists are folded (Philip, 11.11.). iPhone fits head, tiles, strip, and morning timetable on screen 1.
- **Tiles & Week:** "Nächste Frist" shows only mandatory/degree-relevant deadlines. Week grid has no module legend (every box names its module — Philip, 16.11.), one scale and one room format per grid. Quiet weeks list the week's open deadlines/exams/events. Missing tutorial groups prompt via `gruppe` picker (cancelled groups unpickable, cancelled ILIAS groups kept for Änderungen).
- **Prüfungszeit:** replaces the week when lectures ended and an exam is ≤ 6 weeks away; stands above the week during teaching weeks if an exam (not interim test, not done) is within ±1 week or spans today within 3 weeks.
- **Änderungen (`/aenderungen`):** counts unseen timetable and ILIAS changes (initial cancellations aren't news); timetable rows mark seen on leaving page.

## Termine, Prüfungen, Anmeldungen
- **Termine:** single-column month grid + selected day + Später + Vergangen (latest first). Semester phases sit on their own rail (Philip, 22.11.). Excludes ticked deadlines, active ILIAS group sign-ups, and other cohorts' exams.
- **Prüfungen:** single column in fixed order (season timeline with inline registration checklist when a window is upcoming/open — Philip, 05.12., then Fristen, Demnächst, period cards, Termin folgt, Vergangen, Prüfungsamt, Regeln). Alma "Belegungen" marks matching exams registered (`"laut Alma"`, non-toggleable) and lists unmatched/unknown entries under **Weitere Belegungen in Alma** so nothing is lost. Nachholtermin always requires separate registration; past registered exams without grades show "Ergebnis offen"; withdrawal deadlines show only on confirmed registered exams; exams of earlier-passed modules are hidden. Every rule cites its own paragraph/page.
- **Anmeldungen:** grouped by obligation ("Für dein Studium" / "Freiwillig") and phase ("offen" / "demnächst" / "vorbei") on a shared `WindowTimeline`; deduplicates twin central/event windows; hides the student's own ILIAS tutorial group sign-up (Philip, 05.12.).
- **Event detail & group dates:** "Erledigt" ticks off both halves of a central+ILIAS twin (`submissionTwins`) and all tutorial-weekday variants (`fuer`) together. "In Alma angemeldet" toggles module status (never on interim tests, passed/failed/recognised modules, or other cohorts' exams). Tutorial-weekday dates filter to the student's group (or list all marked `"je nach Gruppe"` when unknown).

## Unterlagen aus ILIAS
No standalone Unterlagen tab (Philip): module list/search live in Studium, new files in Heute → `/unterlagen/neu`, and each course's files on its module page (`/studium/<code>`) in exact ILIAS tree order (Philip, 06.12.).
- **Inline news tinting:** new files/versions/objects and edited texts are tinted `info` in place (no duplicate news section); folders with news auto-expand up to ~12 rows (otherwise show "Alle n neuen Unterlagen"). Mark-as-seen triggers only on opening a file/object or expanding an edit (cleared on leaving page — Philip, 11.11.); unopenable files stay new.
- **Search & pages:** in-module title search unfolds matching folders; Studium search covers PDF page text + all titles and reports result caps explicitly. Course page strips course passwords (`"(Passwort steht in ILIAS)"`) and links mail/ILIAS/web targets safely. Own files live in **Eigene Dateien** and survive sign-out.

## Studium
- **Planning focus (Philip, 05.12.):** shows ECTS column, status, grades, exam dates, and OP badge — never ILIAS "neu" badges.
- **Studienverlauf & Gesamtnote:** interactive semester journey with forecast warning if > regular study time. All grade averages **truncate** (never round) to ordinance decimals.
- **Module screen (`/studium/<code>`):** unified header + two parts (**Überblick** with Modulinfo link, and **Unterlagen** tree), side-by-side 5:7 on wide screens or tabbed on narrow screens (remembers last tab per device, defaults to Unterlagen). No Lernplan/Karteikarten duplication (Philip).

## Lernplan, Karteikarten, Postfach, Campus, Einstellungen
- **Lernplan:** module chapter-progress bars first (Philip, 05.12.), then standing, Heute (never empty while progress is due), rest of week, weeks link, modules. Single consistent `"überfällig"` rule everywhere; assistant plan changes show a quiet 7-day line with Rückgängig (never overwriting later student edits, no notification).
- **Karteikarten:** empty state offers 1-tap deck creation per current module (auto-drops empty decks on stray tap); **Gelerntes abfragen** checks learnt cards (Vergessen/Gewusst). Session progress counts cards done today (Nochmal doesn't inflate total). Assistant decks auto-import from consent 4 with 7-day Rückgängig (below consent 4, confirm/discard).
- **Postfach:** loads on open/pull only (no background fetch, no notifications). Plain text + links, system preview/share for attachments, reply-all omits own address.
- **Kontakte & Orte / Mensa:** degree-specific office hours; Mensa hours never look open when closed, consistent day folding across devices, allergen counter footnote.
- **Einstellungen:** Apple-Settings topic list; disabled rows greyed below controlling setting (Philip, 18.11.); Quellen und Interessen expanded by default; Abmelden deletes only synced downloads (never student-added/edited files or iCloud Drive); KI-Assistenten, Eigener Server, iCloud & Relay switches enforce consent-first rules; Obsidian colour set is default.

## Notifications and Widgets
- **Mandatory only (Philip, 22.11.):** only `Pflicht` central dates (for modules currently taken), ILIAS deadlines, Alma windows of student's courses, and own entries ring — never voluntary offers/talks/career/sport. Twin central+ILIAS deadlines ring once; tutorial-weekday sheets ring only the student's group (or earliest open date if unknown). Local schedule keeps 64 nearest on iOS; moved dates, timetable changes (next 14 d), ILIAS changes, and new documents ring behind their switches.
- **Android notifications (`native/expoNotifier.android.ts`):** one silent high-importance channel per switch, every notification forced `VISIBILITY_SECRET` with no public version (`withLockScreenNotifications.js`) so nothing shows on a locked screen under any system setting. Uses inexact alarms (no `SCHEDULE_EXACT_ALARM`/`USE_EXACT_ALARM`). Tracks "asked" state in `expo-secure-store` (excluded from backup) so restores re-prompt cleanly. Taps push target via `startLink.ts` without clearing task. No push / never add `google-services.json`.
- **Widgets:** Home (`Nächste Frist`, `Heute`, `Woche`, `Lernen`) and Lock (`Nächste Frist`, `Nächste Veranstaltung`, `Lernen`). Pre-fitted in `fit.ts` for Apple's widget dimensions (fixed serif size, no module legend on Woche, `"inoffiziell"` spelled out), timeline updated on refresh, date/theme change, and backgrounding.
