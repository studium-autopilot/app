/**
 * How a title fits the small and medium widgets and the lock screen. The extension can't measure text and cuts a line it can't
 * hold with "…" (the simulator, 23.11.: "Anmeldefrist Steuern verstehen…", "Kupferba…"), so the app sets the lines for the widget's
 * size on this device (`widgetSizes`), as it sets the week's boxes (`weekBox.ts`): a second and third line where the widget has
 * room, then a smaller size down to a floor, then a shorter form the app already has (the module's name, its code with the kind),
 * and only where none of them fits the title's first lines ending in "…". Never the kind alone in a title's place: "Frist" doesn't
 * say which deadline it is (review 23.11.: 26 of 55 central titles became "Frist" on an iPhone 18 Pro).
 *
 * `NextDateWidget.tsx` and `TodayWidget.tsx` draw with the numbers below but can't import them: change both together.
 */
import { boxLines, linesFit, MIN_PIECE } from "../src/ui/charts/pure";
import { type Face, textWidth } from "../src/ui/text";
import type { MediumSize, WidgetSize } from "./size";

/** The layouts' geometry, in points: line heights of their texts, gaps, paddings, and the sizes a title may take, largest first. */
export const FIT_LAYOUT = {
  /** The content margin iOS keeps around a home-screen widget. */
  margin: 16,
  /**
   * Line heights: SF Pro's is 1.19 times its size, the display serif's 1.2. "Nächste Frist" (small): label 12 pt, 6 above the title,
   * its spacer may shrink to nothing, then the day (serif 26 pt), meta 13 pt, a note 12 pt 2 below.
   */
  small: { label: 14.3, titleTop: 6, day: 31, meta: 15.5, note: 16.3, sizes: [20, 18, 17, 16, 15, 14, 13] },
  /**
   * The medium widget's "Nächste Frist" tile, 128 pt wide with 10 inside: label 12 pt, the day (serif 20 pt), meta and note 12 pt,
   * 2 apart; its spacer may shrink to nothing.
   */
  tile: { width: 128, padding: 10, spacing: 2, label: 14.3, day: 24, meta: 14.3, note: 14.3, sizes: [15, 14, 13, 12] },
  /**
   * The medium widget's rows beside the tile: 12 apart from it, a 4 pt bar and 8 before the text; the time 13 pt semibold. Under the
   * heading (12 pt) each row is the time's line, 1, and the name's line (12 pt) beside a 30 pt bar, `rowGap` below the one above
   * it (6, down to 3 where that keeps a third row).
   */
  row: {
    gap: 12,
    bar: 4,
    barGap: 8,
    time: 13,
    detailGap: 6,
    heading: 14.3,
    height: 15.5 + 1 + 14.3,
    rowGap: 6,
    minRowGap: 3,
    most: 8,
  },
  /**
   * The lock screen's rectangular widget (its size from Apple's table, `widgetSizes`): its head 1–2 lines, then the countdown 15 pt
   * and the date 13 pt.
   */
  lock: { countdown: 17.9, stamp: 15.5, sizes: [15, 14, 13] },
  /** One line above the clock in the system's 17 pt, as wide as Apple's table says (`widgetSizes`: 225 pt on an iPhone SE). */
  inline: { size: 17 },
  /** The fewest a line may shrink where the estimate is short (`minimumScaleFactor`): unseen beside its neighbours. */
  minScale: 0.85,
} as const;

/** SF Pro's line for a size: ascender and descender, 11.9 at 10 pt. */
const lineHeight = (size: number) => size * 1.19;

/** `textWidth` measures at 12 pt. */
const MEASURED_AT = 12;

export interface Room {
  width: number;
  height: number;
}

/** A title set into lines ("\n" between them) at `size` points; `lines` is how many the layout lets it take. */
export interface SetText {
  text: string;
  size: number;
  lines: number;
}

