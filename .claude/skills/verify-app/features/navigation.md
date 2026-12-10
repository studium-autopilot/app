# Navigation

≡ at the bottom right of every page ("Seiten und Einstellungen", no own route) opens the list of pages: a bottom sheet on an
iPhone and in a narrow window, a glass panel right above the button on an iPad. Behaviour:
[`docs/screens.md` › Navigation](../../../../docs/screens.md#navigation), `docs/design.md` › Navigation.

## How to get to it (user POV)

- ≡ on every page, then a row. Heute is the first page; other entries open on top of the history. Einstellungen is the last row.
- A deep link or `-saRoute` to a removed page opens its replacement.

## Sub-features

`WEB` = `node scripts/web-shot.mjs --date 2026-11-16 --name <run>` (both viewports). On web the list is `dialog:` in
`.aria.txt`, a `button` per row, the open one `[pressed]`; the iPad's panel is drawn where it stands (on the material's
stand-in), the sheet at the bottom; the glass is Mac only. Demo: six modules
this semester. `RUN` = `scripts/mac-sim-run.sh --demo --appearance light --devices "iPhone 18 Pro,iPad Air 11-inch (M4)"`.

- `nav-list`, `nav-close` (web) the list's rows and order; a tap closes it. `apps/mobile/src/screens/shell/NavControls.tsx#NavControls`
  - `WEB --tap "Seiten und Einstellungen"` → `*.after.aria.txt`: `dialog:` with `button "Heute" [pressed]`, Termine,
    Prüfungen, Anmeldungen, Studium, Lernplan, Karteikarten, Postfach, Mensa, Kontakte & Orte, `button "Module 6"`,
    Einstellungen; no module row. Every `nav-reach` run's `.after.aria.txt` has no `dialog:`.
