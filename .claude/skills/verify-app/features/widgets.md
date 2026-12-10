# Widgets

Five iOS widgets fed by the app, on the home screen and the lock screen. The PC proves the props and texts by unit tests and
draws each layout on web from its own source with stand-ins (what it says and where); the Mac the layouts as SwiftUI draws them,
in SF Pro. Behaviour: [`docs/screens.md` › Widgets](../../../../docs/screens.md#widgets).

## How to get to it (user POV)

- Home screen › long-press › + › Studium Autopilot; lock screen › customise. Nothing in the app opens them. Simulator
  screenshot builds have `/debug-widgets` (via `-saRoute`), which draws them inside the app; web opens the same route
  (`wid-debug-route`).

## Sub-features

- `wid-debug-route` (web) the route opens in the debug build and draws each widget from its layout's source, with stand-ins for
  the SwiftUI views. `apps/mobile/app/debug-widgets.tsx`,
  `apps/mobile/src/debug/WidgetPreviewScreen.tsx#WidgetPreviewScreen`, `apps/mobile/src/debug/WidgetCanvas.web.tsx#WidgetCanvasWeb`
  - `node scripts/web-shot.mjs --route "/debug-widgets?part=week" --date 2026-11-16 --time 10:30 --name wid-week` → exit 0 both
    viewports; `.txt` `Widgets`, `writeWidgetSnapshot: unavailable` (no App Group on web), then `Woche`, `KW 47`, `Mo 16.` …
    `Fr 20.`, box lines such as `Jahres-` `abschluss` `Fällt aus`, `Quant.` `Methoden` `HS 21`, `Mathe` `inoffiziell:` `HS 21`
    (iPhone 393 pt: the large widget 338 × 354; iPad: 378.5); no module legend under the grid; a shared slot one framed box
    listing names (Mo 10 `Mathe` `HS 21` `Mikro II` `HS 24`, Do 10 `Jahres-` `abschluss` `HS 22` `+2 weitere`, in `.aria.txt` `img "2 weitere Termine"`), never a code; PNG: "+2 weitere" semibold in the text colour, not the rooms' grey. PNG: grid to the widget's foot, no box text cut
    or ending in "…". The same with `part=widgets` (Nächste Frist `Mathe` `Mi 18.11.`, Lernen, Heute by names) and `part=lock` (one
    colour, codes and kinds). Proves the layouts' texts and placement; SwiftUI's sizing and SF Pro only the Mac (`wid-drawn`).
- Unit (each exits 0): `npx vitest run apps/mobile/widgets` (8 files, 78 tests; the filter also takes
  `apps/mobile/src/state/appStore.widgets.test.ts`), `npx vitest run packages/core/src/study/view/widget.test.ts`.
  - `wid-snapshot` plan week (next week on the weekend), three weeks, every open deadline and exam, a title only where the lock
    screen may show it; a session's module name as the app's week gives it (`moduleShortName`), none and no course title
    without a module. `packages/core/src/study/view/widget.ts#widgetSnapshot`, `packages/core/src/study/catalog/lookup.ts#moduleShortName`
  - `wid-next-date` "Nächste Frist": by kind, "in 2 Tagen · 12:00", a running period by its end ("läuft"), passed rows dropped;
    home title the module's name ("BWL"); lock head "Frist B110", "morgen, 12:00" / "heute, 12:00" / "endet in 9 Tagen", dial,
    inline "Frist B110 in 2 Tagen".
    `apps/mobile/widgets/due.ts#dueItems`, `apps/mobile/widgets/today.ts#nextProps`
  - `wid-fit` (`fit.test.ts`) titles and rows set for the device's widgets (`widgetSizes`): the demo's "Anmeldefrist Steuern
    verstehen (RWT)" whole in three lines of the small widget (iPhone SE to Pro Max, 13 pt at least) and of Heute's tile (12 pt), in
    two lines of the lock screen's rectangular one with "heute · Mo 23.11." below (three lines, never four); a shorter form (the
    module's name) before "…". Central titles without a module from the public data ("Prüfungsanmeldung Haupttermin WS 2026/27")
    on every screen from 320 × 568 to the iPad Pro: never the bare kind ("Frist") on the small widget, the tile or the lock screen,
    but their first lines ending in "…" within the room ("Prüfungs-/anmeldung/Haupttermin…"); "Frist" only without a title. The
    rectangular lock widget and the inline line at Apple's sizes per screen (414 × 896: 160 × 72, 248; SE 153 × 68, 225; 320 × 568,
    not in the table, the SE's by the width: 130 × 58, 192; an iPad's no larger beside its small widget than any phone's), a title
    above the clock cut to the line with the countdown whole ("Abgabe Bachelorarbeit heute" on 234, "Abgabe Bachelorarb… heute" on 225);
    Heute's rows as many as the height holds (`todayRows`: 141 two, 148 three 3 apart, 155 three 5 apart, 158 three 6 apart, the rest
    "+ n weitere"); Heute's rows with the room beside the time ("HS 21", "Raum 037", "Brechtbau 037" on a wider widget), name and kind
    below, a long name by its shorter form or first whole words; a room no form of which fits beside the time (the time as drawn,
    `timeWidth`) leads the name's line whole, before the name's first words or its code (SE "Brechtbau 037 · Global", iPad mini
    "Audimax · Global", 320 pt "HS 21 · Global"), never cut beside it; only where the name or code still follows it: a longer one
    ("Fakultätssitzungsraum und 6 weitere Räume", "HS Mineralogie/LMB H102" on the SE) stays beside the time, name and kind below
    (`apps/mobile/widgets/todayRooms.test.ts`: every central room on every screen). `apps/mobile/widgets/fit.ts#setText`, `apps/mobile/widgets/fit.ts#timeWidth`,
    `apps/mobile/widgets/fit.ts#cutLine`, `apps/mobile/widgets/fit.ts#todayRows`, `apps/mobile/widgets/size.ts#widgetSizes`
  - `wid-today` "Heute": sessions not yet over (time and room, module name and kind; without a module the kind alone), cancelled "Fällt aus" struck, the next teaching day
    ("Morgen"), at most three (fewer on a low widget, `wid-fit`). `apps/mobile/widgets/today.ts#todayProps`
    "+ n weitere" beside the heading and the medium widget's deadline line (web): `node scripts/web-shot.mjs --route
    "/debug-widgets?part=widgets" --viewport iphone --date 2026-11-19 --time 08:00 --expect "Heute + 2 weitere 08:00–10:00 HS 21"
    --expect "Global Strategy · Vorlesung Nächste Frist Mathe Sa 21.11. in 2 Tagen · 12:00" --name <run>` → exit 0: five sessions
    that Thursday, three shown; the "Nächste Frist" block after the rows is the Heute widget's own (the page draws Nächste Frist,
    Lernen, then Heute, `apps/mobile/src/debug/WidgetPreviewScreen.tsx#WidgetPreviewScreen`); `--time 14:00` exit 1.
  - `wid-week` "Woche": two-hour blocks from 8:00, sessions sharing a block in one box, next week on the weekend, an empty
    week's reason, no legend. `apps/mobile/widgets/week.ts#weekProps`
  - `wid-week-shared` (`weekShared.test.ts`) a shared box as Heute's week's (`parallelEntries`, `parallelSet`): each module's
    name whole in its colour on every large widget size, never a code; the names that fit and "+n" (`+n weitere` where its line holds it, said "n weitere Termine", `apps/mobile/src/ui/parallelLines.ts#moreLine`); a cancelled one struck with
    "Fällt aus"; the cohort's word in words; a session without a module by its kind; its continuation an empty shared box; the
    old fields for an older layout. `apps/mobile/widgets/weekShared.ts#sharedText`
  - `wid-week-names` (`weekBox.test.ts`) every box names its module by the app's rules (`boxContent`): every module of every
    programme whole in a box of its own on every large widget size (iPhone SE to iPad Pro 13-inch) in weeks of 5 and 7 rows;
    where no form fits, by its first whole words or by its code (`EC1a` for QDS-EC1a), never half a word or a piece under
    four letters; the room in the grid's form, "Fällt aus" and "inoffiziell: HS 22" in its place; a session without a module
    by its kind; the lines a box holds per size and rows. The large widget's size per screen from Apple's table (`size.ts`).
    `apps/mobile/widgets/weekBox.ts#boxText`, `apps/mobile/widgets/weekBox.ts#boxSpace`, `apps/mobile/widgets/size.ts#largeWidgetSize`
  - `wid-week-layout` (`WeekWidget.test.ts`) the layout function itself, its views stubbed: draws a box's lines as the props set
    them (the name struck when cancelled, the room after the name on its line), no legend; and the props an older app wrote (code
    and detail per box, a legend) until the app's next timeline write. `apps/mobile/widgets/WeekWidget.tsx#WeekWidget`
  - `wid-next-class` running or next session, not cancelled or a placeholder: "heute 10:15–11:45" / "jetzt bis 11:45", room or
    "online", "geändert". `apps/mobile/widgets/nextClass.ts#nextSession`, `apps/mobile/widgets/nextClass.ts#classProps`
  - `wid-learn` "25 Min. · 16 Karten", "geschafft", "nichts eingeplant"; plan turns at midnight, cards at the learning day's
    start. `apps/mobile/widgets/learn.ts#learnAt`, `apps/mobile/src/services/widgetLearning.ts#widgetLearning`
  - `wid-timeline` a week of entries (midnights, passing deadlines, session ends/starts, learning days), duplicates dropped.
    A timeline keeps its first 60 entries: unit, `npx vitest run apps/mobile/widgets/timeline.test.ts`.
    `apps/mobile/widgets/timeline.ts#widgetTimelines`, `apps/mobile/widgets/timeline.ts#MAX_ENTRIES`
  - `wid-colours` app palette light and dark, the Obsidian set, readable session text. `apps/mobile/widgets/colours.ts#widgetColours`
  - `wid-write` writes after a refresh, a ticked or hidden date (`apps/mobile/src/state/appStore.dates.test.ts`), a colour-set
    change and on background; a week of plan and cards. `apps/mobile/src/state/appStore.ts#writeWidgets`,
    `apps/mobile/src/native/widgets.ts#writeWidgetSnapshot`
  - `wid-lock-privacy` no course or assignment title on the lock widgets (`timeline.test.ts`, `lockScreen.test.ts`).
