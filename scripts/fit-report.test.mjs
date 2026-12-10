import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compare, createFindings, findingKey, fitGroup, fitReport, readBaseline, widthRanges, writeBaseline } from "./fit-report.mjs";

const broken = { kind: "broken", text: "Ostermontag", word: "Ostermontag", marked: "Ostermonta|g" };
const cut = { kind: "cut", text: "Makro II", word: "II" };

const screen = { route: "/", demo: "normal", noDemo: false, desktop: false, viewport: "ipad", date: "2026-11-16", time: "14:00", steps: [] };

describe("fit groups", () => {
  it("names a demo's screen as the baseline has it", () => {
    expect(fitGroup(screen)).toBe("/ normal ipad 2026-11-16 14:00");
    expect(fitGroup({ ...screen, demo: "worst", steps: [{ kind: "tap", value: "Noch diese Woche" }] })).toBe(
      "/ worst ipad 2026-11-16 14:00 tap Noch diese Woche",
    );
  });

  it("gives the first start and the Windows app's screens groups of their own", () => {
    expect(fitGroup({ ...screen, noDemo: true })).toBe("/ no-demo ipad 2026-11-16 14:00");
    expect(fitGroup({ ...screen, noDemo: true, demo: "worst" })).toBe("/ no-demo ipad 2026-11-16 14:00");
    expect(fitGroup({ ...screen, desktop: true })).toBe("/ normal desktop ipad 2026-11-16 14:00");
    expect(fitGroup({ ...screen, noDemo: true, desktop: true })).toBe("/ no-demo desktop ipad 2026-11-16 14:00");
  });
});

