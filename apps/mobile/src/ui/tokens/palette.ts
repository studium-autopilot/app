/**
 * The colours as data: the app icon's cobalt on cool paper in light, on a slate night in dark, and the clear
 * colours of categories, event kinds and modules; beside them the Obsidian template's set (`obsidianPalette.ts`), which every
 * device starts with, the cobalt set a switch in Einstellungen away. What is worked out from them (tints, inks, marks) is in `theme.ts`, which hands all of
 * this on; import from there.
 */
import { withAlpha } from "./colour";
import { OBSIDIAN_CATEGORIES, OBSIDIAN_EVENT_KINDS, OBSIDIAN_MODULES, OBSIDIAN_PALETTES } from "./obsidianPalette";

/**
 * Light or dark: the palette, and which way the brightness rules go (marks, strips, fills). Both follow one idea: quiet surfaces
 * with a trace of the accent's blue, and clear colour kept for what it means (categories, modules, states).
 */
export type Scheme = "light" | "dark";

/** Whose colours: the app's own (the cobalt of its icon), or the Obsidian template's (`obsidianPalette.ts`). */
export type ColourSet = "app" | "obsidian";

/**
 * The colours of a device that has no choice stored, and of whatever draws before the store has loaded: the template's (Philip,
 * 17.11.: "should be Standard Farben wie obsidian. Other Designs can be switched to"). The device value's default
 * (`DEVICE_DEFAULTS` in `data/deviceRepo.ts`) is the same.
 */
export const DEFAULT_COLOUR_SET: ColourSet = "obsidian";

/**
 * A colour set in a scheme: the key of every table of colours. The app's own set keeps the scheme's name, so "light" and "dark"
 * are looks too. What depends on brightness alone asks `schemeOf`.
 */
export type Look = Scheme | "obsidianLight" | "obsidianDark";

export const LOOKS: readonly Look[] = ["light", "dark", "obsidianLight", "obsidianDark"];

export function lookOf(scheme: Scheme, colourSet: ColourSet): Look {
  if (colourSet === "app") return scheme;
  return scheme === "light" ? "obsidianLight" : "obsidianDark";
}

export function schemeOf(look: Look): Scheme {
  return look === "dark" || look === "obsidianDark" ? "dark" : "light";
}

export function colourSetOf(look: Look): ColourSet {
  return look === "light" || look === "dark" ? "app" : "obsidian";
}

/** A table with one entry per look, each worked out once. */
export function perLook<T>(make: (look: Look) => T): Readonly<Record<Look, T>> {
  return {
    light: make("light"),
    dark: make("dark"),
    obsidianLight: make("obsidianLight"),
    obsidianDark: make("obsidianDark"),
  };
}

/**
 * What a thing is about. Each category has one colour on every screen: a tile's label and bar, a date block, a calendar chip;
 * a tile's top edge is that colour as a framing line (`edgeColour`). Exams share `bad`, deadlines `warn` and documents `info`,
 * so a state and its category never disagree.
 * Documents are teal, not blue: blue is the accent, and a selection must never read as a kind of thing.
 */
export type Category = "teaching" | "exam" | "deadline" | "learning" | "documents" | "neutral";

export const CATEGORY_COLOURS: Readonly<Record<Look, Readonly<Record<Category, string>>>> = {
  light: {
    teaching: "#137738",
    exam: "#b71920",
    deadline: "#9c5902",
    learning: "#763ebd",
    documents: "#09707f",
    neutral: "#4d586c",
  },
  dark: {
    teaching: "#82d399",
    exam: "#f06b68",
    deadline: "#f8bb5e",
    learning: "#c895ee",
    documents: "#50bdcb",
    neutral: "#b0b8c6",
  },
  obsidianLight: OBSIDIAN_CATEGORIES.light,
  obsidianDark: OBSIDIAN_CATEGORIES.dark,
};

