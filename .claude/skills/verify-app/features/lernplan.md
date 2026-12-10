# Lernplan, Karteikarten

Lernplan (`/lernplan`), Stunden je Woche (`/lernplan/wochen`), a module's plan (`/lernplan/<code>`), the chapter-list sheet
(`/kapitel?code=<code>`); Karteikarten (`/karteikarten`), a deck (`/karteikarten/<deckId>`), the card sheet (`/karte`),
Importieren (`/import`), the session (`/lernsitzung`). Behaviour:
[`docs/screens.md` › Lernplan, Karteikarten](../../../../docs/screens.md#lernplan-karteikarten).

## How to get to it (user POV)

- ≡ › Lernplan or Karteikarten; Heute's Lernen tile. Lernplan: a module row → its plan; an Ohne Lernplan row → the sheet; a
  chapter row → its sheet. A plan: ⋯ › Kapitel bearbeiten; Karteikarten row → the deck. Karteikarten: Lernen → session; a
  deck; + → new deck or import. A deck: Lernen / Üben; + or ⋯ › Neue Karte; ⋯ › Importieren; a card → its sheet.

## Sub-features

`WEB` = `node scripts/web-shot.mjs --date 2026-11-16 --time 15:00 --name <run>`. Demo: S100 (8 chapters, ticks 1 and 2) and
B180 (6, ticks I and II.1–2); Ohne Lernplan B290, E210, E230, S220; 2 Std. a day (Sa 1, So none); decks S100 (14 cards: 7 learnt,
none new) and B180 (12, all new); 13 cards today. Ratings lie at the run's time of day; a learning day starts at 04:00. Web stand-ins: ⋯, +,
Üben open a `dialog`; SwiftUI menus a `dialog` › `listbox` (pick with `--tap-exact`). A route that is the only screen
(`/kapitel`, `/import`, `/karte`, `/lernsitzung`) closes onto Heute.

Lernplan (`apps/mobile/src/screens/learning/PlanOverview.tsx#PlanOverview`, `apps/mobile/src/screens/learning/planChartModel.ts#standing`):

- `lp-bars` (web; Mac for the line's look) `apps/mobile/src/screens/learning/ModuleBars.tsx#ModuleBars`,
  `apps/mobile/src/screens/learning/moduleBarsModel.ts#moduleBar`
  - `node scripts/web-shot.mjs --date 2026-11-16 --time 15:00 --route /lernplan --viewport iphone --name <run>` → first on the
    page `button "B180 Jahresabschluss: 1 von 6 Kapiteln verstanden, laut Plan 2"`, `button "S100 Mathe: 2 von 8 Kapiteln
    verstanden, laut Plan 1"`, "Grün ist verstanden. Der Strich zeigt, wie weit du laut Plan heute sein solltest."; PNG: B180's
    line after its second cell (amber), S100's after its first, both of its cells green.
  - `--tap "B180 Jahresabschluss: 1 von 6 Kapiteln verstanden, laut Plan 2"` → `heading "Lernplan B180"`.
  - unit: `npx vitest run apps/mobile/src/screens/learning/moduleBarsModel.test.ts`.
- `lp-head`, `lp-today`, `lp-links`, `lp-modules`, `lp-without` (web; Mac for fit) `apps/mobile/src/screens/learning/LearningToday.tsx#LearningToday`,
  `apps/mobile/src/screens/learning/PlanList.tsx#PlanList`
  - `WEB --route /lernplan` → "1 Kapitel überfällig", "nachholen bis So 22.11.", "Heute" "Mo 16.11." "2 Std." "noch nichts
    abgehakt"; "B180" "II Finanzbuchhaltung" "überfällig · Unterkapitel 3–5 · 1 Std. 50 Min." (iPad: "II Finanzbuchhaltung
    überfällig", then "Unterkapitel 3–5 · 1 Std. 50 Min."), "III Der Jahresabschluss" "45 Min.
    · bis So 22.11."; "Noch diese Woche" "2 Kapitel · 2 Std."; "Karteikarten" "13 Karten für heute · 10 neu · 3
    fällig"; "Stunden je Woche" "13 Wochen bis Mo 08.02."; "B180 Jahresabschluss" "1 überfällig · 1 von 6 Kapiteln verstanden ·
    Prüfung Sa 30.01."; "S100 Mathe" "im Plan · 2 von 8 …"; OHNE LERNPLAN B290 "Vorschlag: 6 Kapitel aus den ILIAS-Sitzungen",
    E210, E230, S220 "Kapitel eintippen" (with `--desktop`, the Windows app's: "Kapitel eingeben",
    `apps/mobile/src/screens/learning/chapterListModel.ts#startHint`). `heading "1 Kapitel überfällig nachholen bis So 22.11."`, `checkbox "Abhaken"`.
  - `--tap Karteikarten` → "Lernen · 13 Karten"; `--tap "Stunden je Woche"` → that page; `--tap "B180 Jahresabschluss"` →
    "Lernplan B180"; `--tap "E210 Mikro II"` → "Kapitel E210", "Anlegen".
  - `node scripts/web-shot.mjs --route /lernplan --date 2026-11-03 --time 15:00 --viewport ipad --name <run>` → "1 Kapitel
    Vorsprung", "diese Woche noch 1 Kapitel", "heute 10 Min. von 45 Min. · bis So 22.11.", "NOCH DIESE WOCHE" "1 Kapitel heute"
    over S100 1 and 2 (both ticked), S100 "voraus"; `--date 2026-10-27` → "2 Kapitel Vorsprung", "NOCH DIESE WOCHE" "geschafft".
- `lp-layout`, `lp-week` (web; Mac for 11") `apps/mobile/src/screens/learning/WeekRest.tsx#WeekRest`, `apps/mobile/src/screens/learning/planChartModel.ts#heldToday`
  - `WEB --route /lernplan --viewport ipad` → "Noch diese Woche 2 Kapitel · 2 Std." with "S100 2 Eigenschaften von univariaten
    Funktionen 2 Std. 30 Min. Kapitel abhaken" (`[checked]`), "B180 IV Bilanz: … bis So 06.12. · 45 Min.", "S100 3 Optimierung
    … bis So 29.11. · 1 Std. 15 Min."; `button "Stunden je Woche 13 Wochen bis Mo 08.02."` under "Karteikarten" in the left
    column, no chart and no `slider` on the page; PNG two columns.
  - `WEB --route /lernplan --viewport iphone --tap "Noch diese Woche"` → the three rows. `node scripts/web-shot.mjs --route
    /lernplan --date 2026-12-07 --time 15:00 --tap Nachholen --name <run>` → "3 Kapitel überfällig" "1 Kapitel mehr je Woche
    bis So 27.12."; iPhone adds "B180" "IV Bilanz: Darstellung der Vermögenslage" "45 Min."; iPad "NACHHOLEN" "1 Kapitel · 45
    Min.", "NOCH DIESE WOCHE" "4 Kapitel · 3 Std. 30 Min."; S100 "vorlernen".
  - `node scripts/web-shot.mjs --route /lernplan --date 2026-11-21 --time 15:00 --viewport ipad --name <run>` → Heute "II
    Finanzbuchhaltung überfällig" "Unterkapitel 3–4 · 1 Std. 15 Min.", NACHHOLEN "1 Kapitel · 30 Min.", its II row "Rest nach
    heute 35 Min." (iPhone: add `--tap-exact Nachholen`).
  - `WEB --route /lernplan --viewport ipad --role checkbox --tap "Kapitel abhaken"` → unticks S100 2: "3 Kapitel · 4 Std. 30
    Min.", "1 von 8".
- `lp-stepper`, `lp-tick`, `lp-today-none` (web; unit) `apps/mobile/src/screens/learning/todayModel.ts#todayRows`
  - `WEB --route /lernplan` → no `button "15 Minuten mehr"` on the page (Philip, 05.12.: today's time is set on Heute in the exam
    season and per weekday under Einstellungen › Lernzeit, not on the Lernplan).
  - `WEB --route /lernplan --role checkbox --tap Abhaken` → "Im Plan" "diese Woche noch 1 Kapitel", "1 Std. 50 Min. geschafft",
    B180 "im Plan · 2 von 6", the row "Unterkapitel 3–5 · 1 Std. 50 Min." (no "· bis So 08.11."), "Abgehakt." "Rückgängig",
    `checkbox "Nicht mehr abgehakt" [checked]`. Twice → "Für heute geschafft", "diese Woche geschafft". With `--tap Rückgängig`
    after one (iPhone) → as before.
  - `node scripts/web-shot.mjs --route /lernplan --date 2026-11-21 --time 15:00 --viewport ipad --role checkbox --tap Abhaken
    --name <run>` → "Für heute geschafft", "Unterkapitel 3–4 · 1 Std. 15 Min." stays "überfällig", "Rest nach heute 35 Min.".
    `npx vitest run apps/mobile/src/screens/learning/todayModel.test.ts`.
  - `node scripts/web-shot.mjs --route /lernplan --date 2026-11-22 --time 15:00 --name <run>` → "So 22.11.", "Heute ist
    keine Lernzeit eingeplant.". `node scripts/web-shot.mjs --route / --date 2027-02-09
    --time 15:00 --viewport iphone --tap To-dos --tap "Buchungssätze aus Kapitel II wiederholen erledigt" --tap "Seiten und
    Einstellungen" --tap-exact Lernplan --name <run>` → "nichts eingeplant", "Heute steht im Lernplan nichts an.".
- `lp-start` (web) Ab heute planen · Schon gelernt. `U` = `--tap "Vergangene Wochen" --tap "1 Lineare Algebra" --role checkbox
  --tap-exact "Kapitel abhaken" --tap Fertig --tap "2 Eigenschaften" --role checkbox --tap-exact "Kapitel abhaken" --tap Fertig
  --tap "Seiten und Einstellungen" --tap-exact Lernplan --tap "B180 Jahresabschluss" --tap "Vergangene Wochen" --tap "I
  Gegenstand" --role checkbox --tap-exact "Kapitel abhaken" --tap Fertig --tap "40 % verstanden" --role checkbox --tap-exact
  "Kapitel abhaken" --role checkbox --tap-exact "Kapitel abhaken" --tap Fertig --tap "Seiten und Einstellungen" --tap-exact
  Lernplan`.
  - `WEB --route /lernplan/S100 --viewport iphone <U>` → "3 Kapitel überfällig" "1 Kapitel mehr je Woche bis So 06.12." "Ab heute
    planen" "Schon gelernt"; plus `--tap "Ab heute planen"` → "Im Plan" "diese Woche noch 1 Kapitel"; or `--tap "Schon gelernt"`
    → "Lernplan B180" "2 Kapitel überfällig" "0 von 6 Kapiteln verstanden".
- "Alles verstanden" (`lp-head`, `modul-head`) `WEB --route /lernplan/S100 --viewport iphone --tap Kapitelliste --tap "Kapitel
  bearbeiten" --type x --tap Sichern --tap Sichern --tap "Seiten und Einstellungen" --tap-exact Lernplan --tap "B180
  Jahresabschluss" --tap Kapitelliste --tap "Kapitel bearbeiten" --type x --tap Sichern --tap Sichern --tap "Seiten und
  Einstellungen" --tap-exact Lernplan` → "Alles verstanden" (the first five steps: "Lernplan S100" "Alles verstanden" "1 von 1
  Kapitel verstanden").
- `lp-chapter-sheet` (web; Mac for the sheet) `apps/mobile/src/screens/learning/ChapterSheet.tsx#ChapterSheet`
  - `WEB --route /lernplan --viewport ipad --tap "IV Bilanz"` (iPhone: `--tap "Noch diese Woche"` first) → `dialog` "IV Bilanz:
    Darstellung der Vermögenslage", "Ganzes Kapitel verstanden", `checkbox "Kapitel abhaken"`, "Fällig bis So 06.12. Zeit 45
    Min."; plus `--role checkbox --tap "Kapitel abhaken"` → `[checked]`, "1 Kapitel · 1 Std. 15 Min.", B180 "2 von 6".
- `lp-settings` (web; Mac for the native menus) `apps/mobile/src/screens/learning/PlanSettingsSheet.tsx#PlanSettingsSheet`
  - `WEB --route /lernplan --tap "Einstellungen des Lernplans"` → `dialog` "Lernplan", tabs "60 %" `"70 %" [selected]` "80 %",
    "B180 bis So 03.01. · S100 bis So 03.01.", `switch "Vor der Vorlesung lernen …" [checked]`, "Plan beginnt mit
    Semesterbeginn", "Montag 2 Std." … "Sonntag keine". `--viewport iphone … --tap "80 %"` → "B180 bis So 10.01. · S100 bis So
    17.01."; `--tap "Plan beginnt" --tap "ab dieser Woche"` → `button "Plan beginnt ab dieser Woche"`; `--tap "Montag 2 Std."
    --tap-exact "3 Std." --tap Fertig` → Heute "3 Std.".
- `lp-empty` (web, `--demo done`: the normal demo always has Ohne Lernplan modules) "Für deine Module dieses Semesters gibt es noch
  keine Kapitellisten." `apps/mobile/src/screens/learning/PlanList.tsx#PlanList`
  - `node scripts/web-shot.mjs --demo done --date 2026-11-16 --time 15:00 --viewport iphone --route /lernplan --expect "Für deine
    Module dieses Semesters gibt es noch keine Kapitellisten." --name <run>` → exit 0: the finished student has no module this
    semester (every one passed), so no plan and no "Ohne Lernplan"; without `--demo done` exit 1.

Stunden je Woche (`apps/mobile/src/screens/learning/PlanWeeksScreen.tsx#PlanWeeksScreen`, `apps/mobile/src/screens/learning/PlanChart.tsx#PlanChart`):

- `wochen-chart`, `wochen-rows` (web; Mac for the look)
  - `WEB --route /lernplan/wochen` → gutter "2" "4" "6 Std.", "Pause", "Prüfungsvorbereitung", "jetzt" (iPad "diese Woche"), "Dez"
    "Jan" "Feb", chips "B180" "S100", legend "verstanden" "offen" "nachholen" "Prüfung"; "Diese Woche · KW 47 · 16.–22.11.", "1
    Std. 45 Min. geplant · 15 Min. verstanden · 2 Std. 30 Min. nachholen"; II "überfällig · 3 Std. 5 Min. · 40 % verstanden".
  - `--viewport ipad --role checkbox --tap "Kapitel abhaken"` → "nachholen" gone, gutter "1" "2 Std.", II `[checked]`.
- `wochen-pick` (web: the chart's middle only; other columns and dragging by hand) `WEB --route /lernplan/wochen --role slider
  --tap "Stunden je Woche"` → "KW 53 · 28.12. – 03.01." "30 Min. geplant", "VI Jahresabschlussanalyse", "8 Integralrechnung".
- `wochen-time` (web; Mac for the menu) `apps/mobile/src/screens/learning/WeekTimeMenu.tsx#WeekTimeMenu`
  - `WEB --route /lernplan/wochen --tap "⇅"` → options "volle Zeit" [selected], "¾ Zeit", "halbe Zeit", "¼ Zeit", "keine Zeit";
    plus `--tap "halbe Zeit"` → "halbe Zeit", "1 Std. geplant", gutter "4 Std.".
- `wochen-empty` (web) `node scripts/web-shot.mjs --route /lernplan/wochen --date 2027-02-09 --time 15:00 --name <run>` → "Bis zu
  den Prüfungen ist nichts mehr geplant.".

Module plan (`apps/mobile/src/screens/learning/ModulePlanScreen.tsx#ModulePlanScreen`, `apps/mobile/src/screens/learning/modulePlanModel.ts#planSections`):

- `modul-head`, `modul-chart`, `modul-weeks`, `modul-cards`, `modul-source` (web; Mac for the chart)
  - `WEB --route /lernplan/S100` → "Lernplan S100", "Im Plan", "diese Woche geschafft", "2 von 8 Kapiteln verstanden", "Alles
    verstanden bis So 03.01. · Prüfung Mo 08.02.", "1 Std. 15 Min. geplant · 15 Min. verstanden · Kapitel 2", "Vergangene Wochen"
    "alles verstanden · 5 Wochen", "DIESE WOCHE · 16.–22.11.", KW 48 … KW 53 (no KW 52), "Karteikarten" "3 Karten für heute · 3 fällig",
    "Zeit je Kapitel" "nach Seiten", "Kapitel laut Folien 00 Road Map, S. 2 …". `--role slider --tap "Stunden je Woche"` → "KW
    53 · 28.12. – 03.01." "30 Min. geplant · Kapitel 8".
  - `/lernplan/B180` → "1 Kapitel überfällig", "1 von 6", "Prüfung Sa 30.01.", "KW 45 · 02.–08.11. · VORBEI", "10 Karten für
    heute · 10 neu".
  - `/lernplan/S100 --tap "Vergangene Wochen"` → "KW 45 · 02.–08.11. · VORBEI" "1 Lineare Algebra". `--viewport iphone --role
    checkbox --tap "Kapitel abhaken"` → "diese Woche noch 1 Kapitel", "1 von 8".
  - `--tap "Zeit je Kapitel" --tap Altklausuren` → "nach 11 Altklausuren", "1 Kapitel Vorsprung". `--viewport iphone --tap "⇅"
    --tap "halbe Zeit"` → "45 Min. geplant", the week's head "halbe Zeit" "⇅".
  - `WEB --route /lernplan/B180 --tap "10 Karten für heute"` → "Jahresabschluss – Buchführung", "10 KARTEN FÜR HEUTE". `WEB --route
    /karteikarten/demo-deck-s100 --viewport iphone --tap-exact Stapel --tap Pausieren --tap "Seiten und Einstellungen" --tap-exact
    Lernplan --tap "S100 Mathe"` → no "Karteikarten" row.
- `modul-sheet` (web; Mac for the sheet) `WEB --route /lernplan/B180 --tap "40 % verstanden"` → `dialog` "II Finanzbuchhaltung",
  five `checkbox "Unterkapitel abhaken"` (first two `[checked]`), "Fällig bis So 08.11. Zeit 3 Std. 5 Min."; `WEB --route
  /lernplan/S100 --tap "Vergangene Wochen" --tap "1 Lineare Algebra"` → "… Vorlesung Do 22.10.".
- `modul-menu` (web; Mac for the action sheet)
  - `WEB --route /lernplan/S100 --tap Kapitelliste` → "Kapitel bearbeiten", "Abbrechen"; plus `--tap "Kapitel bearbeiten"` →
    "Kapitel S100" "Sichern".
  - `WEB --route /lernplan/S100 --viewport iphone --tap Kapitelliste --tap "Kapitel bearbeiten" --tap Sichern --tap Kapitelliste` →
    "Zur zentralen Liste wechseln", "Eigene Liste löschen"; `--tap "Zur zentralen Liste wechseln"` → "Die zentrale
    Kapitelliste gilt."; again `--tap Kapitelliste --tap "Zurück zu meiner Liste"` → "Deine Kapitelliste gilt wieder.".
  - After `kap-create` (E210): `--tap Kapitelliste --tap "Eigene Liste löschen"` → "Für dieses Modul gibt es in diesem Semester
    keine Kapitelliste.", "Eigene Kapitelliste gelöscht." "Rückgängig"; `--tap Rückgängig` → "Im Plan" "0 von 2 Kapiteln".
- `modul-empty` (web) `WEB --route /lernplan/E210` → "Für dieses Modul gibt es in diesem Semester keine Kapitelliste.",
  "Lernplan anlegen"; plus `--tap "Lernplan anlegen"` → "Kapitel E210".
- `modul-switch` (web, `--demo edge`: the normal demo has no own list made before a central one) `apps/mobile/src/screens/learning/ModulePlanScreen.tsx#ModulePlanScreen`,
  `apps/mobile/src/services/planView.ts#PlanModule.askSwitch`
  - `node scripts/web-shot.mjs --demo edge --date 2026-11-16 --time 14:00 --viewport iphone --route /lernplan/E210 --expect "Für E210 gibt es jetzt eine
    zentrale Kapitelliste." --expect "0 von 2 Kapiteln verstanden" --name <run>` → exit 0: the card "Zentrale Kapitelliste" with
    "Wechseln" and "Bei meiner bleiben" over the own list ("1 Unsicherheit und Erwartungsnutzen", "Eigene Kapitelliste"); without
    `--demo edge` exit 1 (`modul-empty`). Plus `--tap "Bei meiner bleiben" --expect-not "Zentrale Kapitelliste" --expect "Eigene
    Kapitelliste"` → exit 0 (asked once). `--tap Wechseln` → `modul-flags`.
- `modul-flags` (web; "Folien fehlen noch" and "Zwischentest" `--demo edge`: no chapter of the normal demo has them; "geschätzt"
  the normal demo) `apps/mobile/src/screens/learning/modulePlanModel.ts#chapterMeta`
  - `node scripts/web-shot.mjs --demo edge --date 2026-11-16 --time 14:00 --viewport iphone --route /lernplan/E210 --tap Wechseln --expect "0 von 4 Kapiteln
    verstanden" --expect "1 Std. 10 Min. · Zwischentest Do 26.11." --expect "55 Min. · Folien fehlen noch" --name <run>` → exit
    0: the central list ("2 Spieltheorie: Nash-Gleichgewicht" this week, "4 Externe Effekte und öffentliche Güter" in KW 52);
    without `--demo edge` exit 1.
  - "geschätzt" (the normal demo): planned before the lecture, a chapter whose lecture date is only estimated says so. `node
    scripts/web-shot.mjs --date 2026-11-16 --time 14:00 --viewport iphone --route /lernplan --tap "Einstellungen des Lernplans"
    --role switch --tap "Vor der Vorlesung" --tap Fertig --tap "S100 Mathe" --expect "3 Optimierung von univariaten Funktionen 1
    Std. 15 Min. · geschätzt" --expect "4 Multivariate Funktionen 1 Std. · geschätzt" --name <run>` → exit 0 (KW 51 and KW 53);
    without the `Vor der Vorlesung` switch exit 1.

Chapter-list sheet (`apps/mobile/src/screens/learning/ChapterListSheet.tsx#ChapterListSheet`, `apps/mobile/src/screens/learning/chapterListModel.ts#sheetStart`):

- `kap-suggest` `WEB --route "/kapitel?code=B290"` → "Kapitel B290", "Anlegen", "Vorschlag aus den ILIAS-Sitzungen", six lines
  ("Industry Analysis …"), "6 Kapitel · etwa 5 Std.", no "Andere".
- `kap-other` `node scripts/web-shot.mjs --route "/kapitel?code=S100" --date 2027-11-15 --time 15:00 --viewport iphone --tap
  Andere --name <run>` → before: "Liste aus WS 2026/27", "1 Lineare Algebra · 118 S.", "8 Kapitel · etwa 13 Std."; after:
  "Vorschlag aus den ILIAS-Sitzungen", "6 Kapitel · etwa 5 Std.".
- `kap-edit` `WEB --route "/kapitel?code=S100" --tap Sichern` → onto Heute, "Kapitel gesichert." "Rückgängig". `WEB --route
  /lernplan/S100 --viewport iphone --tap Kapitelliste --tap "Kapitel bearbeiten" --type x --tap Sichern --tap Sichern --tap
  Rückgängig` → "Im Plan" "2 von 8 Kapiteln verstanden".
- `kap-summary` `WEB --route "/kapitel?code=E210" --type x` → "1 Kapitel · etwa 45 Min.". `T=$(for i in $(seq 41); do echo K$i;
  done); WEB --route "/kapitel?code=E210" --viewport iphone --type "$T"` → "Höchstens 40 Kapitel", "41 Kapitel · etwa 31 Std.",
  `button "Anlegen" [disabled]`.
- `kap-create` `WEB --route "/kapitel?code=E210" --type $'1 Einführung · 28 S.\n  1.1 Grundbegriffe\n2 Märkte · 90 Min.' --tap
  Anlegen` → "Lernplan angelegt." "Rückgängig"; plus `--tap "Seiten und Einstellungen" --tap-exact Lernplan --tap "E210 Mikro
  II"` → "Lernplan E210", "0 von 2 Kapiteln verstanden", "Prüfung ca. Fr 29.01.", "1 Einführung" "55 Min.", "2 Märkte" "1 Std. 30
  Min.", "Plan beginnt" "ab Mo 16.11.", "Eigene Kapitelliste"; then `--tap "Plan beginnt" --tap "mit den Vorlesungen"` → "1
  Kapitel überfällig". `--tap Anlegen --tap Rückgängig --tap "Seiten und Einstellungen" --tap-exact Lernplan` → E210 still
  "Kapitel eintippen".
- `kap-drop-ticked` `WEB --route "/kapitel?code=S100" --viewport iphone --type x --tap Sichern` → `alertdialog "1 abgehaktes
  Kapitel fällt weg."`; plus `--tap Abbrechen` → the sheet "1 Kapitel · etwa 45 Min."; or `--tap Sichern --tap "Seiten und
  Einstellungen" --tap-exact Lernplan` → S100 "fertig · 1 von 1 Kapitel verstanden".

Karteikarten (`apps/mobile/src/screens/learning/DecksScreen.tsx#DecksScreen`, `apps/mobile/src/screens/learning/DeckList.tsx#DeckList`):

- `kk-head`, `kk-decks`, `kk-stats`, `stats-pick` (web; Mac for the charts) `apps/mobile/src/screens/learning/CardStats.tsx#CardStats`
  - `WEB --route /karteikarten` → "Lernen · 13 Karten", "10 neu · 3 fällig · etwa 4 Min.", "Gelerntes abfragen", "7 Karten gelernt", "Prüft, ob du
    sie noch weißt. Vergessene kommen zurück zu Lernen.";
    "S100" "Mathematische Methoden – Grundlagen" "3 Karten für heute · 3 fällig"; "B180" "Jahresabschluss – Buchführung" "10
    Karten für heute · 10 neu"; ALLE STAPEL "behalten" "81 %" "Ziel 90 %", "morgen fällig" "1" "7 Tage: 4", "neu 12" "jung 7"
    "gelernt 7", "Fällig" "7 Tage: 7 Karten" (iPad "14 Tage"), "Gelernt" "23 Wochen: 60 Karten an 22 Tagen" (iPad "26 Wochen").
  - `--role slider --tap Fällig` → "Do 19.11.: 1 Karte" (iPad "Mo 23.11.: 0 Karten"); `--role slider --tap Gelernt` →
    "03.09.2026: nichts gelernt" (iPad "20.08.2026"). The same on a deck (`--route /karteikarten/demo-deck-s100 --role slider
    --tap Fällig`). `node scripts/web-shot.mjs --date 2026-11-16 --time 03:00 --route /karteikarten --name <run>` → iPad Fällig's
    second tick "22.11." (the day before, as before 04:00); card `kds1012`'s sheet at 03:00 reads "heute fällig", ratings at
    "03:14" and "03:03"; `kds1002`'s "gelernt, kommt beim Abfragen".
- `kk-learn-all`, `kk-done` (web) `apps/mobile/src/screens/learning/cardStatsModel.ts#todayLine`
  - `WEB --route /karteikarten --tap "Lernen · 13"` → "0 / 13", "Antwort zeigen"; plus `--tap "Antwort zeigen" --tap Nochmal` →
    still "0 / 13" (progress counts cards, not answers).
  - `L=(); for i in $(seq 13); do L+=(--tap "Antwort zeigen" --tap "Einfach,"); done; WEB --route /karteikarten --viewport
    iphone --tap "Lernen · 13" "${L[@]}" --tap Schließen` → "Für heute fertig · morgen 1 Karte", "8 Karten gelernt", S100
    "fertig für heute · 8 von 14 gelernt", B180 "fertig für heute", no Lernen; then `--tap Buchführung` → "FÜR HEUTE FERTIG" "12 Karten", Üben but no Lernen, Statistik "heute 10 100 %
    gewusst"; or `--tap "Seiten und
    Einstellungen" --tap-exact Lernplan` → no Karteikarten row.
- `kk-goal` (web) `packages/core/src/learning/session.ts#goalCheckpoint`, `apps/mobile/src/screens/learning/LearningSessionScreen.tsx#LearningSessionScreen`
  - `L=(); for i in $(seq 10); do L+=(--tap "Antwort zeigen" --tap "Einfach,"); done; WEB --route /karteikarten --tap
    Lernoptionen --tap Tagesziel --tap-exact "10 Karten" --tap Fertig --tap "Lernen · 13" "${L[@]}"` → "10 / 13", "Tagesziel
    erreicht.", "Heute 10 Karten gelernt. Noch 3 Karten für heute; was offen bleibt, wartet bis morgen.", buttons "Weiter lernen"
    and "Für heute beenden" of one width (iPad: 320 pt, centred); plus `--tap "Weiter lernen"` → "10 / 13" and an S100 card.
- `kk-check` (web) `packages/core/src/learning/check.ts#checkRound`, `apps/mobile/src/services/learningCheck.ts#checkEngine`
  - `L=(); for i in $(seq 6); do L+=(--tap "Antwort zeigen" --tap Gewusst); done; WEB --route /karteikarten --viewport iphone
    --tap "Gelerntes abfragen" --tap "Antwort zeigen" --tap Vergessen "${L[@]}"` → first "Abfragen · 0 / 7", buttons "Vergessen"
    "Gewusst" only; at the end "Abfrage fertig.", "7 Karten abgefragt · 1 vergessen, wieder bei Lernen"; plus `--tap Schließen` → "6 Karten
    gelernt · heute alle abgefragt", no "Gelerntes abfragen" and no "Prüft", S100 "4 Karten für heute · 1 lernen · 3 fällig".
  - Rating buttons: `WEB --route /karteikarten/demo-deck-s100 --viewport iphone --tap Lernen --tap "Antwort zeigen" --tap-exact
    Gut --tap "Antwort zeigen"` → `button "Gut, dann gelernt"` ("gelernt" under it); a card not learnt after the rating says at
    most "7 Tage".
  - Logic: `npx vitest run packages/core/src/learning/stage.test.ts packages/core/src/learning/check.test.ts
    apps/mobile/src/services/learningCheck.test.ts`.
  - Fit: the same steps with `node scripts/web-shot.mjs --fit --viewport iphone,ipad` → exit 0, "0 failures" in `fit.txt`.
  - Logic: `npx vitest run packages/core/src/learning/session.test.ts apps/mobile/src/services/learningSession.test.ts`.
- `kk-options`, `kk-steps`, `deck-more-new` (web; Mac for the menus) `apps/mobile/src/screens/learning/LearningOptionsSheet.tsx#LearningOptionsSheet`
  - `WEB --route /karteikarten --tap Lernoptionen` → "Neue Karten je Modul 20" … "Wiederholungen insgesamt 200", "Tagesziel 50
    Karten", `textbox "Lernschritte (neue Karten)":` with `text: 1m 10m`, `textbox "Schritte nach „Nochmal“":` with `text:
    10m`, `switch "Geschwister zurückstellen …" [checked]`, "Gewünschte Behaltensrate 90 %", "Schwierig ab 8×
    vergessen", "Neuer Tag beginnt um 4 Uhr"; plus `--tap "Neue Karten je Modul"` → `"20" [selected]`.
  - `WEB --route /karteikarten --viewport iphone --tap Lernoptionen --tap "Neue Karten je Modul" --tap-exact 5 --tap Fertig --tap
    Buchführung` → "5 KARTEN FÜR HEUTE", "12 Karten · 5 neue warten", `button "Noch 10 neue"`; plus `--tap "Noch 10 neue"` →
    "10 KARTEN FÜR HEUTE".
  - `WEB --route /karteikarten --tap Lernoptionen --field "Lernschritte (neue Karten)" --type 30m --tap Fertig --tap
    Lernoptionen` → `textbox "Lernschritte (neue Karten)":` with `text: 30m`; with `--field "Schritte nach „Nochmal“" --type
    30m` too → `textbox "Schritte nach „Nochmal“":` with `text: 30m` as well; `--tap "Standard
    wiederherstellen"` instead of the last two taps → `text: 1m 10m` and `text: 10m` again. `--viewport iphone … --type abc --tap-exact "Pro Tag"` →
    "Schreib die Schritte so: 1m 10m 1h 1d (höchstens zehn).".
- `kk-add`, `kk-empty` (web; Mac for the action sheet) `apps/mobile/src/screens/learning/DeckList.tsx#NewDeckSheet`,
  `apps/mobile/src/screens/learning/DecksEmpty.tsx#DecksEmpty`
  - `WEB --route /karteikarten --tap "Stapel hinzufügen"` → "Neuer Stapel", "Aus Obsidian übernehmen"; `--tap "Neuer Stapel"` →
    `radio "ohne" [checked]`, `button "Stapel anlegen" [disabled]`; plus `--type "Mikro Test" --tap-exact E210 --tap "Stapel
    anlegen"` → "Mikro Test" "E210 Mikro II" "NOCH KEINE KARTEN".
  - `E` = `--tap "Mathematische Methoden" --tap-exact Stapel --tap Löschen --tap Löschen --tap Buchführung --tap-exact Stapel
    --tap Löschen --tap Löschen`; `WEB --route /karteikarten --viewport iphone <E>` → rows "B180 Jahresabschluss" … "S220 Quant.
    Methoden" "Stapel anlegen", "Anderer Stapel", "Aus Anki, Quizlet oder Text", "Aus Obsidian übernehmen", no Lernoptionen or
    +; plus `--tap "Mikro II"` → "Karteikarten E210" "NOCH KEINE KARTEN" (`npx vitest run
    apps/mobile/src/screens/model/moduleNames.test.ts`); then `--tap Zurück` → the module rows again, no deck; with a card
    first (`--tap "Neue Karte" --tap Lückentext --type "Die {{c1::Bilanz}} zeigt das Vermögen." --tap "Karte sichern" --tap
    Abbrechen --tap Zurück`) → "E210 Microeconomics II" "1 Karte für heute · 1 neu" (`npx vitest run
    apps/mobile/src/services/cardActions.test.ts`).
  - `WEB --route /karteikarten --viewport iphone --tap "Mathematische Methoden" --tap-exact Stapel --tap Pausieren --tap "Seiten
    und Einstellungen" --tap-exact Karteikarten` → "Lernen · 10 Karten", S100 "pausiert · 14 Karten".

A deck an AI assistant sent (`apps/mobile/src/screens/learning/SentDeckSheet.tsx#SentDeckSheet`,
`apps/mobile/src/screens/learning/sentDeckText.ts#sentDeckMeta`, `apps/mobile/src/services/sentDecks.ts#takeSentDeck`,
`apps/mobile/src/services/connector/decks.ts#checkDecks`; web against the stand-in connector, `--connector deck*`; the real
server and expo-crypto's native AES: device, not verified). Every page load is a new install, so each run links first:
`DK` = `node scripts/web-shot.mjs --date 2026-11-16 --time 10:00 --route /einstellungen/ki --tap "Assistenten verbinden" --tap-exact Claude --tap
"Zustimmen und verbinden"`, `TO` = `--tap "Seiten und Einstellungen" --tap-exact Karteikarten`.

From consent 4 (every link the harness makes) a sent deck comes in on its own
(`apps/mobile/src/services/connector/deckArrivals.ts#arriveDecks`, `apps/mobile/src/screens/learning/DeckArrivalsLine.tsx#DeckArrivalsLine`,
`apps/mobile/src/screens/learning/deckArrivalLine.ts#deckArrivalLine`):

- `kk-arrive` (web) `DK --connector deck --tap Fertig TO` → `text: "Von deinem Assistenten (claude.ai): neuer Stapel „Optimierung
  unter Nebenbedingungen“ · 8 Karten"`, `button "Rückgängig"`, `button "OK"`, then `button "Lernen · 23 Karten"` and `button
  "S100 Optimierung unter Nebenbedingungen 7 Karten für heute · 7 neu"` in the list; no "Kartenstapel" row. iPad: the line with
  its buttons on one row; iPhone: the buttons under it.
  - plus `--tap Rückgängig` → "Stapel entfernt.", "Lernen · 13 Karten", no Optimierung deck.
  - `DK --connector deck-broken --tap Fertig TO` → `text: Ein Stapel deines Assistenten ließ sich nicht öffnen.`, `button "OK"`
    alone, "Lernen · 13 Karten".
- `kk-arrive-fit` (web; Mac for SF Pro) `node scripts/web-shot.mjs --fit --demo <normal|worst> --viewport
  iphone,ipad-narrow,ipad-portrait,ipad --route /einstellungen/ki --connector deck --tap "Assistenten verbinden" --tap-exact Claude --tap "Zustimmen
  und verbinden" --tap Fertig --tap "Seiten und Einstellungen" --tap-exact Karteikarten` → exit 1 as `lp-assistant-fit` (the
  baseline keys no connector state); what counts: `grep -cE "Von deinem Assistenten|Rückgängig|neuer Stapel|Nebenbedingungen“|ließ
  sich nicht" artifacts/web/<name>/fit.txt` → 0.
- `kk-arrive-flows` (unit): comes in on its own after any listing as a new deck with its own module, deleted on the server, no
  row; Rückgängig removes it, OK keeps it; from a new connection only once confirmed; one that doesn't open adds nothing and is
  deleted; once, also after a restart: `npx vitest run apps/mobile/src/state/appStore.deckArrivals.test.ts
  apps/mobile/src/screens/learning/deckArrivalLine.test.ts apps/mobile/src/screens/settings/consentText.test.ts`.

Below consent 4 the deck waits for Übernehmen. The harness links at the build's consent (`CONSENT_VERSION`), so the web recipes
below show that path only on a build whose consent is below 4; on any later build `kk-sent-flows` (unit, at consent 3 through
`atConsent`) proves it.

- `kk-sent-row` (web) `apps/mobile/src/screens/learning/DecksScreen.tsx#DecksScreen`
  - `DK --connector deck --tap Fertig TO` → `text: Von deinem Assistenten`, `button "S100 Optimierung unter Nebenbedingungen von
    claude.ai · 8 Karten"` above `button "Lernen · 13 Karten"`, both viewports.
  - `DK --connector deck-broken --tap Fertig TO` → `button "Kartenstapel ließ sich nicht öffnen · von claude.ai"`; plus `--tap
    Kartenstapel` → "Dieser Stapel ließ sich nicht öffnen.", "von claude.ai · gesendet heute 08:00 · wartet bis Mo 30.11.",
    `button "Verwerfen"` and no Übernehmen.
- `kk-sent-sheet` (web; Mac for the look)
  - `DK --connector deck --tap Fertig TO --tap Optimierung` → "Kartenstapel", "Vorschau Optimierung unter Nebenbedingungen",
    `link "S100 Mathe, Modulseite öffnen"`, "von claude.ai · gesendet heute 08:00 · wartet bis Mo 30.11.", "Übernehmen
    legt einen neuen Stapel mit 8 Karten an.", "Zeile 14: an die Antwort darüber angehängt", "Die ersten 5" with five
    cards ("… beidseitig · …", "… Lückentext"), `button "Übernehmen"`, `button "Verwerfen"`.
  - plus `--tap-exact Übernehmen` → the toast "Übernommen: 8 Karten." in `.after.txt`, no "Von deinem Assistenten", `button "S100
    Optimierung unter Nebenbedingungen 7 Karten für heute · 7 neu"` after B180, "Lernen · 23 Karten".
  - plus `--tap-exact Verwerfen` → `alertdialog "Stapel verwerfen?"` "Er wird sofort gelöscht und kommt nicht in die App.";
    `--tap-exact Verwerfen` again → "Verworfen.", no "Von deinem Assistenten", the two demo decks only.
- `kk-sent-new` (web)
  - `DK --connector deck-new --shot alert` → `alertdialog "Neue Verbindung: chatgpt.com"`; plus `--tap-exact Ja --tap Fertig TO` →
    the row "… von chatgpt.com · 8 Karten"; with `--tap "Nein, trennen"` instead → no "Von deinem Assistenten".
- `kk-sent-flows` (unit): taking writes deck and notes with ids never used and the deck's own module only; a kill while the
  notes are written keeps none and a kill at the done mark imports nothing, so the deck is offered once again; a deck is never
  imported twice: not by two Übernehmen at once, not after a listing heard while it writes and a failed delete and a restart,
  not while its delete waits (after a restart too), not by a listing the server sent before the delete, not by one or two it sent
  before the deck came that arrive after a failed delete (a done id goes only on a listing asked for after it was done,
  `apps/mobile/src/services/connector/common.ts#heard`), not when the app dies at a second done-mark write after the listing's; a failed Übernehmen offers the deck again and the retry makes one deck; Verwerfen offline keeps
  it away while a listing still names it (after a restart too) and when two listings from before the deck came arrive after
  it; a deck whose body the server answers but the app can't read is
  shown as one that didn't open; Trennen of its sender drops it and of another keeps it; Karteikarten asks the server only
  after 5 minutes; the deck opens through expo-crypto's JavaScript and fflate: `npx vitest run
  apps/mobile/src/state/appStore.sentDecks.test.ts apps/mobile/src/state/appStore.sentDecksOnce.test.ts
  apps/mobile/src/native/sealing.test.ts apps/mobile/src/screens/learning/sentDeckText.test.ts`.

A Lernplan change an AI assistant sent (`apps/mobile/src/screens/learning/AssistantChangesLine.tsx#AssistantChangesLine`,
`apps/mobile/src/screens/learning/assistantLine.ts#assistantLine`, `apps/mobile/src/services/connector/planChanges.ts#applyPlanChanges`,
`apps/mobile/src/services/assistantChanges.ts#applyPlanChange`; web against the stand-in connector, `--connector plan*`,
`apps/mobile/src/native/webConnectorPlan.ts#webPlanInbox`; the real server and expo-crypto's native AES: device, not verified).
Each run links first: `DK` as above, `LP` = `--tap Fertig --tap "Seiten und Einstellungen" --tap-exact Lernplan`. The same line on
Heute: Heute › `heute-assistant`.

- `lp-assistant-line` (web; Mac for the SF Symbol)
  - `DK --connector plan LP` → `.after.aria.txt` first under the title "Von deinem Assistenten (claude.ai): 3 Kapitel abgehakt ·
    Alles verstanden nach 60 %", `button "Rückgängig"`, `button "OK"`, then "2 Kapitel überfällig" and `button "S100 Mathe voraus
    · 5 von 8 Kapiteln verstanden · Prüfung Mo 08.02."` (chapters 3–5 ticked, 60 % pulls the target forward). iPhone: the
    buttons under the sentence; iPad: beside it, at the right.
  - plus `--shot line --tap Rückgängig` → `.after` "Rückgängig gemacht.", no "Von deinem Assistenten", the page as `WEB --route
    /lernplan` has it: "1 Kapitel überfällig", "S100 Mathe im Plan · 2 von 8 Kapiteln verstanden · Prüfung Mo 08.02.".
  - plus `--shot line --tap-exact OK` → no line, S100 still "voraus · 5 von 8".
- `lp-assistant-new` (web)
  - `DK --connector plan-new --shot alert` → `alertdialog "Neue Verbindung: chatgpt.com"`; plus `--tap-exact Ja LP` → "Von
    deinem Assistenten (chatgpt.com): 3 Kapitel abgehakt · Alles verstanden nach 60 %"; with `--tap "Nein, trennen"` instead →
    no line, "S100 Mathe im Plan · 2 von 8 …".
- `lp-assistant-broken`, `lp-assistant-missing` (web)
  - `DK --connector plan-broken LP` → "Eine Änderung deines Assistenten ließ sich nicht öffnen.", `button "OK"` and no
    Rückgängig, "S100 Mathe im Plan · 2 von 8 …".
  - `DK --connector plan-missing LP` → "Von deinem Assistenten (claude.ai): 1 Kapitel abgehakt · 1 Kapitel nicht mehr in deiner
    Liste", "S100 Mathe voraus · 3 von 8 …".
- `lp-assistant-fit` (web; Mac for SF Pro) `node scripts/web-shot.mjs --fit --demo <normal|worst> --viewport
  iphone,ipad-narrow,ipad-portrait,ipad --route /einstellungen/ki --connector plan --tap "Assistenten verbinden" --tap-exact Claude --tap
  "Zustimmen und verbinden" --tap Fertig --tap "Seiten und Einstellungen" --tap-exact Lernplan` → exit 1, since the baseline keys screens without a connector state and so lists none of a linked run's
  findings (the tooling stays so); what counts: `grep -cE "Von deinem Assistenten|Rückgängig|verstanden nach|ließ sich nicht|selbst
  geändert|nicht mehr in deiner Liste" artifacts/web/<name>/fit.txt` → 0, no fit failure names the line's strings. The page's
  other findings are the plain page's (`WEB --fit … --route /lernplan`).
- `lp-assistant-flows` (unit): applied on its own after any listing, only from a confirmed connection (also when a server lists
  another), in the order sent, fetched once and deleted; a pass stops at a change it can't fetch, so none newer applies before
  it; what the student decided after a change was sent stays (each key of theirs; a sub-chapter untick whose chapter they set
  since takes the sub-chapter alone; the share by its own time, not another setting's), also with the student's edit between two changes, a tick
  moved by `moveOldTicks` or carried by a list switch; a change from a connection confirmed late never overwrites what was
  written after it and leaves an item whole when anything it decides is newer; only the student's is said to be theirs; an undo
  outranks an older change still waiting (`apps/mobile/src/services/planOutcome.ts#planOutcome`); all of it against a
  time-ordered model, hand-written scenarios and seeded random ones (`PLAN_MODEL_SEEDS=300` for more,
  `apps/mobile/src/state/testing/planModel.ts#change`); it isn't learnt today; Rückgängig sets back only what the line showed
  and still holds the assistant's value, and says when nothing was left, OK keeps the
  change, both outlive Trennen; Trennen while it is fetched applies nothing, while its upload waits for the server's minute
  sends nothing; a change that doesn't open is done and said, a chapter the list lacks counted; offline it waits; a kill
  in its transaction (at a tick, the record, the commit) keeps all or nothing and applies it once after, one right after the
  commit keeps its done mark; it stays done through a
  listing heard while it is applied, a failed `DELETE` and a restart, through two listings from before it came
  (`apps/mobile/src/services/connector/common.ts#keptDone`) and after Rückgängig; below consent 3 the snapshot is the same JSON
  as before plan changes and nothing applies; at consent 3 the upload climbs down the size ladder rather than failing, and an
  applied change goes up at once, inside the server's minute when that minute is over in the foreground
  (`apps/mobile/src/services/connector/send.ts#sendWhenSpaced`); the chapter sheet ticks by the same rules
  (`apps/mobile/src/services/planActions.ts#setUnderstood`): `npx vitest run apps/mobile/src/state/appStore.planChanges.test.ts
  apps/mobile/src/state/appStore.planChangesOnce.test.ts apps/mobile/src/state/appStore.planChangesOrigin.test.ts
  apps/mobile/src/state/appStore.planUpload.test.ts
  apps/mobile/src/state/appStore.plan.test.ts apps/mobile/src/services/planOutcome.test.ts
  apps/mobile/src/state/appStore.planChangesModel.test.ts apps/mobile/src/state/appStore.planChangesModelTicks.test.ts
  apps/mobile/src/screens/learning/assistantLine.test.ts apps/mobile/src/services/connector/contactPlan.test.ts`.

Deck (`apps/mobile/src/screens/learning/DeckScreen.tsx#DeckScreen`, `apps/mobile/src/screens/learning/deckMenus.ts#openDeckMenu`):

- `deck-head`, `deck-actions`, `deck-stats`, `deck-cards` (web; Mac for the look)
  - `WEB --route /karteikarten/demo-deck-s100` → `heading "Mathematische Methoden – Grundlagen"`, "Neue Karte", "Stapel",
    `link "S100 Mathe, Modulseite öffnen"`, "3 KARTEN FÜR HEUTE" with "14 Karten · 7 gelernt" on its line, "Lernen", "Gelerntes
    abfragen", "Üben", Statistik, chapters "Lineare Algebra", "Univariate Funktionen", "Optimierung" with 12 cards ("…
    Lückentext", "… beidseitig · …"). `/karteikarten/demo-deck-b180` → "12 Karten", Statistik "neu 12".
  - `--tap "S100 Mathe"` → the module page. `--tap-exact Lernen` → "0 / 3", "Notwendige Bedingung für ein inneres lokales
    Extremum".
  - Fit: `node scripts/web-shot.mjs --fit --route /karteikarten/demo-deck-s100 --viewport iphone,ipad-narrow --fit-widths 320-330
    --fit-scales 2,3.12` → no `overflow: 14 Karten · 7 gelernt` in `fit.txt`: where the counts don't fit beside the label they go
    under it (`apps/mobile/src/screens/learning/deckHead.ts#deckHead`, `apps/mobile/src/ui/capsHead.ts#capsHeadBeside`). The
    page's other findings are the heatmap's "Mo", "Mi", "Fr" (also on main). Unit: `npx vitest run
    apps/mobile/src/screens/learning/deckHead.test.ts` (320 pt at 2× under the label, 393 pt at 1× beside it).
- `deck-practice` `--tap Üben` → `dialog "Üben, ohne den Lernplan der Karten zu ändern"` "Alle Karten", "Schon einmal vergessen",
  the three chapters; `--tap "Alle Karten"` → "Üben · 0 / 14"; `"Schon einmal vergessen"` → "Üben · 0 / 2"; `--tap-exact
  Optimierung` → "Üben · 0 / 5".
- `deck-menu` `--tap-exact Stapel` → "Neue Karte", "Importieren", "Umbenennen", "Modul", "Pausieren", "Löschen". iPhone: `--tap
  Umbenennen --type "Mathe neu" --tap Sichern` → "Mathe neu"; `--tap-exact Modul --tap "ohne Modul"` → no "S100 Mathe" line
  (`--tap-exact B180` → "B180 Jahresabschluss"); `--tap Pausieren` → "PAUSIERT", "14 pausiert" (`Fortsetzen` back); `--tap
  Löschen` → `alertdialog "„Mathematische Methoden – Grundlagen“ löschen?"`, `--tap Löschen` again → "Lernen · 10 Karten".
- `deck-new`, `deck-gone` `--tap "Neue Karte"` → `"Frage · Antwort" [selected]`, `button "Karte sichern" [disabled]`. `WEB --route
  /karteikarten/nope` → "Diesen Stapel gibt es nicht mehr.".
- `deck-empty`, `karte-delete` (web; unit for the restore order) `apps/mobile/src/screens/learning/CardFormSheet.tsx#CardFormSheet`
  - `D=(); for c in "Welches Konto" Aktivkonto Passivkonto "Kauf von Waren" Bilanzgleichung Bestandteile "Die Bilanz zeigt"
    Imparitätsprinzip Abschreibung Eigenkapitalquote; do D+=(--tap "$c" --tap Löschen); done; WEB --route
    /karteikarten/demo-deck-b180 --viewport iphone "${D[@]}"` → "NOCH KEINE KARTEN", "Neue Karte", "Importieren", "Karte
    gelöscht." "Rückgängig".
  - `WEB --route /karteikarten/demo-deck-s100 --viewport iphone --tap "Rang einer Matrix" --tap Löschen` → "13 Karten",
    "gelernt 6"; plus `--tap Rückgängig` → as before, "gelernt 7" (its sheet keeps the four "· Gut" ratings). With `--tap-exact Stapel --tap Löschen --tap
    Löschen` before the Rückgängig → B180 alone. `npx vitest run apps/mobile/src/services/learningSession.test.ts`.
- `karte-edit` (web; "Markierung entfernen" web, `--demo edge`: the normal demo has no leech) `apps/mobile/src/screens/learning/CardProgress.tsx#CardProgress`
  - `WEB --route /karteikarten/demo-deck-s100 --tap "Rang einer Matrix"` → "Karte bearbeiten", LERNSTAND "gelernt, kommt beim
    Abfragen", "Fr 30.10., 14:01 · Gut", "Aussetzen", "Zurücksetzen", "Änderungen sichern".
  - `--viewport iphone --tap "Rang einer Matrix" --tap Aussetzen --tap Abbrechen` → "gelernt 7" → "gelernt 6" plus "1
    ausgesetzt", the forecast unchanged ("morgen fällig" "1", "7 Tage: 7 Karten": a learnt card comes only in a check), "ausgesetzt
    · Die größte Zahl …". `WEB --route "/karte?deck=demo-deck-s100&note=kds1002" --tap Aussetzen` → "ausgesetzt", "Fortsetzen"; `--tap
    Zurücksetzen` → `alertdialog "Lernstand zurücksetzen?"`; twice → "neu".
  - `--viewport iphone --tap "Rang einer Matrix" --type "Rang (Matrix)" --tap "Änderungen sichern"` → row "Rang (Matrix)",
    "Karte geändert.".
  - The leech (B180's "Imparitätsprinzip", forgotten eight times): `node scripts/web-shot.mjs --demo edge --date 2026-11-16 --time 14:00 --viewport iphone --route
    /karteikarten/demo-deck-b180 --tap Imparitätsprinzip --expect "8× vergessen · schwierig" --expect-aria 'button "Markierung
    entfernen"' --name <run>` → exit 0, the deck's head "12 Karten · 1 schwierig"; plus `--tap "Markierung entfernen"
    --expect-not "8× vergessen · schwierig" --expect-aria 'button "Aussetzen"'` → exit 0 ("8× vergessen" stays). Each without
    `--demo edge`: exit 1.
- `karte-new` `WEB --route "/karte?deck=demo-deck-s100" --tap Lückentext --type "Die {{c1::Bilanz}} zeigt das Vermögen."` →
  VORSCHAU "Die Bilanz zeigt das Vermögen."; plus `--tap "Karte sichern"` → "Karte angelegt.", fields empty.
- `import-text`, `import-files`, `import-obsidian` (web; the Files app's own picker: device) `apps/mobile/src/screens/learning/ImportSheet.tsx#ImportSheet`
  - `import-files` "Aus Dateien" reads the picked file into the text field, its name beside the button (web reads the browser's
    file, `apps/mobile/src/ui/pickText.web.ts#pickText`; the device `apps/mobile/src/ui/pickText.ts#pickText`): `node
    scripts/web-shot.mjs --date 2026-11-16 --time 14:00 --viewport iphone --route "/import?deck=demo-deck-b180" --files
    scripts/journeys-files/b180-karten.txt --tap "Aus Dateien" --expect b180-karten.txt --expect "2 neu · 0 aktualisiert · 0
    unverändert" --tap Übernehmen --link /karteikarten/demo-deck-b180 --expect "14 Karten" --expect "Was ist ein Buchungssatz?"
    --name <run>` → exit 0 (the deck's 12 cards and the file's 2); without `--files` exit 1 (no file, no preview). Unit: `npx
    vitest run apps/mobile/src/ui/pickText.web.test.ts`.
  - `WEB --route "/import?deck=demo-deck-b180" --type $'Was ist ein Konto? :: Eine Rechnung\nBilanz::Gegenüberstellung'` → "1 neu
    · 0 aktualisiert · 0 unverändert", "Zeile 2: „::“ ohne Leerzeichen, als Text gelesen". One line `--tap Übernehmen` → "1 neu, 0
    aktualisiert.", Heute "… · 14 Karten". `'Eigenkapitalquote :: Eigenkapital / Gesamtkapital'` → "1 unverändert", `[disabled]`.
    Thirteen lines `a1::b` … `a13::b` → twelve warnings, "und 2 weitere Hinweise".
  - `WEB --route "/import?obsidian=1"` → "Aus Obsidian übernehmen", "Dateien wählen", `button "Übernehmen" [disabled]`.

Session (`apps/mobile/src/screens/learning/LearningSessionScreen.tsx#LearningSessionScreen`; web; Mac for full-screen and
Dynamic Type):

- `sitzung-card`, `sitzung-rate` `WEB --route /lernsitzung` → "0 / 13", "Welches Konto steht im Buchungssatz zuerst?"; `--tap
  "Antwort zeigen"` → "Nochmal" "1 Min.", "Schwer" "5 Min.", "Gut" "10 Min.", "Einfach" "6 Tage", `button "Gut, wieder in 10
  Minuten"`, `button "Rückgängig" [disabled]`; plus `--tap "Einfach, wieder"` → "1 / 13" (Gut keeps a new card in its steps); plus `--tap Rückgängig` → "0 / 13".
- `sitzung-keys` (web; unit) the Windows app: Space shows the answer, 1 to 4 press the ratings in their order.
  `apps/mobile/src/ui/pageKeys.ts#reviewKey`, `apps/mobile/src/screens/learning/LearningSessionScreen.tsx#LearningSessionScreen`
  - `WEB --date 2026-11-16 --route /lernsitzung --desktop --key Space --expect Nochmal --key 4 --expect "1 / 13" --key 1
    --expect-not "2 / 13"` (1 before the answer shows rates nothing); `--route "/lernsitzung?deck=demo-deck-s100&practice=1"
    --desktop --key Space --key 2 --expect "Üben · 1 / 14"`. Without `--desktop`: `--key Space --expect-not Nochmal`.
  - `npx vitest run apps/mobile/src/ui/pageKeys.test.ts`.
- `sitzung-practice` `WEB --route "/lernsitzung?deck=demo-deck-s100&practice=1" --tap "Antwort zeigen"` → "Üben · 0 / 14",
  "Nochmal", "Gewusst"; plus `--tap Gewusst` → "Üben · 1 / 14".
- `sitzung-menu` `--tap-exact Karte` (before the answer) → "Bearbeiten", "Aussetzen", "Bis morgen zurückstellen" (not in Üben);
  `--tap Bearbeiten` → "Karte bearbeiten"; `--tap Aussetzen` → "0 / 12".
- `sitzung-done` `S=(); for i in $(seq 10); do S+=(--tap "Antwort zeigen" --tap "Einfach, wieder"); done; WEB --route
  "/lernsitzung?deck=demo-deck-b180" --viewport iphone "${S[@]}"` → "10 / 10", "Für heute fertig.", "10 Karten gelernt". `WEB
  --route "/lernsitzung?deck=demo-deck-s100&practice=1&only=leech"` → "Üben", "Gerade ist nichts fällig.".
- `sitzung-waiting` `N=(); for i in $(seq 3); do N+=(--tap "Antwort zeigen" --tap "Nochmal, wieder"); done; WEB --route
  /karteikarten --viewport iphone --tap Lernoptionen --field "Lernschritte (neue Karten)" --type 30m --field "Schritte nach
  „Nochmal“" --type 30m --tap Fertig --tap "Mathematische Methoden" --tap-exact Lernen "${N[@]}"` → "0 / 3", "Gleich geht es
  weiter.", "Noch 3 Karten in 30 Min." (S100's 3 cards for today; with the default steps the same taps end at "0 / 3" and the
  next front).
- Unit: `npx vitest run apps/mobile/src/services/learningSession.test.ts apps/mobile/src/ui/format.test.ts
  apps/mobile/src/screens/model/moduleNames.test.ts apps/mobile/src/screens/learning/sessionText.test.ts`.

- `lernplan-fit` (web; Mac for SF Pro) every text of the Lernplan fits at every width and text size.
  `scripts/fit-probe.mjs#probeLayout`, `scripts/fit-sweep.mjs#sweepViewport`
  - `node scripts/web-shot.mjs --fit --route /lernplan --viewport iphone,ipad-narrow,ipad-portrait,ipad --name <run>`, then with
    `--demo worst` → exit 0, `fit.txt` without a `new` line (the known ones in `scripts/fit-baseline.json`; a `gone` line
    and a finding only web has: `scripts/README.md` › Text fit).

Mac (not run): `RUN` = `scripts/mac-sim-run.sh --demo --appearance light --devices "iPhone 18 Pro,iPad Air 11-inch (M4)"`.

- `RUN --routes "lernplan=/lernplan::scroll,wochen=/lernplan/wochen,s100=/lernplan/S100::scroll,karten=/karteikarten,stapel=/karteikarten/demo-deck-s100::scroll"
  --name lernplan-pages` → nothing cut, checks and − + drawn, iPhone Lernplan's first screen holds the headline, Heute and the
  groups; `--landscape` two columns.
- `RUN --devices "iPhone 18 Pro" --routes "kapitelliste=/lernplan/S100::tap=Kapitelliste,stapelplus=/karteikarten::tap=Stapel hinzufügen,stapelmenu=/karteikarten/demo-deck-s100::tap=Stapel,ueben=/karteikarten/demo-deck-s100::tap=Üben"
  --name lernplan-menus` → native action sheets with the options above.
- `RUN --devices "iPhone 18 Pro" --routes "sitzung=/karteikarten/demo-deck-s100::tap=Lernen|Antwort zeigen,karte=/lernsitzung::tap=Karte"
  --name lernplan-session` → full-screen session, four ratings in a row; with `--text-size extra-extra-extra-large` they shrink,
  never cut.

## Gotchas

- Chapter checks: `--role checkbox --tap Abhaken` ticks Heute's first open row; a plain `--tap "Kapitel abhaken"` opens a
  chapter sheet (the check is inside the row); `--role checkbox --tap-exact "Kapitel abhaken"` presses the first in page order,
  ticked or not. `--tap Nachholen` on 22.11. hits the headline: `--tap-exact`.
- `.txt`'s no-break spaces and word joiners (README › Driving conventions) are in "1 Std. 50 Min." and "16.–22.11.", and
  `--tap "Unterkapitel 3"` spans a joiner.
- Chart picks: `--role slider --tap` hits the middle only (KW 53, Fr 20.11.); dragging is by hand. One toast at a time. From
  09.02.2027 no module has a plan.
