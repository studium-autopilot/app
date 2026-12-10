import { describe, expect, it } from "vitest";
import { berlinToUtc, iliasDeadlineEvents } from "@studium-autopilot/core";
import { planNotifications } from "./notificationPlan";
import { eventLabel, notificationText } from "./notificationText";
import { NOW, event, planData } from "./testing/planData";

const ilias = event({
  id: "ilias:exc/9001/submission/abc/2026-11-11",
  source: "ilias",
  title: "Übungsblatt 4 Passwort: geheim123",
  category: "deadline",
  start: "2026-11-11",
  startMinute: 720,
  moduleCode: "S100",
});
const exam = event({ id: "own:exam", source: "own", title: "Klausur Mathe", category: "exam", start: "2026-11-30", startMinute: 600, moduleCode: "S100" });
const registration = event({
  id: "central:anmeldung",
  source: "central",
  title: "Prüfungsanmeldung",
  category: "deadline",
  start: "2026-11-16",
  registration: { kind: "exam", from: "2026-11-16", until: "2026-11-27" },
});

describe("notification plan", () => {
  it("plans deadlines, exams and registration windows at the agreed times, nearest first", () => {
    const planned = planNotifications(planData([ilias, exam, registration]), "2026-11-09", NOW);
    expect(planned.map((p) => [p.kind, p.event.id, p.at])).toEqual([
      ["deadline-eve", ilias.id, berlinToUtc("2026-11-10", 18 * 60)],
      ["deadline-day", ilias.id, berlinToUtc("2026-11-11", 8 * 60)],
      ["registration-open", registration.id, berlinToUtc("2026-11-16", 9 * 60)],
      ["exam-week", exam.id, berlinToUtc("2026-11-23", 18 * 60)],
      ["registration-eve", registration.id, berlinToUtc("2026-11-26", 18 * 60)],
      ["exam-eve", exam.id, berlinToUtc("2026-11-29", 18 * 60)],
    ]);
  });

  it("rings a date from the cohort's chat with its note, as every screen marks it", () => {
    const rumour = event({ ...exam, id: "central:klausur", source: "central", estimated: true, unofficial: true });
    const planned = planNotifications(planData([rumour]), "2026-11-09", NOW);
    expect(planned.map((p) => notificationText(p))).toEqual([
      { title: "Prüfung in einer Woche", body: "Klausur Mathe in 7 Tagen, 10:00 (inoffiziell)" },
      { title: "Prüfung morgen", body: "Klausur Mathe morgen, 10:00 (inoffiziell)" },
    ]);
  });

  it("rings a registration window once: not also as a deadline, not again under a second title", () => {
    const deadline = event({
      id: "central:anmeldefrist",
      source: "central",
      title: "Anmeldefrist Meet the Big Players",
      category: "deadline",
      start: "2026-11-15",
      registration: { kind: "course", until: "2026-11-15", untilMinute: 720 },
    });
    const talk = event({
      id: "central:big-players",
      source: "central",
      title: "Meet the Big Players: 8 Unternehmen, 8 Chancen",
      category: "event",
      start: "2026-11-26",
      registration: { kind: "course", until: "2026-11-15" },
    });
    const planned = planNotifications(planData([deadline, talk]), "2026-11-09", NOW);
    // Under the event's title (the thing one registers for), with the deadline entry's closing hour.
    expect(planned.map((p) => [p.kind, p.event.id, p.at])).toEqual([
      ["registration-eve", talk.id, berlinToUtc("2026-11-14", 18 * 60)],
      ["registration-day", talk.id, berlinToUtc("2026-11-15", 8 * 60)],
    ]);
    expect(planned.map((p) => notificationText(p))).toEqual([
      { title: "Anmeldung endet morgen", body: "Meet the Big Players: 8 Unternehmen, 8 Chancen: bis morgen, 12:00" },
      { title: "Anmeldung endet heute", body: "Meet the Big Players: 8 Unternehmen, 8 Chancen: bis heute, 12:00" },
    ]);
  });

  it("never rings a window the student is registered in already, such as their ILIAS group's sign-up", () => {
    const group = event({
      id: "ilias:grp/7301/registration",
      source: "ilias",
      title: "Gruppe 4",
      category: "ilias",
      start: "2026-11-16",
      registration: { kind: "course", from: "2026-11-16", until: "2026-11-27", untilMinute: 720, registered: true },
    });
    expect(planNotifications(planData([group]), "2026-11-09", NOW)).toEqual([]);
  });

  it("rings Alma's window of a course like any registration, by module code and kind, and not once it's ticked off", () => {
    const seminar = event({
      id: "central:enrollment/abc",
      source: "central",
      title: "Beispielseminar zur Datenanalyse",
      category: "deadline",
      start: "2026-11-16",
      end: "2026-11-27",
      endMinute: 1439,
      place: "Alma",
      moduleCode: "S100",
      registration: { kind: "course", from: "2026-11-16", until: "2026-11-27", untilMinute: 1439 },
      course: { semester: "WS 2026/27", kind: "seminar" },
    });
    const windows = { ...planData([]), courseWindows: [seminar] };
    const planned = planNotifications(windows, "2026-11-09", NOW);
    expect(planned.map((p) => [p.kind, p.at, notificationText(p).body])).toEqual([
      ["registration-open", berlinToUtc("2026-11-16", 9 * 60), "S100 Seminar: ab heute"],
      ["registration-eve", berlinToUtc("2026-11-26", 18 * 60), "S100 Seminar: bis morgen, 23:59"],
      ["registration-day", berlinToUtc("2026-11-27", 8 * 60), "S100 Seminar: bis heute, 23:59"],
    ]);
    expect(JSON.stringify(planned.map(notificationText))).not.toMatch(/Beispielseminar|Datenanalyse/);
    const tick = [{ eventId: seminar.id, done: true, hidden: false, updatedAt: NOW }];
    expect(planNotifications({ ...windows, eventStates: tick }, "2026-11-09", NOW)).toEqual([]);
    // One row with a central entry for registering in Alma: ticking either silences it.
    const central = event({ id: "central:anmeldung-s100", source: "central", title: "Anmeldung Seminar S100", category: "deadline", start: "2026-11-16",
      end: "2026-11-27", place: "Alma", moduleCode: "S100", registration: { kind: "course", from: "2026-11-16", until: "2026-11-27" } });
    expect(planNotifications({ ...planData([central]), courseWindows: [seminar] }, "2026-11-09", NOW)).toHaveLength(3);
    expect(planNotifications({ ...planData([central]), courseWindows: [seminar], eventStates: tick }, "2026-11-09", NOW)).toEqual([]);
  });

  it("keeps the 64 nearest and nothing in the past", () => {
    const many = Array.from({ length: 50 }, (_, i) =>
      event({ id: `own:${i}`, source: "own", title: `Frist ${i}`, category: "deadline", start: `2026-12-${String((i % 28) + 1).padStart(2, "0")}`, startMinute: 600 }),
    );
    const planned = planNotifications(planData(many), "2026-11-09", NOW);
    expect(planned).toHaveLength(64);
    expect(planned.every((p, i) => p.at > NOW && (i === 0 || (planned[i - 1]?.at ?? 0) <= p.at))).toBe(true);
  });

  it("never puts an ILIAS title on the lock screen", () => {
    const [eve, day] = planNotifications(planData([ilias]), "2026-11-09", NOW);
    if (!eve || !day) throw new Error("not planned");
    expect(notificationText(eve)).toEqual({ title: "Frist morgen", body: "Abgabe 4 in S100 morgen, 12:00" });
    expect(notificationText(day).body).toBe("Abgabe 4 in S100 heute, 12:00");
    expect(JSON.stringify([notificationText(eve), notificationText(day)])).not.toMatch(/geheim|Übungsblatt/);
  });

  it("calls an ILIAS peer-feedback deadline Feedback, never by the title it shares with the submission", () => {
    const [submission, feedback] = iliasDeadlineEvents(
      [
        { ref: "9001", kind: "submission", title: "Übungsblatt 4", date: "2026-11-10", minute: 720, url: "https://ovidius.uni-tuebingen.de/goto.php/exc/9001", cancelled: false },
        { ref: "9001", kind: "feedback", title: "Übungsblatt 4", date: "2026-11-11", minute: 720, url: "https://ovidius.uni-tuebingen.de/goto.php/exc/9001", cancelled: false },
      ],
      { moduleCodeOf: () => "S100" },
    );
    if (!submission || !feedback) throw new Error("no deadlines");
    expect([eventLabel(submission), eventLabel(feedback), eventLabel({ ...feedback, moduleCode: undefined })]).toEqual(["Abgabe 4 in S100", "Feedback in S100", "Feedback"]);
    const [eve, day] = planNotifications(planData([feedback]), "2026-11-09", NOW);
    if (!eve || !day) throw new Error("not planned");
    expect([notificationText(eve).body, notificationText(day).body]).toEqual(["Feedback in S100 morgen, 12:00", "Feedback in S100 heute, 12:00"]);
  });

  // Review 21.11.: a talk's window that names only its opening closes with the talk, as Heute says, but never rang before it.
  it("rings a talk's window that names only its opening the evening before the talk, the day it closes", () => {
    const talk = event({ id: "central:vortrag", source: "central", title: "Vortrag Stadtökonomie", category: "event", start: "2026-11-20", startMinute: 1095, registration: { from: "2026-11-12" } });
    const planned = planNotifications(planData([talk]), "2026-11-09", NOW);
    expect(planned.map((p) => [p.kind, p.at])).toEqual([
      ["registration-open", berlinToUtc("2026-11-12", 9 * 60)],
      ["registration-eve", berlinToUtc("2026-11-19", 18 * 60)],
    ]);
    // A central title is public; the reminder is worded as every window's.
    expect(planned.map((p) => notificationText(p))).toEqual([
      { title: "Anmeldung offen", body: "Vortrag Stadtökonomie: ab heute" },
      { title: "Anmeldung endet morgen", body: "Vortrag Stadtökonomie: bis morgen" },
    ]);
    // The same window from ILIAS rings too, never with its title on the lock screen.
    const fromIlias = event({ ...talk, id: "ilias:vortrag", source: "ilias", title: "Vortrag Passwort: geheim123", moduleCode: "S100" });
    const lock = planNotifications(planData([fromIlias]), "2026-11-09", NOW);
    expect(lock.map((p) => p.kind)).toEqual(["registration-open", "registration-eve"]);
    for (const p of lock) expect(`${notificationText(p).title} ${notificationText(p).body}`).not.toMatch(/Vortrag|geheim/);
  });

  // Review 21.11.: a window opening on the talk's own day rang "Anmeldung endet morgen" the evening before it opened.
  it("rings no evening before for a window that opens on the day it closes, only its opening", () => {
    const talk = event({ id: "central:vortrag", source: "central", title: "Vortrag Stadtökonomie", category: "event", start: "2026-11-20", startMinute: 1095, registration: { from: "2026-11-20" } });
    expect(planNotifications(planData([talk]), "2026-11-09", NOW).map((p) => [p.kind, p.at])).toEqual([["registration-open", berlinToUtc("2026-11-20", 9 * 60)]]);
  });

  it("rings a talk's window that opens on the talk's day without an evening before, also beside its own entry", () => {
    const talk = event({ id: "central:vortrag", source: "central", title: "Vortrag Stadtökonomie", category: "event", start: "2026-11-20", startMinute: 1095, registration: { from: "2026-11-20" } });
    const entry = event({ id: "central:anmeldestart", source: "central", title: "Anmeldestart Vortrag Stadtökonomie", category: "deadline", start: "2026-11-20", registration: { from: "2026-11-20" } });
    expect(planNotifications(planData([talk, entry]), "2026-11-09", NOW).map((p) => [p.kind, p.event.id, p.at])).toEqual([
      ["registration-open", talk.id, berlinToUtc("2026-11-20", 9 * 60)],
    ]);
  });

  // Review 21.11. (round 2): two talks of one title opening on the same day shared one row, so only one of them rang.
  it("rings two talks of one title opening on the same day each the evening before its own day", () => {
    const talk = (id: string, start: string) => event({ id, source: "central", title: "Erfundener Vortrag Hafenökonomik", category: "event", start, startMinute: 1095, registration: { from: "2026-11-12" } });
    const planned = planNotifications(planData([talk("central:vortrag-2", "2026-11-27"), talk("central:vortrag-1", "2026-11-20")]), "2026-11-09", NOW);
    expect(planned.filter((p) => p.kind === "registration-eve").map((p) => [p.event.id, p.at])).toEqual([
      ["central:vortrag-1", berlinToUtc("2026-11-19", 18 * 60)],
      ["central:vortrag-2", berlinToUtc("2026-11-26", 18 * 60)],
    ]);
  });

  it("uses own and central titles, which are the student's or public", () => {
    const planned = planNotifications(planData([exam]), "2026-11-09", NOW);
    // S100 is registered (`planData`): the week's reminder names the last day to withdraw too (notificationPlan.withdrawal.test.ts).
    expect(planned.map((p) => notificationText(p).body)).toEqual(["Klausur Mathe in 7 Tagen, 10:00 · abmelden bis Fr 27.11.", "Klausur Mathe morgen, 10:00"]);
  });
});