- `wid-drawn` (Mac, not run) the layouts as SwiftUI draws them. `apps/mobile/widgets/NextDateWidget.tsx#NextDateWidget`,
  `apps/mobile/widgets/TodayWidget.tsx#TodayWidget`, `apps/mobile/widgets/WeekWidget.tsx#WeekWidget`,
  `apps/mobile/widgets/LearnWidget.tsx#LearnWidget`, `apps/mobile/widgets/NextClassWidget.tsx#NextClassWidget`.
  `RUN` = `scripts/mac-sim-run.sh --demo --appearance light --devices "iPhone 18 Pro"` (a screenshot build with
  `modules/widget-preview`).
  - `RUN --routes "widgets=/debug-widgets?part=widgets,week=/debug-widgets?part=week" --name wid-home` → "writeWidgetSnapshot:
    written"; small Nächste Frist ("Mathe", "Mi 18.11.", "in 2 Tagen · 12:00" on Mon 16.11.; never "Abgabe Übungsblatt 4") in
    the deadline tint, small Lernen, medium Heute (rows "Makro II · Vorlesung", never a code alone); `week`: grid Mon–Fri, today tinted, "KW n", every box named as on web
    (`wid-debug-route`), no legend, the grid to the widget's foot. The small and medium widgets are drawn at the sizes the app
    sets their texts for (`widgetSizes`: 158 and 338 × 158 on an iPhone 18 Pro), so a title whole there is whole on the device.
    Fail: "unavailable", "failed", empty panel, cut text or "…".
  - `RUN --routes "lock=/debug-widgets?part=lock" --name wid-lock` → nine lock widgets on the dark backdrop, codes and kinds,
    or a central or own title (Nächste Frist, in up to two lines; inline "Frist heute" where it doesn't fit the line), never a
    course or assignment title (`wid-lock-privacy`); no "…" in Nächste Frist. The rectangular and inline ones are drawn at Apple's
    sizes for the device (`widgetSizes`: 160 × 72 and 234 pt on an iPhone 18 Pro, 153 × 68 and 225 on an SE), so a cut line in the
    shot is cut on that phone. An SE run: `RUN --devices "iPhone SE (3rd generation)"` with the same routes.
  - `RUN --appearance dark --routes "widgets=/debug-widgets?part=widgets" --name wid-dark`; Obsidian colours with `--set
    'colourSet="obsidian"'` (`wid-colours`).
  - `RUN --routes "ausfall=/debug-widgets?part=widgets,woche=/debug-widgets?part=week" --name wid-ausfall` → the large widget
    shows the demo's cancelled B180 lecture (Tue 08:00–10:00) in the warn swatch; the medium one lists "B180 · Vorlesung"
    "Fällt aus" only while it is in its list (Tue before 10:00, or Mon after the last session, headed "Morgen").
- `wid-families` (not verified: the simulator can't add widgets from the command line) gallery names, descriptions and
  families. `apps/mobile/app.config.ts#widgetsPlugin`
- `wid-device` (nobody) real widgets on a device: a TestFlight build is Philip's check.

- `wid-text-fit` (web; Mac for SF Pro) every text the web draws of the widgets fits at every width and text size (SwiftUI's own
  fit: `wid-drawn`). `scripts/fit-probe.mjs#probeLayout`, `scripts/fit-sweep.mjs#sweepViewport`
  - `node scripts/web-shot.mjs --fit --route /debug-widgets --viewport iphone,ipad-narrow,ipad-portrait,ipad --name <run>`, then
    with `--demo worst` → exit 0, `fit.txt` without a `new` line (the known ones in `scripts/fit-baseline.json`; a `gone` line, a
    known one that no longer fails, and a finding only web has: `scripts/README.md` › Text fit).

## Gotchas

- A change to `apps/mobile/widgets/*Widget.tsx`: what it draws by the web shots and, for Woche, `WeekWidget.test.ts`; how SwiftUI
  draws it only by the Mac shot or a device; the props files by the unit tests. Layouts carry the `"widget"` directive and run in
  the extension's runtime (no imports or module constants): compiling and lint prove nothing there.
- The app stores a new layout as it starts, new props only with its next timeline write: a layout must draw the props the app
  wrote before it (`OldWeekCell`). Layout and props are JavaScript, so they ship with an over-the-air update as long as the
  layout uses only views and modifiers the extension's runtime has (`expo-widgets` and `@expo/ui` at the build's versions).
- `WEEK_LAYOUT` (`weekBox.ts`) and `WeekWidget.tsx` hold the same numbers; the app sets the boxes' lines from them for the
  device's large widget (`largeWidgetSize`).
- `unavailable` = no App Group; `failed` = a throw in `widgetTimelines` or `updateTimeline`. `?part=lock` always draws dark;
  without a part every home widget shows; an unknown part only the status line.
- Shot dates move with the run's day; the preview shows the entry for "now". A binary whose extension lacks Nächste
  Veranstaltung and Lernen (runtime 2) leaves their timelines unread.
