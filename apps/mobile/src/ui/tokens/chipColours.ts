/**
 * How a calendar chip shows its kind: by shape first, so the four kinds part without colour vision too (review s1, 12.11.: Frist
 * and Uni chips stood 1.0:1 apart, the phone's dots 1.0–1.7:1). An exam solid in a red that carries a white label, the
 * strongest; a deadline a frame on the card; teaching a tint with a strong edge; an event (talks, student council, mostly
 * optional) a small diamond on a faint tint. Frame, edge and diamond are marks (`theme.marks`), 3:1 from the card; the edge is
 * the strong step, 3:1 from the diamond, and from the frame in light. Dark's amber frame stands on the strong step too
 * (`MARK_LUMINANCE`): there frame and edge part by shape and hue, and the frame stands 3:1 from the exam's dot and the diamond.
 * The phone's month draws the same shapes small (`KindDot`): a filled dot, a ring, a square, a diamond, each in `mark`. The
 * exam's dot and the event's mark share the middle step, so only their shapes part them (review o2: a dot and a smaller dot).
 *
 * The Obsidian set keeps the shapes and takes its colours from the template's chip (`.eba-kal-ev`): a kind's colour thinned on
 * the card, the colour itself as the mark, the label in the colour with a share of the text colour. An exam is solid as in the
 * app's own set, in the template's red (in dark as deep as carries white): the template's tint of it stood 1.3:1 on the card,
 * and a legend's swatch, the chip without its label, didn't show it (review 17.11.). Its marks don't stand on the steps, so
 * there the shapes alone part the kinds without colour vision.
 */
import { atLuminance, mix } from "./colour";
import { OBSIDIAN_CHIP_TEXT_SHARE } from "./obsidianPalette";
import {
  EVENT_KIND_COLOURS,
  MARK_COLOURS,
  PALETTES,
  colourSetOf,
  ink,
  schemeOf,
  tint,
  type EventKind,
  type Look,
} from "./theme";

export type ChipKind = EventKind | "deadline";

export type ChipShape = "solid" | "frame" | "edge" | "diamond";

export interface ChipColours {
  shape: ChipShape;
  /** The chip's background; the card itself for a frame. */
  fill: string;
  /** Frame, edge or diamond; an exam's mark is the phone's dot (its chip is all `fill`). */
  mark: string;
  text: string;
}

/**
 * Dark's exam chip: the exam red as bright as still carries a white label (4.6:1), which is 3:1 on the card and on today's
 * cell. The exam colour itself is a text colour there: filled, it was a salmon slab under a dark label, brighter than the
 * day's words (review o3).
 */
const DARK_EXAM_FILL = 0.178;

/** An exam's solid chip in either set: its red under a white label, in dark that red as deep as carries the label. */
function examChip(look: Look, mark: string): ChipColours {
  const exam = EVENT_KIND_COLOURS[look].exam;
  return {
    shape: "solid",
    fill: schemeOf(look) === "dark" ? atLuminance(exam, DARK_EXAM_FILL) : exam,
    mark,
    text: PALETTES[look].onAccent,
  };
}

/**
 * An exam nobody has published yet: its red as a frame on the card, dashed by whoever draws it, as an estimate is everywhere
 * else. Solid, a fellow student's word stood in the month as firmly as the examination office's.
 */
export function unsureExamChip(look: Look): ChipColours {
  const { card } = PALETTES[look];
  const { mark } = chipColours(look, "exam");
  return { shape: "frame", fill: card, mark, text: ink(look, EVENT_KIND_COLOURS[look].exam, card) };
}

export function chipColours(look: Look, kind: ChipKind): ChipColours {
  if (colourSetOf(look) === "obsidian") return obsidianChip(look, kind);
  const palette = PALETTES[look];
  const marks = MARK_COLOURS[look];
  const kinds = EVENT_KIND_COLOURS[look];
  const chip = (shape: ChipShape, fill: string, mark: string, text: string): ChipColours => ({
    shape,
    fill,
    mark,
    text,
  });
  if (kind === "exam") return examChip(look, marks.exam);
  if (kind === "deadline") return chip("frame", palette.card, marks.warn, palette.text);
  if (kind === "uni") return chip("edge", tint(look, kinds.uni, "chip", palette.card), marks.teaching, palette.text);
  return chip("diamond", tint(look, kinds.event, "soft", palette.card), marks.event, palette.text);
}

const OBSIDIAN_SHAPE: Readonly<Record<"uni" | "event", ChipShape>> = { uni: "edge", event: "diamond" };

function obsidianChip(look: Look, kind: ChipKind): ChipColours {
  const palette = PALETTES[look];
  const marks = MARK_COLOURS[look];
  const kinds = EVENT_KIND_COLOURS[look];
  const label = (colour: string, fill: string) => ink(look, mix(colour, palette.text, OBSIDIAN_CHIP_TEXT_SHARE), fill);
  // The phone's dot is the exam colour itself, as every Obsidian mark is.
  if (kind === "exam") return examChip(look, kinds.exam);
  if (kind === "deadline")
    return { shape: "frame", fill: palette.card, mark: marks.warn, text: label(marks.warn, palette.card) };
  const fill = tint(look, kinds[kind], "chip", palette.card);
  return { shape: OBSIDIAN_SHAPE[kind], fill, mark: kinds[kind], text: label(kinds[kind], fill) };
}
