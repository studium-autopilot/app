import { examOverview, publishedCalendar, type StudyData } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import type { EnrollmentCheck } from "../../state/connections";
import { registrationsDue } from "../today/registrationDue";
import { nextRegistration, registrationChecklist } from "./registrationChecklist";
import {
  examOn,
  examWindow,
  GENERAL,
  registered,
  registrationStudy,
  running,
  withPage,
} from "./testing/registrationStudy";

const RESIT = examWindow("nachholtermin", "2027-03-08", "2027-03-15", {
  title: "Prüfungsanmeldung Nachholtermin WS 2026/27",
  resit: true,
});
const PERIODS = {
  calendar: {
    ...publishedCalendar(),
    examPeriods: [
      { semester: "WS 2026/27", sitting: "main", start: "2027-01-29", end: "2027-02-13", estimated: false },
      { semester: "WS 2026/27", sitting: "resit", start: "2027-03-22", end: "2027-04-10", estimated: false },
    ],
  },
} as Partial<StudyData>;
/** An exam the Prüfungsamt's plan gives a window of its own. */
const planned = (code: string, day: string, from: string, until: string) => {
  const id = `pruefungsplan-ws-2026-27-${code.toLowerCase()}-ht`;
  return [
    examOn(code, day, { id: `central:${id}` }),
    examWindow(`${id}-anmeldung`, from, until, { moduleCode: code, title: `Anmeldung ${code}` }),
  ];
};
const checklist = (study: StudyData, today: string, enrollments: EnrollmentCheck | null = null) =>
  registrationChecklist(study, examOverview(study, today), today, enrollments);
/** Every module but `code` registered, so that `code` alone is left. */
function onlyLeft(study: StudyData, code: string, today: string): StudyData {
  const others = checklist(study, today)?.items.flatMap((item) => (item.code === code ? [] : [item.code])) ?? [];
  return { ...study, modules: [running(code), ...others.map(registered)] };
}
const codes = (study: StudyData, today: string) => checklist(study, today)?.items.map((item) => item.code) ?? [];
const next = (study: StudyData, today: string) => {
  const list = checklist(study, today);
  const found = list && nextRegistration(list);
  return found && [found.window.event.title, found.window.phase, found.unregistered];
};
const due = (study: StudyData, today: string) =>
  registrationsDue(study, today, null).map(({ window, unregistered }) => [window.closes, unregistered]);

describe("an exam with a registration window of its own", () => {
  it("is counted with the window it registers in, never with the general one that is open already", () => {
    const events = [
      GENERAL,
      examOn("B180", "2027-01-30"),
      ...planned("B290", "2027-03-15", "2027-03-01", "2027-03-09"),
    ];
    const study = onlyLeft(
      registrationStudy([running("B180"), running("B290")], events, PERIODS),
      "B290",
      "2027-01-14",
    );
    for (const day of ["2027-01-14", "2027-01-18"]) {
      expect(next(study, day)).toEqual(["Anmeldung B290", "upcoming", 1]);
      expect(due(study, day)).toEqual([]);
    }
    expect(next({ ...study, modules: study.modules.map((m) => registered(m.code)) }, "2027-01-14")).toBeNull();
  });

  it("stays until its own window closes, after the last period's general one has", () => {
    const events = [GENERAL, RESIT, ...planned("B290", "2027-03-20", "2027-03-01", "2027-03-19")];
    const study = onlyLeft(registrationStudy([running("B290")], events, PERIODS), "B290", "2027-03-14");
    for (const day of ["2027-03-14", "2027-03-15", "2027-03-16", "2027-03-19"]) {
      expect(due(study, day)).toEqual([["2027-03-19", 1]]);
      expect(next(study, day)).toEqual(["Anmeldung B290", "open", 1]);
    }
    // Ticked it stays too, so that a tick by mistake can be taken back.
    expect(codes({ ...study, modules: [registered("B290")] }, "2027-03-16")).toEqual(["B290"]);
    expect(checklist(study, "2027-03-20")).toBeNull();
  });

  it("stays while the next period's list has taken over, with what Alma says about it", () => {
    const events = [
      GENERAL,
      RESIT,
      examOn("B180", "2027-01-30"),
      examOn("S100", "2027-03-25", { resit: true }),
      ...planned("B290", "2027-02-10", "2026-12-07", "2027-01-25"),
    ];
    const resit = { ...running("S100"), examSitting: "resit" as const };
    const study = registrationStudy([running("B180"), running("B290"), resit], events, PERIODS);
    expect(codes(study, "2027-01-18")).toEqual(expect.arrayContaining(["B180", "B290"]));
    expect(codes(study, "2027-01-19")).toEqual(["B290", "S100"]);
    expect(due(study, "2027-01-19")).toEqual([["2027-01-25", 1]]);
    expect(codes(study, "2027-01-26")).toEqual(["S100"]);
    const alma = {
      semester: "WS 2026/27",
      on: "2027-01-19",
      state: "entries",
      // Alma has another day of the same exam period.
      exams: [
        { title: "B290", moduleCode: "B290", dates: ["2027-02-09"], status: "admitted", statusText: "zugelassen" },
      ],
      others: [],
    } as unknown as EnrollmentCheck;
    expect(checklist(withPage(study, alma), "2027-01-19", alma)?.items.map((item) => item.on)).toEqual([true, false]);
  });

  it('says of a module without a date what "Termin folgt" says, also where Alma names no day', () => {
    const study = registrationStudy([registered("B180"), running("B290")], [GENERAL, RESIT], PERIODS);
    const row = (code: string, status: "other" | "admitted", statusText: string) => ({
      ...{ title: code, moduleCode: code, semester: null, dates: [], status, statusText },
    });
    const exams = [row("B180", "other", "nicht zugelassen"), row("B290", "admitted", "zugelassen")];
    const alma: EnrollmentCheck = { semester: "WS 2026/27", on: "2027-01-14", state: "entries", exams, others: [] };
    const items = checklist(withPage(study, alma), "2027-01-14", alma)?.items;
    expect(items?.map((item) => [item.code, item.on]).sort()).toEqual([
      ["B180", false],
      ["B290", true],
    ]);
  });

  it("isn't silenced on Heute by another window ticked off that closes the same day, nor counted with it", () => {
    const events = [
      GENERAL,
      RESIT,
      ...planned("B290", "2027-03-20", "2027-03-01", "2027-03-14"),
      ...planned("B180", "2027-03-19", "2027-03-01", "2027-03-14"),
    ];
    const study = registrationStudy([running("B290"), running("B180")], events, PERIODS);
    expect(due(study, "2027-03-10")).toEqual([["2027-03-14", 2]]);
    for (const code of ["b290", "b180"]) {
      const eventId = `central:pruefungsplan-ws-2026-27-${code}-ht-anmeldung`;
      const ticked = { ...study, eventStates: [{ eventId, done: true, hidden: false, updatedAt: 0 }] };
      expect(due(ticked, "2027-03-10")).toEqual([["2027-03-14", 1]]);
    }
  });
});
