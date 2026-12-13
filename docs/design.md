# Design

One calm design, light and dark, that looks like it was made together. Derived from Philip's feedback on the Obsidian edition ("Designsprache Ruhig"); where a native platform pattern does the job, the native pattern wins. Concrete token values live in `apps/mobile/src/ui/`; this doc holds the rules, rationale, and rejected patterns.

## Principles
1. **One glance.** Show what matters today first (≤ ~2 iPad screen heights). Long lists (sessions, new files, own files) show this week/summary on shared pages and link to a dedicated page ("Alle …"), never expanding inline; module folders expand in place as ILIAS's tree (Philip, 06.12.) while keeping initial auto-open ≤ ~12 rows. Rarely needed info goes behind "Modulinfo"; infrequent actions go in `⋯` or long press.
2. **Every fact in one place.** Link instead of duplicating; tint new items where they live rather than repeating a separate news block on the same page (Philip, 06.12.).
3. **No instructions on screens.** No lead paragraphs or explanatory subtitles repeating the title. Only short facts/states, or one sentence in an empty state / lock card (none in sheets).
4. **Rows for homogeneous lists, cards for grouped items.** Hairline-separated rows like iOS Settings.
5. **Highlight what matters now** (next deadline, running item): bigger, tinted, or lead card. If everything is loud, nothing stands out.
6. **Same thing, same look** across screens and devices; reflow with width (stack on phone, columns on iPad), timetable always a grid.
7. **Colour has meaning:** status colours for states, accent for selection / "now" / links / one main action, module colours for modules.
8. **Symbols only when they add meaning** (SF Symbols line style; no emoji).
9. **Tap targets ≥ 44 pt**, text inputs ≥ 16 pt, Dynamic Type respected.
10. **Short German, du-form**, using the Words table below.
11. **Nothing cut that isn't one tap away** (Philip, 09.11., 11.11.: "No '…'"). Titles and meta lines wrap in full; week boxes and calendar chips use shorter whole forms and leave details to their detail sheet.

## Navigation and Layout
- **Floating ≡ button** (bottom right, Liquid Glass, no bottom bar — Philip, 13.11.): opens a glass popover above ≡ on iPad, a height-fitted sheet on iPhone/narrow windows (never full-height opaque detent — Philip, 11.11.). Scrolling lists clipped to overflow end halfway through a line so overflow is obvious; pages pad cleanly above ≡ with no wasted band below.
- **Flat page list** (`ui/pages.ts`): one item per line, active page highlighted (`accentSoft`/`accentText`), collapsible **Module** group (collapsed by default — Philip, 20.11.), **Einstellungen** below a divider (no gear icon — Philip, 11.11.). Choosing a page moves it to the top of history; Heute stays at the bottom.
- **In-page headers (`PageHead`):** no native top nav bar on pages (saves 50–100 pt — Philip, 11.11.). Display serif title under status bar with right-aligned 44 pt actions; detail pages put a compact `‹` chevron on the title line (no standalone back row); sheets keep `SheetBar` ("Abbrechen"/"Fertig", wrapping title below buttons at large text sizes without ellipsis). Every screen name appears once; module titles are `<Code> <Short name>` with full name only under the module screen's title.
- **Search & keyboard:** search lives on its own page (`SearchField` pinned while results scroll — Philip, 12.11.). Keyboard lifts only the focused field, never moving background pages under sheets.
- **iPad width:** single unified scrolling page — **no independently scrolling columns** (Philip, 11.11.) and no master-detail list splits except Einstellungen's sidebar card (Philip, 18.11.). Tabbed panes hold a constant height across tabs so controls never jump (Philip, 11.11.). Heute in iPad landscape fits without scrolling when lists are closed. Never cap pages at a narrow max width with empty margins; balance heterogeneous cards with `Columns`.

## Colours
All colours come from `useTheme()` (`ui/theme.ts`, `palette.ts`, `obsidianPalette.ts`); never hard-code colours. Two sets (each light & dark):
1. **The Obsidian set (default — Philip, 17.11.):** matches the Obsidian template **Elfenbein** (ivory paper / warm near-black, slate accent, template `color-mix` tinting). Smallest OKLab adjustments (≤ 0.02) where needed to keep all text ≥ 4.5:1 and interactive/state controls ≥ 3:1 (WCAG 1.4.11: solid exam chip, `SelectionRing` on chosen segment, lifted dark switch track). Keeps the app's semantic roles across both sets (milestones `good`/`accentText`, amber = overdue/warning).
2. **App-icon cobalt set (opt-in in Einstellungen):** cool paper light, slate night dark (surface chroma ≤ 0.05 light / ≤ 0.025 dark, no pure black). Opaque shaded fills (`theme.tint`), deeper framing lines in dark (`theme.edgeColour`), and two-step luminance separation (`MARK_LUMINANCE`, ≥ 3:1) so adjacent marks distinguish without colour vision.

