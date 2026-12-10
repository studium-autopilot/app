# Heute

The start page (`/`): greeting and date, the next deadline and exam, Lernen, ECTS and the grade, the semester strip, the week's
timetable with its changes, the lists Fristen · Termine · To-dos, and rows to Änderungen and Neue Unterlagen. In the exam season
a Prüfungszeit card takes the week's place, and in the exam days before lectures end stands above it. Behaviour: [`docs/screens.md` › Heute](../../../../docs/screens.md#heute).

## How to get to it (user POV)

- App start (after the first start); ≡ › Heute; an old `/stundenplan` link. Inside: a tile, a week box, ‹ ›, a list tab, a
  row, "n Gruppen fehlen" (iPhone) or a group button (iPad). iPhone portrait is the everyday device, iPad landscape the other.

## Sub-features

`WEB` = `node scripts/web-shot.mjs --date 2026-11-16 --time 14:00 --name <run>` (Monday, lecture week 6; a later `--date` /
`--time` wins). `NODEMO` = `node scripts/web-shot.mjs --no-demo --date 2026-11-16 --time 14:00 --name <run> --tap Los --tap
Weiter --tap Weiter --tap Weiter --tap Weiter --tap Weiter --tap Später` (Heute without university data). Demo on 16.11.:
Fristen 12, Termine 4, To-dos 4; 3 missing groups; 4 Änderungen, 7 neue Unterlagen. Normalise `.txt` before grepping. Lines
marked `--demo edge` run the edge case (docs/demo.md › Edge case: Fristen 16, 7 Änderungen, Lernen "2 Std. 20 Min."); no other
line runs with it.

Head, tiles, strip (`apps/mobile/src/screens/today/TodayScreen.tsx#TodayScreen`):

- `heute-head` (web; Mac for the fit in SF Pro) `apps/mobile/src/screens/today/todayHead.ts#todayHead`,
  `apps/mobile/src/screens/today/TodayGreeting.tsx#TodayGreeting`
  - `WEB` → `iphone.txt`: "Guten Tag", "Montag, 16. November 2026", "3. FS · WS 2026/27" (no update tag).
  - `node scripts/web-shot.mjs --date 2026-11-16 --time <t> --viewport iphone --name <run>` → 04:59 "Gute Nacht"; 05:00 and
    10:59 "Guten Morgen"; 11:00, 17:59 "Guten Tag"; 18:00, 22:00 "Guten Abend"; each with "Montag, 16. November 2026" and "3. FS
    · WS 2026/27". iPad `--time 10:00` → "Guten Morgen", "Montag, 16. November 2026", then "NÄCHSTE FRIST" (no semester).
  - `WEB --route /vorname --type Alexandra --tap Sichern --tap "Seiten und Einstellungen" --tap Heute` → `heading "Guten Tag,
    Alexandra"`; iPhone "Mo, 16. Nov.", "3. FS · WS 26/27"; `--time 04:00` "Gute Nacht, Alexandra" (same forms); `--time
    19:00` / `10:00` → `heading "Guten Abend, Alexandra"` / `"Guten Morgen, Alexandra"`, in iPhone `.after.txt` "Guten Abend," /
    "Guten Morgen,", then "Montag, 16. November 2026" / "Montag, 16. November", "3. FS · WS 2026/27", then "Alexandra" on a line
    of its own (the name under the row of greeting and date). iPad: "Montag, 16. November 2026" alone in every window, the next
    line "NÄCHSTE FRIST". Every `.after.png`: the greeting whole, no "…", the date at the right of its first line.
  - Large text: `node scripts/web-shot.mjs --route /vorname --field Vorname --type Alexandra --tap Sichern --date 2026-11-11
    --time <t> --viewport <v> --text-scale <s> --name <run>` → iPhone 1.35 `10:00` "Guten Morgen," over "Alexandra", then
    "Mittwoch, 11. November 2026" and "3. FS · WS 2026/27" under it (beside, the greeting would shrink below 92 %); iPhone 3.12
    `10:00` "Mittwoch, 11. November" and "3. FS · WS 2026/27" under "Alexandra"; `ipad-portrait` 1.35 "Guten Morgen,
    Alexandra" on one line beside "Mittwoch, 11. November". The same with `--type "Maria Johanna Katharina"`, iPhone 1.65
    `10:00` → `.after.txt` "Guten Morgen,", "Maria Johanna", "Katharina" on lines of their own, then "Mittwoch, 11. November
    2026", "3. FS · WS 2026/27" (a name broken inside a word, "Katharin" over "a", fails); iPhone 1.35 `04:00` → `.after.txt`
    "Gute Nacht,", "Mi, 11. November", "3. FS · WS 2026/27", then "Maria Johanna", "Katharina" (one word a line, "Maria" over
    "Johanna", fails), `.aria.txt` `heading "Gute Nacht, Maria Johanna Katharina"` and no other line with "Maria". `--type
    "Marie-Christine"`, iPhone 1.786 (iOS's AX1) `14:00` → `.after.txt` "Guten Tag,", "Mi, 11. Nov.", "3. FS · WS 26/27", then
    "Marie-Christine" on one line, in `.after.png` under a row as tall as the date and semester ("Marie-" beside the date over
    "Christine" fails); "Maria Johanna Katharina" there → "Maria Johanna", "Katharina" (the same at 2.143 `00:00`). `--type
    "محمد علي"`, iPhone 1 `10:00` → `.after.png` the name's line at the left edge under "Guten Morgen,", as far left as it (at
    the right under "3. FS · WS 2026/27" fails: a line in Arabic letters aligned to its own start). `--type "محمد علي
    Alexander"`, iPhone 1 `04:00` → `.after.png` under "Gute Nacht," the Arabic words at the left edge, "Alexander" right of them
    ("Alexander" first fails: the line took right to left as its direction; only the PNG shows it, `.txt` keeps the typed
    order). Every plan
    within its width, never below 92 %, the name broken only between words and only where it is wider than the line: `npx vitest
    run apps/mobile/src/screens/today/todayHead.test.ts`.
- `heute-glance`, `heute-tiles`, `heute-strip` (web; Mac for six tiles below 1000 pt) `apps/mobile/src/screens/today/TodayGlance.tsx#TodayGlance`,
  `apps/mobile/src/screens/today/TodayTiles.tsx#TodayTiles`, `apps/mobile/src/screens/today/semesterStrip.ts#semesterStrip`
  - `WEB` → iPhone NÄCHSTE FRIST "Abgabe Übungsblatt 4" "Mi 18.11. · in 2 Tagen · 12:00"; NÄCHSTE PRÜFUNG "Klausur Global
    Strategy" "Mo 07.12. · in 21 Tagen"; LERNEN "noch nichts abgehakt · 13 Karten"; ECTS "51" "/ 180" "OP bestanden";
    GESAMTNOTE "2,16" "Zielnote 2,0"; SEMESTERVERLAUF "Woche 6 / 16 · noch 82 Tage". iPad `.aria.txt` buttons "Nächste Frist
    Abgabe Übungsblatt 4 Mi 18.11. · in 2 Tagen · 12:00", "Nächste Prüfung Mo 07.12. B290 Global Strategy · in 21 Tagen", "ECTS
    51 / 180 OP bestanden", "Gesamtnote 2,16 Zielnote 2,0", "Lernen …"; PNG five tiles in a row, Nächste Frist the only tinted.
    The strip's ring round this week runs round its fill at one distance, at the corners too
    (`apps/mobile/src/ui/radius.ts#enclosing`).
  - `WEB --viewport iphone --text-scale 2.35 --scroll 350` (AX3; AX5 `3.12 --scroll 550`) → PNG "SEMESTERVERLAUF" whole on one
    line, "Woche 7 / 16 · noch 75 Tage" under it (`apps/mobile/src/ui/capsHead.ts#capsHeadBeside`); at the default
    size both on one line. `npx vitest run apps/mobile/src/ui/capsHead.test.ts`.
- `heute-landscape-phone` (web for the margins; Mac for the island itself) `apps/mobile/src/ui/layout.ts#layoutFor`
  - `WEB --viewport iphone-landscape` (874×402, 62 pt safe area at either side) → PNG the greeting, the tiles and the week begin
    62 pt in (186 px at @3x), not 20; `--route /termin-neu`: "Abbrechen" and the fields 62 pt in, the bar's line edge to edge.
    `npx vitest run apps/mobile/src/ui/layout.test.ts`.
- `heute-tile-links` (web) `WEB --tap <label>` → `--tap "Nächste Prüfung"`: "Prüfung · B290 Global Strategy", "Montag, 7.
  Dezember", "10:00–12:00 · Kupferbau, Hörsaal 25"; `--tap "Nächste Frist"`: "Frist · S100 Mathe", "Abgabe Übungsblatt 4";
  `--tap ECTS`, `--tap Gesamtnote`: "Studium", "Prognose: 8 Semester"; `--tap Lernen`: "Lernplan".