- `nav-modules` (web; unit for the height and the stored state) the Module row folds and unfolds the semester's modules in place.
  `apps/mobile/src/screens/shell/menuHeight.ts#menuRows`, `apps/mobile/src/state/appStore.ts#createAppStore`
  - `WEB --route /studium/B180 --tap "Seiten und Einstellungen" --tap Module` → `button "Module 6" [expanded]`, then B180
    Jahresabschluss `[pressed]`, B290 Global Strategy, E210 Mikro II, E230 Makro II, S100 Mathe, S220 Quant. Methoden, then
    Einstellungen; `iphone_studium_B180.after.png` the sheet as tall as the list, the chevron down.
  - `npx vitest run apps/mobile/src/screens/shell/menuHeight.test.ts apps/mobile/src/state/appStore.menu.test.ts` (the folded
    list's height; folded at first, kept after a restart).
- `nav-column` (web; unit for a 375 pt phone and the sheet's end) one row per line in every window, the iPhone's sheet too
  (Philip, 18.11.: two to a line above one per line "looks weird"); a capped sheet ends halfway through a line of text (D120).
  `apps/mobile/src/screens/shell/NavControls.tsx#PageMenu`, `apps/mobile/src/screens/shell/menuHeight.ts#sheetHeight`
  - The `nav-list` run with `--viewport ipad-narrow,iphone,ipad`: `*.after.png` one row per line on all three.
  - `npx vitest run apps/mobile/src/screens/shell/menuHeight.test.ts` (the folded list whole on an iPhone SE; on Philip's
    iPhone, an SE, a narrow window and a Pro Max at four text sizes the sheet ends halfway through a line; with rows as drawn
    at AX3 and AX5 too; the foot: a list that fits, one less than a row too tall, one many rows too tall, a row of two lines
    cut through one of them, less than a row of one line left unused; `nameLines.test.ts` for the estimate's lines).
  - `WEB --viewport iphone,ipad-narrow --text-scale <s> --tap "Seiten und Einstellungen" --tap Module` for `<s>` 1, 1.65, 2.35,
    3.12 → `*.after.png` the sheet's lower edge through the middle of a line of text where the list scrolls (in a row of two
    lines through one of them, never between them), under the last row where it
    fits (the harness draws the dividers and the sheet's room above the list at their native heights).
    `apps/mobile/src/screens/shell/useMeasuredRows.ts#useMeasuredRows`, `apps/mobile/src/screens/shell/menuHeight.ts#shownHeight`
  - At 3.12 on `iphone`: "Anmeldungen" and "Einstellungen" break at a syllable inside their rows, no letter past the sheet's
    edge; the names stay whole in `.after.aria.txt` (`button "Anmeldungen"`). `apps/mobile/src/screens/shell/menuHeight.ts#rowLabel`
- `nav-panel` (web for the place, the height and the focus; unit for every window; Mac for the glass, the growth and
  VoiceOver) the iPad's list right above ≡, its right edge on the button's, inside the safe area however the page is scrolled,
  as tall as the list, scrolling inside when taller than the room and then ending halfway through a line, its scroll indicator
  flashed once it has grown (D120), growing only once its rows are drawn (at most 100 ms on the estimate, unseen until then);
  any touch beside it or a window turning compact closes it;
  VoiceOver starts on its first row. `apps/mobile/src/screens/shell/menuPlacement.ts#menuPlacement`,
  `apps/mobile/src/screens/shell/MenuPanel.tsx#MenuPanel`
  - `WEB --viewport ipad --route /studium --scroll 600 --tap "Seiten und Einstellungen"` → `ipad_studium.after.png` the whole list
    in a panel whose foot is 8 pt above ≡ and whose glass ends under Einstellungen, Studium highlighted; the same on `/` with
    `--scroll 400`. The focus (the web's stand-in for VoiceOver's) is in the panel: `document.activeElement` inside `dialog "Seiten"`.
  - `npx vitest run apps/mobile/src/screens/shell/menuPlacement.test.ts` (Philip's 13" iPad; a list taller than the window; a
    sweep of windows and safe areas, Stage Manager sizes included; a panel that scrolls ends halfway through a line on an iPad
    Air in both orientations, folded and unfolded, at four text sizes).
  - `WEB --viewport ipad --text-scale 2.35 --tap "Seiten und Einstellungen" --tap Module` → `ipad.after.png` a panel that
    scrolls, its foot through the middle of a line, every line above it whole. The indicator's flash: Mac only (the web's
    `flashScrollIndicators` does nothing).
  - Unfolding where the modules would lie under the foot scrolls the Module row to the panel's top, or the list to its end.
    `WEB --viewport ipad --text-scale 2.35 --resize 1180x820 --tap "Seiten und Einstellungen" --tap Module` (an iPad Air 11"
    window, whose folded panel already scrolls) → `ipad.after.txt` `# scrollTop: 680` (the Module row 8 pt under the panel's
    top), `.after.aria.txt` `button "Module 6" [expanded]` and the six modules; `ipad.after.png` the modules under the Module
    row. `--tap` scrolls the row into view before it taps, so this proves where the panel ends up, not a tap on the
    half-visible row. `apps/mobile/src/screens/shell/menuUnfold.ts#unfoldOffset`,
    `npx vitest run apps/mobile/src/screens/shell/menuUnfold.test.ts`. The iPhone's sheet doesn't scroll when the modules
    unfold: that needs SwiftUI's `scrollPosition`, which only the Mac can prove.
  - `WEB --viewport ipad --tap "Seiten und Einstellungen" --resize ipad-narrow --resize ipad --name nav-resize` →
    `ipad.after.aria.txt` has no `dialog:` (a window turned compact and back keeps the list closed); the same from
    `--viewport ipad-narrow` with `--resize ipad --resize ipad-narrow` for the sheet. `apps/mobile/src/screens/shell/menuOpen.ts#menuOpenIn`,
    `npx vitest run apps/mobile/src/screens/shell/menuOpen.test.ts`.
- `nav-reach`, `nav-heute` (web) every row opens its page. `apps/mobile/src/ui/navigation.tsx#openPage`
  - `WEB --route <start> --tap "Seiten und Einstellungen" --tap "<label>"`, both viewports, exit 0, the first heading in
    `*.after.aria.txt`: start `/einstellungen` for Termine, Prüfungen, Anmeldungen, Studium, Lernplan, Karteikarten, Postfach,
    Mensa, Kontakte & Orte → `heading "<label>"`, and with `--tap Module` before it `B180 Jahresabschluss`; `/mensa` with `--tap-exact Einstellungen` →
    `heading "Einstellungen"`; `/postfach` (also `/studium`, `/anmeldungen`, `/mensa`, `/kontakte`, `/einstellungen`,
    `/termine`) with `Heute` and `--time 14:00` → `heading "Guten Tag"`.
- `nav-active` (web) the open page's row highlighted. `apps/mobile/src/ui/pages.ts#openInMenu`
  - `WEB --route /mensa --tap "Seiten und Einstellungen"` → `button "Mensa" [pressed]`, no other `[pressed]`; PNG "Mensa" in
    the accent colour.
  - Its highlight is concentric with the panel (iPad, `RADIUS.menu`) or sheet (iPhone, `SYSTEM_RADIUS.sheet`): a capsule, its
    curve parallel to the container's corner. `apps/mobile/src/ui/radius.ts#concentric`. `WEB --tap "Seiten und Einstellungen"`
    → `*.after.png` the "Heute" row; the web draws both corners; the glass is Mac only.
  - `WEB --route /studium/B180 --tap "Seiten und Einstellungen"` → `button "Module 6" [pressed]`, the only one (folded); with
    `--tap Module` → `button "B180 Jahresabschluss" [pressed]`, the only one.
- `nav-everywhere` (web) ≡ on every page of the stack, none on sheets. `apps/mobile/app/(seiten)/_layout.tsx`
  - `WEB --viewport iphone --route <r>` for `/ /termine /pruefungen /anmeldungen /studium /lernplan /karteikarten /postfach
    /mensa /kontakte /einstellungen /aenderungen /unterlagen/neu /studium/B180 /termine/<id>` → `.aria.txt` has `button
    "Seiten und Einstellungen"`; for `/vorname /termin-neu /sitzung /gruppe` it has none.
- `nav-replaced` (web) removed pages land where their content went. `apps/mobile/src/ui/pages.ts#replacedPath`
  - `WEB --viewport iphone --route /unterlagen` → `heading "Studium"`; `--route "/unterlagen/kursseite?folder=module:B180"` →
    `heading "B180 Jahresabschluss"`. `/stundenplan`: `heute.md` › `heute-legacy-link`.
- `nav-deeplink-stack` (web) a deep-linked detail sits on its page. `apps/mobile/src/ui/pages.ts#deepLinkStack`
  - `WEB --route /studium/B180 --tap Zurück` → `*_studium_B180.after.aria.txt` `heading "Studium"`, both viewports.
- `nav-history` (web; the swipe itself Mac) a page opened from ≡ moves to the top of the history, never twice, and back leads
  where the student came from. `apps/mobile/src/ui/navigation.tsx#openPage`
  - `WEB --viewport iphone --time 14:00 --tap "Seiten und Einstellungen" --tap-exact Termine --tap "Seiten und Einstellungen"
    --tap-exact Mensa --tap "Seiten und Einstellungen" --tap-exact Termine --back --expect-aria 'heading "Mensa"' --back
    --expect-aria 'heading "Guten Tag"' --expect-aria-not 'heading "Termine"' --name nav-history` → exit 0, `iphone.after.aria.txt`
    `heading "Guten Tag"`: back from the second Termine leads to Mensa, then to Heute, never to the first Termine.
    `--back` is `router.back()` (`scripts/web-back.mjs`); the browser's Back on the same journey stays on Termine, then lands on
    Heute, so it proves nothing here. A third `--back` fails, `nothing to go back to: / is the first page of the history`: Heute
    has nothing under it.
  - Android keeps its own rule for top-level pages (Philip's decision A107; iOS keeps the history above): a page opened from ≡
    sits directly on Heute, back from it goes to Heute, and back on Heute leaves the app. A link inside a page to a page of ≡
    (Prüfungen's "Prüfungsamt und Hörsäle" to Kontakte & Orte) is a plain push there, so back returns to the page the link is on
    (A120). `apps/mobile/src/ui/navigation.tsx#openPageLink`. On the emulator, by hand (the build and `START` of `unterlagen.md`
    › Android): `START /`, ≡ › Termine, ≡ › Mensa, Android's Back → Heute ("Guten Tag" in `adb shell uiautomator dump`), Back
    again → the launcher in front; `START /`, ≡ › Prüfungen, tap "Prüfungsamt und Hörsäle", Back → Prüfungen, Back → Heute.
    `npx vitest run apps/mobile/src/ui/navigation.test.ts` (both rules per platform, and `openPage` called only from ≡ and Heute).
- `nav-desktop-keys` (web; unit for which press is which) Esc and Alt+Left go back in the Windows app's screens, as the back swipe
  (docs/desktop.md › What the screens do differently). `apps/mobile/src/ui/pageKeys.ts#isBackKey`,
  `apps/mobile/src/ui/usePageKeys.ts#useBackKeys`
  - `WEB --date 2026-11-16 --route /termin-neu --desktop --key Escape --expect-not Hinzufügen` (the cursor is in Titel: Esc
    still closes the empty sheet); `--field Titel --type Probe --key Escape --key Alt+ArrowLeft --expect Hinzufügen` (typed text
    is never dropped); `--field Datum --type 10.12.2026 --key Escape --expect Hinzufügen` (a date field keeps Esc); `--route
    /lernsitzung --desktop --key Escape --expect-not "Welches Konto steht"`; `--route /termine --desktop --tap "Seiten und
    Einstellungen" --expect-aria 'dialog "Seiten"' --key Escape --expect-aria-not 'dialog "Seiten"'` and the PNG still Termine
    (Esc closes ≡'s pages, not the page). Without `--desktop`: `--route /termin-neu --key Escape --expect Hinzufügen` (iOS has no keys).
  - `npx vitest run apps/mobile/src/ui/pageKeys.test.ts` (a held key, other modifiers, typed text, an input method composing, a
    dialog or menu open: nothing).
- `nav-desktop-refresh` (web for the button and its note; unit for the keys; the Windows app for F5, Ctrl+R and that nothing
  reloads, by hand) the Windows app's "Aktualisieren" left of ≡, in the sync note's place while no note is up, a full refresh;
  F5 and Ctrl+R (also with Shift or Ctrl) press it from anywhere (docs/desktop.md › What the screens do differently).
  `apps/mobile/src/screens/shell/RefreshButton.tsx#RefreshButton`, `apps/mobile/src/screens/shell/RefreshButton.tsx#useRefreshKeys`,
  `apps/mobile/src/screens/shell/refreshKeys.ts#isRefreshKey`, `apps/mobile/src/screens/shell/capsule.ts#capsule`,
  `apps/mobile/src/screens/shell/SyncNote.tsx#SheetSyncNote`
  - `WEB --time 14:00 --desktop` → `button "Aktualisieren"` right before `button "Seiten und Einstellungen"`; the PNGs a capsule
    with ↻ and "Aktualisieren" left of ≡. `--tap-exact Aktualisieren` → `*.after.aria.txt` `text: Aktualisiert` in its place.
    Without `--desktop` no `button "Aktualisieren"` there (iOS pulls).
  - `npx vitest run apps/mobile/src/screens/shell/refreshKeys.test.ts` (F5, Ctrl+R, Ctrl+Shift+R, Ctrl+F5; Ctrl and the key in
    R's place on a Cyrillic or Greek layout, the letter R on Dvorak; not AltGr+R, R, F4).
  - A refresh started in a sheet (F5 in a field) shows over the sheet, in the note's place over the pages: the button's spinner,
    then the note; nothing over a sheet otherwise, nor ever on iOS: `npx vitest run apps/mobile/src/screens/shell/capsule.test.ts`.
    In the Windows app (below) or in the export through Playwright, `/termin-neu` with
    `saDesktop=1&saNetwork=slow`, a click in `textbox "Titel"`, F5 → `button "Aktualisieren"` with a spinner, then within 1.2 s
    `progressbar "Lade Unterlagen …"` over the sheet; the same over a page's own sheet (`/termine`, `button "Filter"`).
  - The Windows app (`docs/desktop.md` › Commands, a throwaway `--sa-profile`, `--sa-query="?saDemo=1&saDate=2026-11-16"`):
    F5, Ctrl+R, Ctrl+Shift+R, Ctrl+F5 and Shift+F5 on Heute each start a refresh ("Aktualisiert" beside ≡, a "Von dir" run in
    Einstellungen › Unterlagen und Daten › Aktualisierungen) and keep the page (a value set in it survives); on the first start,
    which has no ≡, they do nothing. Tab reaches the button (a 2 pt ring), Enter presses it.
- `nav-button`, `nav-sheet` (Mac, not run) glass capsule 16 pt (iPhone) / 20 pt (iPad) from the right edge, bottom at the home
  indicator inset less 12 pt, clear of every page's last row; iPhone sheet at one detent with drag indicator, scrolls when
  too tall, never white when pulled up; iPad panel 300 pt wide (wider at the accessibility sizes, `menuWidth`) right above the button, ≡'s tint, a soft shadow.
  `apps/mobile/src/ui/layout.ts#navBar`, `apps/mobile/src/ui/layout.ts#Layout.edge`
  - `RUN --devices "iPhone 18 Pro" --routes "menu=/::tap=Seiten" --name nav-phone` → bottom sheet, one row per line, the
    Module row and Einstellungen visible without scrolling, Heute highlighted.
  - `RUN --devices "iPhone 18 Pro" --routes "menu=/::tap=Seiten|Module" --name nav-unfold` → the sheet grows to the unfolded
    list (one height, no second detent), six module rows.
  - `RUN --devices "iPad Air 11-inch (M4)" --landscape --routes "menu=/::tap=Seiten" --name nav-ipad` → glass panel, 300 pt, one
    row per line, its foot 8 pt above ≡; with `|Module` the list scrolls, half a line at the foot and the indicator flashed.
  - `RUN --devices "iPhone 18 Pro" --routes "termine=/mensa::tap=Seiten|Termine,pruefungen=/mensa::tap=Seiten|Prüfungen,einstellungen=/mensa::tap=Seiten|Einstellungen" --name nav-reach`
    → each shot titled by its page.
  - `RUN --devices "iPhone 18 Pro" --routes "modul=/studium/B180::tap=Seiten" --name nav-modul` → Module highlighted (folded).
  - `RUN --text-size extra-extra-extra-large --devices "iPhone 18 Pro" --routes "menu=/::tap=Seiten" --name nav-xxxl` → one
    page per line, scrolls, nothing cut. With `--landscape` (`--name nav-land`): capped under the status bar, scrolls.
  - `--appearance dark` on the first two: slate tint, deeper shadow.

## Gotchas

- Check the heading in `.after.aria.txt`, not only exit 0: a label matches part of a name (`--tap Studium` would match a module
  "…Studium…"); `--tap-exact` takes the whole name. Rows win over the page underneath (README › Driving conventions).
- Not covered: a 375 pt phone on screen, the Module row's absence without modules, module rows with long wrapping names (the
  demo's six all fit).
