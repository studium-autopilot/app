# Glossary: German domain terms → identifiers

The UI is German; code uses these English names.

| German (UI) | Identifier | Note |
|---|---|---|
| Modul | `module` | identified by its code (`B110`) |
| Modulcode | `moduleCode` | see `core/moduleCode` |
| Studienbeginn | `studyStart` | the first semester, e.g. `WS 2026/27` |
| Fachsemester (FS) | `studySemester` | 1-based |
| Semester | `semester` | name `WS 2026/27` / `SS 2027` |
| Vorlesungszeit | `lecturePeriod` | |
| Pause, freier Tag | `break`, `dayOff` | |
| Prüfungsphase | `examPeriod` | |
| Variante: Economics, Business Administration, ohne Spezialisierung | `track`: `economics`, `ba`, `none` | `open` until chosen |
| Abschluss aus Teilen (Kombinationsstudiengang, Lehramt) | degree made of parts (`DegreeParts`, `catalogOf`, `Composition`) | `docs/study-model.md` › Degrees made of parts |
| Teil (eines Abschlusses) | part (`CatalogPart`, profile `parts`) | a catalog with a `part`; never "Teil" in the UI, which names the slot |
| Hauptfach, Nebenfach | role `major`, `minor` | KRPO 2021; the Hauptfach holds its überfachliche Kompetenzen |
| Fach (Lehramt), zweites Fach | role `subject` | B.Ed., M.Ed. |
| Bildungswissenschaften | role `education` | a Studienbereich: fills its slot by itself, in no picker list |
| Fachgebiet | `subject` (`CatalogPart.subject`) | a key one degree holds once (`combines`) |
| Rahmenordnung (KRPO, AT B.Ed./M.Ed.) | frame (`Frame`, `catalog/frames/`) | slots, thesis, Gesamtnote weights, combination rules |
| Fachnote | part grade (`PartGrade`, `GradePart`) | a part's grade, cut to its decimals before the frame weighs it |
| Note, Punkte (juristische) | grade scale (`GradeScale`, `kind: "points"`) | Punkte 0–18, higher is better; a degree with a Fachnote in Punkten has no Gesamtnote |
| Abschlussarbeit (in welchem Fach) | the part that carries the thesis (`thesisPart`, the composed track) | Lehramt's only track choice |
| Noch nicht in der App | missing slot (`Composition.missing`) | "Mein Fach fehlt" in the picker |
| Pflicht, Wahlpflicht | `compulsory`, `elective` | |
| Profilbildung | `profile` | |
| Schwerpunktbereich | area (`Area`, `areas` pool) | |
| Bereich (of the regulations) | `block` | Pflichtbereich, Profilbildungsbereich, … |
| Zählt in | `countsIn` | a block or an area |
| Elective Studies | `electiveStudies` | |
| Schlüsselqualifikationen (SQ) | `keySkills` block | SQ courses are own courses (`OwnCourse`) |
| Orientierungsprüfung (OP) | `orientationExam` | 24 CP by the end of FS 4 |
| Musterplan | `modelPlan` | |
| Status: offen, geplant, angemeldet, läuft, bestanden, nicht bestanden, anerkannt | `open`, `planned`, `registered`, `running`, `passed`, `failed`, `recognised` | |
| Note | `grade` | 1,0–5,0 |
| ECTS / CP | `ects` | UI says ECTS |
| Prüfung, Klausur | `exam` | |
| Haupttermin, Nachholtermin | `main`, `resit` | the student's choice per module |
| Zwischentest | `interimTest` | never "the next exam" |
| Termin | `event` | |
| Frist | `deadline` | |
| Erinnerung (zum Nachsehen) | `lookUp` | a central Frist entry that asks to look something up ("Prüfungstermine SS 2027 prüfen"), not a deadline |
| Anmeldung | `registration` | |
| Belegfrist (Alma) | `enrollment` window | a course's or group's registration window in Alma |
| Abgabe | `submission` | from the ILIAS calendar |
| Lehrveranstaltung | `course` | |
| Medienpool, Ordner im Medienpool | `mep`, `mepfold` (container types) | a pool's videos and snippets (`mob`, `pg`) are items |
| Vorlesung, Übung, Tutorium | `lecture`, `exercise`, `tutorial` | Übung and Tutorium are two kinds, never one word for both: the central data's `art` (as the teachers name the groups), else Alma's course type, else its title (`courseKindOf`) |
| Sitzung (ein Termin im Stundenplan) | `session` | one concrete occurrence |
| Gruppe (Übungsgruppe) | `group` | |
| Gruppe (der man folgt) | `sourceGroup` | organiser of dates in `quellen.json`, with its channels |
| Fachbereich (z. B. Wirtschaftswissenschaft) | department (`departmentsOf`, `CENTRAL_DEPARTMENT` = `wiwi`, `DEPARTMENT_GROUPS`, `inCentralDepartment`) | each catalog names its programme's department (`"wiwi"`, `"informatik"`, …; "Mein Studiengang fehlt" has none); central data tag exam periods and source groups by `fachbereich` — legacy v1 exam periods (`semester.json`) without `fachbereich` default to `wiwi`, whereas legacy v1 source groups (`quellen.json`) without `fachbereich` default to `wiwi` only when their id is in `DEPARTMENT_GROUPS` (other groups such as `universitaet` remain university-wide) |
| Kanal: Website, Instagram, Newsletter, Rundmail; geprüft, bald, gestört | `channel`: `web`, `instagram`, `newsletter`, `circular`; `checked`, `soon`, `disturbed` | |
| Webseite (einer Gruppe) | `website` | a page of the group to open in the browser (`webseiten` in `quellen.json`), not the Website channel the sync reads |
| Thema: Pflicht, Kurse & Sprachen, Karriere, Stipendien & Ausland, Initiativen, Sport & Freizeit, Engagement, Studien, Aus ILIAS | `topic`: `required`, `courses`, `career`, `scholarshipsAbroad`, `initiatives`, `leisure`, `engagement`, `studies`, `ilias` | `required` is never hidden; `ilias` only on the ILIAS calendar's quiet dates (category `ilias`) |
| c.t. | `ct` | starts 15 minutes later |
| Raum | `room` | |
| Änderung (Stundenplan): fällt aus, findet statt, Raum/Zeit geändert, neuer Termin | `SessionChange`: `cancelled`, `reinstated`, `moved`, `added` | between two reads of one timetable source |
| Bemerkung (Almas Hinweis zu einem Termin) | `remark` (`Session.remark`) | central `bemerkung`; per date row, not per course (that is `CourseSeries.note`) |
| inoffiziell (aus der Gruppe des Jahrgangs, nicht offiziell bestätigt) | `unofficial` (`StudyEvent.unofficial`, `Session.unofficial`: `UnofficialHint`) | central `inoffiziell`; shown with ⓘ, never as a fact |
| Unterlage | `document` | a file from ILIAS |
| Fassung | `version` | a document's version |
| Kurs (ILIAS) | `course` in `uni`, `iliasCourse` where ambiguous | |
| Ordner, Sitzung (ILIAS) | `folder`, `iliasSession` | |
| Uni-Login | `uniLogin` | |
| eduVPN (ILIAS und Alma nur im Uni-Netz) | `vpn-required` (`UniErrorKind`, `RefreshProblem`, `LoginOutcome`); `ClosedServices` (`ilias`, `alma`, `both`) | ILIAS or Alma got no answer while the university's website did, as off campus (`createTimeoutProbe`). `ClosedServices`: which of them the last refresh found closed, the ones the hint names |
| Webseite der Uni | `uni-web` (session service) | `uni-tuebingen.de`, asked only by the timeout probe; not a group's `website` |
| Postfach, Mail | `mailbox`, `mail` | the uni mailbox (IMAP/SMTP, `docs/mail.md`) |
| Eingang, Gesendet, Entwürfe | `MailFolder`: `inbox`, `sent`, `drafts` | IMAP `INBOX`, `Mail/sent`, `Mail/drafts` |
| Anhang | `attachment` | |
| Antworten, Allen antworten, Weiterleiten | `reply`, `reply-all`, `forward` | |
| Lernplan | `studyPlan` | |
| Kapitel | `chapter` | |
| Haken (abhaken), verstanden | `tick`, `understood` | a chapter or sub-chapter the student marked as understood (`understoodGroup`) |
| Alles verstanden nach (60, 70, 80 %) | `share` (`PlanSettings.sharePercent`, `chooseShare`) | the code's and specs' „Anteil“, a word the UI doesn't use: the share of the time from plan start to exam after which everything should be understood; none = from the Zielnote, which only the student's own setting gives |
| Karteikarte, Stapel | `card`, `deck` | |
| Wiederholung, Bewertung | `review`, `rating` | ratings 1–4 (Again, Hard, Good, Easy) |
| gelernt | `learnt` (`isLearnt`, `DeckStage`) | a card with FSRS stability ≥ 21 days; a deck whose active cards all are |
| Abfragen, Abfrage | `check` (`checkRound`) | a round of learnt cards, Gewusst or Vergessen; Lernen no longer brings them |
| wackelig | `shaky` | a learnt card below 90 % recall |
| Heute | `today` | the "Heute" view of the study plan |
| To-do | `todo` | |
| Zentrale Daten | `centralData` | `ecoba-daten` |
| Auf allen deinen Geräten (Abgleich über iCloud) | `sync` (`services/sync`, `core/sync`, device value `sync`) | between the student's own devices (`docs/sync.md`); not the document sync from ILIAS (`documents`), never "Synchronisieren" in the UI |
| Über unseren Server abgleichen | `relay` (`services/relay`, `packages/relay`, device value `relay`) | the second way between the student's devices, end-to-end encrypted, also to the Windows-PC (`docs/relay.md`); "unser Server", never "Relay" in the UI |
| Abgleich (über unseren Server) | space (`SpaceSecret`, `relay_space`) | the student's devices that share one key S; never "Raum" in the UI |
| Gerät hinzufügen, Code (von deinem anderen Gerät) | join code (`issueJoin`, `claimJoin`) | 20 characters shown in four groups, valid 10 minutes; **Neuer Code** replaces it |
| Deine Geräte, Entfernen | members (`listMembers`, `removeMember`), slot | a device in the space; this device first ("Dieses Gerät") |
| Alle Geräte trennen und neu verbinden, Vom Server löschen | `reconnectRelay`, `deleteRelayOnServer` | a new space with this device alone; the space deleted on our server |
