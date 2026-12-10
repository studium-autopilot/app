# Termine, Prüfungen, Anmeldungen

Three pages and two sheets for dates: Termine (`/termine`) with its filter sheet and Neuer Termin (`/termin-neu`), an event
(`/termine/<id>`), Prüfungen (`/pruefungen`), Anmeldungen (`/anmeldungen`). Behaviour:
[`docs/screens.md` › Termine, Prüfungen, Anmeldungen](../../../../docs/screens.md#termine-prüfungen-anmeldungen).

## How to get to it (user POV)

- ≡ › Termine, Prüfungen or Anmeldungen; Heute's tiles and rows open `/termine/<id>`. Termine: a day, ‹ ›, "Heute", Filter, +,
  a row, "n weitere Termine zeigen", Vergangen. Prüfungen: a pin or row, "Termin folgt" rows, Kontakte, Regeln. Anmeldungen: a
  row. An own date: "Bearbeiten".

## Sub-features

`WEB` = `node scripts/web-shot.mjs --date 2026-11-16 --time 10:00 --name <run>` (other `--date` runs keep `--time 10:00`).
Central data is a fixed WS 2026/27 snapshot; ILIAS, Alma and own dates move with `--date`. Demo on 2026-11-16: Später 44,
Vergangen 47; next exam B290 in 21 days; S100 "angemeldet · 2. Versuch". Day buttons are "<Dd> <d>., <n> Termine" (keep the
weekday; `.txt`'s soft hyphens: README › Driving conventions). Lines marked `--demo edge` run the edge case (docs/demo.md › Edge case: more
dates, so other counts); no other line runs with it.

Termine (`apps/mobile/src/screens/dates/CalendarScreen.tsx#CalendarScreen`, `apps/mobile/src/ui/MonthGrid.tsx#MonthGrid`,
`apps/mobile/src/screens/dates/calendarModel.ts#calendarEvents`):

- `termine-month`, `termine-day` (web; Mac for widths) `apps/mobile/src/ui/monthLanes.ts#weekLanes`, `apps/mobile/src/ui/monthLanes.ts#kindsBetween`
  - `WEB --route /termine` → "November 2026", legend "Frist", "Uni", "Veranstaltung", "vorlesungsfrei" (Allerheiligen, So
    01.11.), "HEUTE · MONTAG, 16. NOVEMBER", "Tübinger
    Poetik-Dozentur: Abende mit Literatur und Musik" "läuft · bis Do 19.11.", "Fachschaftssitzung" "20:15"; buttons "Neuer
    Termin", "Voriger Monat", "Nächster Monat", "Filter", "Mo 16., 2 Termine". iPad: legend in the head line, chips "12:00 S100
    Abgabe Übungsblatt 4", "+3" on Do 29.10.; PNG Poetik bar Mo–Do. iPhone PNG: marks only, legend under the month.
  - `--tap "Mi 18., 2"` → "Zu heute", "MITTWOCH, 18. NOVEMBER", "Abgabe Übungsblatt 4" "in 2 Tagen · 12:00 · S100", "SPÄTER · 41
    TERMINE". `--tap "Fr 20., 0"` → "FREITAG, 20. NOVEMBER", "Keine Termine an diesem Tag.". `--tap "Mi 28., 1"` → "MITTWOCH,
    28. OKTOBER", "Tutorien-Anmeldung S110 Datenanalyse (ILIAS)" "Fr 23.10. – Do 29.10. · vor 18 Tagen · S110" (no mark on 28 in
    the PNG); plus `--tap "Datenanalyse (ILIAS), Fr"` → "23.–29.10.", "Anmeldung ab 23.10.2026 bis 29.10.2026". `--tap "Do 29.,
    4"` → "DONNERSTAG, 29. OKTOBER" with four rows (iPad's "+3" chip: `termine-more`).
  - `node scripts/web-shot.mjs --date 2027-02-01 --time 10:00 --route /termine --tap "Sa 6., " --name <run>` → `button "Sa 6., 3
    Termine, Prüfungsphase"`, "SAMSTAG, 6. FEBRUAR" with "Klausurphase Haupttermin WS 2026/27", "Vorlesungsende WS 2026/27", "Hausaufgabe 2:
    Buchungssätze", without "Klausur B110 BWL" (another cohort's), "SPÄTER · 22 TERMINE".
    `apps/mobile/src/screens/dates/calendarModel.test.ts` covers the exam rules (`packages/core/src/study/exams/exams.ts#notStudentsExam`).
- `termine-registered-window` (web; unit) `WEB --route /termine --tap "die letzten zuerst"` → under "Mi" "14.10." only "Dies
  Universitatis …", "Startup:con Tübingen", "UB-Einführung online (Zoom)"; no "Tutorium Gruppe 2" in `.after.txt` (Anmeldungen
  leaves it out too: `anm-own-group`). `npx vitest run apps/mobile/src/screens/dates/calendarModel.test.ts`.
- `termine-month-nav` (web) `--tap "Mi 18., 2" --tap "Zu heute"` → `.after.txt` equals `.txt`. `--tap "Nächster Monat"` →
  "Dezember 2026", "Heute", legend adds "Prüfung"; `--tap "Voriger Monat"` → "Oktober 2026".
