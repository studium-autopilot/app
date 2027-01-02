import { useKindColour, useTheme } from "../../ui";
import { useModuleColour } from "../model/modules";
import type { TimedItem } from "./dayItems";

export interface ItemColours {
  /** The item's own colour: its edge, its bar in the week strip. */
  line: string;
  fill: string;
  /** Null: no frame. */
  frame: string | null;
  text: string;
  muted: string;
}

/**
 * A block's colours: a course's in its module's, as in Heute's week (a lecture filled, any other kind outlined), an exam solid
 * in its red, a date in its kind's. What falls out loses its fill, so a free slot looks free.
 */
export function useItemColour(): (item: TimedItem) => ItemColours {
  const theme = useTheme();
  const { colors, eventKinds } = theme;
  const moduleColour = useModuleColour();
  const kindColour = useKindColour();
  return (item) => {
    const plain = { text: colors.text, muted: colors.muted };
    if (item.struck)
      return { line: colors.faint, fill: colors.card, frame: colors.border, text: colors.muted, muted: colors.muted };
    if (item.kind === "exam") {
      const fill = theme.scheme === "dark" ? theme.mark(eventKinds.exam, "middle") : eventKinds.exam;
      return { line: fill, fill, frame: null, text: colors.onAccent, muted: colors.onAccent };
    }
    if (item.kind === "lecture") {
      const line = moduleColour(item.moduleCode);
      const lecture = item.lecture?.series.kind === "lecture" && !item.unsure;
      return {
        line,
        fill: theme.tint(line, lecture ? "lecture" : "outlined"),
        frame: lecture ? null : theme.edgeColour(line),
        text: colors.text,
        muted: theme.roomColour(lecture),
      };
    }
    const line = kindColour(item.kind);
    return { line, fill: theme.tint(line, "outlined"), frame: null, ...plain };
  };
}
