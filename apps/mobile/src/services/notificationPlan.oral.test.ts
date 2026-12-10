// Prüfungen U3 (P073, P078): a registered exam whose last day to withdraw comes on or before its week reminder (an oral exam's 6
// working days, BRPO § 22 Abs. 1) gets that one reminder the evening before that day instead, still one ping, under the same id.
import { describe, expect, it } from "vitest";
import {
  addDays,
  berlinToUtc,
  examProcedureOf,
  withdrawalDeadline,
  type ModuleState,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import { DEVICE_DEFAULTS } from "../data/deviceRepo";
import { recordingNotifier } from "../native/testing/recordingNotifier";
import { planNotifications } from "./notificationPlan";
import { eventLabel, notificationText } from "./notificationText";
import { replanNotifications } from "./notifications";
import type { Runtime } from "./runtime";
import { event, planData } from "./testing/planData";

const ORAL = "mündliche Prüfung, 20 min";
const EVENING = 18 * 60;

/** B180's oral exam on Monday 01.02.2027 at 09:00: 6 working days before is Friday 22.01. */
const oral = event({ id: "central:muendlich-b180", source: "central", title: "Mündliche Prüfung B180", category: "exam", start: "2027-02-01", startMinute: 540, moduleCode: "B180" });

function data(state: Omit<ModuleState, "code">, events: StudyEvent[] = [oral], assessment: string | undefined = ORAL): StudyData {
  const base = planData(events);
  const catalog =
    assessment === undefined ? base.catalog : { ...base.catalog, modules: base.catalog.modules.map((m) => (m.code === "B180" ? { ...m, assessment } : m)) };
  return { ...base, catalog, modules: [{ code: "B180", ...state }] };
}

const registered = { status: "registered" } as const;
const plan = (study: StudyData, today: string, minute = 600) =>
  planNotifications(study, today, berlinToUtc(today, minute)).map((p) => [p.id, p.at, notificationText(p).title, notificationText(p).body]);

describe("a registered exam whose last day to withdraw comes by its week reminder", () => {
  it("an oral exam rings the evening before that day instead of a week before, counting the days, and the evening before as it was", () => {
    expect(plan(data(registered), "2027-01-11")).toEqual([
      ["exam-week|central:muendlich-b180|2027-01-25", berlinToUtc("2027-01-21", EVENING), "Prüfung in 11 Tagen", "Mündliche Prüfung B180 in 11 Tagen, 09:00 · abmelden bis morgen"],
      ["exam-eve|central:muendlich-b180|2027-01-31", berlinToUtc("2027-01-31", EVENING), "Prüfung morgen", "Mündliche Prüfung B180 morgen, 09:00"],
    ]);
  });

  // Good Friday 26.03. and Easter Monday 29.03.2027 aren't working days: 6 before Tuesday 30.03. is Thursday 18.03.
  it("counts the Easter holidays: a Nachholtermin oral exam on Tue 30.03.2027 rings on Wed 17.03.", () => {
    const resit = event({ ...oral, id: "central:muendlich-b180-nach", start: "2027-03-30", startMinute: 600, resit: true });
    const [week] = plan(data({ ...registered, examSitting: "resit" }, [resit]), "2027-03-01");
    expect(week).toEqual(["exam-week|central:muendlich-b180-nach|2027-03-23", berlinToUtc("2027-03-17", EVENING), "Prüfung in 13 Tagen", "Mündliche Prüfung B180 in 13 Tagen, 10:00 · abmelden bis morgen"]);
  });

  it("a written exam, also over Easter, keeps its week reminder and names its day", () => {
    const written = event({ ...oral, id: "central:klausur-b180", title: "Klausur B180", start: "2027-03-30", startMinute: 600, resit: true });
    const [week] = plan(data({ ...registered, examSitting: "resit" }, [written], "Klausur 90 min"), "2027-03-01");
    expect(week).toEqual(["exam-week|central:klausur-b180|2027-03-23", berlinToUtc("2027-03-23", EVENING), "Prüfung in einer Woche", "Klausur B180 in 7 Tagen, 10:00 · abmelden bis Do 25.03."]);
  });

  // One working day before never reaches back a week: the longest run of days off is four (Good Friday to Easter Monday), so
  // an exam on Easter Tuesday has the Thursday before, 5 days.
  it("never moves a written exam under the confirmed rules: its day is at most 5 days before, every day of two years", () => {
    for (const catalog of ["ecoba-po2023", "nf-bwl-po2023", "nf-vwl-po2023", "med-wirtschaftswissenschaft-po2018"]) {
      const procedure = examProcedureOf(catalog);
      expect(procedure).not.toBeNull();
      for (let day = "2026-12-01"; day <= "2028-11-30"; day = addDays(day, 1)) {
        const by = procedure && withdrawalDeadline(procedure, day, "written");
        expect(by !== null && by !== undefined && by >= addDays(day, -5), `${catalog} ${day}`).toBe(true);
      }
    }
  });

  it("plans nothing a week before once the moved evening is over, rather than ring a second time", () => {
    const after = plan(data(registered), "2027-01-21", EVENING + 1);
    expect(after.map(([id]) => id)).toEqual(["exam-eve|central:muendlich-b180|2027-01-31"]);
    expect(plan(data(registered), "2027-01-25", 600).map(([id]) => id)).toEqual(["exam-eve|central:muendlich-b180|2027-01-31"]);
  });

  it("an exam the student isn't registered for still rings a week before, without the day", () => {
    const [week] = plan(data({ status: "running" }), "2027-01-11");
    expect(week).toEqual(["exam-week|central:muendlich-b180|2027-01-25", berlinToUtc("2027-01-25", EVENING), "Prüfung in einer Woche", "Mündliche Prüfung B180 in 7 Tagen, 09:00"]);
  });

  it("names neither the course nor an ILIAS title in the moved reminder", () => {
    const ilias = event({ id: "ilias:exam/9", source: "ilias", title: "Mündliche Prüfung Jahresabschluss Passwort geheim123", category: "exam", start: "2027-02-01", startMinute: 540, moduleCode: "B180" });
    const [week] = planNotifications(data(registered, [ilias]), "2027-01-11", berlinToUtc("2027-01-11", 600)).map((p) => notificationText(p));
    expect(week).toEqual({ title: "Prüfung in 11 Tagen", body: `${eventLabel(ilias)} in 11 Tagen, 09:00 · abmelden bis morgen` });
    expect(`${week?.title} ${week?.body}`).not.toMatch(/Mündlich|Jahresabschluss|geheim/);
  });

  it("moves the one scheduled reminder when the student registers, under the same id", async () => {
    const notifications = recordingNotifier("granted");
    const rt = {
      deps: { notifier: notifications.notifier, clock: { now: () => berlinToUtc("2027-01-11", 600) } },
      device: { ...DEVICE_DEFAULTS, notificationsOn: true },
      user: { onboarded: true },
    } as unknown as Runtime;
    const weeks = () => notifications.scheduled.filter((n) => n.id.startsWith("exam-week|"));
    await replanNotifications(rt, data({ status: "running" }));
    const [before] = weeks();
    await replanNotifications(rt, data(registered));
    expect(weeks()).toEqual([{ ...before, at: berlinToUtc("2027-01-21", EVENING), title: "Prüfung in 11 Tagen", body: "Mündliche Prüfung B180 in 11 Tagen, 09:00 · abmelden bis morgen" }]);
    expect(weeks()[0]?.id).toBe("exam-week|central:muendlich-b180|2027-01-25");
  });
});
