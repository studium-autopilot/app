import { describe, expect, it } from "vitest";
import { UNOFFICIAL_MARK } from "../text/unofficial";
import { parallelLayout, type ParallelEntry } from "./parallelLines";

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
