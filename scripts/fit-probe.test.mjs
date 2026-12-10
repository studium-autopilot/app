import { existsSync } from "node:fs";
import { chromium } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { emergencyBreaks, exceeded, lineNumbers, lineStarts, markedWord, plain, PROBE_SOURCE, settleLayout, wordSpans } from "./fit-probe.mjs";

const SHY = String.fromCharCode(0xad);
const NBSP = String.fromCharCode(0xa0);
const JOINER = String.fromCharCode(0x2060);
const ZWSP = String.fromCharCode(0x200b);
const box = (top, bottom, left = 0, right = 10) => ({ top, bottom, left, right });

describe("the probe's helpers", () => {
  it("splits words at spaces and zero-width spaces, never at no-break spaces", () => {
    const text = `Hörsaal${NBSP}21 rethinkingtue${ZWSP}.wordpress`;
    expect(wordSpans(text).map(({ start, end }) => text.slice(start, end))).toEqual([`Hörsaal${NBSP}21`, "rethinkingtue", ".wordpress"]);
    expect(wordSpans("  ")).toEqual([]);
  });

  it("shows a text without soft hyphens and joiners, no-break spaces as spaces", () => {
    expect(plain(`Jah${SHY}res${SHY}ab${SHY}schluss${JOINER}${NBSP}· 12:00 `)).toBe("Jahresabschluss · 12:00");
  });

  it("numbers lines by overlap, so a taller box on the same line joins it", () => {
    expect(lineNumbers([box(0, 20), box(2, 18), null, box(24, 44), box(0, 20), box(20, 26)])).toEqual([0, 0, null, 1, 0, 2]);
  });

  it("finds where a new line starts inside a word, skipping characters without a box", () => {
    expect(lineStarts([0, 0, null, 1, 1, 2])).toEqual([3, 5]);
    expect(lineStarts([null, 0, 0])).toEqual([]);
  });

  it("calls a break an emergency only where the browser had no place of its own", () => {
    expect(emergencyBreaks([5, 10], [5])).toEqual([10]);
    expect(emergencyBreaks([5], [5, 9])).toEqual([]);
  });

  it("marks the breaks in the word", () => {
    expect(markedWord("Ostermontag", [10])).toBe("Ostermonta|g");
    expect(markedWord(`Jah${SHY}res`, [4])).toBe("Jah|res");
  });

  it("finds the clip a box sticks out of: a point sideways, a third of its height up or down", () => {
    const clip = { left: 0, top: 0, right: 100, bottom: 40, x: true, y: true };
    expect(exceeded(box(0, 18, 0, 100.9), [clip])).toBeNull();
    expect(exceeded(box(0, 18, 0, 102), [clip])).toBe(clip);
    expect(exceeded(box(25, 45), [clip])).toBeNull();
    expect(exceeded(box(30, 48), [clip])).toBe(clip);
    expect(exceeded(box(30, 48), [{ ...clip, y: false }])).toBeNull();
  });
});

// The probe in Chromium on fixture pages; skipped where Playwright's Chromium isn't installed (CI installs none).
const installed = existsSync(chromium.executablePath());
const FONT = "font:16px/20px Arial,sans-serif;";

/** One fixture: a body of the given HTML at 390 × 600, probed after it settled. */
async function probe(browser, html) {
  const page = await browser.newPage({ viewport: { width: 390, height: 600 } });
  await page.setContent(`<html lang="de"><body style="margin:0;${FONT}">${html}</body></html>`);
  await page.evaluate(settleLayout, 1000);
  const failures = await page.evaluate(PROBE_SOURCE);
  await page.close();
  return failures;
}

// A guard against a stuck browser, not a slow one: launching Chromium and probing a page passed 30 s with the PC at its memory
// limit (1.12.2026).
const BROWSER_LIMIT_MS = 120_000;

describe.skipIf(!installed)("the probe in Chromium", () => {
  let browser;
  beforeAll(async () => {
    browser = await chromium.launch();
  }, BROWSER_LIMIT_MS);
  afterAll(async () => browser?.close());

  it("finds a text cut by one line's ellipsis and by a line clamp", async () => {
    const failures = await probe(browser, `
      <div style="width:120px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Quantitative Methoden</div>
      <div style="width:120px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:clip">eins zwei drei vier fünf sechs sieben acht</div>`);
    expect(failures).toEqual([
      { kind: "cut", text: "Quantitative Methoden", word: "Methoden" },
      { kind: "cut", text: "eins zwei drei vier fünf sechs sieben acht", word: expect.any(String) },
    ]);
  }, BROWSER_LIMIT_MS);

  it("finds a word broken inside where it has no break of its own", async () => {
    const failures = await probe(browser, `<div style="width:60px;overflow-wrap:break-word">Ostermontag</div>`);
    expect(failures).toEqual([{ kind: "broken", text: "Ostermontag", word: "Ostermontag", marked: expect.stringMatching(/^Oster\w*\|\w+$/) }]);
  }, BROWSER_LIMIT_MS);

  it("passes a break between two inline parts of a text, and finds one inside a part", async () => {
    const failures = await probe(browser, `
      <div style="width:150px;overflow-wrap:break-word">Buchhaltung<span style="margin-left:60px">überfällig</span></div>
      <div style="width:85px;overflow-wrap:break-word">Ostermon<span style="color:red">tag</span></div>`);
    expect(failures).toEqual([{ kind: "broken", text: "Ostermontag", word: "Ostermontag", marked: expect.stringMatching(/^Ostermont?a?\|/) }]);
  }, BROWSER_LIMIT_MS);

  it("finds a text sticking out of a clipping parent and past the window", async () => {
    const failures = await probe(browser, `
      <div style="width:100px;height:20px;overflow:hidden"><div style="white-space:nowrap">Kupferbau, Hörsaal 21</div></div>
      <div style="width:600px">Universitätsbibliothek, Historischer Lesesaal im Bonatzbau, Wilhelmstraße 32</div>`);
    expect(failures.map(({ kind, word }) => [kind, word])).toEqual([["overflow", "Hörsaal"], ["overflow", expect.any(String)]]);
  }, BROWSER_LIMIT_MS);

  it("passes a clean page: wrapped words, breaks at soft hyphens, hyphens and zero-width spaces, hidden and scrolled text", async () => {
    const failures = await probe(browser, `
      <div style="width:200px;overflow-wrap:break-word">Abgabe der Fallstudie zur Unternehmensbewertung in der Gruppe</div>
      <div style="width:70px;overflow-wrap:break-word">Jah${SHY}res${SHY}ab${SHY}schluss</div>
      <div style="width:90px;overflow-wrap:break-word">Marie-Christine</div>
      <div style="width:110px;overflow-wrap:break-word">rethinkingtue${ZWSP}.wordpress${ZWSP}.com</div>
      <div style="width:100px;overflow-x:auto"><div style="white-space:nowrap">Ein Streifen, der seitlich weiterläuft</div></div>
      <div style="height:0;overflow:hidden">Zugeklappt und verborgen</div>
      <div style="opacity:0">Unsichtbar gemessen</div>
      <div style="position:absolute;left:-2000px">Außerhalb des Fensters</div>`);
    expect(failures).toEqual([]);
  }, BROWSER_LIMIT_MS);
});