- `termine-later` (web) base "SPÄTER · 44 TERMINE", "Di" "17.11." (Erasmus-Infocafé, "Lerngruppe Jahresabschluss" "morgen ·
  18:00–19:30 · B180"), "36 weitere Termine zeigen"; `--tap "weitere Termine zeigen"` → 36 more and "Weniger zeigen"; both taps →
  `.after.aria.txt` equals `.aria.txt`.
- `termine-past` (web; unit) `apps/mobile/src/screens/dates/calendarModel.ts#eventsBefore`
  - Base "VERGANGEN · 47 TERMINE", "Seit 01.10., die letzten zuerst". `--tap "die letzten zuerst"` → "Zuklappen", "So" "15.11."
    "Ausstellungsabschluss „Was bleibt“ …" "gestern · 12:00–15:00" first; a period under its last day with its range ("Fr" "30.10." "Übungsgruppen-Anmeldung E101 VWL (ILIAS)" "Mi 14.10. – Fr
    30.10. · vor 17 Tagen"); 24 date blocks 15.11. → 12.10., none twice, distances never going back; no "Tutorien-Anmeldung
    S100 Mathe (ILIAS)" (open without a closing day; "VERGANGEN · 48 TERMINE" fails). `--tap "Voriger Monat" --tap "Do 15., "` → it under "DONNERSTAG, 15.
    OKTOBER" "vor 32 Tagen · 18:00 · S100".
- `termine-exam-month` (web) `node scripts/web-shot.mjs --date 2027-02-01 --time 10:00 --route /termine --name <run>` → "Februar
  2027", legend "Prüfung", "Frist", "Uni", "Veranstaltung", "Prüfungsphase", "vorlesungsfrei"; iPad chip "12:00 Klausur S100
  Mathe", no "Klausur B110 BWL", "Klausur E101 VWL", "Klausur S110 Datenanalyse"; "HEUTE · MONTAG, 1. FEBRUAR" "Klausurphase
  Haupttermin WS 2026/27" "läuft · bis Sa 13.02."; PNG exams solid red under white labels (`--dark` a deeper red), the legend's
  "Prüfung" swatch the chips' red; `npx vitest run apps/mobile/src/ui/obsidianContrast.test.ts` measures it.
- `termine-phases` (web; unit) the exam periods and the time without lectures as bands under the days
  `apps/mobile/src/screens/dates/dayPhases.ts#dayPhases`, `apps/mobile/src/ui/monthPhases.ts#weekPhases`,
  `apps/mobile/src/ui/PhaseBand.tsx#PhaseBand`, `apps/mobile/src/ui/monthPhases.ts#bandLabel`,
  `apps/mobile/src/ui/phaseColours.ts#phaseColours`, `apps/mobile/src/screens/model/calendarNames.ts#breakName`,
  `packages/core/src/study/semester/lectureFree.ts#lectureFreeDays`
  - The same Februar run → `button "Mo 1., 1 Termin, Prüfungsphase"`, `button "So 14., 0 Termine, vorlesungsfrei"`; iPad PNG
    "Klausurphase Haupttermin WS 2026/27" as a pale band in a red edge under the numbers of 01.–06.02. and 08.–13.02. (not a solid
    chip), hatched "Vorlesungsfrei" bands from So 14.02.; iPhone PNG the same as rails under the dots, red dots only on Mo 08.
    and Mo 22. (exams), none on the period's other days.
  - `--date 2027-03-15` → legend "Prüfungsphase (geschätzt)", "vorlesungsfrei"; "HEUTE · MONTAG, 15. MÄRZ · VORLESUNGSFREI";
    `button "Di 30., 1 Termin, Prüfungsphase, geschätzt"`; iPad PNG "Nachholtermin WS 2026/27" dashed from Di 30.03. Plus `--tap
    "Do 18., "` → "DONNERSTAG, 18. MÄRZ · VORLESUNGSFREI", "Keine Termine an diesem Tag.".
  - `--date 2026-12-28` → legend without "Uni" for the Weihnachtspause (only Zwischentest 2's "Uni" on Fr 04.12.), `button "Mo
    28., 1 Termin, vorlesungsfrei"`, the row "Weihnachtspause" with the pause symbol; PNG hatched band from Mi 23.12. `--date
    2027-05-10` → iPad bands "Tag der Arbeit", "Christi Himmelfahrt", "Pfingstpause", "Fronleichnam"; with `--viewport
    ipad-portrait` the same names whole (`.txt`: "Christi Himmelfahrt" over two lines in the PNG), never "Tag" or "Christi" alone.
    `--date 2028-04-17 --viewport ipad --resize 590x1024` → `.after.txt` "Karfreitag", no "Ostermontag": its band on Mo 17.
    unnamed in `.after.png` ("Ostermonta" over "g" fails); `--viewport ipad-portrait --text-scale 1.6` (and 1.35) "Karfreitag"
    whole, no "Ostermontag", its band unnamed; `--viewport ipad,ipad-portrait` both names whole on one line. Whether a word fits
    goes by its letters' widths (`apps/mobile/src/ui/monthPhases.ts#bandLabel`, `textWidth`), so no window breaks it: `node
    scripts/web-shot.mjs --fit --route /termine --date 2028-04-17 --viewport ipad-narrow,ipad-portrait,ipad --fit-scales
    1,1.23,1.35,1.6` → in `fit.txt` no line naming "Ostermontag" or "Karfreitag" (a band broken inside its name would read
    `broken: Ostermontag » Ostermontag (Ostermonta|g)`). The head names a day the semester calendar names:
    `--date 2028-04-17 --viewport iphone` → "HEUTE · MONTAG, 17. APRIL · OSTERMONTAG"; `--date 2028-04-10 --tap "Fr 14., "` →
    "FREITAG, 14. APRIL · KARFREITAG"; `--tap "So 1., "` (16.11.) → "SONNTAG, 1. NOVEMBER · ALLERHEILIGEN"; `--date 2030-04-22`
    → "HEUTE · MONTAG, 22. APRIL · OSTERMONTAG (GESCHÄTZT)"; `--date 2029-12-27` → "… · WEIHNACHTSPAUSE (GESCHÄTZT)".
  - `--date 2030-03-01` (WS 2029/30 unpublished) → legend "vorlesungsfrei (geschätzt)"; `button "Di 26., 0 Termine,
    vorlesungsfrei, geschätzt"`; iPad PNG dashed "Vorlesungsfrei" bands, iPhone PNG rails as dashed lines, as the iPad's bands
    (stripes in the edge's colour, a zig-zag, fail). `--date 2029-12-27` → iPad band "Weihnachtspause", dashed.
  - `--date 2027-02-01 --route /termine --tap "Klausurphase Haupttermin WS 2026/27, läuft"` → "Prüfungsphase" over the title,
    no "Erledigt".
  - `npx vitest run apps/mobile/src/screens/dates/dayPhases.test.ts apps/mobile/src/ui/monthPhases.test.ts
    apps/mobile/src/ui/phaseColours.test.ts apps/mobile/src/ui/labels.test.ts apps/mobile/src/ui/hatchBackground.test.ts
    apps/mobile/src/screens/model/calendarNames.test.ts packages/core/src/study/semester/lectureFree.test.ts`: edges 3:1 on the
    card and on today's cell in all four looks, a band's name whole or none.
- `termine-filter`, `termine-filter-groups`, `termine-filter-links` (web; Mac for the sheet and filled symbol)
  - `WEB --route /termine --tap Filter` → "Themen und Gruppen", "THEMEN", "GRUPPEN, DENEN DU FOLGST", "Quellen", "Quelle fehlt?",
    `switch "Karriere"` holding `switch [checked]`.
  - `--tap Filter --tap Karriere --tap Fertig` → "SPÄTER · 43 TERMINE", "VERGANGEN · 42". `--tap Filter --tap "Freie
    Fachschaft" --tap Fertig` → no "Fachschaftssitzung", "SPÄTER · 43", "VERGANGEN · 40".
  - `--tap Filter --tap Quellen` → "Quellen und Interessen"; `--tap Filter --tap "Quelle fehlt"` → "Fehlt etwas?", `button
    "Senden" [disabled]`, `tab "Quelle" [selected]`.
- `termine-open`, `termine-new` (web) `--tap "Fachschaftssitzung, Mo"` → "Fachschaftssitzung", "Montag, 16. November", "heute",
  "20:15 · Mohlstraße 36, Raum E02", "Zentrale Daten · Freie Fachschaft"; plus `--tap "Quelle öffnen"` → `# opened:
  https://www.ffwtuebingen.de/`. `--tap "Neuer Termin"` → the form.
- `termine-more` (web) an iPad's "+n" chip lets a tap through to its day (`apps/mobile/src/ui/MonthGrid.tsx#MonthGrid`): `WEB
  --viewport ipad --route /termine --tap "+3" --expect "DONNERSTAG, 29. OKTOBER" --expect-aria 'button "Do 29., 4 Termine"
  [pressed]'` → exit 0, the log line `tap "+3": button "Do 29., 4 Termine" lies over it: pressed the middle of its own box, as a
  finger would` (the tap's fallback, about 10 s); without `--tap "+3"` exit 1.
- `termine-lock` (web, first start without the Uni-Login) `apps/mobile/src/screens/dates/CalendarScreen.tsx#CalendarScreen`
  - `node scripts/web-shot.mjs --no-demo --viewport iphone --date 2026-11-16 --time 14:00 --tap "Los geht" --tap Weiter --tap
    Weiter --tap Weiter --tap Weiter --tap Weiter --tap Später --tap "Seiten und Einstellungen" --tap-exact Termine --expect
    "Abgaben aus ILIAS" --expect "Mit deinem Uni-Login kommen die Abgabetermine deiner Kurse dazu." --expect-aria 'button
    "Uni-Login eintragen"' --name <run>` → exit 0 (the taps: `einrichtung.md` › `einr-finish`); `WEB --route /termine --expect
    "Abgaben aus ILIAS"` (the demo, signed in) exit 1.
- `termine-refresh` (web; Mac as `heute-refresh`) `apps/mobile/src/screens/model/useRefresh.ts#useRefresh`
  - `WEB --route /termine --network outside --clock 360000 --pull --wait 16000` → `iphone_termine.after.txt` "#
    announced: Aktualisieren fehlgeschlagen (15.n s after the pull)", then "Termine" and the eduVPN notice as before; the same on
    `/pruefungen` and `/anmeldungen`.
- `termine-vpn` (web; the App Store page: device) `apps/mobile/src/screens/shared/VpnNotice.tsx#VpnNotice`
  - `WEB --network outside --route /termine` → "ILIAS und Alma sind von außerhalb der Uni nur mit eduVPN erreichbar. Melde dich in der eduVPN-App an und aktualisiere dann. Schon verbunden? Dann antworten ILIAS und Alma gerade nicht, versuch es später noch einmal.", "Aktualisieren", "eduVPN im App Store" above "November
    2026". `--tap "eduVPN im App Store"` → `# opened: https://apps.apple.com/de/app/eduvpn-client/id1292557340`;
    `--tap-exact Aktualisieren` → the notice again (still outside).

Event detail (`apps/mobile/src/screens/dates/EventDetailScreen.tsx#EventDetailScreen`, `apps/mobile/src/screens/dates/eventText.ts#registrationLine`):

- `detail-alma-registration` (web; Mac for the switch's look; unit) "In Alma angemeldet" on an exam of a module still ahead: the
  student records their registration, the module turns "angemeldet" for that sitting, off puts back what it was
  `apps/mobile/src/screens/dates/almaRegistration.ts#almaRegistration`, `apps/mobile/src/screens/dates/almaRegistration.ts#withdrawPatch`,
  `apps/mobile/src/screens/dates/AlmaRegistrationRow.tsx#AlmaRegistrationRow`. `DEC` = `node scripts/web-shot.mjs --date
  2026-12-10 --time 10:00 --viewport iphone,ipad` (B180 not registered, S100 registered for its 2. Versuch, the Haupttermin's
  window open; each also with `--dark`).
  - `DEC --route /pruefungen --expect-aria 'button "Sa 30.01. B180 Jahresabschluss nicht angemeldet' --expect-aria 'button "In
    Alma anmelden'` → exit 0.
  - `DEC --route /pruefungen --tap "Sa 30.01. B180 Jahresabschluss" --expect-aria 'switch "In Alma angemeldet Modulstatus: läuft"'
    --tap "In Alma angemeldet" --expect-aria 'switch "In Alma angemeldet Abmelden bis Fr 29.01." [checked]' --tap "Seiten und
    Einstellungen" --tap-exact Prüfungen --expect "Anmeldung 07.12. – 18.01. · läuft · noch 39 Tage · angemeldet" --expect
    "abmelden bis Fr 29.01." --expect "3 von 5 angemeldet" --expect-aria-not 'button "Sa 30.01. B180 Jahresabschluss nicht
    angemeldet'` → exit 0: both exams of the Haupttermin registered, so "angemeldet" is the group's word in its header
    (`sharedPill`), and the season card's checklist ticks B180 (E230 is ticked by Alma's page, E210 and S220 still wait).
  - The same up to the switch, then `--link /studium/B180 --expect-aria "Status angemeldet"` → exit 0 (the module page).
  - Off again in the same visit: `DEC --route /pruefungen --tap "Sa 30.01. B180 Jahresabschluss" --tap "In Alma angemeldet" --tap
    "In Alma angemeldet" --expect-aria 'switch "In Alma angemeldet Modulstatus: läuft"' --tap "Seiten und Einstellungen"
    --tap-exact Prüfungen --expect-aria 'button "Sa 30.01. B180 Jahresabschluss nicht angemeldet' --expect-not "abmelden bis Fr
    29.01." --expect-aria 'button "In Alma anmelden'` → exit 0. In a later visit (the rule): `--tap "In Alma angemeldet" --back
    --tap "Sa 30.01. B180 Jahresabschluss" --tap "In Alma angemeldet"` → the same "Modulstatus: läuft", plus `--link /studium/B180
    --expect-aria 'button "Prüfung in 51 Tagen, Sa 30.01., 10:00–11:00"'` (the module page names no status for "läuft"). A retake: `DEC --route
    /pruefungen --tap "Mo 08.02. S100 Mathe" --tap "In Alma angemeldet" --expect-aria 'switch "In Alma angemeldet Modulstatus:
    nicht bestanden"' --link /studium/S100 --expect-aria "Status nicht bestanden"` → exit 0 (S100's 2. Versuch off: its 1st failed).
  - A Nachholtermin switched off in a later visit gives way to a Haupttermin exam still ahead (`withdrawPatch`), which it would
    hide from Prüfungen; once that exam has passed, it stays. `R` = `/termine/central:edge-2027-03-31-nachholklausur-s100-mathe`.
    `DEC --demo edge --viewport iphone --route /pruefungen --link R --expect-aria 'switch "In Alma angemeldet Angemeldet zum
    Haupttermin"' --tap "In Alma angemeldet" --back --expect "Mi 31.03. S100 Mathe" --expect-not "Mo 08.02. S100 Mathe" --link R
    --tap "In Alma angemeldet" --expect-aria 'switch "In Alma angemeldet Modulstatus: nicht bestanden"' --back --expect "Mo 08.02.
    S100 Mathe" --link "/modulstatus?code=S100" --expect-aria 'button "Prüfung Haupttermin"'` → exit 0. After the Haupttermin,
    a retake: `node scripts/web-shot.mjs --demo edge --date 2027-03-01 --time 10:00 --viewport iphone --route
    "/modulstatus?code=S100" --tap "Status angemeldet" --role option --tap-exact "nicht bestanden" --tap Fertig --link /pruefungen
    --link R --tap "In Alma angemeldet" --back --link R --tap "In Alma angemeldet" --expect-aria 'switch "In Alma angemeldet
    Modulstatus: nicht bestanden"' --back --link "/modulstatus?code=S100" --expect-aria 'button "Prüfung Nachholtermin"'
    --expect-aria 'button "Versuch 2. Versuch"'` → exit 0. Leave the page with `--back`: a `--link` to a page still on the
    stack shows that same visit again, so its `before` is still held.
  - No switch: `DEC --route /termine/central:2027-01-15-zwischentest-3-s100-mathe --expect "Zwischentest 3 S100 Mathe"
    --expect-aria-not 'switch "In Alma'` and `DEC --route /termine/central:2027-02-06-klausur-b110-bwl --expect "Klausur B110 BWL"
    --expect-aria-not 'switch "In Alma'` (B110 passed) → exit 0; `--route /termine/central:2027-01-30-klausur-b180-jahresabschluss
    --expect-aria-not 'switch "In Alma'` → exit 1.
  - Fit, each viewport in 1 pt steps (`--viewport iphone --fit-widths 320-440:1`, `ipad-narrow` 320-700:1, `ipad-portrait`
    744-1032:1, `ipad` 1024-1376:1): `node scripts/web-shot.mjs --fit --date 2026-12-10 --time 10:00 --route
    /termine/central:2027-01-30-klausur-b180-jahresabschluss --name <run>`, also with `--demo worst`; on (`--route /pruefungen
    --tap "Sa 30.01. B180 Jahresabschluss" --tap "In Alma angemeldet"`), a retake off ("Modulstatus: nicht bestanden": `--tap
    "Mo 08.02. S100 Mathe" --tap "In Alma angemeldet"`), and the catalog's longest module title (B340A, 82 letters) on its exam
    page: `--demo worst --route /termine/own:demo-worst-exam` → each exit 0, `fit.txt` without a `new` line.
  - Unit: `npx vitest run apps/mobile/src/screens/dates/almaRegistration.test.ts` (when it shows: passed, failed in its 2nd and
    3rd attempt, recognised, interim test, no module, written, estimated; what on writes; what off restores).

- `detail-unofficial` (web; Mac for the ⓘ) `apps/mobile/src/ui/unofficial.ts#guessState`, `apps/mobile/src/ui/UnofficialMark.tsx#showUnofficial`
  - `WEB --date 2026-11-24 --time 10:00 --route /termine` → "Fragestunde S100 Mathe" "inoffiziell" "in 2 Tagen · 16:15–17:45 ·
    S100" (no "geschätzt"; the demo's invented unofficial date, `docs/demo.md`). Plus `--tap Fragestunde --tap-exact
    Inoffiziell` → "Veranstaltung · S100 Mathe", "Donnerstag, 26. November", "in 2 Tagen", `button "Inoffiziell"`,
    "16:15–17:45 · Raum folgt"; the dialog "Inoffiziell" "Achtung, inoffiziell: Diese Info ist nicht offiziell bestätigt.".

- `detail-group-dates` (web, `--demo edge`: the normal demo has no date per tutorial weekday; unit) a date for one
  weekday's tutorial groups (central `fuer`) says "je nach Gruppe" while the student's group isn't known (none, one Alma
  cancelled, or Alma groups on two weekdays), its detail offers "Gruppe wählen" (not for Alma's), and a pick leaves that group's
  date only; one title's dates are one sheet per week of tutorials, also when due across a weekend
  `apps/mobile/src/screens/model/events.ts#eventPills`, `packages/core/src/sources/groupDates.ts#forMyGroups`,
  `packages/core/src/sources/groupDates.ts#courseToPick`
  - The edge case's sheets (`packages/demo/src/edge/central.ts#edgeCentralFile`): "B180 Jahresabschluss: Abgabe Übungsblatt 5
    (Tutorium Di)", "(Tutorium Mi)" and "(Tutorium Do)" on 29.11., 30.11. and 01.12. for a run in the week of 23.11. B180's
    Tutorium is a course the demo student has no group for.
  - `node scripts/web-shot.mjs --demo edge --date 2026-11-27 --time 10:00 --viewport iphone --route /termine --expect-aria 'button
    "B180 Jahresabschluss: Abgabe Übungsblatt 5 (Tutorium Di), geschätzt, je nach Gruppe, So 29.11. · in 2 Tagen · 12:00 · B180"'
    --name <run>` → exit 0, Mi and Do alike, "SPÄTER · 44 TERMINE"; without `--demo edge` exit 1. iPad the pills "geschätzt" and
    "je nach Gruppe" (`--viewport ipad --expect "Abgabe Übungsblatt 5 (Tutorium Di) geschätzt je nach Gruppe in 2 Tagen"`: exit 0,
    the pills without the iPhone's " · "); `--route /` (Heute) the same three rows.
  - `WEB --demo edge --viewport iphone --date 2026-11-27 --route /termine --tap "Übungsblatt 5 (Tutorium Di)"` → "in 2 Tagen ·
    geschätzt · je nach Gruppe", `button "Gruppe wählen"`; plus `--tap "Gruppe wählen"` → "Jahresabschluss Tutorium", "Gruppe 1"
    … "Gruppe 7" "fällt aus", "Besuche ich nicht"; plus `--tap-exact "Gruppe 3"` (Mi) → Termine with only "(Tutorium Mi)"
    "geschätzt · in 3 Tagen · 12:00 · B180" (`--expect "B180 Jahresabschluss: Abgabe Übungsblatt 5 (Tutorium Mi)" --expect-not
    "(Tutorium Di)"`: exit 0, without `--demo edge` exit 1); `--tap-exact "Gruppe 6"` (Fr: no date of its own) → all three,
    still "je nach Gruppe" (`--expect "Übungsblatt 5 (Tutorium Mi) geschätzt · je nach Gruppe" --expect "Übungsblatt 5 (Tutorium
    Do) geschätzt · je nach Gruppe"`: exit 0); `--tap-exact "Besuche ich nicht"` → none (`--expect "SPÄTER · 41 TERMINE"
    --expect-not "Übungsblatt 5 (Tutorium"`: exit 0). Each without `--demo edge`: exit 1.
  - Alma cancelled the student's group (web with a scratch fixture only, not in the edge case: the same sheet for S100's Mo, Di
    and Mi groups on 28., 29. and 30.11., and `"abgesagt": true` on S100's Tutorium group 2, Mi 14:00, the demo student's ILIAS
    "Tutorium Gruppe 2", in `veranstaltungen.json`, put in before `--build` and taken out after; the snapshot tests pin those
    files): `WEB --viewport iphone --date 2026-11-25 --route /termine --tap "weitere Termine zeigen"` → all
    three S100 rows "geschätzt · je nach Gruppe"; `--tap "Übungsblatt 9 (Tutorium Mo)"` instead → `button "Gruppe wählen"`,
    and its picker says "Deine Gruppe laut ILIAS fällt laut Alma aus. Wähle eine andere." with "Gruppe 2" "fällt aus".
  - Unit: `npx vitest run packages/core/src/sources/groupDates.test.ts apps/mobile/src/services/studyView.test.ts
    apps/mobile/src/screens/model/events.test.ts`

- `detail-head`, `detail-done`, `detail-source` (web; Safari: device)
  - `WEB --route /termine --tap "Abgabe Übungsblatt 4, Mi"` → "Frist · S100 Mathe", "Mittwoch, 18. November", "in 2 Tagen",
    "Erledigt" "offen", "ILIAS-Kalender", "Quelle öffnen"; `--tap Erledigt` → "abgehakt, nicht mehr in Heute, Erinnerungen und
    Widgets"; `--tap "Quelle öffnen"` instead → `# opened: https://ovidius.uni-tuebingen.de/goto.php/exc/5310130`.
  - `WEB --route /termine --tap "Mi 18., 2" --tap "Abgabe Übungsblatt 4, Mi" --tap Erledigt --tap Zurück` → `button "Mi 18., 2
    Termine"`, iPhone row "erledigt · in 2 Tagen · 12:00 · S100" (iPad struck through, PNG). Without the day tap: the Später row
    the same. `WEB --viewport iphone --route / --tap "Abgabe Übungsblatt 4" --tap Erledigt --tap Zurück` → Heute keeps only
    "Feedback: Abgabe Übungsblatt 4" "in 9 Tagen · 12:00 · Mathe". `WEB --route /termine --tap "die letzten zuerst" --tap "Abgabe
    Übungsblatt 3" --tap Erledigt --tap Zurück` → under "Mi" "11.11." "erledigt · vor 5 Tagen · 12:00" (iPhone; iPad struck
    through).
  - One submission from the central data and ILIAS: the switch shows the pair's tick, says which half carries it, and off
    clears both. `apps/mobile/src/screens/dates/eventTick.ts#eventTick` — `npx vitest run
    apps/mobile/src/screens/dates/eventTick.test.ts`. On screen (web, `--demo edge`: S100's sheet 4 also as a central deadline):
    `node scripts/web-shot.mjs --demo edge --date 2026-11-16 --time 14:00 --viewport iphone --route /termine --tap-exact "Abgabe
    Übungsblatt 4, Mi 18.11. · in 2 Tagen · 12:00 · S100" --tap Erledigt --tap Zurück --tap "S100 Mathe: Abgabe Übungsblatt 4"
    --expect "mit der ILIAS-Abgabe abgehakt, nicht mehr in Heute, Erinnerungen und Widgets" --name <run>` → exit 0 (the central
    half's switch shows the ILIAS half's tick); without `--demo edge` the last tap finds nothing (exit 1). With `--desktop` (the
    Windows app's, without reminders and widgets) `--expect "mit der ILIAS-Abgabe abgehakt, nicht mehr in Heute"` and
    `--expect-not "Widgets"` (`apps/mobile/src/screens/dates/eventTick.ts#tickDetail`, the same test).
    A sheet's dates "je nach Gruppe" are one tick: on ticks every weekday's date, off clears them all, after a pick also those
    the list no longer shows, from ILIAS's row too (same test); a sheet with two dates for one weekday's groups is no one tick
    (`packages/core/src/sources/groupDates.ts#forMyGroups` — `npx vitest run packages/core/src/sources/groupDates.test.ts`).
    On screen with `--demo edge` (the `detail-group-dates` sheets): `WEB --demo edge --viewport iphone --date 2026-11-25 --route
    /termine --tap "Übungsblatt 5 (Tutorium Di)" --tap Erledigt --tap Zurück --tap "weitere Termine zeigen" --expect "erledigt ·
    geschätzt · je nach Gruppe"` → exit 0, all three B180 rows so (without `--demo edge` exit 1); `--tap "Gruppe wählen" --tap-exact "Gruppe 3"` after `Erledigt` instead → only
    "(Tutorium Mi)", "erledigt · geschätzt · in 5 Tagen".
  - `--tap "Abende mit Literatur und Musik, läuft"` → "16.–19.11.", "heute", "Quelle: Rundmail des Deutschen Seminars vom
    05.11.2026", no "Quelle öffnen"; `--date 2026-11-17` → "läuft". "geprüft …" (web, `--demo edge`: every `geprueft` of the
    normal demo is empty, the edge case gives this entry one): `node scripts/web-shot.mjs --demo edge --date 2026-11-16 --time
    14:00 --viewport iphone --route /termine --tap "Abende mit Literatur und Musik, läuft" --expect "geprüft 12.11.2026" --name
    <run>` → exit 0, the source line ends "· Quelle: Rundmail des Deutschen Seminars vom 05.11.2026 · geprüft 12.11.2026";
    without `--demo edge` exit 1.
  - `WEB --route /anmeldungen --tap "Versicherungen: Anmeldung geschätzt"` → "Dienstag, 1. Dezember", "in 15 Tagen · geschätzt
    · freiwillig", "Anmeldung bis 01.12.2026".
- `detail-registration`, `detail-course` (web; colour in the PNG)
  - `WEB --route /anmeldungen --tap "Steuern verstehen – clever"` → "Anmeldung bis 23.11.2026" (amber); `WEB --route
    "/termine/ilias:grp%2F5310162%2Fregistration"` (S100's ILIAS group, which no list leads to: `anm-own-group`) → "Aus ILIAS ·
    S100 Mathe", "angemeldet · Anmeldung ab 14.10.2026" (green).
  - `WEB --route /anmeldungen --tap "Macroeconomics II"` → "Frist · E230 Makro II", "11.–22.01.", "in 56 Tagen", "09:00–23:59 ·
    Alma", "Anmeldung ab 11.01.2027 bis 22.01.2027".
- `detail-note`, `detail-hide`, `detail-own`, `detail-missing` (web)
  - `WEB --route /termine --tap "Fachschaftssitzung, Mo" --type "Testnotiz Raum" --tap Zurück --tap "Fachschaftssitzung, Mo"` →
    `textbox "Meine Notiz":` with `/placeholder: Notiz` and `text: Testnotiz Raum`.
  - `--tap "Fachschaftssitzung, Mo" --tap Ausblenden` → back, no "Fachschaftssitzung", "Ausgeblendet. Rückgängig"; plus `--tap
    Rückgängig` → `.after.txt` equals `.txt`.
  - `WEB --route "/termine/own:demo-lerngruppe-b180"` → "Veranstaltung · B180 Jahresabschluss", "Dienstag, 17. November",
    "18:00–19:30 · Universitätsbibliothek, Gruppenraum 3", `textbox "Meine Notiz":` with `/placeholder: Notiz` and
    `text: Buchungssätze aus Blatt 3 mitbringen.`,
    "Bearbeiten", "Löschen", "Eigener Termin". `WEB --route /termine --tap "Lerngruppe Jahresabschluss" --tap Löschen` →
    "SPÄTER · 43 TERMINE", "Termin gelöscht.".
  - `WEB --route /termine/gibt-es-nicht` → "Diesen Termin gibt es nicht mehr.".
- `detail-pinned` (device: no keyboard on web, Mac can't focus the field).

Neuer Termin (`apps/mobile/src/screens/dates/NewEventSheet.tsx#NewEventSheet`; web; Mac for native pickers and menu):

- `neu-form` `WEB --route /termin-neu` → `button "Hinzufügen" [disabled]`, `textbox "Titel"` (its placeholder "z. B. Abgabe Hausarbeit"), `tab "Frist"
  [selected]`, `tab "Termin"`, `tab "Prüfung"`, `button "Modul ohne"`, `textbox "Datum": 2026-11-16`, `switch "Uhrzeit"`; `--type
  "Testtermin m1"` → Hinzufügen enabled.
- `neu-add`, `neu-cancel` `WEB --route /termine --tap "Neuer Termin" --type "Testtermin m1" --tap Hinzufügen` → "Testtermin m1"
  first under HEUTE, "Termin angelegt."; plus `--tap "Testtermin m1, Mo"` → "Frist", "heute", "Bearbeiten", "Eigener Termin".
  With `--tap Abbrechen` instead → no row.
- `neu-time` `WEB --route /termin-neu --tap Uhrzeit` → `switch "Uhrzeit" [checked]`, `textbox "Um": 10:00`; `--role tab --tap
  Termin --tap Uhrzeit` → `textbox "Von": 10:00`, `textbox "Bis": 11:30`. The switch in the row is named too, the row once
  (`apps/mobile/src/ui/switchNames.ts#switchNames`, `npx vitest run apps/mobile/src/ui/switchNames.test.ts`): `.aria.txt` `switch "Uhrzeit":`, under it `switch "Uhrzeit"`, never a bare
  `switch` nor "Uhrzeit Uhrzeit" (the Erledigt switch of a Termin's page is the same row).
- `neu-kind` `--role tab --tap Termin` → `tab "Termin" [selected]`; `--tap-exact Prüfung` → `tab "Prüfung" [selected]`. `WEB
  --route /termine --tap "Neuer Termin" --type "Testklausur m1" --role tab --tap Prüfung --tap Hinzufügen --tap "Testklausur
  m1, Mo"` → "Prüfung", "Testklausur m1", "Erledigt" "offen".
- `neu-module` `WEB --route /termin-neu --tap Modul` → `dialog` with `option "ohne" [selected]`, B180, B290, E210, E230, S100,
  S220; plus `--tap B180` → `button "Modul B180"`.
- `neu-edit`, `neu-save` `WEB --route "/termine/own:demo-lerngruppe-b180" --tap Bearbeiten` → "Termin bearbeiten", "Sichern",
  "Modul" "B180", `textbox "Datum": 2026-11-17`, `textbox "Von": 18:00`, `textbox "Bis": 19:30`; plus `--type "Lerngruppe Bilanz" --tap Sichern` → its page
  "Lerngruppe Bilanz", "Termin geändert.".
- `neu-time-error`, `neu-date-web` (web and the Windows app: the browser's own date and time fields; the native picker: Mac)
  `apps/mobile/src/ui/DateTimeRow.web.tsx#DateRow`, what it reads: `apps/mobile/src/ui/dateFieldValue.ts#fieldDay`,
  `apps/mobile/src/ui/dateFieldValue.ts#fieldMinute`
  - `WEB --viewport iphone --route /termin-neu --role tab --tap Termin --tap Uhrzeit --field Bis --type 08:00 --expect "Das Ende
    liegt vor dem Anfang." --expect-aria 'textbox "Bis": 08:00'` → exit 0; without `--type 08:00` exit 1.
  - A valid one saves: `WEB --viewport iphone --route /termine --tap "Neuer Termin" --type "Testtermin m1" --field Datum --type
    18.11.2026 --role tab --tap Termin --tap Uhrzeit --field Von --type 18:00 --field Bis --type 19:15 --tap Hinzufügen --tap "Mi
    18., " --expect "Testtermin m1 in 2 Tagen · 18:00–19:15"` → exit 0 (the harness types a day `TT.MM.JJJJ` into a date field as
    the field's `YYYY-MM-DD`). The fields show `TT.MM.JJJJ` and 24 hours (Chromium in German, as the Windows app starts it).
  - Typed key by key (as on Windows, not `--type`, which fills the whole value): digits fill the day, month and year in turn, the
    arrow keys step the part under the cursor, a click opens the calendar or the time list, and a day left half typed shows the
    row's day again once the field loses focus. By hand or a Playwright script with `page.keyboard`; the parsing: `npx vitest run
    apps/mobile/src/ui/dateFieldValue.test.ts`.
- `neu-bar-fit` (web; Mac for SF Pro) the sheet's bar at every width and text size: where "Abbrechen" and "Hinzufügen" don't fit
  side by side (twice the size on a phone up to 390 pt), "Hinzufügen" takes its own line at the right, the title under both;
  nothing cut; the bar draws what `sheetBarParts` returns and nothing else (where the title is under, the two ends with one gap
  between them, no empty slot for the title). `apps/mobile/src/ui/sheetBarLayout.ts#sheetBarLayout`,
  `apps/mobile/src/ui/sheetBarLayout.ts#sheetBarParts`, `apps/mobile/src/ui/SheetBar.tsx#SheetBar`
  - `node scripts/web-shot.mjs --fit --route /termin-neu --viewport iphone,ipad-narrow,ipad-portrait,ipad --name <run>`, then
    with `--demo worst` → exit 0, `fit.txt` without a `new` or `gone` line.
  - Unit: `npx vitest run apps/mobile/src/ui/sheetBarLayout.test.ts` (the phone widths that stack, and the row as drawn through
    `sheetBarParts`).

Prüfungen (`apps/mobile/src/screens/dates/ExamsScreen.tsx#ExamsScreen`, `apps/mobile/src/screens/dates/ExamPeriodCard.tsx#ExamPeriodCard`,
`apps/mobile/src/screens/dates/examState.ts#examPills`, `packages/core/src/study/view/examOverview.ts#examOverview`):

- `pruef-timeline`, `pruef-upcoming`, `pruef-period`, `pruef-rows`, `pruef-to-follow`, `pruef-rules` (web; Mac for strip and pins)
  - `WEB --route /pruefungen` → the season card's head "Anmeldung ab Mo 07.12." (what the season asks next) and "WS 2026/27",
    its lanes "Haupttermin · 2 Prüfungen", "Nachholtermin", "heute" among the months, legend "Anmeldung", "Prüfung",
    "Zwischentest", "geschätzt"; `--expect-not "Demnächst ·"` (no lane of its own for what lies outside the periods); PNG: in
    time order, the Haupttermin's amber window tied by a hairline to its band with a dot per exam day, the head in the normal
    ink (the window opens in 21 days); what lies outside the periods off every bar, hairline and band, on a line below where it
    has room: Zwischentest 2 (04.12.) and Zwischentest 3 (15.01.) rings, B290 (07.12.) a dot; the Nachholtermin on that line,
    its band dashed; "heute" and every month name ("Nov" may give way at 320 pt, never two names); "DEMNÄCHST" "Zwischentest 2 S100 Mathe" "in 18 Tagen · 17:00–18:00 · online in
    ILIAS", "B290 Global Strategy" "in 21 Tagen · 10:00–12:00 · Kupferbau, Hörsaal 25", "Zwischentest 3 S100 Mathe";
    "Haupttermin" "29.01. – 13.02. · in 74 Tagen", "Anmeldung 07.12. – 18.01. · in 21 Tagen", "Krank: sofort
    zurücktreten, …"; rows "B180 Jahresabschluss" "hinterher · in 75 Tagen · 10:00–11:00 · 17 % verstanden · 10 Karten fällig",
    "S100 Mathe" "angemeldet · 2. Versuch · im Plan · in 84 Tagen · 12:00–13:30 · abmelden bis Fr 05.02. · 48 % verstanden · 6
    Karten fällig"; "Nachholtermin" "30.03. – 10.04. · in 134 Tagen · geschätzt" "Anmeldung 08.–15.03. · in 112 Tagen"; "TERMIN
    FOLGT" E210, E230 ("Klausur 90 Min."), S220 ("Klausur 60 Min."); "Prüfungsamt und Hörsäle"; "REGELN". iPad: pins' second line
    "Sa 30.01.", "Mo 08.02.".
  - `--tap "B180 Jahresabschluss, Sa"` (`pruef-pin`) → "Klausur B180 Jahresabschluss", "Samstag, 30. Januar", "in 75 Tagen ·
    Haupttermin". `--tap "S100 Mathe angemeldet"` (`pruef-row-open`) → "Montag, 8. Februar", "in 84 Tagen · Haupttermin",
    "12:00–13:30 · Raum folgt". `--tap "Fr 04.12. Zwischentest 2"` → "17:00–18:00 · online in ILIAS (Prüfungsumgebung)".
  - `--tap "E210 Mikro II"` → module page "Prüfung: Termin folgt" (the exam's form is on its Modulinfo). `--tap "Prüfungsamt und Hörsäle"`
    (`pruef-contacts`) → "Kontakte & Orte". `--tap "Regeln der"` → "Abmelden und Rücktritt", "§ 22 Abs. 1 BRPO 2021, S. 79 f.",
    "§ 22 Abs. 2 und 4 BRPO 2021, S. 80", "Wiederholen", "Bestehen", "Einsicht und Überdenkung", "Nachteilsausgleich" "§ 18 Abs.
    3 BRPO 2021, S. 78".
- `pruef-window-open`, `pruef-alma` (web; Safari: device)
  - `node scripts/web-shot.mjs --date 2027-01-12 --time 10:00 --route /pruefungen --name <run>` → the season card's head
    "5 Prüfungen nicht angemeldet · noch 6 Tage" in amber (the checklist's count: B180, B290 and the three without a date; amber
    only within 7 days of the window's end, `--date 2027-01-10`: the same words in the normal ink), "Anmeldung 07.12. – 18.01. ·
    läuft · noch 6 Tage", `button "In Alma anmelden: öffnet Alma, dort Mein Studium, Studienplaner mit Modulplan, Modul,
    Anmelden"` once (the checklist's; the Haupttermin card has none while it shows), "nicht angemeldet · Prüfungsvorbereitung ·
    in 18 Tagen …" (B180), "angemeldet · 2. Versuch · …" (S100); `--date 2027-01-18` → "5 Prüfungen nicht angemeldet · nur noch
    heute", "läuft · endet heute"; plus `--tap "In Alma anmelden"` → `# opened:
    https://alma.uni-tuebingen.de/alma/pages/cs/sys/portal/hisinoneStartPage.faces`, `--tap "In Alma prüfen"` → `# opened:` Alma's
    `searchOwnEnrollmentInfo-flow`.
- `pruef-registration` (web; Mac for the check's look; unit) the season card's checklist while a window is coming up or open
  `apps/mobile/src/screens/dates/registrationChecklist.ts#registrationChecklist`,
  `apps/mobile/src/screens/dates/RegistrationBlock.tsx#RegistrationBlock`, `apps/mobile/src/screens/dates/useAlmaSwitch.ts#useAlmaSwitch`
  - `node scripts/web-shot.mjs --date 2026-12-10 --time 10:00 --route /pruefungen --name <run>` → under the timeline "Anmeldung
    Haupttermin" "2 von 5 angemeldet" "07.12. – 18.01. · läuft · noch 39 Tage", rows "Jahresabschluss" "noch anmelden · Sa 30.01. ·
    in 51 Tagen", "Mathe" "Mo 08.02. · in 60 Tagen", "Mikro II", "Quant. Methoden" "noch anmelden · Termin folgt", "Makro II" "laut
    Alma · Termin folgt" (`pruef-alma-read`),
    "In Alma: Mein Studium › Studienplaner (mit Modulplan) › Modul › Anmelden", "Keine automatische Anmeldung: …", "Unter einer
    Spezialisierung anmelden … · laut Infoveranstaltung EcoBA"; on 05.12. "07.12. – 18.01. · in 2 Tagen" and no Alma button.
  - One tap: `--viewport iphone --tap "B180 in Alma angemeldet" --expect "3 von 5 angemeldet" --link /studium/B180 --expect-aria
    "Status angemeldet"` → exit 0; again in the same visit `--tap "B180 in Alma angemeldet" --tap "B180 in Alma angemeldet"
    --expect "2 von 5 angemeldet"`; a module without a date `--tap "E210 in Alma angemeldet" --expect-aria 'checkbox "E210 in Alma
    angemeldet" [checked]'` → exit 0, "Termin folgt" then says "angemeldet · Klausur 90 Min.".
  - Unit: `npx vitest run apps/mobile/src/screens/dates/registrationChecklist.test.ts`.
- `pruef-alma-read` (web; unit) what Alma's page "Belegungen" lists (U7): an exam it lists as "zugelassen" or "angemeldet" is
  registered, its checklist row "laut Alma" with a check that is no control; "nicht angemeldet" only where every entry is another
  module's; what no exam takes under "Weitere Belegungen in Alma", opening Alma. The demo's page lists E230 from 07.12.
  (`packages/demo/src/alma/registrations.ts#demoRegistrations`), the worst case also X901 of no module of the student's
  `apps/mobile/src/screens/dates/almaEnrollments.ts#almaExamState`, `apps/mobile/src/screens/dates/almaEnrollments.ts#almaLeftOver`,
  `apps/mobile/src/screens/dates/AlmaLeftOverGroup.tsx#AlmaLeftOverGroup`, `packages/uni/src/alma/enrollments.ts#readEnrollments`
  - `node scripts/web-shot.mjs --date 2026-12-10 --time 10:00 --route /pruefungen --viewport iphone,ipad --expect "laut Alma ·
    Termin folgt" --expect "2 von 5 angemeldet" --expect-aria 'img "E230 laut Alma angemeldet"' --expect-aria-not 'checkbox "E230'
    --expect-aria 'button "Sa 30.01. B180 Jahresabschluss nicht angemeldet' --expect-not "Weitere Belegungen in Alma" --name
    <run>` → exit 0; `--date 2026-12-05` (window still to open) `--expect-not "laut Alma"` → exit 0.
  - `node scripts/web-shot.mjs --demo worst --date 2026-12-10 --time 10:00 --viewport iphone --route /pruefungen --scroll 1050
    --name <run>` → "WEITERE BELEGUNGEN IN ALMA", "X901-2 Seminar zu ausgewählten Fragen …" "angemeldet · Di 02.03." with the
    "opens in the browser" end, above "Demnächst". After the window (`--date 2027-01-20`, no `--scroll`): "Termin folgt" "Makro II"
    "angemeldet · Klausur 90 Min.", and X901 still under "Weitere Belegungen in Alma".
  - Fit: `node scripts/web-shot.mjs --fit --date 2026-12-10 --time 10:00 --route /pruefungen --name <run>`, also with `--demo
    worst` → each exit 0, `fit.txt` without a `new` line.
  - Unit: `npx vitest run packages/uni/src/alma/enrollments.test.ts apps/mobile/src/screens/dates/almaEnrollments.test.ts
    apps/mobile/src/screens/dates/examState.test.ts apps/mobile/src/services/enrollments.test.ts packages/demo/src/transport.test.ts`.
- `pruef-deadlines` (web; unit) "Fristen" `apps/mobile/src/screens/dates/decisionDeadlines.ts#decisionDeadlines`,
  `apps/mobile/src/screens/dates/withdrawal.ts#withdrawDay`
  - `node scripts/web-shot.mjs --date 2026-12-10 --time 10:00 --route /pruefungen --name <run>` → "FRISTEN" "Nachteilsausgleich
    beantragen" (Sa 02.01., 4 Wochen vor B180), "Anmeldung Haupttermin endet" (Mo 18.01.), "Abmelden S100 Mathe" "… ohne Grund,
    Prüfung Mo 08.02." (Fr 05.02.), "Anmeldung Nachholtermin endet" "… ab Mo 08.03. · eigene Anmeldung für jede Wiederholung"
    (Mo 15.03.), in that order. Unit: `npx vitest run apps/mobile/src/screens/dates/decisionDeadlines.test.ts`.
- `pruef-resit-due`, `pruef-late`, `pruef-result-open` (web after a status run; unit)
  `packages/core/src/study/view/resitDue.ts#resitDue`, `apps/mobile/src/screens/dates/UndatedModules.tsx#DueRows`
  - `node scripts/web-shot.mjs --date 2027-03-09 --time 10:00 --route "/modulstatus?code=B180" --role button --tap Status --tap
    "nicht bestanden" --tap Fertig --tap "Seiten und Einstellungen" --tap-exact Prüfungen --name <run>` → "Anmeldung
    Nachholtermin" "0 von 2 angemeldet", "Jahresabschluss" "noch anmelden · Termin folgt"; in the Nachholtermin's card "B180"
    "nicht bestanden · noch anmelden · Termin folgt · eigene Anmeldung nötig"; no B180 under "TERMIN FOLGT". The same at
    `--date 2027-03-20` with `--tap "Sa 10.04. B290 Global Strategy" --tap "In Alma angemeldet" --back` (B290 registered, the
    window over) → "Nicht angemeldet? Nachträglich nur auf schriftlichen Antrag …", B180 "nicht bestanden · Termin folgt",
    `--expect-not "eigene Anmeldung nötig"` exit 0 (review V1).
  - `--date 2027-01-27 --route /pruefungen` → the Haupttermin card "Anmeldung 07.12. – 18.01. · vorbei", "Nicht angemeldet?
    Nachträglich nur auf schriftlichen Antrag beim Prüfungsausschuss, vor der Prüfung.", `--tap Prüfungsamt` → "Kontakte & Orte".
  - `--date 2027-02-20 --route /pruefungen` → "VERGANGEN" "S100 Mathe" "Ergebnis offen · Note eintragen · 12:00–13:30", no S100
    under "TERMIN FOLGT"; `--tap "S100 Mathe"` → the module's status page. Unit: `npx vitest run
    packages/core/src/study/view/examOverview.test.ts apps/mobile/src/screens/dates/examState.test.ts`.
- `pruef-season`, `pruef-retake` (web after a status run; unit)
  - `node scripts/web-shot.mjs --date 2027-02-08 --time 10:00 --route /pruefungen --name <run>` → "S100 Mathe heute",
    "Haupttermin · 2 Prüfungen", "Haupttermin" "29.01. – 13.02. · läuft", "Anmeldung … · vorbei", "B180 Jahresabschluss"
    "nicht angemeldet · 10:00–11:00", no B110 row, legend "vorbei" and `--expect-not "geschrieben"` (B180 is past without a
    registration: never "geschrieben", review X1); PNG: the card starts 26.01., the band drawn whole from 29.01. with its edge,
    B180 (30.01.) a hollow ring in the faint colour, S100's dot standing on today's line on its halo, B290 on a line of its own. The same row and both marks at `--date 2027-02-01` and `--date 2027-02-13` (`--viewport iphone --expect "Haupttermin ·
    2 Prüfungen"`, exit 0; review V1); on 01.02. "heute" right of today's line and "Feb", which it would cover, left out, "Mär"
    and "Apr" on their hairlines; on 13.02. the band's end clear of today's line.
  - `node scripts/web-shot.mjs --date 2027-02-10 --time 10:00 --route "/modulstatus?code=S100" --tap "Status angemeldet" --tap
    bestanden --type 1,7 --tap Sichern --tap Fertig --tap "Seiten und Einstellungen" --tap-exact Prüfungen --name <run>` →
    legend "geschrieben" (S100's small faint dot) and "vorbei" (B180's faint ring), "S100 Mathe" "bestanden · 12:00–13:30"
    "1,7", "Note 1,7 gesichert.".
  - `… --route "/modulstatus?code=B180" --role button --tap Status --tap "nicht bestanden" --tap Fertig --tap "Seiten und
    Einstellungen" --tap-exact Prüfungen …` → "nicht bestanden · 10:00–11:00 · Wiederholung spätestens im WS 27/28", at
    `--date 2027-02-08` `--expect-aria "Prüfung geschrieben geschätzt" --expect-aria-not "Prüfung vorbei"` (the legend; a result
    needs a registration: B180's small faint dot, never the ring, review Y1); S100 with
    `--tap "Status angemeldet" --tap "nicht bestanden" --type 5,0 --tap Sichern` → no Wiederholung line; B180 `--tap anerkannt`
    → "anerkannt · 10:00–11:00".
  - `npx vitest run apps/mobile/src/screens/dates apps/mobile/src/ui/examSeason.test.ts apps/mobile/src/ui/seasonLanes.test.ts
    apps/mobile/src/ui/seasonMarks.test.ts apps/mobile/src/ui/seasonAction.test.ts apps/mobile/src/ui/seasonAxis.test.ts packages/core/src/study/view/examOverview.test.ts
    packages/core/src/study/exams/exams.test.ts` (`seasonMarks.test.ts`: every mark of the card 3:1 on the card and on a band in
    the four looks; `seasonLanes.test.ts`: a running period drawn whole with a mark per exam it counts, dates outside the periods
    clear of bars, hairlines and bands, no two marks meeting at 320 pt, today's line under every mark; `seasonAxis.test.ts`:
    "heute" never hides the only month name or two).
- `pruef-five` (web; Mac for the dots) the season card with five exams in the Haupttermin (TestFlight build 10, 05.12.)
  `apps/mobile/src/ui/seasonLanes.ts#seasonLanes`, `apps/mobile/src/ui/seasonAction.ts#seasonAction`,
  `apps/mobile/src/ui/ExamSeasonTimeline.tsx#ExamSeasonTimeline`, `apps/mobile/src/ui/seasonAxis.ts#axisLabels`
  - `node scripts/web-shot.mjs --date 2026-12-05 --time 10:40 --viewport iphone --route "/modulstatus?code=B110" --tap "Status
    bestanden" --tap-exact angemeldet --tap "Geplant für" --tap-exact "WS 2026/27" --tap Fertig`, the same for E101 and S110
    after `--link "/modulstatus?code=E101"` and `--link "/modulstatus?code=S110"`, then `--tap "Seiten und Einstellungen"
    --tap-exact Prüfungen --expect "Haupttermin · 5 Prüfungen" --expect "Anmeldung ab Mo 07.12." --name <run>` → exit 0; PNG: the
    head in the normal ink; on a phone the Haupttermin's band alone (its five dots would meet), its name counting them, on an
    iPad five dots apart; the amber window 07.12.–18.01. tied to it; B290 (26.12.) and Zwischentest 3 (15.01.) on the line below,
    off the bar, beside "Nachholtermin" ending inside the card; every month name on its hairline (review 06.12.: "heute Dez" put
    Dez 120 pt right of its line): on a phone "heute" right of today's line and "Dez" left out, on an iPad "Dez" then "heute"; at
    390 pt the card about 170 pt tall.
- `pruef-past` (web) `node scripts/web-shot.mjs --date 2027-02-20 --time 10:00 --route /pruefungen --name <run>` → lanes
  "Nachholtermin · WS 2026/27", "Haupttermin · SS 2027" (the head names no semester then), legend "geschätzt"; PNG: the SS 2027
  window a dashed amber outline, as estimated as its band; B290 (13.03.) on a line of its own under the Nachholtermin's window; "Haupttermin" "SS 2027" "16.–30.07. · in 146 Tagen · geschätzt", "VERGANGEN" "B180 Jahresabschluss", "S100 Mathe"
  (no B110, E101, S110), "Einsicht in der Regel innerhalb von 4 Wochen nach dem Ergebnis · laut § 25 Abs. 2 und 3 BRPO 2021".
- `pruef-other-sitting` (unit `apps/mobile/src/ui/examSeason.test.ts`; web, `--demo edge`: the normal demo has no Nachholtermin
  exam date) `apps/mobile/src/ui/examSeason.ts#dayStrip`
  - `node scripts/web-shot.mjs --demo edge --date 2026-11-16 --time 14:00 --viewport iphone --route /pruefungen --expect-aria
    'button "S100 Mathe, Nachholtermin Mi 31.03."' --name <run>` → exit 0: the Nachholtermin card's strip marks S100's resit
    exam as the other sitting (S100 is in the Haupttermin); with `--expect "anderer Termin"` the season card's legend names it by
    a hollow square in the exam colour, as S100's mark on the Nachholtermin's band (review V2: the thinned dot stood 1.4:1; review
    06.12.: never "Nachholtermin", which names a period, and never a ring like the Zwischentest's); without `--demo edge` exit 1.
- `pruef-empty` (nobody: "Keine Prüfungen geplant." needs a calendar without an exam period still ahead, and the central data's
  runs to 08.10.2030; the normal demo also has B290 21 days ahead, and the finished student (`--demo done`) sees the two periods
  and S100's interim tests, which the app shows for a passed module; the product question: `docs/demo.md` › Finished study)
  `apps/mobile/src/screens/dates/ExamsScreen.tsx#ExamsScreen`.
- `pruef-vpn` (web; the App Store page: device) the eduVPN notice as on Termine `apps/mobile/src/screens/shared/VpnNotice.tsx#VpnNotice`
  - `WEB --network outside --route /pruefungen` → under "Prüfungen" `termine-vpn`'s notice, "Aktualisieren", "eduVPN im App
    Store", then "WS 2026/27" (the page as last read). `--tap "eduVPN im App Store"` → `# opened:
    https://apps.apple.com/de/app/eduvpn-client/id1292557340`. `WEB` alone and `--network offline` → no "eduVPN".

Anmeldungen (`apps/mobile/src/screens/dates/RegistrationsScreen.tsx#RegistrationsScreen`, `apps/mobile/src/screens/dates/registrationList.ts#windowStates`,
`packages/core/src/study/exams/registrations.ts#registrations`):

- `anm-phases`, `anm-axis`, `anm-when`, `anm-merged`, `anm-group`, `anm-estimated` (web; colours in the PNG)
  - `WEB --route /anmeldungen` → "Für dein Studium · offen" (legend "offen, vor heute blasser demnächst vorbei", axis
    "Okt Nov Dez Jan Feb Mär heute"): "Tutorien-Anmeldung S100 Mathe (ILIAS) Gruppe 2 · läuft seit Do 15.10., 18:00 · S100 ·
    ILIAS-Kurs S100, …", "Tutorial on Global Strategy läuft seit Mo 02.11. · bis Fr 04.12., 12:00 · in 18 Tagen · B290 · Alma",
    "Übung zu Jahresabschluss, Gruppe 3 …", "Steuern verstehen – clever fürs Studium sparen mit RWT läuft · bis Mo 23.11. · in 7 Tagen · Online-Formular" (no separate
    "Anmeldefrist Steuern verstehen"); "Freiwillig · offen" ("Online-Vortrag Versicherungen: Anmeldung geschätzt · läuft · …"); "Für dein Studium · demnächst" ("Prüfungsanmeldung Haupttermin WS 2026/27
    ab Mo 07.12. · in 21 Tagen · bis Mo 18.01. · Alma", "Macroeconomics II ab Mo 11.01., 09:00 · …", Nachholtermin); "… · vorbei"
    (eight, among them E230's first phase "Macroeconomics II 01.08.2026 – So 18.10., 23:59 · vor 29 Tagen · E230 · Alma");
    "Freiwillig · vorbei" (two).
  - `--tap "Prüfungsanmeldung Haupttermin WS 2026/27 ab"` (`anm-open`) → "07.12. – 18.01.", "Anmeldung ab 07.12.2026 bis
    18.01.2027", "Zentrale Daten · Prüfungsamt".
- `anm-soon` `node scripts/web-shot.mjs --date 2027-01-14 --time 10:00 --route /anmeldungen --name <run>` → "Prüfungsanmeldung
  Haupttermin WS 2026/27 läuft seit Mo 07.12. · bis Mo 18.01. · in 4 Tagen · Alma"; PNG amber, "Macroeconomics II … in 8 Tagen"
  not.
- `anm-closed` `WEB --viewport ipad --route /anmeldungen --scroll 1500` → PNG "vorbei" rows dimmed, grey bars; "Belegfrist
  Kolloquium „Neu am Fachbereich“" "bis So 18.10. · vor 29 Tagen · Alma" without a bar. Opening-day-only windows: `npx vitest
  run packages/core/src/study/exams/deadlines.test.ts`.
- `anm-talk-closes` (unit; web, `--demo edge`: the normal demo has no talk whose window names only its opening) such a
  window ends on the talk's day in its line, its amber, its bar, the axis and the event detail, as on Heute, and leaves with its
  "Anmeldefrist" entry a week after the talk; two talks of one title opening on the same day are two rows, each closing on its
  own day; a talk with an "Anmeldefrist" entry ending before the talk is one row closing on the entry's end, its "Anmeldestart"
  entry in it too; an entry that could end several talks opening together, or a talk's second such entry, is a row of its own;
  the detail of a talk's "Anmeldestart" entry ends and closes as its row `packages/core/src/study/exams/registrations.ts#Registration.closes`,
  `packages/core/src/study/exams/registrations.ts#registrationRow`,
  `apps/mobile/src/screens/dates/registrationList.ts#closesSoon`, `apps/mobile/src/ui/timeline.ts#axisBar`,
  `apps/mobile/src/screens/dates/eventText.ts#registrationLine` — `npx vitest run packages/core/src/study/exams/deadlines.test.ts
  apps/mobile/src/screens/dates/registrationList.test.ts apps/mobile/src/ui/timeline.test.ts
  apps/mobile/src/screens/dates/eventText.test.ts`. The edge case's talk on Fr 20.11.2026, its window opening Fr 13.11.
  (`angebote.json`, `packages/demo/src/edge/central.ts#edgeCentralFile`):
  - `node scripts/web-shot.mjs --demo edge --date 2026-11-16 --time 14:00 --viewport iphone --route /anmeldungen --expect-aria
    'button "Wie Märkte Vertrauen schaffen: Ökonomie der Reputation läuft seit Fr 13.11. · bis Fr 20.11. · in 4 Tagen"' --name
    <run>` → exit 0, amber in the PNG, the bar ending before the axis' end; `--date 2026-11-23` with `--expect-aria 'button "Wie
    Märkte Vertrauen schaffen: Ökonomie der Reputation Fr 13.11. – Fr 20.11. · vor 3 Tagen"'` → exit 0, under "vorbei"; `--tap
    "Wie Märkte Vertrauen schaffen" --expect "Anmeldung ab 13.11.2026 bis 20.11.2026"` → exit 0. Each without `--demo edge`:
    exit 1.
- `anm-own-group`, `anm-registered` (web; unit) the sign-up of an ILIAS group the student is in has no row: ILIAS shows it to the
  group's members only, so it was their own tutorial group and none of the others (Philip, 05.12.); a window ticked off, or Alma's
  beside their ILIAS group's, stays "angemeldet" (green; on screen `anm-course-tick`)
  `apps/mobile/src/screens/dates/datesModel.ts#semesterRegistrations`
  - `node scripts/web-shot.mjs --date 2026-11-16 --time 10:00 --viewport iphone --route /anmeldungen --expect-not "Tutorium
    Gruppe 2" --expect "Tutorien-Anmeldung S100 Mathe (ILIAS)" --name <run>` → exit 0.
  - The group stays named in the week and its sheets: `WEB --viewport ipad --tap "2 Lehrveranstaltungen: S100 Mathe, Übung"
    --expect "Tutorium · Gruppe 2 · ab 13.01." --tap "Tutorium · Gruppe 2" --expect "Tutorium · Gruppe 2 laut ILIAS"` → exit 0;
    `WEB --viewport iphone --route "/gruppe?kurs=WS%202026%2F27%7CS100%7Ctutorial" --expect "Gruppe 2 laut ILIAS Mi 14:15"` →
    exit 0.
  - `npx vitest run apps/mobile/src/screens/dates/datesModel.test.ts apps/mobile/src/services/notificationPlan.test.ts`: core's
    rows keep the window, so the reminders and the enrolment state read it as before.
- `anm-course-tick` (web; unit) one tick counts for every window of the course `packages/core/src/study/exams/enrollmentTicks.ts#tickedWindows`
  - `WEB --route /anmeldungen --tap "Macroeconomics II 01.08" --tap Erledigt --tap Zurück` → `.after.aria.txt` "Macroeconomics II
    angemeldet · ab Mo 11.01., 09:00 · in 56 Tagen · bis Fr 22.01., 23:59 · E230 · Alma", last under "Für dein Studium ·
    demnächst" (green bar in the PNG), beside the ticked "Macroeconomics II angemeldet · 01.08.2026 – So 18.10., 23:59 · …".
  - `npx vitest run packages/core/src/study/exams/deadlines.test.ts packages/core/src/central/adaptEvents.test.ts
    packages/core/src/sources/courseRegistrations.test.ts`: phases, a group's own window and the export's "Belegfrist <Code>
    <Titel>" date count together; B321's other course, another semester, an ILIAS sign-up and an exam registration stay apart;
    the export's date leaves `deadlines` (Heute, widgets) and takes its course's semester from the entry's `semester` (an SS
    window open in February is not the WS course; dates only for older exports). On screen nobody: the demo has no export date of a course without a
    series.
- `anm-mixed` (unit `registrationList.test.ts`; nobody on screen), `anm-largetext` (Mac, below).
- `anm-empty` (web, `--demo done`: the normal demo always has windows of its modules and the central data's for everyone)
  `apps/mobile/src/screens/dates/RegistrationsScreen.tsx#RegistrationsScreen`
  - `node scripts/web-shot.mjs --demo done --date 2026-11-16 --time 14:00 --viewport iphone --route /anmeldungen --expect "Gerade
    keine Anmeldungen offen oder angekündigt." --name <run>` → exit 0 because the fixture hides every window of the central data
    and the S100 tutorial group's in ILIAS and books no course in Alma (`packages/demo/src/done/hidden.ts#doneHiddenEvents`);
    without `--demo done` exit 1. The hidden ones include the tutorial sign-ups of five modules the student passed (S100, B180,
    E101, B110, S110), which the app shows a student who passed them. So this line proves the empty state, not what a real
    finished student sees there (the product question: `docs/demo.md` › Finished study).
- `anm-vpn` (web; the App Store page: device) the eduVPN notice as on Termine `apps/mobile/src/screens/shared/VpnNotice.tsx#VpnNotice`
  - `WEB --network outside --route /anmeldungen` → under "Anmeldungen" `termine-vpn`'s notice, "Aktualisieren", "eduVPN im App
    Store", then "FÜR DEIN STUDIUM · OFFEN" (the windows as last read). `--tap "eduVPN im App Store"` → `# opened:
    https://apps.apple.com/de/app/eduvpn-client/id1292557340`. `WEB` alone and `--network offline` → no "eduVPN".

- `termine-fit` (web; Mac for SF Pro) every text of Termine fits at every width and text size: the month's chips and phase bands
  (the longest day-off names in the worst case), the day's list. `scripts/fit-probe.mjs#probeLayout`,
  `scripts/fit-sweep.mjs#sweepViewport`
  - `node scripts/web-shot.mjs --fit --route /termine --viewport iphone,ipad-narrow,ipad-portrait,ipad --name <run>`, then with
    `--demo worst` (Christi Himmelfahrt, Ostermontag, Fronleichnam, Tag der Arbeit in the shown month; a band broken inside a word
    is a `broken` line naming it) → exit 0, `fit.txt` without a `new` line (the known ones in `scripts/fit-baseline.json`; a
    `gone` line and a finding only web has: `scripts/README.md` › Text fit).

Mac (not run): `RUN` = `scripts/mac-sim-run.sh --demo --appearance light --devices "iPhone 18 Pro,iPad Air 11-inch (M4)"`; no
`-saDate`, so compare layout, not numbers.

- `RUN --devices "iPhone 18 Pro" --routes "termine=/termine::scroll" --name termine-phone` → ‹ › and filter symbol, six weeks of
  marks in fixed slots, legend under the month, the day's head and two rows on the first screen.
- `RUN --devices "iPad Air 11-inch (M4)" --landscape --routes "termine=/termine" --name termine-ipad-land` → chips with times,
  legend in the head line; portrait: legend under the month.
- `RUN --devices "iPhone 18 Pro" --routes "filter=/termine::tap=Filter,neu=/termin-neu" --name termine-sheets` → native sheet,
  compact date picker, Modul menu row.
- `RUN --routes "pruefungen=/pruefungen::scroll" --name pruefungen` → strip without overlap, pins in rows.
- `RUN --routes "anmeldungen=/anmeldungen" --name anmeldungen`; `RUN --devices "iPhone 18 Pro" --text-size accessibility-large
  --routes "anmeldungen=/anmeldungen" --name anmeldungen-ax` → bars under the rows, titles in full.

## Gotchas

- B110, E101, S110 were passed in WS 2025/26: their exams are another cohort's and stand nowhere. With a later `--date` B290's
  own exam wanders into or past the Haupttermin.
- A window of up to a week shows only on its first and last day but is listed (and counted) on each; a ticked deadline leaves
  the month, not the list. Day numbers repeat across neighbouring months: keep the weekday in the label.
- Switches are tapped by title (Erledigt, Karriere, Uhrzeit); pickers on web: README › Driving conventions. Mac `::tap` reaches
  no switches, tabs or pickers, and labels with commas can't go in `--routes`.
