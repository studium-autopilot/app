import { describe, expect, it } from "vitest";
import { screenRest } from "../../ui/layout";
import { weekFill } from "./weekFill";

describe("the week fills its card only where every hour keeps its usual height (review 17.11.)", () => {
  // Heute in iPad landscape on the web: the week's card from 302–306 pt down to the bottom margin, 8 to 18 o'clock, the line of
  // missing groups above the grid, 44 pt an hour as usual.
  const fill = (height: number, y: number) => weekFill({ cardHeight: screenRest({ height, top: 0, y, safeBottom: 0 }), hours: 10, hourHeight: 44, missing: true });

  it("fills a 13\" iPad's card: 58 pt an hour at 1376×1032, 56 at 1366×1024", () => {
    expect(Math.floor((fill(1032, 302) ?? 0) / 10)).toBe(58);
    expect(Math.floor((fill(1024, 306) ?? 0) / 10)).toBe(56);
  });

  it("leaves an iPad Air's 820 pt card unfilled: its hours keep their own scale and the page scrolls (filled, the week ran past it)", () => {
    expect(fill(820, 306)).toBeUndefined();
    // Without the missing groups' line the card holds 40 pt more, still less than ten hours of 44.
    expect(weekFill({ cardHeight: screenRest({ height: 820, top: 0, y: 306, safeBottom: 0 }), hours: 10, hourHeight: 44, missing: false })).toBeUndefined();
  });

  it("fills nothing without a card height, and grows an hour to 96 pt at most", () => {
    expect(weekFill({ cardHeight: undefined, hours: 10, hourHeight: 44, missing: false })).toBeUndefined();
    expect(weekFill({ cardHeight: 2000, hours: 10, hourHeight: 44, missing: false })).toBe(960);
  });
});
