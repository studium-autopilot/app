import { bundledCatalog, PROGRAMMES, moduleShortName, type WidgetSession } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { nameForms } from "../src/ui/boxLines";
import { cleanBreaks, whole } from "../src/screens/today/testing/weekDevices";
import type { WeekLine } from "./props";
import { largeWidgetSize, SMALLEST_LARGE, type WidgetSize } from "./size";
import { boxSpace, boxText, textSpace } from "./weekBox";

const session = (extra: Partial<WidgetSession> = {}): WidgetSession => ({
  date: "2026-11-16",
  startMinute: 615,
  endMinute: 705,
  kind: "lecture",
  colour: 1,
  online: false,
  cancelReason: null,
  exception: false,
  placeholder: false,
  ...extra,
});

/** iPhone SE, iPhone 17, iPhone Pro Max, iPad mini, iPad Pro 13-inch. */
const SIZES: Record<string, WidgetSize> = {
  "iPhone SE": SMALLEST_LARGE,
  "iPhone 17": largeWidgetSize({ width: 393, height: 852 }),
  "iPhone Pro Max": largeWidgetSize({ width: 430, height: 932 }),
  "iPad mini": largeWidgetSize({ width: 744, height: 1133 }),
  "iPad Pro 13-inch": largeWidgetSize({ width: 1032, height: 1376 }),
};

/** Every module of every programme by the name the app's week gives it. */
const MODULES = PROGRAMMES.flatMap(({ id }) => bundledCatalog(id).modules.map((module) => ({ code: module.code, name: moduleShortName(bundledCatalog(id), module.code) })));

const names = (lines: readonly WeekLine[]) => lines.filter((line) => line.tone === "name").map((line) => line.text);

/** The lines read as the first whole words of the name's shortest form ("Global" for "Global Strategy"). */
function firstWords(lines: readonly string[], name: string): boolean {
  const letters = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, "");
  const words = (nameForms(name).at(-1) ?? name).split(" ");
  return lines.length > 0 && words.some((_, i) => letters(words.slice(0, i + 1).join("")) === letters(lines.join("")));
}

describe("the large widget's size", () => {
  it("is Apple's for the screens the table names, in either orientation", () => {
    expect(largeWidgetSize({ width: 393, height: 852 })).toEqual({ width: 338, height: 354 });
    expect(largeWidgetSize({ width: 932, height: 430 })).toEqual({ width: 364, height: 382 });
    expect(largeWidgetSize({ width: 1366, height: 1024 })).toEqual({ width: 378.5, height: 378.5 });
    expect(largeWidgetSize({ width: 744, height: 1133 })).toEqual({ width: 305.5, height: 305.5 });
  });

  it("is the largest of its kind a screen the table doesn't name holds, never a phone's on an iPad", () => {
    // An iPhone 17 Pro (402 × 874) and an iPad Air 13-inch (1024 × 1366 rounded up to 1032 × 1376).
    expect(largeWidgetSize({ width: 402, height: 874 })).toEqual({ width: 338, height: 354 });
    expect(largeWidgetSize({ width: 1032, height: 1376 })).toEqual({ width: 378.5, height: 378.5 });
    expect(largeWidgetSize({ width: 700, height: 900 })).toEqual({ width: 305.5, height: 305.5 });
  });

  it("has the 320 × 568 pt screen's (an iPhone in Display Zoom), and a screen narrower than every row takes the smallest row", () => {
    expect(largeWidgetSize({ width: 320, height: 568 })).toEqual({ width: 292, height: 311 });
    expect(largeWidgetSize({ width: 568, height: 320 })).toEqual({ width: 292, height: 311 });
    // Wider but not taller than the row's screen, or between it and the next: the row it holds, never a larger one.
    expect(largeWidgetSize({ width: 360, height: 640 })).toEqual({ width: 292, height: 311 });
    // Narrower or shorter than every row: the smallest, not the first row of the table that is too large.
    expect(largeWidgetSize({ width: 300, height: 640 })).toEqual({ width: 292, height: 311 });
    expect(largeWidgetSize({ width: 320, height: 480 })).toEqual({ width: 292, height: 311 });
    expect(largeWidgetSize({ width: 100, height: 100 })).toEqual({ width: 292, height: 311 });
  });

  it("sets a 320 pt screen's boxes for no more room than an iPhone SE's", () => {
    const zoomed = largeWidgetSize({ width: 320, height: 568 });
    for (const rows of [5, 6, 7]) {
      const small = boxSpace(zoomed, rows);
      const se = boxSpace(SMALLEST_LARGE, rows);
      expect(small.column).toBeLessThan(se.column);
      expect(small.lines).toBeLessThanOrEqual(se.lines);
    }
  });
});

