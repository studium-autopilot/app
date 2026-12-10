# Screens

What each screen promises a student, the rules that hold across screens, and why a screen works the way it does. What a screen
shows, in what order, with which words and at what size is in its code (`apps/mobile/app`, `apps/mobile/src/screens/<area>`,
`apps/mobile/src/ui`), whose comments give the reasons for its layout choices; how things look: `docs/design.md`. German words in
quotes are the labels the app shows, quoted here where the wording is the rule.

## Across screens
- **Nothing on ILIAS or Alma gets lost** (AGENTS.md): what a page reads appears, or as a row that opens its place in ILIAS or
  Alma; a kind the app doesn't know is shown as "Eintrag" and counted in the refresh log ("2 Einträge einer unbekannten Art").
- **Text fits** (AGENTS.md, rules table; `docs/design.md` › Line breaks; `node scripts/web-shot.mjs --fit`): a title, name, room
  or label is not cut and doesn't break inside a word. Where it doesn't fit it wraps at whole words (a compound at its joint, a
  word at its own hyphen), takes a shorter form (a title without its brackets or subtitle, its first whole words, never ending on
  "und", an open quote or a compound's first half; a module's short name, then its code), or shrinks only as far as the eye
  doesn't see. A widget, which can't wrap a title on its own, ends one in "…" only after its shorter forms.
- **One column and one order on every device** for the pages a student reads down (Philip, 11.11.: no split iPad pages): Termine,
  Prüfungen, Studium, a module's Lernplan, Karteikarten.
- **The cohort's word** (`unofficial`, from the cohort's chat, `docs/central-data.md`) is shown neutral, bound to the official
  value it changes and marked ⓘ, never as the official change (Philip, 17.11.: "Mit Vermerk veröffentlichen, immer neutral"): a
  box keeps its colours and is never struck, ⓘ opens "Inoffiziell" with the official word; where nothing can be tapped (a widget,
  a notification) it says "inoffiziell" in words. What the chat says of a session never rings.
- **Modules in the week** (Heute's, the widgets') are named in every box by their short name, never by a legend of colours.
- **The lock screen** (notifications, lock-screen widgets) never shows course, session or assignment titles, mail subjects or
  senders (AGENTS.md rule 10): the module code and the kind; central and own entries keep their title, which is public or the
  student's own. Notifications name no room and no ILIAS title either.
- **Required dates always show**: the calendar's filter never hides a date marked Pflicht.

