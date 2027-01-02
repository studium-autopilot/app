import { describe, expect, it } from "vitest";
import { berlinToUtc, iliasDeadlineEvents } from "@studium-autopilot/core";
import { dateChanges } from "./dateChanges";
import { planNotifications, type Reminded } from "./notificationPlan";
import { dateChangesText, eventLabel, notificationText } from "./notificationText";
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
const exam = event({
  id: "own:exam",
  source: "own",
  title: "Klausur Mathe",
  category: "exam",
  start: "2026-11-30",
  startMinute: 600,
  moduleCode: "S100",
});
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
    const central = event({
      id: "central:anmeldung-s100",
      source: "central",
      title: "Anmeldung Seminar S100",
      category: "deadline",
      start: "2026-11-16",
      end: "2026-11-27",
      place: "Alma",
      moduleCode: "S100",
      registration: { kind: "course", from: "2026-11-16", until: "2026-11-27" },
    });
    expect(planNotifications({ ...planData([central]), courseWindows: [seminar] }, "2026-11-09", NOW)).toHaveLength(3);
    expect(
      planNotifications({ ...planData([central]), courseWindows: [seminar], eventStates: tick }, "2026-11-09", NOW),
    ).toEqual([]);
  });

  it("keeps the 64 nearest and nothing in the past", () => {
    const many = Array.from({ length: 50 }, (_, i) =>
      event({
        id: `own:${i}`,
        source: "own",
        title: `Frist ${i}`,
        category: "deadline",
        start: `2026-12-${String((i % 28) + 1).padStart(2, "0")}`,
        startMinute: 600,
      }),
    );
    const planned = planNotifications(planData(many), "2026-11-09", NOW);
    expect(planned).toHaveLength(64);
    expect(planned.every((p, i) => p.at > NOW && (i === 0 || (planned[i - 1]?.at ?? 0) <= p.at))).toBe(true);
  });

  it("never puts an ILIAS title on the lock screen (deadlines, feedback, windows, or moved dates)", () => {
    const [eve, day] = planNotifications(planData([ilias]), "2026-11-09", NOW);
    if (!eve || !day) throw new Error("not planned");
    expect(notificationText(eve)).toEqual({ title: "Frist morgen", body: "Abgabe 4 in S100 morgen, 12:00" });
    expect(notificationText(day).body).toBe("Abgabe 4 in S100 heute, 12:00");
    expect(JSON.stringify([notificationText(eve), notificationText(day)])).not.toMatch(/geheim|Übungsblatt/);

    const [submission, feedback] = iliasDeadlineEvents(
      [
        {
          ref: "9001",
          kind: "submission",
          title: "Übungsblatt 4",
          date: "2026-11-10",
          minute: 720,
          url: "https://ovidius.uni-tuebingen.de/goto.php/exc/9001",
          cancelled: false,
        },
        {
          ref: "9001",
          kind: "feedback",
          title: "Übungsblatt 4",
          date: "2026-11-11",
          minute: 720,
          url: "https://ovidius.uni-tuebingen.de/goto.php/exc/9001",
          cancelled: false,
        },
      ],
      { moduleCodeOf: () => "S100" },
    );
    if (!submission || !feedback) throw new Error("no deadlines");
    expect([eventLabel(submission), eventLabel(feedback)]).toEqual(["Abgabe 4 in S100", "Feedback in S100"]);

    const fromIlias = event({
      id: "ilias:vortrag",
      source: "ilias",
      title: "Vortrag Passwort: geheim123",
      category: "event",
      start: "2026-11-20",
      startMinute: 1095,
      moduleCode: "S100",
      registration: { from: "2026-11-12" },
    });
    for (const p of planNotifications(planData([fromIlias]), "2026-11-09", NOW)) {
      expect(`${notificationText(p).title} ${notificationText(p).body}`).not.toMatch(/Vortrag|geheim/);
    }

    const sub = (d: string): Reminded => ({
      kind: "deadline",
      event: { ...ilias, id: `ilias:exc/9001/submission/abc/${d}`, start: d },
      from: d,
      until: d,
      minute: 720,
    });
    const base = dateChanges(null, [sub("2026-11-30")], "2026-11-22").marks;
    const moved = dateChanges(base, [sub("2026-11-23")], "2026-11-22").changes;
    expect(dateChangesText(moved, "2026-11-22")).toEqual({
      title: "Abgabe verschoben",
      body: "Abgabe 4 in S100: jetzt morgen, 12:00",
    });
    expect(JSON.stringify(dateChangesText(moved, "2026-11-22"))).not.toMatch(/geheim|Übungsblatt/);
  });

  it("names a central enrollment date by its module code, never by the course's title", () => {
    const window = event({
      id: "central:belegfrist",
      source: "central",
      title: "Belegfrist S100 Beispielseminar zur Datenanalyse",
      category: "deadline",
      start: "2026-11-16",
      end: "2026-11-27",
      endMinute: 1439,
      moduleCode: "S100",
      registration: { kind: "course", from: "2026-11-16", until: "2026-11-27", untilMinute: 1439 },
      enrollsIn: { semester: "WS 2026/27", title: "Beispielseminar zur Datenanalyse" },
    });
    const planned = planNotifications(planData([window]), "2026-11-09", NOW);
    expect(planned.map((p) => notificationText(p).body)).toEqual([
      "Belegfrist in S100: ab heute",
      "Belegfrist in S100: bis morgen, 23:59",
      "Belegfrist in S100: bis heute, 23:59",
    ]);
  });

  it("uses own and central titles, which are the student's or public", () => {
    const planned = planNotifications(planData([exam]), "2026-11-09", NOW);
    expect(planned.map((p) => notificationText(p).body)).toEqual([
      "Klausur Mathe in 7 Tagen, 10:00 · abmelden bis Fr 27.11.",
      "Klausur Mathe morgen, 10:00",
    ]);
  });
});
