import type { GridItem, WeekGrid } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { BOX_INSET, crowdedScale, evenScale, hourAxis, hourLabelTop, place, scaleHeight, scaleY } from "./weekPlacement";

const item = (lane: number, lanes: number): GridItem =>
  ({ seriesId: `s${lane}`, column: 0, lane, lanes, aside: false, leaveRoom: false, blockStart: 600, blockEnd: 720 }) as GridItem;
const grid = (items: GridItem[]): WeekGrid => ({ startMinute: 480, items }) as unknown as WeekGrid;

describe("place", () => {
  it("puts a box BOX_INSET in from its column, the gap today's column rounds round (enclosing)", () => {
    const [drawn] = place(grid([item(0, 1)]), 100, 40, 34);
    expect(drawn?.kind === "one" && drawn.box.left).toBe(34 + BOX_INSET);
  });

  it("keeps two wide parallel sessions as their own boxes", () => {
    expect(place(grid([item(0, 2), item(1, 2)]), 250, 40).map((d) => d.kind)).toEqual(["one", "one"]);
  });

  it("merges three parallel sessions into one box, even in a wide column", () => {
    const drawn = place(grid([item(0, 3), item(1, 3), item(2, 3)]), 250, 40);
    expect(drawn).toHaveLength(1);
    expect(drawn[0]?.kind === "many" && drawn[0].boxes.length).toBe(3);
  });

  it("merges two parallel sessions too narrow for their codes", () => {
    expect(place(grid([item(0, 2), item(1, 2)]), 40, 40).map((d) => d.kind)).toEqual(["many"]);
  });

  it("merges two parallel sessions in a phone's day column, where each code would shrink below 10 pt", () => {
    // iPhone portrait: a day column is about 61 pt, so each of two lanes gets 28 pt.
    expect(place(grid([item(0, 2), item(1, 2)]), 61, 30).map((d) => d.kind)).toEqual(["many"]);
    expect(place(grid([item(0, 2), item(1, 2)]), 82, 30).map((d) => d.kind)).toEqual(["one", "one"]);
  });
});

describe("place, a course that starts later", () => {
  const exercise = { ...item(0, 1), blockStart: 855, blockEnd: 945, leaveRoom: true } as GridItem;
  const later = { ...item(1, 1), seriesId: "later", placeholder: true, aside: true, blockStart: 855, blockEnd: 945 } as GridItem;

  it("shares one box with the session beside it where its strip is too narrow for its code (an empty dashed strip, review o1)", () => {
    // iPhone: a day column of about 73 pt gives the strip 20 pt.
    const drawn = place(grid([exercise, later]), 73, 38);
    expect(drawn.map((d) => d.kind)).toEqual(["many"]);
    expect(drawn[0]?.kind === "many" && drawn[0].boxes.map((b) => b.item.seriesId)).toEqual(["s0", "later"]);
  });

  it("shares it too where its strip is too narrow for its start (\"ab 13.01.\" shrank in an iPad's strip, review 17.11.)", () => {
    // iPad Air 11" portrait to iPad Pro 13" portrait: day columns of 143 to 185 pt give the strip 40 to 52 pt.
    for (const column of [143, 173, 185]) expect(place(grid([exercise, later]), column, 46).map((d) => d.kind)).toEqual(["many"]);
  });

  it("keeps its own dashed strip where its start fits whole", () => {
    expect(place(grid([exercise, later]), 200, 46).map((d) => d.kind)).toEqual(["one", "one"]);
  });
});

