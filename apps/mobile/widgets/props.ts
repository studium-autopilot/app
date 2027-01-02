/**
 * What the app hands each widget per timeline entry. Widget layouts run in a separate JavaScript runtime inside the widget
 * extension and can't import anything, so every text is finished German and every colour is resolved here, for light and dark
 * (the layout picks by `colorScheme`). Values are strings, numbers, booleans, arrays and objects only: no null, no undefined,
 * because the props are stored in the App Group's user defaults.
 *
 * Home-screen texts name a module by its name from the catalog ("BWL · Vorlesung"), the lock screen's by its code ("B110 ·
 * Vorlesung"); never course or assignment titles: those can contain a course's join password and widgets are seen by anyone
 * near the phone.
 */

/** A fill, its 3 pt edge and the text on it. */
export interface Swatch {
  fill: string;
  edge: string;
  text: string;
}

type ColourIndex = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * "deadline", "exam", "uni": event kinds; "m1"–"m6": modules, lecture fill; "o1"–"o6": modules, outlined (exercise, tutorial);
 * "n": a session without a module; "exception": changed or cancelled (warn); "quiet": cancelled for a break or day off.
 */
export type SwatchKey =
  | "deadline"
  | "exam"
  | "uni"
  | "exception"
  | "quiet"
  | "n"
  | `m${ColourIndex}`
  | `o${ColourIndex}`;

export interface SchemeColours {
  card: string;
  text: string;
  muted: string;
  faint: string;
  border: string;
  accentText: string;
  /** The learning category's colour (the Lernen widget's label). */
  learning: string;
  /** Tint of today's column in the week grid. */
  today: string;
  swatches: Record<SwatchKey, Swatch>;
}

export interface WidgetColours {
  light: SchemeColours;
  dark: SchemeColours;
  /** Display serif for dates and metrics. */
  displayFont: string;
}

/**
 * The next deadline or exam: "Nächste Frist", "BWL" (the module's name), "Mi 11.11.", "morgen · 12:00", "läuft" (a period still to
 * open: "ab 15.01."). The title and the lock screen's head come set for their widget (`fit.ts`): a line break between lines, the
 * size in points and how many lines the layout lets them take. A layout reads a missing size as the one it drew before.
 */
export interface DueItem {
  swatch: "deadline" | "exam" | "uni";
  label: string;
  title: string;
  titleSize: number;
  titleLines: number;
  day: string;
  meta: string;
  note: string;
  /** Lock screen, where the label above is missing: "Frist B110", "Prüfung B110", or a central or own title. */
  head: string;
  headSize: number;
  headLines: number;
  /** "in 3 Tagen", "morgen, 12:00", "endet in 2 Tagen" (a period). */
  countdown: string;
  /**
   * "Mi 11.11., 12:00", with "geschätzt" or "Nachholtermin"; "" under a head on two lines, where the countdown line carries the
   * date where it fits ("heute · Mo 23.11."), else the marks.
   */
  stamp: string;
  /** The round lock-screen widget: the module code or the kind on top, days to go ("3", "Tage") or today's time ("12:00", "heute"). */
  code: string;
  dialValue: string;
  dialUnit: string;
  /** One line above the clock: "Frist B110 in 3 Tagen"; a central title only without a module code, and only where it fits ("Frist heute"). */
  inline: string;
  /** The page a tap opens: the event's. */
  route: string;
}

export interface NextProps {
  colours: WidgetColours;
  /** iOS, in the last entry only (`withEnds`): the home-screen widget says this and nothing else. */
  outdated?: string;
  items: DueItem[];
  /** Shown when `items` is empty. */
  empty: string;
}

/**
 * The next session for the lock screen ("Nächste Veranstaltung"): module code and kind, when, room. The lock screen draws in one
 * colour, so the props carry no colours.
 */
export interface ClassItem {
  /** "B110 · Vorlesung", the kind alone without a module. */
  title: string;
  /** "B110", or the kind: the round widget's top line. */
  code: string;
  /** "heute 10:15–11:45", "jetzt bis 11:45", "morgen 08:15–09:45", "Mi 18.11. 10:15–11:45". */
  when: string;
  /** "10:15": the round widget's large line. */
  start: string;
  /** "jetzt", "heute", "morgen", "Mi": the round widget's bottom line. */
  day: string;
  /** "Kupferbau HS 25", "online", or "". */
  room: string;
  /** Room or time differ from the series: shown as "geändert", the one-colour lock screen can't flag it otherwise. */
  changed: boolean;
  /** One line above the clock, the room in its shortest form: "10:15 B110 · HS 21", "morgen 08:15 B110". */
  inline: string;
}

export interface ClassProps {
  items: ClassItem[];
  /** Shown when `items` is empty: "vorlesungsfrei", "Keine Lehrveranstaltungen". */
  empty: string;
}