## Navigation
≡ at the bottom right of every page lists every page, each one tap away, Einstellungen among them as a page; the "Module" row
unfolds the semester's modules (`apps/mobile/src/ui/pages.ts`, `screens/shell/NavControls.tsx`, `docs/design.md` → Navigation).
Details push over the page that opened them, forms are sheets; no page has a native bar. A link to a page that is gone lands where
its content went (`replacedPath`): the Stundenplan on Heute, Unterlagen on Studium, a module's folder or Kursseite on the module's
page; `-saRoute` opens any path the way taps do.
Back leads where the student came from: on iOS and the web a page chosen in ≡ moves to the top of the history and is never in
it twice. Android keeps its rule for top-level pages: a page chosen in ≡ sits directly on Heute, back from it goes to Heute, and
back on Heute leaves the app. A link inside a page to a page of ≡ (Prüfungen's "Prüfungsamt und Hörsäle" to Kontakte & Orte)
opens it over that page on every platform, so back returns there, not to Heute.

## Pull to refresh
Heute, Termine, Prüfungen, Anmeldungen, Studium and a module's page (these two with a stored Uni-Login), the Mensa and the
Postfach refresh when pulled (`ui/usePull.tsx`, `pullPhase.ts`). The spinner folds once the refresh first read something from
ILIAS or Alma, not when the downloads end (Philip, 24.11.: through an 11-day catch-up the spinner held the page down, then let go
while the download went on unseen); the Mensa and the Postfach spin until their load ends. When nothing came, a small red cross
takes the spinner's place, VoiceOver says "Aktualisieren fehlgeschlagen" once, and the page springs back with what it had. The
**Aktualisieren** buttons show no cross: their line says what happened.

**Sync note** (`screens/shell/SyncNote.tsx`, `ui/syncNote.ts`): only a refresh the student asked for (a pull or Aktualisieren,
also one that joined a running refresh) shows what it does after that, at the bottom left of ≡, as Mail says "Lade 12 von 48", and
how it ended. A refresh that starts on its own (app start, foreground, background, sign-in) shows nothing. VoiceOver hears the
ending once; the note never takes a touch.

## First start ("Einrichtung")
One decision per screen (Philip, 11.11.), then the app (`screens/onboarding`, `onboardingSteps`). Only the steps that apply show,
and only they count in the progress bar. "Deine Angaben" lists the answers so far, each opening its step again, and never the
login. On an iPhone every step fits one screen at the default text size and its choices sit over Weiter in the thumb's reach; the
Studiengang step starts at the top, since its degrees switch lists of 2 to 10 rows and a list growing upward would move the
switch.

What a step stores and when: the Studiengang at once, since the catalog follows it (without a pick EcoBA); Vorname and Zielnote as
their step is left, each followed group at once; the place for the Unterlagen before the login, so the first documents land there;
Studienbeginn and Variante when the start completes. Without the login, documents, the ILIAS calendar and the Alma timetable show
a lock card and the central dates work. Nothing else is asked: the system asks for notifications the first time one is planned,
and widgets need no step.

### A programme the app doesn't have yet
Under the programmes, "Mein Studiengang fehlt" (Philip, 05.12.): the student must name their programme before Weiter (or a row of
"Deine Angaben") lets them on, and going on sends that name as a "Fehlt etwas?" request of the kind Studiengang. Unlike the sheet's
requests this one is kept on the device and sent at once or with the next refresh once there is a connection (Philip: "Save
offline and upload once connected"), so naming it is enough to go on; a refusal other than the receiver's limit isn't tried
again. The profile stores `other` (core `OTHER_PROGRAMME`, an empty catalog; an older app reads it as EcoBA), the request and the
name stay on the device.

The app then keeps what needs no regulations and leaves out what only they fill, rather than guessing from another programme:
- kept: Heute (deadline, semester, the cards due in Lernen's place), Termine, the documents (Studium lists every ILIAS course and
  group, with "Studiengang ändern"; its search stays), Karteikarten, Postfach, Mensa, Einstellungen;
- left out: the Lernplan, Prüfungen, Anmeldungen and Kontakte & Orte (≡ and every route to them, also a module's pages, lead to
  Heute: `ui/ProgrammePage.tsx`), the Studienverlauf, grades, ECTS and Zielnote, the Variante and the faculty's groups at the
  first start (Einstellungen › Quellen und Interessen still has them).

Picking a real programme later, in Einstellungen › Studiengang, brings everything back.

**Angaben aus Obsidian** (Philip, 30.11.: "I don't want everybody from Obsidian to have to onboard again"): the Obsidian
template's **Angaben übernehmen** opens the app with the student's answers in a link (`screens/onboarding/obsidianLink.ts`).
Anyone can craft that link, so only `v=1` is read, each answer is checked on its own and an invalid one is dropped without the
others, and the step it belongs to asks again. The link never carries a password; a `kennung` only fills in the login's
Benutzername, and the plugin sends none (any app or website can trigger its action, so no user name goes out). The first start
leaves out the steps the link answered; for a student already set up the link changes nothing (they land on Heute). The welcome's
**Von Obsidian umsteigen** asks the plugin for the link (Philip, 30.11.: whoever installed the app from Obsidian's call won't know
to go back); without Obsidian on the device the welcome says so and the student goes on. No line explains the button: no
instructions on screens. The Windows app's welcome also has **Ich nutze die App schon auf einem anderen Gerät** (on a wide window
on a line of its own under the two): a sheet with where the code comes from ("Richte den Abgleich zuerst auf deinem iPhone oder
iPad ein und gib hier den Code ein."), our relay's consent before the field (the iPhone's, worded for a device that joins:
`relayConsentParts("joins")`), the code field, which takes a pasted code in any spelling (`readJoinCode`), and **Zustimmen und
verbinden**, the store's join, whose steps the main process runs (docs/desktop.md › Sync relay). When the first sync brings a
finished first start from the other devices, the app opens on Heute; otherwise the sheet closes and the first start goes on. A fresh App Store install runs the binary's own bundle on its first launch (`docs/device-setup.md`), so
both work there only once a binary contains them.

A student who set the app up on another device skips the first start: a fresh install waits up to 10 s for that data in iCloud
(`docs/sync.md` › First start, demo, signing out).

**Demo** for App Review and screenshots: user name `demo` with any password at the Uni-Login switches every university call to the
demo transport and replaces the first start's answers (`docs/demo.md`). Only an install without a stored login or the student's
own data enters it (`mayEnterDemo`); elsewhere `demo` is a rejected login. Launch argument `-saDemo 1` does the same for simulator
screenshot runs.

## Heute
The dashboard: the head, the tiles, the semester strip, the week, the lists and the notices (`screens/today`, the week
`screens/shared/WeekCard.tsx` and `ui/`).
- **Head**, as Obsidian's (Philip, 11.11.: "Begrüßung mit Namen nach oben links angepasst an Tageszeit wie bei Obsidian. Datum
  nach oben rechts"): the greeting by Berlin wall time with the first name from Einstellungen, the date at the right. The greeting
  is never cut and the name never dropped: shorter date forms, then 92 % at most, then the name on a line of its own, broken only
  between its words or after its hyphen (Philip, 22.11.: beside the date "Marie-Christine" broke as "Marie-" over "Christine");
  where even the greeting's words leave the date no room, the date goes under it (`todayHead`, `TodayGreeting`).
- **eduVPN notice** (`screens/shared/VpnNotice.tsx`): while the last refresh found ILIAS or Alma closed to this network (outside
  the university without eduVPN; a server that hangs reads the same), Heute, Termine, Prüfungen, Anmeldungen, Studium and a
  module's Unterlagen say so above everything (a module's Unterlagen: its short form under the heading), naming only the
  services that refresh found closed, with **Aktualisieren** and **eduVPN im App Store**. The pages keep their last state under
  it. Under it on Heute, only while there is one, the central data's notice, nothing to dismiss.
- **KI-Assistent** (`AssistantReminder`; Philip, 05.12.): on a device that could link an assistant and hasn't, a card under the
  notices says what a linked one does, led by the text of the ILIAS documents (what students gain most), with **Assistenten
  verbinden** (the consent, as in Einstellungen) and **Später**. Either puts it away for 14 days (`state/assistantReminder.ts`).
  Never in the demo App Review and the screenshots see (web-shot `--assistant-reminder` shows it there), never in the Windows app.
- **iPad landscape**, as Obsidian's dashboard (Philip, 11.11. 19:25: "I like the Dashboard design way better with the timetable
  and Fristen etc next to each other"): the week beside the lists, in the common case one screen. The lists' panel never scrolls
  on its own (Philip, 11.11. 19:30: two columns that scrolled on their own disturbed him): it shows the rows that fit whole and "n
  weitere", which opens the list in place, the page then scrolling as one. The notices' two rows stand whatever they count, so the
  card doesn't change height as notices come and go.
- **iPhone**, at the density of Obsidian's dashboard on the same phone (Philip, 11.11. 16:16: "Bei Obsidian bekomme ich auf einer
  Seite alle wichtigen Infos"; benchmark `_Screenshots/2026-11-11 iPhone/obsidian-dashboard-1616.jpg`): the first screen at the
  default text size shows the head, the tiles, the strip and the week's morning.
