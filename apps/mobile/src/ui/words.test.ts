import { describe, expect, it } from "vitest";
import { count, joinParts, partRuns, plural } from "./words";

describe("counted nouns", () => {
  it("takes the singular for one only", () => {
    expect(count(1, "Termin", "Termine")).toBe("1 Termin");
    expect(count(0, "Termin", "Termine")).toBe("0 Termine");
    expect(count(12, "neue Fassung", "neue Fassungen")).toBe("12 neue Fassungen");
    expect(plural(1, "neuer Termin", "neue Termine")).toBe("neuer Termin");
    expect(plural(3, "Tag", "Tage")).toBe("Tage");
  });
});

describe("joinParts", () => {
  it("joins the parts that are there and leaves no separator for a missing one", () => {
    expect(joinParts("Mo 12.10.", "10:15–11:45", "1 Unterlage")).toBe("Mo 12.10. · 10:15–11:45 · 1 Unterlage");
    expect(joinParts("Üben", null)).toBe("Üben");
    expect(joinParts(null, "", undefined, false)).toBe("");
    expect(joinParts(false, "läuft", undefined, "bis Fr 20.11.")).toBe("läuft · bis Fr 20.11.");
  });

  it("keeps a part that is there twice: two courses may share a name", () => {
    expect(joinParts("Übung", "Übung")).toBe("Übung · Übung");
  });
});

describe("partRuns", () => {
  const NB = String.fromCharCode(0xa0);

  it("puts the separator in front of each part after the first that is there, kept at the end of a line, null for a missing one", () => {
    expect(partRuns(["12 Std.", "3 verstanden", null, "2 nachholen"])).toEqual(["12 Std.", `${NB}· 3 verstanden`, null, `${NB}· 2 nachholen`]);
    expect(partRuns([null, "geschätzt"])).toEqual([null, "geschätzt"]);
    expect(partRuns(["", null])).toEqual([null, null]);
  });

  it("with after, puts it behind each part before the last that is there", () => {
    expect(partRuns(["neu", "geschätzt", null, "in 4 Tagen"], true)).toEqual([`neu${NB}· `, `geschätzt${NB}· `, null, "in 4 Tagen"]);
    expect(partRuns(["neu", null], true)).toEqual(["neu", null]);
  });
});
