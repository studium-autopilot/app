import {
  bundledCatalog,
  moduleProcedureOf,
  withdrawalDeadline,
  type ExamForm,
  type ModuleState,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import type { AlmaExamEntry } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { almaLeftOver, shownExams } from "../screens/dates/almaEnrollments";
import { examsModel } from "../screens/dates/datesModel";
import { examPills, examRegistration } from "../screens/dates/examState";
import { withdrawDay } from "../screens/dates/withdrawal";
import type { EnrollmentCheck } from "../state/connections";
import { seasonMarkState } from "../ui/charts/examSeason";
import { entryKey } from "./almaExams";
import { withEarlier } from "./enrollments";
import { remindedDates } from "./notificationPlan";
import { DAY, entry, exam, geographie, page, running, study, TODAY } from "./testing/almaStudy";

/**
 * The rule: each registration is claimed by at most one date per source, and an entry leaves "Weitere Belegungen in Alma" only when
 * an exam Prüfungen shows carries all of it: each day, the form, the refusal.
 */

const procedure = moduleProcedureOf(geographie, "GEO 14")!;
const ticked: ModuleState = { code: "GEO 14", status: "registered" };
const refused = { status: "other", statusText: "nicht zugelassen" } as const;
const oral = { form: "Mündliche Prüfung" };
const second = (patch: Partial<AlmaExamEntry> = {}) => entry({ title: "GEO 14-2 Übung", ...patch });

/** Prüfungen as the student sees it: each exam's row with its pill and last day to withdraw, and what is left over. */
function pruefungen(data: StudyData, check: EnrollmentCheck) {
  const { overview, past } = examsModel(data, TODAY);
  const rows = shownExams(overview, past).map((one) => {
    const registration = examRegistration(one, null, null);
    const [pill] = examPills(one, "", registration, undefined, undefined);
    return {
      event: one.event,
      says: `${one.event.source} ${one.date} ${pill?.label ?? "–"}`,
      withdrawBy: withdrawDay(procedure, geographie, one, registration.registered, TODAY)?.day ?? null,
    };
  });
  return { rows, left: almaLeftOver(shownExams(overview, past), check) };
}
const says = (data: StudyData, check: EnrollmentCheck) => pruefungen(data, check).rows.map((row) => row.says);
const titles = (data: StudyData, check: EnrollmentCheck) => pruefungen(data, check).left.map((item) => item.title);

describe("the registrations of Alma's page over every combination", () => {
  const near = "2027-02-12";
  const pages: AlmaExamEntry[][] = [];
  for (const first of [
    entry(),
    entry(oral),
    entry(refused),
    entry({ dates: [DAY, "2027-02-17"] }),
    entry({ dates: ["2027-02-05", DAY] }),
  ])
    for (const day of [null, DAY, near, "2027-04-06"])
      for (const patch of day ? [{}, oral, refused] : [{}])
        pages.push(day ? [first, second({ dates: [day], ...patch })] : [first]);
  const at = (source: "central" | "own", days: readonly string[]) => days.map((day) => exam(source, day));
  const centrals = [[], [DAY], [near], [DAY, near]].map((days) => at("central", days));
  const owns = [
    ...[[], [DAY], ["2027-02-11"], ["2027-02-11", near]].map((days) => at("own", days)),
    [exam("own", DAY, { moduleCode: undefined })],
    [exam("own", DAY, { moduleCode: undefined, title: "Klausur Spanisch" })],
  ];
  const latest = (one: AlmaExamEntry, day: string) => {
    const form: ExamForm = one.form === oral.form ? "oral" : "written";
    return withdrawalDeadline(procedure, day, form)!;
  };

  it("claims each once per source and loses none: on a row with its days, form and refusal, or left over", () => {
    let seen = 0;
    for (const exams of pages)
      for (const central of centrals)
        for (const own of owns)
          for (const semester of ["WS 2026/27", null] as const) {
            const check = page(exams, { semester });
            const data = study({ enrollments: check, central, own, modules: [ticked] });
            const { rows, left } = pruefungen(data, check);
            const name = JSON.stringify([exams, central, own, semester], ["title", "dates", "start", "status"]);
            seen += 1;

            // Nothing the student or the central data entered goes, and nobody claims twice.
            const ids = data.events.map((event) => event.id);
            expect(new Set(ids).size, name).toBe(ids.length);
            for (const date of [...central, ...own]) expect(ids, name).toContain(date.id);
            const claims = data.events.flatMap(({ source, alma, almaStatus }: StudyEvent) => {
              const claim = alma ?? almaStatus;
              return claim ? [`${source} ${claim.entry}`] : [];
            });
            expect(new Set(claims).size, name).toBe(claims.length);

            const reminded = new Map(remindedDates(data, TODAY).map((item) => [item.event.id, item.withdrawBy?.day]));
            for (const one of exams) {
              const key = entryKey(one);
              const carriers = rows.filter(({ event }) => (event.alma ?? event.almaStatus)?.entry === key);
              const whole = carriers.filter(({ event }) => one.dates.every((day) => day === event.start));
              const item = left.find((other) => other.title === one.title);
              if (item) expect(item, name).toEqual({ title: one.title, status: one.statusText, dates: one.dates });
              // Left over exactly where no row says all of it.
              expect(item === undefined, name).toBe(whole.length > 0);
              for (const row of carriers) {
                const pill = one.status === "other" ? one.statusText : "angemeldet";
                expect(row.says.endsWith(pill), `${row.says} ${name}`).toBe(true);
                // Never a day too late, by Alma's day and by the row's; none once refused. The reminder says the same.
                if (one.status === "other") expect(row.withdrawBy, name).toBeNull();
                else
                  for (const day of [row.event.start, ...one.dates])
                    expect(row.withdrawBy! <= latest(one, day), `${row.says} ${name}`).toBe(true);
                expect(reminded.get(row.event.id) ?? null, name).toBe(row.withdrawBy);
              }
            }
          }
    expect(seen).toBe(pages.length * centrals.length * owns.length * 2);
  });
});

describe("the cases by name", () => {
  it("two registrations of one module on one day both stay, each with its form", () => {
    const check = page([entry(), second(oral)]);
    for (const central of [[], [exam("central", DAY)]]) {
      const { rows, left } = pruefungen(study({ enrollments: check, central }), check);
      expect(rows.map((row) => row.withdrawBy).sort()).toEqual(["2027-02-02", "2027-02-09"]);
      expect(left).toEqual([]);
    }
  });

  it("two dates near two registrations take one each, with its own form", () => {
    const check = page([entry(), second({ dates: ["2027-02-17"], ...oral })]);
    const own = [exam("own", "2027-02-11"), exam("own", "2027-02-12")];
    const { rows } = pruefungen(study({ enrollments: check, own }), check);
    expect(rows.map((row) => [row.event.start, row.event.alma?.form])).toEqual([
      ["2027-02-11", "Klausur"],
      ["2027-02-12", "Mündliche Prüfung"],
    ]);
  });

  it("an own exam without a module takes over module, registration and deadline, but not another subject's", () => {
    const check = page([entry(oral)]);
    const own = (title: string) => [exam("own", DAY, { moduleCode: undefined, title })];
    for (const title of ["Klausur", "Mündliche Prüfung GEO14", "Klausur GEO 14", "Klausur in Wissenschaftstheorie"]) {
      const data = study({ enrollments: check, own: own(title) });
      expect(data.events, title).toMatchObject([{ source: "own", title, moduleCode: "GEO 14", start: DAY }]);
      const exams = remindedDates(data, TODAY).filter((item) => item.kind === "exam");
      expect(
        exams.map((item) => item.withdrawBy?.day),
        title,
      ).toEqual(["2027-02-02"]);
      expect(titles(data, check), title).toEqual([]);
    }
    for (const [id, code, title] of [
      ["ba-erziehungswissenschaft-po2018", "EWSA-14.7", "Klausur EWSA 14.7"],
      // Typed without the code's leading zero.
      ["ba-computerlinguistik-po2014", "ISCL-BA-01", "Klausur ISCL-BA-1"],
      ["ma-literatur-und-kulturtheorie-po2022", "LKT-MA-01", "Klausur MA 1"],
    ] as const) {
      const enrollments = page([entry({ title: `${code} Modul` })]);
      const { events } = study({ catalog: bundledCatalog(id), enrollments, own: own(title) });
      expect(events.map((event) => [event.source, event.moduleCode])).toEqual([["own", code]]);
    }
    // The module's title begins with a number where Alma's ends with one.
    const modules = geographie.modules.map((one) => (one.code === "GEO 14" ? { ...one, title: "3D-Karten" } : one));
    const mathematik = {
      catalog: { ...geographie, modules },
      enrollments: page([entry({ title: "GEO 14 Mathematik 12" })]),
    };
    expect(study({ ...mathematik, own: own("Mathematik 12") }).events).toMatchObject([{ moduleCode: "GEO 14" }]);
    for (const title of ["Klausur Spanisch", "Klausur GEO1", "Klausur GEO 1", "Klausur GEO 4", "Mathematik 2"])
      expect(
        study({ ...mathematik, own: own(title) }).events.map((event) => [event.source, event.moduleCode]),
        title,
      ).toEqual([
        ["own", undefined],
        ["alma", "GEO 14"],
      ]);
  });

  it('a refusal wins over the student\'s own "angemeldet", which stays stored', () => {
    for (const semester of ["WS 2026/27", null] as const)
      for (const dates of [[DAY], []]) {
        const check = page([entry({ ...refused, dates, semester: "WS 2026/27" })], { semester });
        const data = study({ enrollments: check, central: [exam("central", DAY)], modules: [ticked] });
        expect(says(data, check)).toEqual([`central ${DAY} nicht zugelassen`]);
        expect(remindedDates(data, TODAY).map((item) => item.withdrawBy)).toEqual([undefined]);
        expect(data.modules).toEqual([ticked]);
        // Without a day it may be another exam's, so the item stays too.
        expect(titles(data, check)).toEqual(dates.length ? [] : ["GEO 14 Wissenschaftstheorie"]);
      }
  });

  it("a refused second exam of a module stays beside the registered one", () => {
    const check = page([entry(), second({ ...refused, dates: ["2027-02-17"] })]);
    const one = study({ enrollments: check, central: [exam("central", DAY)], modules: [ticked] });
    expect(says(one, check)).toEqual([`central ${DAY} angemeldet`]);
    expect(titles(one, check)).toEqual(["GEO 14-2 Übung"]);
    const both = study({ enrollments: check, central: [exam("central", DAY), exam("central", "2027-02-17")] });
    expect(says(both, check)).toEqual([`central ${DAY} angemeldet`, "central 2027-02-17 nicht zugelassen"]);
  });

  it("an entry with two days stays left over when one of them is an exam's, whose last day to withdraw is by the first", () => {
    const check = page([entry({ dates: [DAY, "2027-02-17"] })]);
    for (const day of [DAY, "2027-02-17"]) {
      const data = study({ enrollments: check, central: [exam("central", day)] });
      const { rows, left } = pruefungen(data, check);
      expect(rows).toMatchObject([{ says: `central ${day} angemeldet`, withdrawBy: "2027-02-09" }]);
      expect(left[0]?.dates).toEqual([DAY, "2027-02-17"]);
    }
  });

  it("a date takes no entry of another module, another form or another day", () => {
    const own = exam("own", "2027-02-11", { moduleCode: undefined });
    const modules = ["GEO 14", "GEO 15"].map((code) => ({ ...running, code }));
    for (const [patch, date, rows] of [
      [{}, exam("central", DAY, { moduleCode: "GEO 15" }), [`alma ${DAY} angemeldet`, `central ${DAY} –`]],
      [{ form: "Hausarbeit" }, exam("central", DAY), [`central ${DAY} –`]],
      [{}, own, [`alma ${DAY} angemeldet`, "own 2027-02-11 –"]],
    ] as const) {
      const check = page([entry(patch)]);
      const data = study({ enrollments: check, modules, [date.source]: [date] });
      expect([...says(data, check)].sort()).toEqual(rows);
      expect(titles(data, check)).toEqual("form" in patch ? ["GEO 14 Wissenschaftstheorie"] : []);
    }
  });

  it("a module refused once and registered anew is registered, whichever Alma lists first", () => {
    const central = [exam("central", DAY)];
    const anew = [entry(refused), entry()];
    for (const exams of [anew, [...anew].reverse()]) {
      const check = page(exams);
      const data = study({ enrollments: check, central });
      expect(says(data, check)).toEqual([`central ${DAY} angemeldet`]);
      expect(pruefungen(data, check).left.map((item) => item.status)).toEqual(["nicht zugelassen"]);
    }
  });

  it("a refusal without a day concerns no exam of another semester, and none beside a registration", () => {
    const undated = (patch: Partial<AlmaExamEntry> = {}) => second({ ...refused, dates: [], ...patch });
    const last = page([undated({ semester: "SS 2026" })]);
    const central = [exam("central", DAY)];
    expect(says(study({ enrollments: last, central, modules: [ticked] }), last)).toEqual([`central ${DAY} angemeldet`]);
    const beside = page([entry(), undated()]);
    const both = [...central, exam("central", "2027-02-17")];
    expect(says(study({ enrollments: beside, central: both }), beside)).toEqual([
      `central ${DAY} angemeldet`,
      "central 2027-02-17 –",
    ]);
  });

  it("a module refused without a day in two semesters is refused in this one too, whichever Alma lists first", () => {
    const rows = ["SS 2026", "WS 2026/27"].map((semester) => entry({ ...refused, dates: [], semester }));
    for (const exams of [rows, [...rows].reverse()]) {
      const check = page(exams);
      const data = study({ enrollments: check, central: [exam("central", DAY)], modules: [ticked] });
      expect(says(data, check)).toEqual([`central ${DAY} nicht zugelassen`]);
      expect(titles(data, check)).toHaveLength(2);
    }
  });

  it("the same row read again without any semester is one exam", () => {
    const again = page([entry({ semester: null })], { on: "2026-11-10", semester: null });
    const check = withEarlier(again, page([entry()]));
    for (const central of [[], [exam("central", DAY)]]) {
      const data = study({ enrollments: check, central });
      expect(says(data, check)).toEqual([`${central.length ? "central" : "alma"} ${DAY} angemeldet`]);
      expect(titles(data, check)).toEqual([]);
    }
  });

  it("a written exam Alma registered is no missed one on the season's timeline, a refused one is", () => {
    const mark = (check: EnrollmentCheck) => {
      const data = study({ enrollments: check, central: [exam("central", DAY)], modules: [ticked] });
      return seasonMarkState(examsModel(data, "2027-02-20").past[0]!, "2027-02-20", new Set<string>());
    };
    expect(mark(page([entry()]))).toBe("past");
    expect(mark(page([entry(refused)]))).toBe("missed");
  });
});
