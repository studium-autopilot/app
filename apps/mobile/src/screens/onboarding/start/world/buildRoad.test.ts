import { addDays, bundledCatalog, moduleShortCode, PROGRAMMES } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { EXAMS, road, session, timetable, TODAY } from "./fixtures";
import type { Road, RoadBox } from "./roadModel";

const weekOf = (built: Road, index: number) => built.weeks.find((week) => week.index === index);
const text = (box: RoadBox | undefined) => box?.lines.map((line) => line.text).join(" ");

describe("the road of a semester", () => {
  const built = road();

  it("has every week of the semester and today on its day", () => {
    expect(built.semester).toBeGreaterThan(20);
    expect(weekOf(built, 0)?.monday).toBe("2026-11-09");
    expect(weekOf(built, 0)?.days.map((day) => [day.number, day.today])).toEqual([
      ["9", false],
      ["10", false],
      ["11", true],
      ["12", false],
      ["13", false],
    ]);
    expect(built.weeks.map((week) => week.index)).toEqual(built.weeks.map((_, i) => i + (built.weeks[0]?.index ?? 0)));
  });

  it("lays each lecture on its day, later ones nearer to the student", () => {
    const boxes = weekOf(built, 1)?.boxes ?? [];
    expect(boxes.map(text)).toHaveLength(4);
    const [early, late] = [boxes.find((box) => box.x < 68), boxes.find((box) => box.x > 4 * 68)];
    expect(text(early)).toMatch(/Beispiel/);
    expect(late?.y).toBeGreaterThan((early?.y ?? 0) + (early?.height ?? 0));
    for (const box of boxes) expect(box.y + box.height).toBeLessThanOrEqual(built.depth * 68);
  });

  it("draws the days gone by of this week paler, and no other week's", () => {
    expect(weekOf(built, 0)?.boxes.map((box) => box.past)).toEqual([true, true, false, false]);
    expect(weekOf(built, 1)?.boxes.some((box) => box.past)).toBe(false);
  });

  it("says where a time without lectures begins, once", () => {
    expect(built.weeks.flatMap((week) => week.word ?? [])).toEqual(
      expect.arrayContaining(["Weihnachtspause", "vorlesungsfrei"]),
    );
    const words = built.weeks.slice(0, built.semester).filter((week) => week.word === "Weihnachtspause");
    expect(words).toHaveLength(1);
  });

  it("turns a session that is off over from how it was planned", () => {
    const off = timetable.sessions.map((one) =>
      one.seriesId === "probe" && one.date === "2026-11-12" ? { ...one, status: "cancelled" as const } : one,
    );
    const now = weekOf(road({ timetable: { ...timetable, sessions: off }, asPlanned: timetable }), 0)?.boxes ?? [];
    expect(now.map((box) => box.planned?.look ?? null)).toEqual([null, null, "lecture", null]);
    expect(now[2]).toMatchObject({ look: "change", changed: true });
    expect(text(now[2])).toContain("aus");
  });

  it("says the code before the name where Heute's week is wide enough for it", () => {
    const code = bundledCatalog().modules.find((one) => one.code.length === 4)?.code ?? "";
    const coded = { ...timetable, series: timetable.series.map((one) => ({ ...one, moduleCode: code })) };
    const wide = { timetable: coded, column: 130, hour: 44 };
    const first = (built: Road) => weekOf(built, 1)?.boxes[0]?.lines[0]?.text;
    expect(first(road({ ...wide, codes: true }))).toMatch(new RegExp(`^${code}`));
    expect(first(road(wide))).not.toContain(code);
    // Three modules that share a box: each strip still says whose it is.
    const codes = bundledCatalog().modules.flatMap((one) => (one.code.length === 4 ? [one.code] : []));
    const three = timetable.series.map((one, i) => ({ ...one, moduleCode: codes[i] }));
    const beside = timetable.series.map(({ id }) => session(id, "2026-11-18", "10:15", "11:45"));
    const shared = { series: three, sessions: beside };
    const strips = weekOf(road({ ...wide, timetable: shared, measure: coded, codes: true }), 1)?.boxes ?? [];
    expect(strips.map((strip) => text(strip)?.slice(0, 4)).sort()).toEqual(codes.slice(0, 3).sort());
  });

  it("tells two sessions of one module apart by their kind, also where its code is shortened", () => {
    const short = PROGRAMMES.map((one) => bundledCatalog(one.id)).flatMap((catalog) =>
      catalog.modules.flatMap(({ code }) => (moduleShortCode(catalog, code) === code ? [] : [{ catalog, code }])),
    )[0];
    expect(short).toBeDefined();
    const coded = { ...timetable, series: timetable.series.map((one) => ({ ...one, moduleCode: short?.code })) };
    const sessions = [
      session("beispiel", "2026-11-18", "10:15", "11:45", { status: "cancelled" }),
      session("muster", "2026-11-18", "10:15", "11:45"),
    ];
    const input = { timetable: { ...coded, sessions }, measure: coded, column: 166, hour: 42, codes: true };
    const boxes = weekOf(road({ ...input, ...(short && { catalog: short.catalog }) }), 1)?.boxes ?? [];
    expect(boxes.map(text).join(" | ")).toContain("Übung");
  });

  it("makes a tile of each strip where sessions share a box", () => {
    const beside = ["beispiel", "probe", "muster"].map((id) => session(id, "2026-11-18", "10:15", "13:45"));
    const boxes = weekOf(road({ timetable: { ...timetable, sessions: beside }, measure: timetable }), 1)?.boxes ?? [];
    expect(boxes.length).toBeGreaterThan(1);
    expect(new Set(boxes.map((box) => box.x)).size).toBe(1);
    boxes.slice(1).forEach((box, i) => {
      const over = boxes[i];
      expect(box.y).toBeCloseTo((over?.y ?? 0) + (over?.height ?? 0) + 1);
    });
  });

  it("keeps the lectures of a week in which the first exams are written", () => {
    const today = "2027-02-02";
    const sessions = [
      session("beispiel", "2027-02-01", "08:15", "09:45"),
      session("probe", "2027-02-04", "10:15", "11:45"),
    ];
    const week = weekOf(road({ calendar: EXAMS, today, timetable: { ...timetable, sessions } }), 0);
    expect([week?.monday, week?.kind, week?.boxes.length]).toEqual(["2027-02-01", "lecture", 2]);
  });

  it("stands a flag beside what begins at the same hour, whenever the day begins", () => {
    const sessions = [
      session("probe", "2026-11-12", "10:15", "11:45"),
      session("muster", "2026-11-12", "16:15", "17:45"),
    ];
    const flags = [{ date: "2026-11-12", kind: "deadline" as const, minute: 975 }];
    const built = road({ timetable: { ...timetable, sessions }, flags });
    const week = weekOf(built, 0);
    const box = week?.boxes.find((one) => text(one)?.includes("Musterlehre"));
    const down = (1 - (week?.flags[0]?.up ?? 0)) * built.depth * 68;
    expect(Math.abs(down - (box?.y ?? 0))).toBeLessThan(6);
  });

  it("stands a flag on its day, an earlier hour further up", () => {
    const flag = (minute: number) => ({ date: addDays(TODAY, 1), kind: "deadline" as const, minute });
    const [early, late] = weekOf(road({ flags: [flag(600), flag(1000)] }), 0)?.flags ?? [];
    expect(early?.column).toBe(3);
    expect(early?.up).toBeGreaterThan(late?.up ?? 1);
  });
});