/**
 * The first of `forms` (longest first) that fits `room` at one of `sizes` (largest first), in whole words where they fit and a
 * long word broken at its syllables (`boxLines`). Where none does, the first form at the smallest size in the lines the room holds,
 * the last ending in "…" (`cutLine`): the title's first words name the deadline, where a shorter form might not.
 */
export function setText(forms: readonly string[], room: Room, sizes: readonly number[], face: Face): SetText {
  for (const form of forms) {
    for (const size of sizes) {
      const width = (room.width * MEASURED_AT) / size;
      const lines = boxLines(form, width, face);
      if (lines.length && linesFit(lines, width, face) && lines.length * lineHeight(size) <= room.height) {
        return { text: lines.join("\n"), size, lines: lines.length };
      }
    }
  }
  const size = sizes[sizes.length - 1] ?? MEASURED_AT;
  const width = (room.width * MEASURED_AT) / size;
  const lines = boxLines(forms[0] ?? "", width, face);
  // The lines the room holds, up to the first that runs over its width (a word without pieces that fit), which ends the text.
  const over = lines.findIndex((line) => textWidth(line, face) > width);
  const held = Math.max(1, Math.floor(room.height / lineHeight(size)));
  const kept = lines.slice(0, Math.min(held, over === -1 ? lines.length : over + 1));
  const last = kept.length - 1;
  if (last >= 0 && (kept.length < lines.length || over !== -1))
    kept[last] = cutLine(kept[last] ?? "", width, face, MEASURED_AT);
  return { text: kept.join("\n"), size, lines: Math.max(1, kept.length) };
}

/** Punctuation, a space or a hyphen that would stand before "…": "Athene Mentoring:", "Prüfungs-". */
const DANGLING = /[\s:;,–-]+$/u;

/**
 * `line`'s first words ending in "…" within `width` points at `size`: "Prüfungsanmeldung Haupttermin…"; where not even the first
 * word fits, its first letters ("Prüfungsanm…"). For a text that goes on after `line`: "…" says that more follows. `pieces`: a
 * single line, where the next word's first letters say more than its absence ("Abgabe Bachelorar… heute", not "Abgabe… heute"),
 * as many as fit, at least `MIN_PIECE`; a title in lines ends at a whole word.
 */
export function cutLine(line: string, width: number, face: Face, size: number, pieces = false): string {
  const fits = (text: string) => fitsLine(`${text.replace(DANGLING, "")}…`, width, face, size);
  const ends = (text: string) => `${text.replace(DANGLING, "")}…`;
  const words = line.split(" ").filter(Boolean);
  let count = words.length;
  while (count > 1 && !fits(words.slice(0, count).join(" "))) count--;
  let text = words.slice(0, count).join(" ");
  const next = words[count];
  if (fits(text) && pieces && next) {
    for (let letters = next.length - 1; letters >= MIN_PIECE; letters--) {
      const longer = `${text} ${next.slice(0, letters)}`;
      if (fits(longer)) return ends(longer);
    }
  }
  while (text.length > 1 && !fits(text)) text = text.slice(0, -1);
  return ends(text);
}

/** The small widget's room for its title, less a note's line where it has one. */
export function smallTitleRoom(small: WidgetSize, note: boolean): Room {
  const L = FIT_LAYOUT;
  const S = L.small;
  const content = small.height - 2 * L.margin;
  return {
    width: small.width - 2 * L.margin,
    height: content - S.label - S.titleTop - S.day - S.meta - (note ? S.note : 0),
  };
}

/** The medium widget's tile's room for its title. */
export function tileTitleRoom(medium: MediumSize, note: boolean): Room {
  if (medium.tile) return medium.tile;
  const L = FIT_LAYOUT;
  const T = L.tile;
  const inside = medium.height - 2 * L.margin - 2 * T.padding;
  // Label, title, spacer, day and meta: four gaps; a note one more.
  const gaps = (note ? 5 : 4) * T.spacing;
  return { width: T.width - 2 * T.padding, height: inside - T.label - T.day - T.meta - gaps - (note ? T.note : 0) };
}

