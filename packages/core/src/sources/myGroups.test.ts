import { describe, expect, it } from "vitest";
import type { CourseSeries, Session } from "../events/types";
import type { Timetable } from "../study/timetable/sessions";
import { addDays } from "../time/isoDate";
import { courseGroups, NO_GROUP, withMyGroups, type CourseGroups, type IliasGroupText } from "./myGroups";
import { shownChanges, timetableChanges } from "./timetableChanges";

const SEMESTER = "WS 2026/27";
const series = (id: string, kind: CourseSeries["kind"], extra: Partial<CourseSeries> = {}): CourseSeries => ({
  id,
  source: "central",
  moduleCode: "X100",
  kind,
  title: "Übung zu Beispielökonomik",
  semester: SEMESTER,
  ...extra,
});
const session = (seriesId: string, date: string, start: number, end: number, extra: Partial<Session> = {}): Session => ({
  seriesId,
  date,
  startMinute: start,
  endMinute: end,
  online: false,
  status: "normal",
  ...extra,
});

// X100: a lecture, one exercise (no choice) and two tutorials on Tuesday; Y200: two exercise groups at the same time.
const CENTRAL: Timetable = {
  series: [
    series("central:x100-v", "lecture"),
    series("central:x100-u", "exercise", { group: "1" }),
    series("central:x100-t4", "tutorial", { group: "4" }),
    series("central:x100-t5", "tutorial", { group: "5" }),
    series("central:y200-u1", "exercise", { moduleCode: "Y200", group: "1" }),
    series("central:y200-u2", "exercise", { moduleCode: "Y200", group: "2" }),
  ],
  sessions: [
    session("central:x100-v", "2026-10-19", 615, 705),
    session("central:x100-u", "2026-10-21", 615, 705),
    session("central:x100-t4", "2026-10-20", 495, 585),
    session("central:x100-t5", "2026-10-20", 615, 705, { status: "cancelled" }),
    session("central:x100-t5", "2026-10-27", 615, 705, { room: "Hörsaal 11 (Beispielbau)" }),
    session("central:y200-u1", "2026-10-21", 495, 585, { room: "Raum 1" }),
    session("central:y200-u2", "2026-10-21", 495, 585, { room: "Raum 2" }),
  ],
};
const NO_ALMA: Timetable = { series: [], sessions: [] };
const X100 = `${SEMESTER}|X100|tutorial`;
const Y200 = `${SEMESTER}|Y200|exercise`;
const ilias = (title: string, moduleCode = "X100"): IliasGroupText => ({ title, description: "", moduleCode, semester: null });

