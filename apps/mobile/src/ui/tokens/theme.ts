/**
 * Design tokens: the app icon's cobalt on cool paper in light, on a slate night in dark, or the Obsidian
 * template's colours where the student chose them. Components take colours only from here. Pure data and colour arithmetic;
 * the React hook lives in `useTheme.ts`, the font loading in `fonts.ts`.
 */
import { atLuminance, contrast, luminance, mix, shade } from "./colour";
import { OBSIDIAN_AMBER, OBSIDIAN_ROOM_SHARE, OBSIDIAN_TINT } from "./obsidianPalette";
import {
  CATEGORY_COLOURS,
  EVENT_KIND_COLOURS,
  PALETTES,
  WARN_FILL,
  WARN_MARK,
  colourSetOf,
  moduleColour,
  perLook,
  schemeOf,
  type Category,
  type ColourSet,
  type EventKind,
  type Look,
  type Palette,
  type Scheme,
} from "./palette";

export * from "./palette";

/**
 * How much of a colour's fill (`fillBase`) lies over the surface, for the week grid, chips and soft tints. A lecture
 * in dark is a deep block, not a lit one: a week of boxes must not outshine the page's text, and the box's own colour returns in
 * its edge and its code. Dark's outlined and changed boxes take enough of their fill to stand lighter than the card the week lies
 * in: the fills are mixed over the page, which lies deep under the card.
 */
export const TINT = {
  light: { lecture: 0.5, outlined: 0.12, exception: 0.22, chip: 0.24, soft: 0.16, row: 0.1 },
  dark: { lecture: 0.58, outlined: 0.22, exception: 0.34, chip: 0.36, soft: 0.16, row: 0.09 },
} as const;

export type TintKind = keyof (typeof TINT)["light"];

/**
 * The OKLab lightness every fill starts from. A text colour thinned over a surface turns chalky in light and murky in dark; its
 * shade at one lightness stays a colour: a clear pastel under dark text in light, a deep block under light text in dark. It also
 * makes every lecture box equally heavy, whatever its hue.
 */
const FILL_LIGHTNESS: Readonly<Record<Scheme, number>> = { light: 0.72, dark: 0.55 };

/**
 * A lecture's block in dark starts from a deeper shade and takes more of it. A thin mix of the brighter shade is as deep, but
 * greys toward the page; this keeps the module's hue at the same depth.
 */
const DEEP_LIGHTNESS = 0.46;

function fillBase(scheme: Scheme, colour: string, kind: TintKind): string {
  if (colour === PALETTES[scheme].warn) return WARN_FILL[scheme];
  return shade(colour, scheme === "dark" && kind === "lecture" ? DEEP_LIGHTNESS : FILL_LIGHTNESS[scheme]);
}

/**
 * An opaque tint of `colour` on the page, so text contrast on it is predictable. The Obsidian set thins the colour itself over
 * the surface, as the template's `color-mix` does (`OBSIDIAN_TINT`): its pastels are the template's, not shades at one lightness.
 */
export function tint(look: Look, colour: string, kind: TintKind, base: string = PALETTES[look].bg): string {
  const plain = thinned(look, colour, kind, base);
  // A row's fill is so thin that a blue over the Obsidian set's cream card mixed to grey (#eff0ef): the row read as pressed, not
  // as new. It keeps the thin mix's brightness, so every word's contrast on it stays, and takes its hue from a stronger mix.
  return kind === "row" ? atLuminance(thinned(look, colour, kind, base, ROW_HUE), luminance(plain)) : plain;
}

/** How much of the colour sets a row tint's hue (`tint`); its brightness stays the thin mix's. */
const ROW_HUE = 0.35;

function thinned(look: Look, colour: string, kind: TintKind, base: string, share?: number): string {
  const scheme = schemeOf(look);
  if (colourSetOf(look) === "app") return mix(fillBase(scheme, colour, kind), base, share ?? TINT[scheme][kind]);
  // Amber's fills start from the template's amber, not from the shade of it that writes.
  return mix(
    colour === PALETTES[look].warn ? OBSIDIAN_AMBER[scheme] : colour,
    base,
    share ?? OBSIDIAN_TINT[scheme][kind],
  );
}

