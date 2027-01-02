import { describe, expect, it } from "vitest";
import { anchored, layNames, placeOf, reach, type Measure, type NameItem } from "./names";

const wide = (each: number) => (text: string) => text.length * each;
const measure: Measure = { large: wide(16), small: wide(13), fine: wide(10), degree: wide(9), meta: wide(9) };
const programme = (name: string, more: Partial<Extract<NameItem, { kind: "name" }>> = {}): NameItem => ({
  ...{ key: name, kind: "name", name, degree: null, meta: null },
  ...more,
});
const lines = (item: NameItem) => layNames([item], measure, 0, null).rows[0]?.lines ?? [];

describe("a programme's name on its key", () => {
  it("is as large as it fits, and breaks between words where it doesn't", () => {
    expect(lines(programme("Biologie"))).toMatchObject([{ text: "Biologie", font: "large" }]);
    const long = lines(programme("Geschichte der Naturwissenschaften und der Technik"));
    expect(long.length).toBeGreaterThan(1);
    expect(long.map((line) => line.text).join(" ")).toBe("Geschichte der Naturwissenschaften und der Technik");
  });

  it("leaves the degree its room at the right edge", () => {
    const [name, degree] = lines(programme("Biologie", { degree: "B.Sc." }));
    expect(degree?.x).toBe(500 - 20 - measure.degree("B.Sc."));
    expect((name?.x ?? 0) + measure.large("Biologie")).toBeLessThan(degree?.x ?? 0);
  });
});

describe("the list on the ground", () => {
  const first = layNames(
    ["A", "B", "C"].map((name) => programme(name)),
    measure,
    1,
    null,
  );

  it("runs from the far end to the student, and the anchor lies where this week does", () => {
    expect(first.rows.map((row) => row.key)).toEqual(["A", "B", "C"]);
    expect(first.rows.map((row) => Math.sign(Math.round(row.to.y * 100)))).toEqual([1, 0, -1]);
    expect(reach(first).far).toBeGreaterThan(reach(first).near);
  });

  it("moves what stays, sinks what goes and raises what comes", () => {
    const next = layNames([programme("C"), programme("D")], measure, 1, { list: first, moved: 1 });
    const at = (key: string, moved: number) => {
      const row = next.rows.find((one) => one.key === key);
      return row ? placeOf(row, moved) : null;
    };
    expect(at("C", 0)?.y).toBeCloseTo(first.rows[2]?.to.y ?? 0);
    expect(at("C", 1)).toEqual({ y: 0.9, there: 1 });
    expect([at("A", 0)?.there, at("A", 1)?.there]).toEqual([1, 0]);
    expect([at("D", 0)?.there, at("D", 1)?.there]).toEqual([0, 1]);
  });

  it("is laid round the chosen row without anything being seen to move", () => {
    const { list, by } = anchored(first, "C");
    expect(list.anchor).toBe(2);
    expect(list.rows.map((row) => row.to.y + by)).toEqual(first.rows.map((row) => row.to.y));
    expect(anchored(first, "unknown")).toEqual({ list: first, by: 0 });
  });
});
