# Studium

`/studium`, `/studium/suche`, `/studium/musterplan`, every module page `/studium/<code>`, its Modulinfo `/studium/info/<code>`,
its status sheet `/modulstatus?code=<code>`, and `/zielnote` (shared with Einstellungen). Behaviour:
[`docs/screens.md` › Studium](../../../../docs/screens.md#studium).

## How to get to it (user POV)

- ≡ › Studium; Heute's ECTS or Gesamtnote tile. Magnifier → Suche; "Musterstudienplan" link. A module row anywhere (Studium,
  Teile, area chips, Suche, a Musterplan cell, Prüfungen, a session sheet's "Zum Modul", ≡'s modules) → its page; its last row
  "Modulinfo" → the Modulinfo; its ⋯ › "Status ändern" or Modulinfo's row "Status" → the sheet. The Zielnote row or
  Einstellungen › Zielnote → `/zielnote`.

## Sub-features

`WEB` = `node scripts/web-shot.mjs --date 2026-11-16 --name <run>` (week 6 of WS 2026/27; only the module page's "Als
Nächstes" depends on `--time`). Demo: 3. FS, Economics, Zielnote 2,0; Tag 412, Prognose 8 Semester, ECTS 51 / 180 · 111
geplant; first year passed but S100 (angemeldet, 2. Versuch), B180 running. Set-ups (files keep the first route's name):
`START <sem>` = `WEB --viewport iphone --route /einstellungen/angaben --tap Studienbeginn --tap "<sem>" --tap "Seiten und
Einstellungen" --tap-exact Studium`; `MASTER` = `WEB --viewport iphone --route /studiengang --tap Master --tap
"Accounting and Finance" --tap "Seiten und Einstellungen" --tap-exact Studium`.

Overview (`apps/mobile/src/screens/study/StudyScreen.tsx#StudyScreen`, `apps/mobile/src/screens/study/StudyTimeline.tsx#StudyTimeline`,
`apps/mobile/src/screens/study/journeyModel.ts#journeyView`):

- `studium-head`, `studium-journey`, `studium-balance` (web; Mac for the path's geometry) `apps/mobile/src/screens/study/JourneyPath.tsx#JourneyPath`
  - `WEB --route /studium` → `heading "Studium"`, `button "Suchen"`, "Tag 412 Prognose: 8 Semester", `button
    "Musterstudienplan"`, stations "1. Fachsemester, WS 2025/26, 18 von 30 ECTS" … "3. Fachsemester, WS 2026/27, 0 von 30 ECTS,
    36 geplant, du bist hier" `[pressed]` … "8. Fachsemester, SS 2029, 0 von 30 ECTS, länger als die Regelstudienzeit";
    diamonds "Orientierungsprüfung, bestanden" … "Bachelorarbeit, ab 10.04.2028"; `.txt` "Du bist hier", "B.Sc." "30.09.29",
    key "erledigt" "kommt" "freiwillig" "über der Regelstudienzeit"; "ECTS" "51 / 180 · 111 geplant", "Orientierungsprüfung"
    "bestanden", "Bachelorarbeit: Themenwahl in 197 Tagen", "Semester als Spalten", "Regeln und Fristen".
  - `START "SS 2027"` → "Noch 136 Tage bis zum Studienbeginn" (no "Tag"), label "WS 2026/27 · 0 / 36 ECTS". `START "WS 2022/23"`
    → "Prognose: über 10 Semester", stations to "10. Fachsemester, SS 2027", "über 10 Sem.", key adds "vorbei" "verpasst", "Frist
    für alle Prüfungen in 135 Tagen", label "9. FS · WS 2026/27 · 0 / 36 ECTS".
    `START "SS 2021"` → "Prognose: über 12 Semester", twelve stations. `START "SS 2026"` → "Tag 230" "von 1096 · noch 866 Tage",
    "Bachelorarbeit in 700 Tagen", "Prognose: in der Regelstudienzeit". Unit: `npx vitest run apps/mobile/src/screens/study/journeyModel.test.ts`.
  - "Regelstudienzeit vorbei" (web, `--demo done`: needs every ECTS past the regular time; `journeyView`'s `head`):
    `node scripts/web-shot.mjs --demo done --date 2026-11-16 --viewport iphone --route /studium --expect "Regelstudienzeit vorbei"
    --expect-aria 'button "7. Fachsemester, WS 2026/27, 0 von 30 ECTS, länger als die Regelstudienzeit, du bist hier"
    [pressed]' --name <run>` → exit 0, also "180 / 180", "Prognose: in der Regelstudienzeit", no "Tag"; without `--demo done`
    exit 1.
- `studium-semester`, `studium-station`, `studium-diamond` (web) `apps/mobile/src/screens/study/studyModel.ts#semesterGroups`,
  `apps/mobile/src/screens/study/journeyModel.ts#milestoneSemester`
  - Base: "3. FS · WS 2026/27 · 0 / 36 ECTS"; each row "6 ECTS" on the right; `button "B180 Jahresabschluss, läuft, Prüfung Sa
    30.01., 6 ECTS"`, `button "S100 Mathematische Methoden der Wirtschaftswissenschaft, angemeldet, Prüfung Mo 08.02.,
    Orientierungsprüfung, 6 ECTS"` (row "angemeldet · Prüfung Mo 08.02. · OP · Mathematische Methoden der
    Wirtschaftswissenschaft"), "E210 Mikro II" "läuft · Microeconomics II", `button "B220 Marketing, wählbar, 6 ECTS"`. A page
    for planning (Philip, 05.12.): `--expect-not "neue Fassung" --expect-not "Text geändert" --expect-not "3 neu"` on iPhone and
    iPad → exit 0, also with `--tap "Pflichtbereich"` (the Teile rows) and on `/studium/suche --type Mathe`; no "in 84 Tagen"
    either. The news stays: `--route /studium/S100 --expect "Neu und geändert"`, Heute `--expect "neue Unterlagen"`. Unit:
    `npx vitest run apps/mobile/src/screens/study/moduleRowParts.test.ts`. "MEILENSTEINE" "Variante
    wählen" "gewählt · laut Musterplan".
  - `--tap "4. Fachsemester"` → "4. FS · SS 2027 · 9 ECTS", "B240 Personal & Org.", "SQ100 Schlüsselqual."; Meilensteine only
    "Bachelorarbeit: Themenwahl". `--tap "7. Fachsemester"` → "7. FS · WS 2028/29" "Nichts geplant".
  - `--tap "Bewerbung fürs"` → bubble "Bewerbung fürs Auslandssemester" "im November 2026 · laut Website des Fachbereichs".
    `--viewport iphone --tap "Orientierungsprüfung, bestanden"` → "2. FS · SS 2026 · 30 / 30 ECTS", "MEILENSTEINE"
    "Orientierungsprüfung" "bestanden".
  - `--tap "B290 Global Strategy, läuft"` → its page "Prüfung in 21 Tagen" "Mo 07.12., 10:00–12:00".
- `studium-columns`, `studium-rules` (web; Mac for the look) `apps/mobile/src/screens/study/semesterPlan.ts#planColumns`,
  `apps/mobile/src/screens/study/studyRules.ts#studyRuleGroups`
  - `--tap "Semester als Spalten"` → iPhone "1. FS" "18/18" "B110" "E101" "S110" … "3. FS" "0/36", "2. FS Orientierungsprüfung" …
    "6. FS Ende der Regelstudienzeit", legend "bestanden" "läuft" "geplant" "zu wählen"; iPad "1. FS · WS 2025/26 · 18 / 18 ECTS" with
    "B110 BWL" "2,3".
  - `--tap "Regeln und Fristen"` → "Variante wählen" "Bis zum Beginn des 3. Fachsemesters (01.10.2026)", "Frist für alle
    Prüfungen" "… (31.03.2030) …", "Gesamtnote" "66 % … abgeschnitten (…)", "Zusatzleistungen" "Bis zu 30 ECTS …".
- `studium-grade`, `studium-parts`, `studium-areas`, `studium-ilias-other`, `studium-sources` (web; Safari: device)
  `apps/mobile/src/screens/study/GradeCard.tsx#GradeCard`, `apps/mobile/src/screens/study/PartsList.tsx#PartsList`,
  `apps/mobile/src/screens/study/AreasCard.tsx#AreasCard`, `apps/mobile/src/screens/study/officialSources.ts#officialSources`
  - Base `.txt`: "GESAMTNOTE" "2,16" "vorläufig", scale "1,0" "2,0" "3,0" "4,0", "Zielnote 2,0" "nötig 1,96", "Pflichtbereich · 34 %"
    "2,16" "48 / 84 ECTS benotet", "Schwerpunktbereiche und Bachelorarbeit · 66 %" "–" "0 / 87 ECTS benotet"; row "Im Schnitt 1,96 in den übrigen Modulen nötig"; "TEILE" "Pflichtbereich" "48 / 84 ECTS · 84 geplant",
    "Schlüsselqualifikationen" "3 / 9 ECTS · 9 geplant", "Schwerpunktbereiche" "0 / 75 ECTS · 6 geplant", "Bachelorarbeit" "0 /
    12 ECTS · 12 geplant"; "Elective Studies" "6 / 15–30", `button "B290, zählt hier"`, "genau 3 Bereiche (jetzt 1)", "15–30 ECTS je
    Bereich", "6 / 75 ECTS gesamt", "VWL- und BWL-Bereiche wie vorgeschrieben", `button "Alle Bereiche, aufklappen"`; `button "Studienfachberatung Wirtschaftswissenschaft 2 Unterlagen"`; "OFFIZIELLE DOKUMENTE" six
    rows, Prüfungsordnung … FAQ Bachelor.
  - `--tap "Pflichtbereich:"` → B180, B240, E210, E230, S100, S220, then B110 "2,3" … S111 "2,7". `--tap "Alle Bereiche"` →
    "Economic History and Development Economics VWL" … "Marketing BWL". `--tap "Studienfachberatung Wirtschaftswissenschaft"` →
    its folder ("Leitfaden Prüfungsanmeldung"). `--tap "FAQ Bachelor"` → `# opened:
    https://uni-tuebingen.de/…/studienfachberatung/faqs-bachelor/`; `--tap Prüfungsordnung` → `# opened:
    https://uni-tuebingen.de/…/fachbereich-wirtschaftswissenschaft/downloads/`.
  - `MASTER` → "Prognose: über 7 Semester", "3 / 90 · 36 geplant", "GESAMTNOTE" "–", "Benotet" "–", `button "Zielnote 2,0 Ab
    der ersten Note steht hier der nötige Schnitt"`, "Grundlagenbereich Accounting" "0 / 9 ECTS · 0 / 1 Modul", "Vertiefungsbereich und
    Wahlbereich" "0 / 24–39 ECTS", "Noch kein Modul geplant.", "1–2 Bereiche (jetzt 0)", "WAHLBEREICH: MODULE ANDERER
    EINRICHTUNGEN · 3 VON 15 ECTS BESTANDEN", "KURS HINZUFÜGEN" "Note (leer: unbenotet)", "B180 Jahresabschluss" under ILIAS,
    Offizielle Dokumente end "Programme page". `MASTER --tap "Ab der ersten" --type "" --tap Sichern` → "Zielnote entfernt.", no "GESAMTNOTE".
  - "Ohne Bereich": nobody, and not in the edge case: only a Master track has an areas block (`packages/core/src/study/rules/areas.ts#areaCheck`
    returns null for the demo's Bachelor track), and a module lands there without an area only when its `countsIn` names an
    area none of its places lie in; the edge case keeps the Bachelor student, whose screens the other lines rely on.
- `studium-unplaced`, `studium-parts` "Weitere" (web, after a status change)
  - `WEB --route "/modulstatus?code=E311" --tap "Status offen" --tap geplant --tap Fertig --tap "Seiten und Einstellungen" --tap
    Studium` → "OHNE SEMESTER" "E311 Corporate Tax Policy in an International Setting" "geplant" "6 ECTS".
  - The same with `code=SQ888` and `--tap "Weitere:"` last → "Weitere" "1 Modul", "SQ888 Mathematisches Propädeutikum für
    Wirtschaftswissenschaftler" "geplant · 0 ECTS".
- `studium-own-courses` (web) `apps/mobile/src/screens/study/OwnCourses.tsx#OwnCourses`
  - `MASTER --field Kurs --type "Spanisch A1" --field ECTS --type 6 --field "Note (leer: unbenotet)" --type 1,7 --role button
    --tap-exact Hinzufügen` → "Spanisch A1" "6 ECTS · Note 1,7 · geplant".
  - No card without a login: `WEB --no-demo --viewport iphone --tap "Los geht" --tap Weiter --tap Weiter --tap Weiter --tap
    Weiter --tap Weiter --tap Später --tap "Seiten und Einstellungen" --tap-exact Studium` → "Tag 47", Teile, "OFFIZIELLE
    DOKUMENTE"; no Gesamtnote, areas or ILIAS group.
- `studium-zielnote` (web; Mac for the sheet) `apps/mobile/src/screens/settings/TargetGradeSheet.tsx#TargetGradeSheet`
  - `WEB --route /studium --tap "Im Schnitt"` → `textbox "Zielnote":` with `text: 2,0`. `--type 1,7 --tap Sichern` → "nötig 1,58", "Im
    Schnitt 1,58 in den übrigen Modulen nötig", "Zielnote 1,7 gesichert."; `--type "" --tap Sichern` → row "Zielnote"
    "Eintragen", "Zielnote entfernt."; `--type 4,0 --tap Sichern` → "Sicher: Bestehen reicht"; `--type 1,0 --tap Sichern` →
    "Nicht mehr erreichbar, auch nicht mit lauter 1,0". `WEB --route /zielnote --type 5,5` → "Eine Note von 1,0 bis 4,0.",
    `[disabled]`.
  - "Erreicht" / "Nicht erreicht" (web, `--demo done`: every grade in, `targetOutlook`'s `done`)
    `apps/mobile/src/screens/study/GradeCard.tsx#GradeCard`: `node scripts/web-shot.mjs --demo done --date 2026-11-16
    --viewport iphone --route /studium --expect-aria 'button "Zielnote 2,0 Erreicht"' --tap "Zielnote 2,0 Erreicht" --type 1,7
    --tap Sichern --expect-aria 'button "Zielnote 1,7 Nicht erreicht"' --name <run>` → exit 0 (Gesamtnote 1,81); without `--demo
    done` exit 1.
- `studium-refresh` (web; Mac as `heute-refresh`) the documents alone, on Studium and a module's page
  `apps/mobile/src/screens/study/StudyScreen.tsx#StudyScreen`, `apps/mobile/src/screens/study/ModuleScreen.tsx#ModuleScreen`
  - `WEB --time 10:00 --route /studium --network outside --clock 360000 --pull --shot spinning --wait 14200 --shot cross --wait
    3500` → `iphone_studium.cross.png` the red ✕ above "Studium"; `.after.txt` "# announced: Aktualisieren fehlgeschlagen (15.n s
    after the pull)". `--route /studium/S100` the same above "S100 Mathe".
- `studium-vpn` (web) `apps/mobile/src/screens/shared/VpnNotice.tsx#VpnNotice`
  - `WEB --network outside --route /studium` → first "ILIAS und Alma sind von außerhalb der Uni nur mit eduVPN erreichbar. Melde dich in der eduVPN-App an und aktualisiere dann. Schon verbunden? Dann antworten ILIAS und Alma gerade nicht, versuch es später noch einmal.", "Aktualisieren", "eduVPN im App
    Store", then "Tag 412" "Prognose: 8 Semester".

Search (`apps/mobile/src/screens/study/StudySearchScreen.tsx#StudySearchScreen`; web; PDF text: Mac):

- `studium-search`, `studium-search-open`, `studium-search-docs` `apps/mobile/src/screens/study/studyModel.ts#searchModules`
  - `WEB --route /studium/suche` → `heading "Suche"`, `textbox "Module und Unterlagen suchen"`. `--type Makro` → "2 MODULE",
    "E130 Makro I" "bestanden · Note 1,3 · Makroökonomik I" "6 ECTS", "E230 Makro II", "Keine Unterlage gefunden."; plus `--tap "E130
    Makro"` → "E130 Makro I" "Note 1,3" "SS 2026 · bestanden".
  - `WEB --route /studium --tap Suchen --type B1` → "3 MODULE" (B110, B130, B180), "Unterlagen ab 3 Buchstaben.". `--type xq` →
    "Mindestens 3 Buchstaben."; `--type xyzq` → "Nichts gefunden."; `--type Folien` → "UNTERLAGEN · 17 TREFFER".
  - Without login (the no-login command above, then `--tap Suchen --type xyzq`) → `textbox "Module suchen"`, "0 MODULE" "Kein
    Modul gefunden"; `--type Makro` → "2 MODULE", no Unterlagen line.
  - "Die Suche hat nicht geklappt. Versuch es noch einmal." (a search that threw; no harness makes one throw) and the two
    3-letter lines: unit, `npx vitest run apps/mobile/src/screens/documents/searchOutcome.test.ts`.
    `apps/mobile/src/screens/documents/searchOutcome.ts#settleSearch`, `apps/mobile/src/screens/documents/searchOutcome.ts#searchNotice`

Musterstudienplan (`apps/mobile/src/screens/study/ModelPlanScreen.tsx#ModelPlanScreen`; web; Mac for widths):

- `studium-musterplan`, `studium-musterplan-others`, `studium-musterplan-cell`
  - `WEB --route /studium/musterplan` → legend "bestanden" "läuft" "offen" "zu wählen" (iPhone), "Zusammen 180 ECTS · OP:
    Orientierungsprüfung", "1.–2. FS · in allen Varianten gleich", "1. FS · WS 2025/26 · 30 ECTS" "B110" "2,3", "Variante
    Economics · deine", "3. FS · WS 2026/27 · 30 ECTS", "Andere Varianten" "Business Administration, ohne Spezialisierung",
    "QUELLE"; iPad: "Variante Business Administration" and "Variante ohne Spezialisierung" open without a tap. `--viewport
    iphone --tap "Andere Varianten"` → "Variante Business Administration" "3. FS · WS 2026/27 · 30 ECTS" "B220" "Marketing".
  - `--tap "E230 Macroeconomics"` → "E230 Makro II" "Prüfung: Termin folgt". `--tap "Studienverlaufspläne EcoBA"` → `# opened:
    https://uni-tuebingen.de/…/pruefungsordnungsaenderungen-2023/`.
  - "Für diesen Studiengang gibt es keinen Musterstudienplan." (no Variante has a plan; no bundled programme reaches it) and
    the Varianten with a plan, the chosen first: unit, `npx vitest run apps/mobile/src/screens/study/modelPlanView.test.ts`.
    `apps/mobile/src/screens/study/modelPlanView.ts#modelPlanView`

Module page (`apps/mobile/src/screens/study/ModuleScreen.tsx#ModuleScreen`, `apps/mobile/src/screens/study/ModuleDetail.tsx#ModuleDetail`):
in one column (an iPhone, an iPad in portrait, the largest text sizes) it opens on "Unterlagen" (every web run is a first
start): a step about "Als Nächstes" or "Modulinfo" with `--viewport iphone` taps `Überblick` first; an iPad shows both.

- `studium-module-head` (web; Mac for fit) `apps/mobile/src/screens/study/ModuleStanding.tsx#ModuleStanding`, `apps/mobile/src/screens/study/moduleHeadline.ts#moduleHeadline`,
  `apps/mobile/src/screens/study/moduleHeadline.ts#headlineLeads`, `packages/core/src/study/exams/exams.ts#examOf`
  - `WEB --route /studium/S100` → "S100 Mathe", "Mathematische Methoden der Wirtschaftswissenschaft", then one line "Prüfung in
    84 Tagen · Mo 08.02., 12:00–13:30 · 2. Versuch · angemeldet" (`button "Prüfung in 84 Tagen, Mo 08.02.,
    12:00–13:30, 2. Versuch, Status angemeldet"`; PNG: body size, one line on an iPhone too, "angemeldet" in its colour, no
    serif statement), no "Klausur 90 Min." (the exam's form is Modulinfo's), no status control and no plan line in the
    header. A running module says no status: `node scripts/web-shot.mjs --demo large --date 2026-11-30 --time 09:00 --viewport
    iphone --route /studium/S110` → the line "Prüfung in 74 Tagen · Fr 12.02., 10:00–11:00" alone (no "läuft",
    `apps/mobile/src/screens/study/moduleHeadline.ts#statusInHeader`).
  - From three weeks before the exam the statement leads: `WEB --date 2027-01-25 --viewport iphone --route /studium/S100` →
    "Prüfung in 14 Tagen" on its own line (PNG: serif), under it "Mo 08.02., 12:00–13:30 · 2. Versuch ·
    angemeldet"; `WEB --route /studium/B290` → "Prüfung in 21 Tagen" over "Mo 07.12., 10:00–12:00".
    `npx vitest run apps/mobile/src/screens/study/moduleHeadline.test.ts`.
  - `/studium/B110` → "Note 2,3" (serif) over "WS 2025/26 · bestanden", "Noch keine Unterlagen.", `button "Modulinfo 6 ECTS ·
    Literatur"`, no "Als Nächstes"; with `--date 2027-02-20
    --viewport iphone` no "Prüfung Sa 06.02." (another cohort's exam). `/studium/B220`, `/studium/B240` → "Prüfung: Termin
    folgt · offen"; `/studium/BA302` → "offen", `button "Modulinfo 12 ECTS"`; `--date 2027-02-20 --viewport
    iphone --route /studium/S100` → one line "Prüfung vor 12 Tagen · Mo 08.02., 12:00–13:30 · 2. Versuch ·
    angemeldet".
  - `studium-module-unknown`: `/studium/XX999` → "Dieses Modul steht nicht im Katalog.".
  - "Nachholprüfung …" headline (web, `--demo edge`: the normal demo has no resit exam date, so the Nachholtermin says "Termin
    folgt"): `node scripts/web-shot.mjs --demo edge --date 2026-11-16 --time 14:00 --viewport iphone --route /studium/S100
    --tap-exact Mehr --tap "Status ändern" --tap "Prüfung Haupttermin" --tap Nachholtermin --tap Fertig
    --expect "Nachholprüfung in 135 Tagen" --expect "Mi 31.03., 12:00–13:30 · 2. Versuch" --name <run>` → exit 0; without
    `--demo edge` exit 1 ("Prüfung: Termin folgt", as `studium-status-change`).
- `studium-module-next` (web by `--time`; unit) `apps/mobile/src/screens/study/studyModel.ts#moduleAgenda`, `apps/mobile/src/screens/study/ModuleNext.tsx#ModuleNext`, `apps/mobile/src/screens/study/runsNow.ts#runsNow`
  - The cohort's word (`apps/mobile/src/ui/unofficial.ts#sessionSlotParts`): `WEB --date 2026-11-18 --time 10:00 --route
    /studium/S100` → the third row "Do" "19.11." "Vorlesung" "morgen · 14:15–15:45 · Kupferbau, Hörsaal 25", under it in `info`
    "inoffiziell: Kupferbau, Hörsaal 21" (`apps/mobile/src/ui/unofficial.ts#unofficialLabel`; the chat's room ahead of the
    official one, or a pill "inoffiziell", fails: `docs/design.md`, Inoffiziell); its tap opens the 14:15 session, not the 10:15 one.
  - `WEB --time 09:30 --route /studium/S100` → "Vorlesung" "heute · 10:00–12:00 · Kupferbau, Hörsaal 21"; `--time 10:00` → the
    class that runs says until when, "läuft bis 12:00 · Kupferbau, Hörsaal 21"; under it the way
    into its session's folder "Sitzung 6 · Optimierung univariater Funktionen" "1 neu · 1 Unterlage" (no "In ILIAS: …" line;
    `apps/mobile/src/screens/documents/sessionCells.ts#sessionFolderAt`); the same session also stands where ILIAS has it, under
    "Sitzungen" in the Unterlagen (with no list of news on the page it isn't listed twice); then "Übung" "in 2 Tagen ·
    14:15–15:45 · Neue Aula, Hörsaal 9", "Vorlesung" "in 3 Tagen · 10:15–11:45 · Kupferbau, Hörsaal 25"; `--viewport iphone
    --tap Überblick --tap "Sitzung 6 · Optimierung univariater Funktionen, 1 neu"` → heading "Optimierung univariater
    Funktionen" (the session's folder); `--time 13:00` (and 17:00) → "Übung", "Vorlesung" "in 3 Tagen · 10:15–11:45 · Kupferbau,
    Hörsaal 25", "Vorlesung" "in 3 Tagen · 14:15–15:45 · Kupferbau, Hörsaal 25" "inoffiziell: Kupferbau, Hörsaal 21". Unit:
    `npx vitest run apps/mobile/src/screens/study/leadSession.test.ts`. A deadline leads: `WEB --date 2026-11-30 --time 13:00
    --route /studium/S100` → "Abgabe Übungsblatt 4" "in 2 Tagen · 12:00", "Übung", "Vorlesung"; iPad PNG: the lead card tinted.
  - Last in the dates' card the row "Diese Woche" (`unterlagen.md` › `unterlagen-coursepage-links`).
  - `WEB --time 10:00 --route /studium/B290` → lead "Seminar" "heute · 14:00–16:00 · Brechtbau, Raum 037" with the
    way into "Session 6 · Global Value Chains" "1 neu · 1 Unterlage" (ILIAS's 14:15 for the timetable's 14:00; its sheet, `--tap
    "Mo 16.11. Seminar"`, still says "In ILIAS: Session 6: Global Value Chains"), then "Vorlesung" "in 3 Tagen ·
    10:15–11:45 · Kupferbau, Hörsaal 24", "Vorlesung" "in 4 Tagen · 12:15–13:45 · …"; `--time 15:00` → "Seminar" "läuft bis
    16:00 · Brechtbau, Raum 037"; `--time 19:00` → the Vorlesungen, then
    "Seminar" "in 7 Tagen · 14:00–16:00 · Brechtbau, Raum 037" without an ILIAS line (its sheet, `--time 19:00 --tap "Mo 23.11.
    Seminar"`, neither).
  - `WEB --date 2026-11-30 --time 13:00 --viewport iphone --route /studium/S100 --tap Überblick --tap "Abgabe Übungsblatt 4
    in 2"` → its event ("Frist · S100 Mathe", "Mittwoch, 2. Dezember"); `--time 13:00 --tap Überblick --tap "Vorlesung in 3"` →
    sheet "Donnerstag, 19. November · in 3 Tagen" "10:15–11:45"; `--time 10:00 --tap Überblick --tap "Vorlesung läuft"` →
    "Montag, 16. November · heute" "10:00–12:00" "In ILIAS:
    Sitzung 6: …"; `--tap
    "Prüfung in"` → "Klausur S100 Mathe" "in 84 Tagen · Haupttermin".
  - `npx vitest run apps/mobile/src/screens/study/studyModel.test.ts apps/mobile/src/screens/study/runsNow.test.ts`.
- `studium-module-parts`, `studium-module-columns` (web; Mac for 11" and the switch's native look)
  `apps/mobile/src/screens/study/ModuleParts.tsx#ModuleParts`, `apps/mobile/src/screens/study/ModuleColumns.tsx#ModuleColumns`,
  `apps/mobile/src/ui/Segmented.tsx#Segmented`
  - `WEB --time 10:00 --viewport iphone --route /studium/S100` → under the header's rule `tab "Überblick"`, `tab "Unterlagen, 4 neu"
    [selected]` (the badge "4": the Kursseite's edit, the new slides, Folien Sitzung 6, Probe-Zwischentest), then the
    Unterlagen (`unterlagen.md` › `unterlagen-tree`); no heading "Unterlagen" (the switch names them), no "Lernplan", no
    "Karteikarten", no "Neu und geändert" anywhere on the page (Lernplan and Karteikarten are ≡'s). `--tap Überblick` → "Als
    Nächstes" with its dates, `button "Modulinfo 6 ECTS · Kursseite · Literatur"` last, `tab "Überblick" [selected]`; `--tap
    Überblick --tap Unterlagen` → the tree again. `--tap Überblick --tap-exact Mehr --tap "Unterlagen auswählen"` → "Unterlagen
    antippen", `tab "Unterlagen, 4 neu" [selected]` (a selection is of the Unterlagen's files). Which part opens is this device's
    (`modulePart`, never synced; the next page load of the web harness is a first start): `npx vitest run
    apps/mobile/src/state/appStore.menu.test.ts`. `WEB --route /studium/B180 --viewport iphone` → `tab "Unterlagen, 1 neu"`;
    a module with nothing new has no badge. The parts hold their height only across a switch
    (`apps/mobile/src/ui/layout.ts#partHold`): `WEB --time 10:00 --viewport iphone --route /studium/S100 --tap "Vorlesungsfolien,
    Ordner, zuklappen" --tap "Sitzungen, 6 Sitzungen, zuklappen" --scroll 3000` → after PNG: the page ends under "Fragen zur
    Vorlesung", no empty band (the tree was taller before). Unit: `npx vitest run apps/mobile/src/ui/layout.test.ts`.
  - The columns. `WEB --time 10:00 --viewport ipad --route /studium/S100` → no `tab`; left "Als Nächstes" and `button "Modulinfo
    6 ECTS · Kursseite · Literatur"`, right `heading "Unterlagen"` and the tree, 5 : 7 from the header's rule (PNG: the tree the
    wider column, its rows one line each with the dates at the right). In one column (an iPhone, `--viewport ipad-portrait`,
    `--viewport ipad --text-scale 2` and `--viewport ipad --text-scale 1.35`) the switch instead (the columns need 1180 pt of
    window per unit of text size, `apps/mobile/src/screens/study/sideBySide.ts#roomSideBySide`; `npx vitest run
    apps/mobile/src/screens/study/sideBySide.test.ts`).
- `studium-module-menu`, `studium-module-files` (web; the native sheet's look: device) the title line's ⋯
  `apps/mobile/src/screens/study/useModuleMenu.ts#useModuleMenu`, `apps/mobile/src/screens/study/moduleMenu.ts#moduleMenu`
  - `WEB --time 10:00 --viewport iphone --route /studium/S100` → `button "Mehr"` on the title's line, no "Auswählen", no
    "In ILIAS öffnen". `--tap-exact Mehr` → `dialog` "20 Unterlagen · Aktualisiert 10:00", `button "Unterlagen auswählen"`, `button "Datei
    hinzufügen"`, `button "Aktualisieren"`, `button "Status ändern"`, `button "In ILIAS öffnen"`, `button "In Alma öffnen"`,
    `button "Abbrechen"`; `/studium/B110` (no course, no
    files) → only "Datei hinzufügen", "Aktualisieren", "Status ändern", "Abbrechen".
  - `… --tap-exact Mehr --tap "Unterlagen auswählen"` → `button "Fertig"` in ⋯'s place, "Unterlagen antippen", a `checkbox
    "Auswählen"` per file the tree shows (open a folder for its files). `… --tap-exact Mehr --tap-exact Aktualisieren` → `# announced: Aktualisiert`. `… --tap-exact Mehr
    --tap "Status ändern"` → the sheet "S100 Mathe" "Fertig" "Status" "angemeldet". `… --tap-exact Mehr --tap "In Alma
    öffnen"` → `# opened: https://alma.uni-tuebingen.de/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=900001&periodId=999`.
  - `npx vitest run apps/mobile/src/screens/study/moduleMenu.test.ts apps/mobile/src/screens/documents/refreshFact.test.ts`.
    "Datei hinzufügen": the file chooser can't be filled on web (Mac).
  `--tap "Kursseite, Text geändert"` → "Willkommen! Folien, …". (Rows: `unterlagen.md`.)
- `studium-module-info`, `studium-module-ref`, `studium-module-links` (web; Safari, QuickLook: device) the module's Modulinfo,
  one tap from the page's last row. `apps/mobile/src/screens/study/ModuleInfoRow.tsx#ModuleInfoRow`, `apps/mobile/src/screens/study/ModuleInfoScreen.tsx#ModuleInfoScreen`,
  `apps/mobile/src/screens/study/ModuleReference.tsx#ModuleReference`, `apps/mobile/src/screens/study/factLine.ts#factLine`
  - `WEB --time 10:00 --viewport iphone --route /studium/S100 --tap Überblick` → Überblick's last row `button "Modulinfo 6 ECTS ·
    Kursseite · Literatur"`; on the module page no "6 ECTS · 1. FS", no rows "Literatur", "Lesen je Kapitel", "In Alma öffnen"
    (the Kursseite is also the Unterlagen's first row, as in ILIAS). `--tap Modulinfo` (or `--route /studium/info/S100`) → heading "Modulinfo", `link "S100 Mathe, Modulseite öffnen"`,
    "6 ECTS · 1. FS · Klausur 90 Min. · Orientierungsprüfung · Pflichtbereich · 34 % der Gesamtnote", then `button "Status
    angemeldet, ändern"`, "Kursseite", "Literatur"
    "Sydsæter, Hammond · 3 weitere Werke", "Lesen je Kapitel" "1 Lineare Algebra bis 8 Integralrechnung", "In Alma öffnen"; no "Woche 6 / 16" and no `img "Semesterverlauf …"` (the
    semester's weeks are Heute's).
  - `WEB --time 10:00 --viewport iphone --route /studium/info/S100 --tap "Kursseite, aufklappen"` → "Woche 1 · Mo 12.10. ·
    Vektoren und Matrizen · Aufzeichnung" (iPad a table); `--tap "Literatur,
    aufklappen"` → "LITERATUR · WS 2026/27", "WEITERE LITERATUR · ZUM TIEFEREN VERSTÄNDNIS"; `--tap "Lesen je Kapitel"` → "1
    Lineare Algebra" "Sydsæter: Kap. 15–17 · Ohse: Kap. 7" … "8 Integralrechnung"; `--tap "Status angemeldet"` → the sheet "S100
    Mathe" "Fertig" "Status" "angemeldet"; `--tap "S100 Mathe"` → the module page.
  - `/studium/E381` → "Prüfung: Termin folgt · unbenotet · offen" in the header; `/studium/info/E381` → "6 ECTS · 4. FS · WS und
    SS · unbenotet · Deutsch und Englisch ·
    Schwerpunktbereiche" without a second "unbenotet". `/studium/info/B110` → "6 ECTS · 1. FS · WS · Klausur 90 Min., mit
    Unterlagen · …", "Literatur" "Wöhe, Döring, Brösel · Neus"; `/studium/info/BA302` → "12 ECTS · 6. FS · … · Bachelorarbeit ·
    66 % der Gesamtnote"; `/studium/info/XX999` → "Modulinfo" "Dieses Modul steht nicht im Katalog.". `npx vitest run
    apps/mobile/src/screens/study/factLine.test.ts apps/mobile/src/ui/pageHeads.test.ts`.
  - `WEB --time 10:00 --viewport iphone --route /studium/S100 --tap-exact Mehr --tap "In ILIAS öffnen"` → `# opened: https://ovidius.uni-tuebingen.de/ilias.php?baseClass=ilrepositorygui&ref_id=5310100`;
    `--route /studium/info/S100 --tap "In Alma öffnen"` → `# opened: https://alma.uni-tuebingen.de/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=900001&periodId=999`;
    `--route /studium/info/S100 --tap "Literatur, aufklappen" --tap "Sydsæter, Hammond: Mathematik"` → `# opened:
    https://rds-tue.ibs-bw.de/opac/RDSIndexrecord/1014367840`; `--route /studium/S100 --tap "Folien Kapitel 3"` → `# opened
    document: S100 Folien
    Kapitel 3 – Optimierung univariater Funktionen.pdf`.
- `studium-module-courses` (web) `WEB --route /studium/SQ100` → "offen" under the name, "SCHLÜSSELQUALIFIKATIONEN · 3 VON 9
  ECTS BESTANDEN", `button "Präsentieren
  auf Englisch 3 ECTS · bestanden Bestanden"` holding `checkbox "Bestanden" [checked]`, "Welche Kurse zählen", `button
  "Hinzufügen" [disabled]`, then "Unterlagen" and `button "Modulinfo 9 ECTS"`; `/studium/info/SQ100` → "9 ECTS · 4. FS · WS und
  SS · unbenotet · Schlüsselqualifikationen".
  - `--field Kurs --type Rhetorik --field ECTS --type 3 --role button --tap-exact Hinzufügen` → "Rhetorik" "3 ECTS · geplant";
    `--viewport iphone --field Kurs --type Rhetorik --field ECTS --type 45` → "Eine Zahl bis 30, z. B. 3 oder 1,5.".
  - `--role checkbox --tap Bestanden` → "0 VON 9 ECTS BESTANDEN", "3 ECTS · geplant". `--long-press "Präsentieren auf
    Englisch"` → `dialog` Bearbeiten, Löschen, Abbrechen; `--tap Bearbeiten --field Kurs --type "Präsentieren II" --tap Sichern`
    → renamed; `--tap Löschen` → gone. `--tap "FAQ des Fachbereichs"` → `# opened: …/faqs-bachelor/`.

Module settings (`apps/mobile/src/screens/study/ModuleStatusSheet.tsx#ModuleStatusSheet`, `apps/mobile/src/screens/study/ModuleStatusEditor.tsx#ModuleStatusEditor`;
web; Mac for the native sheet and menus):

- `studium-status` rows by kind: `WEB --route "/modulstatus?code=S100"` → `button "Status angemeldet"`, "Geplant für WS
  2026/27", "Versuch 2. Versuch", "Prüfung Haupttermin". `code=B110` → "Status bestanden", `textbox "Note":` with `text: 2,3`,
  "Semester WS 2025/26". `code=B290` / `B220` → `switch "Zusatzleistung Zählt für ECTS und Note"`. `code=BA302` → "Versuch 1.
  Versuch", no Prüfung. `code=SQ100` → only Status and Geplant für. `code=E311 --tap "Zählt in"` → `option "Economic Policy"
  [selected]`, "International Economics", "Financial Accounting and Business Taxation", "Elective Studies"; plus `--tap "Elective Studies"` → `button "Zählt in Elective Studies"`.
  - `code=B290 --tap Zusatzleistung` → `switch [checked]`, "Steht im Transcript, zählt nicht für ECTS und Note"; `WEB --viewport
    iphone --route /studium/B290 --tap-exact Mehr --tap "Status ändern" --tap Zusatzleistung --tap Fertig --tap Modulinfo` → "6
    ECTS · 3. FS · Klausur 90 Min. · Englisch".
  - `code=B220 --viewport iphone --tap "Status offen"` → options "offen" [selected] … "anerkannt"; plus `--tap geplant` →
    `button "Status geplant"`. `code=S100 --tap Versuch --tap "3. Versuch"` → `button "Versuch 3. Versuch"`.
  - `WEB --viewport iphone --route /studium/S100 --tap-exact Mehr --tap "Status ändern"` → "S100 Mathe" "Fertig" "Status"
    "angemeldet" (`OPEN` below = `--tap-exact Mehr --tap "Status ändern"`).
- `studium-status-change`
  - `WEB --viewport iphone --route /studium/E210 OPEN --tap "Status läuft" --tap anerkannt --tap Fertig` → "WS 2026/27 ·
    anerkannt", no "Als Nächstes"; with `--tap bestanden --type 1,7 --tap Sichern` instead → "Note 1,7 gesichert.".
  - `WEB --viewport iphone --route /studium/B220 OPEN --tap "Geplant für" --tap "SS 2027" --tap Fertig` → "Geplant für SS 2027 ·
    offen".
  - `WEB --viewport iphone --route /studium/S100 OPEN --tap "Prüfung Haupttermin" --tap Nachholtermin --tap Fertig` →
    "Prüfung: Termin folgt · angemeldet" (the exam's form is Modulinfo's).
- `studium-status-grade` `WEB --route "/modulstatus?code=E210" --tap "Status läuft" --tap "nicht bestanden" --type 5,0 --tap
  Sichern` → "Note 5,0 gesichert."; `--type 2,4` → "Nur Noten wie 1,0 · 1,3 · 1,7 … 4,0 oder 5,0.", `[disabled]`; `--tap
  anerkannt --type 2,4 --tap Sichern` → "Anerkannte Note (leer: bestanden)", "Note 2,4 gesichert."; `--tap anerkannt --type 4,5` → "Eine Note von 1,0 bis 4,0, z. B.
  2,4.".
- `studium-status-unknown` `WEB --route "/modulstatus?code=XX999"` → "Status" "Dieses Modul steht nicht im Katalog.".

- `studium-fit` (web; Mac for SF Pro) every text of Studium fits at every width and text size.
  `scripts/fit-probe.mjs#probeLayout`, `scripts/fit-sweep.mjs#sweepViewport`
  - `node scripts/web-shot.mjs --fit --route /studium --viewport iphone,ipad-narrow,ipad-portrait,ipad --name <run>`, then with
    `--demo worst` → exit 0, `fit.txt` without a `new` line (the known ones in `scripts/fit-baseline.json`; a `gone` line
    and a finding only web has: `scripts/README.md` › Text fit).

Mac (not run): `RUN` = `scripts/mac-sim-run.sh --demo --appearance light --devices "iPhone 18 Pro,iPad Air 11-inch (M4)"`.

- `RUN --devices "iPhone 18 Pro" --routes "studium=/studium::scroll" --name studium-phone` → head on one line, path three
  stations a row, "Du bist hier" beside ring 3, every diamond named, goal in warn, nothing cut.
- `RUN --devices "iPad Air 11-inch (M4)" --landscape --routes "studium=/studium" --name studium-ipad-land`, and portrait →
  the path as a wave, names ≥ 20 pt from other text.
- `RUN --routes "muster=/studium/musterplan::scroll" --name studium-muster`; `RUN --routes "modul=/studium/S100::scroll" --name
  studium-modul` (phone: one line under the name, the status its last word; 11" portrait one column, landscape 7 : 5 from the
  header's rule to the page's end).
- `RUN --devices "iPhone 18 Pro" --routes "status=/studium/S100::tap=Mehr|Status ändern" --name studium-status` → native sheet.
- `RUN --devices "iPhone 18 Pro" --routes "suche=/studium/suche::type=Elastizität" --name studium-suche` → hits with page lines.
- `RUN --text-size extra-extra-extra-large --routes "studium=/studium,modul=/studium/S100" --name studium-xxxl`.

## Gotchas

- A module's status sheet opens from its page's ⋯ ("Status ändern") or Modulinfo's row "Status …"; in the sheet "Status läuft"
  opens the menu; the sheet route's "Fertig" returns to
  Heute. `--tap Studienfachberatung` on `/studium` hits a diamond: use "Studienfachberatung Wirtschaftswissenschaft".
- `--tap-exact Mehr` opens a module page's ⋯ menu. `--tap Modulinfo` opens its Modulinfo. On SQ100 use `--role button
  --tap-exact Hinzufügen` for the course form.
  `--field ECTS` takes the field captioned "ECTS", not the Studienverlauf label.
- A milestone sits in one semester everywhere (`milestoneSemester`): the passed Orientierungsprüfung is in 2. FS.
