import { describe, expect, it } from "vitest";
import { checkLine, stageText } from "./checkText";

describe("checkLine", () => {
  it("counts the learnt cards and what a check should ask", () => {
    expect(checkLine({ learnt: 0, open: 0, shaky: 0 })).toBe("");
    expect(checkLine({ learnt: 120, open: 90, shaky: 15 })).toBe("120 Karten gelernt · 15 wackelig");
    expect(checkLine({ learnt: 1, open: 1, shaky: 0 })).toBe("1 Karte gelernt");
    expect(checkLine({ learnt: 40, open: 0, shaky: 0 })).toBe("40 Karten gelernt · heute alle abgefragt");
  });
});

describe("stageText", () => {
  it("names a learnt deck and a deck learnt in part", () => {
    expect(stageText("learnt", 40, 40)).toBe("gelernt");
    expect(stageText("learning", 12, 40)).toBe("12 von 40 gelernt");
    expect(stageText("learning", 0, 40)).toBeNull();
    expect(stageText("new", 0, 40)).toBeNull();
  });
});
