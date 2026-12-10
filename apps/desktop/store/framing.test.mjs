import { existsSync } from "node:fs";
import { chromium } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FRAMING_SOURCE, intersection, partlyShown } from "./framing.mjs";

const box = (left, top, right, bottom) => ({ left, top, right, bottom });

describe("intersection", () => {
  it("is the part two boxes share", () => {
    expect(intersection(box(0, 0, 100, 50), box(80, 30, 200, 90))).toEqual(box(80, 30, 100, 50));
  });

  it("is null for boxes that only touch: a capsule's anti-aliased edge on a row's line", () => {
    expect(intersection(box(0, 0, 100, 50), box(0, 49.5, 100, 90))).toBeNull();
    expect(intersection(box(0, 0, 100, 50), box(100, 0, 200, 50))).toBeNull();
  });

  it("takes any overlap without slack, for what shows inside a clip", () => {
    expect(intersection(box(0, 0, 100, 50), box(0, 49.5, 100, 90), 0)).toEqual(box(0, 49.5, 100, 50));
  });
});

describe("partlyShown", () => {
  const window = box(0, 0, 1536, 864);

  it("finds a line the window's bottom edge cuts", () => {
    expect(partlyShown(box(40, 859, 300, 879), window)).toBe(true);
  });

  it("passes a line wholly inside or wholly outside", () => {
    expect(partlyShown(box(40, 800, 300, 820), window)).toBe(false);
    expect(partlyShown(box(40, 900, 300, 920), window)).toBe(false);
  });

  it("passes a line that reaches a pixel past the edge", () => {
    expect(partlyShown(box(40, 844, 300, 864.8), window)).toBe(false);
  });
});

describe("FRAMING_SOURCE", () => {
  it("carries the helpers it calls in the page, as a script that parses", () => {
    expect(FRAMING_SOURCE).toContain("function intersection(");
    expect(FRAMING_SOURCE).toContain("function partlyShown(");
    // Parsed, not run: the page's document isn't here.
    expect(() => new Function(FRAMING_SOURCE)).not.toThrow();
  });
});

// The check in Chromium on fixture pages, run as `shoot.mjs` runs it; skipped where Playwright's Chromium isn't installed (CI and
// oracle install none), as `scripts/fit-probe.test.mjs` is.
const installed = existsSync(chromium.executablePath());
// A guard against a stuck browser, not a slow one, as in `scripts/fit-probe.test.mjs`.
const BROWSER_LIMIT_MS = 120_000;
const TEXT = `<p style="margin:0">Abgabe Fallstudie</p>`;

/** What the check finds on a body of the given HTML in a 400 × 300 window. */
async function framing(browser, html) {
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await page.setContent(`<html lang="de"><body style="margin:0;font:16px/20px Arial,sans-serif">${html}</body></html>`);
  const failures = await page.evaluate(FRAMING_SOURCE);
  await page.close();
  return failures;
}

describe.skipIf(!installed)("the check in Chromium", () => {
  let browser;
  beforeAll(async () => {
    browser = await chromium.launch();
  }, BROWSER_LIMIT_MS);
  afterAll(async () => browser?.close());

  it("finds a text under a button positioned absolutely, as the real “Aktualisieren” capsule is", async () => {
    const failures = await framing(browser, `${TEXT}<button style="position:absolute;top:0;left:0">Aktualisieren</button>`);
    expect(failures).toEqual([{ kind: "covered", text: "Abgabe Fallstudie", control: "Aktualisieren" }]);
  }, BROWSER_LIMIT_MS);

  it("finds a text under a fixed button, named by its label", async () => {
    const failures = await framing(browser, `${TEXT}<button aria-label="Menü" style="position:fixed;top:0;left:0">≡</button>`);
    expect(failures).toEqual([{ kind: "covered", text: "Abgabe Fallstudie", control: "Menü" }]);
  }, BROWSER_LIMIT_MS);

  it("finds a text under a static button that a fixed box round it holds in place", async () => {
    const failures = await framing(browser, `${TEXT}<div style="position:fixed;top:0;left:0"><button>Menü</button></div>`);
    expect(failures).toEqual([{ kind: "covered", text: "Abgabe Fallstudie", control: "Menü" }]);
  }, BROWSER_LIMIT_MS);

  it("passes a button inside a scroll view: it scrolls with the text, so a frame can't hide anything under it", async () => {
    const failures = await framing(browser, `
      <div style="position:relative;height:200px;overflow:auto">${TEXT}<button style="position:absolute;top:0;left:0">Aktualisieren</button></div>`);
    expect(failures).toEqual([]);
  }, BROWSER_LIMIT_MS);

  it("finds a line the window's bottom edge cuts, and passes the lines wholly inside", async () => {
    const failures = await framing(browser, `${TEXT}<div style="height:270px"></div><p style="margin:0">Klausur Mikroökonomik</p>`);
    expect(failures).toEqual([{ kind: "edge", text: "Klausur Mikroökonomik", shown: expect.any(Number), of: expect.any(Number) }]);
    expect(failures[0].shown).toBeGreaterThan(0);
    expect(failures[0].shown).toBeLessThan(failures[0].of);
  }, BROWSER_LIMIT_MS);

  it("finds a line a scroll view's edge cuts inside the window", async () => {
    const failures = await framing(browser, `
      <div style="height:100px;overflow:auto"><div style="height:90px"></div><p style="margin:0">Klausur Mikroökonomik</p><div style="height:200px"></div></div>`);
    expect(failures).toEqual([{ kind: "edge", text: "Klausur Mikroökonomik", shown: expect.any(Number), of: expect.any(Number) }]);
  }, BROWSER_LIMIT_MS);
});
