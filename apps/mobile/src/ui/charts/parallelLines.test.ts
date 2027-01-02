import { describe, expect, it } from "vitest";
import { UNOFFICIAL_MARK } from "../text/unofficial";
import {
  allOffLine,
  PARALLEL_LINE,
  parallelFrame,
  parallelLayout,
  parallelLine,
  type ParallelEntry,
} from "./parallelLines";

const entry = (name: string, room: string, note: ParallelEntry["note"] = null): ParallelEntry => ({
  code: null,
  name,
  key: name,
  room: note ? null : room,
  note,
  kind: null,
});

describe("two classes at once in a phone's column (58 pt, two hours)", () => {
  const names = (second: ParallelEntry) =>
    parallelLayout([entry("Mikro II", "HS 23"), second], 58, 84, "short").groups.map((group) => group.content);

  it("are both named", () => {
    expect(names(entry("Jahresabschluss", "HS 25")).map((content) => content.name)).toEqual([
      ["Mikro II"],
      ["Jahres-", "abschluss"],
    ]);
  });

  it("are both named when the chat moved one: its time takes two lines", () => {
    const moved = names(entry("Jahresabschluss", "HS 25", { text: `ab 14:30${UNOFFICIAL_MARK}`, face: "bold" }));
    expect(moved).toHaveLength(2);
    expect(moved[1]?.note).toEqual(["ab", `14:30${UNOFFICIAL_MARK}`]);
  });
});

describe("a box whose classes all fall out", () => {
  const line = (column: number) => allOffLine(3, column - parallelFrame(column).inset);

  it("counts them where its line holds the words", () => {
    expect(line(130)).toBe("3 fallen aus");
  });

  it("says it in the words of one class in a phone's column, where the count broke onto a second line", () => {
    expect(line(58)).toBe("Fällt aus");
  });
});

describe("a line of a shared box", () => {
  /** Ascent and descent of Segoe UI at 12 pt (1.33 em), the tallest of the app's text faces. */
  const WINDOWS_FACE = 12 * 1.33;

  it.each([1, 1.6])(
    "steps by what the layout counts and keeps the tails of its letters at %s times the size",
    (scale) => {
      const line = parallelLine(scale);
      expect(line.height + line.marginBottom).toBeCloseTo(PARALLEL_LINE * scale);
      expect(line.height).toBeGreaterThanOrEqual(WINDOWS_FACE * scale);
    },
  );
});