/**
 * The lock screen's rectangular widget's room for the head, 10 pt narrower than the widget: at 15 pt semibold SF Pro runs wider
 * than `textWidth` estimates, and "Anmeldefrist Steuern" set for the whole width ran past both edges (simulator, 23.11.).
 */
export function lockHeadRoom(lock: WidgetSize): Room {
  const L = FIT_LAYOUT.lock;
  return { width: lock.width - 10, height: lock.height - L.countdown - L.stamp };
}

/**
 * How many of Heute's rows the medium widget holds under its heading, and how far apart: as many as fit 6 apart, closer (down to
 * 3) where that keeps one more; three at most on an iPhone or iPad, more on Android, where the student can make it taller. Three 6 apart ran past the foot of a widget 155 pt high or less (iPhone SE
 * 148, iPad mini 141; review 23.11.).
 */
export function todayRows(medium: WidgetSize): { rows: number; gap: number } {
  const R = FIT_LAYOUT.row;
  // Under the heading's line each row takes its height and the gap above it.
  const room = medium.height - 2 * FIT_LAYOUT.margin - R.heading;
  for (let rows = R.most; rows > 1; rows--) {
    const gap = Math.min(R.rowGap, Math.floor((room - rows * R.height) / rows));
    if (gap >= R.minRowGap) return { rows, gap };
  }
  return { rows: 1, gap: R.rowGap };
}

/** The width of the medium widget's row text, beside the tile or over it, in points. */
export function rowWidth(medium: MediumSize): number {
  const L = FIT_LAYOUT;
  const tile = medium.tile ? 0 : L.tile.width + L.row.gap;
  return medium.width - 2 * L.margin - tile - L.row.bar - L.row.barGap;
}

/**
 * What a row's time ("14:00–16:00") takes of its line as the layout draws it: 13 pt semibold with monospaced digits. On the
 * iPhone SE and iPad mini simulators the room began 91.5 pt after the time's start (23.11.): the time takes 85.5 of them with the
 * 6 pt gap, its ink 81, where `textWidth` says 76.5; set for that, the room beside it was cut ("Raum 0…"). Counted here as a
 * digit of 0.68 em where `textWidth` counts 0.59: 86 pt.
 */
export function timeWidth(time: string): number {
  const R = FIT_LAYOUT.row;
  const digits = (time.match(/\d/g) ?? []).length;
  return textWidth(time, "semibold", R.time) + digits * (TABULAR_DIGIT - PROPORTIONAL_DIGIT) * R.time * SEMIBOLD;
}

const TABULAR_DIGIT = 0.68;
const PROPORTIONAL_DIGIT = 0.59;
/** `textWidth`'s semibold runs this much wider than regular. */
const SEMIBOLD = 1.04;

/** Whether `text` fits `width` points at `size` points in `face`. */
export function fitsLine(text: string, width: number, face: Face, size: number): boolean {
  return textWidth(text, face, size) <= width;
}

/**
 * The first of `forms` that fits a line of the rectangular lock-screen widget (15 pt) `width` wide, else the last. The line may
 * shrink to 0.8 of its size (its layout allows 0.7): "in 7 Tagen · geschätzt" keeps the mark.
 */
export function lockLine(forms: readonly string[], width: number): string {
  return forms.find((form) => fitsLine(form, width / 0.8, "regular", 15)) ?? forms[forms.length - 1] ?? "";
}

/**
 * One line above the clock, `width` points wide: `name` and `countdown`, the name's first words (and letters) ending in "…" where
 * the whole doesn't fit, so the countdown, which the line is for, stays whole.
 */
export function inlineLine(name: string, countdown: string, width: number): string {
  const { size } = FIT_LAYOUT.inline;
  const whole = `${name} ${countdown}`;
  if (fitsLine(whole, width, "regular", size)) return whole;
  return `${cutLine(name, width - textWidth(` ${countdown}`, "regular", size), "regular", size, true)} ${countdown}`;
}
