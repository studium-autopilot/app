import { afterAll, describe, expect, it } from "vitest";
import { checkOf, holds, inView, wholeIn } from "./web-expect.mjs";
import { launchChromium } from "./web-page.mjs";

// Without the browser (CI's unit tests run before it is installed) these are skipped; CI runs this file again with it.
const { browser } = await launchChromium();
afterAll(() => browser?.close());

describe("--expect-in-view", () => {
  const window = { left: 0, top: 0, right: 400, bottom: 800 };
  const box = (left, top) => ({ left, top, right: left + 100, bottom: top + 20 });

  it("takes only what stands whole inside the window and everything that clips it", () => {
    expect(wholeIn(box(0, 0), window)).toBe(true);
    expect(wholeIn(box(0, 790), window)).toBe(false);
    // The page beside the one in sight, and a line under a clipped edge.
    expect(wholeIn(box(400, 100), window)).toBe(false);
    expect(wholeIn(box(0, 100), { left: 0, top: 0, right: 400, bottom: 110 })).toBe(false);
    expect(wholeIn({ left: 5, top: 5, right: 5, bottom: 5 }, window)).toBe(false);
  });

  it("compares a whole name, where the text's check takes a part of one", () => {
    const texts = ["So 1., 0 Termine, vorlesungsfrei"];
    expect(holds(checkOf("expect-in-view", "vorlesungsfrei"), texts)).toBe(false);
    expect(holds(checkOf("expect-in-view", "vorlesungsfrei"), [...texts, "vor\u00adlesungsfrei"])).toBe(true);
    expect(holds(checkOf("expect", "vorlesungsfrei"), texts)).toBe(true);
  });

  it.skipIf(!browser)("reads what a page draws, not what its elements hold", async () => {
    const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
    const cut = "width:40px; overflow:hidden; white-space:nowrap; text-overflow:ellipsis";
    await page.setContent(`
      <div>Prüfungs<span>phase</span></div>
      <div style="visibility:hidden">Versteckt</div>
      <div style="opacity:0"><span>Durchsichtig</span></div>
      <div style="${cut}">Volkswirtschaftslehre</div>
      <div style="width:300px; overflow:hidden; white-space:nowrap; text-overflow:ellipsis">Statistik</div>
      <div style="height:20px; line-height:20px; width:60px; overflow:hidden">Erste Zeile und zweite</div>
      <button aria-label="Betriebswirtschaftslehre" style="${cut}">Betriebswirtschafts&shy;lehre</button>
      <button aria-label="Recht" style="width:200px">Recht</button>
      <button aria-label="Zu heute" style="width:20px; height:20px"></button>
      <button aria-label="Weg" style="width:20px; height:20px; opacity:0"></button>
      <div style="margin-top:400px">Unten</div>`);
    const seen = await inView(page);
    const shows = (text) => holds(checkOf("expect-in-view", text), seen);
    expect(["Prüfungsphase", "Statistik", "Recht", "Zu heute"].filter((text) => !shows(text))).toEqual([]);
    expect(
      [
        "Versteckt",
        "Durchsichtig",
        "Volkswirtschaftslehre",
        "Betriebswirtschaftslehre",
        "Erste Zeile und zweite",
        "Weg",
        "Unten",
      ].filter(shows),
    ).toEqual([]);
    await page.close();
  });
});