- **Semester strip** (Philip, 11.11.): a cell per calendar week, its phases told apart by brightness first (`stripColours`).
- **Tiles**: "Nächste Frist" is the next deadline that matters for the degree, never an optional offer (a study, career or course
  date stays in the Fristen list).
- **Woche**, the app's timetable (Philip, 11.11.: "No extra screen for timetable needed, it is already big on dashboard"). No
  legend of the modules on any device (Philip, 16.11.: "I dont like the legend. There is enough space even on iPhone you just have
  to use the space well"): every box names its module by its short name (`docs/study-model.md` › Short names), and what a box says
  where its lines run out goes by what matters most: the name, then a change or later start, then the room, then the rest
  (`boxContent`). One time scale for the whole week and one form for every room of a week (`crowdedScale`, `roomStyleFor`). A week
  without sessions says what it is and lists every deadline, exam, event and registration window of its days but those the student
  is in or ticked off (`QuietWeek`, `weekAgenda`). Tap a session for its sheet (`screens/dates/SessionSheet.tsx`): one title,
  the module as every row names it, and the session's facts; no footer names the source. A series hidden there comes back in
  Einstellungen › Quellen und Interessen.
- **Übungsgruppe fehlt**: while a course of this semester has no group, the week offers the group picker (`gruppe`). A group Alma
  cancelled can't be picked; the student's own, chosen or ILIAS's, keeps its tick, and while two or more groups still run, the
  picker asks for another; with one, that group is in the week. ILIAS's cancelled group stays "laut ILIAS", with its cancelled
  dates, after the student picked another or "Besuche ich nicht", so Änderungen and the notification say it.
- **Prüfungszeit** (feature 25, Philip, 11.11.): from the end of lectures, when the plan week holds no session and an exam of the
  student's is within six weeks, a card of those exams and Lernplan › Heute takes the week's place (`examTime`). Demo:
  `-saDate 2027-02-08` (`docs/demo.md`). While the plan week has sessions (a lecture week, or after lectures a block course or a
  Fragestunde), the same card stands above the week once an exam of the student's (not an interim test, not done) is at most a
  week ahead or behind, or today lies between two such exams at most three weeks apart (P001: the winter's Haupttermin starts a
  week before lectures end). On a day of a break, in the plan week it starts or ends in, only an exam at most a week ahead
  counts: one written before the break doesn't keep the card into it. The week keeps its sessions, and the card stays while ‹ › page it. On
  a narrow layout it is the strip alone, with a row only for today's and tomorrow's exams, so the first screen keeps the week's
  morning; each pin names its exam's day ("Sa 30.") and opens it, and VoiceOver reads its time too. A state the rows share
  stands once in the card's head only when every exam has a row. Demo: `-saDate 2027-01-29`.
- **Lists**: Fristen (next 60 days), Termine (next 4 weeks; events only today and tomorrow) and To-dos, with the same windows and
  counts on every device.
- **Änderungen** (feature 27; Philip, 11.11.: an important change must never go unnoticed): a row counts what changed since the
  student last looked, the timetable's changes and ILIAS's, and opens **Änderungen** (`/aenderungen`). A cancellation or room
  change the timetable had from its first read is no news: the week shows it. There, the timetable's rows count as seen once the
  student leaves the page, ILIAS's as on a module page (its Unterlagen's tinted rows). Beside it **Neue Unterlagen**.

