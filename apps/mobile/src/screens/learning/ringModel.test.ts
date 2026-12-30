import { describe, expect, it } from "vitest";
import { ringsLocked, ringsNow, ringsOf, ringsOpen, type RingModule } from "./ringModel";
import { SUNDAY, testChapter, testModule } from "./planTesting";

const module = (code: string, chapters: number): RingModule => ({
  code,
  lit: Array.from({ length: chapters }, (_, i) => i < chapters / 2),
});

describe("the lock's rings", () => {
  it("stay inside the square and never touch, for one module as for eight", () => {
    for (const count of [1, 3, 6, 8]) {
      const rings = ringsOf(
        Array.from({ length: count }, (_, i) => module(`M${i}`, 9)),
        360,
      );
      expect(rings).toHaveLength(count);
      expect(Math.max(...rings.map((r) => r.radius + r.width / 2))).toBeCloseTo(180);
      for (const [i, ring] of rings.entries()) {
        expect(ring.radius - ring.width / 2).toBeGreaterThan(20);
        if (i) expect(ring.radius - rings[i - 1]!.radius).toBeGreaterThan(ring.width);
      }
    }
  });

  it("leave a gap between two segments, however many chapters a module has", () => {
    for (const chapters of [2, 6, 16, 60]) {
      const [ring] = ringsOf([module("M", chapters), module("N", 5), module("O", 5), module("P", 5)], 340);
      const { segments, radius, width } = ring!;
      const last = segments[0]!.pills.at(-1)!;
      const next = segments[1]!.pills[0]!;
      const between = ((next.angle - last.angle) / 180) * Math.PI * radius;
      expect(between).toBeGreaterThan((last.length + next.length) / 2);
      expect(width).toBeGreaterThan(0);
    }
  });

  it("show a module with more chapters than fit by its share", () => {
    const [ring] = ringsOf([module("M", 60), module("N", 5)], 200);
    const lit = ring!.segments.filter((s) => s.lit).length;
    expect(ring!.segments.length).toBeLessThan(60);
    expect(lit / ring!.segments.length).toBeCloseTo(0.5, 1);
  });

  it("show that share wherever in the module its chapters are, and all of it only when all are", () => {
    const share = (on: (chapter: number) => boolean) => {
      const lit = Array.from({ length: 60 }, (_, i) => on(i));
      const { segments } = ringsOf([{ code: "M", lit }, module("N", 5)], 200)[0]!;
      return segments.filter((s) => s.lit).length / segments.length;
    };
    expect(share((i) => i % 3 === 0)).toBeCloseTo(1 / 3, 1);
    expect(share((i) => i % 3 !== 0)).toBeCloseTo(2 / 3, 1);
    expect(share((i) => i === 31)).toBeGreaterThan(0);
    expect(share((i) => i !== 31)).toBeLessThan(1);
    expect([share(() => false), share(() => true)]).toEqual([0, 1]);
  });

  it("draw nothing wrong for a module without a chapter", () => {
    expect(ringsOf([{ code: "M", lit: [] }], 200)[0]!.segments).toHaveLength(1);
  });
});

describe("what is lit", () => {
  const chapter = (n: string, share: number) => ({ ...testChapter("S100", n, SUNDAY), share });
  const plan = {
    modules: [testModule("S100", [chapter("1", 1), chapter("2", 0.5), chapter("3", 1)])],
    without: [{ moduleCode: "B180", exam: SUNDAY, examEstimated: false }],
  };

  it("while an assistant fills it, only chapters really understood, each module in its place", () => {
    const [first, second] = ringsNow(plan);
    expect(first).toMatchObject({ code: "B180" });
    expect(first!.lit.some(Boolean)).toBe(false);
    expect(second).toEqual({ code: "S100", lit: [true, false, true] });
  });

  it("locked, some of every ring; open, all of it", () => {
    for (const ring of ringsLocked(plan)) expect(new Set(ring.lit)).toEqual(new Set([true, false]));
    for (const ring of ringsOpen(plan)) expect(ring.lit.every(Boolean)).toBe(true);
  });
});
