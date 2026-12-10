import { describe, expect, it } from "vitest";
import { examTileSub, examTileTime } from "./examTile";

describe("examTileTime", () => {
  it("names the time on the exam day and the day before (review o2: \"heute\" without it)", () => {
    expect(examTileTime({ date: "2027-02-08", startMinute: 720 }, "2027-02-08")).toBe("12:00");
    expect(examTileTime({ date: "2027-02-08", startMinute: 600 }, "2027-02-07")).toBe("10:00");
  });

  it("leaves it out further ahead, and where the exam has no time yet", () => {
    expect(examTileTime({ date: "2027-02-08", startMinute: 720 }, "2027-02-05")).toBeNull();
    expect(examTileTime({ date: "2027-02-08" }, "2027-02-08")).toBeNull();
  });
});

describe("examTileSub", () => {
  it("names the exam, not only its code (review o3: \"B290 · in 21 Tagen\")", () => {
    expect(examTileSub({ date: "2026-12-03", startMinute: 600, estimated: false }, "B290 Global Strategy", null, "2026-11-12")).toBe("B290 Global Strategy · in 21 Tagen");
  });

  it("adds the time on the day, the sitting and an estimate", () => {
    expect(examTileSub({ date: "2027-02-08", startMinute: 720, estimated: false }, "S100 Mathe", "Haupttermin", "2027-02-08")).toBe("S100 Mathe · heute · 12:00 · Haupttermin");
    expect(examTileSub({ date: "2027-02-20", estimated: true }, "E230 Makro II", null, "2027-02-08")).toBe("E230 Makro II · in 12 Tagen · geschätzt");
  });
});