| Token | Role |
|---|---|
| `bg`, `card`, `surface2` | page, surface, secondary bar/track/pressed surface |
| `border`, `frame`, `borderStrong` | inner hairline, outer card frame (invisible step-only in cobalt dark), button/dashed border |
| `text`, `muted`, `faint` | primary ink, meta/labels, chevrons/minor (all ≥ 4.5:1 on surfaces) |
| `accent`, `accentText`, `accentSoft` | single main CTA fill, links/now/bars, selected/recommended tint |
| `selection`, `onSelection`, `todaySoft` | chosen segment/chip state (quieter than main CTA), today column |
| `good`, `switchOn`, `warn`, `warnBar`, `bad`, `info` | done/ok, on switch, deadline ≤ 7 d / exception, amber bar, exam/error, documents/"neu" |
| `track`, `trackBorder`, `progress` | empty progress track, hairline, neutral share fill |

- **Semantic rules:** categories map consistently (`exam`=`bad`, `deadline`=`warn`, `documents`=`info`, `teaching`/`learning`/`neutral`, never overlapping `accent`). Amber uses yellow fill in light and neutral slate fill + amber frame/ink in dark (avoids muddy brown). Words on tinted fills use `theme.ink` (≥ 4.5:1).
- **Shapes reinforce colour:** calendar chips & mobile dots distinguish kinds by shape (exam = solid/dot, deadline = framed/ring, teaching = tinted+edge/square, event = soft+diamond). Semester phases sit on a dedicated rail above event lanes (exam period = faint band, dashed if estimated; lecture-free = hatched band).
- **Module colours & Week grid:** 6 stable module colours (never amber, red, or event purple). Lecture = filled + left edge; exercise/tutorial/lab = outlined + kind pill; online = dashed + video icon; exception = `warn` fill (break cancellation = neutral muted); future start = dashed muted; never use opacity for state. Every box names its module (no module legend — Philip, 16.11.), prioritising name → change → room → code, breaking German words at ≥ 4-letter syllable joints (`boxLines`), keeping one room format and one hour scale per grid, and grouping ≥ 3 (or tight phone) concurrent sessions in a neutral `ParallelBox`. One neutral `StyleLegend` explains box styles.
- **Semester strip & Window bars:** strip distinguishes lecture/exam (filled), break (hatched), lecture-free (midline), past (hollow outline), and current week (taller + ring) by shape/contrast. Window bars dim the past portion ≥ 3:1 behind today.
- **Widgets:** colours travel in the widget snapshot so palette changes ship via OTA; lock-screen widgets are monochrome iOS-drawn.

## Type, Shape, Spacing and Components
- **Three-level page hierarchy** (Philip, 12.11., 13.11.): (1) **Header** (`PageHead` display serif + full name + single standing headline/line + closing hairline); (2) **Area head** (`AreaHead` serif + optional tinted lead row `DenseRow lead`; wide screens use one unified two-column grid); (3) **Group label** (caps, omitted if redundant with area head or self-naming row). Sheets/details have **one** serif heading only (Philip, 18.11.).
- **Typography:** **Vollkorn LF** (`assets/fonts`, weight 500, lining figures) for display headings/metrics; system font (SF Pro) with Dynamic Type and tabular numerals everywhere else. At AX1+ (`largeText`), remove line clamps, stack compact row states under titles, and widen tiles.
- **Cross-platform icons:** all screens reference SF Symbol names; `apps/mobile/web-shims/materialSymbols.js` maps every used name to bundled Material Symbols (outlined + filled fonts; verified by `expo-symbols.test.mjs`). Android uses platform idioms (`⋮` for `⋯`, `←` for back, Android share, hourglass for waiting).
- **Line breaks & hyphenation (`ui/typeset.ts`):** `Txt` inserts German soft hyphens for words ≥ 12 chars, keeps module codes attached to the following word, and breaks long `_`/`/` filenames (`breakJoints`). Text must never clip, break mid-word unexpectedly, or overflow its frame.
- **Corners (`ui/radius.ts`, AGENTS.md rule 13):** all radii come from `RADIUS`/`SYSTEM_RADIUS`; nested rounded shapes follow concentric curves via `concentric(outer, inset)` or `enclosing(inner, gap)` (Philip, 18.11.).
- **Spacing:** 4 pt scale (`SPACE`) via `useLayout`; horizontal margins respect safe areas; group labels align with the rows' leading edge (`pad`, where a row's symbol or date block starts). A row's title and meta line sit `LINE_GAP` apart in every kind of row; pressed and disabled controls use `PRESSED_OPACITY` and `DISABLED_OPACITY`.
- **Symbol sizes** come from `ICON` (`ui/iconSize.ts`) by role: inline marks, chevrons, symbols in a disc, bare row symbols, header actions, check circles. No shadows on page cards; soft shadows only on floating chrome (sheets, ≡, sync note).
- **Shared component rules:**
  - `DenseRow` (6 rows in half a phone screen): single meta line with coloured state words, folders bold (`600`), files regular (`400`).
  - `Row` / `SettingRow`: one right-side affordance; disabled rows greyed whole and placed below the controlling setting (Philip, 18.11.).
  - `ExamSeasonTimeline`: headed by the next season action (never duplicating row 1 — Philip, 05.12.), inline registration checklist when active, non-overlapping lanes with shape-coded marks on card-coloured halos, dashed = estimated, single `heute` marker.
  - **Inoffiziell (`UnofficialMark` — Philip, 17.11.):** neutral `info` mark with `ⓘ` **only where tapping opens the explanation alert**; non-interactive surfaces (widgets, notifications) spell out `inoffiziell: …`.
  - **Buttons & feedback:** at most one main/recommended CTA per area; verb labels without full stops; empty states = one muted sentence + main button; lock cards show only on rejected password (paused/browser-wait keeps existing data); filters open via header icon sheet; toasts = one sentence for action replies/errors; pull-to-refresh folds into `SyncNoteView` beside ≡ once ILIAS/Alma answer (Windows puts an "Aktualisieren" button there).

