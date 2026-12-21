import type { CourseKind, GridItem } from "@studium-autopilot/core";
import { COURSE_KIND_LABEL } from "../text/labels";

/** How a box of the week is drawn (`GridBox`): a lecture filled, other kinds outlined, online dashed, a later start pale. */
export type BoxStyle = "filled" | "outlined" | "online" | "later";

export interface StyleEntry {
  style: BoxStyle;
  label: string;
}

const OUTLINED_ORDER: readonly CourseKind[] = ["exercise", "tutorial", "seminar", "other"];
const OUTLINED_LABEL: Readonly<Record<CourseKind, string>> = { ...COURSE_KIND_LABEL, other: "sonstige" };
/** Übung and Tutorium are different courses (Philip, 18.11.): the legend names each it shows, never one for the other. */
const NAMED: readonly CourseKind[] = ["exercise", "tutorial"];

/** How the week draws a session's box: a lecture filled, any other kind outlined, an online session dashed. */
export function sessionStyle(kind: CourseKind, online: boolean): BoxStyle {
  return online ? "online" : kind === "lecture" ? "filled" : "outlined";
}

/**
 * The box styles of a week in one line, only those it shows: where boxes carry the module's name instead of a kind pill (an
 * iPhone's week), nothing else tells a lecture from an exercise (Philip, 11.11.). A changed or cancelled session says so in
 * words and takes no entry. The outlined box names Übung and Tutorium where the week shows them, one beside the other, and any
 * other kind after them as "u. a." (the first such kind where it is the only one): "Übung, Tutorium u. a.". One style for all:
 * the outline says "not the lecture", and which group course it is the box's pill and the sheet say in words.
 */
export function styleLegend(items: readonly GridItem[]): StyleEntry[] {
  const kinds = new Set<CourseKind>();
  const seen = new Set<BoxStyle>();
  for (const item of items) {
    if (item.placeholder) seen.add("later");
    else if (!item.exception && !item.cancelReason) {
      if (item.online) seen.add("online");
      if (item.kind === "lecture") seen.add("filled");
      else {
        seen.add("outlined");
        kinds.add(item.kind);
      }
    }
  }
  const shown = OUTLINED_ORDER.filter((kind) => kinds.has(kind));
  const named = shown.filter((kind) => NAMED.includes(kind)).map((kind) => OUTLINED_LABEL[kind]);
  const others = shown.filter((kind) => !NAMED.includes(kind)).map((kind) => OUTLINED_LABEL[kind]);
  const lead = named.length ? named : others.slice(0, 1);
  const labels: Record<BoxStyle, string> = {
    filled: COURSE_KIND_LABEL.lecture,
    outlined: `${lead.join(", ")}${others.length > (named.length ? 0 : 1) ? " u. a." : ""}`,
    online: "online",
    later: "beginnt später",
  };
  const order: readonly BoxStyle[] = ["filled", "outlined", "online", "later"];
  return order.filter((style) => seen.has(style)).map((style) => ({ style, label: labels[style] }));
}
