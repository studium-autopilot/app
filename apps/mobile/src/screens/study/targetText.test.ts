import { describe, expect, it } from "vitest";
import { outlookText } from "./targetText";

describe("outlookText", () => {
  it("says the Zielnote's outlook as before for a single programme or a degree with every part", () => {
    expect(outlookText({ kind: "needs", average: 1.84 }, 1)).toBe("Im Schnitt 1,8 in den übrigen Modulen nötig");
    expect(outlookText({ kind: "done", reached: true }, 1)).toBe("Erreicht");
    expect(outlookText({ kind: "done", reached: false }, 1, [])).toBe("Nicht erreicht");
    expect(outlookText({ kind: "safe" }, 1)).toBe("Sicher: Bestehen reicht");
  });

  it("says every conclusion only for the parts in the app while one is missing, never for the degree (CodeRabbit, #71)", () => {
    // B.Ed. with the second subject missing: the loaded parts have no open grade left, the subject still does.
    expect(outlookText({ kind: "done", reached: true }, 1, ["subject"])).toBe("Ohne Zweites Fach gerechnet: erreicht");
    expect(outlookText({ kind: "done", reached: false }, 1, ["subject"])).toBe("Ohne Zweites Fach gerechnet: nicht erreicht");
    expect(outlookText({ kind: "unreachable" }, 1, ["subject"])).toBe(
      "Ohne Zweites Fach gerechnet: nicht mehr erreichbar, auch nicht mit lauter 1,0",
    );
    expect(outlookText({ kind: "needs", average: 2.35 }, 1, ["minor"])).toBe(
      "Ohne Nebenfach gerechnet: im Schnitt 2,3 in den übrigen Modulen nötig",
    );
    expect(outlookText({ kind: "safe" }, 1, ["subject", "education"])).toBe(
      "Ohne Zweites Fach und Bildungswissenschaften gerechnet: sicher, Bestehen reicht",
    );
  });

  it("keeps the hint before the first grade as it is", () => {
    expect(outlookText({ kind: "none" }, 1, ["subject"])).toBe("Ab der ersten Note steht hier der nötige Schnitt");
  });
});
