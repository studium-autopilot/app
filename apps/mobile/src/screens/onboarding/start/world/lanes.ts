import { boxLines } from "../../../../ui/charts/pure";
import { TEXT } from "./boxLines";
import type { RoadBox } from "./roadModel";

/** A module of this semester, for a programme whose hours aren't published. */
export interface LaneModule {
  name: string;
  colour: number;
}

/** The semester's modules side by side, each the length of the week. */
export function lanes(modules: readonly LaneModule[], width: number, height: number): RoadBox[] {
  const each = width / Math.max(1, modules.length);
  return modules.map(({ name, colour }, i) => {
    const lines = boxLines(name, each - 12, "bold").slice(0, 6);
    return {
      x: i * each + 1.5,
      y: 0,
      width: each - 3,
      height: height - 2,
      of: name,
      look: "lecture" as const,
      colour,
      // At the near edge, where it can be read.
      lines: lines.map((text, line) => ({
        text,
        x: 7,
        y: height - (lines.length - line) * 16,
        room: each - 12,
        size: TEXT,
        bold: true,
        tone: "lead" as const,
      })),
    };
  });
}