/** Small text needs 4.5:1 (WCAG AA). */
const MIN_TEXT = 4.5;

/**
 * A colour as small text on a fill: the colour itself where it stands 4.5:1 there, else its hue moved in brightness until it
 * does (darker in light, brighter in dark). For words in a colour on that colour's own tint: a date block, a module's code.
 */
export function ink(look: Look, colour: string, background: string): string {
  if (contrast(colour, background) >= MIN_TEXT + 0.05) return colour;
  const level = luminance(background);
  const target =
    schemeOf(look) === "light" ? (level + 0.05) / (MIN_TEXT + 0.15) - 0.05 : (MIN_TEXT + 0.15) * (level + 0.05) - 0.05;
  return atLuminance(colour, Math.max(0, Math.min(1, target)));
}

/**
 * The line round a colour's soft fill where the fill can't say the colour: dark's amber fills with a slate (`WARN_FILL`), and a
 * slate block under amber words reads as switched off, so there an amber block (a deadline's date, a changed one's) is framed
 * in its amber, as the tile where something waits is. Null everywhere else: the tint says the colour.
 */
export function softFrame(look: Look, colour: string): string | null {
  return look === "dark" && colour === PALETTES.dark.warn ? colour : null;
}

/**
 * The ring round a chosen segment or chip (`SelectionRing`), in the accent's text tone in both colour sets. A chosen tone alone
 * stands too close to its track: the Obsidian set's under 2:1 (review 17.11.), the cobalt set's 1.4–1.9:1 (polish
 * pass, 13.12.). The ring carries the choice, 3:1 from track, card and the tone inside it.
 */
export function selectionRing(look: Look): string {
  return PALETTES[look].accentText;
}

export type MarkStep = "strong" | "middle";
export type MarkKey = Category | "good" | "warn" | "bad" | "info" | "event";

/**
 * Marks that sit side by side (bars, cells, timelines, legend swatches) part by brightness first and hue second, so neighbours
 * stay apart without colour vision too (Philip, 11.11.: "Farben haben keinen Kontrast"). The text colours can't: two of them
 * 3:1 apart and both 4.5:1 on a white card would leave one near black. Two steps, each 3:1 from the card and 3:1 from the other: `strong`, dark in light mode and bright in dark mode, for teaching and done; `middle` for
 * the rest. Amber changes sides with the scheme: between dark's card and its bright step an amber is a brown (a burnt orange
 * that read as rust on the slate, review o5), so there it takes the bright step, the text amber's own brightness. The marks of
 * one step part by hue, so give them their own lane or shape where they meet. Marks carry no small text; their words go beside
 * them (a legend, a label).
 */
export const MARK_LUMINANCE: Readonly<Record<Scheme, Readonly<Record<MarkStep, number>>>> = {
  light: { strong: 0.06, middle: 0.285 },
  dark: { strong: 0.6, middle: 0.155 },
};

const STRONG_MARKS: Readonly<Record<Scheme, readonly MarkKey[]>> = {
  light: ["teaching", "good"],
  dark: ["teaching", "good", "deadline", "warn"],
};

export function markStep(key: MarkKey, scheme: Scheme): MarkStep {
  return STRONG_MARKS[scheme].includes(key) ? "strong" : "middle";
}

/**
 * `colour` at a mark step: for marks of things without a category, such as a module's colour. The Obsidian set's marks are its
 * colours as they are: there the template's colours come before the steps (Philip, 13.11.: "exact same colors"), so its
 * neighbours part by hue and shape.
 */
export function mark(look: Look, colour: string, step: MarkStep): string {
  return colourSetOf(look) === "obsidian" ? colour : atLuminance(colour, MARK_LUMINANCE[schemeOf(look)][step]);
}

/** A framing line's luminance in dark: 3:1 on the page, the card and today's column, and under every label's brightness. */
const EDGE_LUMINANCE = 0.18;