## Termine, Prüfungen, Anmeldungen
Three pages (`screens/dates`). Each starts with the eduVPN notice (Heute) while the last refresh found ILIAS or Alma closed; the
ILIAS deadlines and windows, the Alma timetable and Alma's "Belegungen" stay as last read.
- **Termine**, one column on every device as Obsidian's page (Philip, 11.11.: no split on the iPad): the month, then the selected
  day's dates, "Später" and "Vergangen". A label in the month takes two lines at most, so the day's list stays on the first
  screen; three lanes where the month still leaves the selected day's first rows on the first screen, else two (`laneCount`;
  orchestrator, 12.11., Philip may overrule it). On a phone each kind is a mark in a fixed slot and shape, so place and form tell
  it where two colours look alike; untitled bars and "+5" told a student nothing. **Phases** lie under the days, not among the
  dates (Philip, 22.11.: "Klausuren und Semesterferien eindeutig"; `docs/design.md` › Phases of the semester), and take no lane,
  slot or "+n" from the dates. What the month leaves out: a window between its opening and closing day (Anmeldungen draws
  windows), a ticked deadline, the sign-up window of an ILIAS group the student is in, and an exam that isn't the student's
  (`notStudentsExam`, Prüfungen' rule), which no list of Termine shows either; VoiceOver counts a day's dates as its list gives
  them. Teaching (an exercise start, a room change, a session) is not in the calendar: it lives in the week and on the module.
  "Vergangen" puts the latest end first, each day once (Philip, 16.11.). Without a Uni-Login the lock card comes after the lists,
  never between the month and the day. The filter (`TopicSheet`) hides topics and follows groups, and Heute, the reminders and the
  widgets follow it; required dates always show.
- **Prüfungen**, one column and one order on every device (Philip, 11.11.; review O1: the iPad had the periods first, the iPhone
  "Demnächst"): the season timeline, "Fristen", "Demnächst", one card per exam period, also one without exams of the student's,
  "Termin folgt", "Vergangen", "Prüfungsamt und Hörsäle", "Regeln". What sits side by side differs in brightness, not only hue
  (≥ 3:1 in light and dark, `examColours`). **Anmeldung first** (Philip, 05.12.: "the Anmeldungen für Prüfungen prominently on
  the Prüfungen screen"): while a period's window is coming up or open, the season card's lower part is its checklist
  (`registrationChecklist`): the sitting's modules, the exams the period lists and those still without a date (the
  Haupttermin's "Termin folgt", the Nachholtermin's failed or chosen ones), each with one tap for "In Alma angemeldet", the exam
  page's switch and the same patches, so both say and change the same; an exam's own window where it isn't the period's; the
  menu path in Alma on screen, "keine automatische Anmeldung", that chairs' windows may differ, for EcoBA alone the
  Spezialisierung, named as the department's slides; **In Alma anmelden** (the start page: no documented deep link) and **In
  Alma prüfen** (Belegungen) while it is open. The head's count is the checklist's. **What Alma says** (U7): an exam Alma's page
  "Belegungen" lists as "zugelassen" or "angemeldet" is registered on Prüfungen, its checklist row ticked "laut Alma" (with the
  day of the read when it isn't today's) and not a switch, since what Alma says isn't the student's to undo; the student's own
  tick still counts where Alma lists nothing; the rows of modules still without a date ("Termin folgt", a Nachholtermin's due
  modules) say "angemeldet" for it too. Alma's entry goes to the exam of its module and semester whose day it lists, or
  whose period holds that day (`almaEnrollments.ts`); another status shows in Alma's word. "nicht angemeldet" only where the
  page could hold the exam's registration nowhere else: every entry is another module's and no unit is of a kind the app
  doesn't know. What no exam takes, and every unit the app doesn't model, stands under **Weitere Belegungen in Alma**, each
  opening Alma: nothing on the page gets lost. A period's card offers In Alma anmelden while
  its window is open, the checklist isn't showing it, and an exam isn't registered (or the period has none of the student's).
  Once its window has closed with an exam still to write, or a module due there, not marked registered, the card says the one
  way left (a written application to the Prüfungsausschuss, before the exam) and leads to the Prüfungsamt. **Fristen**: every dated decision
  in date order with its countdown, from today on: each shown window's last day, an exam's own window the student still needs,
  each registered exam's last day to withdraw, and the Nachteilsausgleich where the general part dates it, for the next exam it
  is still ahead for. A **Nachholtermin** always needs its own registration (BRPO/MRPO § 26 Abs. 1) and lists the modules due
  there before its date is out; the app never says a first attempt may be taken there (unconfirmed). **After the exam** a
  registered exam without a result says "Ergebnis offen" and opens the module's status for the grade, also an undated module
  registered for a sitting whose period is over; a module whose exam this semester was written never waits under "Termin
  folgt". Every rule line names its own paragraphs and pages (`RuleList`; review,
  11.11.: sources pooled under a group left it to guessing which backs which line), and an unconfirmed one says "geschätzt". The
  last day to withdraw stands only on a registered exam, never for an estimated date or a rule not confirmed for the programme. An
  exam still ahead of a passed or recognised module is left out, and so is one of a module passed in an earlier semester once
  written: another cohort's date, never "bestanden" with the old grade (`doneInEarlierSemester`); the rule keeps every exam it
  can't be sure of (no semester given, one the student entered or ticked, a later attempt). Termine and the module page leave out
  the same.
- **Anmeldungen**: the windows by phase, so nothing open sits below something closed ("Für dein Studium" and "Freiwillig", each
  "offen", "demnächst", "vorbei"), each drawn on one time axis shared by the page (`WindowTimeline`). Where to register is the
  deadline entry's place, never an event's venue. A window that names only its opening closes with the event it is for, on every
  page (`Registration.closes`). One window under two titles (the central data's "Anmeldefrist …" and the event's "Anmeldung bis
  …") is one row (core's `registrations`, which the reminders use too). A window the student is in (one ticked "Erledigt",
  another of the same Alma course, Alma's beside their ILIAS group's) carries "angemeldet", never rings and never turns amber. The
  sign-up of an ILIAS group the student is in has no row of its own: ILIAS shows it to the group's members only, so the page
  listed their own tutorial group and none of the others (Philip, 05.12.: "Entweder alle oder keine"). Their group stays in the
  week, the group sheet and the module's ILIAS folders.
- **Event detail** (`EventDetailScreen`): **Erledigt** on deadlines and exams takes the date off Heute, the reminders, the widgets
  and the month; Termine's lists keep it as "erledigt". One submission from the central data and ILIAS (`submissionTwins`) is one
  tick, and so are a sheet's dates "je nach Gruppe": on for all, and off clears them all, also those a later pick hides. "Quelle
  öffnen" only for a link on the allowed domains. An own date is edited and deleted here; any other is hidden with "Ausblenden"
  and Rückgängig. **In Alma angemeldet** (`almaRegistration`) above it on an exam of a module still ahead and not written: the
  student records that they registered in Alma (the app registers no one and can't see it), and the module turns "angemeldet"
  for that sitting through its status, so Prüfungen, Heute, the module page and Termine say it; no new field. A failed module's
  registration is its next attempt, and a Nachholtermin becomes its sitting. Off puts back what the module was when the switch
  went on during the same visit; otherwise a retake goes back to the attempt that failed and a first try to "läuft". A passed,
  failed or recognised module is never changed by it. Not on an interim test (the module's registration doesn't cover it), an
  exam without a module, another cohort's (`notStudentsExam`) or after a failed third attempt; on an estimated or inoffiziell
  date it shows, as Alma registers for the module's exam. The module page's Status stays the full control.
- **Dates per tutorial weekday** (central `fuer`: a Tutoriumsblatt due a day and a half before one's tutorial): every list, the
  month, Heute and the widgets show only the date of the student's group, the one the week keeps; with "Besuche ich nicht" none.
  While no group is known (or Alma cancelled the student's, or has groups on two weekdays) every weekday's date stays, marked "je
  nach Gruppe", so three rows of one sheet explain themselves, and the date offers the group picker (`docs/central-data.md` ›
  Relevance).
- An ILIAS deadline is titled by its assignment, a peer-feedback deadline "Feedback: …" wherever an event's title stands
  (`eventTitle`).

## Unterlagen aus ILIAS
No page of its own (Philip: "wofür extra Unterlagen Seite?"); each of its jobs has one home: the module list and the search are
Studium's, "n neue Unterlagen" Heute's, a module's folder, Kursseite, lock card and refresh line the module's page, and courses
without a module Studium's "Weitere Kurse und Gruppen in ILIAS" (`screens/documents`). Files live in
`Documents/<Code> <Module>/<ILIAS folders…>/` and show in the Files app ("Auf meinem iPhone › Studium Autopilot";
`docs/documents.md`).
- **Rows** of every ILIAS list never cut their title.
- **On the module page** the Unterlagen are **ILIAS's folder tree** (Philip, 06.12.: students who only know ILIAS find their files
  where ILIAS has them; `ModuleTree`): the Kursseite first, as ILIAS shows the course's page on top, then the folders, files and
  ILIAS objects in ILIAS's order, the course's sessions as one node "Sitzungen" at their place (opened: the session to open now,
  every one with something new, and "Alle 14 Sitzungen"), the student's own files, and last **Weiteres**. A folder opens in place,
  a step in with a guide line; which are open is the screen's, never stored, and they and the search outlast a switch to
  Überblick and a turn of the iPad. Inside a folder the app's help stays: a numbered
  series of folders latest first, the solutions after the sheets. A line above it only while there is something to act on (a
  running refresh, its problem, the short eduVPN notice); Aktualisieren and Datei hinzufügen are in the page's ⋯ menu.
- **What is new is tinted where it lies** (Philip, 06.12.: "looks better where the rows with changes are highlighted instead of an
  extra section"): a new file or version, a new ILIAS object, an edited description or page text, on the soft `info` tint with
  its words ("neu", "neue Fassung", "Text geändert" with the changed sentence), and a folder that holds such a thing says "n neu".
  A page text the teacher emptied (the Kursseite's or a folder's) keeps its row, struck through, until that is seen. A new folder
  counts by what is new in it, or as one new thing where nothing is (empty, or only a link), so one inside a closed folder is
  still counted and tinted there.
  Folders that hold something new open by themselves, in the order a student reads (`readingFirst`), while the rows they show
  fit about twelve (decision 2: a course that uploads 28 files at once would otherwise fill three screens); past that they stay
  closed and tinted, and while any new file is out of sight the tree begins with "Alle 28 neuen Unterlagen", which opens the
  course's page of them. What opened by itself stays open while the page is shown (a folder closing as its file is opened would
  pull the rows away under the finger); once nothing is new, the tree is plain again.
- **In S100 suchen**, above the tree: it narrows the tree to the titles that hold every word typed, under their folders, the way
  the document search folds words ("ubung" finds "Übung"); every session and what "Weiteres" holds count too. The folders on the
  way to what was found stand open and don't close on a tap; one found by its own name opens and closes as ever. Titles only: the
  PDFs' text is Studium's search.
- **A folder's screen** (`/unterlagen/<id>`, from Heute, Neue Unterlagen and the search; `FolderByKind`): the folder by need,
  nothing left out (Philip, 11.11.: dense, and nothing important unnoticed): the sessions, the folders and files in ILIAS's
  order, the material that opens ILIAS, and last **Weiteres** for what is rarely needed (Philip, 30.11.: "Stuff that's Never
  needed needs to be hidden in Info section or sth"): places one visits now and then, folders with nothing to open, files ILIAS
  no longer lists. A folder the sync hasn't read yet says so with **In ILIAS öffnen**, never "Dieser Ordner ist leer.", which
  only a read folder with nothing in it says; the tree's notes say the same. A session's room comes from the Alma timetable only
  where every overlapping event that day names one room, never a guess (`sessionRoom`).
- **When something new is seen** (Philip, 11.11.: "bis man ausklappt"): an edit once expanded, a new object once opened (one
  ILIAS lists without a link: once tapped; a folder once it stands open, by hand or by itself), a file once opened in the viewer
  or marked as read. Nothing else sees a change: one
  never expanded stays marked. What was expanded goes when the student leaves the page, so nothing vanishes while it is being
  read. A file that won't open on this device stays new. The tint goes exactly when the word does.
- **Search** (Studium's) over the page text of downloaded PDFs and every title: nothing is cut silently ("und 4 weitere", "Die 50
  besten von 73 Treffern", the page limit said in words; `searchText.ts`).
- **Neue Unterlagen** (`/unterlagen/neu`): by module or course, the last to arrive first, by when the file or its new version was
  fetched, not ILIAS's date (`newDocuments`).
- **Kursseite**: what teachers wrote above the files, its links tappable where they stand. A cut-out course password reads
  "(Passwort steht in ILIAS)". An e-mail address opens a new mail to it in the Postfach (only the address: the student writes and
  sends); a link to a folder the app shows opens it in the app; every other link opens in Safari.
- **Eigene Dateien** (feature 13): what lies in the module's folder but not from ILIAS, added with "Datei hinzufügen" or in the
  Files app, on its own page; they are the student's and stay theirs (Einstellungen › Uni-Login: Abmelden).

## Studium
`screens/study`. One column on every device (Philip, 11.11., on the iPad's splits: "Alle"). The magnifier on the title's line
opens **Suche** (Philip, 12.11.: "Suche muss woanders hin", the full-width field stood over the Studienverlauf): every catalog
module whose code or name holds the words, also those outside the plan (the way to plan a Schwerpunkt module), and with the
Uni-Login the documents found.
- **A page for planning** (Philip, 05.12.: "Dieser Bildschirm ist nur für Studium planen also den studienverlaufsplan anschauen.
  Module sollten hier nicht anzeigen das es neue Texte gibt. Stattdessen die relevanten Infos für Studienplanung wie ects klar
  formatieren"): nothing on Studium says what is new in ILIAS ("3 neu", "neue Fassung", "Text geändert", an edit under a row),
  not the semester's rows, the Teile, the search or "Weitere Kurse und Gruppen in ILIAS"; Heute, Unterlagen, each module's
  "Neu und geändert" and the notification say it. A module row (`moduleRowParts`) carries the ECTS on the right, never cut,
  so a semester's rows read as a column of its sum (at the accessibility sizes they lead the line under the title: a column
  beside the text left the titles too little room); under the title the status where it isn't open, a passed module's grade
  beside it ("bestanden · Note 1,3", where it belongs to the status, the ECTS column staying one kind of number), the running
  semester's exam as a plain date (no "in n Tagen": that is Heute's), "OP" where the module counts for the
  Orientierungsprüfung, and the full name last. Nothing in the row is cut: the line takes the lines it needs.
- **Studienverlauf** (Philip, 11.11. 17:05: the Studienreise from Obsidian, "interaktiv und der User sieht, wie er vorankommt"):
  the semesters as stations, the milestones as diamonds, the degree as the goal (`JourneyPath`, core's `journeyStations`). Where
  the forecast needs more semesters than the regular study time it says so in `warn` and the goal moves; at most four extra
  stations, but always up to today's semester.
- **Gesamtnote**: every average (the Gesamtnote, the groups' means, the mean still needed) is cut after the scale's decimals,
  never rounded (`averageGrade`, also on Heute's tile). Where the ordinance doesn't say outright that the cut holds for the
  Gesamtnote, the rules line says so.
- **Module screen** (`/studium/<code>`), the one place for a module (Philip, 11.11.: every way to a module leads here, as each
  module note did in Obsidian), with only what a student needs week by week on it (Philip, 30.11.: "too much info on page and
  screen gets absurdly long. Page should have everything the student really needs. Stuff that's Never needed needs to be hidden in
  Info section or sth"; 12.11.: "crazy long, not structured and no visual hierarchy"; `docs/design.md`, Levels of a page). One
  header (Philip, 13.11.: "This section need to get unified into one header and avoid redundant or unnecessary info"): what the
  module stands at, on a passed module never another cohort's exam of a later semester. Then two parts (Philip, 06.12.):
  **Überblick** (Als Nächstes, the own courses of SQ100, the row to **Modulinfo**, `/studium/info/<code>`, what a student looks up
  once or twice a semester) and **Unterlagen** (the tree, above). Side by side where the window has the room, Überblick 5 :
  Unterlagen 7 ("Überblick and Unterlagen makes sense as columns"; the tree is the longer part); in one column a switch under
  the header, "Unterlagen" with a badge of what is tinted inside. The switch opens on the part the student used last, on any
  module, on this device only (not synced: it is how this screen is held, not the student's data); the first time on the
  Unterlagen, what students open the page for. No Lernplan and no Karteikarten on the page (Philip: "redundant, not needed"):
  both are ≡'s. A thing stands once on the page; the session the lead card leads into also stands where ILIAS has it, inside
  "Sitzungen", which is no repeat now that there is no list of news. "Diese Woche" opens what a cell of the
  week plan names only where exactly one file, else one folder, of the course carries that name; anything else stays text
  (`namedDetails`). Modulinfo has no strip of the semester's weeks: they are Heute's (Philip, 17.11.). What a student does now and
  then is in the ⋯ menu.

## Lernplan, Karteikarten
`screens/learning`; the plan's rules: `docs/learning.md`.
- **Von deinem Assistenten** (`docs/learning.md` › Changes from an AI assistant; `AssistantChangesLine`): after a linked assistant
  changed the plan, a quiet line on Heute and atop the Lernplan for 7 days or until OK says what it changed, counting only what a
  change moved. **Rückgängig** undoes only what the line showed and only where it still holds the assistant's value; what the
  student changed since stays, and the toast says so. No notification, nothing on the lock screen.
- **Lernplan**, ranked by size and place (Philip, 12.11.: "No visual hierarchy. Worst screen right now. Obsidian one was
  better."): first a bar per module of this semester, a block per chapter (Philip, 05.12.: "selbst auf dem iPhone sofort
  erkennbar wie weit in allen Fächern"): a chapter turns green once understood, in any order, and a line marks how many chapters
  the plan wanted understood by today, those due before today; then where the student stands, then Heute, then the rest of the week, then the weeks ahead, then the modules. **Heute** is
  never empty while the plan expects progress; a checked row stays in its place, checked. **One rule for "überfällig"** on every
  page (the headline, the module rows, Heute, Nachholen, the weeks, the strip, the module page): the chapter fell due before this
  week, its lecture is reached and its material there, and it isn't understood. A chapter the plan expected partly done by last
  week but due later is not overdue. No chapter stands twice for the same work (`restOfWeek`); the reason a group is due stands
  once in its label, not on every row. **Stunden je Woche** is a row to its own page, no chart of the weeks on the Lernplan
  (Philip, 17.11.). Its marks part by state, never by module colour: five module colours can't stand 3:1 apart, and their tints
  read as one grey in dark mode (Philip, 12.11.: "the visualization isn't clear enough it confuses"). Past weeks aren't drawn:
  what they left open is the catch-up. Deadlines stay on Heute and Termine.
- **Chapter-list sheet** (`/kapitel`): a line with the same title, or renamed in its place, keeps its chapter and tick; leaving
  out ticked chapters asks first, and the toast has Rückgängig.
- **Karteikarten**: a deck an AI assistant sent that came in on its own shows a quiet line for 7 days or until OK, with
  **Rückgängig**, which removes the deck (`DeckArrivalsLine`); below consent 4 a deck waits in "Von deinem Assistenten" until the
  student takes it over or discards it (`docs/connector.md` › Inbox; Verwerfen asks first). Nothing of a deck reaches a
  notification or the lock screen. Without decks, every new student's first look: a row per module of this semester makes its deck
  in one tap, and a deck left without a card goes again (Philip, 24.11.: a stray tap left an empty deck); no explaining sentence
  (Philip's iPad photo 12.11.: two thirds of the page stood blank). A deck's cards for today read the same on every page
  (`cardsForToday`). **Gelerntes abfragen** (under Lernen's line, beside it on the iPad, and on a deck) asks learnt cards, which
  Lernen no longer brings (`docs/learning.md` › Learnt and the check): on Karteikarten all of them or one module, from a menu once
  two modules have any. Under it the learnt and wackelig cards and one sentence of what a check does (Philip, 05.12.: "Abfragen"
  alone beside Lernen didn't say what it was for).
- **Learning session**: the progress counts a card once it is done for today, so Nochmal never moves the total. Under a rating
  that makes the card learnt stands "gelernt" instead of a time. Abfragen has Vergessen and Gewusst only, and ends with how many
  went back to Lernen. At the daily goal
  (Lernoptionen › Tagesziel), with cards left, the session asks whether to go on, once per session; a session started after the
  goal doesn't stop at it. A deleted card comes back with its Lernstand through Rückgängig.

## Postfach
The uni mailbox (`docs/mail.md`, `screens/mail`), loaded when the page opens and on pull; nothing in the background, no mail
notifications. Pulling loads again, as in Mail: Obsidian's "Aktualisieren" button was for a page that can't be pulled.
- A mail shows its text with its links, no images and no HTML layout (Philip, 11.11.: "HTML anzeigen später").
- An attachment opens in the system preview, whose share button reaches the Files app and other apps (Philip: "ansehen, teilen").
- **Neue Mail** (`/mail-neu`): a reply to all leaves out the student's own address; "Senden" checks Von, An and the addresses
  first; a problem keeps the sheet open with what was typed and says it in one sentence.
- Without a login, or after the university refused it, the lock card.

## Kontakte & Orte
The portals, pages, offices and buildings a student looks for in the first semester (`docs/campus.md`,
`screens/campus/ContactsScreen.tsx`); Obsidian's "Kontakte & Links" is the benchmark. Tiles on an iPad as many to a row as leave
every word whole, rows on a phone (two tiles to a row broke every title); on a phone the offices come first. An office's hours are
those for the student's degree, today's in the accent.

## Mensa
The chosen canteen's plan (`docs/mensa.md`, `screens/campus/MensaScreen.tsx`, no plan's words in it, the meal and status words in
`mensaText.ts`). The hours line never reads as open when it isn't ("Geöffnet 11:30–14:00" at night read as open now, review o4),
and a cafeteria's warm meals never run past its closing. One rule for the days on every device (review o4: the iPad showed every
day open, the iPhone all but the first folded). The footnote says that the allergens at the counter are binding.

## Einstellungen
Grouped by topic as Apple's Settings are (Philip, 18.11.), one page (`screens/settings`, `topics.ts`). A row that can't be used
right now is greyed and doesn't react, under the setting that blocks it (Philip, 18.11.). At the foot "Kein offizielles Angebot
der Universität Tübingen.".
- **Quellen und Interessen**, everything in sight (Philip, 18.11.: "already folded out"): the topics and the groups of
  `quellen.json` with their channels; a group opens a row per website of it (Philip, 20.11.: "website link needed maybe several
  need to be checked"), opening only on the allowed hosts. No Instagram names: Instagram stays a channel.
- **Mitteilungen**: on only once iOS allowed them; three switches for the changes and news that ring. Heute's rows and Änderungen
  show the changes and documents either way.
- **Uni-Login**: one sentence per result of a new login; a login tried while ILIAS is closed to this network stores, locks and
  pauses nothing. **Abmelden** asks first and deletes the downloaded documents, never what the student put into the app's folder
  or edited there; in iCloud Drive nothing is deleted.
- **KI-Assistenten** (`docs/connector.md` › The app side): nothing leaves before the consent; the guide's code is shown with
  "Studium Autopilot fragt nie per Mail, Chat oder Telefon danach."; when the device can't keep a new link or seal its first data,
  the link is taken back. A new connection raises an alert once per launch ("Warst du das?"), and one that ended unseen is told
  with the warning that someone used the code. The vendors' menus move: their labels live in `screens/settings/assistantGuide.ts`,
  taken from their German help pages; update them there. **Anmeldung bestätigen** (`/ki-bestaetigen`, opened from the connector's
  page): names who asks exactly as that page does, warns to tap Nein for a link someone sent, then Ja or Nein (`docs/connector.md`
  › Approving in the app).
- **Unterlagen und Daten**: where the documents lie (a tap on the other place moves them); "Eigener Server", off by default
  (`docs/mirror.md`); "Deine Daten" across devices (`docs/sync.md` › Switch), not in the demo: iCloud's switch, and under it "Über
  unseren Server abgleichen" with the sheet `/abgleich` (consent, set up, code, devices; `docs/sync.md` › The relay's switch); the
  refresh log (`docs/app-data.md` → Refresh log).
- **Darstellung**: **Farben wie das App-Symbol** replaces the Obsidian template's colours, which every device starts with
  (`docs/design.md` → The Obsidian set), with the icon's cobalt; kept per device and when the demo ends.
- **Fehlt etwas?**: a wish to the developer without a name. Studiengang sends only the missing programme, never the student's own
  (Philip, 16.11.). Nothing is queued: what didn't go stays in the sheet. Only "Mein Studiengang fehlt" waits for a connection
  (First start › A programme the app doesn't have yet).

When the database can't be opened, the app shows a centred message instead of the pages (`StartFailure`).

## Notifications
Only what the student must do or attend rings (Philip, 22.11.: "only relevant notifications … everything that's mandatory", not
"random Frist Ende of a study sign up"; `isMandatory`, `remindsStudent`, `writesExam` in `core/study/exams/reminders.ts`): central
dates marked Pflicht that aren't voluntary (an exam without a `thema` counts, so a slip in the data never silences a Klausur), the
student's ILIAS deadlines, Alma's windows of their courses and their own entries. A central date of a module rings only while the
student takes that module in the date's semester, and so does an exam: a third-semester student who never entered the first
semester's grades isn't reminded of its exams. Every offer (talks, career, scholarships, courses, sport) and anything voluntary
stays on the screens and never rings, whichever groups the student follows. Besides the dates, new documents ring after a
background refresh: one notification naming each module with news, behind the switch "Neue Unterlagen" (`notifyNewDocuments`).

Reminders are planned locally on every refresh and after the student changes dates (`services/notificationPlan.ts`, which names
the times); iOS keeps 64, so the nearest come first. Each date rings once as what it is: an event with a registration window only
as a registration, one window under two titles once, and a ticked one ("Erledigt") no more, nor any other window of its Alma
course. A registration window rings never before 08:00 and never once it has closed.

**One submission from two sources** (`submissionTwins`): a central Pflicht deadline of a module and the student's ILIAS submission
of that module due the same day at the same time ring once, by the central title, which is public, or by ILIAS's when the central
one is only the cohort's word. Only such a pair counts: two ILIAS sheets due together, or two central dates, each ring. The
central title must name a submission and both titles the same sheet number or neither, so a tick never silences another sheet. A
tick on either half counts for both, in the reminders, Heute, the widgets and the month; Heute and Termine list both. A sheet due
per tutorial weekday rings only the group's date; while the group isn't known, only its first open date (a reminder too early is
never one too late; `firstUnsure`); a tick on any of its dates ends the sheet's reminders.

**What a notification says** (`services/notificationText.ts`): the module code and the kind, never a course, session or assignment
title, an ILIAS title or a room; central and own entries keep their title, without "(freiwillig)". ILIAS's end of the day reads
"bis 24:00": "Mitternacht" after "morgen" could mean the night before, and 23:59 isn't the deadline. A date from the cohort's chat
rings with "(inoffiziell)".

**On Android** (`native/expoNotifier.android.ts`) the same plan and texts ring, with what Android adds kept as private as iOS's
lock screen: one channel per switch of Einstellungen › Mitteilungen (Fristen und Prüfungen, Ausfälle und Raumänderungen,
Änderungen in ILIAS, Neue Unterlagen), and every notification is secret: a secure lock screen shows none of it, under every
lock-screen setting of the student's, and the shade shows it whole after unlock, close to iOS's default (previews when
unlocked). The app's native part sets it (`plugins/android/withLockScreenNotifications.js`), since the notification's own
visibility decides: Android ignores the lock-screen setting an app asks for a channel and leaves it to the student. Private with
a neutral public version was rejected: Android's default lock-screen setting shows a private notification whole, so the public
version would protect only a student who hides sensitive content; neutral text in every notification was rejected because it
loses what the reminder says. They are silent banners, as iOS's.
Reminders run on inexact alarms: the app declares no exact-alarm permission (`SCHEDULE_EXACT_ALARM` is special access, off by
default from Android 14, that the student would have to grant in the system's settings; Google Play allows `USE_EXACT_ALARM` only
to alarm and calendar apps), so one may come minutes late, at most an hour (Android's bound for an inexact alarm); a reboot keeps
them (expo-notifications' boot receiver). Android 13 and later ask for the permission at the moment
iOS asks; a refusal shows as "In den Android-Einstellungen ausgeschaltet", and the row opens them. Android can't tell a
permission never asked from one refused, so the app marks that it asked, in expo-secure-store: no backup carries the mark to
another device or a reinstall, whose permission starts unasked (`native/expoNotifierPermission.android.ts`). Until that mark is
there, a permission that isn't granted reads as not asked, whatever expo's own record says: expo counts a prompt dismissed with
Back as blocked, and its record travels in the backup. A tap opens the page the
notification is about (`services/notificationTarget.ts`): a reminder and a single moved date the date, several moved dates
Termine, changes Änderungen, new documents Unterlagen › Neu; iOS opens the app as it was. The tap is a plain link to the app: a
running app pushes the page over the one the student was on (Back returns there, a half-written mail included), a stopped one
opens it once the store and the root navigator are ready. Both go through the root layout's push (`ui/startLink.ts`): the router's
own way to a link from outside went back to the pages and closed an open sheet. A tap that cleared the task was rejected: Android then recreated the
activity inside the running JavaScript, and the second root's teardown left a white screen. There is no push: expo-notifications'
Firebase code is in the binary without any configuration, so never add a `google-services.json`.

**Moved dates** (`services/dateChanges.ts`) and **Changes** (`services/changes.ts`), at the end of every refresh, each in one
notification, each once: a mandatory date the reminders count to that moved and an exam room set or changed, behind "Mitteilungen
erlauben" alone; the timetable's changes of the next 14 days and ILIAS's edits and new items, each also behind its own switch in
Einstellungen › Mitteilungen. A moved date or room found while notifications can't ring rings at the first refresh once they can,
and so does a timetable change while its session is ahead and the student hasn't seen it in Änderungen; a refresh iOS ends early
loses none of these. ILIAS's changes ring only from the refresh that found them. Everything still stands on Heute and in
Änderungen.

## Widgets
Home screen: **Nächste Frist**, **Heute**, **Woche**, **Lernen**; lock screen: **Nächste Frist**, **Nächste Veranstaltung**,
**Lernen** (`apps/mobile/widgets`, the view model in `core/study`). Like notifications they show central and own titles and for
everything else the module or the kind: on the home screen by the module's short name (`moduleShortName`, as Heute's week), on the
lock screen by its code; never course or assignment titles. The week has no legend of the modules (Philip, 16.11.) and lists
sessions sharing a block by name, as Heute's week does (Philip, 17.11.: "Stack names like the app"). The app sets every line for
the device's widget sizes from Apple's table (`fit.ts`), so the extension never breaks a word; a deadline's title is never cut
where it can fit, and "Frist" stands in for it only where there is no title. The display serif keeps its size at every Dynamic
Type size (grown, it cut the date and pushed the title out). A widget has no ⓘ, so the cohort's word says "inoffiziell" in words.
The app writes a week of timeline entries after every refresh and date change, after a change of the colour set, and when it goes
to the background.
