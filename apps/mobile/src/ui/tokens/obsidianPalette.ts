/**
 * The colours of the Obsidian template the app replaces, in its default design "Elfenbein": the second colour set, for students
 * who come from the template and want what they know (Philip, 13.11.: "exact same colors"). Every value here is the template's
 * own: surfaces, text, accent, states and event kinds from `eba-paper-elfenbein.css`, the module colours and the shares of its
 * `color-mix` rules from `eba-core.css`. What the template has no counterpart for is worked out from these and says "derived";
 * a text colour that missed 4.5:1 is moved the least that reaches it and says "adjusted".
 */
import { withAlpha } from "./colour";
import type { Category, EventKind, Palette, Scheme } from "./palette";

/** `--eba-accent` (a main button's fill, a progress bar, light's switch) and `--eba-accent-text` (links, selected labels). */
const ACCENT = { light: "#2c3440", dark: "#4b5566" } as const;
/** Dark's accent lifted to 3:1 on every surface, for the marks that must be seen: an on switch, a progress bar. */
const LIFTED_SLATE = "#656f81";
const ACCENT_TEXT = { light: "#2c3440", dark: "#b9c3d3" } as const;
const CARD = { light: "#fffdf8", dark: "#221e18" } as const;

/**
 * `--eba-warn` as the template has it: every amber that isn't a word (a fill's start, a bar, a mark, a tile's edge). Light's
 * stands 4.26:1 on the page, so the words take `warn`, a shade deeper.
 */
export const OBSIDIAN_AMBER: Readonly<Record<Scheme, string>> = { light: "#a8660b", dark: "#dea64a" };

/**
 * Derived: the fill of a chosen segment or chip, which the template doesn't have. A pale slate blue, the accent's own hue made
 * visible: the accent thinned on the ivory was a plain grey, and the chosen tab read as switched off (both reviews, 22.12.). It
 * stands under 2:1 from its track, so a ring in the accent's text tone marks the choice (`theme.selectionRing`).
 */
const SELECTION = { light: "#cdd8e8", dark: "#3a485e" } as const;

/** Ivory paper, white cards, brown-black ink and a slate accent. */
const LIGHT: Palette = {
  bg: "#faf6ee",
  card: CARD.light,
  surface2: "#f3eee2",
  border: "#e6dccb",
  borderStrong: "#cbbfa8",
  // The template frames its cards in both modes (`.eba-kachel`: 1 px `--eba-border`).
  frame: "#e6dccb",
  text: "#2a2119",
  muted: "#65594a",
  // Adjusted: `--eba-faint` is #776e61, 4.33:1 on `surface2`.
  faint: "#746b5e",
  accent: ACCENT.light,
  accentText: ACCENT_TEXT.light,
  accentSoft: withAlpha(ACCENT_TEXT.light, 0.07),
  // `.eba-tagspalte`: the accent at 6 %.
  todaySoft: withAlpha(ACCENT.light, 0.06),
  onAccent: "#ffffff",
  selection: SELECTION.light,
  onSelection: "#2a2119",
  good: "#1f7a4d",
  // Obsidian's switch is `--interactive-accent`, which Elfenbein sets to the accent.
  switchOn: ACCENT.light,
  // Adjusted: `OBSIDIAN_AMBER` as words.
  warn: "#a36100",
  warnBar: OBSIDIAN_AMBER.light,
  bad: "#b42318",
  info: "#3b5f86",
  // `--color-base-20` and `-30`, which Obsidian's progress bar takes; its fill is the accent.
  track: "#efe9dc",
  trackBorder: "#ddd3c1",
  progress: ACCENT.light,
  // Derived: the accent as a field, its words in the paper's ivory.
  stage: "#2c3440",
  onStage: "#faf6ee",
  onStageMuted: "#c3cad6",
  stageTrack: "#4b5566",
};

/** The same paper at night: a warm near-black, cream ink, the slate as a deep fill and its light tone for words. */
const DARK: Palette = {
  bg: "#1b1813",
  card: CARD.dark,
  surface2: "#29251e",
  border: "#373027",
  borderStrong: "#4f4637",
  frame: "#373027",
  text: "#ece4d4",
  muted: "#b3a892",
  // Adjusted: `--eba-faint` is #918672, 4.25:1 on `surface2`.
  faint: "#978b77",
  accent: ACCENT.dark,
  accentText: ACCENT_TEXT.dark,
  accentSoft: withAlpha(ACCENT_TEXT.dark, 0.12),
  todaySoft: withAlpha(ACCENT.dark, 0.06),
  onAccent: "#ffffff",
  selection: SELECTION.dark,
  onSelection: "#ece4d4",
  good: "#62bf8c",
  // Adjusted: the accent stands 2.2:1 on the card (review 17.11.); a switch's track and a progress bar's fill take its slate
  // lifted the least that stands 3:1 on every surface they lie on, the second surface the closest.
  switchOn: LIFTED_SLATE,
  warn: OBSIDIAN_AMBER.dark,
  warnBar: OBSIDIAN_AMBER.dark,
  bad: "#ec7468",
  info: "#8aa9d0",
  track: "#16130f",
  trackBorder: "#332e26",
  progress: LIFTED_SLATE,
  stage: "#11151c",
  onStage: "#ece4d4",
  onStageMuted: "#b3bac6",
  stageTrack: "#3d4656",
};

