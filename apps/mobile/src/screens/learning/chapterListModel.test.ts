import { parseChapterText } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { EXAMPLE_HINT, EXAMPLE_LINES, textSummary } from "./chapterListModel";

const read = (text: string) => parseChapterText(text).map((c) => [c.number, c.title, c.pages, c.minutes]);

describe("entering chapters", () => {
  it("reads the example over the field as it says, with a comma and with a hyphen", () => {
    expect(read(EXAMPLE_LINES.join("\n"))).toEqual([
      ["1", "Märkte", 28, null],
      ["2", "Kosten", null, 90],
    ]);
    for (const line of EXAMPLE_LINES) expect(EXAMPLE_HINT).toContain(line);
  });

  it("reads the same line with ·, comma or hyphen, and leaves out empty lines and lines without a title", () => {
    for (const mark of [" ·", ",", " -", " –"])
      expect(read(`1 Märkte${mark} 28 S.`)).toEqual([["1", "Märkte", 28, null]]);
    expect(read("\n1 Märkte\n\n  \n...\n12\n")).toEqual([["1", "Märkte", null, null]]);
    expect(textSummary(" \n12\n")).toMatchObject({ line: "", chapters: 0 });
  });
});
