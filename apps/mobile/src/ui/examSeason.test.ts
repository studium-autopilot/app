import type { Exam, ExamOverview, ExamPeriod, Registration, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { contrast } from "./colour";
import { examColours, examSeason, periodStrip, pinPlaces, pinRows, seasonLabel, type SeasonPeriod, type SeasonWindow } from "./examSeason";
import { LOOKS, themeFor } from "./theme";

const MAIN: ExamPeriod = { semester: "WS 2026/27", sitting: "main", start: "2027-01-29", end: "2027-02-13", estimated: false };
const RESIT: ExamPeriod = { semester: "WS 2026/27", sitting: "resit", start: "2027-03-30", end: "2027-04-10", estimated: true };

function exam(date: string, code: string, overrides: Partial<Exam> = {}): Exam {
  const event = { id: `${code}-${date}`, title: `Klausur ${code}`, start: date } as StudyEvent;
  return { event, moduleCode: code, date, sitting: "main", interimTest: false, estimated: false, done: false, open: true, ...overrides };
}

function window(from: string, until: string, phase: Registration["phase"]): Registration {
  return { event: { id: `w-${from}`, title: "Prüfungsanmeldung", start: from } as StudyEvent, from, until, phase, registered: false, eventIds: [`w-${from}`] };
}

function overview(overrides: Partial<ExamOverview> = {}): ExamOverview {
  return { periods: [], dateToFollow: [], outsidePeriods: [], windows: [], registrationOf: {}, ...overrides };
}

describe("examSeason", () => {
  const b180 = exam("2027-01-30", "B180");
  const s100 = exam("2027-02-08", "S100");
  const resitB110 = exam("2027-04-01", "B110", { sitting: "resit" });
  const test = exam("2026-12-04", "S100", { interimTest: true });
  const season = examSeason(
    overview({
      periods: [
        { period: MAIN, exams: [b180, s100], otherSitting: [], registration: null, due: [] },
        { period: RESIT, exams: [], otherSitting: [resitB110], registration: null, due: [] },
      ],
      outsidePeriods: [test],
      windows: [window("2026-12-07", "2027-01-18", "upcoming")],
    }),
    "2026-11-15",
  )!;

  it("runs from the first of this month to a week after the last period", () => {
    expect([season.from, season.to]).toEqual(["2026-11-01", "2027-04-16"]);
    expect(season.months.map((m) => m.month)).toEqual([11, 12, 1, 2, 3, 4]);
    expect(season.months[0]?.at).toBe(0);
  });

  it("places days as shares of the width: today, periods, windows and exam dots", () => {
    const days = 167; // 01.11.2026 – 16.04.2027
    expect(season.today).toBeCloseTo(14.5 / days);
    expect(season.periods[0]?.from).toBeCloseTo(89 / days);
    expect(season.periods[0]?.to).toBeCloseTo(105 / days);
    expect(season.windows[0]?.from).toBeCloseTo(36 / days);
    expect(season.marks.map((m) => `${m.exam.moduleCode}:${m.state}${m.exam.interimTest ? ":zt" : ""}`)).toEqual([
      "B110:other",
      "S100:open:zt",
      "B180:open",
      "S100:open",
    ]);
  });

  it("counts down to the next exam, never to an interim test", () => {
    expect(season.next?.moduleCode).toBe("B180");
  });

  it("cuts a window that began before this month at the chart's start, with today inside it", () => {
    // 01.01. – 24.01.: the open window 07.12. – 18.01. starts at the left edge; the today line crosses it.
    const open = examSeason(overview({ windows: [window("2026-12-07", "2027-01-18", "open")] }), "2027-01-05")!;
    const w = open.windows[0]!;
    expect(w.from).toBe(0);
    expect(w.to).toBeCloseTo(18 / 24);
    expect(open.today).toBeGreaterThan(w.from);
    expect(open.today).toBeLessThan(w.to);
  });

  it("draws nothing when nothing lies ahead", () => {
    expect(examSeason(overview({ outsidePeriods: [] }), "2026-11-15")).toBeNull();
  });

  it("starts a few days before a period that began before this month, naming that month only where it has room", () => {
    const both = [
      { period: MAIN, exams: [b180, s100], otherSitting: [], registration: null, due: [] },
      { period: RESIT, exams: [], otherSitting: [], registration: null, due: [] },
    ];
    const running = examSeason(overview({ periods: both }), "2027-02-01")!;
    expect(running.from).toBe("2027-01-26");
    // January's six days on the card leave no room for its name; February's first day has its hairline.
    expect(running.months.map((m) => [m.month, m.line])).toEqual([
      [2, true],
      [3, true],
      [4, true],
    ]);
    const resit = examSeason(overview({ periods: [{ period: RESIT, exams: [], otherSitting: [], registration: null, due: [] }] }), "2027-04-05")!;
    expect([resit.from, resit.months.map((m) => [m.month, m.line, m.at])]).toEqual(["2027-03-27", [[3, false, 0], [4, true, 5 / 21]]]);
  });

  it("drops a month label without room after it", () => {
    const short = examSeason(overview({ periods: [{ period: { ...MAIN, start: "2026-11-20", end: "2026-11-25" }, exams: [], otherSitting: [], registration: null, due: [] }] }), "2026-11-15")!;
    // 01.11. – 01.12.: December starts at 30/31 of the width, too close to the end for its label.
    expect(short.months.map((m) => m.month)).toEqual([11]);
  });

  it("calls a past exam written only when the list does: registered, ticked, done or with a result (reviews X1, Y1)", () => {
    const sat = (overrides: Partial<Exam>) => exam("2027-01-30", "B180", { open: false, ...overrides });
    // [the exam, whether the list gives it a result, the mark's state]
    const cases: [Partial<Exam>, boolean, string][] = [
      [{}, false, "missed"],
      [{ moduleStatus: "planned" }, false, "missed"],
      [{ moduleStatus: "registered" }, false, "past"],
      [{ done: true }, false, "past"],
      [{ moduleStatus: "failed" }, true, "past"],
      [{ done: true, moduleStatus: "passed" }, true, "passed"],
      [{ done: true, moduleStatus: "recognised" }, true, "passed"],
      [{ interimTest: true }, false, "past"],
    ];
    for (const [overrides, result, state] of cases) {
      const written = sat(overrides);
      const graded = new Set(result ? [written.event.id] : []);
      const season = examSeason(overview({ periods: [{ period: MAIN, exams: [written, s100], otherSitting: [], registration: null, due: [] }] }), "2027-02-08", graded)!;
      expect([overrides, season.marks.find((m) => m.exam === written)?.state]).toEqual([overrides, state]);
    }
  });
});

describe("seasonLabel", () => {
  const period = {} as SeasonPeriod;
  const window = {} as SeasonWindow;

  it("counts periods and windows, one in the singular, and no marks beside the lanes' counts (review W5)", () => {
    expect(seasonLabel({ periods: [period], windows: [window] })).toBe("Prüfungszeit: 1 Prüfungsphase, 1 Anmeldezeitraum");
    expect(seasonLabel({ periods: [period, period], windows: [window, window] })).toBe("Prüfungszeit: 2 Prüfungsphasen, 2 Anmeldezeiträume");
  });
});

describe("periodStrip", () => {
  it("has a cell per day, an exam winning over the other sitting, and pins by day", () => {
    const strip = periodStrip(
      {
        period: { ...MAIN, end: "2027-02-01" },
        exams: [exam("2027-01-30", "B180", { done: true, moduleStatus: "passed" }), exam("2027-02-01", "S100", { interimTest: true })],
        otherSitting: [exam("2027-01-30", "E101", { sitting: "resit" })],
        registration: null,
        due: [],
      },
      "2027-01-31",
    );
    expect(strip.days.map((d) => [d.date.slice(8), d.mark, d.weekend, d.today, d.past])).toEqual([
      ["29", null, false, false, true],
      ["30", "exam", true, false, true],
      ["31", null, true, true, false],
      ["01", "interim", false, false, false],
    ]);
    expect(strip.pins.map((p) => `${p.index}:${p.exam.moduleCode}:${p.state}`)).toEqual(["1:B180:passed", "1:E101:other", "3:S100:open"]);
  });
});

describe("pinRows", () => {
  it("puts a label into the first row where it doesn't touch the last one", () => {
    // 64 pt labels, 4 pt apart: the second overlaps the first, the third fits after the first, the fourth after the second.
    expect(pinRows([0, 40, 70, 110], 64, 4)).toEqual([0, 1, 0, 1]);
  });

  it("stacks labels of one day", () => {
    expect(pinRows([100, 100, 100], 64, 4)).toEqual([0, 1, 2]);
  });
});

describe("pinPlaces", () => {
  const pin = { width: 54, height: 20 };
  const gaps = { cell: 2, pin: 4 };

  it("places Heute's pins at the width the page lays out, before anything is measured (review o3: dark lost them)", () => {
    // An iPhone's season strip: 08.02. to 01.03., S100 today and B290 on the last day, 345 pt wide; both stay inside the strip.
    const place = pinPlaces(22, [0, 21], 345, pin, gaps);
    expect(place.lefts).toEqual([0, 291]);
    expect(place.tops).toEqual([0, 0]);
    expect(place.rows).toBe(1);
    expect(place.centre(21)).toBeCloseTo(338.1, 1);
  });

  it("stacks pins of neighbouring days, the first row next to the strip", () => {
    const place = pinPlaces(22, [3, 4], 345, pin, gaps);
    expect(place.rows).toBe(2);
    expect(place.tops).toEqual([20, 0]);
  });

  it("has no place for a pin without a width", () => {
    expect(pinPlaces(22, [0, 21], 0, pin, gaps)).toMatchObject({ lefts: [], tops: [], rows: 0 });
  });
});

describe.each(LOOKS)("examColours (%s)", (look) => {
  const theme = themeFor(look);
  const c = examColours(theme);

  it("tells side-by-side categories apart by brightness, not only hue (3:1)", () => {
    // Exam dots next to interim tests, on the period band, and against the other sitting's dots.
    expect(contrast(c.exam, c.interimFill)).toBeGreaterThanOrEqual(3);
    expect(contrast(c.exam, c.period)).toBeGreaterThanOrEqual(3);
    expect(contrast(c.exam, c.other)).toBeGreaterThanOrEqual(3);
    // The two bands of the legend: registration windows and exam periods.
    expect(contrast(c.window, c.period)).toBeGreaterThanOrEqual(3);
  });

  it("keeps every mark visible on the card, and a day number readable on an exam's cell", () => {
    for (const mark of [c.window, c.windowPast, c.exam, c.interim]) expect(contrast(mark, theme.colors.card)).toBeGreaterThanOrEqual(3);
    // The exam period's band and its legend swatch: the faint fill alone was 1.2:1 on the card, its edge is seen.
    expect(contrast(c.periodEdge, theme.colors.card)).toBeGreaterThanOrEqual(3);
    expect(contrast(c.periodEdge, c.period)).toBeGreaterThanOrEqual(2.5);
    expect(contrast(c.onExam, c.exam)).toBeGreaterThanOrEqual(4.5);
  });
});