describe("crowdedScale", () => {
  const three = [0, 1, 2].map((lane) => ({ ...item(lane, 3), column: 3 }));
  const week = { startMinute: 480, endMinute: 1080, items: three } as unknown as WeekGrid;
  const alike = (hours: readonly number[]) => new Set(hours).size === 1;

  it("keeps every hour alike without a merged box", () => {
    const even = evenScale(week, 38);
    expect(even.hours).toHaveLength(10);
    expect(scaleY(even, 600)).toBe(76);
    expect(scaleHeight(even)).toBe(380);
  });

  it("grows every hour alike, one time scale, until each module is named (hours of 44, 53 and 50 pt read as a misdrawn grid)", () => {
    // An iPhone's day column of 61 pt: three sessions 10–12 whose names take six lines: 6 + 6 × 16 = 102 pt.
    const scale = crowdedScale(week, 61, 38, 20, () => ({ must: 102, want: 150 }), 1);
    expect(scale.hours).toEqual(Array.from({ length: 10 }, () => 52));
    const box = place(week, 61, scale, 20)[0];
    expect(box?.kind === "many" && Math.max(...box.boxes.map((b) => b.top + b.height)) - Math.min(...box.boxes.map((b) => b.top))).toBe(102);
  });

  it("leaves the hours as they are where the box is tall enough", () => {
    expect(crowdedScale(week, 61, 38, 20, () => ({ must: 60, want: 60 })).hours.every((h) => h === 38)).toBe(true);
  });

  it("grows for rooms by `roomGrowth` at most, short of what they ask rather than not at all (review 17.11.)", () => {
    // iPhone 18 Pro, Thursday 10–12: three names in five lines (88 pt), with their rooms eight (136 pt). On an iPhone rooms
    // grow nothing (`roomGrowth` 1): the names alone set the scale.
    expect(crowdedScale(week, 64, 38, 20, () => ({ must: 88, want: 136 }), 1).hours[0]).toBe(45);
    // On an iPad a third at most: 136 pt asked 69 pt an hour, the scale stops at 44 × 4/3. It fell back to the names before.
    const ipad = crowdedScale(week, 138, 44, 34, () => ({ must: 56, want: 136 }));
    expect(ipad.hours[0]).toBe(Math.ceil((44 * 4) / 3));
    expect(alike(ipad.hours)).toBe(true);
    // What the rooms ask within that third, they get.
    expect(crowdedScale(week, 138, 44, 34, () => ({ must: 56, want: 104 })).hours[0]).toBe(53);
  });

  it("grows nothing for a box shorter than an hour: one 45-minute tutorial made every hour of an iPhone's week 54 pt (review 17.11.)", () => {
    const tutorial = { ...item(0, 1), blockStart: 735, blockEnd: 780 } as GridItem;
    const alone = { ...week, items: [tutorial] } as WeekGrid;
    // 12:15–13:00: "Global" over "Strategy", 36 pt in three quarters of an hour. Grown alone, its hours stood taller than the
    // others; grown alike, all of them. It names its module by the first words its line holds (`nameHead`).
    for (const must of [36, 54, 86]) expect(crowdedScale(alone, 64, 38, 20, () => ({ must, want: must }), 1).hours.every((h) => h === 38), `${must} pt`).toBe(true);
    // Beside the week's other boxes it takes their scale and changes it in no hour.
    const crowded = { ...week, items: [...three, tutorial] } as WeekGrid;
    const need = (items: readonly GridItem[]) => (items.includes(tutorial) ? { must: 54, want: 54 } : { must: 88, want: 88 });
    expect(crowdedScale(crowded, 64, 38, 20, need, 1).hours).toEqual(Array.from({ length: 10 }, () => 45));
  });

  it("grows nothing for a box that would need more than half again: it names what fits, the scale stays", () => {
    // Three long titles at once asked 2.45 times an iPhone's hour (review 17.11.); grown by half, they still didn't fit.
    expect(crowdedScale(week, 64, 38, 20, () => ({ must: 186, want: 186 }), 1).hours.every((h) => h === 38)).toBe(true);
    // Up to half again, the scale grows alike.
    expect(crowdedScale(week, 64, 38, 20, () => ({ must: 112, want: 112 }), 1).hours.every((h) => h === 57)).toBe(true);
  });
});

describe("the hour axis", () => {
  // The system font's tabular figures are 0.6 em: what "19" takes at 12 pt times the text scale.
  const figures = (hour: number, scale: number) => String(hour).length * 0.6 * 12 * scale;

  it("keeps an iPhone's 20 pt and an iPad's 34 pt at the default text size", () => {
    expect(hourAxis(19, true, 1)).toEqual({ width: 20, label: 16 });
    expect(hourAxis(19, false, 1)).toEqual({ width: 34, label: 28 });
  });

  it("widens until the latest hour fits on one line (at xxxLarge an iPhone broke \"08\" into a \"0\" over an \"8\", 13.11.)", () => {
    for (const scale of [1, 1.12, 1.24, 1.35, 1.6]) {
      for (const names of [true, false]) {
        const axis = hourAxis(19, names, scale);
        expect(axis.label, `${scale} ${names}`).toBeGreaterThanOrEqual(figures(19, scale));
        expect(axis.width - axis.label).toBe(names ? 4 : 6);
      }
    }
    expect(hourAxis(19, true, 1.35).width).toBe(25);
  });

  it("needs room for one figure only where the grid ends before ten", () => {
    expect(hourAxis(9, true, 1.6).label).toBeLessThan(hourAxis(19, true, 1.6).label);
  });

  it("centres each number on its line, also where a larger text size makes the line taller", () => {
    // The 16 pt line at the default size; 21.6 pt at xxxLarge (React Native grows the line height with the text).
    expect(hourLabelTop(80, 16)).toBe(72);
    expect(hourLabelTop(80, 21.6) + 21.6 / 2).toBe(80);
  });
});
