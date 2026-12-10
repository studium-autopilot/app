import type { Exam, ExamOverview, ExamPeriod, Registration, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { examSeason } from "./examSeason";
import { bandOut, drawnMarks, LANE_GAPS, laneBoxes, laneName, lineLayers, nameLeft, packLanes, SEASON_SIZES, seasonLanes, type SeasonLane } from "./seasonLanes";

const MAIN: ExamPeriod = { semester: "WS 2026/27", sitting: "main", start: "2027-01-29", end: "2027-02-13", estimated: false };
const RESIT: ExamPeriod = { semester: "WS 2026/27", sitting: "resit", start: "2027-03-30", end: "2027-04-10", estimated: true };

function exam(date: string, code: string, overrides: Partial<Exam> = {}): Exam {
  const event = { id: `${code}-${date}`, title: `Klausur ${code}`, start: date } as StudyEvent;
  return { event, moduleCode: code, date, sitting: "main", interimTest: false, estimated: false, done: false, open: true, ...overrides };
}

function window(id: string, from: string, until: string, estimated = false): Registration {
  return { event: { id, title: "Prüfungsanmeldung", start: from, estimated } as StudyEvent, from, until, phase: "upcoming", registered: false, eventIds: [id] };
}

function overview(overrides: Partial<ExamOverview> = {}): ExamOverview {
  return { periods: [], dateToFollow: [], outsidePeriods: [], windows: [], registrationOf: {}, ...overrides };
}

const codes = (lane: SeasonLane | undefined) => (lane?.marks ?? []).map((m) => m.exam.moduleCode);
/** A lane's name as one line, its no-break spaces as spaces. */
const nameText = (lane: SeasonLane) => {
  const n = laneName(lane, false);
  return n ? `${n.name}${n.rest ?? ""}`.replace(/\s/g, " ") : null;
};
const sittings = (lanes: readonly SeasonLane[]) => lanes.map((l) => l.period?.period.sitting ?? "outside");

// Philip's season on 05.12.2026 (TestFlight build 10): five exams in the Haupttermin, an interim test before it, both windows.
const main = window("w-main", "2026-12-07", "2027-01-18");
const resit = window("w-resit", "2027-03-08", "2027-03-15");
const exams = [exam("2027-01-30", "B180"), exam("2027-02-06", "B110"), exam("2027-02-08", "S100"), exam("2027-02-10", "E101"), exam("2027-02-12", "S110")];
const interim = exam("2027-01-15", "S100", { interimTest: true });
const philip = (today: string, more: Partial<ExamOverview> = {}) => {
  const entries = overview({
    periods: [
      { period: MAIN, exams, otherSitting: [], registration: main, due: [] },
      { period: RESIT, exams: [], otherSitting: [], registration: resit, due: [] },
    ],
    outsidePeriods: [interim],
    windows: [main, resit],
    ...more,
  });
  return seasonLanes(examSeason(entries, today)!, today);
};

describe("seasonLanes", () => {
  const lanes = philip("2026-12-05");

  it("gives each period a lane with the windows that lead to it, in time order", () => {
    const periods = lanes.filter((l) => l.period);
    expect(sittings(periods)).toEqual(["main", "resit"]);
    expect(periods.map((l) => l.windows.map((w) => w.window.registration.event.id))).toEqual([["w-main"], ["w-resit"]]);
    expect(lanes[0]?.tie).toEqual({ from: lanes[0]?.windows[0]?.window.from, to: lanes[0]?.period?.from });
  });

  it("gives each date outside the periods a nameless lane of its own, never a period's (review 06.12.: B290 on the bar)", () => {
    // The interim test on 15.01. lies under the Haupttermin's window; it no longer stands on the window's bar.
    expect(sittings(lanes)).toEqual(["main", "outside", "resit"]);
    expect([codes(lanes[0]), codes(lanes[1])]).toEqual([["B180", "B110", "S100", "E101", "S110"], ["S100"]]);
    expect([lanes[1]?.marks[0]?.exam.interimTest, laneName(lanes[1]!, false)]).toEqual([true, null]);
    // On 08.02. an exam on 24.02. lies between the Haupttermin (to 13.02.) and the Nachholtermin's window (08.03.).
    const between = philip("2027-02-08", { outsidePeriods: [exam("2027-02-24", "B290")] });
    expect([sittings(between), codes(between[1])]).toEqual([["main", "outside", "resit"], ["B290"]]);
  });

  it("draws a running period whole: the card starts before it, and every exam its name counts has a mark (review 06.12.)", () => {
    // 01.02.: the Haupttermin began on 29.01.; cut at the 1st, B180 on 30.01. was counted but not drawn ("2 Prüfungen", one dot).
    // As in the demo: B180 not registered for, S100 registered (review X1: only the second is written once past).
    const both = [exam("2027-01-30", "B180"), exam("2027-02-08", "S100", { moduleStatus: "registered" })];
    const entries = (list: readonly Exam[]) => overview({ periods: [{ period: MAIN, exams: list, otherSitting: [], registration: null, due: [] }] });
    for (const today of ["2027-02-01", "2027-02-08", "2027-02-13"]) {
      const season = examSeason(entries(both), today)!;
      expect(season.from <= MAIN.start).toBe(true);
      const [only] = seasonLanes(season, today);
      expect([only?.openStart, only?.exams, codes(only)]).toEqual([false, 2, ["B180", "S100"]]);
      expect(only?.marks.map((m) => m.state)).toEqual(["missed", today <= "2027-02-08" ? "open" : "past"]);
      expect(nameText(only!)).toBe("Haupttermin · 2 Prüfungen");
    }
    // Philip's five on 01.02., and the Nachholtermin running on 05.04.
    const five = seasonLanes(examSeason(entries(exams), "2027-02-01")!, "2027-02-01");
    expect(five.map((l) => [l.exams, l.marks.length])).toEqual([[5, 5]]);
    const resitExams = [exam("2027-03-31", "B110"), exam("2027-04-09", "E101")];
    const resitSeason = examSeason(overview({ periods: [{ period: RESIT, exams: resitExams, otherSitting: [], registration: null, due: [] }] }), "2027-04-05")!;
    expect([resitSeason.from, seasonLanes(resitSeason, "2027-04-05").map((l) => [l.openStart, l.exams, l.marks.length])]).toEqual(["2027-03-27", [[false, 2, 2]]]);
  });

  it("marks an exam of today, on today's place, so it is drawn over today's line (review: today's line hid S100 on 08.02.)", () => {
    const season = examSeason(overview({ periods: [{ period: MAIN, exams, otherSitting: [], registration: null, due: [] }] }), "2027-02-08")!;
    const today = seasonLanes(season, "2027-02-08")[0]?.marks.filter((m) => m.today);
    expect(today?.map((m) => [m.exam.moduleCode, m.at])).toEqual([["S100", season.today]]);
  });

  it("draws open a window that began before the card's first day, and dashes only the estimate", () => {
    expect(philip("2026-12-05")[0]?.openStart).toBe(false);
    // On 05.01. the Haupttermin's window opened in December, before the card's first day.
    const running = philip("2027-01-05")[0]?.windows[0];
    expect([running?.openStart, running?.estimated]).toEqual([true, false]);
    const guessed = window("w-guess", "2027-03-08", "2027-03-15", true);
    const lanesWithGuess = philip("2027-01-05", { periods: [{ period: RESIT, exams: [], otherSitting: [], registration: guessed, due: [] }], windows: [guessed] });
    expect(lanesWithGuess.find((l) => l.period)?.windows.map((w) => w.estimated)).toEqual([true]);
  });

  it("leaves out a window that closed before the card's first day", () => {
    const old = window("w-old", "2027-01-10", "2027-01-25");
    expect(philip("2027-02-01", { windows: [old, resit] }).flatMap((l) => l.windows.map((w) => w.window.registration.event.id))).toEqual(["w-resit"]);
  });

  it("counts the other sitting's dates in no lane, and draws them on their period", () => {
    const other = exam("2027-04-01", "B180", { sitting: "resit" });
    const withOther = philip("2026-12-05", {
      periods: [
        { period: MAIN, exams, otherSitting: [], registration: main, due: [] },
        { period: RESIT, exams: [], otherSitting: [other], registration: resit, due: [] },
      ],
    });
    const resitLane = withOther.find((l) => l.period?.period.sitting === "resit");
    expect([codes(resitLane), resitLane?.exams, resitLane?.marks[0]?.state]).toEqual([["B180"], 0, "other"]);
  });
});

describe("laneName", () => {
  const lanes = philip("2026-12-05");
  it("names a lane as its card, with what the card lists, and never 'geschätzt' (the dash says it, on the estimated mark alone)", () => {
    expect(lanes.map(nameText)).toEqual(["Haupttermin · 5 Prüfungen", null, "Nachholtermin"]);
    expect(laneName(lanes[0]!, true)?.rest?.replace(/\s/g, " ")).toBe(" · WS 2026/27 · 5 Prüfungen");
  });
});

describe("nameLeft", () => {
  const [lane] = philip("2026-12-05");
  it("starts a name over its band, and moves it left as far as it must to end inside the card", () => {
    expect(nameLeft(lane!, 100, 400)).toBeCloseTo((lane?.period?.from ?? 0) * 400);
    expect(nameLeft(lane!, 380, 400)).toBe(20);
    expect(nameLeft(lane!, 500, 400)).toBe(0);
  });
});

describe("packLanes", () => {
  const gaps = { marks: 8, name: 3 };
  const box = (marks: [number, number], name: [number, number] | null = null) => ({ marks, name });
  it("puts a period's lane on the line before it where its marks and name leave room, else on a new line, never back up", () => {
    // Philip's phone: the Nachholtermin's name would cover the Haupttermin's.
    expect(packLanes([box([10, 180], [150, 320]), box([230, 350], [250, 345])], gaps)).toEqual([0, 1]);
    // An iPad: room for both on one line.
    expect(packLanes([box([10, 800], [600, 760]), box([1000, 1300], [1100, 1200])], gaps)).toEqual([0, 0]);
    // The third would fit on the first line but goes after the second: the periods read in time order.
    expect(packLanes([box([0, 100], [0, 300]), box([110, 200], [110, 330]), box([350, 400], [350, 390])], gaps)).toEqual([0, 1, 1]);
  });

  it("puts a nameless lane on the first line where it keeps the marks' gap from every mark and name, else a new line", () => {
    const band = box([0, 100], [0, 90]);
    // Clear of the band: on its line, also on a line above a later period's (first fit, not time order).
    expect(packLanes([band, box([120, 130])], gaps)).toEqual([0, 0]);
    expect(packLanes([band, box([50, 300], [200, 280]), box([120, 130])], gaps)).toEqual([0, 1, 0]);
    // Next to the band, under another period's name, under a bar: a line below; two dates that would meet: one line each.
    expect(packLanes([band, box([104, 112])], gaps)).toEqual([0, 1]);
    expect(packLanes([band, box([150, 300], [95, 200]), box([120, 128])], gaps)).toEqual([0, 0, 1]);
    expect(packLanes([box([0, 200], [150, 250]), box([50, 58]), box([53, 61])], gaps)).toEqual([0, 1, 2]);
  });
});

/** The chart's width on a phone 320 and 390 pt wide (page margin, card padding and frame off), and on an iPad in landscape. */
const WIDTHS = [278, 348, 1294] as const;
const sizesAt = (width: number) => (width > 700 ? SEASON_SIZES.tablet : SEASON_SIZES.phone);
/** The names as laid out (12 pt label), with a name's ground either side. */
const NAME_WIDTH: Readonly<Record<string, number>> = { Haupttermin: 78, Nachholtermin: 92 };
const nameWidth = (lane: SeasonLane) => {
  const n = laneName(lane, false);
  return n ? NAME_WIDTH[n.name]! + (n.rest ? n.rest.length * 6 : 0) + 8 : null;
};

/** The lanes' lines at `width`, as the card packs them, with the band's edge for that width. */
function linesAt(lanes: readonly SeasonLane[], season: { from: string; to: string }, width: number) {
  const base = sizesAt(width);
  const days = (Date.parse(season.to) - Date.parse(season.from)) / 864e5 + 1;
  const sizes = { ...base, out: bandOut(base, width / days) };
  const reach = Math.max(sizes.dot / 2 + sizes.halo, sizes.out);
  const line = packLanes(laneBoxes(lanes, width, reach, lanes.map(nameWidth), 4), LANE_GAPS);
  return { sizes, line };
}

/** What a date outside the periods keeps clear of on its line: windows, the hairline to the band, the band and its edge. */
function grounds(lane: SeasonLane, width: number, out: number): [number, number][] {
  return [
    ...lane.windows.map((w): [number, number] => [w.window.from * width, w.window.to * width]),
    ...(lane.tie ? [[lane.tie.from * width, lane.tie.to * width] as [number, number]] : []),
    ...(lane.period ? [[lane.period.from * width - out, lane.period.to * width + out] as [number, number]] : []),
  ];
}

const both = (more: Partial<ExamOverview>) =>
  overview({
    periods: [
      { period: MAIN, exams, otherSitting: [], registration: main, due: [] },
      { period: RESIT, exams: [], otherSitting: [], registration: resit, due: [] },
    ],
    windows: [main, resit],
    ...more,
  });

describe("the season card's geometry", () => {
  const b290 = (date: string) => ({ outsidePeriods: [interim, exam(date, "B290")] });
  // Philip's situation with the demo's B290, 13.02. and 20.02. with B290's dates then, and review W3's exam a day after the Haupttermin.
  const situations: [string, string, Partial<ExamOverview>][] = [
    ["Philip 05.12.", "2026-12-05", b290("2026-12-26")],
    ["13.02.", "2027-02-13", { outsidePeriods: [exam("2027-03-06", "B290")] }],
    ["20.02.", "2027-02-20", { outsidePeriods: [exam("2027-03-13", "B290")] }],
    ["W3 01.02.", "2027-02-01", { outsidePeriods: [exam("2027-02-14", "X100")] }],
    ["W3 05.12.", "2026-12-05", { outsidePeriods: [exam("2027-02-14", "X100")] }],
  ];

  it.each(situations)("keeps a date outside the periods off every bar, hairline and band on its line, and clear of them (%s)", (_, today, more) => {
    const season = examSeason(both(more), today)!;
    const lanes = seasonLanes(season, today);
    expect(lanes.some((l) => !l.period && l.marks.length)).toBe(true);
    for (const width of WIDTHS) {
      const { sizes, line } = linesAt(lanes, season, width);
      const reach = sizes.dot / 2 + sizes.halo;
      lanes.forEach((lone, i) => {
        if (lone.period) return;
        for (const mark of lone.marks) {
          const x = mark.at * width;
          lanes.forEach((other, j) => {
            if (j === i || line[j] !== line[i]) return;
            for (const [a, b] of grounds(other, width, sizes.out)) expect(Math.max(a - x, x - b), `${mark.exam.moduleCode} at ${width} pt`).toBeGreaterThanOrEqual(reach + 4);
          });
        }
      });
    }
  });

  it("never lets two marks on a line meet at 320 pt: a crowded band draws none, its name counting them (review 06.12.)", () => {
    const season = examSeason(both(b290("2026-12-26")), "2026-12-05")!;
    const lanes = seasonLanes(season, "2026-12-05");
    for (const width of WIDTHS) {
      const { sizes, line } = linesAt(lanes, season, width);
      const space = sizes.dot + 2 * sizes.halo;
      const placed = lanes.flatMap((lane, i) => drawnMarks(lane, width, space).map((m) => ({ line: line[i], x: m.at * width })));
      for (const a of placed) for (const b of placed) if (a !== b && a.line === b.line) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(space);
      // All of a band's marks or none, so its name's count is never contradicted.
      expect([0, lanes[0]?.marks.length]).toContain(drawnMarks(lanes[0]!, width, space).length);
    }
    // The five Haupttermin exams meet at 320 and 390 pt and stand apart on an iPad.
    expect(WIDTHS.map((width) => drawnMarks(lanes[0]!, width, sizesAt(width).dot + 2 * sizesAt(width).halo).length)).toEqual([0, 0, 5]);
    // Days far apart keep their dots (01.02.: B180 and S100).
    const two = seasonLanes(examSeason(overview({ periods: [{ period: MAIN, exams: [exams[0]!, exams[2]!], otherSitting: [], registration: null, due: [] }] }), "2027-02-01")!, "2027-02-01");
    expect(drawnMarks(two[0]!, 278, 8).map((m) => m.exam.moduleCode)).toEqual(["B180", "S100"]);
  });

  it("draws today's line over the bands and bars and under every mark, so an exam of today stands on it (review W1)", () => {
    const lanes = seasonLanes(examSeason(overview({ periods: [{ period: MAIN, exams, otherSitting: [], registration: null, due: [] }] }), "2027-02-08")!, "2027-02-08");
    const layers = lineLayers(lanes);
    const todayAt = layers.findIndex((l) => l.kind === "today");
    const ofToday = layers.findIndex((l) => l.kind === "marks" && l.lane.marks.some((m) => m.today));
    expect(lanes[0]?.marks.find((m) => m.today)?.exam.moduleCode).toBe("S100");
    expect(todayAt).toBeGreaterThan(Math.max(...layers.flatMap((l, i) => (l.kind === "ground" ? [i] : []))));
    expect(ofToday).toBeGreaterThan(todayAt);
  });

  it("keeps a running period's edge clear of today's line on its first and last day (review 06.12.: a red sliver past the line)", () => {
    for (const today of ["2027-01-29", "2027-02-13"]) {
      const season = examSeason(overview({ periods: [{ period: MAIN, exams, otherSitting: [], registration: null, due: [] }] }), today)!;
      for (const width of WIDTHS) {
        const { sizes } = linesAt(seasonLanes(season, today), season, width);
        const line = season.today * width;
        const edges = [season.periods[0]!.from * width - sizes.out, season.periods[0]!.to * width + sizes.out];
        // Today's line is 1.5 pt with 1 pt of the card's colour either side, the edge 1 pt: 2 pt of air between them at least.
        expect(Math.min(...edges.map((e) => Math.abs(e - line)))).toBeGreaterThanOrEqual(0.75 + 1 + 0.5 + 2);
      }
    }
  });
});
