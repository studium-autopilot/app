# Kontakte & Orte

`/kontakte`: the offices with their hours for the student's degree, the portals and the Fachbereich's pages, the buildings.
Behaviour: [`docs/screens.md` › Kontakte & Orte](../../../../docs/screens.md#kontakte--orte),
data [`docs/campus.md`](../../../../docs/campus.md).

## How to get to it (user POV)

- ≡ › Kontakte & Orte (after the divider). Inside: an office row or card, a tile or link row, a building row; the Postfach tile
  (after ILIAS) opens the Postfach.

## Sub-features

`WEB` = `node scripts/web-shot.mjs --route /kontakte --date 2026-11-16 --time 10:30 --name <run>` (a Monday; a later `--time`
wins). The demo student is a Bachelor. Normalise `.txt` before grepping (README › Driving conventions).

- `kontakte-order`, `kontakte-tiles`, `kontakte-stand` (web; Mac for the tile symbols) `apps/mobile/src/screens/campus/ContactsScreen.tsx#ContactsScreen`,
  `apps/mobile/src/screens/campus/LinkTiles.tsx#LinkTiles`
  - `WEB` → `iphone_kontakte.txt` in order: "Kontakte & Orte", "ANSPRECHPERSONEN" with seven rows (Studienfachberatung,
    Prüfungsamt "jetzt bis 12:00 · …", Fachschaft WiWi (FFW) "heute ab 20:15 · …", Auslandsstudium am Fachbereich,
    International Office, Erasmus-Büro, Zentrale Studienberatung, Studierendensekretariat); "PORTALE" 12: Alma, ILIAS,
    Postfach "Uni-Mail in der App", Universitätsbibliothek, Fachbibliothek WiWi, ZDV für Studierende, WLAN eduroam,
    Campus-Software, Studierendenwerk, Semesterticket, Hochschulsport, Fremdsprachenzentrum; "STUDIUM & BERATUNG" 8:
    Studienbeginn, FAQ Bachelor, Modulhandbuch und Pläne, Prüfungsamt WiWi, Aktuelles zum Studium, Studieren mit
    Beeinträchtigung, Veranstaltungen für Studierende, Career Service; "ORTE" 7: Nauklerstraße 47, Mohlstraße 36, Kupferbau,
    Neue Aula, Wilhelmstraße 19, Universitätsbibliothek, Hörsaalzentrum Morgenstelle; "Stand der Angaben: 11.11.2026".
    `ipad_kontakte.txt`: PORTALE, STUDIUM & BERATUNG, ANSPRECHPERSONEN (cards), ORTE; PNG four tiles a row, three columns.
- `kontakte-rows`, `kontakte-cards` (web, one run per window; unit for the rules) `apps/mobile/src/screens/campus/contactText.ts#todayLabel`,
  `apps/mobile/src/screens/campus/contactText.ts#slotLines`
  - `WEB --time <t>` for 07:00, 09:00, 10:30, 11:45, 12:30, 13:30, 14:45, 15:30, 17:00, 20:30 → `iphone_kontakte.aria.txt`
    `button "<Büro>, <label>, <about>, Angaben öffnen"` with the label below ("–" = none; Studienfachberatung, Auslandsstudium,
    International Office never on a Monday):

    | Berlin time | Prüfungsamt | Fachschaft | Zentrale Studienberatung | Studierendensekretariat |
    |---|---|---|---|---|
    | <08:30 | heute ab 10:00 | heute ab 20:15 | heute telefonisch ab 13:00 | heute telefonisch ab 08:30 |
    | 08:30–10:00 | heute ab 10:00 | heute ab 20:15 | heute telefonisch ab 13:00 | jetzt telefonisch bis 11:30 |
    | 10:00–11:30 | jetzt bis 12:00 | heute ab 20:15 | heute telefonisch ab 13:00 | jetzt telefonisch bis 11:30 |
    | 11:30–12:00 | jetzt bis 12:00 | heute ab 20:15 | heute telefonisch ab 13:00 | heute telefonisch ab 13:00 |
    | 12:00–13:00 | – | heute ab 20:15 | heute telefonisch ab 13:00 | heute telefonisch ab 13:00 |
    | 13:00–14:30 | – | heute ab 20:15 | jetzt telefonisch bis 14:30 | jetzt telefonisch bis 15:00 |
    | 14:30–15:00 | – | heute ab 20:15 | jetzt bis 16:00 | jetzt telefonisch bis 15:00 |
    | 15:00–16:00 | – | heute ab 20:15 | jetzt bis 16:00 | – |
    | 16:00–20:15 | – | heute ab 20:15 | – | – |
    | ≥20:15 | – | – (card keeps "Mo ab 20:15 · heute") | – | – |
  - iPad cards at 10:30: "Mo ab 20:15 · heute", "Mo–Do 10:00–12:00 · jetzt", "Mo, Do 14:30–16:00 · heute", "Mo, Do
    13:00–14:30 · heute", "Mo–Fr 08:30–11:30 · jetzt", "Mo–Do 13:00–15:00 · heute"; at 14:45 only "Mo ab 20:15 · heute",
    "Mo, Do 14:30–16:00 · jetzt", "Mo–Do 13:00–15:00 · jetzt".
  - `WEB --date 2026-11-21` (Saturday) → no "jetzt", no "heute" in either `.aria.txt`.
  - `npx vitest run apps/mobile/src/screens/campus/contactText.test.ts packages/core/src/campus/directory.test.ts` (23 tests).
- `kontakte-row-open` (web) `apps/mobile/src/screens/campus/ContactCard.tsx#ContactRow`
  - `WEB --viewport iphone --tap "Studienfachberatung"` → adds "Mit Termin", "Di, Mi 10:00–12:00", "Do 08:40–11:20", "Raum
    027, donnerstags 026 · Di Hann, Mi Stoppel, Do Goletz", "Nauklerstraße 47", "Termin buchen", "E-Mail", "Anrufen",
    "Webseite"; `link "Nauklerstraße 47"`, `button "Webseite: Studienfachberatung"`; the row's name ends "Angaben
    schließen"; no "Master", no "Do 13:20". The same tap twice → `.after.*` equal the first set.
  - `WEB --viewport iphone --tap "Prüfungsamt" --tap "Auslandsstudium" --tap "Studierendensekretariat" --tap "Fachschaft
    WiWi"` → "Service Point" "Mo–Do 10:00–12:00 · jetzt" "Raum 0.01 · Abgabe und Abholung, keine Beratung", "Sprechstunde" "nach Anmeldung per E-Mail", links `E-Mail an
    Rainer Bauer` / Ann-Kathrin Münsinger / Daniela Junk, only "Webseite"; "Treffen" "Mo ab 20:15 · heute"; Auslandsstudium
    "Nauklerstraße 47, Büro 113"; Studierendensekretariat "Di, Fr 10:00–12:00", "Mi 10:00–14:00", "Mo–Fr 08:30–11:30 · jetzt",
    "Mo–Do 13:00–15:00 · heute", "+49 7071 29-74444". `--time 11:00 --tap "Prüfungsamt, Prüfungsanmeldung"` exits 1 (the
    label sits in the name); at `--time 13:00` it opens.
- `kontakte-outside`, `kontakte-links`, `kontakte-places` (web for the URL; what Safari, Mail, Phone, Maps show: device)
  `apps/mobile/src/screens/campus/ContactCard.tsx#openCampusLink`, `apps/mobile/src/screens/campus/contactText.ts#mapsUrl`
  - `WEB --viewport iphone --tap Studienfachberatung --tap "Termin buchen" --tap-exact E-Mail --tap Anrufen --tap "Webseite:
    Studienfachberatung" --tap "Nauklerstraße 47"` → `# opened:` `https://www.supersaas.de/schedule/StudienfachberatungWiwi/Terminevergabe_Beratung_Wiwi`,
    `mailto:studienfachberatung@wiwi.uni-tuebingen.de`, `tel:+4970712976415`, `https://uni-tuebingen.de/fakultaeten/…/studienfachberatung/ansprechpartner/`,
    `https://maps.apple.com/?address=Nauklerstra%C3%9Fe%2047%2C%2072074%20T%C3%BCbingen`; the same without the first tap on
    `--viewport ipad`.
  - Android (emulator; unit `npx vitest run apps/mobile/src/screens/campus/contactText.test.ts`,
    `apps/mobile/src/screens/campus/contactText.ts#openAddress`): a card's address ("Nauklerstraße 47") opens the map app
    (`geo:0,0?q=…`), and without one Google Maps in the browser, never `maps.apple.com`; TalkBack's hint "Öffnet die Adresse
    in Karten", no Apple app.
  - `WEB --viewport iphone --tap Prüfungsamt --tap "E-Mail an Rainer Bauer"` → `# opened: mailto:rainer.bauer@uni-tuebingen.de`.
  - `WEB --tap-exact Alma --tap "FAQ Bachelor"` → `# opened: https://alma.uni-tuebingen.de/`, `# opened:
    https://uni-tuebingen.de/fakultaeten/…/studienfachberatung/faqs-bachelor/`.
  - `WEB --tap "Kupferbau"` → `# opened: https://maps.apple.com/?address=H%C3%B6lderlinstra%C3%9Fe%205%2C%2072074%20T%C3%BCbingen`.
- `kontakte-postfach` (web) `WEB --tap "Uni-Mail in der App"` (or `"Postfach, Uni-Mail"`) → `heading "Postfach"`, both viewports.
- `kontakte-degree` (web; unit in `directory.test.ts`) `packages/core/src/campus/directory.ts#campusDirectory`
  - `WEB --route /studiengang --tap Master --tap "Economics and Finance" --tap "Seiten und Einstellungen" --tap
    "Kontakte & Orte"` → iPad `*_studiengang.after.txt` "Infos für Erstsemester im Master", "FAQ Master", "Mit Termin" "Do
    13:20–15:20" "Raum 307 · oder online", no "Di, Mi 10:00"; iPhone with `--tap "Studienfachberatung, Studienplan"` the same.
  - Same with `--tap Lehramt --tap "B.Ed. Lehramt"` → "FAQ Bachelor" and "FAQ Master"; Studienfachberatung only "Sprechstunde"
    "nach Anmeldung per E-Mail"; Studierendensekretariat "Bachelor" ("Di, Fr 10:00–12:00", "Mi 10:00–14:00") and "Master" ("Mo
    12:00–14:00 · heute", "Do 10:00–12:00").
  - `WEB --route /studiengang --viewport ipad --tap Nebenfach --tap "Betriebswirtschaftslehre" --tap "Seiten und
    Einstellungen" --tap "Kontakte & Orte"` → "Infos für Erstsemester im Bachelor", "FAQ Bachelor", "Mit Termin", Prüfungsamt
    without "Rainer Bauer" and the other two.
- `kontakte-fit` (Mac, not run) `RUN` = `scripts/mac-sim-run.sh --demo --appearance light --devices "iPhone 18 Pro,iPad Air 11-inch (M4)"`.
  - `RUN --devices "iPhone 18 Pro" --routes "kontakte=/kontakte::scroll,buero=/kontakte::tap=Studienfachberatung" --name
    kontakte-phone` → seven rows with labels, no "…"; scrolled shot ends with the footnote above ≡; details with four buttons.
  - `RUN --devices "iPad Air 11-inch (M4)" --landscape --routes "kontakte=/kontakte::scroll" --name kontakte-ipad` → tile
    symbols, no word broken ("Universitätsbibliothek"), columns end close together. Portrait (`--name
    kontakte-ipad-portrait`, no `--landscape`, no scroll): five tiles at most, two card columns.

## Gotchas

- Labels follow the Berlin time and weekday: `--time` on every run. A label sits inside the row's name, so tap the office's name
  alone; iPad has cards, not rows (`"Studienfachberatung, Studienplan"` exits 1 there).
- Master, Lehramt, Nebenfach need `/studiengang` first; picking closes the sheet (no "Fertig" to tap). Files keep the start
  route's name (`*_studiengang.*`).
- "Stand der Angaben" is the oldest `source.checked` of the page: re-checking one entry in `packages/core/src/campus/` can move it.
- Web: tile symbols blank; iPad tiles are links; `--tap "Nauklerstraße 47"` hits the open card's address first, else the
  building row (same URL).
