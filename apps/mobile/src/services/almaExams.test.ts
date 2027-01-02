import {
  bundledCatalog,
  examOverview,
  examsInChosenSitting,
  planExam,
  widgetSnapshot,
  moduleProcedureOf,
  type ModuleState,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import type { AlmaExamEntry } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { almaExamState, almaModuleState, examTarget } from "../screens/dates/almaEnrollments";
import { examsModel } from "../screens/dates/datesModel";
import { withdrawDay } from "../screens/dates/withdrawal";
import { withEarlier } from "./enrollments";
import { planNotifications, remindedDates } from "./notificationPlan";
import { notificationText } from "./notificationText";
import { NOW } from "./testing/planData";
import {
  WS,
  TODAY,
  DAY,
  geographie,
  entry,
  page,
  running,
  exam,
  type Student,
  study,
  days,
  leftOver,
} from "./testing/almaStudy";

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

describe("an exam of another source that Alma has the student registered for", () => {
  const sitting = (kind: "main" | "resit", start: string, end: string) =>
    ({ semester: WS, sitting: kind, start, end, estimated: false }) as const;
  const resitChosen: ModuleState[] = [{ ...running, examSitting: "resit" }];
  const chosen = (student: Student) =>
    examsInChosenSitting(study(student), TODAY).map((e) => `${e.event.source} ${e.date}`);

  it("counts although the student chose the other sitting, and only while it is neither hidden nor cancelled", () => {
    const enrollments = page([entry()]);
    const central = [exam("central", DAY, { topic: "required" })];
    const examPeriods = [sitting("main", "2027-02-01", "2027-03-20"), sitting("resit", "2027-03-22", "2027-04-10")];
    expect(chosen({ enrollments, modules: resitChosen, examPeriods })).toEqual([`alma ${DAY}`]);
    expect(chosen({ enrollments, modules: resitChosen, examPeriods, central })).toEqual([`central ${DAY}`]);
    expect(chosen({ enrollments: null, modules: resitChosen, examPeriods, central })).toEqual([]);
    const data = study({ enrollments, modules: resitChosen, examPeriods, central });
    expect(remindedDates(data, TODAY).filter((d) => d.kind === "exam")).toHaveLength(1);
    const hidden = [{ eventId: `central:${DAY}`, done: false, hidden: true, updatedAt: 1 }];
    expect(chosen({ enrollments, modules: resitChosen, central, eventStates: hidden })).toEqual([]);
    const cancelled = [exam("central", DAY, { cancelled: true })];
    expect(chosen({ enrollments, modules: resitChosen, central: cancelled })).toEqual([]);
  });

  it("is the student's also where the plan places its module in another semester", () => {
    const central = [exam("central", DAY, { moduleCode: "GEO 34", topic: "required" })];
    const enrollments = page([entry({ title: "GEO 34 Geographische Informationssysteme" })]);
    expect(chosen({ enrollments: null, modules: [], central })).toEqual([]);
    expect(chosen({ enrollments, modules: [], central })).toEqual([`central ${DAY}`]);
  });

  it("is one exam: a date without a module takes none of two on its day, and a rough one only the nearest", () => {
    const other = entry({ title: "GEO 34 Geographische Informationssysteme" });
    const unnamed = [exam("own", DAY, { moduleCode: undefined })];
    const two = study({ enrollments: page([entry(), other]), own: unnamed });
    expect(two.events.map((e) => `${e.source} ${e.moduleCode ?? "–"}`)).toEqual([
      "own –",
      "alma GEO 14",
      "alma GEO 34",
    ]);
    const second = entry({ title: "GEO 14-2 Wissenschaftliches Arbeiten", dates: ["2027-02-17"] });
    const rough = [exam("own", "2027-02-11")];
    expect(days(study({ enrollments: page([second, entry()]), own: rough }))).toEqual([
      "own 2027-02-11",
      "alma 2027-02-17",
    ]);
    // Each registration is one date's of a source: nearer to the one another date names exactly, it is still the other.
    const both = [exam("own", DAY), exam("own", "2027-02-12")];
    expect(days(study({ enrollments: page([second, entry()]), own: both }))).toEqual([`own ${DAY}`, "own 2027-02-12"]);
  });
});

describe("the form Alma names", () => {
  const informatik = bundledCatalog("bsc-medieninformatik-po2021");
  /** "Klausur oder mündliche Prüfung" in the catalog: one working day to withdraw, or six. */
  const module = "MEINFM3210";
  const withdrawBy = (form: string | undefined, central: StudyEvent[] = []) => {
    const one = entry({ title: `${module} Seminar`, form });
    const data = study({
      enrollments: page([one]),
      catalog: informatik,
      central,
      modules: [{ code: module, status: "running" }],
    });
    const [reminded] = remindedDates(data, TODAY).filter((d) => d.kind === "exam");
    const [shown] = examsInChosenSitting(data, TODAY);
    const row = withdrawDay(moduleProcedureOf(informatik, module), informatik, shown!, true, TODAY);
    expect(row ?? undefined).toEqual(reminded?.withdrawBy);
    return row;
  };

  it("sets the last day to withdraw, on Prüfungen and in the reminder, also of an exam the central data dates", () => {
    const central = [exam("central", DAY, { moduleCode: module, topic: "required" })];
    for (const dated of [[], central]) {
      expect(withdrawBy("Mündliche Prüfung", dated)).toEqual({ day: "2027-02-02" });
      expect(withdrawBy("Klausur", dated)).toEqual({ day: "2027-02-09" });
      expect(withdrawBy(undefined, dated)).toEqual({ day: "2027-02-02", onlyIf: "oral", later: "2027-02-09" });
    }
  });

  it("dates a Klausur the catalog calls a Hausarbeit; without a day the module stays without an exam date", () => {
    const paper = (patch: Partial<AlmaExamEntry>) => {
      const check = page([entry({ title: "GEO 41 Analytische Methoden", ...patch })]);
      return { check, data: study({ enrollments: check, modules: [{ code: "GEO 41", status: "running" }] }) };
    };
    const { check, data } = paper({ form: "Klausur" });
    expect(days(data)).toEqual([`alma ${DAY}`]);
    expect(leftOver(data, check)).toEqual([]);
    expect(examOverview(data, TODAY).withoutDate).not.toContain("GEO 41");
    for (const patch of [{ form: "Klausur", dates: [] }, { form: "Hausarbeit" }, { form: "Elektronische Abgabe" }]) {
      const none = paper(patch);
      expect(days(none.data), JSON.stringify(patch)).toEqual([]);
      expect(examOverview(none.data, TODAY).withoutDate).toContain("GEO 41");
      expect(almaModuleState("GEO 41", none.check, geographie, TODAY)).toEqual({ kind: "registered", on: TODAY });
      expect(leftOver(none.data, none.check)).toEqual(["GEO 41 Analytische Methoden"]);
    }
    // A word the app doesn't know leaves it to the catalog, which names a Klausur for GEO 14.
    expect(days(study({ enrollments: page([entry({ form: "Elektronische Prüfung" })]) }))).toEqual([`alma ${DAY}`]);
  });
});