/**
 * A colour as a line that only frames or groups: a tile's top edge, the frame of an outlined box. The colour itself in light;
 * a darker shade of it in dark, where a line in a text colour is the brightest thing on the card and louder than what it frames.
 * The Obsidian set draws the colour itself in dark too, as the template's week does.
 */
export function edgeColour(look: Look, colour: string): string {
  return look === "dark" ? atLuminance(colour, EDGE_LUMINANCE) : colour;
}

/** The least luminance of a week box's first line in dark: a clear step above `muted`, the line below it. */
const LEAD_LUMINANCE = 0.58;

/**
 * The first line of a week box (a module's code above its room), the same on a lecture's block and an outlined box. In dark it
 * is the module's colour, lifted where it is dimmer than the line below, so the line in colour leads. In light it is the text
 * colour: there the fill and the edge carry the module's colour, and a colour dark enough to read on a pastel is close to navy.
 * The Obsidian set writes it in the text colour in dark too, as the template does.
 */
export function leadColour(look: Look, colour: string): string {
  if (look !== "dark") return PALETTES[look].text;
  return luminance(colour) >= LEAD_LUMINANCE ? colour : atLuminance(colour, LEAD_LUMINANCE);
}

/**
 * A week box's second line (room, kind) for a session as planned. On a lecture's block (`filled`) light writes it in the text
 * colour, since muted text misses 4.5:1 on a pastel; everywhere else it is muted. The Obsidian set has one tone for both, the
 * template's (`OBSIDIAN_ROOM_SHARE`).
 */
export function roomColour(look: Look, filled: boolean): string {
  const { text, muted } = PALETTES[look];
  if (colourSetOf(look) === "obsidian") return mix(text, muted, OBSIDIAN_ROOM_SHARE[schemeOf(look)]);
  return filled && look === "light" ? text : muted;
}

function markColours(look: Look): Readonly<Record<MarkKey, string>> {
  const { good, bad, info, faint } = PALETTES[look];
  const event = EVENT_KIND_COLOURS[look].event;
  // The Obsidian set: the colours themselves (`mark`), amber as the template has it; a neutral mark is the template's `faint`,
  // its colour for what is done or belongs to no module (the muted text as a bar would be the heaviest mark of all).
  if (colourSetOf(look) === "obsidian") {
    const amber = OBSIDIAN_AMBER[schemeOf(look)];
    return { ...CATEGORY_COLOURS[look], deadline: amber, neutral: faint, good, warn: amber, bad, info, event };
  }
  // Every mark is its text colour's shade, light's amber marks excepted: they have their own start (`WARN_MARK`).
  const scheme = schemeOf(look);
  const warn = scheme === "light" ? WARN_MARK : PALETTES[look].warn;
  const base: Record<MarkKey, string> = { ...CATEGORY_COLOURS[look], deadline: warn, good, warn, bad, info, event };
  const entries = (Object.keys(base) as MarkKey[]).map(
    (key) => [key, mark(look, base[key], markStep(key, scheme))] as const,
  );
  return Object.fromEntries(entries) as Record<MarkKey, string>;
}

export const MARK_COLOURS = perLook(markColours);

export const SPACE = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;

/** The most a box's line may shrink to fit where the estimate was short: unseen, unlike half a size. */
export const SHRINK = 0.88;

/** The gap between a row's title and its meta line, in every kind of row. */
export const LINE_GAP = 2;

/** How a control shows that it is pressed or can't be used now: one value each, on every screen. */
export const PRESSED_OPACITY = 0.6;
export const DISABLED_OPACITY = 0.4;

export { RADIUS } from "./radius";

/**
 * Display serif for large titles, section headings and metric values: Vollkorn LF (`assets/fonts`, loaded by `useAppFonts`
 * before the first screen), Vollkorn Medium with lining figures. Everything else is the system font.
 */
export const DISPLAY_FONT = "VollkornLF-Medium";

