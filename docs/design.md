# Design

One calm design, light and dark, that looks like it was made together. These rules come from Philip's feedback on the
Obsidian edition (its `docs/design.md`, "Designsprache Ruhig"); where a native iOS pattern does the job, the native pattern wins.
The values (colours, sizes, radii, spacing) and how each component draws them are in `apps/mobile/src/ui/` and the components'
comments; this file keeps the rules, the reasons and what was rejected.

## Principles
1. **One glance.** A screen first shows what matters today. Rare things sit behind a row or a sheet, not further down a long
   page. A screen is at most about two iPad screen heights. A list that grows with the semester (sessions, new files, a
   student's own files) shows on a page it shares only what matters this week, and the rest one tap away on a page of its own ("Alle
   14 Sitzungen", "Weiteres", "Alle 28 neuen Unterlagen", "Eigene Dateien"), never opened in place: that put the rows back on
   the page they were taken from. A module page's folders open in place as ILIAS's tree (Philip, 06.12.), the student's choice
   one folder at a time; what opens by itself stays within about twelve rows, and the growing lists behind it keep their pages.
   What a student looks up once or twice a semester is a page behind the last row ("Modulinfo"), and what they do now and then
   is in the page's ⋯ menu, not a button or a control on the page. A row says what someone picks it by (a file: its name, its
   date, "neu"), the rest is a long press away.
2. **Every fact in one place.** Other screens link to it with a row, they don't copy it. On one page a thing stands once: what
   is new is tinted on its own row where it lies, never listed a second time in a section of news (Philip, 06.12.).
3. **No instructions on screens.** No lead paragraph under a title, no sentences under lists, no subtitles that repeat the title.
   States and facts are fine ("läuft", "noch 103 Tage Vorlesungen", "Orientierungsprüfung 0 / 4"). One sentence is allowed in an
   empty state or a lock card; sheets have none.
