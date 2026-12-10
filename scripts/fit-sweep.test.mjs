import { describe, expect, it } from "vitest";
import { demoVariantOf } from "../packages/demo/src/variant.ts";
import { WORST_FIRST_NAMES } from "../packages/demo/src/worst.ts";
import { DEMOS, FIT_SCALES, FIT_WIDTHS, parseScales, parseWidths, sweepViewport, widthStep } from "./fit-sweep.mjs";

describe("the fit sweep's options", () => {
  it("reads widths as ranges with a step, lists, or both, ending on the range's last width", () => {
    expect(parseWidths("320-330:4")).toEqual([320, 324, 328, 330]);
    expect(parseWidths("393,320-322")).toEqual([320, 321, 322, 393]);
    expect(parseWidths("440-320")).toBeNull();
    expect(parseWidths("320-440:0")).toBeNull();
    expect(parseWidths("wide")).toBeNull();
    for (const spec of Object.values(FIT_WIDTHS)) expect(parseWidths(spec)).not.toBeNull();
  });

  it("reads text sizes within what --text-scale takes", () => {
    expect(parseScales(FIT_SCALES)).toEqual([1, 1.35, 2, 3.12]);
    expect(parseScales("1,4")).toBeNull();
    expect(parseScales("groß")).toBeNull();
  });

  it("finds the step of a sweep's widths", () => {
    expect(widthStep([320, 324, 328, 330])).toBe(4);
    expect(widthStep([320, 321, 322, 393])).toBe(1);
    expect(widthStep([393])).toBe(1);
  });

  it("offers exactly the demos the app knows", () => {
    const kinds = DEMOS.filter((demo) => demo !== "normal").map((demo) => demoVariantOf(demo)?.data);
    expect(kinds).toEqual([...Object.keys(WORST_FIRST_NAMES).map(() => "worst"), "edge", "large"]);
    const names = DEMOS.flatMap((demo) => (demoVariantOf(demo)?.data === "worst" ? [demoVariantOf(demo).firstName] : []));
    expect(new Set(names)).toEqual(new Set(Object.values(WORST_FIRST_NAMES)));
  });

  it("probes every width at every text size, each on its own page", async () => {
    const probed = [];
    const page = (scale) => ({
      viewportSize: () => ({ width: 393, height: 852 }),
      setViewportSize: async ({ width }) => probed.push([scale, width]),
      waitForTimeout: async () => undefined,
      evaluate: async (what) => (typeof what === "string" ? [{ kind: "cut", text: `T${scale}`, word: "T" }] : 0),
    });
    const closed = [];
    const open = async (scale) => (scale === 3 ? null : { page: page(scale), close: async () => closed.push(scale) });
    const swept = await sweepViewport({ open, widths: [320, 321], scales: [1, 2, 3], log: () => undefined });
    expect(probed.sort()).toEqual([[1, 320], [1, 321], [2, 320], [2, 321]]);
    expect(closed.sort()).toEqual([1, 2]);
    expect(swept.layouts).toBe(4);
    expect(swept.entries.map((entry) => [entry.key, entry.widths])).toEqual([["×1 cut: T1", [320, 321]], ["×2 cut: T2", [320, 321]]]);
  });

  it("counts a failure the baseline doesn't know only when a second probe finds it again", async () => {
    let probes = 0;
    const once = { kind: "broken", text: "in 5 Tagen", word: "Tagen", marked: "Ta|gen" };
    const page = {
      viewportSize: () => ({ width: 1164, height: 1024 }),
      setViewportSize: async () => undefined,
      waitForTimeout: async () => undefined,
      evaluate: async (what) => {
        if (typeof what !== "string") return 0;
        probes += 1;
        return probes === 1 ? [{ kind: "cut", text: "Makro II", word: "II" }, once] : [{ kind: "cut", text: "Makro II", word: "II" }];
      },
    };
    const open = async () => ({ page, close: async () => undefined });
    const swept = await sweepViewport({ open, widths: [1164], scales: [3.12], log: () => undefined });
    expect(swept.entries.map((entry) => entry.key)).toEqual(["×3.12 cut: Makro II"]);
    probes = 0;
    const knownCut = await sweepViewport({ open, widths: [1164], scales: [3.12], known: (key) => key === "×3.12 cut: Makro II", log: () => undefined });
    expect([knownCut.entries.length, probes]).toEqual([1, 2]);
  });

  it("probes a known text twice at a width it isn't known at", async () => {
    let probes = 0;
    const page = {
      viewportSize: () => ({ width: 1366, height: 1024 }),
      setViewportSize: async () => undefined,
      waitForTimeout: async () => undefined,
      evaluate: async (what) => {
        if (typeof what !== "string") return 0;
        probes += 1;
        return probes === 1 ? [{ kind: "cut", text: "Makro II", word: "II" }] : [];
      },
    };
    const open = async () => ({ page, close: async () => undefined });
    const known = (key, width) => key === "×1 cut: Makro II" && width < 1100;
    const swept = await sweepViewport({ open, widths: [1164], scales: [1], known, log: () => undefined });
    expect([swept.entries.length, probes]).toEqual([0, 2]);
  });
});