describe("course groups", () => {
  it("offer every parallel group of a course at its first held session; a single group is no choice", () => {
    const courses = courseGroups(CENTRAL, NO_ALMA, [], new Map(), SEMESTER);
    expect(courses.map((c) => c.key)).toEqual([X100, Y200]);
    expect(courses[0]?.offers).toEqual([
      { seriesId: "central:x100-t4", moduleCode: "X100", kind: "tutorial", semester: SEMESTER, group: "4", weekday: 2, startMinute: 495, endMinute: 585 },
      {
        seriesId: "central:x100-t5", moduleCode: "X100", kind: "tutorial", semester: SEMESTER, group: "5",
        weekday: 2, startMinute: 615, endMinute: 705, room: "Hörsaal 11 (Beispielbau)",
      },
    ]);
    expect(courses.every((c) => c.mine === null)).toBe(true);
  });

  it("list a course's groups by weekday and time, then by number, whatever the central data's order", () => {
    const groups = [["6", "2026-10-23", 495], ["10", "2026-10-21", 615], ["1", "2026-10-20", 495], ["9", "2026-10-21", 615], ["2", "2026-10-20", 975]] as const;
    const central: Timetable = {
      series: groups.map(([group]) => series(`central:z300-t${group}`, "tutorial", { moduleCode: "Z300", group })),
      sessions: groups.map(([group, date, start]) => session(`central:z300-t${group}`, date, start, start + 90)),
    };
    const [course] = courseGroups(central, NO_ALMA, [], new Map(), SEMESTER);
    expect(course?.offers.map((offer) => offer.group)).toEqual(["1", "2", "9", "10", "6"]);
  });

  it("take the student's ILIAS group, named as ILIAS names it, over a choice", () => {
    const courses = courseGroups(CENTRAL, NO_ALMA, [ilias("Gruppe 4: Dienstag 10 - 12, Hörsaal 11")], new Map([[X100, "central:x100-t4"]]), SEMESTER);
    expect(courses[0]?.mine).toEqual({ seriesId: "central:x100-t5", via: "ilias", label: "Gruppe 4" });
  });

  it("fall back to the student's choice, and ignore a choice of another course's group", () => {
    const choices = new Map([[X100, "central:x100-t4"], [Y200, "central:x100-t5"]]);
    const [x100, y200] = courseGroups(CENTRAL, NO_ALMA, [ilias("Gruppe 7: Freitag 8 - 10")], choices, SEMESTER);
    expect(x100?.mine).toEqual({ seriesId: "central:x100-t4", via: "choice" });
    expect(y200?.mine).toBeNull();
  });

  it("in two groups of one course on ILIAS, take the earlier one in the week, whatever the page's order", () => {
    const both = [ilias("Gruppe 4: Dienstag 10 - 12"), ilias("Gruppe 3: Dienstag 8 - 10")];
    expect(courseGroups(CENTRAL, NO_ALMA, both, new Map(), SEMESTER)[0]?.mine?.seriesId).toBe("central:x100-t4");
    expect(courseGroups(CENTRAL, NO_ALMA, [...both].reverse(), new Map(), SEMESTER)[0]?.mine?.seriesId).toBe("central:x100-t4");
  });

  it("take the group Alma lists over ILIAS and a choice, with Alma's name", () => {
    const alma: Timetable = {
      series: [series("alma:x100-tut", "tutorial", { source: "alma", group: "Gruppe 6" }), series("alma:x100-v", "lecture", { source: "alma" })],
      sessions: [],
    };
    const courses = courseGroups(CENTRAL, alma, [ilias("Gruppe 4: Dienstag 10 - 12")], new Map([[X100, "central:x100-t4"]]), SEMESTER);
    expect(courses[0]?.mine).toEqual({ seriesId: "alma:x100-tut", via: "alma", label: "Gruppe 6" });
    expect(courses[1]?.mine).toBeNull();
  });

  it("mark a course whose groups the student said they don't attend, unless ILIAS names one", () => {
    const declined = new Map([[X100, NO_GROUP], [Y200, NO_GROUP]]);
    const [x100, y200] = courseGroups(CENTRAL, NO_ALMA, [ilias("Gruppe 4: Dienstag 10 - 12")], declined, SEMESTER);
    expect(x100).toMatchObject({ mine: { via: "ilias" }, declined: false });
    expect(y200).toMatchObject({ mine: null, declined: true });
  });

  it("name the candidates when the ILIAS text fits several groups", () => {
    const [, y200] = courseGroups(CENTRAL, NO_ALMA, [ilias("Übung 1: Mittwoch 8 - 10", "Y200")], new Map(), SEMESTER);
    expect(y200).toMatchObject({ mine: null, candidates: ["central:y200-u1", "central:y200-u2"] });
  });
});