## Android Differences
Built from the same shared screens (`One app, one release train`, Philip, 07.12.):
- Never mentions Apple/iOS/iCloud Drive/Files app ("Android" / "dieses Gerät", Google Play eduVPN link, SAF folder row in Einstellungen).
- Top-level pages from ≡ sit on Heute; nested links return to their parent.
- Text selection highlight uses `selection` (≥ 7:1 opaque contrast on Android) with accent cursor/handles.

## Words
| Say | Not |
|---|---|
| **Aktualisieren** (fetch data now) | "Jetzt holen", "Synchronisieren", "Neu laden" |
| **Lehrveranstaltung** (timetable class) | "Veranstaltung" for classes |
| **Veranstaltung** (events: talks, parties, Fachschaft) | |
| **ECTS** | "CP", "Credits", "Leistungspunkte" |
| **Prüfung**, **Prüfungsphase**, **Haupttermin**, **Nachholtermin** | "Klausurtermin", "Klausurphase" |
| **1. Fachsemester**, short **1. FS** | "FS 1" |
| **Gesamtnote**, **Zielnote** | "Notenschnitt", "Wunschnote" |
| **Übungsgruppe**, short **Gruppe 4** | "Gr. 4" |
| **angemeldet** (exams/courses only) | for ILIAS, Alma, or login |
| **verbunden**, **neu verbinden** (ILIAS, Alma) | "Anmeldung prüfen" |
| **Uni-Login**, **Passwort** | "Zugangsdaten", "Uni-Zugang", "Kennwort" |
| **vorlesungsfrei**, **Weihnachtspause** | "Ferien" |
| **Woche** (grid on Heute; **Stundenplan** for Alma data) | "Wochenplan", "Wochenansicht" |
| **Termin folgt** | "noch kein Termin" |
| **inoffiziell** (cohort chat, with ⓘ where tappable) | "Gerücht", "laut WhatsApp", "unbestätigt?" |
| **Deine Angaben** (empty: **Eintragen**) | "Profil", "Personalisieren" |
| **Unterlagen**, **neu**, **neue Fassung**, **Text geändert** | "Dateien", "Materialien", "Update", "aktualisiert" |

All date, number, count, and `" · "` formatting lives in `apps/mobile/src/ui/format.ts` (`count`, `plural`, `joinParts`, `partRuns`; AGENTS.md rule 12).

## Checking a screen
Verify every screen change with simulator screenshots (`scripts/mac-sim-run.sh`) on iPhone and iPad (portrait + landscape, light + dark, demo mode) — Philip judges primarily on iPad Pro 13" landscape:
- **First screen matters most** at default text size (Philip, 11.11.). Obsidian is the floor, not the ceiling (Philip, 12.11.).
- **Screenshot reviews:** keep images as files out of main context; one reviewer subagent loads `frontend-design` first and grades all screens together (1–10, iPad | iPhone) across Hierarchy, Typography, Spacing & density, Color & contrast, Iconography, Consistency & polish, and Clarity (reporting worst screen alongside mean, aiming ≥ 9 on Hierarchy, Spacing & Clarity). Never grade your own changes.
