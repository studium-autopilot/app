import { describe, expect, it } from "vitest";
import { askedHeadline, unlockLabel } from "./planSetupOfferModel";

describe("the button that unlocks the Lernplan", () => {
  it("names the assistant only where one can be meant", () => {
    expect(unlockLabel([])).toBe("Mit KI freischalten");
    expect(unlockLabel([{ name: "Claude" }])).toBe("Mit Claude freischalten");
    expect(unlockLabel([{ name: null }])).toBe("Mit KI freischalten");
    expect(unlockLabel([{ name: "Claude" }, { name: "ChatGPT" }])).toBe("Mit KI freischalten");
  });

  it("picks up a linking that was begun, unless another assistant is linked by now", () => {
    expect(unlockLabel([], "ChatGPT")).toBe("ChatGPT fertig verbinden");
    expect(unlockLabel([{ name: "Claude" }], "ChatGPT")).toBe("Mit Claude freischalten");
  });
});

describe("the headline while an assistant is at it", () => {
  it("says whose turn it is, then how much stands", () => {
    expect(askedHeadline("Claude", 0, 6)).toBe("Claude ist dran.");
    expect(askedHeadline(null, 0, 6)).toBe("Deine KI ist dran.");
    expect(askedHeadline("Claude", 1, 6)).toBe("1 von 6 Modulen steht.");
    expect(askedHeadline("Claude", 2, 6)).toBe("2 von 6 Modulen stehen.");
    expect(askedHeadline("Claude", 6, 6)).toBe("Alles steht.");
    expect(askedHeadline("Claude", 1, 1)).toBe("Alles steht.");
  });
});