describe("a group Alma cancelled", () => {
  // Y200 gets a third group that Alma cancelled: every session cancelled, none held.
  const central: Timetable = {
    series: [...CENTRAL.series, series("central:y200-u3", "exercise", { moduleCode: "Y200", group: "3", cancelled: true })],
    sessions: [
      ...CENTRAL.sessions,
      session("central:y200-u3", "2026-10-22", 615, 705, { status: "cancelled", cancelledBy: "source", room: "Raum 3" }),
      session("central:y200-u3", "2026-10-29", 615, 705, { status: "cancelled", cancelledBy: "source", room: "Raum 3" }),
    ],
  };

  it("stays on offer at the slot of its first date, marked, while the others stay as they were", () => {
    const y200 = courseGroups(central, NO_ALMA, [], new Map(), SEMESTER).find((c) => c.key === Y200);
    expect(y200?.offers.map((o) => [o.seriesId, o.weekday, o.startMinute, o.room, o.cancelled])).toEqual([
      ["central:y200-u1", 3, 495, "Raum 1", undefined],
      ["central:y200-u2", 3, 495, "Raum 2", undefined],
      ["central:y200-u3", 4, 615, "Raum 3", true],
    ]);
  });

  it("stays the student's choice, with its cancelled sessions in the week; unchosen, it leaves the week like any other group", () => {
    const chosen = courseGroups(central, NO_ALMA, [], new Map([[Y200, "central:y200-u3"]]), SEMESTER);
    expect(chosen.find((c) => c.key === Y200)?.mine).toEqual({ seriesId: "central:y200-u3", via: "choice", cancelled: true });
    const week = withMyGroups(central, chosen);
    expect(week.sessions.filter((s) => s.seriesId.startsWith("central:y200")).map((s) => [s.seriesId, s.status])).toEqual([
      ["central:y200-u3", "cancelled"],
      ["central:y200-u3", "cancelled"],
    ]);
    const open = withMyGroups(central, courseGroups(central, NO_ALMA, [], new Map(), SEMESTER));
    expect(open.series.some((s) => s.id === "central:y200-u3")).toBe(false);
  });

  it("without the mark, a series with no held session is still no offer", () => {
    const unmarked: Timetable = { ...central, series: central.series.map((s) => (s.id === "central:y200-u3" ? { ...s, cancelled: undefined } : s)) };
    const y200 = courseGroups(unmarked, NO_ALMA, [], new Map(), SEMESTER).find((c) => c.key === Y200);
    expect(y200?.offers.map((o) => o.seriesId)).toEqual(["central:y200-u1", "central:y200-u2"]);
  });

  it("named by ILIAS, yields to the student's pick or \"none\" until ILIAS names a running group", () => {
    const y200 = (groups: IliasGroupText[], choices: Map<string, string>) => courseGroups(central, NO_ALMA, groups, choices, SEMESTER).find((c) => c.key === Y200);
    const third = [ilias("Übung 3: Donnerstag 10 - 12", "Y200")];
    expect(y200(third, new Map())?.mine).toEqual({ seriesId: "central:y200-u3", via: "ilias", label: "Übung 3", cancelled: true });
    expect(y200(third, new Map([[Y200, "central:y200-u1"]]))?.mine).toEqual({ seriesId: "central:y200-u1", via: "choice" });
    expect(y200(third, new Map([[Y200, NO_GROUP]]))).toMatchObject({ mine: null, declined: true });
    // A choice of that very group leaves it ILIAS's.
    const same = y200(third, new Map([[Y200, "central:y200-u3"]]));
    expect([same?.mine, same?.iliasCancelled]).toEqual([{ seriesId: "central:y200-u3", via: "ilias", label: "Übung 3", cancelled: true }, undefined]);
    const first = [ilias("Übung 1: Mittwoch 8 - 10, Raum 1", "Y200")];
    expect(y200(first, new Map([[Y200, "central:y200-u2"]]))?.mine).toEqual({ seriesId: "central:y200-u1", via: "ilias", label: "Übung 1" });
  });

  it("in two groups of one course on ILIAS, the running one comes before one Alma cancelled earlier in the week", () => {
    const monday: Timetable = {
      series: [...CENTRAL.series, series("central:x100-t6", "tutorial", { group: "6", cancelled: true })],
      sessions: [...CENTRAL.sessions, session("central:x100-t6", "2026-10-19", 495, 585, { status: "cancelled", cancelledBy: "source" })],
    };
    const both = [ilias("Gruppe 9: Montag 8 - 10"), ilias("Gruppe 4: Dienstag 10 - 12")];
    expect(courseGroups(monday, NO_ALMA, both, new Map(), SEMESTER)[0]?.mine).toEqual({ seriesId: "central:x100-t5", via: "ilias", label: "Gruppe 4" });
  });
});

