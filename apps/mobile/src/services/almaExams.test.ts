import {
  bundledCatalog,
  examOverview,
  planExam,
  publishedCalendar,
  widgetSnapshot,
  type EventState,
  type ExamPeriod,
  type ModuleState,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import type { AlmaExamEntry } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { almaExamState, almaLeftOver, examTarget, seasonTargets } from "../screens/dates/almaEnrollments";
import { examsModel } from "../screens/dates/datesModel";
import type { EnrollmentCheck } from "../state/connections";
import { dateChanges } from "./dateChanges";
import { withEarlier } from "./enrollments";
import { planNotifications, remindedDates } from "./notificationPlan";
import { notificationText } from "./notificationText";
import { createStudyView, type StudyInput } from "./studyView";
import { event, NOW } from "./testing/planData";

const WS = "WS 2026/27";
const TODAY = "2026-11-09";
const DAY = "2027-02-10";
const geographie = bundledCatalog("bsc-geographie-po2021");

/** GEO 14 is examined by a Klausur, GEO 41 by a Hausarbeit. */
const entry = (patch: Partial<AlmaExamEntry> = {}): AlmaExamEntry => ({
  title: "GEO 14 Wissenschaftstheorie",
  moduleCode: null,
  status: "admitted",
  statusText: "zugelassen",
  semester: WS,
  dates: [DAY],
  form: "Klausur",
  ...patch,
});
const page = (exams: AlmaExamEntry[], patch: Partial<EnrollmentCheck> = {}): EnrollmentCheck => ({
  on: TODAY,
  state: "entries",
  semester: WS,
  exams,
  others: [],
  ...patch,
});
const running: ModuleState = { code: "GEO 14", status: "running" };
const exam = (source: "central" | "own" | "ilias", start: string, patch: Partial<StudyEvent> = {}) =>
  event({
    id: `${source}:${start}`,
    source,
    title: "Klausur",
    category: "exam",
    start,
    moduleCode: "GEO 14",
    ...patch,
  });

interface Student {
  enrollments: EnrollmentCheck | null;
  central?: StudyEvent[];
  own?: StudyEvent[];
  modules?: ModuleState[];
  examPeriods?: ExamPeriod[];
  eventStates?: EventState[];
}

/** The study data every screen, reminder and widget reads, as the snapshot makes it; without exam periods by default. */
function study({
  enrollments,
  central = [],
  own = [],
  modules = [running],
  examPeriods = [],
  eventStates = [],
}: Student) {
  const none = { series: [], sessions: [] };
  return createStudyView().study({
    catalog: geographie,
    calendar: { ...publishedCalendar(), examPeriods },
    profile: { programme: geographie.id, track: Object.keys(geographie.rules)[0], studyStart: WS, leaveSemesters: [] },
    modules,
    central,
    offers: [],
    interests: { followedGroups: new Set(), hiddenTopics: new Set() },
    ilias: [],
    own,
    enrollments,
    eventStates,
    courses: [],
    memberships: [],
    timetables: { central: none, alma: none },
    hiddenSeries: new Set(),
    iliasGroups: [],
    groupChoices: new Map(),
    today: TODAY,
  } as unknown as StudyInput);
}
const days = (data: StudyData, today = TODAY) =>
  examsModel(data, today).overview.outsidePeriods.map((e) => `${e.event.source} ${e.date}`);
const leftOver = (data: StudyData, check: EnrollmentCheck, today = TODAY) => {
  const { overview, past } = examsModel(data, today);
  return almaLeftOver(seasonTargets(overview, past), check, geographie).map((item) => item.title);
};

describe("an exam the student registered for in Alma, with the day Alma names", () => {
  it("is a dated exam on every page, in the Lernplan and the widgets, in a department without exam periods", () => {
    const check = page([entry({ status: "registered", statusText: "angemeldet" })]);
    const data = study({ enrollments: check });
    expect(days(data)).toEqual([`alma ${DAY}`]);
    expect(examOverview(data, TODAY).dateToFollow).not.toContain("GEO 14");
    expect(leftOver(data, check)).toEqual([]);
    expect(planExam(data, WS, "GEO 14", TODAY)).toEqual({ date: DAY, estimated: false });
    expect(data.events[0]).toMatchObject({
      title: "Prüfung GEO 14 Wiss. Arbeiten",
      info: "GEO 14 Wissenschaftstheorie",
      checkedOn: TODAY,
    });
    expect(data.events[0]?.sourceUrl).toMatch(/^https:\/\/alma\.uni-tuebingen\.de\//);
    const { due } = widgetSnapshot(data, { series: [], sessions: [] } as never, { now: () => NOW });
    expect(due).toMatchObject([{ kind: "exam", start: DAY, moduleCode: "GEO 14" }]);
    expect(due[0]).not.toHaveProperty("title");
  });

  it("reminds like any exam, once, and names it by its module only", () => {
    const rings = (data: StudyData) =>
      planNotifications(data, TODAY, NOW).map((n) => ({ kind: n.kind, ...notificationText(n) }));
    const alma = rings(study({ enrollments: page([entry()]) }));
    expect(alma.map((n) => n.kind)).toEqual(["exam-week", "exam-eve"]);
    expect(alma[0]?.body).toBe("Prüfung in GEO 14 in 7 Tagen · abmelden bis Di 09.02.");
    // Also for a module of a later semester of the plan, which the student took early.
    const early = page([entry({ title: "GEO 34 Geographische Informationssysteme" })]);
    expect(rings(study({ enrollments: early, modules: [] })).map((n) => n.kind)).toEqual(["exam-week", "exam-eve"]);
    expect(alma[1]?.body).toBe("Prüfung in GEO 14 morgen");
    expect(alma.map((n) => n.body).join()).not.toContain("Wissenschaftstheorie");
    const both = study({ enrollments: page([entry()]), central: [exam("central", DAY, { topic: "required" })] });
    expect(rings(both).map((n) => n.kind)).toEqual(["exam-week", "exam-eve"]);
  });

  it("never stands beside the same exam from the central data or the student's own entry, which win", () => {
    const enrollments = page([entry()]);
    expect(days(study({ enrollments, central: [exam("central", DAY)] }))).toEqual([`central ${DAY}`]);
    // The same sitting on another day: the entry keeps showing what Alma says.
    const moved = study({ enrollments, own: [exam("own", "2027-02-12")] });
    expect(days(moved)).toEqual(["own 2027-02-12"]);
    expect(leftOver(moved, enrollments)).toEqual(["GEO 14 Wissenschaftstheorie"]);
    const unnamed = study({ enrollments, own: [exam("own", DAY, { moduleCode: undefined })] });
    expect(days(unnamed)).toEqual([`own ${DAY}`]);
    // One the student hid stays hidden.
    const hidden = [{ eventId: `central:${DAY}`, done: false, hidden: true, updatedAt: 1 }];
    expect(days(study({ enrollments, central: [exam("central", DAY)], eventStates: hidden }))).toEqual([]);
  });

  it("tells the Nachholtermin from the Haupttermin: by the exam periods, else by weeks between them", () => {
    const april = "2027-04-06";
    const enrollments = page([entry({ dates: [april] })]);
    expect(days(study({ enrollments, own: [exam("own", DAY)] }))).toEqual([`own ${DAY}`, `alma ${april}`]);
    expect(days(study({ enrollments: page([entry(), entry({ dates: [april] })]) }))).toEqual([
      `alma ${DAY}`,
      `alma ${april}`,
    ]);
    const sitting = (kind: "main" | "resit", start: string, end: string) =>
      ({ semester: WS, sitting: kind, start, end, estimated: false }) as const;
    const examPeriods = [sitting("main", "2027-02-01", "2027-03-20"), sitting("resit", "2027-03-22", "2027-04-10")];
    const near = study({
      enrollments: page([entry({ dates: ["2027-03-23"] })]),
      central: [exam("central", "2027-03-19")],
      examPeriods,
    });
    // Registered for it in Alma, so it shows without the student choosing the Nachholtermin.
    expect(examOverview(near, TODAY).periods.map((p) => p.exams.map((e) => e.date))).toEqual([
      ["2027-03-19"],
      ["2027-03-23"],
    ]);
    const far = study({
      enrollments: page([entry({ dates: ["2027-03-18"] })]),
      central: [exam("central", "2027-02-02")],
      examPeriods,
    });
    expect(examOverview(far, TODAY).periods[0]?.exams.map((e) => e.date)).toEqual(["2027-02-02"]);
  });

  it("keeps a module's two exams of one sitting apart, one per lecture", () => {
    const second = entry({ title: "GEO 14-2 Wissenschaftliches Arbeiten", dates: ["2027-02-17"] });
    const enrollments = page([entry(), second]);
    expect(days(study({ enrollments }))).toEqual([`alma ${DAY}`, "alma 2027-02-17"]);
    expect(days(study({ enrollments, own: [exam("own", DAY)] }))).toEqual([`own ${DAY}`, "alma 2027-02-17"]);
  });

  it("takes no day it isn't sure of, and Prüfungen still lists the entry", () => {
    const unsure = {
      "two days": entry({ dates: [DAY, "2027-02-17"] }),
      "no day": entry({ dates: [] }),
      "not admitted": entry({ status: "other", statusText: "nicht zugelassen" }),
      withdrawn: entry({ status: "other", statusText: "abgemeldet" }),
      "a Hausarbeit": entry({ title: "GEO 41 Analytische Methoden", form: undefined }),
      "a module's Hausarbeit beside its Klausur": entry({ form: "Hausarbeit" }),
      "a module of no catalog of the student's": entry({ title: "B180-1 Jahresabschluss", moduleCode: "B180" }),
      "no semester": entry({ semester: null }),
    };
    for (const [name, one] of Object.entries(unsure)) {
      const check = page([one], name === "no semester" ? { semester: null } : {});
      const data = study({ enrollments: check, modules: [running, { code: "GEO 41", status: "registered" }] });
      expect(data.events, name).toEqual([]);
      expect(leftOver(data, check), name).toEqual([one.title]);
      expect(examOverview(data, TODAY).dateToFollow, name).toContain("GEO 14");
      expect(examOverview(data, TODAY).withoutDate, name).toContain("GEO 41");
    }
    // The same day twice is one day; a check stored before the reader knew the form still counts.
    expect(days(study({ enrollments: page([entry({ dates: [DAY, DAY], form: undefined })]) }))).toEqual([
      `alma ${DAY}`,
    ]);
  });

  it("stays the written exam once its day has passed, also in April, which Alma books for the winter", () => {
    const check = page([entry({ dates: ["2027-04-06"] })]);
    const data = study({ enrollments: check });
    expect(examsModel(data, "2027-04-08").past.map((e) => e.date)).toEqual(["2027-04-06"]);
    expect(leftOver(data, check, "2027-04-02")).toEqual([]);
    expect(examOverview(data, "2027-04-08").dateToFollow).not.toContain("GEO 14");
    // Its retake counts from the winter; and it stays registered once the page shows the summer.
    const failed = study({ enrollments: check, modules: [{ code: "GEO 14", status: "failed" }] });
    const winter = study({ enrollments: page([entry()]), modules: [{ code: "GEO 14", status: "failed" }] });
    const latest = examsModel(winter, "2027-02-20").retakeBy.get("GEO 14");
    expect(latest).toBeDefined();
    expect(examsModel(failed, "2027-04-08").retakeBy.get("GEO 14")).toBe(latest);
    const summer = withEarlier(page([], { on: "2027-04-02", semester: "SS 2027" }), check);
    const [ahead] = examsModel(study({ enrollments: summer }), "2027-04-02").overview.outsidePeriods;
    expect(almaExamState(examTarget(ahead!, null)!, summer, geographie)).toEqual({ kind: "registered", on: TODAY });
  });
});

describe("the next reading of Alma's page", () => {
  const before = page([entry()]);
  const next = (now: Partial<EnrollmentCheck>, on = "2026-11-10") =>
    withEarlier({ on, state: "entries", semester: WS, ...now }, before);
  const after = (now: Partial<EnrollmentCheck>, on?: string) => days(study({ enrollments: next(now, on) }));

  it("moves an exam with its day, which says so once, and withdraws one it no longer lists", () => {
    const moved = next({ exams: [entry({ dates: ["2027-02-15"] })] });
    expect(moved).not.toHaveProperty("earlier");
    const reminded = (enrollments: EnrollmentCheck) => remindedDates(study({ enrollments }), TODAY);
    const { marks } = dateChanges(null, reminded(before), TODAY);
    const { changes } = dateChanges(marks, reminded(moved), "2026-11-10");
    expect(changes).toMatchObject([{ what: "moved", before: { from: DAY }, item: { from: "2027-02-15" } }]);
    // Of a module's two exams only the one that moved.
    const second = entry({ title: "GEO 14-2 Wissenschaftliches Arbeiten", dates: ["2027-02-24"] });
    const both = dateChanges(null, reminded(page([entry(), second])), TODAY).marks;
    const later = page([entry(), { ...second, dates: ["2027-02-25"] }]);
    expect(dateChanges(both, reminded(later), TODAY).changes.map((c) => c.item.from)).toEqual(["2027-02-25"]);
    expect(after({ exams: [] })).toEqual([]);
    expect(after({ state: "none" })).toEqual([]);
    expect(after({ exams: [entry({ status: "other", statusText: "abgemeldet" })] })).toEqual([]);
  });

  it("keeps an exam a reading says nothing about: an unreadable page, the next semester's, or one after the exam", () => {
    expect(after({ state: "unknown", semester: null })).toEqual([`alma ${DAY}`]);
    expect(after({ state: "none", semester: "SS 2027" })).toEqual([`alma ${DAY}`]);
    expect(after({ state: "none", semester: "WS 2027/28" })).toEqual([]);
    const gone = study({ enrollments: next({ state: "none" }, "2027-02-20") });
    expect(examsModel(gone, "2027-02-20").past.map((e) => e.date)).toEqual([DAY]);
    const later = withEarlier(page([], { on: "2027-02-21" }), next({ state: "none" }, "2027-02-20"));
    expect(later.earlier).toHaveLength(1);
  });
});
