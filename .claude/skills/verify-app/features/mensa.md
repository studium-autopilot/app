# Mensa

`/mensa`: the chosen canteen's plan from the Studierendenwerk. Behaviour: [`docs/screens.md` › Mensa](../../../../docs/screens.md#mensa),
fetch rules [`docs/mensa.md`](../../../../docs/mensa.md).

## How to get to it (user POV)

- ≡ › Mensa (after the divider); the plan loads when the page opens, never in the background (`mensa-fetch`). Inside: the
  pull-down, a folded day, the address (Maps), "Beim Studierendenwerk" (browser).

## Sub-features

`WEB` = `node scripts/web-shot.mjs --route /mensa --date 2026-11-16 --time 12:00 --name <run>` (Monday; a later `--time` or
`--date` wins). Normalise `.txt` before grepping (README › Driving conventions). Demo Monday, Mensa Morgenstelle: "Linsen-Dal mit
Basmatireis, Gurkensalat" (vegan · Tagesmenü, 3,70 €), "Hähnchengeschnetzeltes, Champignonrahm, Reis" (Geflügel, 4,10 €), "Penne
mit Bolognese oder Tomatensoße, Reibekäse" (Rind · auch vegetarisch · Pasta, 3,20 €).

- `mensa-head`, `mensa-hours`, `mensa-meal`, `mensa-sides`, `mensa-days`, `mensa-lead` (web; unit for the rules; Mac for fit)
  `apps/mobile/src/screens/campus/MensaScreen.tsx#MensaScreen`, `apps/mobile/src/screens/campus/canteenHours.ts#openingToday`,
  `apps/mobile/src/screens/campus/mensaText.ts#shownDays`, `apps/mobile/src/screens/campus/canteenHours.ts#servingOver`
  - `WEB` → `iphone_mensa.txt`: "Mensa", "Mensa Morgenstelle", "⇅", "Aktualisiert 12:00", "Geöffnet bis 14:00", "HEUTE · MO
    16.11." with the three meals and "Dazu: Salat- und Gemüsebuffet 1,20 € je 100 g · Beilagenbuffet 1,35 € ·
    Schokoladenpudding mit Vanillesoße 1,15 €"; "MORGEN · DI 17.11." folded, "MI 18.11.", "DO 19.11.", "FR 20.11." (no "MO
    23.11."); "MENSA MORGENSTELLE", "Auf der Morgenstelle 26", "72076 Tübingen · Mo–Fr 11:30–14:00", "Beim Studierendenwerk",
    "Angaben des Studierendenwerks, Öffnungszeiten Stand 12.11.2026; verbindlich sind die Allergene an der Ausgabe."
    `.aria.txt` `button "Morgen · Di 17.11.: 4 Gerichte, öffnen"`,
    `button "Beim Studierendenwerk Speiseplan und Öffnungszeiten"`. iPad: HEUTE, MORGEN, MI open side by side; DO, FR folded.
    `--time 13:59` the same. PNG `ipad_mensa.png`: HEUTE in the accent with a 3 pt edge.
  - `WEB --time 09:00` (and `11:29`) → "Aktualisiert 09:00", "Öffnet um 11:30, schließt um 14:00".
  - `WEB --time 14:00` (and `17:10`) → "Aktualisiert 14:00", "Geschlossen, wieder Di 11:30–14:00"; `button "Heute · Mo 16.11.: 3 Gerichte, öffnen"`
    above MORGEN open and leading ("Dazu: Salat- und Gemüsebuffet 1,20 € je 100 g · Obstsalat 1,30 €"); iPhone then MI, DO,
    FR, "MO 23.11." folded; iPad MORGEN, MI, DO open. PNG `iphone_mensa.png` at 17:10: MORGEN in the accent with its edge.
  - `npx vitest run apps/mobile/src/screens/campus/canteenHours.test.ts apps/mobile/src/screens/campus/mensaText.test.ts
    apps/mobile/src/services/mensa.test.ts apps/mobile/src/state/appStore.mensa.test.ts` (29 tests; also `mensa-fetch`,
    `mensa-offline`, the kept choice, the pull). A closed day's meals never shown (`apps/mobile/src/screens/campus/canteenHours.ts#openDays`):
    unit only, the demo has no such day.
- `mensa-weekend` (web)
  - `WEB --date 2026-11-21` → "Geschlossen, wieder Mo 11:30–14:00", no HEUTE, no MORGEN, no "Heute kein Speiseplan.", "MO
    23.11." open and leading (iPad also DI, MI open). `--date 2026-11-22` → "MORGEN · MO 23.11." leads.
