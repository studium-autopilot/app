# Study model (`packages/core/src/study`)

The rules of a Wirtschaftswissenschaft programme in Tübingen as plain functions over typed rows (`StudyData`). Every number
comes from the student's programme catalog; nothing is cached or written (the app memoises per refresh). Results are numbers,
enums and the input rows, never German text.

## Programme catalogs (`data/catalogs/`, `rules/types.ts`)
Every Wirtschaftswissenschaft programme (Bachelor, Master, Nebenfach, Lehramt) fits one shape, one file per programme and PO, and so
does a single-subject programme of another department that fits it.
- **Department:** each catalog names the department that runs the programme (`wiwi` for the Fachbereich Wirtschaftswissenschaft).
  The central data speak for `wiwi` alone: its groups' Pflicht dates, its exam periods, the Orientierungsprüfung's deadline and its
  offices and pages in Kontakte & Orte reach only its programmes' students (`inCentralDepartment`). Another department's student
  gets the university's dates and those of the modules they take.
- **Module codes** are written as the department's handbook prints them, and a code is one module in every catalog (the tests
  compare title, English title, ECTS and grading across all of them): stored module states, document folders, short names, synced
  rows and the central data are keyed by the code alone, so a code that named two modules would carry one's state into the other
  on a change of programme. A printed code another programme uses for another module, or one too generic to stand for a module
  (`MA-01`), gets the programme's prefix (`MEW-MA-01`, the catalog's `codePrefix`). Where room is short (a narrow box of the week,
  a widget's) the app shows a code without that prefix, or without a prefix every code of the catalog shares (`QDS-`), only where
  the rest still names one module of the student's catalog and begins with a letter (`moduleShortCode`); else the whole code, as
  for programmes side by side in one catalog (`ASW-BA-01`, `ISCL-BA-01`) and for a rest that is a number (`EWSA-7a`). A handbook that prints bare numbers (Erziehungswissenschaft's `1`, `7a`, `14.3`) gets the prefix but
  no `codePrefix`: its printed part would match any number in a title ("Tutorium 2"). For the same reason a printed part finds
  its module in a title only where a word can stand for it (`printedModuleCode`): two characters at least, a letter among them,
  and not BA or MA, which name the degrees. `CHE-P`, `CHE-M` ("(P) Grundpraktikum", "Prof. M. Maier", "M.Sc."), `CHE-BA`,
  `PHY-BA` and `PHY-MA` count only by their whole code. Wirtschaftswissenschaft's forms are its own: another department's code in that form must be the WiWi
  module, since the central data are keyed by it. Each form is listed with its department in `moduleCodeShapes.ts`; only a
  distinctive one is looked for in any title (`moduleCodeInText`), a generic one only among the student's own catalog's codes
  (`catalogModuleInText`). Where the student's catalog is known, the first code in a title that names one of their modules
  decides, a distinctive one or one of their own, so an earlier code the catalog lacks hides none: a room number in a WiWi code's
  form ("OC1 Organische Chemie (Raum C102)") or a cross-listed module ("ML-4102 / QDS-ML3" for a QDS student). An own code inside
  another module's distinctive code ("OC1" in "BCH-M-OC1") never counts. Where the catalog has none of a title's codes, its
  first distinctive code still names the module (`titleModuleCode`), for the central data and for callers without a catalog.
  A printed code that some catalog writes with a prefix names a different module per catalog, so it is never a distinctive form,
  however distinctive it looks (Psychologie's `PSYDIAG`, 6 ECTS under the PO 2021 and `BPSY-PSYDIAG` with 3 under the PO 2026):
  found as distinctive, it would name the unprefixed module to a student whose catalog has only the prefixed one. The prefixed
  code itself names one module everywhere and may be distinctive. An older PO whose handbook prints a code the current PO prints
  for another module writes it with a prefix of the programme and the PO's year, its `codePrefix` (Soziologie PO 2018's
  `SOZ18-So-B1` beside PO 2023's `So-B1`): a title printing `So-B1` then names each student's own module, alone and in a degree
  whichever part holds it, since each part keeps its prefix. A test asks every code that writes another catalog's code behind a
  prefix for that `codePrefix`. Rejected: reading a distinctive code the catalog lacks as its prefixed form, which would put
  another programme's code (a WiWi `B110` before an `XY-B110`) on a module of this one. A code counts in a title only as a word of its own (`asWord`):
  a letter of any case or script, umlauts and ß included, or a digit right beside it makes it part of another word ("B100a",
  "ÜOC1", "M_KliPP_Seminar"), while punctuation bounds it ("B180-1", "Übung_B110").
  A reader of a stored or synced record (Lernplan settings, Heute's day, own lists, the connector's inbox items and text pack)
  keeps any code that could be one (`isStoredModuleCode`), never only the forms this build knows: another device may run a newer
  build, and a record read without its code is written back without it on the next edit.
- **Ids carry the PO** (`-po2023`) and are never reused or removed: new regulations get a new id next to the old one. A profile
  without a programme, or with an id this version lacks, reads as EcoBA. A change of programme sets a track the new catalog lacks
  back to `open`; module states stay, and codes the catalog lacks don't count.
- **Two POs of one programme** (Philip, 12.12.): an older PO gets a catalog only while students still study under it and its
  transition deadline lies well beyond the next semester; one that ends sooner isn't built. The picker lists a programme once
  (`family`: the id without `-po<year>`), by degree and, in a tab with several, by faculty (`faculty`), and asks for the PO only
  where the study start leaves two (`poChoices`): the start's own PO, the default, and every newer one still running, since the
  usual Übergangsbestimmungen let a student switch to the new PO on application, never back. After its `until` an old PO's
  students are under the next one by rule, so it is neither offered nor the default; a profile already on it keeps it until the
  student chooses, as ids are never removed. On a change of start (`poForStart`), a PO other than the one the old start put the
  student under is their choice (a switch, or an old PO kept past its deadline) and stays while the new start allows it; one the
  start put them under follows the new start. Without a stored "chosen" flag this needs no profile field; the price: a choice
  that a passing start made the default reads as the start's (choose PO 2026 at WS 2024/25, move the start to WS 2027/28 and
  back, and PO 2021 returns), and sync merges the start and the programme separately, so a start written on one device and a
  PO on another can meet as a pair neither chose. Both show in the Prüfungsordnung row, which one tap corrects. The PO moves
  inside the write that stores the start, from the row as it stands then (`writeProfile`), never from what a screen showed:
  sync, an Obsidian link or a pending sign-in may have changed the programme meanwhile; so does each start tap of the first start
  (`followFirstStart`), from the PO the tap before left. The first start's completion checks the PO against its final start
  alone and keeps the Variante only under the PO it was answered for (`completeFirstStart`), since two POs may share track ids
  that needn't mean the same answer; a first-start answer arriving after it is dropped. The Prüfungsordnung row's choice is
  written only while the stored programme is still of its family and the stored start allows it (`choosePo`), so it never puts
  back a family that sync replaced meanwhile, nor a PO the stored start doesn't allow. Picking the same programme again keeps
  its PO (`poOfFamily`); a change of PO is a change of programme. A programme renamed with its new PO, whose Besonderer Teil
  keeps the old name's students under the old PO until a deadline (Erziehungswissenschaft → Soziale Arbeit und Weiterbildung),
  is one family (`renamedTo`; Philip, 12.12.). The picker lists it under each name, so a student finds it by the one they know.
  Both rows are the same programme and carry its mark, and the PO step's labels carry the names (`poLabel`).
- **How the shape reads the regulations:** an unused area is fine, which is how "0 or at least 6" reads; with `module`, an `own`
  pool's module stands for the student's courses once done (SQ100) and the courses count only until then; a course outside the
  regulations (the maths preparatory course SQ888) has `countsTowardDegree: false` and is never in a plan, ECTS or grade. While
  the student hasn't chosen a track, the rules are `undecidedTrack`'s, the track that keeps every choice possible. `chosenTrack`
  is the one place that reads the profile's choice: a track of this catalog, a single-track programme's only track, else open.
  A Gesamtnote from only the better of two modules (B.Sc. Physik: one of PGK1/PGK2, two of MP1–MP3) counts them all, as the
  shape can't pick grades; the catalog's `gaps` says so.
- **Notes**, each with its source, for maintainers only (the app shows neither): `gaps` lists what the sources leave open or
  contradict, with the reading the catalog uses; `unchecked` the rules the shape can't express, kept so nothing gets lost and
  never checked.
- **Where the files come from.** EcoBA's file (`data/catalogs/ecoba-po2023.json`) is generated and never edited by hand:
  `node packages/core/tools/build-catalog.mjs [<template folder>]` from the repo root writes it. The folder defaults to
  `Studium Autopilot` in the plugin's checkout (AGENTS.md › Layout); pass it from a worktree, where that default misses. Module facts
  come from the template's module notes and `Musterplan.md`, rules from `tools/catalog-rules.mjs`, each with its source. The generator fails on any field it doesn't know instead of guessing. The other programmes' files are
  written from the extracted regulations. Every bundled catalog is checked by the tests (`catalogIssues`: references, block and
  plan sums); the app checks a catalog again when it first loads it, and a failure there is a programming error.
- **Short names** (Philip, 17.11.: a week box names its module readably, not by the title's first words): `bundledCatalog` sets
  each module's `short` from `data/short-names.json`, keyed by module code (a code is one module in every catalog); a module
  without an entry keeps its catalog name. Two modules of a catalog read alike only where their titles do (B430A/B: 6 and 9 ECTS of one course). The catalog
  files keep their sources' names; the extracted handbooks hold no short names.

## Degrees made of parts (`catalog/degree.ts`, `catalog/compose*.ts`, `catalog/frames/`; Philip, 13.12.)
A B.A. Kombinationsstudiengang (KRPO 2021: a Hauptfach with its überfachliche Kompetenzen, and a Nebenfach) and Lehramt Gymnasium
(B.Ed. AT 2015, M.Ed. AT 2018: two subjects and the Bildungswissenschaften) are one degree made of parts, each part studied under
its own Besonderer Teil.
- **A part is an ordinary catalog** with a `part` that places it in its frame, so each part is checked, sourced and looked up like
  any programme. What the parts share (slots, thesis, Gesamtnote, combination) lives in the **frame**, one per framework
  ordinance, in code, each value sourced. A slot may take parts of another frame (`accepts`: a
  Nebenfach built for KRPO 2021 under an older Fachbereich's Hauptfach), or of any frame where the ordinance restricts them by
  subject alone (KRPO 2021 § 3 (1): every Nebenfach but those of the Hauptfach's negative list and of its own Fachgebiet); the
  degree's Gesamtnote, thesis and combination stay its first part's frame's.
- **Profile:** `programme` stays the first part (the Hauptfach, the first subject), so an older app keeps reading a programme it
  knows. `parts` lists every part, starting with `programme`, and counts only while it does: an older app that picks another
  programme writes `programme` and `track` without `parts`, and the mismatch reads as the single programme it chose, never as that
  programme with another one's Nebenfach; its whole-row write drops `parts` (docs/sync.md). Programme, parts and track are one
  choice, written together. A profile without `parts` is a single programme exactly as before: that is the migration, nothing is
  rewritten. A B.Ed./M.Ed. Wirtschaftswissenschaft student from before parts stays a single programme until they choose the
  second subject or "Mein Fach fehlt"; Einstellungen offers it ("Wählen"), and picking the same Studiengang again there, then
  leaving its part step, changes nothing.
- **One seam:** `catalogOf(profile)` returns the single catalog or the composed one, and `studyRulesOf` answers the composed id, so
  every consumer keeps one catalog. The composed id is the frame and the parts (`bed2015:bed-wiwi-po2015+…`), never a part's own.
  The first part keeps its block and area ids and every later part's are prefixed with its id, so the stored `countsIn` of a
  student who had the first part alone still matches. A module two parts list counts once, in the first part that lists it
  (AT B.Ed./M.Ed. § 3 (3)); an `any` pool takes only its part's own modules, never the partner's. ECTS add up; the latest study
  semester for all exams is the strictest part's (a Nebenfach BT that extends it beside a longer Hauptfach isn't modelled). The
  CP of Zusatzleistungen are capped for the degree as a whole where the frame says so (B.Ed.: 24 CP of Vorleistungen Masterstudium
  across both subjects and the Bildungswissenschaften, BT IV § 1 (2); M.Ed.: 21, AT § 1 (4)), never as the sum of the parts' caps.
  Where the frame has no cap of its own, each part keeps its own (KRPO 2021 § 2 (5) S. 1: per Teilstudiengang, up to what its BT
  allows), and the degree's are their sum, in the catalog and in Regeln alike.
- **Tracks:** one per part, joined, only where exactly one part carries the thesis, of a role the frame lets carry it; none only
  while a part that could carry it is missing, since the thesis may be written there. The id joins only the tracks of parts with
  a choice, so a part with one track bundled later (the Bildungswissenschaften) changes no stored choice, and a degree whose only
  choice is one part's reads that part's own track id, as an older app reads it. In Lehramt the only choice is which part carries
  the thesis: Einstellungen asks it as "Abschlussarbeit", not the first start, since few know it in their first semester; until
  then the plan has it in the first subject.
- **Gesamtnote in two steps:** each part's Fachnote from its own groups by its own weighting, cut to its own decimals; then the
  parts by the frame's weights, scaled to the parts that have grades, as groups are within a programme; the thesis a part of its
  own where the frame weighs it so (B.Ed. 43/43/9 and thesis 5, M.Ed. 27/27/32 and thesis 14). KRPO weighs by CP, the Hauptfach's
  less its ungraded überfachliche Kompetenzen: § 35 (2) S. 2 weighs by "the CP for each subject under § 2 (3)", which gives the
  Nebenfach 60 and the überfachliche Kompetenzen theirs apart, 99 : 60 at 180 CP. While a part is missing the Gesamtnote is
  provisional.
- **A part on another scale** (a Nebenfach in juristischen Punkten): see Grade scales. Its modules keep their grades in Punkten,
  its Fachnote is formed and cut in Punkten, and the degree has no Gesamtnote.
- **Orientierungsprüfung per part:** each part's own rule, status and deadline, and a milestone each; one part's done never reads
  as another's. The degree's own `orientation`, which older consumers and the connector read, is met only once every part's is,
  by the earliest deadline (the safe side).
- **Module deadlines are no Orientierungsprüfung** (coordinator, 13.12.). KRPO 2021 has none; its § 32 (AmtlBek 4/2021 S. 107 f.)
  lets a part's Besonderer Teil set deadlines for single module exams, a missed one ending the Prüfungsanspruch in that part. They
  are the same rule with `kind: "moduleDeadline"`: the app names them "Fristmodule" ("Frist" where room is short, "erfüllt" once
  met), never "Orientierungsprüfung", the connector's snapshot carries the kind and `study_progress` tells an assistant they are
  none (`orientation.kind` with a note: the kind alone, or a tool description naming Fristmodule, still read as one on the eval),
  and the central department's
  Orientierungsprüfung dates attach only to a part of the department whose rule is one. Several parts' together are an
  Orientierungsprüfung only where each part's is.
- **Picker:** one step per part. After a programme that heads a degree (a Hauptfach, a Lehramt subject) the step for the slot
  after it offers only the parts that may fill it: its role, its frame or one the slot accepts, never one Fachgebiet twice,
  neither side's exclusions. "Mein Fach fehlt" keeps the degree with the parts it has; the missing slot shows as "Noch nicht in
  der App" in Einstellungen and Studium. A slot the frame fills with its only catalog (the Bildungswissenschaften) is no step,
  and that catalog is in no picker list nor the university's list: a Studienbereich, not a Studiengang. A Nebenfach picked on its
  own stays a single programme, for a student whose Hauptfach the app lacks. Picking a single programme clears `parts`; picking
  another first part keeps the parts that still fit it. Each part's PO follows the study start as a single programme's does
  (`partsForStart`); only the first part's PO is asked where two fit, a later part takes its start's.

## Regulations (`regulations/`)
The rules a student meets by a date, next to the catalogs. Every rule names its sources (document, paragraph, page) and their
kind, so the app never passes off what only the examinations office's FAQ, a leaflet, the handbook or the model plan says as
the ordinance's. `unconfirmed` marks a value its source doesn't settle; the app says "geschätzt" there and dates nothing from it.
What no source says is null, never another programme's value.
- **Which PO** a catalog is (`po`): its name, the first semester it applies to and the last day its students may stay under it,
  from the Besonderer Teil's paragraph on Inkrafttreten and Übergang. `from` is null where the PO in force is the programme's only
  one and no source in the app dates it (B.Ed., M.Ed.); `until` is null while the ordinance sets no end.
- **Working days** for withdrawals and certificates: Monday to Friday without Baden-Württemberg's statutory holidays (Saturdays
  where an ordinance counts them). 24 and 31 December stay working days: no ordinance exempts them.
- **Certificate after illness:** the ordinances say "unverzüglich"; a number of days comes only from a department, a rule with
  its own source: Wirtschaftswissenschaft's Studienfachberatung gives three working days (Bachelor and Master FAQs, none for the
  Lehramt), Informatik's Anmeldemodalitäten and Biologie's general FAQ (including Lehramt) give three working days, and
  Psychologie's Klausuren page gives the third calendar day after the exam (Philip, 12.12.: a calendar-day field). A calendar
  day stays itself on a weekend, the earlier reading, so a student who keeps to it is never late.
- **Retakes:** only the first retake is dated: most general parts don't say whether the second counts from the first attempt or
  the first retake. Some older ones count each from the attempt before it (`fromPrevious`), and the rules say so.
  Where a programme's deadlines don't fit semester counts (M.Sc. Physik: six months, or by the student's Bachelor), the rule
  gives them in words and dates none.
- **General part:** a programme follows the one its Besonderer Teil names: a 2021 Rahmenordnung, or a general part of its own from
  before (Computerlinguistik's). Named "in der jeweils geltenden Fassung", that is the latest version, even where an older one is
  linked next to the Besonderer Teil (the M.A. Computerlinguistik's Neuphilologie general part: 2017, not 2013). In a degree made of
  parts each part keeps its own (a KRPO Hauptfach beside a Nebenfach under an older Fachbereich's AT): a module's exams, its
  Fristen and the thesis follow its part's, never the first part's for all, and Prüfungen shows the rules once per general part,
  named by its parts, or once without names where every part shares one.
- **Unconfirmed:** the B.Ed.'s withdrawal days, which may not cover Wiwi exams imported from a B.Sc. (§ 25 Abs. 6).
- **M.Sc. withdrawal:** follows MRPO § 22 Abs. 1 as the B.Sc.'s does: the Master FAQ's "only during the registration window" is
  outdated, and for a written exam the Prüfungsamt's Fristen page for the whole Fachbereich also ends it the day before
  (Philip, 05.12.).
- **Exam form:** written unless the assessment names only an oral exam, since the exam plan the dates come from lists written
  exams.
- **Per programme:** EcoBA's track choice by the 3rd study semester is said only by the model plan, and is sourced so. The last
  study semester for all exams equals the catalog's `maxStudySemesters` and Zusatzleistungen its `additionalMaxEcts` (tested); both
  are null where the ordinance sets none (several general parts before 2021): then no station dates the last semester, and the
  model plan's semesters stay within the regular study time.
  `cut` is null where the ordinance doesn't say whether the Gesamtnote is cut (see Open).

## Semesters
- Published semester dates (`data/semesters.json`, the university's table) always win. Any other semester is estimated by rule
  (lectures from the first Monday from 10.10./10.4., to the Saturday of week 17/15) and every estimate is flagged
  `estimated: true`, never shown as published: the rule reproduces 2026–2029 but not older years (WS 2022/23 began 17.10.).
- Leave semesters are no study semesters (ZIO § 14 (4)), so every deadline counted in study semesters moves with them; a leave
  entry for the first semester is ignored (§ 14 (1)). Without a study start, the semester of today is FS 1 and results say so
  (`studyStartAssumed`).
- Lecture-week numbers come from one list (`semesterWeeks`), so no two views disagree about a week that is partly a break. On
  Saturday and Sunday "this week" is the coming one (`planWeek`).
- The weeks between two lecture periods are lecture-free (`lectureFreeDays`, Termine's hatched bands), though the central data
  names them nowhere.

## Study rules (`rules/`)
- Done = passed or recognised. `inPlan` never takes additional modules or courses outside the regulations; a Zusatzleistung
  can't replace a compulsory module.
- **More than a block takes** (`rules/cap.ts`): the student chooses which modules count when the account is closed, and the
  app takes that choice from the modules marked Zusatzleistung. Until then a block counts at most its maximum and blocks under a
  sum at most the sum's maximum, every module of a block that is over with the same share, in the ECTS, the degree's
  completeness and the grade; the Teile card says how much is over. Never a pick for the student (first passed, best grades):
  no ordinance found says which, and the BRPO leaves a partly surplus module to the Prüfungsausschuss.
- **"Zählt in":** a module of a compulsory list and an `own` pool's module are fixed. Any other counts where the student put it
  (`countsIn`, a block or an area id) if that place takes it, else in the first place in block order. An area it may not count
  in leaves it in the areas block without an area, as does a module nothing else takes. Module rows stored before `countsIn`
  carry `focusArea`, whose area ids the app reads as `countsIn`.
- **Placement:** the student's own semester wins; a module of the areas has no default semester unless the track's model plan
  names it; placement uses no model plan while the track is open, so the recommended semester applies.
- **"Dieses Semester"** (`semesterModules`): every module the student takes this semester, from every source: status, the plan,
  the Alma timetable (registered or only bookmarked, "vorgemerkt": the student chose either) and the ILIAS courses and groups of
  this semester. An ILIAS membership counts in the semester its title names, else in the one the middle of its
  "Veranstaltungszeitraum" falls in (12.10.–30.04. is a winter course kept open for the resit); one with neither doesn't count,
  since students stay members of old courses. Never done modules.
- **ECTS:** passed own courses count per `own` block up to its maximum, and nothing once the block's module is done (SQ courses
  up to SQ100's 9 ECTS while SQ100 is open). The Orientierungsprüfung is due at the end of its study semester plus the four
  weeks of resits that still count to it (BRPO § 26 (6)). Where its ordinance asks for modules from several lists ("INFM1110
  oder INFM1120 und INFM1010 oder INFM1020"), the rule's `groups` hold each list's share, and what a group lacks stays open in
  the total, so ECTS from one list never make it "bestanden".
- **Areas:** every module in the plan counts, whatever its status, so a grade imported as "passed" counts here as it does in
  ECTS and the grade. The areas section matters from FS 2, or once the student takes on a module the track doesn't require.
- **Gesamtnote:** ECTS-weighted means per group of blocks, combined with the groups' weights. While only some groups have
  grades, their weights are scaled up, so the grade is the provisional mean of what is there. Where an ordinance weights CP
  rather than parts ("die Masterarbeit zählt doppelt", Biologie's half-weighted Chemie), the weights are factors on each group's
  graded CP (`weighting: "factor"`), so a missing or ungraded module never shifts the others' weight. The group means stay uncut; the
  Gesamtnote keeps the scale's decimals and cuts the rest, never rounding (see Open). A pass without grade is valid; graded
  modules passed without a grade are `missing`, off-step grades `invalid`; recognised grades may be converted values from 1.0
  to 4.0.
- **Zielnote** (`targetOutlook`): the mean the grades still to come need. It ignores the cut of the Gesamtnote, so it errs on
  the safe side. It counts only the parts the app has: while a part of a degree is missing, the app says every outlook
  ("erreicht", "nicht mehr erreichbar", the mean needed) only for those parts ("Ohne Zweites Fach gerechnet: …"), never for the
  degree, since the missing part's grades still move the Gesamtnote (CodeRabbit, #71). The connector says it too: the snapshot's
  `grade.partsMissing`, and `study_progress`'s `grade.parts_left_out` with a note, so an assistant doesn't give the number as the
  degree's.
- **Grades:** own exams give only the scale's steps (EcoBA: no 0,7, 4,3, 4,7, 5,3), since every module ends in a single exam;
  Zielnote, recognised grades and own courses take up to two decimals.

## Grade scales (`rules/gradeScale.ts`)
A catalog's `grades` is one of two scales. **German grades** (no `kind`): steps 1,0 to 5,0, lower is better, passed up to
`passedUpTo`. **Juristische Punkte** (`kind: "points"`): 0 to 18, higher is better, passed from `passedFrom` (4), a module's
grade with up to two decimals since a module of several exams has their CP-weighted mean (AT Nebenfach Rechtswissenschaft
2020 § 18 (3)), and a table `toGrade` from Punkte to German grades (its § 18 (5), "in die Notenskala der anderen Fakultäten").
- **Every comparison goes through `gradeScale.ts`** (best grade, pass limit, "at least as good as"), so nothing reads "lower is
  better" into Punkte. A catalog's scale never changes: stored grades carry no scale and are read on their module's.
- **On its own** (a Nebenfach picked alone): the Gesamtnote, the Zielnote and the mean it needs are in Punkten, the mean raised to
  its two decimals rather than cut, so it never names one that falls short.
- **In a degree:** the degree grades on its first part's scale, so a part on points never heads one (`catalogIssues`). Each module
  of a part on another scale is entered, checked and shown on that scale (`moduleScale`), and its Fachnote is cut in Punkten
  (AT § 23 (2) S. 2 with § 18 (3) S. 2) and shown in Punkten.
- **No Gesamtnote beside a Fachnote in Punkten** (Philip, 14.12.: no assumption). No ordinance says at which step Punkte become a
  German grade: AT § 23 (1) S. 2 leaves the Bachelor-Gesamtnote to the Hauptfach's ordinance, KRPO § 35 (2) weighs the
  Fachgesamtnoten by CP without a word on Punkte, and the table of AT § 18 (5) doesn't say when it applies. Converting the
  Fachnote once or each module first give different Gesamtnoten, so the app forms none (`OverallGrade.mixedScales`), and nothing
  derived from one: no Zielnote outlook, no mean needed across parts, nothing in the snapshot. Studium says why, with those
  sources (`StudyRules.grade.inDegree` for the part's own), and that the Prüfungsamt decides.
- **Zielnote:** one off the degree's scale counts as none (`targetOn`): it carries no scale, so this is a range check, and only 4
  lies on both ("pass" on both).
- **Exam rules:** a general part on points says `passedFrom` instead of `passedUpTo`; its lines read "Bestanden ab 4 Punkten" and
  a missed exam or retake "0 Punkte" (AT § 22 (2), § 27 (3): "nicht ausreichend (0 Punkte)").
- **Left out:** own courses (an `own` block) are graded on the degree's scale only, so a catalog on points can't have one
  (`catalogIssues`).
- **Assistants** get every value in Punkten with its scale, never converted, and a degree with a Fachnote in Punkten as having no
  Gesamtnote (`docs/connector.md` › Snapshot).
- **The table's one use:** the Lernplan's share by target grade reads a Zielnote in Punkten as the grade the table gives it
  (`targetAsGrade`). That picks a study effort, it states no grade, so the table may serve it; nothing else converts.

## Events
- **Relevance**, decided at read time so a changed plan or study start applies at once: not cancelled; own events always; an
  Orientierungsprüfung deadline only for its cohort of a programme whose regulations have one (in any track: IE's Triple Degree
  has one its catalog can't express); central events of catalog modules only in a semester the student takes the module:
  `running`, `registered` or `failed`, a course of it in their Alma timetable (`almaSeries`), ILIAS courses/groups
  (`memberships`) or Alma enrollment windows (`courseWindows`) for that semester (never before `studyStart`), or in the plan
  and placed in that semester (or unscheduled, `placement === null`; a passed or recognised module keeps only its own semester
  or a later attempt's, so another cohort's exams and deadlines stay out while written exams and exam reviews stay). The
  central data carry every programme's dates, so a central event of a module the student's catalog lacks comes only when the
  student's own data show they take it: a status other than `open` kept from a programme change (the app gives a module outside
  the catalog no status), an Alma enrollment window of their course of it (`courseWindows`), or a course of it in their Alma
  timetable (`almaSeries`, window or none) or among their ILIAS courses and groups (`memberships`). Masters with Bachelor
  conditions of admission and M.Ed. electives take such modules mostly through courses without a window. A course counts for
  dates in its own semester and the ones on either side (a winter module's resit in April), and never one of a semester before
  the student's study start: a first-semester Master student is still a member of their last Bachelor semester's ILIAS courses,
  whose modules' dates would otherwise come back. With no study start entered, only the semester rule applies. ILIAS's events
  always count.
- **Exams:** one per module, day and kind; the same exam from several sources is the central one, then the student's, then
  ILIAS's. Only the chosen sitting counts: `resit` counts only resits, `main` main exams plus resits after `failed`. The next
  exams include every exam of the last day shown, so a second exam that day is never dropped. Once a module is passed or
  recognised, a later date is no exam of the student's any more (`examOf`: only one that took place).
- **One submission, one tick:** a central deadline of a module and the student's ILIAS submission of that module due the same
  day at the same time are one submission (`submissionTwins`), only as a 1:1 pair, only where the central title names a
  submission, both titles name the same sheet number or neither names one, and the central date is mandatory and no to-do. A
  looser match would let a tick on "Abmeldung von der Klausur" or another sheet silence a sheet still due. Both stay listed, a
  tick on either ends both, and the reminders ring it once (`docs/screens.md` › Notifications). A sheet's dates per tutorial
  weekday while the student's group isn't known (`unsureSiblings`) are one submission too.
- **Registrations:** closed windows stay for 7 days, so a missed one is still visible. The same window under two titles counts
  once.
- **An exam's window** (Prüfungen, `examOverview`), most specific first: a window of the Prüfungsamt's plan is its own exam's
  alone (the central data links them only by id: the window's is the exam's with `-anmeldung`); then a window of the exam's
  module and sitting that closes before it and is no other exam's; then its period's general window, or, outside the periods,
  its sitting's general window when that closes before the exam, within 90 days. Matching by module alone gave B321's
  International Marketing (01.02.) Brand Management's window (09.12.); date order was rejected because the plan names the exam,
  and a plan window whose exam the data doesn't hold (a maintained „Klausur“ entry instead) still counts for its module (P022).

## Timetable
- A session row is the truth for its day; only `status: "cancelled"` cancels.
- Module colours stay the same all semester. Lectures fill their academic block (10:15–11:45 drawn 10:00–12:00). A cancellation
  for a break or day off is quiet; one of the course itself is a warning.

## View models
- **Heute** (`dashboardTiles`) names the next deadline a student can't skip, never an optional offer (Philip, 09.11.).
- **Studienverlauf** (`studyProgress`): every semester adds up to the model plan (planned, suggested and open ECTS). While the
  track is open the plan applies only in the study semesters every track plans alike (EcoBA: 1, 2 and 6). Each milestone
  carries its rule's sources. The forecast takes the most study semesters of: the pace so far, the latest semester a
  still-needed module is planned in, a failed module's retake and, without all ECTS, today's; past the regular ones it says
  why (`behind`).
- **Widget** (`widgetSnapshot`): dates, not "today/tomorrow", so the widgets count days themselves and stay right for days
  without the app running. A title only where the lock screen may show it (`lockScreenTitle`: central and own), else the module
  code or the kind (AGENTS.md rule 10).

## Rule sources (checked 09.11.2026)
| Rule | Source |
|---|---|
| 180 ECTS; parts per track (84/84/60, –/12/36, 75/63/63, SQ 9, thesis 12) | BT §§ 2 (2), 4 (1)–(3), 9 (1) |
| Exactly three focus areas | BT § 4 (5) |
| 15–30 ECTS per area (Elective Studies included), discipline rules, Data Science both, Elective Studies no side | MHB pp. 20–31 |
| Profilbildung: BA two of B290, E210, S220; ohne VWL 18 and BWL 18 | FAQ; MHB pp. 25, 27 |
| Unused profile module counts as Elective Studies | FAQ; MHB p. 31 |
| Orientierungsprüfung 24 ECTS from B110, S100, S110, E101, S111, B200 by end of FS 4 | BT §§ 8 (1), 11 |
| All exams by end of FS 9 | BT § 12 |
| Grade 66 %/34 %, ECTS-weighted block means, not cut; SQ100 excluded | BT § 13 (passes the means on unchanged); BRPO § 35 (2) applies to the Gesamtnote only |
| Gesamtnote cut after two decimals, as every average the app shows | BRPO § 35 (2) S. 2 with § 19 (3); Philip, 12.11. (see Open) |
| Additional modules ≤ 30 ECTS, outside the degree's ECTS and the grade | BT § 2 (3); BRPO § 2 (5) |
| More passed than a block takes: the student chooses what counts, the rest are Zusatzleistungen; the blocks' ranges stay | BRPO/MRPO/KRPO § 2 (5), (6); FAQ Bachelor („Kann ich mehr ECTS-Credits absolvieren“); Biologie, Merkblatt drittes Studienjahr (Schließungserklärung) |
| Grade steps, no 0,7/4,3/4,7/5,3; every module ends in a single exam, so own grades are always steps | BRPO § 19 (1); MHB |
| Module grades cut after two decimals | BRPO § 19 (3) S. 3 |
| Resits in the first four weeks count to the semester before | BRPO § 26 (6) |
| Recognised grades: from a comparable system taken over as they are (any value 1.0–4.0, e.g. an averaged 2,4); converted grades from the conversion table land on the steps; from an incomparable system "bestanden", outside the module and overall means | BRPO § 38 (4); Prüfungsamt, Notenumrechnungstabelle and Merkblatt (April 2026) |
| Leave semesters are no study semesters; none in FS 1 | ZIO § 14 (1), (4) |
| S312 counts as Elective Studies (any Bachelor module of the Fachbereich) | MHB p. 31 |
| S312 counts in Data Science | MHB p. 158 only (see Open) |
| Lecture periods, breaks, days off SS 2016–SS 2029 | uni-tuebingen.de, Semestertermine bis 2029 |

BT = Besonderer Teil EcoBA, AmtlBek 24/2023 (not amended); BRPO = Bachelor-Rahmenprüfungsordnung 2021, AmtlBek 4/2021 (amended by
AmtlBek 21/2021, which changes only § 28 (6); nothing later); MHB = Modulhandbuch Bachelorstudiengänge Wirtschaftswissenschaft
(24.03.2026); ZIO = Zulassungs- und Immatrikulationsordnung (17.12.2025).

## Open
Two readings the Prüfungsamt hasn't confirmed. Neither is asked: they change at most the second decimal of an unofficial figure, or
one module almost nobody takes.
- **Cutting the Gesamtnote.** § 35 (2) S. 2 BRPO refers to "§ 19 Abs. 3 Satz 2", but since the 2021 BRPO inserted a new S. 1 the
  cut after two decimals is S. 3. The cut is the most likely meaning: the PO 2018 general part had the cut as S. 2 under the same
  reference, § 19 (4) was updated to the new numbering and § 35 (2) wasn't, and the grade bands of § 19 (2) assume two decimals.
  No sentence states it outright. Decision (Philip, 12.11.): cut, never round. The app cuts the Gesamtnote after two decimals
  (the 66/34 block means stay uncut in the sum, and are cut where they are shown), and the rules line says the ordinance
  doesn't state it outright.
- **S312 in Data Science.** The module description (MHB p. 158) names Data Science and Elective Studies; the area lists (pp. 29,
  31) name only S311 with the same title, and BT § 4 (5) defers to the MHB. The entry looks copied from S311, and the offering
  chair uses the code S312 for a Bachelor thesis in empirical economics (SS 2026, WS 2026/27). The app keeps both areas and
  flags the gap in the catalog.