export interface Palette {
  bg: string;
  card: string;
  surface2: string;
  /** A hairline inside a surface or on the page: between rows, a grid's lines, a track's edge. */
  border: string;
  borderStrong: string;
  /**
   * The line round a surface that lies on the page (a card, a tile, a framed list). Light draws it: a white card stands only
   * 1.07:1 on the paper. In dark the fill's step marks the surface, and a line on top would mark it twice, so the line takes
   * the card's colour. A box inside a card keeps `border`.
   */
  frame: string;
  text: string;
  muted: string;
  faint: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  /** Today's column in the week grid: a trace of the accent, so the column reads as today without turning into a block. */
  todaySoft: string;
  /** Text on an `accent` fill. */
  onAccent: string;
  /**
   * The chosen one of a few (a segment, a chip): the accent as a tone of the surface. The full `accent` fill is for the one main
   * action of a screen; a control that only shows its state must not compete with it.
   */
  selection: string;
  /** Text on a `selection` fill. */
  onSelection: string;
  good: string;
  /**
   * A switch that is on: its track under the white thumb. Light's is `good`. Dark's `good` is a text colour, and as a track it
   * was the brightest object on Einstellungen (review o3): the track is its hue as deep as the accent's fill, which carries
   * the thumb 4.5:1 and stands 3:1 on the card.
   */
  switchOn: string;
  warn: string;
  /**
   * Amber as a bar: an open window, a range gone over. Light's text amber is deep enough to read on white, and an amber that
   * deep is a brown as an area: its bar is the amber mark's hue (`WARN_MARK`), as light as still stands 3:1 on the card, on a
   * track and beside an exam period's band. Dark keeps `warn`, a clear amber on the night.
   */
  warnBar: string;
  bad: string;
  info: string;
  /**
   * A bar's track and its hairline, and the fill of a bar that only shows a share (`ProgressBar`, `RangeBar`). The app's own
   * set lays a track a step above the card and fills it in the accent's text tone. The Obsidian set has the template's: a
   * groove under the card's level in dark, filled in the accent itself.
   */
  track: string;
  trackBorder: string;
  progress: string;
  /**
   * The first start's stage and the head of the guide "KI-Assistent verbinden": a deep field of the accent's hue that carries
   * pieces of the app as cards. Dark stands under the page's level, so the cards on it stay the brightest thing.
   */
  stage: string;
  onStage: string;
  onStageMuted: string;
  /** The steps still to come, on the stage. */
  stageTrack: string;
}

/** Cool paper: white cards on a page with a trace of blue, navy ink, the icon's cobalt for everything that can be tapped. */
const LIGHT: Palette = {
  bg: "#f4f7fb",
  card: "#ffffff",
  surface2: "#ebeff5",
  border: "#dbe0e9",
  borderStrong: "#b6becc",
  frame: "#dbe0e9",
  text: "#172137",
  muted: "#4d586c",
  faint: "#626c7d",
  accent: "#1b56ca",
  accentText: "#1b56ca",
  accentSoft: withAlpha("#1b56ca", 0.12),
  todaySoft: withAlpha("#1b56ca", 0.05),
  onAccent: "#ffffff",
  selection: "#b8ccf2",
  onSelection: "#093690",
  good: "#02764c",
  switchOn: "#02764c",
  warn: CATEGORY_COLOURS.light.deadline,
  warnBar: "#c87400",
  bad: CATEGORY_COLOURS.light.exam,
  info: CATEGORY_COLOURS.light.documents,
  track: "#ebeff5",
  trackBorder: "#dbe0e9",
  progress: "#1b56ca",
  stage: "#172a52",
  onStage: "#ffffff",
  onStageMuted: "#bccaea",
  stageTrack: "#3d5385",
};

/**
 * A slate night: surfaces that get lighter from back to front and carry only a trace of the accent's blue, so a module's or a
 * category's colour and the accent stand apart from them; text a step off white. The page lies deep enough under the card
 * (1.17:1) that the card's fill alone marks it (`frame`). The accent fill stays a cobalt that carries white text; links and
 * selected labels take its light tone (`accentText`).
 */
const DARK: Palette = {
  bg: "#0d1118",
  card: "#1d212b",
  surface2: "#272c36",
  border: "#363b45",
  borderStrong: "#525864",
  frame: "#1d212b",
  text: "#eceef4",
  muted: "#b0b8c6",
  faint: "#8d95a6",
  accent: "#2a66dc",
  accentText: "#95bbff",
  accentSoft: withAlpha("#95bbff", 0.18),
  todaySoft: withAlpha("#95bbff", 0.07),
  onAccent: "#ffffff",
  selection: "#2a4a88",
  onSelection: "#eceef4",
  good: "#6cd5ad",
  switchOn: "#008663",
  warn: CATEGORY_COLOURS.dark.deadline,
  warnBar: CATEGORY_COLOURS.dark.deadline,
  bad: CATEGORY_COLOURS.dark.exam,
  info: CATEGORY_COLOURS.dark.documents,
  track: "#272c36",
  trackBorder: "#363b45",
  progress: "#95bbff",
  stage: "#060a14",
  onStage: "#eceef4",
  onStageMuted: "#b0b8c6",
  stageTrack: "#33405c",
};