describe("a week box of the large widget names its module as the app's week does (Philip, 16.11.)", () => {
  it("names every module of every programme whole in a box of its own, on every widget size, in a week of 5 and of 7 rows", () => {
    expect(MODULES.length).toBeGreaterThan(300);
    const cut: string[] = [];
    for (const [device, size] of Object.entries(SIZES)) {
      for (const rows of [5, 7]) {
        const { column, lines } = boxSpace(size, rows);
        for (const { code, name } of MODULES) {
          const shown = names(boxText(session({ moduleCode: code, moduleName: name, room: "Kupferbau, Hörsaal 21" }), textSpace(column, 1), lines, column));
          if (!whole(shown, name) || !cleanBreaks(shown, name)) cut.push(`${device} ${rows} rows: ${code} ${name} → ${JSON.stringify(shown)}`);
        }
      }
    }
    expect(cut).toEqual([]);
  });

  it("names a module in half a column whole, by its first whole words or by its code: never by half a word or a piece under four letters, never empty", () => {
    const wrong: string[] = [];
    let codes = 0;
    for (const [device, size] of Object.entries(SIZES)) {
      const { column, lines } = boxSpace(size, 5);
      for (const { code, name } of MODULES) {
        const shown = names(boxText(session({ moduleCode: code, moduleName: name }), textSpace(column, 2), lines, column));
        const last = shown.at(-1) ?? "";
        if (shown.length === 1 && (shown[0] === code || shown[0] === code.slice(code.indexOf("-") + 1))) codes++;
        else if (!shown.length || last.endsWith("-") || !cleanBreaks(shown, name) || !(whole(shown, name) || firstWords(shown, name))) wrong.push(`${device}: ${code} ${name} → ${JSON.stringify(shown)}`);
      }
    }
    expect(wrong).toEqual([]);
    // Half an iPhone's column (about 20 pt of text) holds few names: most say their code, as every box did before.
    expect(codes).toBeGreaterThan(0);
  });

  it("puts the room under the name in the grid's form, and \"Fällt aus\" or the cohort's word in its place", () => {
    const { column, lines } = boxSpace(SIZES["iPhone 17"]!, 5);
    const width = textSpace(column, 1);
    const text = (extra: Partial<WidgetSession>) => boxText(session({ moduleCode: "B290", moduleName: "Global Strategy", room: "Kupferbau, Hörsaal 21", ...extra }), width, lines, column).map((line) => `${line.tone}:${line.text}`);
    const nbsp = String.fromCharCode(0xa0);
    expect(text({})).toEqual(["name:Global", "name:Strategy", `room:HS${nbsp}21`]);
    expect(text({ cancelReason: "cancelled", exception: true })).toEqual(["name:Global", "name:Strategy", "note:Fällt aus"]);
    expect(text({ unofficial: { startMinute: 870 } }).slice(2).join(" ")).toBe(`note:inoffiziell: note:ab${nbsp}14:30`);
    // The cohort's room in the grid's form, as the app's boxes write it.
    expect(text({ unofficial: { room: "Kupferbau, Hörsaal 22" } }).slice(2).join(" ")).toBe(`note:inoffiziell: note:HS${nbsp}22`);
    expect(text({ room: undefined, online: true })).toEqual(["name:Global", "name:Strategy", "room:online"]);
  });

  it("names a session without a module by its kind, and a code too wide for half a column without its programme's prefix", () => {
    const { column, lines } = boxSpace(SMALLEST_LARGE, 5);
    expect(names(boxText(session({ kind: "tutorial" }), textSpace(column, 1), lines, column))).toEqual(["Tutorium"]);
    const qds = boxText(session({ moduleCode: "QDS-EC1a", moduleName: "Econometrics I" }), textSpace(column, 2), lines, column);
    expect(names(qds)).toEqual(["EC1a"]);
  });

  it("sets the boxes for the widget's height: more rows, fewer lines; a bigger widget, more", () => {
    expect(boxSpace(SMALLEST_LARGE, 5).lines).toBe(3);
    expect(boxSpace(SIZES["iPhone 17"]!, 5).lines).toBe(4);
    expect(boxSpace(SIZES["iPhone 17"]!, 7).lines).toBe(3);
    expect(boxSpace(SIZES["iPad mini"]!, 7).lines).toBe(2);
    expect(boxSpace(SIZES["iPad Pro 13-inch"]!, 5).lines).toBe(4);
  });
});