export const TYPE = {
  section: 20,
  /**
   * The head of an area of a long page (the module page's "Als Nächstes", "Unterlagen"): a clear step under the page's title and
   * its headline (`metric`: "Prüfung in 88 Tagen") and well above a row's title, so a page reads in three levels (title and
   * headline, areas, rows).
   */
  area: 22,
  metric: 28,
  body: 17,
  /** The title of a dense list's row (`DenseRow`, the tiles of Heute and Kontakte): six rows fit half a phone screen. */
  dense: 15,
  meta: 13,
  small: 12,
  /** Tracked capitals of tile and group labels; capitals read about a point larger than lower case. */
  caps: 11,
  /** A module's code in a phone's month and in the semester planner: read at a glance, the day's list has it in full. */
  mini: 10,
  display: 34,
  /** The first start's first words (`Opening`). */
  hero: 56,
  /** A poster's one sentence (`Poster`), in the system face at its heaviest. */
  poster: 68,
  /** The native large title of a page. */
  largeTitle: 34,
} as const;

/**
 * Phones set the serif sizes smaller, so a phone's first screen isn't six big numbers: the face, the capitals and colour carry
 * the character, not size. The large title fits "Donnerstag, 12. November" on a 393 pt phone. A page's title (`title`) is
 * smaller still: it names the page and carries nothing else (Philip, 11.11.: "Header still has empty wasted space"), one step
 * above the serif inside a page (`metric`, a card's "Tag 407") so it still reads as the page's name; Heute's greeting keeps
 * `display`.
 */
export const TYPE_COMPACT = {
  section: 18,
  area: 18,
  metric: 22,
  display: 28,
  largeTitle: 30,
  title: 24,
  hero: 44,
  poster: 46,
} as const;

/** The display serif's line height: Vollkorn's ascenders and descenders need about 1.3 em. */
export const displayLineHeight = (size: number) => Math.round(size * 1.3);

/** Thickness of a tile's top edge in its category's colour (`edgeColour`). */
export const CATEGORY_EDGE = 3;

export const TAP = 44;

export interface Theme {
  /** The colour set in its scheme: what colour helpers outside the theme take (`chipColours`). */
  look: Look;
  scheme: Scheme;
  colourSet: ColourSet;
  colors: Palette;
  categories: Readonly<Record<Category, string>>;
  /** Colours of marks that sit side by side, by brightness first (`MARK_LUMINANCE`). */
  marks: Readonly<Record<MarkKey, string>>;
  eventKinds: Readonly<Record<EventKind, string>>;
  moduleColour(index: number): string;
  tint(colour: string, kind: TintKind, base?: string): string;
  /** `colour` as small text on `background` (`ink`). */
  ink(colour: string, background: string): string;
  /** The line round `colour`'s soft fill, where it needs one (`softFrame`). */
  softFrame(colour: string): string | null;
  /** The ring round a chosen segment or chip (`selectionRing`). */
  selectionRing: string;
  mark(colour: string, step: MarkStep): string;
  /** `colour` as a line that frames or groups (`edgeColour`). */
  edgeColour(colour: string): string;
  /** A week box's first line for a module's `colour` (`leadColour`). */
  leadColour(colour: string): string;
  /** A week box's second line, on a lecture's block (`filled`) or an outlined box (`roomColour`). */
  roomColour(filled: boolean): string;
}

export function themeFor(look: Look): Theme {
  return {
    look,
    scheme: schemeOf(look),
    colourSet: colourSetOf(look),
    colors: PALETTES[look],
    categories: CATEGORY_COLOURS[look],
    marks: MARK_COLOURS[look],
    eventKinds: EVENT_KIND_COLOURS[look],
    moduleColour: (index) => moduleColour(look, index),
    tint: (colour, kind, base) => tint(look, colour, kind, base),
    ink: (colour, background) => ink(look, colour, background),
    softFrame: (colour) => softFrame(look, colour),
    selectionRing: selectionRing(look),
    mark: (colour, step) => mark(look, colour, step),
    edgeColour: (colour) => edgeColour(look, colour),
    leadColour: (colour) => leadColour(look, colour),
    roomColour: (filled) => roomColour(look, filled),
  };
}