export const PALETTES: Readonly<Record<Look, Palette>> = {
  light: LIGHT,
  dark: DARK,
  obsidianLight: OBSIDIAN_PALETTES.light,
  obsidianDark: OBSIDIAN_PALETTES.dark,
};

/** Event kinds in the calendar, agenda and widgets; deadlines use `warn`. Teaching ("uni") is the teaching category. */
export type EventKind = "exam" | "uni" | "event";

/** The event purple is the darkest of the three: where its hue comes close to the exam red, lightness keeps the two apart. */
export const EVENT_KIND_COLOURS: Readonly<Record<Look, Readonly<Record<EventKind, string>>>> = {
  light: { exam: CATEGORY_COLOURS.light.exam, uni: CATEGORY_COLOURS.light.teaching, event: "#741174" },
  dark: { exam: CATEGORY_COLOURS.dark.exam, uni: CATEGORY_COLOURS.dark.teaching, event: "#a959c1" },
  obsidianLight: OBSIDIAN_EVENT_KINDS.light,
  obsidianDark: OBSIDIAN_EVENT_KINDS.dark,
};

/**
 * Module colours 1–6 (blue, teal, violet, sky, green, pink); never amber, red or the event purple. The dark ones step in
 * lightness as well: six hues between green and pink alone would come too close as edges and labels.
 */
export const MODULE_COLOURS: Readonly<Record<Look, readonly string[]>> = {
  light: ["#1467c2", "#087970", "#735cc7", "#0c8bbb", "#398533", "#b73c7c"],
  dark: ["#539af2", "#46baad", "#bb9ef9", "#80d9f7", "#8ddc7c", "#ed7db2"],
  obsidianLight: OBSIDIAN_MODULES.light,
  obsidianDark: OBSIDIAN_MODULES.dark,
};

/** Colour index 1–6 (as `moduleColours` assigns), 0 for "no module": the neutral `faint`. */
export function moduleColour(look: Look, index: number): string {
  if (index <= 0) return PALETTES[look].faint;
  const list = MODULE_COLOURS[look];
  return list[(index - 1) % list.length] ?? PALETTES[look].faint;
}

/**
 * Amber is the one hue whose character changes with lightness: pale it has to turn yellow or it reads beige, deep it is brown.
 * So a deadline fills with a yellow in light. In dark it fills with a slate in the surfaces' hue, a lifted surface, and amber
 * only writes and frames: a brown or warm-grey slab on the slate night reads as switched off. The app's own set only: the
 * Obsidian set thins its amber over the surface, as the template does.
 */
export const WARN_FILL: Readonly<Record<Scheme, string>> = { light: "#f2c502", dark: "#66708a" };

/**
 * What light's amber marks start from (`theme.marks`), for the same reason: the text amber is too grey for an area (its mark
 * was a caramel), so the mark starts from the same hue at full colour. Dark needs no start of its own: no amber survives at
 * the depth of its other marks (an olive, a rust), so its amber marks are the text amber on the marks' bright step.
 */
export const WARN_MARK = "#f08c00";

/** What dims the page under Android's own action sheet and prompt, as Material's scrim does, in light and dark alike. */
export const SCRIM = "rgba(0, 0, 0, 0.32)";

/**
 * On a field of a page's own deep colour (Heute's Plakat: a module's colour at its darkest), the same in both schemes: words in
 * `ink`, a plate of `paper` with `print` on it, a change or a deadline in `amber`. A field is dark enough for them
 * (`contrast.test.ts`).
 */
export const ON_FIELD = { ink: "#fffdf8", paper: "#fffdf8", print: "#2a2119", amber: "#f0c06a" } as const;
/** The luminance a colour is taken down to as a field (`atLuminance`), by scheme. */
export const FIELD_LUMINANCE: Readonly<Record<Scheme, number>> = { light: 0.084, dark: 0.045 };