describe("a course with fewer than two groups running", () => {
  // Z300: group 1 runs, Alma cancelled group 2. W400: Alma cancelled both groups.
  const central: Timetable = {
    series: [
      series("central:z-1", "tutorial", { moduleCode: "Z300", group: "1" }),
      series("central:z-2", "tutorial", { moduleCode: "Z300", group: "2", cancelled: true }),
      series("central:w-1", "exercise", { moduleCode: "W400", group: "1", cancelled: true }),
      series("central:w-2", "exercise", { moduleCode: "W400", group: "2", cancelled: true }),
    ],
    sessions: [
      session("central:z-1", "2026-10-20", 495, 585),
      session("central:z-1", "2026-10-27", 495, 585),
      session("central:z-2", "2026-10-21", 615, 705, { status: "cancelled", cancelledBy: "source" }),
      session("central:w-1", "2026-10-22", 495, 585, { status: "cancelled", cancelledBy: "source" }),
      session("central:w-2", "2026-10-23", 495, 585, { status: "cancelled", cancelledBy: "source" }),
    ],
  };
  const Z300 = `${SEMESTER}|Z300|tutorial`;
  const W400 = `${SEMESTER}|W400|exercise`;
  const all = ["central:z-1", "central:z-1", "central:z-2", "central:w-1", "central:w-2"];
  const week = (courses: readonly CourseGroups[]) => withMyGroups(central, courses).sessions.map((s) => s.seriesId);

  it("asks for no group: the running one stays in the week, and so does every cancelled one", () => {
    const courses = courseGroups(central, NO_ALMA, [], new Map(), SEMESTER);
    expect(week(courses)).toEqual(all);
    expect(courses).toEqual([]);
  });

  it("stays, not parallel, where the student's group is a cancelled one, chosen or named by ILIAS; the week keeps every group", () => {
    const chosen = courseGroups(central, NO_ALMA, [], new Map([[Z300, "central:z-2"], [W400, "central:w-1"]]), SEMESTER);
    expect(chosen.map((c) => [c.key, c.parallel, c.mine])).toEqual([
      [W400, false, { seriesId: "central:w-1", via: "choice", cancelled: true }],
      [Z300, false, { seriesId: "central:z-2", via: "choice", cancelled: true }],
    ]);
    expect(week(chosen)).toEqual(all);
    expect(withMyGroups(central, chosen).series.find((s) => s.id === "central:z-2")?.myGroup).toBe("choice");
    const named = courseGroups(central, NO_ALMA, [ilias("Gruppe 2: Mittwoch 10 - 12", "Z300")], new Map(), SEMESTER);
    expect(named.map((c) => [c.key, c.parallel, c.mine?.via, c.mine?.cancelled])).toEqual([[Z300, false, "ilias", true]]);
    expect(week(named)).toEqual(all);
  });

  it("drops out again once the student picks the running group", () => {
    const picked = courseGroups(central, NO_ALMA, [], new Map([[Z300, "central:z-1"]]), SEMESTER);
    expect(picked).toEqual([]);
    expect(week(picked)).toEqual(all);
  });
});

