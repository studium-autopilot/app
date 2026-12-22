import { describe, expect, it } from "vitest";
import { boxContent, type BoxInput } from "./boxContent";
import { SHRINK, textWidth } from "../text/textWidth";

// A 45-minute box of one line whose name has no word that fits it: the box says its module's code, or nothing.
const box = (width: number, shortCode?: string | null): BoxInput => ({
  code: null,
  lastCode: "QDS-EC1a",
  ...(shortCode === undefined ? {} : { shortCode }),
  brief: true,
  name: "Mikroökonometrie",
  room: null,
  style: "number",
  note: [],
  noteFace: "regular",
  kind: null,
  width,
  lines: 1,
});
// The width at which `text` just fits a line that may shrink (`SHRINK`), and a point less.
const fits = (text: string) => (textWidth(text, "semibold") + 0.5) * SHRINK;
const tooNarrow = (text: string) => (textWidth(text, "semibold") - 0.5) * SHRINK;
const said = ({ code, shortCode, name }: ReturnType<typeof boxContent>) => ({ code, shortCode, name });

describe("a box's code where its name fits no line", () => {
  it("says the whole code where it fits, even with a short form at hand", () => {
    expect(said(boxContent(box(fits("QDS-EC1a"), "EC1a")))).toEqual({ code: true, shortCode: undefined, name: [] });
  });

  it("says the catalog's short form where only that fits", () => {
    expect(said(boxContent(box(fits("EC1a"), "EC1a")))).toEqual({ code: true, shortCode: "EC1a", name: [] });
  });

  it("says nothing where not even the short form fits", () => {
    expect(said(boxContent(box(tooNarrow("EC1a"), "EC1a")))).toEqual({ code: false, shortCode: undefined, name: [] });
  });

  it("keeps the code whole where the catalog gives no short form: it never cuts a prefix itself", () => {
    expect(said(boxContent(box(fits("EC1a"), null)))).toEqual({ code: false, shortCode: undefined, name: [] });
    expect(said(boxContent(box(fits("EC1a"))))).toEqual({ code: false, shortCode: undefined, name: [] });
  });
});

describe("a box's code on the primary layout path when the name fits", () => {
  const headed = (width: number, shortCode?: string | null): BoxInput => ({
    code: "MEDMAT-MAT-40-51",
    ...(shortCode === undefined ? {} : { shortCode }),
    name: "Mathe",
    room: null,
    style: "number",
    note: [],
    noteFace: "regular",
    kind: null,
    width,
    lines: 3,
  });

  it("keeps the whole code when it fits the shrunk line width", () => {
    expect(said(boxContent(headed(fits("MEDMAT-MAT-40-51"), "MAT-40-51")))).toEqual({
      code: true,
      shortCode: undefined,
      name: ["Mathe"],
    });
  });

  it("falls back to shortCode when the full code overflows wide", () => {
    expect(said(boxContent(headed(fits("MAT-40-51"), "MAT-40-51")))).toEqual({
      code: true,
      shortCode: "MAT-40-51",
      name: ["Mathe"],
    });
  });

  it("omits the code rather than overflowing when neither code nor shortCode fits wide", () => {
    expect(said(boxContent(headed(fits("Mathe"), "MAT-40-51")))).toEqual({
      code: false,
      shortCode: undefined,
      name: ["Mathe"],
    });
    expect(said(boxContent(headed(fits("MAT-40-51"), null)))).toEqual({
      code: false,
      shortCode: undefined,
      name: ["Mathe"],
    });
  });
});