export const OBSIDIAN_PALETTES: Readonly<Record<Scheme, Palette>> = { light: LIGHT, dark: DARK };

/** `--eba-art-pruefung` (the template's `bad`), `--eba-art-uni`, `--eba-art-event`. */
export const OBSIDIAN_EVENT_KINDS: Readonly<Record<Scheme, Readonly<Record<EventKind, string>>>> = {
  light: { exam: LIGHT.bad, uni: "#2d5f9e", event: "#6c0069" },
  dark: { exam: DARK.bad, uni: "#7fa6e6", event: "#fb80fc" },
};

/**
 * The template has colours for kinds of dates and for states, not for the app's categories: exams, deadlines and documents take
 * the states they share (`bad`, `warn`, `info`) and neutral the muted text, as in the app's own set. Derived: teaching is the
 * template's Uni-Termin blue, as the app's teaching is its "uni" kind; learning is the accent's text tone, the colour of the
 * template's flashcards and study plan.
 */
export const OBSIDIAN_CATEGORIES: Readonly<Record<Scheme, Readonly<Record<Category, string>>>> = {
  light: {
    teaching: OBSIDIAN_EVENT_KINDS.light.uni,
    exam: LIGHT.bad,
    deadline: LIGHT.warn,
    learning: LIGHT.accentText,
    documents: LIGHT.info,
    neutral: LIGHT.muted,
  },
  dark: {
    teaching: OBSIDIAN_EVENT_KINDS.dark.uni,
    exam: DARK.bad,
    deadline: DARK.warn,
    learning: DARK.accentText,
    documents: DARK.info,
    neutral: DARK.muted,
  },
};

/** `--eba-modul-1` to `-6`, in the app's order (blue, teal, violet, sky, green, pink). */
export const OBSIDIAN_MODULES: Readonly<Record<Scheme, readonly string[]>> = {
  light: ["#2763ba", "#147874", "#7b63c7", "#1292c0", "#508524", "#b54879"],
  dark: ["#678dee", "#349794", "#b09ef9", "#3ac1f0", "#82bf57", "#e380a9"],
};

/**
 * The template thins a colour over a surface (`color-mix(in srgb, colour n %, surface)`), where the app's own set shades it.
 * A lecture is `--eba-modul-ton`, an exercise `--eba-modul-ton-ue`, a changed session 12 % of `warn`, a calendar chip 17 % of
 * its kind's colour, a pill 13 % of its state's (the template's amber pill takes 14 %; one share here, a step of two in 255).
 */
export const OBSIDIAN_TINT = {
  light: { lecture: 0.35, outlined: 0.08, exception: 0.12, chip: 0.17, soft: 0.13, row: 0.08 },
  dark: { lecture: 0.28, outlined: 0.12, exception: 0.12, chip: 0.17, soft: 0.13, row: 0.05 },
} as const;

/** The deadline tile's fill on the card: 8 % of the amber. */
export const OBSIDIAN_TILE_TINT = 0.08;

/**
 * A week box's second line (room, kind): `--eba-ev-raum`, the muted text with this share of the text colour, which the template
 * chose so that the line stands 4.5:1 on every lecture's fill.
 */
export const OBSIDIAN_ROOM_SHARE: Readonly<Record<Scheme, number>> = { light: 0.35, dark: 0.25 };

/** A calendar chip's label: its kind's colour with 18 % of the text colour (`.eba-kal-ev`). */
export const OBSIDIAN_CHIP_TEXT_SHARE = 0.82;

/**
 * The semester strip's weeks, each a share of a colour on the card (`.eba-wochen i`): lecture weeks the accent's text tone,
 * exam weeks `bad`, the break `info`, lecture-free weeks the text colour. Weeks behind keep 38 % of that (`opacity: .38`).
 */
export const OBSIDIAN_STRIP = { lecture: 0.48, exam: 0.3, break: 0.3, free: 0.07, past: 0.38 } as const;