describe("fit findings", () => {
  it("writes widths as runs of one step", () => {
    expect(widthRanges([322, 320, 321, 340, 330], 1)).toBe("320-322,330,340");
    expect(widthRanges([744, 748, 752, 760], 4)).toBe("744-752,760");
  });

  it("keys a broken word by its word, a cut text by its text alone", () => {
    expect(findingKey({ scale: 1.35, ...broken })).toBe("×1.35 broken: Ostermontag » Ostermontag");
    expect(findingKey({ scale: 1, ...cut })).toBe("×1 cut: Makro II");
    expect(findingKey({ scale: 1, kind: "cut", text: "x".repeat(200), word: "x" })).toHaveLength("×1 cut: ".length + 111);
  });

  it("keys a time of day as HH:MM, which the running clock moves", () => {
    expect(findingKey({ scale: 2, kind: "overflow", text: "Aktualisiert 14:01", word: "14:01" })).toBe("×2 overflow: Aktualisiert HH:MM");
    expect(findingKey({ scale: 2, kind: "broken", text: "in 12 Tagen · 9:00 · Quant.", word: "9:00" })).toBe("×2 broken: in 12 Tagen · HH:MM · Quant. » HH:MM");
    expect(findingKey({ scale: 1, kind: "cut", text: "WS 2026/27 · 1.35", word: "1.35" })).toBe("×1 cut: WS 2026/27 · 1.35");
  });

  it("collects one entry per text and size, whatever word is hidden first at each width", () => {
    const findings = createFindings();
    findings.add(1, 320, [cut, broken]);
    findings.add(1, 321, [{ ...cut, word: "Makro" }, broken]);
    findings.add(2, 320, [cut]);
    expect(findings.entries().map(({ key, widths, word }) => [key, widths, word])).toEqual([
      ["×1 cut: Makro II", [320, 321], "II"],
      ["×1 broken: Ostermontag » Ostermontag", [320, 321], "Ostermontag"],
      ["×2 cut: Makro II", [320], "II"],
    ]);
  });

  it("parts new, known and gone, and says nothing is gone when the baseline swept otherwise", () => {
    const findings = createFindings();
    findings.add(1, 320, [cut, broken]);
    const known = { sweep: "widths 320-440:1, scales 1", failures: { "×1 cut: Makro II": "320-330", "×1 cut: Mikro II": "400" } };
    const same = compare(findings.entries(), known, "widths 320-440:1, scales 1", 1);
    expect(same.fresh.map((entry) => entry.key)).toEqual(["×1 broken: Ostermontag » Ostermontag"]);
    expect(same.kept.map((entry) => entry.key)).toEqual(["×1 cut: Makro II"]);
    expect(same.gone).toEqual(["×1 cut: Mikro II"]);
    const narrower = compare(findings.entries(), known, "widths 320-330:1, scales 1", 1);
    expect([narrower.gone, narrower.unseen]).toEqual([[], 1]);
    expect(compare(findings.entries(), undefined, "any", 1).fresh).toHaveLength(2);
  });

  it("counts a known text as new when it fails more than one step past every width it is known at", () => {
    const abgehakt = { kind: "broken", text: "noch nichts abgehakt · 16 Karten …", word: "abgehakt", marked: "abge|hakt" };
    const known = { sweep: "widths 320-440:1, scales 1", failures: { [findingKey({ scale: 1, ...abgehakt })]: "320-334" } };
    const at = (widths) => {
      const findings = createFindings();
      for (const width of widths) findings.add(1, width, [abgehakt]);
      const { fresh, kept } = compare(findings.entries(), known, known.sweep, 1);
      return [fresh.length, kept.length];
    };
    // The reviewer's probe: known at 320-334 (/ normal iphone), now broken at the standard iPhone widths too.
    expect(at([393, 402, 430, 440])).toEqual([1, 0]);
    expect(at([320, 321, 393])).toEqual([1, 0]);
    // Within its range, or a step or a few points beside it, as a layout moved by a point moves it: still known.
    expect(at([320, 325, 334])).toEqual([0, 1]);
    expect(at([335])).toEqual([0, 1]);
    expect(at([338])).toEqual([0, 1]);
    expect(at([339])).toEqual([1, 0]);
    // On the iPad a sweep step is 4 pt: one step past is known, two are not.
    const ipad = { sweep: "s", failures: { "×1 cut: Makro II": "1024-1100" } };
    const onIpad = (width) => {
      const findings = createFindings();
      findings.add(1, width, [cut]);
      return compare(findings.entries(), ipad, "s", 4).fresh.length;
    };
    expect([onIpad(1020), onIpad(1104), onIpad(1108), onIpad(1016)]).toEqual([0, 0, 1, 1]);
  });

  it("writes fit.txt with a line per finding and the summary, and the baseline group by group", () => {
    const findings = createFindings();
    findings.add(1, 320, [cut, broken]);
    findings.add(1, 321, [broken]);
    findings.add(1, 400, [broken]);
    const entries = findings.entries();
    const known = { sweep: "s", failures: { "×1 cut: Makro II": "320", "×1 cut: Alt": "330", "×1 broken: Ostermontag » Ostermontag": "320-322" } };
    const group = { group: "/termine normal ipad", sweep: "s", step: 1, entries, verdict: compare(entries, known, "s", 1) };
    const { text, total, alerts } = fitReport([group], { seconds: 12.4, layouts: 2 });
    expect(text.split("\n")).toEqual([
      "# /termine normal ipad — s",
      "new   w 320-321,400 ×1 broken: Ostermontag » Ostermontag (Ostermonta|g) (known at 320-322)",
      "known w 320 ×1 cut: Makro II » II",
      "gone  ×1 cut: Alt",
      "fit: 2 failures (1 new, 1 known), 1 known no longer fail; 1 cut, 1 broken, 0 overflow; 2 layouts in 12 s",
      "",
    ]);
    expect(total.fresh).toBe(1);
    expect(alerts).toEqual([
      "/termine normal ipad: new   w 320-321,400 ×1 broken: Ostermontag » Ostermontag (Ostermonta|g) (known at 320-322)",
      "/termine normal ipad: gone  ×1 cut: Alt",
    ]);

    const path = join(mkdtempSync(join(tmpdir(), "fit-")), "baseline.json");
    writeBaseline(path, { "/other": { sweep: "s", failures: { "×1 cut: B": "320" } } }, [group]);
    expect(readBaseline(path)).toEqual({
      "/other": { sweep: "s", failures: { "×1 cut: B": "320" } },
      "/termine normal ipad": { sweep: "s", failures: { "×1 broken: Ostermontag » Ostermontag": "320-321,400", "×1 cut: Makro II": "320" } },
    });
    expect(readFileSync(path, "utf8").endsWith("\n")).toBe(true);
  });

  it("refuses to record a screen the baseline holds with another sweep, and then writes nothing", () => {
    const full = "widths 320-440:1, scales 1,1.35,2,3.12";
    const baseline = { "/mensa normal iphone": { sweep: full, failures: { "×1 cut: Makro II": "320-330", "×2 cut: Makro II": "320-440" } } };
    const findings = createFindings();
    findings.add(1, 393, [cut]);
    const run = (sweep, group = "/mensa normal iphone") => ({ group, sweep, step: 1, entries: findings.entries() });
    const path = join(mkdtempSync(join(tmpdir(), "fit-")), "baseline.json");
    // The reviewer's probe: --fit-widths 393 --fit-scales 1 on Mensa would have dropped its 17 known entries.
    expect(writeBaseline(path, baseline, [run("widths 393, scales 1")])).toEqual(["/mensa normal iphone"]);
    expect(writeBaseline(path, baseline, [run(full), run("widths 393, scales 1", "/mensa normal ipad")])).toEqual([]);
    expect(Object.keys(readBaseline(path))).toEqual(["/mensa normal ipad", "/mensa normal iphone"]);
    expect(existsSync(path)).toBe(true);
    const refusedPath = join(mkdtempSync(join(tmpdir(), "fit-")), "baseline.json");
    expect(writeBaseline(refusedPath, baseline, [run(full, "/new"), run("widths 393, scales 1")])).toEqual(["/mensa normal iphone"]);
    expect(existsSync(refusedPath)).toBe(false);
  });
});