- `heute-tile-empty` (web; unit for "n Noten fehlen") `apps/mobile/src/screens/today/gradeTile.ts#gradeTile`
  - `NODEMO` → NÄCHSTE FRIST "keine" "in den nächsten Wochen", NÄCHSTE PRÜFUNG "Termin folgt", LERNEN "nichts eingeplant", ECTS
    "0" "/ 180" "OP 0 / 24", GESAMTNOTE "noch keine Note". `NODEMO --viewport iphone --tap "Termin folgt"` → `heading
    "Prüfungen"`. `npx vitest run apps/mobile/src/screens/today/gradeTile.test.ts`.
- `heute-notice` (web, `--demo edge`: the normal demo's central data has no notice) the manifest's `hinweis` as one quiet line
  under the head `apps/mobile/src/screens/today/TodayScreen.tsx#TodayScreen`
  - `node scripts/web-shot.mjs --demo edge --date 2026-11-16 --time 14:00 --viewport iphone --expect "ILIAS zeigt Kurstermine seit dem Update anders an: Einzelne Termine können fehlen, ein Fix kommt." --name <run>` →
    exit 0, the line between "3. FS · WS 2026/27" and "NÄCHSTE FRIST"; without `--demo edge` the check fails (exit 1). The paused
    state's sentence in its place, "Zentrale Termine sind gerade angehalten. Du siehst den letzten Stand." (web, `--central
    paused` after a `--pull`): `einstellungen.md` › `einst-central`.
- `heute-refresh` (web; Mac for UIRefreshControl itself) pull to refresh, and the cross when nothing came
  `apps/mobile/src/ui/usePull.tsx#usePull`, `apps/mobile/src/ui/usePull.tsx#PullFailedMark`, `apps/mobile/src/ui/pullPhase.ts#nextPullPhase`
  - `WEB --network outside --clock 360000 --pull --shot spinning --wait 14200 --shot cross --wait 3500` (`--clock`: no host has
    answered for 5 minutes, so the first answer gets 15 s) → `iphone.spinning.png` the spinner above "Guten Tag";
    `iphone.cross.png` a red ✕ in its place; `iphone.after.txt` "# announced: Aktualisieren fehlgeschlagen (15.n s after the
    pull)" (15.2–15.7 in runs), then the page as before the pull, eduVPN notice and "NÄCHSTE FRIST" included, and
    `iphone.after.png` sprung back. `--network offline` the same (the demo's central data needs no network). `WEB --pull --wait 5000` → only the
    sync note's "# announced: Aktualisiert", `iphone.after.txt` otherwise as `iphone.txt`.
  - The phases, the cross's contrast in all four looks, and the times with a real network's limits (outside about 15 s, offline
    with hanging connections about 40 s, a slow server waited for, partial without a cross, a joined pull, the Mensa): `npx
    vitest run apps/mobile/src/ui/pullPhase.test.ts apps/mobile/src/state/appStore.timeout.test.ts`.
  - Mac (not run): that UIRefreshControl's band is 60 pt with the cross in its middle (`PULL_BAND`), that a clear tint hides its
    spinner at once, and the spring back after the cross.
- `heute-sync-note` (web; Mac for the motion and VoiceOver) the spinner folds once ILIAS or Alma answered; the sync note beside ≡
  shows the rest of a refresh the student asked for (Philip, 24.11.) `apps/mobile/src/screens/shell/SyncNote.tsx#SyncNoteView`,
  `apps/mobile/src/ui/syncNote.ts#noteAfter`, `apps/mobile/src/services/refreshStatus.ts#reach`
  - `WEB --network slow --time 10:00 --viewport iphone --pull --wait 3000 --shot s1 --wait 300 --shot s2 --wait 4000 --shot e08
    --wait 700 --shot e09 ... --wait 5000` (`slow`: ILIAS and Alma answer 1.5 s late) → `iphone.p0500`-like shots under 1 s show
    the spinner; `iphone.s1.png` the page at rest and "Lade Unterlagen …" in a capsule left of ≡ with a dark part of its bar at
    another place in `s2`; the first shot after the run "Aktualisiert" with a green ✓ and `# announced: Aktualisiert (13.n s
    after the pull)`; 2.5 s later no note. `--viewport ipad --dark` the capsule right beside ≡.
  - `WEB --network outside --clock 360000 --pull --shot spinning --wait 14200 --shot cross --wait 2500 --shot words` →
    `iphone.cross.png` the red ✕ in the band and "✕ ILIAS und Alma nur mit eduVPN erreichbar." in `bad` in the note; gone by `after`.
  - What the note says when, the connected signal and the watched flag: `npx vitest run apps/mobile/src/ui/syncNote.test.ts
    apps/mobile/src/ui/pullPhase.test.ts apps/mobile/src/state/appStore.timeout.test.ts packages/uni/src/documents/sync.test.ts`
    (a background or first-start refresh shows none until a pull joins it). A count ("Lade 12 von 48 …", the bar filled by
    the share): unit tests only, the demo's pull downloads nothing new.
- `heute-vpn` (web; Mac for the SF Symbols; the App Store page: device) `apps/mobile/src/screens/shared/VpnNotice.tsx#VpnNotice`,
  `apps/mobile/src/ui/eduVpn.ts#VPN_TEXT`
  - `WEB --network outside` → under the head "ILIAS und Alma sind von außerhalb der Uni nur mit eduVPN erreichbar. Melde dich in der eduVPN-App an und aktualisiere dann. Schon verbunden? Dann antworten ILIAS und Alma gerade nicht, versuch es später noch einmal.", `button "Aktualisieren"`, `button "eduVPN im App
    Store"`, then "NÄCHSTE FRIST" "Abgabe Übungsblatt 4" (the data stays). `WEB` alone and `--network offline` → no "eduVPN".
    With `--desktop` (the Windows app's) `button "eduVPN für Windows"` instead, no "App Store"; it opens
    `https://app.eduvpn.org/#windows` (`apps/mobile/src/ui/eduVpn.ts#eduVpnLink`).
  - Only the services that timed out are named ("ILIAS ist …", "Alma ist …", both; the demo closes both), also after a restart:
    `npx vitest run apps/mobile/src/state/appStore.vpn.test.ts apps/mobile/src/ui/eduVpn.test.ts apps/mobile/src/services/problems.test.ts`.
  - Gone as soon as a running refresh reached ILIAS or Alma, back when it ends still closed: `npx vitest run
    apps/mobile/src/screens/shared/vpnClosed.test.ts`.

- `heute-reminder` (web; Mac for the SF Symbols) the card asking a student without a linked assistant to link one, every 14
  days: `apps/mobile/src/screens/today/AssistantReminder.tsx#AssistantReminder`, `apps/mobile/src/state/assistantReminder.ts#reminderDue`.
  The demo never shows it; `--assistant-reminder` does.
  - `WEB --assistant-reminder` → under the head "KI-ASSISTENT", "Frag Claude oder ChatGPT zu deinen ILIAS-Unterlagen", "Dein
    Assistent durchsucht den Text deiner PDFs und nennt die Seite.", "Kennt Stundenplan, Fristen und Prüfungen", "Schickt dir
    Karteikarten", "Hakt Kapitel im Lernplan ab", `button "Assistenten verbinden"`, `button "Später"`. `WEB` alone → no "Frag
    Claude".
  - `WEB --assistant-reminder --viewport iphone --tap Später --expect-not "Assistenten verbinden"` → the toast "Jederzeit unter
    Einstellungen › KI-Assistenten."; `--tap "Assistenten verbinden"` instead → "Welchen Assistenten nutzt du?".
  - Linked, it stays away: `WEB --assistant-reminder --viewport iphone --tap "Assistenten verbinden" --tap-exact Claude --tap
    "Zustimmen und verbinden" --tap Fertig --tap "Seiten und Einstellungen" --tap-exact Heute --expect-not "Frag Claude"`.
  - The 14 days, and never without a device that can link (the Windows app), during "Alle trennen und löschen" or in the demo:
    `npx vitest run apps/mobile/src/state/assistantReminder.test.ts`. Text fit: `node scripts/web-shot.mjs --fit
    --assistant-reminder --viewport iphone,ipad-narrow,ipad-portrait,ipad`.

- `heute-store-update` (web; the runtime and the App Store page: a runtime-4 or -5 device) the card asking a student on a frozen
  binary to install the App Store's version (docs/device-setup.md › Frozen runtimes):
  `apps/mobile/src/screens/today/StoreUpdateCard.tsx#StoreUpdateCard`, `apps/mobile/src/screens/today/storeUpdate.ts#shouldOfferStoreUpdate`.
  `--runtime N` makes the page an iOS binary of runtime N (`apps/mobile/src/native/installedRuntime.web.ts#installedRuntime`).
  - `WEB --runtime 5` (and `--runtime 4`) → under the head "Jetzt die neue Version aus dem App Store laden!", "Diese Version
    wird keine Updates mehr bekommen.", `button "Im App Store öffnen"`, no Später; then "NÄCHSTE FRIST". iPad: the
    button beside the text, iPhone under it.
  - `WEB --runtime 4 --viewport iphone --tap "Im App Store öffnen"` → `# opened: https://apps.apple.com/de/app/id6833452900`.
  - `WEB` alone, `--runtime 6` and `--runtime 4 --desktop` → no "aus dem App Store laden".
  - Only iOS runtimes 4 and 5, never Android, none or another, from what the binary embedded: `npx vitest run
    apps/mobile/src/screens/today/storeUpdate.test.ts apps/mobile/src/native/installedRuntime.test.ts
    apps/mobile/src/native/installedRuntime.web.test.ts`. Text fit: `node scripts/web-shot.mjs --fit --runtime 5 --viewport
    iphone,ipad-narrow,ipad-portrait,ipad`.

- `heute-assistant` (web; Mac for the SF Symbol; the real server and expo-crypto's native AES: device, not verified) what a linked
  assistant changed in the Lernplan, with Rückgängig and OK: `apps/mobile/src/screens/learning/AssistantChangesLine.tsx#AssistantChangesLine`.
  Each page load is a new install, so the run links first: `DH` = `node scripts/web-shot.mjs --date 2026-11-16 --time 10:00
  --route /einstellungen/ki --connector plan --tap "Assistenten verbinden" --tap-exact Claude --tap "Zustimmen und verbinden" --tap Fertig --tap
  "Seiten und Einstellungen" --tap-exact Heute`.
  - `DH` → `.after.aria.txt` under the head "Von deinem Assistenten (claude.ai): 3 Kapitel abgehakt · Alles verstanden nach 60
    %", `button "Rückgängig"`, `button "OK"`, then "Nächste Frist"; the Lernen tile still "noch nichts abgehakt" (an assistant's
    tick isn't learnt today). iPhone: the buttons under the sentence; iPad: beside it, at the right.
  - `DH --shot line --tap Rückgängig` → `.after` "Rückgängig gemacht.", no "Von deinem Assistenten".
  - Fit: `node scripts/web-shot.mjs --fit --demo <normal|worst> --viewport iphone,ipad-narrow,ipad-portrait,ipad` with `DH`'s
    steps (without `--date`, `--time`) → exit 1, since the baseline keys screens without a connector state and so lists none of a linked run's
    findings (the tooling stays so); what counts: `grep -cE "Von deinem Assistenten|Rückgängig|verstanden nach|ließ sich nicht|selbst
    geändert|nicht mehr in deiner Liste" artifacts/web/<name>/fit.txt` → 0, no fit failure names the line's strings. The page's
    other findings are the plain page's (`heute-*` fit entries).
  - The rest (which connection, undo, exactly once): Lernplan, Karteikarten › `lp-assistant-flows`.

Week (`apps/mobile/src/ui/WeekGridView.tsx#WeekGridView`, `apps/mobile/src/ui/boxContent.ts#boxContent`):

- `heute-week`, `heute-week-names`, `heute-week-module-names` (web for the texts; unit for every device width; Mac for SF Pro)
  `apps/mobile/src/ui/boxLines.ts#roomForm`, `apps/mobile/src/ui/parallelLines.ts#parallelLayout`, `apps/mobile/src/ui/weekPlacement.ts#place`,
  `apps/mobile/src/screens/model/moduleNames.ts#weekModuleName`, `apps/mobile/src/screens/model/shortNames.ts#shortNames`
  - `WEB` → `.aria.txt` one button per box ("B180 Jahresabschluss, Vorlesung, 08:00 bis 10:00, Neue Aula, Audimax, Fällt aus";
    "E230 Makro II, Vorlesung, 10:00 bis 12:00, Kupferbau, Hörsaal 25, Kupferbau, Hörsaal 25 statt Neue Aula, Hörsaal 10";
    shared "n Lehrveranstaltungen: …", four on iPhone, two on iPad; a later course ends ", ab 13.01."). iPad "Übungsgruppe
    fehlt" with buttons "B180 Jahresabschluss Tutorium", "B290 Global Strategy Übung", "S220 Quant. Methoden Übung" ("B180
    Tutorium" fails), range "16.–20.11."; iPhone `button "3 Gruppen fehlen"`. No module legend under the grid; style line
    "Vorlesung", "Übung u. a.", "beginnt später" in grey (PNG; S100's Tutorium this week is the dashed "ab 13.01." only). With a
    Tutorium in the week (`--viewport ipad --tap "B180 Jahresabschluss Tutorium" --tap "Gruppe 1"`) → `.after.aria.txt` "Vorlesung
    Übung, Tutorium u. a. beginnt später" (`apps/mobile/src/ui/weekLegend.ts#styleLegend`; Übung and Tutorium under one word
    fails). Friday's Ringvorlesung, which Alma lists without a module: "Ringvorlesung Nachhaltigkeit, Vorlesung, 16:00 bis 18:00,
    Kupferbau, Hörsaal 22", grey (iPad web cuts its one line with "…": react-native-web ignores `adjustsFontSizeToFit`).
  - Rooms in one form per grid: iPad (1366) "Kupferbau, HS 25"; iPhone "HS 25", "Raum 037", "Raum E 02" ("Brecht- bau", or
    "Kupferbau, Hörsaal 25" beside "Kupferbau, HS 22", fails).
  - iPad box texts: "E230 Makro II Kupferbau, HS 25 statt Neue Aula, HS 10"; narrow "B180 Jahres- abschluss Kupferbau, HS 25";
    shared "S100 Mathe Übung · Neue Aula, HS 9 S100 Tutorium ab 13.01." and "B180 Jahresabschluss Übung · Kupferbau, HS 22 B290
    Global Strategy Vorlesung · Kupferbau, HS 24 S100 Mathe Vorlesung · Kupferbau, HS 25" (one entry shortened unlike the others
    fails).
  - iPhone: the name heads every box, never the code: "Jahres- abschluss Fällt aus", "Makro II HS 25 statt HS 10"; shared "Mathe
    HS 21 Mikro II HS 24", "Mikro II HS 23 Jahres- abschluss HS 25", "Mathe HS 9 ab 13.01." ("Mathe Tutorium ab 13.01." without
    "HS 9" fails), "Jahres- abschluss Global Strategy Mathe". A code without a name, or a piece under four letters ("Jahres- ab-
    schluss"), fails. Hour lines evenly spaced (PNG).
  - Long titles by their generated short names (`packages/core/data/short-names.json`), the demo's electives set running:
    `WEB --route "/modulstatus?code=S316" --tap "Status offen" --tap läuft --tap Fertig --tap "Seiten und Einstellungen" --tap
    Heute` → `.after.aria.txt` iPhone `button "S316 Policy Analysis, Vorlesung, 08:15 bis 09:45, …": Policy Analysis Raum E
    07` ("Policy Analysis and Evalua- tion" without the room fails), iPad "S316 Policy Analysis Werner-Diez-Raum E 07". Same with
    `code=E361` → iPhone "Wirtsch.- Gesch." (Thursday 12:15; "Wirt- schafts- ge- schichte der Welt" or "Wirt.-Ge- schichte"
    fails), iPad "E361 Wirtsch.-Gesch. HS Mineralogie/LMB H102". The rest of the week as in `WEB`.
  - A crowded slot, "+n" (`apps/mobile/src/ui/ParallelBox.tsx#ParallelBox`, `apps/mobile/src/ui/parallelLines.ts#moreLine`): `WEB
    --route "/modulstatus?code=E330" --tap "Status offen" --tap läuft --tap Fertig --tap "Seiten und Einstellungen" --tap Heute`
    → `.after.aria.txt` iPhone `button "4 Lehrveranstaltungen: …": Jahres- abschluss HS 22 +3`; PNG "+3" semibold in the text
    colour as the names, not the rooms' grey (an iPhone's column has no room for "+3 weitere"); iPad all four names, "B180
    Jahresabschluss B290 Global Strategy E330 Money & Finance S100 Mathe".
  - Unit (every device width, 45-minute boxes, every programme's titles and short names, room forms, one hour scale, the lists'
    card and notices): `npx vitest run apps/mobile/src/screens/model/shortNames.test.ts apps/mobile/src/screens/today/weekNames.test.ts apps/mobile/src/screens/today/weekHours.test.ts
    apps/mobile/src/screens/today/weekBoxDetails.test.ts apps/mobile/src/ui/boxContent.test.ts
    apps/mobile/src/ui/parallelLines.test.ts apps/mobile/src/ui/boxLines.test.ts apps/mobile/src/ui/weekPlacement.test.ts
    apps/mobile/src/ui/weekLegend.test.ts apps/mobile/src/ui/exceptionLines.test.ts apps/mobile/src/screens/dates/parallelRows.test.ts
    apps/mobile/src/screens/model/moduleNames.test.ts apps/mobile/src/screens/model/events.test.ts
    apps/mobile/src/screens/today/todayLayout.test.ts apps/mobile/src/ui/weekBoxes.test.ts
    apps/mobile/src/screens/shared/weekFill.test.ts packages/core/src/moduleCode.test.ts apps/mobile/src/screens/today/notices.test.ts
    apps/mobile/src/screens/today/weekTextSize.test.ts`.
- `heute-week-moved` (web, `--demo edge`; unit for the drawn size; Mac for SF Pro and the colour) a session moved to another
  time names its room after the time where a line is left at the size the box draws its text, in the change's colour where it
  isn't the usual room. `apps/mobile/src/ui/boxContent.ts#boxContent`, `apps/mobile/src/ui/boxLineColours.ts#roomLineColour`
  - `MSYS_NO_PATHCONV=1 node scripts/web-shot.mjs --route / --demo edge --viewport ipad --date 2026-11-16 --time 14:00
    --expect-aria "E210 Mikro II 16:00 statt 14:00 Brechtbau, Raum 037" --name <run>` → exit 0 (the box's text in
    `ipad.aria.txt`; PNG: the room line in the time's amber, not grey); on a checkout before the room followed the time, exit 1.
  - Unit: `npx vitest run apps/mobile/src/ui/boxContent.test.ts apps/mobile/src/screens/today/weekBoxDetails.test.ts
    apps/mobile/src/ui/boxLineColours.test.ts` (the room only where it fits at 1.35 and 1.6 times the size; the room line amber where the
    room changed with the time, grey where only the time moved).
- `heute-week-size` (unit for every device and size; web `--fit`; Mac for SF Pro) the week's boxes at every text size: each text
  measured at the size it is drawn (`small` and `label` grow to 1.6 times), lines counted at heights grown with it, the hours
  following the text both ways, so a box holds as many lines as at the default size; what no line holds goes to the sheet or
  "+n"; where nothing names the module at the drawn size, not even its code, the box's text at the largest size, in steps of
  0.05, that names it, never under the default (for example a 320 pt iPad window from about ×1.24 on, "B340A" in an exercise's
  or tutorial's 41 pt and in a lecture's from ×1.35; an iPhone SE at ×1.6 with a five-character code; an iPhone 16 at ×1.6 with
  "DS408" in an exercise or a tutorial).
  `apps/mobile/src/ui/weekBoxes.ts#gridBoxContent`, `apps/mobile/src/ui/weekPlacement.ts#hourAtSize`,
  `apps/mobile/src/ui/parallelLines.ts#parallelLayout`
  - Unit: `npx vitest run apps/mobile/src/screens/today/weekTextSize.test.ts` (every device, a 320 and a 507 pt iPad window,
    every shape and state, ×1, ×1.35 and ×1.6, and ×0.82 and ×0.88 with their 32 and 34 pt iPhone hours: each line within its
    box after iOS's shrink, the lines within its height, every box naming its module, never under the default size; a
    45-minute box at ×0.82 holding as many lines as at ×1; the smaller size where the code alone doesn't fit: a 320 pt window
    at ×1.6 with "B180" and at ×1.35 with "B340A", an iPhone SE's 90-minute box at ×1.6 with "B340A").
  - Below the default size: `node scripts/web-shot.mjs --fit --route / --viewport iphone,ipad-narrow --fit-scales 0.82 --name
    <run>`, also with `--demo edge` → every finding `new` (the baseline holds no ×0.82): on 01.12. 15 and 19, all week-box names
    and rooms the web font cuts as it does at ×1, nothing broken or overflowing. By the SF Pro estimate each fits iOS's shrink:
    measured over the export (every week box's line, ×0.82, all three demos) at most 1.136 of its line, none below its box.
  - `MSYS_NO_PATHCONV=1 node scripts/web-shot.mjs --route / --viewport iphone --text-scale 1.35 --date 2026-11-16 --time 14:00
    --name <run>` → `iphone.aria.txt` Tuesday's cancelled lecture `button "B180 Jahresabschluss, Vorlesung, 08:00 bis 10:00, …":
    Jahres- ab- schluss Fällt aus` (with 3 pt beside the text at that size it said "B180" alone); PNG: the hours taller than the
    default size's 38 pt. A line the web ends in "…" ("Makr…") is the web font's: iOS shrinks it (`heute-fit`).
- `heute-week-nav`, `heute-week-empty` (web; unit `npx vitest run apps/mobile/src/screens/shared/quietWeekText.test.ts
  packages/core/src/study/timetable/quietWeek.test.ts packages/core/src/study/view/weekAgenda.test.ts`)
  `apps/mobile/src/screens/shared/QuietWeek.tsx#QuietWeek`, `packages/core/src/study/view/weekAgenda.ts#weekAgenda`
  - `WEB --tap "Nächste Woche"` → "KW 48", "Heute", "MO 23." … "FR 27."; iPad "23.–27.11.". `--tap "Nächste Woche" --tap Heute` →
    `.after.txt` equals `.txt`. `WEB --date 2026-11-21` → "NÄCHSTE WOCHE", strip caption "nächste Woche", "MO 23." … "FR 27.".
  - Philip's path: `WEB --date 2026-11-18` with sixteen `--role button --tap-exact "Nächste Woche"` → "KW 10", "Vorlesungsfrei",
    "Vorlesungen ab Mo 12.04.", "Mo 08.03." "Prüfungsanmeldung Nachholtermin WS 2026/27" "läuft · bis Mo 15.03.", "Mo 08.03."
    "Tutorien-Anmeldung S100 Mathe (ILIAS)" "läuft · seit Do 15.10. · 18:00" (a window open from its first day with no end, as
    Anmeldungen lists it; lost on deadline entries alone, re-review 18.11.; a talk's and Alma's windows and a window over by
    the day it is seen from: `weekAgenda.test.ts`), no "Übungsgruppe fehlt" button (iPhone: no "Gruppen fehlen"; the
    buttons belong to the weeks with sessions), no "Zur nächsten Vorlesungswoche" (the demo has no summer timetable); iPad:
    "HEUTE LERNEN · MI 18.11." and "NOCH IN KW 47" under the card, the column filled down to about a row above the lists'
    foot. The card says no less than Anmeldungen: `WEB --date 2027-03-09 --time 10:00 --route /anmeldungen` → under "OFFEN"
    "Tutorien-Anmeldung S100 Mathe (ILIAS)", "Prüfungsanmeldung Nachholtermin WS 2026/27" and "Tutorium Gruppe 2"
    "angemeldet", of which the card lists the first two (a window the student is in gets no row, as a ticked deadline).
    `WEB --date 2027-03-01 --role button --tap-exact "Nächste Woche"` → "KW 10", the same two windows, "Feedback:
    Abgabe Übungsblatt 4", "Problem Set 3". `WEB --date 2026-10-05` → "Vorlesungen ab Mo 12.10." (strip "Vorlesungen ab Mo
    12.10. · in 7 Tagen"), the week's rows: Monday's own first, untimed ahead of timed as on Termine ("Orientierungswochen
    der Universität" "läuft · bis Fr 16.10.", which begins that day, then "Sitzung 5: Ableitungen und Elastizitäten" "heute ·
    10:15–11:45"; an event beginning on the day the week is seen from stands on that day, not its last, review 20.11.:
    `weekAgenda.test.ts`), then the windows open through the week by
    their end ("Belegfrist Kolloquium „Neu am Fachbereich“" "läuft · bis So 18.10.", "Anmeldung: Macroeconomics II" "läuft ·
    bis So 18.10. · 23:59 · E230 Makro II", "Anmeldeschluss Medienpraxis-Kurse ZFM" "läuft · bis Mo 19.10."; six windows by
    title ahead of the Orientierungswochen fails), "8 weitere Einträge", "Zur nächsten Vorlesungswoche", "KW 42 ·
    12.–16.10.", "HEUTE LERNEN" undated (the week shown is today's). `WEB` with six `--role button --tap-exact "Nächste
    Woche"` → "KW 53", "Weihnachtspause", "23.12. – 06.01.", "Mo 28.12." "Prüfungsanmeldung Haupttermin WS 2026/27" "läuft ·
    bis Mo 18.01." (the lists' horizons lost it and the card said "Keine Fristen …", review 18.11.), "Tutorien-Anmeldung S100
    Mathe (ILIAS)", "Zur nächsten Vorlesungswoche" "KW 1 · 04.–08.01.", no session box, and no row repeating the heading
    ("Weihnachtspause" "läuft · bis Mi 06.01." fails: the break's own entry, re-review 18.11.); then `--tap "Zur nächsten
    Vorlesungswoche"` → "KW 1" and its grid. `WEB --date 2026-12-28` → the same lines (strip "Weihnachtspause · bis Mi
    06.01."), "2 Änderungen". `WEB --date 2026-12-26 --time 10:00` (a Saturday) → "NÄCHSTE WOCHE", "Weihnachtspause"; iPad
    "HEUTE LERNEN · SA 26.12." (a plain "HEUTE LERNEN" under next week's card fails, re-review 18.11.). `NODEMO` → "Keine
    Lehrveranstaltungen", "Keine Fristen, Prüfungen oder Termine in dieser Woche.", both viewports.
- `heute-session`, `heute-session-enrollment`, `heute-parallel` (web; Mac for the native sheet) `apps/mobile/src/screens/dates/SessionSheet.tsx#SessionSheet`,
  `apps/mobile/src/screens/dates/EnrollmentRow.tsx#EnrollmentRow`
  - Head (`apps/mobile/src/screens/dates/sessionHead.ts#sessionHead`; review 18.11.: "three competing headers"): `WEB --tap Fällt`
    → `.after.txt` "Fertig", "B180 Jahresabschluss", "Vorlesung · in Alma nur vorgemerkt", "Dienstag, 17. November · morgen",
    "08:00–10:00", "Neue Aula, Audimax", "Fällt aus", "NÄCHSTE TERMINE", "Zum Modul", "Besuche ich nicht", "In Alma öffnen". A
    title in the bar ("Vorlesung" before "Fertig"), "B180 · Jahresabschluss", or a source line ("Alma-Stundenplan", "Zentrale
    Daten") fails. PNG: one serif (the module); the kind line led by the box's sample in the module's colour; the day semibold
    and "morgen" regular.
  - `WEB --tap statt` → "E230 Makro II", "Vorlesung · in Alma nur vorgemerkt", "Kupferbau, Hörsaal 25 statt Neue Aula, Hörsaal 10", "Anmeldung ab Mo 11.01.,
    09:00" "in 56 Tagen · Alma"; plus `--tap "Anmeldung ab"` → "Frist · E230 Makro II", "11.–22.01.", "09:00–23:59 · Alma".
  - `WEB --tap "3 Lehrveranstaltungen"` → "Donnerstag, 19. November", buttons "B180 Jahresabschluss Übung · 10:00–12:00 ·
    Kupferbau, Hörsaal 22", "B290 Global Strategy Vorlesung · Gruppe 1 · 10:15–11:45 · Kupferbau, Hörsaal 24", "S100 Mathe
    Vorlesung · Gruppe 1 · 10:15–11:45 · Kupferbau, Hörsaal 25" (PNG: each led by its box's sample).
  - `WEB --tap "ab 13.01."` → "2 Lehrveranstaltungen", "Mittwoch, 18. November", "S100 Mathe Tutorium · Gruppe 2 · ab 13.01. ·
    14:15–15:45 · Seminarraum E 02 (WiWi Sem Mohl)"; plus `--tap "Gruppe 2 · ab 13.01."` → "S100 Mathe", "Tutorium · Gruppe 2
    laut ILIAS", "Mittwoch, 13. Januar · in 58 Tagen", "14:15–15:45". The central data's Tutorium as the export names it, with
    Alma's title "Übung zu Mathematische Methoden der Wirtschaftswissenschaft" (as the live export has S110's): "Übung" for the
    kind, or that title on the sheet, fails (review 18.11., `docs/central-data.md`).
  - A series that meets twice a day opens the session tapped (`apps/mobile/src/screens/dates/sessionRoute.ts#sessionOn`):
    `WEB --date 2026-11-18 --time 07:30 --viewport ipad --tap "S100 Mathe, Vorlesung, 14:15"` → "Donnerstag, 19. November ·
    morgen", "14:15–15:45", "Kupferbau, Hörsaal 25", "inoffiziell: Kupferbau, Hörsaal 21" (the chat's room for 14:15),
    "NÄCHSTE TERMINE" "Do 26.11." "10:15–11:45 · …", "Do 26.11." "14:15–15:45 · …" ("10:15–11:45" in the card fails).
  - Alma's remark on a date (`apps/mobile/src/screens/dates/sessionRemark.ts#sessionWords`,
    `apps/mobile/src/screens/dates/sessionRemark.ts#laterRemark`; the demo's invented
    "Übung" on S100's 14:15 lecture): the command above → "Übung" in the card after "Kupferbau, Hörsaal 25", and no "Übung" under
    "NÄCHSTE TERMINE" (the 14:15 rows say what the card says). `WEB --date 2026-11-18 --time 07:30 --viewport ipad --tap "S100
    Mathe, Vorlesung, 10:15" --tap "S100 Mathe Vorlesung"` → "10:15–11:45", no "Übung" in the card, "NÄCHSTE TERMINE" "Do 19.11."
    "14:15–15:45 · Kupferbau, Hörsaal 25 · Übung", "Do 26.11." "10:15–11:45 · Kupferbau, Hörsaal 25" (without it).
- `heute-unofficial` (web; Mac for the ⓘ, which web never draws) `apps/mobile/src/ui/exceptionLines.ts#unofficialForms`,
  `apps/mobile/src/ui/UnofficialMark.tsx#UnofficialMark`, `apps/mobile/src/ui/UnofficialMark.tsx#MarkedLine`. The demo's invented
  word from the cohort's chat (`docs/demo.md`): B180's lecture from 24.11. at 14:30, E230's Wednesday lecture cancelled on 25.11.,
  S100's Thursday lecture in Hörsaal 21 on 19.11.
  - `WEB --date 2026-11-24 --time 10:00` → `.aria.txt` boxes "B180 Jahresabschluss, Vorlesung, 14:15 bis 15:45, Kupferbau, Hörsaal
    25, inoffiziell: ab 14:30" reading "… ab 14:30" and "E230 Makro II, Vorlesung, 12:15 bis 13:45, Kupferbau, Hörsaal 24,
    inoffiziell: Fällt aus" reading "E230 Makro II Fällt aus"; PNG: the E230 box blue, not amber and not struck (the official
    "Fällt aus" of B180 at 08:00 is both). iPhone: the B180 one shares a box ("2 Lehrveranstaltungen: … inoffiziell: ab 14:30").
  - Plus `--viewport ipad --tap "B180 Jahresabschluss, Vorlesung, 14:15" --tap "inoffiziell: ab 14:30"` → the sheet "Dienstag,
    24. November · heute", "14:15–15:45", "inoffiziell: ab 14:30" (the card's line in words, as the rows say it; "ab 14:30" alone
    fails: on web, without its ⓘ, it read as the change, review 18.11.), "NÄCHSTE TERMINE" rows "Di 01.12." "14:15–15:45 ·
    Kupferbau, Hörsaal 25" "inoffiziell: ab 14:30" (the official slot, then the chat's word under it in `info`; a pill
    "inoffiziell" beside the date, or "14:30–15:45" as the slot, fails: review 18.11.); the dialog
    "Inoffiziell" "Achtung, inoffiziell: Diese Info ist nicht offiziell bestätigt. Offiziell: 14:15–15:45." (iOS: two
    paragraphs).
  - Mac (shoots today only; in the week of 16.11.): the S100 box on Thursday "HS 21 ⓘ", its sheet "inoffiziell: Kupferbau, Hörsaal 21 ⓘ".
- `heute-session-actions` (web; Safari: device)
  - `WEB --tap Fällt --tap "Zum Modul"` → `heading "B180 Jahresabschluss"`. `--tap Fällt --tap "Besuche ich nicht"` → the box
    gone, "Ausgeblendet. Rückgängig"; plus `--tap Rückgängig` → back. `--tap Fällt --tap "In Alma öffnen"` → `# opened:
    https://alma.uni-tuebingen.de/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=900003&periodId=999`.
  - `WEB --viewport ipad --tap "S100 Mathe, Vorlesung, 10:00 bis 12:00"` → "In ILIAS: Sitzung 6: Optimierung univariater
    Funktionen", "In ILIAS öffnen", "In Alma öffnen"; plus `--tap "In ILIAS öffnen"` → `# opened:
    https://ovidius.uni-tuebingen.de/goto.php/sess/7120773`. iPhone: `--viewport iphone --tap "2 Lehrveranstaltungen: S100 Mathe,
    Vorlesung, 10:00" --tap "Mathematische Methoden der Wirtschaftswissenschaft Vorlesung" --tap "In ILIAS öffnen"` → the same.
- `heute-groups`, `heute-group-choose` (web; Mac for the sheet) `apps/mobile/src/screens/dates/GroupSheet.tsx#GroupSheet`,
  `apps/mobile/src/screens/dates/groups.ts#missingGroups`
  - `WEB --viewport iphone --tap "Gruppen fehlen"` → `button "3 Gruppen fehlen" [expanded]`, "Jahresabschluss Tutorium",
    "Global Strategy Übung", "Quant. Methoden Übung". With `--tap "Jahresabschluss Tutorium" --tap "Gruppe 1" --tap "Global
    Strategy Übung" --tap "Gruppe 1"` → `button "1 Gruppe fehlt: Quant. Methoden Übung"`; one more `--tap "Gruppe fehlt"` opens
    its picker.
  - Picker: `WEB --viewport iphone --tap "Gruppen fehlen" --tap "Jahresabschluss Tutorium"` / `WEB --viewport ipad --tap "B180
    Jahresabschluss Tutorium"` → title as the button, "Wähle deine Gruppe, dann zeigt deine Woche nur sie.", "Gruppe 1" "Di
    08:15–09:45", "Gruppe 2" "Di 16:15–17:45", "Gruppe 3" "Mi 14:15–15:45 · Kupferbau, Hörsaal 23 · Anmeldung bis Mo 30.11.,
    23:59", "Gruppe 4" "Do 12:15", "Gruppe 5" "Do 16:15", "Gruppe 6" "Fr 08:15", "Gruppe 7", "Besuche ich nicht", in that
    order. Titled only "Übung"/"Tutorium" = the session sheet: fail.
  - `WEB --viewport ipad --tap "B180 Jahresabschluss Tutorium" --tap "Gruppe 1"` → that button gone (the other two stay), a box
    "B180 Jahresabschluss, Tutorium, 08:15 bis 09:45, Hörsaal 0.02 (VG Wilhelmstraße - SSC (Student Service Center))" reading
    "Tutorium Jahres- abschluss HS 0.02" ("HS 0.02)" fails). iPhone (`… --tap "Gruppen fehlen" --tap "Jahresabschluss Tutorium"
    --tap "Gruppe 1"`) → "Jahres- abschluss Fällt aus Tutorium HS 0.02" ("Jahres- abschluss Fällt aus Jahres- abschluss" or
    "Jahres- abschluss Fällt aus HS 0.02" fails).
  - Plus `--tap "B180 Jahresabschluss, Tutorium"` → "B180 Jahresabschluss", "Tutorium · Gruppe 1, selbst gewählt" (where the
    group comes from stands with it, no source line; Alma's "Übung zu Jahresabschluss" stays out), "Andere Gruppe wählen";
    `--tap "Andere Gruppe wählen"` → "Du hast diese Gruppe gewählt. Nennt ILIAS später deine Gruppe,
    gilt die.", "Wahl zurücknehmen"; `--tap "Wahl zurücknehmen"` → the button back, no Tutorium box.
- `heute-group-cancelled` (web; unit; the tick: Mac) `apps/mobile/src/screens/dates/groups.ts#groupPills`
  - The two picker commands → `text: Gruppe 7 fällt aus Fr 10:15–11:45 · Brechtbau, Seminarraum 31` (no button), PNG struck
    through with the amber "fällt aus". `--viewport ipad --tap "B180 Jahresabschluss Tutorium" --tap "Gruppe 7"` → picker
    unchanged, nothing `[selected]`. Default `WEB` has no "Seminarraum 31".
  - `WEB --viewport ipad --tap "S220 Quant. Methoden Übung"` (iPhone: `--tap "Gruppen fehlen" --tap "Quant. Methoden Übung"`) →
    `text: Deine gewählte Gruppe fällt laut Alma aus. Wähle eine andere.`, buttons "Gruppe 1 Di 08:15–09:45 …", "Gruppe 2 Di
    14:15–15:45 …", "Gruppe 3 Mi 08:15–09:45 …", `text: Gruppe 4 fällt aus Do
    10:15–11:45 · Brechtbau, Seminarraum 32`, "Besuche ich nicht", "Wahl zurücknehmen". Plus `--tap "Gruppe 2"` → iPad that
    button gone, Tuesday "… S220 Quant. Methoden, Übung, 14:15 bis 15:45, Hörsaal 7 …"; iPhone `button "2 Gruppen fehlen"
    [expanded]`. `WEB --date 2027-01-18 --viewport ipad` → "… S220 Quant. Methoden, Übung, 10:15 bis 11:45, Brechtbau,
    Seminarraum 32, fällt aus".
  - `npx vitest run apps/mobile/src/screens/dates/groups.test.ts packages/core/src/sources/myGroups.test.ts
    packages/core/src/sources/myGroup.test.ts packages/core/src/central/adaptCourses.test.ts packages/demo/src/student/userData.test.ts`
    (ILIAS's cancelled group, room-and-time matching, one or none running).

Lists, notices, Änderungen (`apps/mobile/src/screens/today/TodayAgenda.tsx#TodayAgenda`, `apps/mobile/src/screens/today/notices.ts#noticeRows`):

- `heute-lists` (web)
  - `WEB` → `tab "Fristen 12"`, `tab "Termine 4"`, `tab "To-dos 4"`; "Abgabe Übungsblatt 4 in 2 Tagen · 12:00 · S100 Mathe",
    "Hausaufgabe 2: Buchungssätze in 5 Tagen · 23:55 · B180 Jahresabschluss", "Feedback: Abgabe Übungsblatt 4 in 9 Tagen",
    "Anmeldefrist Steuern verstehen (RWT) in 7 Tagen", "Problem Set 3 in 12 Tagen · 23:59 · S220 Quant. Methoden", "Athene
    Mentoring: Anmeldung für Studentinnen freiwillig · läuft · bis Mo 30.11."; iPhone module by name only ("· Mathe", "· Quant.
    Methoden"), "6 weitere Fristen"; iPad the same six rows and "6 weitere Fristen" (the card ends 70 pt higher since the
    notices' strip took the column's width: no "Online-Vortrag Versicherungen", "Zwischentest 2 S100 Mathe" or "4 weitere
    Fristen"); "4 Änderungen 2 im Stundenplan · 2 in ILIAS", "7 neue Unterlagen". PNG: the chosen tab on a grey tone in a
    slate ring (the Obsidian set's `SelectionRing`; `npx vitest run apps/mobile/src/ui/obsidianContrast.test.ts`).
  - `WEB --tap Termine` → `tab "Termine 4" [selected]`, "Lerngruppe Jahresabschluss" "morgen · 18:00–19:30 · B180
    Jahresabschluss" (iPhone without the module), "Fachschaftssitzung" "heute · 20:15"; iPad "Keine weiteren Termine in den
    nächsten vier Wochen". `WEB --date 2027-02-08` iPad → `tab "Fristen 8"`, all eight rows down to "Prüfungsanmeldung
    Nachholtermin WS 2026/27" "in 28 Tagen", no "weitere Fristen" and no "Keine weiteren Fristen …" (the end note stands only
    where a row's height is left under the last row).
  - A period standing on its first day, in the lists or a week card, says its last beside the date block, as Termine does:
    "bis Fr 12.03. · in 110 Tagen" beside "Mo 08.03." (`apps/mobile/src/screens/model/events.ts#besideDate`) — `npx vitest run
    apps/mobile/src/screens/model/events.test.ts apps/mobile/src/screens/dates/calendarModel.test.ts`. The demo has no such
    period; with a scratch entry from Mo 08.03. to Fr 12.03.2027, `WEB --date 2026-11-18` with sixteen `--role button --tap-exact
    "Nächste Woche"` shows it in KW 10.
  - `WEB --tap weitere` → "Klausur Global Strategy in 21 Tagen · 10:00–12:00 · B290 Global Strategy", "Rückmeldung für das SS
    2027 in 60 Tagen", `button "Weniger anzeigen" [expanded]`; plus `--tap "Weniger anzeigen"` → `.after.txt` equals `.txt`
    but the scroll line. `--tap weitere --tap Termine` → the four rows, then "Weniger anzeigen" `[expanded]`.
- `heute-todo` (web) `apps/mobile/src/screens/today/TodoList.tsx#TodoList`
  - `WEB --tap To-dos` → "Buchungssätze aus Kapitel II wiederholen" "Do 19.11. · in 3 Tagen · B180 Jahresabschluss", "Altklausur
    WS 2024/25 durchrechnen" "Do 26.11. · in 10 Tagen · S100 Mathe" (iPhone by name only: "· Jahresabschluss", "· Mathe"),
    "Gruppe für die Fallstudie finden", "Bibliotheksausweis verlängern"; no "Prüfungsanmeldung in Alma prüfen"; `textbox
    "Neues To-do"`.
  - `--tap To-dos --type Testaufgabe --tap Hinzufügen` → `tab "To-dos 5"`, `checkbox "Testaufgabe erledigt"`.
  - `--tap To-dos --tap "Bibliotheksausweis verlängern erledigt"` → `tab "To-dos 3" [selected]`, "Erledigt." "Rückgängig";
    plus `--tap Rückgängig` → "To-dos 4".
- `heute-lists-empty` (web) `NODEMO` → `tab "Fristen" [selected]` (no counts), "Keine Fristen in den nächsten 60 Tagen.";
  `--role tab --tap Termine` → "Keine Termine in den nächsten vier Wochen." (a plain `--tap Termine` presses the quiet week's
  "Keine Fristen, Prüfungen oder Termine …" text first); `--tap To-dos` → `textbox "Neues To-do"`, `button "Hinzufügen"
  [disabled]`. iPad: muted "Keine Änderungen", "Keine neuen Unterlagen"; iPhone none.
- `heute-changes`, `heute-new-docs`, `heute-layout` (web for the iPad order and scroll; Mac for real sizes)
  `apps/mobile/src/screens/today/todayLayout.ts#listsFoot`
  - `WEB --viewport ipad --scroll 6000` → `# scrollTop: 0`. `--tap weitere --scroll 6000` → `# scrollTop: 287`. PNG: lists'
    card one height on every tab, "4 Änderungen" and "7 neue Unterlagen" in a card at its foot as wide as the lists' card, 16 pt above ≡.
  - `WEB --viewport ipad --tap-exact "7 neue Unterlagen" --tap "Alle als gelesen markieren" --tap Zurück --tap "4 Änderungen" --tap
    Kursseite --tap Probe-Zwischentest --tap Zurück` → `# opened: https://ovidius.uni-tuebingen.de/ilias.php?…ref_id=5310151…`;
    `.after.aria.txt` ends `button "Keine Änderungen im Stundenplan und in ILIAS": …`, `button "Keine neuen Unterlagen"`,
    `button "Seiten und Einstellungen"`; `--tap "Keine Änderungen"` → "Keine Änderungen."; `--tap "Keine neuen Unterlagen"` →
    "Keine neuen Unterlagen.". `WEB --viewport iphone --scroll 6000` → the two rows clear of ≡ (PNG).
  - `--tap "neue Unterlagen"` → "Neue Unterlagen", "6 neu · 1 neue Fassung · 5 Kurse".
  - Five changes of the timetable (web, `--demo edge`, docs/demo.md › Edge case): `node scripts/web-shot.mjs --demo edge --date
    2026-11-16 --time 14:00 --viewport iphone --expect "7 Änderungen" --expect "5 im Stundenplan · 2 in ILIAS" --name <run>` →
    exit 0; without `--demo edge` it fails (the normal demo says "4 Änderungen", "2 im Stundenplan · 2 in ILIAS").
- `heute-changes-page` (web) `apps/mobile/src/screens/today/ChangesScreen.tsx#ChangesScreen`
  - `WEB --route /aenderungen` (= `--tap Änderungen`) → "STUNDENPLAN", "fällt aus · Vorlesung · 08:00–10:00 · Neue Aula,
    Audimax", "Raum geändert · Vorlesung · 10:00–12:00 · Kupferbau, Hörsaal 25 statt Neue Aula, Hörsaal 10", "S100 MATHE" "Text
    geändert", "Probe-Zwischentest". "Keine Änderungen." fails.
  - `WEB --route /aenderungen --tap "Raum geändert"` → the session sheet "E230 Makro II", "Mittwoch, 18. November · in 2
    Tagen", "Kupferbau, Hörsaal 25 statt Neue Aula, Hörsaal 10". `WEB --tap
    Änderungen --tap Zurück` → `button "2 Änderungen 2 in ILIAS"`.
  - The other kinds (web, `--demo edge`: Alma's revision 1 left out S220's Thursday lecture, revision 2 moves E210's and adds a
    date to its exercise) `apps/mobile/src/screens/today/changeText.ts#changeState`, `apps/mobile/src/screens/today/changeText.ts#changeMeta`:
    `node scripts/web-shot.mjs --demo edge --date 2026-11-16 --time 14:00 --viewport iphone --route /aenderungen --expect "findet
    statt · Vorlesung · 08:00–10:00 · Kupferbau, Hörsaal 21" --expect "neuer Termin · Übung · 14:00–16:00 · Neue Aula, Hörsaal 10"
    --expect "Raum und Zeit geändert · Vorlesung · 16:00–18:00 statt 14:00–16:00 · Brechtbau, Raum 037 statt Kupferbau, Hörsaal
    23" --name <run>` → exit 0, five rows under "STUNDENPLAN" in date order (B180 "fällt aus" and E230 "Raum geändert" as in the
    normal demo); without `--demo edge` all three checks fail (exit 1). A Heute line for one such change alone ("… findet morgen
    doch statt, …"): unit `npx vitest run apps/mobile/src/screens/today/changeText.test.ts`.
- `heute-legacy-link` (web) `WEB --route /stundenplan` → `*_stundenplan.txt` equals the default `.txt` below its first line.

Exam season (`apps/mobile/src/screens/today/ExamTimeCard.tsx#ExamTimeCard`, `apps/mobile/src/screens/today/examTime.ts#examTime`):

- `heute-exam-season` (web)
  - `WEB --date 2027-02-08` → "PRÜFUNGSZEIT", pins "S100" "B290", "S100 Mathe" "angemeldet · 2. Versuch · Prüfungsvorbereitung ·
    heute · 12:00–13:30 · 48 % verstanden · 3 Karten fällig", "B290 Global Strategy" "in 21 Tagen · 10:00–12:00 · Kupferbau,
    Hörsaal 25", "HEUTE LERNEN", "15 Minuten weniger" / "15 Minuten mehr", `checkbox "Abhaken"`; iPad "NACHHOLEN" "4 Kapitel · 4
    Std. 45 Min." with all four rows (S100 5 to 8, no "weitere Kapitel" row); tile "Mo 08.02. · heute · 12:00" (iPad "S100
    Mathe · heute · 12:00 · Haupttermin"); "Prüfungsphase · 29.01. – 13.02."; `tab "Fristen 8"`, `tab "Termine 3"`.
  - `--tap "15 Minuten mehr"` → "2 Std." → "2 Std. 15 Min.". `--tap Abhaken` → `checkbox "Nicht mehr abgehakt" [checked]`, "S100"
    "3 Optimierung von univariaten Funktionen" "überfällig · 1 Std. 15 Min." → "1 Std. 15 Min." (no "· bis …"), "1 Std. 15 Min.
    geschafft", "57 % verstanden", "Abgehakt. Rückgängig" (iPhone scrolls first: ≡ covers the box).
    `--viewport ipad --tap "S100 5 Komparative"` → `dialog` "5 Komparative-statische Analyse", `checkbox "Kapitel abhaken"`.
- `heute-exam-days-in-lectures` (web; P001) the same card above a week with sessions once an exam of the student's (not an
  interim test, not done) is at most 7 days ahead or behind or today lies between two at most 21 days apart, on a day of a
  break only one at most 7 days ahead; the week under it keeps its sessions and its ‹ ›. On a narrow layout (iPhone, a narrow
  iPad window) the card is its strip with a row only for today's and tomorrow's exams, so the week's morning stays on the first
  screen (review U8-V2); its pins are two lines, the code over the exam's weekday and day (review U8 R2-1), and a state the
  rows share goes to the head only when every exam has a row (R2-4). Units: `npx vitest run apps/mobile/src/screens/today/examTimePins.test.ts` (the pin's lines, its
  label with and without the time, the head's state), and
  `npx vitest run apps/mobile/src/screens/today/examTimeLectures.test.ts` (the day before the window, its first day, the first
  exam day, an exam day with sessions, between two exams, two exams 16 and 22 days apart, the last weekday and the last lecture
  day, after lectures, the Christmas break after an exam just before it, on an exam on its first day and before one right after
  it, the narrow layout's rows).
  - `WEB --date 2027-01-29 --time 10:00` → iPad: "PRÜFUNGSZEIT", pins "B180" "S100" "B290", "B180 Jahresabschluss"
    "Prüfungsvorbereitung · morgen · 10:00–11:00 · 17 % verstanden · 10 Karten fällig", "S100 Mathe", "B290 Global Strategy", then
    "WOCHE" and "MO 25." … "FR 29." with their sessions; no "HEUTE LERNEN"; the card's head without ‹ › (the week's have them).
    iPhone: the pins "B180" "Sa 30." "S100" "Mo 8." "B290" "Fr 19." (`.aria.txt` `button "B180 Jahresabschluss, Sa 30.01., 10:00
    bis 11:00, morgen"`) and B180's row (tomorrow), no "S100 Mathe" or "B290 Global Strategy" row, then "WOCHE"; the shot shows
    the week's hours 8 to 11. The same on 26.01. (iPhone: no row, the week's header at about 580 pt and the hours 8 to 13 on the
    first screen) and 03.02. (pins "S100" "B290"; iPhone no row); on 23.01. (a Saturday; iPhone no row) and 30.01. (a Saturday,
    B180 today: iPhone its row) above "NÄCHSTE WOCHE". `--date 2027-01-22` → no "PRÜFUNGSZEIT", the week alone. `--date 2027-02-06` (the last lecture day, a
    Saturday: the plan week is lecture-free) and `2027-02-08` → the full card in the week's place on every device, as
    `heute-exam-season`.
  - Five exams (two more through Neuer Termin): `WEB --date 2027-01-26 --time 10:00 --viewport iphone --route /termin-neu --field
    Titel --type Klausur --tap Prüfung --tap "Modul ohne" --tap-exact E210 --field Datum --type 2027-01-29 --tap Hinzufügen --link
    /termin-neu --field Titel --type Klausur --tap Prüfung --tap "Modul ohne" --tap-exact S220 --field Datum --type 2027-02-02
    --tap Hinzufügen` → `.after.txt` "PRÜFUNGSZEIT", pins "E210" "Fr 29." "B180" "Sa 30." "S220" "Di 2." "S100" "Mo 8." "B290"
    "Di 16.", no row, then "WOCHE"; the shot shows the week's header at about 650 pt and the hours 8 to 11. With `--text-scale
    1.35` the same pins, the header at about 830 pt and no hour on the first screen.
  - `WEB --date 2027-01-29 --time 10:00 --role button --tap-exact "Nächste Woche"` → `.after.txt` "PRÜFUNGSZEIT" still above "KW
    5", "MO 1." (the card stays while the week under it pages, so ‹ › don't move from under the finger).
  - iPad landscape: the card above the week at the column's top; the week takes the rest down to the bottom, or its usual hours
    and the page scrolls (29.01.: it scrolls).

- `heute-fit` (web; Mac for SF Pro) every text of Heute fits at every iPhone and iPad width and text size: the greeting and the
  name, the tiles, the week's boxes, the lists. `scripts/fit-probe.mjs#probeLayout`, `scripts/fit-sweep.mjs#sweepViewport`
  - `node scripts/web-shot.mjs --fit --route / --viewport iphone,ipad-narrow,ipad-portrait,ipad --name <run>`, then the same with
    `--demo worst` and each of `--demo worst-long`, `worst-two`, `worst-hyphen`, `worst-arabic`, `worst-hebrew` (the first names:
    `docs/demo.md` › Worst case) → exit 0, `fit.txt` without a `new` line (the known ones: `scripts/fit-baseline.json`; a new one
    names its text, word, size and widths). A `gone` line: rerun with `--fit-update-baseline` and commit the shorter list. A
    finding only web has (a box or chip measured for SF Pro): the Mac at that size.
  - A narrow iPad window point by point (the baseline holds it swept so; the 4 pt default passes against it too): `node
    scripts/web-shot.mjs --fit --route / --viewport ipad-narrow --fit-widths 320-700:1 --name <run>`, the same with `--demo
    edge` and `--demo worst` → exit 0, `fit.txt` without a `new` or `gone` line. The week boxes' entries, at every size, are the
    web font's alone: each box measures its lines at the size it draws them (`heute-week-size`) and may set a line up to 1/0.88
    of its width by the SF Pro estimate, which iOS shrinks to fit and the web, in Segoe UI and without shrinking, cuts. Measured
    01.12. over the export (every week box's line at 4 pt steps, ×1, ×1.35, ×2, all three demos, 82 000 lines): none over
    1.136 of its width, none below its box. Whether such a line fits SF Pro: the Mac at that size. Against main's baseline
    before the boxes measured at the drawn size (01.12., `fit-baseline.json` of both compared run by run over the 8 demos above
    and their 4 viewports; an entry counts where one of its widths lies more than the sweep's step, at least 4 pt, outside main's
    ranges for it): new texts 1, 26, 41 and 41 at ×1, ×1.35, ×2 and ×3.12, known texts at other widths 1, 53, 157 and 157
    (only wider 0, 33, 133 and 133; only narrower 1, 8, 0 and 0; between main's ranges 0, 12, 24 and 24). The new ones are
    names a box now writes whole: `--demo edge` iPhone "HS 21" at 333–334 pt (×1); "Makro" (330–344 pt) and "Mikro" (320–344 pt) at ×1.35,
    and on the iPad "Quant. Methoden" at 1152–1168 pt (×1.35, normal and edge); "Makro", "kro II", "Quant. Methoden" and on an
    iPad "Kupferbau, HS 25" at ×2 and ×3.12. Most of the others are cuts that moved to wider widths as the boxes' text grew, for
    example on the narrow iPad at ×2 "Tutorium" at 519–532 pt (it was 364–394) and "Seminarraum" at 686–692 (it was 479–608).
    All are web-only by the same SF Pro estimate, unconfirmed on the Mac.

Mac (`RUN` = `scripts/mac-sim-run.sh --demo --appearance light --devices "iPhone 18 Pro,iPad Air 11-inch (M4)"`; real day and
time, no `-saDate`). Run 16./17.11. (`heute-week-names`):

- `RUN --appearance light,dark --devices "iPad Air 11-inch (M4),iPad Pro 13-inch (M5)" --routes "heute=/"`, and `--landscape`
  → iPad Pro: every box named in SF Pro, none cut ("B180" over "Jahres-", "abschluss"), no module legend, landscape week above ≡.
  The iPad Air shots caught the splash: 11" proven by unit only.
- `RUN --appearance light,dark --devices "iPhone 18 Pro" --routes "nachmittag=/::tap=Fristen"` → "Mikro II" / "HS 23" /
  "Jahres-" / "abschluss" / "HS 25", "Mathe" / "Hörsaal 9" / "ab 13.01.", no code alone.

Not run (Mac offline 17.11.; take a warm-up route first, `--fresh`):

- `RUN --appearance light,dark --devices "iPhone 18 Pro" --routes "warm=/einstellungen,heute=/" --fresh --name r4-phone` →
  grid to about 16:00 on the first screen, hours even, Thursday "Jahres-" / "abschluss" / "Global" / "Strategy" / "Mathe"; rooms
  in one form.
- `… --routes "warm=/einstellungen,nachmittag=/::tap=Fristen,gruppe=/::tap=Gruppen fehlen|Jahresabschluss Tutorium|Gruppe 1"
  --fresh --name r4-phone-gruppe` → buttons by short name; Tuesday "Jahres-" / "abschluss" / "Fällt aus" / "Tutorium" / "HS
  0.02"; Wednesday "Mathe" / "HS 9" / dashed "ab 13.01.".
- `RUN --devices "<SE simulator>" --routes "warm=/einstellungen,heute=/,gruppe=/::tap=Gruppen fehlen|Jahresabschluss
  Tutorium|Gruppe 1" --fresh --name r4-se` (SE name unchecked) → "Raum" / "037", "Raum" / "E 02", Tuesday "Jahres-" / "ab-" /
  "schluss" (the one allowed exception).
- `RUN --appearance light,dark --devices "iPad Air 11-inch (M4)" --routes "warm=/einstellungen,heute=/" --fresh --name r4-air`
  and `--landscape` → no module legend, rooms "HS 25"-form; landscape scrolls, notices above ≡ at the end.
- `RUN --appearance light,dark --devices "iPad Pro 13-inch (M5)" --landscape --routes "warm=/einstellungen,heute=/,gruppe=/::tap=B180
  Jahresabschluss Tutorium|Gruppe 1,termine=/::tap=Termine,todos=/::tap=To-dos" --fresh --name r4-pro-land` → no scroll,
  week to 16 pt above the safe area, notices' card above ≡ and as wide as the lists' card, which has one height on all tabs, about 53 pt an hour, Thursday
  every code and kind. `RUN --devices "iPad Pro 13-inch (M5)" --routes "warm=/einstellungen,heute=/" --fresh --name r4-pro`
  (portrait).
- `RUN --devices "iPhone 18 Pro" --routes "heute=/::scroll" --name heute-phone` → head, five tiles, strip, style line and grid
  to about 13:00 without scrolling; nothing cut, head not wrapped.
- `RUN --devices "iPad Pro 13-inch (M5)" --landscape --routes "heute=/" --name heute-ipad-land`; `RUN --devices "iPad Air 11-inch
  (M4)" --routes "heute=/" --name heute-ipad` → six tiles three a row with SEMESTER, lists under the week.
- `RUN --text-size extra-extra-extra-large --routes "heute=/" --name heute-xxxl` → head one line pair, nothing cut.
- `RUN --devices "iPhone 18 Pro" --routes "ausfall=/::tap=Fällt,gruppe=/::tap=Gruppen fehlen|Jahresabschluss Tutorium" --name
  heute-sheets` → native sheets: the session sheet's bar without a title, its head as on web.
- `RUN --devices "iPhone 18 Pro" --routes "gruppe=/::tap=Gruppen fehlen|Quant. Methoden Übung" --name heute-gruppe-abgesagt` →
  a checkmark on the struck "Gruppe 4", none on 1–3.

## Gotchas

- iPad landscape is primary: side by side from 1150 pt, five tiles from 1000 pt. 1000–1149 pt (13" portrait) has no viewport or
  default simulator: not verified. The `iphone` viewport shows more than a phone; fit and "…" are the Mac's (`Txt fit` is iOS).
- Distinctive tap labels ("Fällt", "statt", "weitere"); a to-do circle is `checkbox "<to-do> erledigt"`.
- Mac: the first launch may be shot before the demo signed in (splash or "Los geht's") and is cached all day: warm up, `--fresh`.
  For the week grid, warm up with Heute (`warm=/`) and check "4 Änderungen" in it first (README › Mac).
  Every route of a device shares one install (put mutating routes last); Prüfungszeit is web-only (no `-saDate`).