describe("a road before its hours are known", () => {
  it("says what kinds of things will lie there, and never a course", () => {
    const words = weekOf(road({ timetable: null, sample: "said" }), 0)?.boxes.map(text) ?? [];
    expect(words.length).toBeGreaterThan(5);
    for (const word of words) expect(word).toMatch(/^(Vorlesung|Übung|Seminar|Tutorium|Abgabe)$/);
  });

  it("lays the semester's modules side by side where no hours are published", () => {
    const modules = ["Beispielkunde", "Musterlehre"].map((name, i) => ({ name, colour: i + 1 }));
    const built = road({ timetable: null, modules });
    expect(built.dated).toBe(false);
    expect(weekOf(built, 0)?.boxes.map((box) => box.of)).toEqual(["Beispielkunde", "Musterlehre"]);
  });

  it("lays no modules side by side where the hours are known and only begin later, or are over", () => {
    const modules = [{ name: "Beispielkunde", colour: 1 }];
    const later = road({ modules, today: "2026-11-04" });
    expect([later.dated, weekOf(later, 0)?.boxes.length, weekOf(later, 1)?.boxes.length]).toEqual([true, 0, 4]);
    const over = road({ calendar: EXAMS, modules, today: "2027-03-10" });
    expect([over.dated, over.weeks.some((week) => week.index >= 0 && week.boxes.length > 0)]).toEqual([true, false]);
  });
});