- `mensa-fold` (web)
  - `WEB --tap "Fr 20.11.: 3 Gerichte"` (both viewports, any time) → the row becomes "Chili sin Carne, Tortilla-Chips" "vegan ·
    Tagesmenü" "Allergene: Gluten" "3,70 €", "Kaiserschmarrn, Apfelkompott" … "3,50 €", "Currywurst, Pommes frites" "Schwein ·
    Tagesmenü" "Allergene: Sellerie, Senf" "3,90 €", "Dazu: … Grießflammeri mit Kirschen 1,25 €".
  - `WEB --viewport iphone --tap "Mi 18.11.: 2 Gerichte"` → "Gemüse-Paella, Rucolasalat" … "Apfelstrudel 1,60 €". On iPad Mi is
    open already: that tap exits 1.
- `mensa-canteen`, `mensa-closed-canteen`, `mensa-cafeteria-hours` (web via the menu stand-in; unit; Mac for the native menu)
  `apps/mobile/src/services/mensa.ts#chooseCanteen`, `packages/uni/src/mensa/canteens.ts#CANTEENS`
  - `WEB --tap "Mensa Morgenstelle"` (or `--tap ⇅`) → `dialog` with `option "Mensa Morgenstelle" [selected]`, "Mensa
    Wilhelmstraße", "Cafeteria Morgenstelle", "Cafeteria Wilhelmstraße", "Mensa Prinz Karl".
  - `… --tap "Mensa Wilhelmstraße"` → "HEUTE · MO 16.11." with "Kichererbsen-Curry, Couscous", "MENSA WILHELMSTRASSE", "72074
    Tübingen · Mo–Fr 11:15–14:00".
  - `… --tap "Mensa Prinz Karl"` → "Derzeit geschlossen", "Kein Speiseplan für die nächsten Tage.", "Beim Studierendenwerk
    ansehen", "MENSA PRINZ KARL", "Hafengasse 6", "72070 Tübingen · derzeit geschlossen" (iPad too);
    `--tap "Beim Studierendenwerk ansehen"` → `# opened: https://www.my-stuwe.de/mensa/mensa-prinz-karl-tuebingen/`.
  - `… --tap "Cafeteria Morgenstelle"` → "Geöffnet bis 17:00 · Essen 11:00–14:30", "Flammkuchen mit Kürbis und Feta"
    (vegetarisch · Angebot des Tages, 5,60 €), "Pommes frites" (1,95 €), card "72076 Tübingen · Mo–Do 08:00–17:00 · Fr
    08:00–16:00 · Essen 11:00–14:30", footnote "Stand 16.11.2026". `--time 07:00` "Öffnet um 08:00, schließt um 17:00 · Essen
    11:00–14:30"; `--time 15:00` still "Geöffnet bis 17:00 …" but HEUTE folded above MORGEN; `--date 2026-11-20` "Geöffnet bis
    16:00 · Essen 11:00–14:30".
  - `… --tap "Cafeteria Wilhelmstraße"` → "Geöffnet bis 18:00 · Essen bis 16:00", card "72074 Tübingen · Mo–Do 08:00–18:00 · Fr
    08:00–17:00 · Sa 10:00–15:00 · Mo–Fr Essen bis 16:00". `--date 2026-11-21`: `--time 09:00` "Öffnet um 10:00, schließt um
    15:00", "Heute kein Speiseplan.", "MO 23.11."; `--time 12:00` "Geöffnet bis 15:00", "Heute kein Speiseplan."; `--time
    15:00` "Geschlossen, wieder Mo 08:00–18:00" without it. `--date 2026-11-22` the same line, "MORGEN · MO 23.11." leads.
- `mensa-about` (web for the URLs; Maps and Safari: device)
  - `WEB --tap "in Karten öffnen" --tap "Beim Studierendenwerk"` → `# opened:
    https://maps.apple.com/?address=Auf%20der%20Morgenstelle%2026%2C%2072076%20T%C3%BCbingen`, `# opened:
    https://www.my-stuwe.de/mensa/mensa-morgenstelle-tuebingen/`.