4. **Rows for things of one kind, cards for things that belong together.** Hairline-separated rows like iOS Settings.
5. **Highlight what matters now** (the next deadline, what's running): bigger, coloured or in its own card. If everything is
   highlighted, nothing is.
6. **Same thing, same look** on every screen and every device. A component may reflow with width (iPhone stacks, iPad puts
   things side by side); the timetable is always a grid.
7. **Colour has a meaning** (Colours): status colours only for states, the accent for selection, "now", links and the one
   main action, module colours only for modules.
8. **Symbols only when they say something** the title doesn't. SF Symbols (via `expo-symbols`) in the line style, no emoji.
9. **Tap targets ≥ 44 pt**, text inputs 16 pt or larger, Dynamic Type respected.
10. **Short German, du-form**, words from the word list below.
11. **Nothing cut that isn't one tap away** (Philip, 09.11.: nothing shown in ILIAS or Alma may get lost). Titles, meta lines and
    what ILIAS writes under a row wrap in full; a label shrinks a little to fit. No "…" anywhere (Philip, 11.11.: "No '…'"),
    week boxes and calendar chips included: a box shows what fits whole, in a shorter form where one exists (a room as "HS 21",
    a module's title before its subtitle, never only its code; an event as its name without the subtitle), and leaves the rest
    to the sheet a tap opens.

## Navigation
- **≡** sits at the bottom right of every page, on every device, where the hand is: one round glass button (the system's
  Liquid Glass) floating over the content with nothing behind it across the width (Philip, 13.11.: "Black bar at the bottom of
  all screens need to be removed. The hamburger menu can just hover above content"). Text scrolls under it; its tint and soft
  shadow let it read over any row or week box and lift off a card of its own colour. It opens the list of pages: a glass panel
  right above the button on iPad (`MenuPanel`, placed from the numbers that place ≡, `menuPlacement`), a sheet on iPhone and in
  a narrow window. Any touch beside it closes it and goes no further; a window turning between compact and regular width closes
  it for good, so the other form never comes up by itself (`menuOpenIn`).
- **A list longer than its room ends halfway through a line of text** (D120), in the panel and the sheet, so the half line says
  more follows; a list that fits ends under its last row, with no gap and no half row (`shownHeight`). The sheet has one height,
  the list's, and can't be pulled to the full-height detent, where iOS draws a sheet opaque and edge to edge instead of as
  inset glass (Philip, 11.11.: "when I scroll up it becomes larger and solid white"; `sheetHeight`).
- **A page ends above ≡:** at rest ≡ covers none of its text, and a scrolling page ends with its last row just above the button,
  no lower (`pageEnd`; Philip crossed out a band of empty page under Heute, 12.11.). A block that holds its height across tabs
  lets go of the extra once it lies below the screen (`releasedHeight`).
- **The list** is flat, one tap per page, one row per line in every window, as iOS sidebars list their places (Philip, 18.11.:
  the study's pages two to a line above rows one per line "looks weird"); its order is `ui/pages.ts`'s. A module's documents are on
  its page, so Unterlagen has no page of its own. After a divider the row **Module** unfolds the semester's modules in place
  (code and name, wrapping instead of cut), each opening its module screen; it starts folded and stays as the student left it
  (Philip, 20.11.: six module rows were the longest part of the list; of the mock-ups he chose this one). Where they would unfold
  under the iPad panel's foot, the panel scrolls so they show (`unfoldOffset`). A word wider than its row breaks at its
  syllables inside the row, never past its edge (`rowLabel`). After a second divider **Einstellungen**, a page like the others;
  there is no gear (Philip, 11.11.: "Settings doesn't need own icon, can be section in navigation drawer"). The open page, or the
  module of a module screen, is highlighted (`accentSoft`, text in `accentText`). Every page has its own screen; no segmented
  control stands in for a page.
- **History:** a page chosen in the list moves to the top of the history, so back leads to where the student came from and
  no page is in the history twice. Heute is where the app starts and stays at the bottom; choosing it goes back there.
- **No native bar on a page** (Philip, 11.11.: "I dont like the back arrow top left it makes the Page space inefficent"; the
  bar row above a large title cost 50–100 pt). Every page draws its head in the page (`PageHead`): the title in the display serif
  right under the status bar, wrapping rather than cut, small on a phone (Philip, 11.11.: "Header still has empty wasted space on
  most screens"); the page's actions at the right of the title's line, 44 pt targets with their VoiceOver names; where a word of
  the title doesn't fit beside them, the title takes a line of its own under them. Heute's head is its greeting and date, in the
  larger serif because it carries the day. Scrolled, one band in the page colour keeps the status bar readable (`StatusBand`);
  while a sheet is up, it covers a phone's head too, which a full-height sheet's edge would cut in half. Einstellungen is a page
  and has the page head.
- **Sheets keep their own bar** ("Fertig", "Abbrechen"; `SheetBar`). At large text sizes the title takes lines of its own under
  the buttons, as many as it needs, where its words don't fit between them in two lines, counting every word, not only the
  longest: two lines in the row would end in "…". A module code and the word it is bound to count as one, as `Txt` draws them
  ("E210 Mikro" at twice the size: counted apart, it pushed "Fertig" out of the window). The title is the sheet's heading for
  VoiceOver; under the buttons it is read after them, as drawn. The main action takes its own line under "Abbrechen", at the right, where the
  two don't fit side by side (`sheetBarLayout`). A label or title is never cut or shrunk.
- **Back:** the swipe from the left edge on every page. A page opened from ≡ has no back arrow: back is the history. A detail
  page (module, Lernplan of a module, folder, Neue Unterlagen, deck, event, Musterstudienplan) has a small chevron at the start
  of its title's line, not a row of its own ("Zurück" for VoiceOver); a detail opened by a link with nothing behind it goes
  to Heute. No other arrows.
- **The name of a screen appears once**, in its head. A module is named the same wherever it is the page or a row: code and
  short name ("S100 Mathe"); its full name only on its module screen, as the first line under the title. Beside the week a
  module reads as the week's boxes name it (`weekModuleName`): on an iPhone, whose boxes carry no codes, by its short name
  alone. No breadcrumbs, no second heading repeating it, no empty bar above content.
- **Search** is a page of its own, opened by a magnifier among the head's actions ("Suchen"; Philip, 12.11.: a full-width field
  over a page's first card had to go). There the field sits under the title (`SearchField`) and stays where it is while only the
  results scroll under it (`Screen`'s `pinned`), so the field stays in reach. Never in the iPhone's bottom toolbar, where ≡ is.
- **The keyboard** moves a page only to lift the focused field. Every page with a text field sets `Screen`'s `keyboard`: a field
  the keyboard would cover comes up to just above it, and the page moves by that much, no more; a field already in sight leaves
  the page where it is, and a page under a sheet or under the page on top never moves. A page under the status bar therefore
  holds the bar's height as its scroll view's own inset, not as UIKit's adjustment: with the adjustment every keyboard page
  jumped up by the status bar's height. Pinning a head is a layout choice for a short one that should stay in sight while the
  student types, not a keyboard fix: a module's head scrolls with its page.
- Detail screens push (module, folder, event, deck). Forms and the learning session are sheets; the learning session is full
  screen.

## Width
- iPad, landscape and portrait: one page that scrolls as one, or fits. Content may sit side by side inside it (Heute's week
  with the lists beside it, tiles in a row); **no column scrolls on its own**, and no page splits into a list and the selected
  item's detail (Philip, 11.11.: "Mich hat das gestört, wo zwei Spalten nebeneinander waren, die unabhängig voneinander
  scrollbar sind"). The one split is Einstellungen on an iPad, as Apple's Settings has it (Philip, 18.11.): its topics as a
  sidebar card beside the chosen topic's page, both in the page, which scrolls as one. A column beside another that can't show
  all it has shows what fits and names the rest ("4 weitere Fristen", `FitRows`), which opens in place.
- **A pane with tabs keeps one height for all of them**, as Calendar's inspector and Reminders' lists do: what a short tab
  leaves stays inside the pane, under a line that says nothing follows ("Keine weiteren Termine in den nächsten vier Wochen"),
  and nothing outside it moves when the tab changes. Nor does it move when the data changes: a row beside it that may count
  nothing stays, muted, in the words its page uses when empty ("Keine Änderungen", "Keine neuen Unterlagen"), at the height of a
  counted one, and still opens that page.
- **Heute in iPad landscape** fits the screen without scrolling while its lists are closed: the week runs down to the bottom
  margin, ≡ right of it; the lists' column beside it ends on the same line, its notices (Änderungen, Neue Unterlagen, both rows
  whatever they count) in a strip at its foot as wide as the column and just above ≡ (Philip, 18.11.: left of ≡ their right
  edges stood apart from the card's), the tabbed card above them and never under ≡ (`listsFoot`, `Screen.endInside`).
- Never cap content at a max width with empty space next to it. Cards of different heights go into columns of about equal
  length, each at its own height (`Columns`), not rows that stretch a short card or leave a last one beside empty cells; a grid
  in reading order (`TileGrid`) fills its last row's free cell with what follows.
- Lines of running text may wrap at ~90 characters; cards and lists go edge to edge with the page's margin.

## Colours
All colours come from `apps/mobile/src/ui/theme.ts` (the values in `palette.ts` and `obsidianPalette.ts`, what is worked out
from them in `theme.ts`); components never hard-code a colour. There are two colour sets: the Obsidian template's, which every
device starts with (The Obsidian set, below), and the app's own, the cobalt of its icon, a switch in Einstellungen away, which
this section describes first. Each has a light and a dark palette, four looks in all. A component takes its colours from
`useTheme()` and never asks which set is on: where the sets differ in more than values, one helper answers for both
(`tileColours`, `chipColours`, `stripColours`, `windowColours`, `roomColour`).

In the app's own set the accent is the app icon's cobalt.
Light is cool paper: white cards on a page with a trace of blue, navy ink. Dark is a slate night: surfaces that get lighter
from back to front (page < card < `surface2`) and carry only a trace of the accent's blue, text a step off white, no pure
black. Surfaces and text tones stay quiet (OKLCH chroma ≤ 0.05, the dark surfaces ≤ 0.025, never on the warm side), so every
colour on them means something. Clear colour is kept for what it means: one accent for you and now, one colour per category,
state colours for states, a colour per module. The week grid's lecture boxes are where the page is most colourful; bars,
buttons and lists stay neutral and cobalt. In dark a page's words are its brightest things: fills are deep and lines that only
frame or group are muted, so the bright colour on a card is a label, a code or a session's left edge, never its frame.

| Token | Use |
|---|---|
| `bg` | page |
| `card` | card, list, tile |
| `surface2` | bars, segmented control, group header, pressed row |
| `border` | hairline between rows, a grid's lines, a track's edge, a box inside a card |
| `frame` | the line round a surface on the page: card, tile, framed list |
| `borderStrong` | button frame, dashed |
| `text`, `muted`, `faint` | text; meta line and label; chevrons and minor things |
| `accent` | fill of a screen's one main action (and the Studienreise's pin) |
| `accentText` | links, a picked row, ring "jetzt", bars |
| `selection`, `onSelection` | the chosen segment or chip, and its text |
| `accentSoft` | tint for a picked row and "recommended" |
| `todaySoft` | today's column in the week grid |
| `good` | done, passed, connected, registered |
| `switchOn` | a switch's track when on |
| `warn` | deadline, registration, open with a date, when it ends within 7 days (`endsSoon`); timetable exception |
| `warnBar` | amber as a bar: an open window, the exam season's registration bars, a range gone over |
| `bad` | exam, error, failed |
| `info` | documents, "neu", other information |
| `track`, `trackBorder`, `progress` | a bar's empty part, its hairline, and the fill of a bar that only shows a share |

Text, `muted`, `faint` and links stand ≥ 4.5:1 on page, card and `surface2`, and every word stands 4.5:1 on whatever fill it
lies on; edges, marks and a control's state stand ≥ 3:1. The tests hold every pair: `ui/theme.test.ts` (contrast and distance
between colours, in light and dark), `ui/palette.test.ts` (the set's character: quiet surfaces on the blue side, one blue
accent, clear colours without neon, amber's fills and bar), `ui/obsidianPalette.test.ts` and `ui/obsidianContrast.test.ts` (the
Obsidian set), and the helpers that derive colours have tests of their own, for both sets (`chipColours`, `stripColours`,
`windowColours`, `tileColours`, `documentColours`, `planColours`, `phaseColours`; `examColours` in `ui/examSeason.test.ts`).

**A surface on the page is marked once** (`frame`). In light that is a hairline: a white card stands only 1.07:1 on the paper.
In dark it is the fill's step alone: a hairline round every card and tile on top of the step marked each surface twice and laid
a grid of lines over the page. The line is still drawn, in the card's colour, so nothing moves between the schemes. Hairlines
inside a surface keep `border`. A component that lies in a card on one page and on the
page itself on another is told which (`SemesterColumns onPage`).

In dark the accent has two tones: the fill stays a cobalt that carries white text, and links and a picked row's title take its
light tone. A link inside running text is underlined (`Txt underline`).

The full cobalt is for the one main action of a screen. A control that only shows its state (the chosen segment, a chosen chip)
takes `selection`, apart from its track, the card and the pale tint of a recommended button or a picked row beside it, and
quieter than the accent's fill. So a page with a segmented control and a main button has one loud thing, not two.

**Categories** (`theme.categories`; teaching, exam, deadline, learning, documents, neutral): what a thing is about has one
colour on every screen: a tile's label and bar, a date block, a calendar chip. Teaching takes lectures, the semester and its
weeks and interim tests (event kind `uni`); exam Prüfungen and the Prüfungsphase; deadline Fristen and Anmeldungen; learning
Lernplan and Karteikarten; documents Unterlagen; neutral ECTS, Gesamtnote and everything else. Exams share `bad`, deadlines `warn` and documents `info`, so a state and its category never disagree.
The accent is none of them, so a selection never reads as a kind of thing: documents are teal, not blue. Every colour that
means something is clearly a colour (OKLCH chroma ≥ 0.08) and none is neon (≤ 0.18 in dark, where light colours glare first).

**Lines that only frame or group** (a tile's top edge, the frame of an outlined box; `theme.edgeColour`) are the colour itself
in light and a deeper shade of it in dark: a line in a text colour is the brightest thing on a dark card, louder than the label
and the number it frames; six of them over Heute read as a row of lamps. The label keeps the colour, so each tile has one
bright cue.

**Fills** (`theme.tint`) are opaque, so the contrast of the text on them is known. They start from the colour's shade at one
lightness, not the colour thinned: a text colour thinned over the surface turns chalky in light and murky in dark, a shade stays
a colour and makes every lecture box equally heavy, whatever its hue. In dark a week of lecture boxes must not outshine the
page's words: a lecture is a deep block, and the box's colour returns in its edge and code. The share per kind is `TINT`:
`lecture` a lecture's box and a widget's session, `outlined` an exercise's, tutorial's or lab's box, `exception` a changed or
cancelled session, `chip` teaching's calendar chip, a pill's frame and a ring's planned share, `soft` tiles, date blocks, symbol
circles, pills, a module's code block and added text in a diff, `row` a row with something new or changed (`info`, the module
page's tree), under the diff's `soft` marks.

**Amber** is the exception (`WARN_FILL`): pale amber reads beige and deep amber reads brown. So `warn` fills with a yellow in
light. In dark it fills with a slate in the surfaces' hue and amber only writes and frames: a brown or warm-grey slab on the
slate night reads as switched off. A dark amber date block is therefore framed in `warn` (`theme.softFrame`), as the tile where
something waits is. Light's amber marks start from their own amber (`WARN_MARK`): the text amber's shade at a mark's depth was a
caramel. Dark has no amber at the depth of its other marks (a mustard olive, a rust), so its amber marks are the text amber on
the marks' bright step. A bar in light is `warnBar`, not `warn`: an amber deep enough to read on white is a brown as an area.

**Words in a colour on that colour's own fill** (a date block's day, a module's code in its block) take `theme.ink`: the colour
itself where it stands 4.5:1 there, else its hue moved in brightness until it does; the edge, chip and dot beside them keep the
colour itself. A week box's first line has its own rule
(`leadColour`, below).

**Marks** (`theme.marks`, `theme.mark`): bars, cells, timelines and legend swatches that sit side by side part by brightness
first and hue second, so neighbours stay apart without colour vision (Philip, 11.11.: "Farben haben keinen Kontrast"). The text
colours can't: two of them 3:1 apart and both 4.5:1 on a white card leave one near black. Two steps, each ≥ 3:1 from the card
and from each other (`MARK_LUMINANCE`): **strong** for teaching and done, **middle** for everything else; amber changes sides
with the scheme (`markStep`). The marks of one step part by hue only, so where they meet they take their own lane or shape: a
deadline is a frame or a ring, the plan's overdue work in dark an outline (Charts, below). Marks carry no small text; their
words sit beside them.

**Event kinds** (calendar, agenda, widgets) must be told apart at a glance, also in 50 pt chips and without colour vision: each
kind has its **shape** (`chipColours`; Frist and Uni chips stood 1.0:1 apart). Exams solid in a red under a white label;
deadlines a frame in the amber mark; teaching the chip tint with a strong edge; events (talks, student council, mostly optional)
a small diamond on the soft tint. Dark's exam chip is a red deep enough to carry white: the dark exam colour filled was a salmon
slab, brighter than the month's words. Labels take two lines at most at whole words and never end in "…" (`chipText`). The
phone's month draws the same shapes small: exam a filled dot, deadline a ring, teaching a square, event a diamond; the legend
shows the same shapes. The event purple is the darkest of the three kinds: where its hue comes close to the exam red, lightness
keeps the two apart. In the month, today's number sits in a filled `accentText` circle on `todaySoft`; another selected day gets
an `accentText` ring. A period is one bar across its days in the same chip style; where it goes on past the week's edge it is
drawn open (no frame or edge, square corners).

**Phases of the semester** (Termine's month, `ui/monthPhases.ts`, `ui/phaseColours.ts`, `PhaseBand`): an exam period and a time
without lectures are not dates. They are the ground the dates stand on, in a row of their own under the day's number and above
the dates' lanes, never in a lane or a dot slot (Philip, 22.11.: "Klausuren und Semesterferien eindeutig"; the Klausurphase
was a solid red bar like an exam's chip and put an exam's dot on each of its days, a break was a teaching bar, and the weeks
between two lecture periods showed nothing). An **exam period** lies in Prüfungen' faint band in the exam colour, solid while
published and dashed while estimated, so only the dash tells an estimate; a single exam stays the solid red chip or dot on top.
A **time without lectures** (whatever the semester calendar's teaching days leave out, `lectureFreeDays`) is hatched as the
semester strip's break; dashed where only an unpublished semester's calendar frees the day, and an estimated break keeps its
kind's name. One phase a day: an exam period wins over the lecture-free days it lies in. The two part by shape (flat band,
hatched band) and hue. On an iPad the band names itself whole in up to two lines, or not at all (`bandLabel`): a name cut to its
first word named nothing ("Tag", "Christi"); on a phone a thin rail, no name. The legend adds them in the same drawings. In lists
the exam period takes `pencil.and.list.clipboard` (one exam is `pencil.line`) in the exam colour, a lecture-free entry `pause`
in the neutral category colour: in teaching's colour it read as a lecture.

**Module colours** (week grid, code blocks; the module code always stands next to the colour). Six, assigned by module code in
a stable order; from the seventh module on they repeat. Never amber (exceptions), never red (exams), never the event purple.
The dark ones step in lightness as well as hue, so six of them stay apart as edges and labels.

**Week grid** (`GridBox`, `weekBoxes.ts`, `boxContent.ts`, `boxLines.ts`, `weekPlacement.ts`, `parallelLines.ts`):
- **Box styles.** A **lecture** is filled in its module's colour with a left edge in it. Its first line is the text colour in
  light, where the fill and the edge carry the colour and a colour dark enough to read on a pastel is close to navy; in dark it
  is the module's colour, lifted where it is dimmer (`leadColour`), so a box says whose it is in its edge and code and the fill
  stays calm. An **exercise, tutorial or lab** is outlined in the module colour with the kind as a small neutral pill top right.
  **Online** sessions keep their module colour with a dashed edge and a video symbol. An **exception** (cancelled, other room,
  other time) replaces the module colour with `warn`, short bold warning text ("Fällt aus", "HS 9 statt ~~HS 1~~"); cancelled
  titles are struck through. Cancelled because of a break or a free day is not an exception: neutral fill, muted "Fällt aus".
  **Never use opacity for state** (faded means "not started"). A course whose first session comes later has no fill, muted text
  and a dashed edge in `muted`; where its strip beside another session is too narrow for "ab 13.01." whole, it shares that
  session's box.
- **Every box names its module; there is no legend of the modules** (Philip, 16.11.: "There is enough space even on iPhone you
  just have to use the space well"). A box spends its lines in this order (`boxContent`): the name whole (a title in a shorter
  form where one exists), the change or later start, the room, the code, the longer forms of the name, the kind's pill. The
  change stands in the room's place where it says the room; a session moved to another time keeps its room after the time where
  a line is left, in the change's colour where it isn't the usual room. A box beside a box of its own module at the same hour
  puts the kind right after the name, the one thing that tells the two apart. So a narrow box drops the code before the room and
  the room before the name. In dark code and name are one label in the module's colour.
- **Line breaks in a box** are set by the app, never by iOS (`boxLines`): at German syllables where a word is wider than the
  box, each line shrinking a little at most (`SHRINK`), a room only as far as the eye can't see (`UNSEEN`): one room a size
  smaller than the others reads as a mistake. **A word breaks into pieces of four letters at least**, at a compound's joint
  where it can ("Jahres- / abschluss") and at a hyphen of its own. **Shorter pieces**, down to two letters, only in a single box
  of an hour or more and in any shared box, where no set of four-letter pieces fits a name form within the box's width: the box
  takes that before it falls back to the name's first words or the bare code. Never in a single box shorter than an hour. **Never half a word:** no line
  ends a name on a hyphen.
- **At every text size** a box measures what it says at the size it draws it (`gridBoxContent`), and the hours grow and shrink
  with the text (`hourAtSize`), so a box holds as many lines at every size as at the default. What still fits no line goes to
  the sheet, never cut; in a shared box that module goes into "+n" rather than stand under its name as if planned. **The one
  exception to the drawn size:** where nothing names the module at the drawn size, not even its code, the box sets its text at
  the largest size that names its module, never under the default (`BoxContent.size`): every box names its module, and the sheet
  a tap opens has everything at the student's size. A smaller size only there, rather than an empty block of colour, or an
  ellipsis, which the app never draws.
- **A kind is one word everywhere**, as the session sheet says it ("Tutorium", never "Tut" on one iPad and "Tutorium" on
  another).
- **One room form per grid** ("Kupferbau, Hörsaal 21", "Kupferbau, HS 22" and "Neue Aula, Hörsaal 9" side by side read as three
  kinds of place), chosen by the width of the grid's columns, which the device and its orientation set, never by the week
  (`roomStyleFor`): picked by what showed most, every room changed form when a group was chosen. Wide columns write the building
  and "HS"; narrow ones leave out what the hall's number or name says. A box with no line for its room in that form leaves it to
  the sheet. A room is never broken at a syllable: its words move to the next line whole, and only a word wider than the box
  takes the room into a shorter form that keeps it whole (`roomFit`). A set that keeps a number with its word wins; the number
  takes the next line only where the two don't fit together (`roomSet`). "Raum" stands
  only before a room's number. A moved session whose new room fits in no form says "neuer Raum". A room's full form puts the
  building first ("Kupferbau, Hörsaal 21", core's `roomName`).
- **One time scale:** every hour of a grid has one height, as calendars keep (`crowdedScale`; hours of different heights side by
  side read as a misdrawn grid), grown until every box of an hour or more names its module whole, by half at most. A box
  shorter than an hour, or one that would need more than half again, grows nothing: one 45-minute tutorial would make every
  hour taller, and grown alone its hours would stand taller than the rest, which no calendar does. It names its module whole
  where its lines hold it, else by its first whole words, else by its code alone, without the prefix all of its programme's
  codes share where the whole code is wider than the line. On an iPhone rooms never grow the hours: every hour pays for them.
- **Every module has a name its box holds** (Philip, 17.11.: "Topics", "Aspects" or "Banking" alone told nothing): the short
  name fits two lines of the narrowest iPhone's 45 minutes, broken only into pieces of four letters, and reads as German
  students say it (`shortNames`, `docs/study-model.md`).
- **Shared boxes:** three or more sessions at once, or two where each box would be too narrow (a phone), share one neutral box
  (`ParallelBox`), each module under a bar in its colour (the edge a box of its own would have; dots cost the name room), its
  name, then each session's room, on an iPad with the kind ahead (the grey fill doesn't say lecture or exercise). Where lines
  run short, every entry shortens the same way (`parallelLayout`): one entry shortened alone beside the others read as a
  mistake. Sessions of one module as planned share its name; a cancelled, changed or later one stands apart. "+n" counts the
  sessions the box doesn't name and is set as a name is, never as a room: in the room's grey, "+2" read as two more rooms
  (`moreLine`).
- **One line names the box styles the week shows** (`styleLegend`, `StyleLegend`), each as a small box drawn the same way in
  grey: in a module's colour the filled sample read as that module. The outlined one is named by Übung and Tutorium where the
  week has them, and "u. a." for any other kind (Philip, 18.11.: "Übung und Tutorium is not the same"). They share one outline:
  it says "not the lecture", and a style per kind would be a code to learn. On an iPhone, where boxes carry names and no pill,
  the legend stands in sight with the first hours.
- **Today's column** carries a trace of the accent (`todaySoft`: enough to find it, never a grey block; its head's date in
  `accentText`); "jetzt" is a ring in `accentText`. No line for the current time: on the iPad it read as a stray border.
- **The hours** stand left of Monday as bare numbers ("8", "9", "10"; small, tabular, `faint`), each on one line; the gutter
  widens with the text size until the latest hour fits (`hourAxis`; "08" broke into a "0" over an "8", Philip 13.11.: "Looks
  weird").
- Heute's week and the Woche widget follow the same rules.

**Semester strip** (Heute, a module's weeks; `stripColours`): the kinds part by brightness first, hue second (Philip, 11.11.:
"Farben haben keinen Kontrast"). The weeks a semester consists of are filled: lecture weeks at the step nearer the card (at the
strong step the strip was the brightest area on dark Heute), exam weeks at the strong step, the strip's strongest. The weeks
without teaching are lines: a break a hatched box, a lecture-free week a line through its middle and no box (filled, the break
was the strip's strongest cell, for the one week in which nothing happens). A lecture or exam week behind keeps its colour as a
line and loses its fill: a paler green stood too close to the green ahead, so only its place told the two apart. The empty box
is that week's alone: a lecture-free week as an outline read as one that is over. So no two drawings part by hue alone; each
differs from every other in shape or stands 3:1 from it. The plan week is taller, with a ring. The legend uses the same swatches
and names the hollow one "vorbei"; a phone's one-line legend has no room for it, so its Vorlesung swatch shows both, the hollow
half first.

**Window bars** (Anmeldungen, `windowColours`): an open window's bar is the state's colour from today on, and the part behind
today the same hue moved toward the card until the two stand 3:1 apart, the quieter part in both schemes. The legend names the
gone part by its role, "vor heute blasser" ("heller" held in light only).

**Widgets** take the same colours (`widgets/colours.ts`): the app writes them into every widget snapshot and the extension only
reads them, so a palette change reaches installed widgets with an update, as soon as the app has run and written its next
snapshot. Their sessions follow the week grid's rules (`boxContent`, shared boxes, no legend). The lock-screen widgets are drawn
in one colour by iOS. The launch screen and the app icons are native (`app.config.ts`, `assets/`) and change only with a native
build; they are the same in both colour sets.

### The Obsidian set
The default colour set (Philip, 17.11.: "should be Standard Farben wie obsidian. Other Designs can be switched to"): the
Obsidian template's colours in its default design **Elfenbein** (Philip, 13.11.: "exact same colors"), so a student who comes
from the template finds what they know. Colours only: layout, type, shapes and symbols stay the app's. Every device starts with
it, also one that has never chosen; Einstellungen › Darstellung switches to the app's own ("Farben wie das App-Symbol"), and a
stored choice stays. Light is ivory paper under near-white cards, brown-black ink and a slate accent; dark is the same paper at
night: a warm near-black, cream ink, the slate as a deep fill and its light tone for words.

Every value is the template's own (`ui/obsidianPalette.ts`): the design's variables from its snippet
`eba-paper-elfenbein.css`, the module colours and the shares of the `color-mix` rules from `eba-core.css`, Obsidian's own
variable where the template sets none. Each token's source:

| Token | In the template |
|---|---|
| `bg` | `--eba-bg` |
| `card` | `--eba-surface`, `--eba-card-bg` |
| `surface2` | `--eba-surface-2` |
| `border`, `frame` | `--eba-border`; the template frames its cards in both modes |
| `borderStrong` | `--eba-border-strong` |
| `text`, `muted` | `--eba-text`, `--eba-muted` |
| `faint` | `--eba-faint`, adjusted |
| `accent`, `progress` | `--eba-accent`, `--interactive-accent` (Obsidian's switch and progress bar) |
| `switchOn` | `--interactive-accent`, in dark adjusted |
| `accentText` | `--eba-accent-text`, `--text-accent` |
| `onAccent` | `--text-on-accent` |
| `accentSoft` | `--eba-accent-soft` |
| `todaySoft` | `.eba-tagspalte` |
| `selection`, `selectionRing`, `onSelection` | derived |
| `good` | `--eba-good` |
| `warn` | `--eba-warn`, in light adjusted |
| `warnBar` and every amber that isn't a word (`OBSIDIAN_AMBER`) | `--eba-warn` |
| `bad`, event kind exam | `--eba-bad`, `--eba-art-pruefung` |
| `info` | `--eba-info` |
| `track`, `trackBorder` | `--color-base-20`, `--color-base-30`: Obsidian's progress bar |
| event kinds uni, event | `--eba-art-uni`, `--eba-art-event` |
| module colours 1–6 | `--eba-modul-1` … `-6` |
| fills: lecture, outlined, exception, chip, soft (`OBSIDIAN_TINT`) | `--eba-modul-ton`, `--eba-modul-ton-ue`, `.eba-ev.ausnahme`, `.eba-kal-ev`, `.eba-pill` |
| a week box's second line (`roomColour`) | `--eba-ev-raum` |
| tiles, semester strip | `.eba-kachel`, `.eba-wochen i` |

The set has the template's rules as well as its values: fills thin the colour itself over the surface, as the template's
`color-mix` does, where the app's own set shades it; edges and marks are the colour itself in both modes, so neighbours part by
hue and by the shapes and lanes they have in either set; a box's first line is the text colour in dark too; only the deadline's
tile speaks in colour; the strip and the window bars take the template's shares, every week behind faded. Each helper says how
(`tint`, `mark`, `leadColour`, `tileColours`, `chipColours`, `stripColours`, `windowColours`).

**Derived**, where the template has no counterpart: `selection` and its ring, the teaching and learning categories, the neutral
mark, a window bar's part behind today, the widgets' detail line.

**Adjusted**, so that text stays 4.5:1, by the least that reaches it (OKLab ≤ 0.02 from the template's value): `faint` and
light's `warn` as words; bars, marks, fills and a tile's edge keep the template's amber. A word in a colour on that colour's own
tint takes `ink`, as in the app's own set. Dark's switch track, which shows a state, is lifted to 3:1 the same way.

**A control's state stands 3:1** (WCAG 1.4.11) here too, whatever the template draws: the chosen segment or chip, the exam
chip, a switch that is on. The template's tint of the exam chip stood 1.3:1 on the card and a legend's swatch couldn't show it,
so the exam is solid as in the app's own set; the chosen segment's grey stood 1.4:1 from its track, so it takes a ring
(`SelectionRing`).

**Where the template's colour comes before the app's 3:1 rules** (marks, never text):
- the strip's weeks, which stand below 3:1 on the card: the ring round this week and the legend's words carry what the fills
  don't;
- dark's accent as a fill (a main button, a bar, the Studienreise's walked path and done arcs): a main button's white label
  carries it, and a bar shows a share, not a state;
- marks side by side part by hue alone (a chapter strip's done green and overdue amber, teaching's blue and the documents').

**Where the app's own roles stay**, although the template colours the same thing differently (a colour says the same in
both sets, so the set changes values, never what a colour means):
- a milestone is `good` when done and the accent's text tone while open, a passed Orientierungsprüfung slot `good`; the
  template draws both in its amber and its accent. Amber stays "past the regular study time";
- the module page's week band is Heute's strip (lecture weeks filled, weeks behind paler, a ring round this week); the
  template's own band there has this week solid in the accent and the weeks ahead pale;
- a segmented control marks its choice with `selection` and a ring, as a chosen chip does; the template's tab row has the
  chosen tab on the card's colour in a frame;
- a ring's planned arc is the chip tint and its track `border`; an ECTS bar lies on `track`. The template's Studienverlauf
  has a stronger planned arc and dashes on a track of its own;
- the month: today's number sits on the accent's text tone and today's cell on `todaySoft`; chips on days behind and weekend
  cells have no tone of their own;
- the week grid: a weekday's head is `muted` whole (the template writes the weekday in the text colour, the date `faint`),
  the kind's pill in a box the card's colour in a hairline (there: a tint of the text colour, no frame);
- a setting's symbol sits on the `soft` tint (the template's circle is the accent's).

## Type, shape, spacing
- **Levels of a page** (Philip, 12.11.: "no visual hierarchy"; 13.11.: "Es ist immer noch nicht genug Hierarchie da"): a
  long page reads in three levels, set apart by size first, so the eye lands on where a thing stands, then on what is next,
  then on the rest:
  1. the page's **header**: its **title** (display serif, once, `PageHead`), what names it in full right under it (a module's
     full name), then where the thing stands. As one **headline** in the serif at `metric` in the text colour, the facts it
     rests on under it at the body size in `muted`, where that is what the page is opened for (Lernplan's `PlanHeadline`; the
     module page's "Prüfung in 12 Tagen" close to the exam, or its grade, `headlineLeads`). Else as one line at the body size:
     the statement in the text colour, its facts in `muted` (`ModuleStanding`): a fact eleven weeks away set as the page's
     largest words outweighed today's class in the card under it. A state follows as a word in its colour only where it says
     what the page doesn't ("angemeldet", "bestanden"; not "läuft" over a page of this week's classes, `statusInHeader`), and
     what never changes (the exam's form) is not in the line: it broke the line in two on a phone. One headline only (Philip,
     13.11.: "unified into one header"): a second state belongs to the area it is about (the module's plan is the Lernplan's
     first row), and what a student looks up rarely (a module's ECTS, its block, its share of the grade) is a page behind the
     page's last row ("Modulinfo"). No card and no label: its sentences say what they are. On a page with areas below, a
     hairline across the page closes this level.
  2. an **area head** in the serif at `area` size (`AreaHead`; iOS's Title 2 under the headline's Title 1) for each area of a
     long page, starting at the margin where the cards begin, a step further down than a group ("Als Nächstes", "Unterlagen" on
     the module page). The page's one next thing leads its area in a card of its own as a **lead row** (`DenseRow lead`,
     `ModuleNext`): a step larger on every device, an edge in its kind's colour, tinted and framed in it for a deadline or an
     exam within 7 days. Areas side by side stand on **one grid** from the header's rule to the page's end (the module page's
     Überblick and Unterlagen, `ModuleColumns`, only where the window has the room for its text size, `roomSideBySide`, else a
     switch between them, `ModuleParts`): never one split per band of the page, which jogs the gutter and leaves a hole beside a
     short part; the longer part, the tree, in the wider column.
  3. a **group label** in caps over a group of rows inside an area, starting where the rows' text does. A group right under an
     area head that names it has no label, and neither has a group of one row that names itself ("Modulinfo") nor one whose
     first row says the label again; nothing has a serif head and a caps label for the same thing. Under a head that says what
     its rows are, the rows don't say it again (no "neu" under a head of news); they keep what differs ("neue Fassung", "Text
     geändert").
  Rows stay clearly under an area head. Pages that aren't long (a sheet, a detail of one thing) keep `section` for their few
  heads. A sheet or detail of one thing has **one serif**, its title, and no second title in the bar (Philip, 18.11.: a bar
  title, a module line, a serif course title and a serif date were "three competing headers without knowing what is what").
- **Type:** display font for large titles, section headings and metric values: **Vollkorn LF** in `assets/fonts`, loaded at
  runtime with `expo-font` before the first screen, so it ships in an update. It is Vollkorn 5.001 (Friedrich Althausen, OFL) at
  weight 500 with lining figures as the default figures (fontTools instancer, then `pyftfeatfreeze -f lnum`), subset to Latin,
  Greek and symbols; iOS draws other characters from the system font. Everything else: the system font (SF Pro) with Dynamic
  Type. The face, the capitals and colour carry the character, not size: a phone sets the serif sizes smaller (`TYPE`,
  `TYPE_COMPACT`). The hero size is the first start's word mark, its one place above a page's title. At the accessibility sizes
  (AX1 and up, `largeText`) no row title or tile text has a line limit, a compact row puts its state under the title, and tiles
  take twice the width. Numbers are tabular.
- **Symbols where SF Symbols aren't drawn** (the web export, so the Windows app, and Android; Android brief, 04.12.: "own look,
  Android rules"): the app names every symbol by its SF name, and one table, `apps/mobile/web-shims/materialSymbols.js`, names
  the nearest Material Symbol for both, so a symbol added for iOS draws everywhere or fails `expo-symbols.test.mjs`. Android takes
  its own glyph where its users expect one: ⋮ for the ⋯ menu, ← for back (`chevron.backward`; a pager's `chevron.left` stays a
  chevron), its share glyph for share; the web keeps the iPhone's shapes. A `.fill` name draws from Material's filled font, so a
  ticked chapter, a set filter or a warning reads filled as on iOS: the outlined font is a static instance without the `FILL`
  axis, so the filled one is a second file, loaded the first time a filled glyph shows. Weights stay regular, and a glyph keeps
  its size under the system's text size, as an SF Symbol does. Rejected: expo-symbols' own view on these platforms, which takes
  Material names only, loads its font per symbol and never the filled one, and grows its glyph with Android's font scale.
- **Line breaks** (`ui/typeset.ts`, applied by `Txt` to plain text): words of 12 letters or more get soft hyphens where German
  hyphenation allows (the TeX patterns), and the hyphen shows where a line breaks there; a module code stays with the word after it ("B180 Jahresabschluss" never ends a line on "B180"). iOS also
  hyphenates on its own, with the rules of the phone's language (an English iPhone broke "Tutorium-sblatt"); JavaScript can't
  switch that off, so text that must break right in a narrow box sets its lines itself (`ui/boxLines.ts`); a box sized so its
  longest word fits drops the soft hyphens (`Txt hyphens={false}`), so its lines break only between words. A file name joined by
  "_" or "/" breaks after them where a piece of it is wider than its row's line (`breakJoints`).
  **Text fits:** nothing is cut, no word breaks inside, nothing leaves its frame, at every width and text size; `node
  scripts/web-shot.mjs --fit` checks it against `scripts/fit-baseline.json` (`scripts/README.md`).
- **Corners** (`ui/radius.ts`, the only file with radius numbers, by role; lint `studium/radius-token` rejects them elsewhere).
  **A rounded shape inside another follows its curve** (Philip, 18.11.: "Fix border radius feels weird man. Fix for all screens
  add rule"; the ≡ menu's selected row, rounded at 8 inside a ~30 corner, looked pinched): inner radius = outer radius − inset
  (`concentric`), and a frame round a shape = its radius + gap (`enclosing`), as Apple's own UI does. Deep inside a container,
  where the inset is as large as its curve or larger (a button in a card), the shape keeps its own radius: `concentric`'s
  minimum. Inside the system's containers the outer radius is theirs (`SYSTEM_RADIUS`). So: the open page in ≡, the semester
  strip's ring round this week, the segmented control's track round the chosen segment, the week's today column round its
  session boxes. Never round an inner shape less than `concentric` gives: the gap then narrows at the corner, which is what
  looked wrong.
- No shadows on things in the page; what floats over it has a soft one: sheets (native), ≡ and the sync note beside it.
- **Spacing** from a 4 pt scale (`SPACE`), one set of tokens on every page (`useLayout`), iPhone / iPad. Density as Obsidian's
  (Philip, 11.11.): the page margin is never less than the safe area's side (sheet bars keep their buttons inside it too,
  backgrounds run edge to edge). Labels over a group start where its rows' text does, so a card's own label, a group's label and
  the rows share one left edge.

## Components (`apps/mobile/src/ui/`)
Each component's comment says how it draws; these are the rules they share.
- **Meta lines** break only between their parts (`keepParts`): a part is one unit, a long word in it not hyphenated, a number
  kept with the word before it ("Hörsaal 21"); only where the unit fits its line: wider, it breaks between its words, a range
  after its dash, never inside a word.
- **Dense row** (`DenseRow`): the one row of every list where six rows must fit half a phone screen (Heute, Termine, Prüfungen,
  Anmeldungen, Lernplan, Karteikarten, Unterlagen, the module page). One meta line holds the states as coloured words instead of
  pills; the title is never cut, except where the row opens it. In a list of folders and files the folders, where a student goes
  on, are in 600 and everything else in 400 (`lightTitle`): with every row in 600 none stood out. A page's one next thing is a
  **lead row**. Its blocks grow with their text as the labels do (`grownWidth`), the same width in every row, so "18.11." and
  "B180" never break.
- **Row list** (`Row`): on the right exactly one of a button, a chevron, a value, a check (ticking) or a pick (one of several,
  as iOS: a checkmark on the chosen row only); at most two pills, following the title. A row that folds out rows under it has a
  chevron down or up, and VoiceOver hears the state. Framed, under a group label, for lists you act in and the reading lists of
  documents and mail; frameless only inside a card or sheet that frames them already. A row picked for an action ("Auswählen")
  is `selected`. Under a head that names the day a row's meta drops the date, and "heute" where the head says it.
- **Setting row** (`screens/settings/SettingRow`), as Obsidian's Einstellungen: the symbol says the state (`faint` while off or
  empty, the accent while set, `warn` on a problem). Where title and state don't fit on one line (`stateBeside`), the state moves
  under the title, never wrapping into a column at the right. A row that can't be used now (`disabled`) is greyed whole, doesn't
  react, says so to VoiceOver, and stands under the setting that blocks it (Philip, 18.11.: "Greyed out when you can't interact
  with it. Other setting blocking it should be above").
- **Topic list** (`screens/settings/TopicList`, Einstellungen as Apple's Settings, Philip 18.11.): the student's own topic leads
  in a card of its own as iOS's owner card; on the iPad the list is a sidebar card. The symbols are the app's line symbols in
  `muted`, not iOS's white glyphs on coloured squares: seven saturated squares would be the loudest thing on the Obsidian set's
  ivory, outshout the states in `warn` the rows carry, and belong to the system's own settings rather than to an app's
  (principle 8).
- **Channel symbols** (`screens/settings/ChannelIcon`): Instagram's glyph is drawn in the line style, since SF Symbols has no
  brand marks and a camera would read as Fotos. A planned channel is greyed like a row that can't be used, a disturbed one in
  `warn`, and the rows a group folds out name the same in words. Its websites follow in the same column, each with Safari's
  symbol, as every row that opens a page in the browser has. A website's host is never hyphenated and breaks only before a dot
  (`websiteHostLine`): a hyphen in it would read as part of the address.
- **Compact row** (`CompactRow`): the state as **one word** in `muted`; in `accentText` only when something waits for you, in
  `warn` on a problem. Connection rows always have a second line saying what the thing does, or the problem instead.
- **Card**: `card` fill, the `frame` line, label in caps (no symbol).
- **Tile / metric** (`Tile`): label in caps, value in display font, at most one sub-line with new information, optional bar, a
  top edge in its category's framing line. Only the tile where something waits for you is tinted (the next deadline in `warn`
  when it ends within a week).
- **Charts** (Views only, no drawing library; `ProgressBar`, `RangeBar`, `RingGauge`, `SlotMeter`, `GradeScale`,
  `SemesterColumns`, `WeekBox`, `JourneyPath`): planned work is an outline, so a plan with nothing done never reads as a full bar;
  past the regular study time is `warn`, never `bad`.
  Prüfungen' `ExamSeasonTimeline` (the season card at the top): headed by what the season asks next (`seasonAction`: an exam
  today, a registration the student still needs that ends today, an exam tomorrow, else such a registration, running ("2
  Prüfungen nicht angemeldet · noch 6 Tage") or opening ("Anmeldung ab Mo 07.12."), else the next exam), never the list's first
  row again (Philip, 05.12.: "3/10"); in `warn` only while that registration ends within 7 days (`endsSoon`), else in the
  heading's ink. While a window is coming up or open, the card goes on under a hairline with its checklist
  (`RegistrationBlock`): one card for what the season asks, never a second one beside it saying the same; the window line, "n von
  m angemeldet" in `good` once all are, a row per module with the code block and a check at the end, the how-to in `meta`. It
  runs from this month's 1st, or a few days before a period that began earlier, so a running period is drawn whole. Its lanes
  run in time order (`seasonLanes`): each exam period under its card's name and what that card lists ("Haupttermin · 5
  Prüfungen"), its registration window (amber bar) tied by a hairline to its band, a mark for every exam the name counts. What
  lies outside the periods has no name of its own ("Demnächst" is the list right under it): each such date is a lane of its own
  that stands where it falls on the first line where it keeps clear of every bar, hairline, band and name, never on or beside
  them, where it would read as part of a registration or a period. Lanes share a line where names and marks leave room, so a
  phone steps down only where a name or mark would meet the next lane's and an iPad holds the season in one line. A day is a
  dot, as in the legend (ticks read as a barcode): an exam filled, an interim test a ring, the other sitting a hollow square
  ("anderer Termin": shape, not hue, tells it from the ring), a written exam smaller and faint ("geschrieben" only for one the
  student registered for, ticked or has a result for, as its row says), a past one with none of these a faint ring ("vorbei"),
  each on a halo of the card's colour, so it stands 3:1 on the card, a band and a bar alike (`seasonMarks.test.ts`), and an exam
  of the day stands on today's line, never under it (`lineLayers`). Where a band's days would meet (a phone's five exams in two
  weeks), the band draws none and its name counts them: never some, so marks and count agree. A band's edge stands far enough
  outside its first and last day that their dots and today's line keep clear of it. Only a dash says an estimate, on the
  estimated mark itself (a band or a bar), named "geschätzt" in the legend; a window that began before the card's first day is
  drawn open there. Today is one line down to "heute" among the months. A month's name stands right of its hairline and nowhere
  else (moved past "heute" it stood under the wrong weeks, review 06.12.); "heute" stands beside its line where it hides the
  fewest names and leaves out the one it covers, never two or the only one, else on a line of its own under them
  (`seasonAxis`).
  Bars measure quantities in the accent; cells and slots show states in the
  status colours. A chart of bars in a category's colour takes its mark, not the colour itself: across an iPad's card the colour
  itself was the page's heaviest block in light and its brightest in dark. The study plan's marks never take a module's colour
  (`planColours`; Philip, 12.11.: "the visualization isn't clear enough it confuses"): its chapters and its weeks' hours say the
  same states the same way, understood filled and open an outline; overdue is filled where it parts from understood by
  brightness (light) and an amber outline where it can't (dark), so a line says still to do.
- **Pill** (`Pill`): states only, at most two per row, never a word the title already says ("Zwischentest 1 S100 Mathe" has no
  "Zwischentest" pill). If every row has the same value, it belongs in the group header.
- **Inoffiziell** (`ui/unofficial.ts`, `UnofficialMark`; Philip, 17.11.: "Mit Vermerk veröffentlichen, immer neutral … mit kleinem
  Info-Icon"): what the cohort's chat says is shown as it says it, marked by `info.circle` (ⓘ), never as a fact and never louder
  than the official word. A date the chat gave as a whole says "inoffiziell" as its row's state, in `info`, first of its states
  and in place of "geschätzt". The chat's word on a session is no state of the session: it stands with the value it changes. A
  week box writes it bold in its own text colour with a small ⓘ after it, never struck and never amber. A detail (the event, the
  session sheet) has it as a line in words with ⓘ after it, a 44 pt target whose tap opens the system alert "Inoffiziell" /
  "Achtung, inoffiziell: Diese Info ist nicht offiziell bestätigt." with the official word under it where there is one. **ⓘ only
  where its tap explains.** A row that doesn't open the explanation and anything that can't be tapped (widgets, notifications)
  write the word bound to the value, in `info`: "inoffiziell: ab 08:30, HS 21" under the official time (a pill "ⓘ inoffiziell"
  beside the date read as if the whole lesson were unofficial, and its ⓘ opened nothing).
- **Segmented control** (`Segmented`): 2–4 options, no sub-texts; the chosen one on `selection`, never the accent's fill (that is
  the main button's); the others in `muted`, so the chosen label is the strongest in the row. Chips that pick one or several of
  a few (`ChoiceChips`, `ToggleChips`) show their choice the same way, without a frame: a framed tint is the recommended button.
  It switches between views of one list, each with a small count (nothing at 0), or a page's parts in one column (the module
  page's Überblick · Unterlagen, where the count of what is new inside is a badge on the `info` tint, read "4 neu"); never a
  stand-in for a page. **Switching never moves the control** on the screen (Philip, 11.11.: the page jumped when a tab's list
  was shorter): what it switches keeps the tallest height it has had (`useHeldHeight`), and what a shorter list leaves is empty
  page colour at the page's end. A page's parts (the module page's) hold only across the switch, the height the last part had
  (`partHold`): a folder closed or a search typed in the Unterlagen shortens the page at once, and the hold goes once it lies
  below the screen. The same holds for Termine's month and the selected day's list. Where the labels don't fit side by side, the segments stand one under
  the other.
- **Switch** (`SwitchRow`): name, below it muted what currently applies; the whole row toggles; on in `switchOn`, the done green,
  in dark as deep as the accent's fill: dark's text green as a track was the brightest object on Einstellungen.
- **Appearance picker** (`screens/settings/AppearancePicker`): three previews of a page in miniature, in the colour set in use,
  as iOS sets its appearance choices.
- **Pull-down menu**: a choice among a few named options is the native menu (`MenuRow`, `MenuButton`).
- **Buttons** (`Button`): main (accent fill), recommended (accentSoft + accent frame), normal (border), quiet (muted text). At
  most one main or recommended button per area. One size for an action that stands on its own; `small` only inside a row, a bar
  or a group label, still with a 44 pt touch area. Labels: a verb or verb + thing, no full stop ("Aktualisieren", "Neue Karte").
  A label wider than its room takes a second line, centred, and a row of buttons wraps.
- **Footnote** (`Footnote`): a page's closing line, where its facts come from or what they are not; one look and one left edge
  on every page.
- **Empty state**: one sentence in `muted` where the content would be, then the next step as the main button: "Noch keine
  Unterlagen." **Unterlagen aktualisieren**. Never an empty table.
- **Lock card** (`LockCard`): stands in for content that needs the login. After the university refused the stored login it says
  so and offers "Neu verbinden", above the last state. A login that is paused or waits for the browser shows no card: the page
  keeps its data and the refresh line says why it isn't newer (`loginLock`).
- **Filter**: never a section of checkboxes in the page; a filter symbol in the header of the element it filters, opening a
  sheet.
- **Toast**: only in reply to an action or on an error; one sentence, optionally one action button. Progress and results of a
  long action show in the place that started it.
- **Pull to refresh** (`Screen`'s `onRefresh`, `usePull`): a refresh that brought nothing turns the spinner into a cross where it
  spun, in `bad`, a shape so it never rests on colour alone; the spinner and the cross never show together. A refresh of ILIAS
  and Alma folds the spinner once they answered and leaves the rest to the sync note.
- **Sync note** (`SyncNoteView`): a status line beside ≡, not a toast: what a refresh the student asked for still loads, as Mail's
  bar does. An ending sets a mark before the text, a shape as well as a colour (a checkmark, a cross, a warning triangle). It
  covers nothing that ≡'s room at a page's end doesn't already keep clear.
- **Aktualisieren beside ≡** (the Windows app only; `RefreshButton`): where a mouse can't pull, it holds the sync note's place
  while there is no note; F5 and Ctrl+R press it from anywhere.

## Android
Android runs the same screens, built once with every platform and shipped in the same release (AGENTS.md › One app, one release
train, Philip, 07.12.); where it differs, it follows its own rules and never changes how iOS or the web look.
- **Words:** Android names no Apple device or service. This device is "Android" in the device list and "dieses Gerät" in a
  sentence (`deviceWord`); the documents are in the folder the student picked, never iCloud Drive, "Auf meinem iPhone" or the
  Files app; eduVPN's button opens its Google Play page. `labels.android.test.ts` holds them.
- **The folder** is one row in Einstellungen › Unterlagen und Daten: where it is, and a tap picks it again with the setup's
  flow. A folder whose grant went while signed in reads in `warn` there, and a refresh's note names it, since the documents have
  nowhere to go until it is picked again.
- **Back** follows Android's rule for top-level pages (`docs/screens.md` › Navigation): a page from ≡ sits on Heute; a link
  inside a page returns to that page.
- **Symbols:** besides ← for back and ⋮ for a ⋯ menu (Type, shape, spacing › Symbols), a step that waits for another device is
  an hourglass, as ⋯ in a circle would read as a menu there (`waitingSymbol`). The stand-ins for SwiftUI's views (≡'s list, a
  menu button or row) draw iOS's symbols in iOS's columns and sizes: a page row's symbol in a 24 pt column, the Module row's
  colours, count and chevron, a week's time menu as a faint clock at full time.
- **Selected text:** Android draws the selection colour opaque under the text, so the highlight is `selection` (text reads on it
  at least 7:1 in every look) and the cursor and handles keep the accent (`selectionColours`); the accent's text tone under the
  text stood 1.3–2.5:1.

## Words
| Say | Not |
|---|---|
| **Aktualisieren** (fetch data now) | "Jetzt holen", "Synchronisieren", "Neu laden" |
| **Lehrveranstaltung** (lecture, exercise, tutorial in the timetable) | "Veranstaltung" for timetable entries |
| **Veranstaltung** only for events (talks, parties, student council) | |
| **ECTS** | "CP", "Credits", "Leistungspunkte" |
| **Prüfung**, **Prüfungsphase**, **Haupttermin**, **Nachholtermin** | "Klausurtermin", "Klausurphase" |
| **1. Fachsemester**, short **1. FS** | "FS 1" |
| **Gesamtnote**, **Zielnote** | "Notenschnitt", "Wunschnote" |
| **Übungsgruppe**, short **Gruppe 4** | "Gr. 4" |
| **angemeldet** only for exams and courses | for ILIAS, Alma or the login |
| **verbunden**, **neu verbinden** (ILIAS, Alma) | "Anmeldung prüfen" |
| **Uni-Login** (user name and password of the university) | "Zugangsdaten", "Uni-Zugang" |
| **Passwort** | "Kennwort" |
| **vorlesungsfrei**, **Weihnachtspause** | "Ferien" |
| **Woche** (the grid on Heute; **Stundenplan** for Alma's timetable as data) | "Wochenplan", "Wochenansicht" |
| **Termin folgt** (date not known yet) | "noch kein Termin" |
| **inoffiziell** (from the cohort's chat, not confirmed), with ⓘ | "Gerücht", "laut WhatsApp", "unbestätigt?", a name |
| **Deine Angaben** (empty: **Eintragen**) | "Profil", "Personalisieren" |
| **Unterlagen** (documents) | "Dateien", "Materialien" |
| **neu**, **neue Fassung** (a new version of a document) | "Update", "geändert" |
| **Text geändert** (an edited ILIAS page text or description; marked until expanded) | "aktualisiert", "Änderung bestätigen" |

Dates in rows: "Mo 19.10.", the year only outside the current study year ("06.02.2028"). Ranges "19.–25.10.", "12.10. – 06.02.",
times "10:00–12:00". Distance after the date: "heute", "morgen", "in 5 Tagen", separated by " · ". Numbers: "6 ECTS", grades
with a comma ("2,3"), "34 %". All formatting lives in `apps/mobile/src/ui/format.ts`; screens never format dates themselves.
A counted noun takes the singular for one: "1 Termin", "1 neue Fassung", "noch 1 Tag" (`count`, `plural`). The parts of a line
between " · " leave out the ones that are missing, never "Üben · " (`joinParts`; `partRuns` where parts have their own colour).
Hand-built ones fail the lint (AGENTS.md, rule 12).

## Checking a screen
Every screen change ends with simulator screenshots (`scripts/mac-sim-run.sh`) on an iPhone and an iPad (portrait and
landscape), light and dark, in demo mode, and someone looks at them: names once, no instructions, no empty half of the iPad,
colours distinct, nothing cut off, Dynamic Type large still works.

Philip judges the app mostly on an iPad Pro 13" in landscape. Check a changed screen there too, and again after scrolling
where a height comes from the header (`useHeaderHeight` changes under the finger).
- **First screen:** at the default text size the first screen shows what matters, on iPhone and iPad, or the page fails
  whatever its scores (Philip, 11.11.: "How can the current layout score even ok?", over a mean that hid it).
- **The bar:** Obsidian is the floor, not the goal (Philip, 12.11.: "this page in Obsidian wasn't the best so you need to set
  the bar higher"). Where an Obsidian page was weak, the detail pages of professional apps with millions of users are the
  measure.
- **Reviewing many screenshots:** they stay files, out of the main context. One reviewer subagent sees all of them at once
  (consistency shows only to whoever sees everything), loads `frontend-design` first and grades seven categories 1–10,
  iPad | iPhone: Hierarchy, Typography, Spacing & density, Color & contrast, Iconography, Consistency & polish, Clarity. It
  names the worst screen per category beside the mean and aims at 9 in Hierarchy, Spacing & density and Clarity. A re-grade
  gives a new reviewer before and after of the changed screens only; whoever changed a screen never grades it.