describe("the student's ILIAS group, once Alma cancels it", () => {
  // The verifier's probes (17.11.): t1 Thu 10–12 Raum 1 runs, Alma cancels t2 Thu 10–12 Raum 2, t3 Fri runs; ILIAS names
  // "Gruppe 2: Donnerstag 10 - 12, Raum 2". `apart`: the same with t1 on Tuesday, so the text fits t2 alone.
  const TUT = `${SEMESTER}|X100|tutorial`;
  const timetables = (t1Date: string) => {
    const groups = [["c:t1", "1", t1Date, "Raum 1"], ["c:t2", "2", "2026-10-22", "Raum 2"], ["c:t3", "3", "2026-10-23", "Raum 3"]] as const;
    const before: Timetable = {
      series: groups.map(([id, group]) => series(id, "tutorial", { group })),
      sessions: groups.flatMap(([id, , date, room]) => [session(id, date, 600, 720, { room }), session(id, addDays(date, 7), 600, 720, { room })]),
    };
    const after: Timetable = {
      series: before.series.map((s) => (s.id === "c:t2" ? { ...s, cancelled: true } : s)),
      sessions: before.sessions.map((s) => (s.seriesId === "c:t2" ? { ...s, status: "cancelled", cancelledBy: "source" } : s)),
    };
    const diff = timetableChanges(before, after, { today: "2026-10-21", now: 0 });
    return { after, found: diff.kind === "compared" ? diff.changes : [] };
  };
  const named = [ilias("Gruppe 2: Donnerstag 10 - 12, Raum 2")];
  const T2 = ["c:t2 2026-10-22 cancelled", "c:t2 2026-10-29 cancelled"];
  const probe = (t1Date: string, choices: Map<string, string>) => {
    const { after, found } = timetables(t1Date);
    const courses = courseGroups(after, NO_ALMA, named, choices, SEMESTER);
    const mine = withMyGroups(after, courses);
    return {
      course: courses.find((c) => c.key === TUT),
      week: mine.sessions.map((s) => `${s.seriesId} ${s.date} ${s.status}`),
      told: shownChanges(found, mine).map((c) => `${c.seriesId} ${c.date} ${c.kind}`),
    };
  };
  const SAME_TIME = "2026-10-22";
  const APART = "2026-10-20";

  it("is found by its room, not the running group at its time: theirs, cancelled in the week, its cancellation told", () => {
    const { course, week, told } = probe(SAME_TIME, new Map());
    expect({ mine: course?.mine, parallel: course?.parallel, week, told }).toEqual({
      mine: { seriesId: "c:t2", via: "ilias", label: "Gruppe 2", cancelled: true },
      parallel: true,
      week: T2,
      told: T2,
    });
  });

  it.each([["at t1's time", SAME_TIME], ["apart", APART]])(
    "%s, stays in the week beside the group the student chose before, or with \"none\", and its cancellation is told",
    (_, t1Date) => {
      const ilias2 = { seriesId: "c:t2", via: "ilias", label: "Gruppe 2", cancelled: true };
      const chosen = probe(t1Date, new Map([[TUT, "c:t3"]]));
      expect({ mine: chosen.course?.mine, iliasCancelled: chosen.course?.iliasCancelled, week: chosen.week, told: chosen.told }).toEqual({
        mine: { seriesId: "c:t3", via: "choice" },
        iliasCancelled: ilias2,
        week: [...T2, "c:t3 2026-10-23 normal", "c:t3 2026-10-30 normal"],
        told: T2,
      });
      const declined = probe(t1Date, new Map([[TUT, NO_GROUP]]));
      expect({ mine: declined.course?.mine, declined: declined.course?.declined, iliasCancelled: declined.course?.iliasCancelled, week: declined.week, told: declined.told })
        .toEqual({ mine: null, declined: true, iliasCancelled: ilias2, week: T2, told: T2 });
    },
  );
});

describe("with my groups", () => {
  it("keeps none of a course's central groups when Alma lists the student's group", () => {
    const alma: Timetable = { series: [series("alma:x100-tut", "tutorial", { source: "alma" })], sessions: [] };
    const mine = withMyGroups(CENTRAL, courseGroups(CENTRAL, alma, [], new Map(), SEMESTER));
    expect(mine.series.map((s) => s.id)).toEqual(["central:x100-v", "central:x100-u"]);
    expect(mine.sessions.some((s) => s.seriesId.startsWith("central:x100-t"))).toBe(false);
  });

  it("keeps only the student's group of each course, with its cancellations and ILIAS's name", () => {
    const courses = courseGroups(CENTRAL, NO_ALMA, [ilias("Gruppe 4: Dienstag 10 - 12")], new Map(), SEMESTER);
    const mine = withMyGroups(CENTRAL, courses);
    expect(mine.series.map((s) => s.id)).toEqual(["central:x100-v", "central:x100-u", "central:x100-t5"]);
    expect(mine.series.at(-1)).toMatchObject({ group: "Gruppe 4", myGroup: "ilias" });
    expect(mine.sessions.filter((s) => s.seriesId === "central:x100-t5").map((s) => s.status)).toEqual(["cancelled", "normal"]);
  });
});