- `mensa-offline` (web for the empty state offline, and the Studierendenwerk's failures with `--mensa down|broken|partial`; unit)
  `apps/mobile/src/screens/campus/mensaText.ts#mensaStatus`,
  `apps/mobile/src/screens/campus/MensaScreen.tsx#NoPlan`
  - `node scripts/web-shot.mjs --route /mensa --network offline --viewport iphone --date 2026-11-16 --time 12:10 --clock 16000
    --expect "Keine Verbindung" --expect "Den Speiseplan konnte die App nicht laden." --expect-aria 'button "Aktualisieren"' --name
    <run>` → exit 0 (the fetch gives up after 15 s of the app's clock; without `--clock` the page still says "Lädt …" for a check's
    10 s); without `--network offline` exit 1.
  - `M` = `node scripts/web-shot.mjs --route /mensa --date 2026-11-16 --time 12:00 --viewport iphone --name <run>`.
    `M --mensa down --expect "Studierendenwerk nicht erreichbar" --expect "Den Speiseplan konnte die App nicht laden."
    --expect-aria 'button "Aktualisieren"'` → exit 0 (HTTP 503); `M --mensa broken --expect "Speiseplan nicht lesbar" --expect
    "Den Speiseplan konnte die App nicht lesen."` → exit 0, `button "Beim Studierendenwerk ansehen"` (a page that isn't the feed);
    `M --mensa partial --expect "2 Einträge des Speiseplans nicht lesbar"` → exit 0, "Aktualisiert 12:00" and the days as `WEB`
    (two entries without a date; `apps/mobile/src/screens/campus/MensaScreen.tsx#About`). Each without its `--mensa` exit 1.
  - "Keine Verbindung · Stand gestern, 09:12" (a kept plan, also "Studierendenwerk nicht erreichbar · Stand …"): unit, a page
    load starts without a plan. "Kein Speiseplan für die nächsten Tage.": Mensa Prinz Karl, above.
- `mensa-fetch` (unit) on open and a new day, at most every 30 minutes unless pulled; a failure keeps the plan; leaving the demo
  forgets it. `apps/mobile/src/services/mensa.ts#mensaDue`
- `mensa-refresh` (web; a plan that doesn't come: unit) `apps/mobile/src/services/mensa.ts#loadMensa`
  - `WEB --pull --wait 5000` → no "announced" line, `iphone_mensa.after.txt` as `iphone_mensa.txt` ("Aktualisiert 12:00").
  - `npx vitest run apps/mobile/src/state/appStore.timeout.test.ts -t Mensa`: failed after 15 s, the last plan kept, a pull
    joining an opening fetch gets its outcome.
- `mensa-refresh` on the device, `mensa-layout` (Mac, not run) `RUN` = `scripts/mac-sim-run.sh --demo --appearance light
  --devices "iPhone 18 Pro,iPad Air 11-inch (M4)"`; real day and time (no `-saDate`): name the run's time.
  - `RUN --devices "iPhone 18 Pro" --routes "mensa=/mensa::scroll" --name mensa-phone` → head in one line pair, hours line,
    first day open with its edge, no "…", scrolled shot ends with the footnote above ≡; "Lädt …" or a new "Aktualisiert" after
    the pull (`--name mensa-pull`).
  - `RUN --devices "iPad Air 11-inch (M4)" --landscape --routes "mensa=/mensa" --name mensa-ipad` → days side by side, card
    after the folded days, ≡ clear.
  - `RUN --devices "iPhone 18 Pro" --routes "cafe=/mensa::tap=Mensa Morgenstelle|Cafeteria Wilhelmstraße" --name
    mensa-canteens` → the native menu picks; "no button labelled …" is a harness gap. Run it last (the choice carries over).

- `mensa-fit` (web; Mac for SF Pro) every text of the Mensa page fits at every width and text size.
  `scripts/fit-probe.mjs#probeLayout`, `scripts/fit-sweep.mjs#sweepViewport`
  - `node scripts/web-shot.mjs --fit --route /mensa --viewport iphone,ipad-narrow,ipad-portrait,ipad --name <run>`, then with
    `--demo worst` → exit 0, `fit.txt` without a `new` line (the known ones in `scripts/fit-baseline.json`; a `gone` line, a known
    one that no longer fails, and a finding only web has: `scripts/README.md` › Text fit).

## Gotchas

- Lines change at 11:30 and 14:00 (a cafeteria at its own hours) and on weekends: `--time` on every run.
- `--tap "Mensa"` hits the page title (exit 0, nothing happens): tap the canteen's name or "⇅". The menu's options are the last
  lines of `.after.txt`. Web symbols are blank.
- Real feeds have what the demo lacks (unknown allergens, "-" prices, unreadable entries, meals on closed days).