/** "Lernen": what Heute's Lernen tile says, for the home screen and the lock screen. */
export interface LearnProps {
  colours: WidgetColours;
  /** As `NextProps.outdated`. */
  outdated?: string;
  /** The large line: "25 Min.", "16 Karten" when only cards wait, "geschafft", "nichts eingeplant". */
  value: string;
  /** "16 Karten" under the minutes; "" when the value names the cards or none are due. */
  cards: string;
  /** "noch nichts abgehakt", "10 Min. geschafft", "Für heute geschafft", "30 Min. abgehakt"; "" when the value says it all. */
  progress: string;
  /** Lock screen: "25 Min. · 16 Karten", else the value. */
  line: string;
  /** One line above the clock, whole within ~25 characters: "Lernen: 2:35 · 13 Karten" (`clockMinutes`). */
  inline: string;
  /** Cards due, for the round lock-screen widget. */
  count: string;
  /** The page a tap opens: the Lernplan, or Karteikarten when only cards wait. */
  route: string;
}

export interface SessionRow {
  key: string;
  swatch: SwatchKey;
  time: string;
  title: string;
  /** Room, or the change ("Fällt aus"); "" when unknown. */
  detail: string;
  /** Exception or cancellation: the detail is drawn in the swatch's colour. */
  flagged: boolean;
  struck: boolean;
}

export interface TodayProps {
  colours: WidgetColours;
  /** "Heute", "Morgen", "Mo 16.11." */
  heading: string;
  /** As many as the widget's height holds (`todayRows`), `rowGap` points apart; a layout reads a missing gap as 6. */
  sessions: SessionRow[];
  rowGap: number;
  /** "+ 2 weitere", or "". */
  more: string;
  /** Shown when `sessions` is empty: "vorlesungsfrei", "Keine Lehrveranstaltungen". */
  empty: string;
  deadline: DueItem[];
  noDeadline: string;
}

/**
 * A line of a week box, set by the app (`weekBox.ts`) so the extension never breaks a word itself: "name" (semibold, struck when
 * the session is cancelled), "note" ("Fällt aus" or the cohort's word, bold) or "room".
 */
export interface WeekLine {
  text: string;
  tone: "name" | "note" | "room";
  /** The room after the name on its line (" · HS 25") where no line is left for it; "" for none. */
  after: string;
}

export interface WeekCell {
  key: string;
  swatch: SwatchKey;
  outlined: boolean;
  /** Top to bottom: the module's name as the app's week gives it, then a note or the room; none for a continuation. */
  lines: WeekLine[];
  /**
   * What the layout before 17.11. drew in a box: the module's code or the kind, and the room or "Fällt aus"; both "" for a
   * continuation. The current layout ignores them. They stay so that an installed app which falls back to an older bundle
   * (an emergency launch, an older update published again) still draws its week until it writes its next timeline.
   */
  title: string;
  detail: string;
  /** An exception: its note and room are drawn in the swatch's text colour. */
  flagged: boolean;
  struck: boolean;
  /**
   * Sessions sharing the block, in one box on the neutral fill (`quiet`, framed) that lists them by module (`weekShared.ts`): its
   * `groups` and "+2 weitere" or "+2" (`more`, set as a name is) with what VoiceOver says for it ("2 weitere Termine",
   * `moreLabel`, which the first layout of 18.11. lacks); a shared box's continuation has neither. A layout before 18.11. ignores
   * these and draws the box's `lines` (every group's lines, then `more`) and its `title` (the names).
   */
  shared: boolean;
  groups: WeekGroup[];
  more: string;
  moreLabel: string;
}

/** A module in a shared box: a bar in its swatch's edge down its lines, its name in the swatch's text colour. */
export interface WeekGroup {
  key: string;
  swatch: SwatchKey;
  lines: WeekLine[];
  /** Changed or cancelled: its name in the text colour and its note in the swatch's. */
  flagged: boolean;
  struck: boolean;
}

/**
 * A cell as the app wrote it before 17.11. (the code or the kind as its title, room or "Fällt aus" as its detail, a legend under
 * the grid). The app stores a new layout as it starts and new props only with its next timeline update, so the layout draws these
 * too until then.
 */
export interface OldWeekCell {
  key: string;
  swatch: SwatchKey;
  outlined: boolean;
  title: string;
  detail: string;
  flagged: boolean;
  struck: boolean;
}

export interface WeekDay {
  key: string;
  label: string;
  today: boolean;
  /** One entry per block row: no box, a session's box, or one shared box for the sessions sharing the block. */
  blocks: WeekCell[][];
}

/**
 * No legend of the modules: every box names its own (Philip, 16.11.). `legend` stays an empty list because the layout before
 * 17.11. reads `props.legend.length` and shows a red "Error" box where it is missing (see `WeekCell.title`).
 */
export interface WeekProps {
  colours: WidgetColours;
  /** "Woche" or "Nächste Woche". */
  heading: string;
  /** "KW 46" */
  weekLabel: string;
  /** Start hour of each block row: "8", "10", … */
  hours: string[];
  days: WeekDay[];
  legend: never[];
  empty: string;
}
