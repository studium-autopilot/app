import { examOverview, type StudyData } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import type { EnrollmentCheck } from "../../state/connections";
import { openRegistrationAction } from "../../ui/charts/pure";
import { registrationChecklist } from "../dates/registrationChecklist";
import {
  examOn,
  examWindow,
  GENERAL,
  registered,
  registrationStudy,
  running,
} from "../dates/testing/registrationStudy";
import { registrationsDue } from "./registrationDue";

const EXAMS = [examOn("B180", "2027-01-30"), examOn("B110", "2027-02-06"), examOn("S100", "2027-02-08")];
/** What Heute says besides the modules still waiting for a date, which the plan adds: the count over the checklist. */
const lines = (study: StudyData, today: string, enrollments: EnrollmentCheck | null = null) =>
  registrationsDue(study, today, enrollments).map(
    ({ window, unregistered }) => openRegistrationAction(window, unregistered, today).text,
  );
const open = (study: StudyData, today: string) =>
  registrationChecklist(study, examOverview(study, today), today, null)?.items.filter((item) => !item.on) ?? [];
const all = (study: StudyData, today: string) =>
  open(study, today).reduce<StudyData>(
    (now, item) => ({
      ...now,
      modules: [...now.modules.filter((m) => m.code !== item.code), registered(item.code)],
    }),
    study,
  );

describe("the exams still to register on Heute", () => {
  const study = registrationStudy([running("B180"), running("B110"), running("S100")], [GENERAL, ...EXAMS]);
  const count = open(study, "2027-01-14").length;

  it("says how many aren't registered and until when, as Prüfungen's checklist counts them, up to the closing day", () => {
    expect(count).toBeGreaterThanOrEqual(3);
    expect(lines(study, "2027-01-14")).toEqual([`${count} Prüfungen nicht angemeldet · noch 4 Tage`]);
    expect(lines(study, "2027-01-18")).toEqual([`${count} Prüfungen nicht angemeldet · nur noch heute`]);
    expect(lines(study, "2027-01-19")).toEqual([]);
  });

  it("counts one less for a registered exam and goes away once every one is", () => {
    const one = { ...study, modules: [registered("B180"), running("B110"), running("S100")] };
    expect(lines(one, "2027-01-14")).toEqual([`${count - 1} Prüfungen nicht angemeldet · noch 4 Tage`]);
    expect(lines(all(study, "2027-01-14"), "2027-01-14")).toEqual([]);
  });

  it("stays quiet before the window opens, until its last 14 days, and once the student ticked it off", () => {
    expect(lines(study, "2026-11-16")).toEqual([]);
    expect(lines(study, "2027-01-03")).toEqual([]);
    expect(lines(study, "2027-01-04")).toHaveLength(1);
    expect(
      lines(
        { ...study, eventStates: [{ eventId: GENERAL.id, done: true, hidden: false, updatedAt: 0 }] },
        "2027-01-14",
      ),
    ).toEqual([]);
    expect(
      lines(
        { ...study, eventStates: [{ eventId: GENERAL.id, done: false, hidden: true, updatedAt: 0 }] },
        "2027-01-14",
      ),
    ).toEqual([]);
  });

  it("names an exam whose own window closes earlier by its own day, not by the general one", () => {
    const own = examWindow("pruefungsplan-ws-2026-27-b290-ht-anmeldung", "2026-12-07", "2027-01-12", {
      moduleCode: "B290",
    });
    const exam = examOn("B290", "2027-01-18", { id: "central:pruefungsplan-ws-2026-27-b290-ht" });
    const both = { ...study, modules: [...study.modules, running("B290")], events: [...study.events, own, exam] };
    expect(lines(both, "2027-01-10")).toEqual([
      "1 Prüfung nicht angemeldet · noch 2 Tage",
      `${count} Prüfungen nicht angemeldet · noch 8 Tage`,
    ]);
    expect(lines(both, "2027-01-14")).toEqual([`${count} Prüfungen nicht angemeldet · noch 4 Tage`]);
  });

  it("says that a window's last day is a guess", () => {
    const guessed = { ...GENERAL, estimated: true };
    expect(lines({ ...study, events: [guessed, ...EXAMS] }, "2027-01-14")).toEqual([
      `${count} Prüfungen nicht angemeldet · noch 4 Tage · geschätzt`,
    ]);
  });
});
