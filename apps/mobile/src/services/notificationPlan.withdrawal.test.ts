// Prüfungen U3 (P005): the last day to withdraw from a registered exam reaches the student in its "Prüfung in einer Woche", no
// reminder of its own. The rules: BRPO § 22 Abs. 1, a written exam until the working day before, an oral one until the 6th.
import { describe, expect, it } from "vitest";
import { berlinToUtc, type ModuleStatus, type StudyData, type StudyEvent } from "@studium-autopilot/core";
import { DEVICE_DEFAULTS } from "../data/deviceRepo";
import { recordingNotifier } from "../native/testing/recordingNotifier";
import { planNotifications, type PlannedNotification } from "./notificationPlan";
import { eventLabel, notificationText } from "./notificationText";
import { replanNotifications } from "./notifications";
import type { Runtime } from "./runtime";
import { event, planData } from "./testing/planData";

const TODAY = "2027-01-11";
const NOW = berlinToUtc(TODAY, 600);
const WEEK_BEFORE = berlinToUtc("2027-01-25", 18 * 60);

/** B180's Klausur on Monday 01.02.2027 at 09:00, from the central data. */
const klausur = event({ id: "central:klausur-b180", source: "central", title: "Klausur B180", category: "exam", start: "2027-02-01", startMinute: 540, moduleCode: "B180" });

function data(status: ModuleStatus, events: StudyEvent[] = [klausur], assessment?: string): StudyData {
  const base = planData(events);
  const catalog =
    assessment === undefined ? base.catalog : { ...base.catalog, modules: base.catalog.modules.map((m) => (m.code === "B180" ? { ...m, assessment } : m)) };
  return { ...base, catalog, modules: [{ code: "B180", status }] };
}

const texts = (study: StudyData) => planNotifications(study, TODAY, NOW).map((p) => [p.kind, p.at, notificationText(p).title, notificationText(p).body]);

describe("the week's reminder of a registered exam names the last day to withdraw", () => {
  it("a written exam on a Monday: the Friday before, in Prüfungen's words; the evening before stays as it was", () => {
    expect(texts(data("registered"))).toEqual([
      ["exam-week", WEEK_BEFORE, "Prüfung in einer Woche", "Klausur B180 in 7 Tagen, 09:00 · abmelden bis Fr 29.01."],
      ["exam-eve", berlinToUtc("2027-01-31", 18 * 60), "Prüfung morgen", "Klausur B180 morgen, 09:00"],
    ]);
  });

  it("an exam the student isn't registered for keeps its body, as do an estimated date and an interim test", () => {
    const estimated = { ...klausur, estimated: true };
    const interim = event({ id: "central:zwischentest", source: "central", title: "Zwischentest B180", category: "exam", start: "2027-02-01", startMinute: 540, moduleCode: "B180", interimTest: true });
    expect(texts(data("running"))[0]?.[3]).toBe("Klausur B180 in 7 Tagen, 09:00");
    expect(texts(data("registered", [estimated]))[0]?.[3]).toBe("Klausur B180 in 7 Tagen, 09:00");
    expect(texts(data("registered", [interim]))[0]?.[3]).toBe("Zwischentest B180 in 7 Tagen, 09:00");
  });

  it("names the day from the day it rings: today and tomorrow in words, as Prüfungen's row says them", () => {
    const planned = (withdrawBy: string): PlannedNotification => ({ id: "x", at: WEEK_BEFORE, kind: "exam-week", event: klausur, minute: 540, withdrawBy });
    expect(notificationText(planned("2027-01-25")).body).toBe("Klausur B180 in 7 Tagen, 09:00 · abmelden bis heute");
    expect(notificationText(planned("2027-01-26")).body).toBe("Klausur B180 in 7 Tagen, 09:00 · abmelden bis morgen");
  });

  // The day is the only thing added: the label stays what it was, so a title the lock screen hides stays hidden.
  it("adds nothing but the day to the label, which never carries an ILIAS title", () => {
    const ilias = event({ id: "ilias:exam/9", source: "ilias", title: "Klausur Jahresabschluss Passwort geheim123", category: "exam", start: "2027-02-01", startMinute: 540, moduleCode: "B180" });
    const [week, eve] = planNotifications(data("registered", [ilias]), TODAY, NOW).map((p) => notificationText(p));
    expect(week).toEqual({ title: "Prüfung in einer Woche", body: `${eventLabel(ilias)} in 7 Tagen, 09:00 · abmelden bis Fr 29.01.` });
    expect(eve).toEqual({ title: "Prüfung morgen", body: `${eventLabel(ilias)} morgen, 09:00` });
    for (const text of [week, eve]) expect(`${text?.title} ${text?.body}`).not.toMatch(/Klausur|Jahresabschluss|geheim/);
  });

  it("replaces a reminder already scheduled with the new body on the next plan, under the same id", async () => {
    const notifications = recordingNotifier("granted");
    const rt = {
      deps: { notifier: notifications.notifier, clock: { now: () => NOW } },
      device: { ...DEVICE_DEFAULTS, notificationsOn: true },
      user: { onboarded: true },
    } as unknown as Runtime;
    await replanNotifications(rt, data("running"));
    const before = notifications.scheduled.find((n) => n.id.startsWith("exam-week|"));
    expect(before?.body).toBe("Klausur B180 in 7 Tagen, 09:00");
    await replanNotifications(rt, data("registered"));
    const after = notifications.scheduled.filter((n) => n.id.startsWith("exam-week|"));
    expect(after).toEqual([{ ...before, body: "Klausur B180 in 7 Tagen, 09:00 · abmelden bis Fr 29.01." }]);
  });
});
