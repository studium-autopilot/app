/**
 * A registration window open on one day only, with its own end: "nur morgen" the evening before and "nur heute" on its day,
 * while it is open (`oneDayMinute` in notificationPlan.ts).
 */
import { describe, expect, it } from "vitest";
import { berlinToUtc } from "@studium-autopilot/core";
import { planNotifications } from "./notificationPlan";
import { notificationText } from "./notificationText";
import { NOW, event, planData } from "./testing/planData";

describe("notification plan: one-day registration windows", () => {
  // Review 21.11. (round 2): skipping every one-day window took the only notice of one with its own end. Round 3 (F3-1): that
  // evening it said "Anmeldung endet morgen" of a window not open yet.
  it("rings a one-day window with its own end the evening before, saying it is open tomorrow only, with or without hours", () => {
    const trip = event({ id: "central:exkursion", source: "central", title: "Anmeldung Erfundene Exkursion", category: "deadline", start: "2026-11-26", registration: { kind: "course", from: "2026-11-26", until: "2026-11-26" } });
    const planned = planNotifications(planData([trip]), "2026-11-09", NOW);
    expect(planned.map((p) => [p.kind, p.at])).toEqual([
      ["registration-one-day-eve", berlinToUtc("2026-11-25", 18 * 60)],
      ["registration-one-day", berlinToUtc("2026-11-26", 9 * 60)],
    ]);
    expect(planned.map(notificationText)).toEqual([
      { title: "Anmeldung nur morgen", body: "Anmeldung Erfundene Exkursion: nur morgen" },
      { title: "Anmeldung nur heute", body: "Anmeldung Erfundene Exkursion: nur heute" },
    ]);
    const hours = { ...trip, registration: { kind: "course" as const, from: "2026-11-26", fromMinute: 600, until: "2026-11-26", untilMinute: 960 } };
    const timed = planNotifications(planData([hours]), "2026-11-09", NOW);
    expect(timed.map((p) => [p.kind, p.at, p.minute])).toEqual([
      ["registration-one-day-eve", berlinToUtc("2026-11-25", 18 * 60), 960],
      ["registration-one-day", berlinToUtc("2026-11-26", 10 * 60), 960],
    ]);
    expect(timed.map(notificationText)).toEqual([
      { title: "Anmeldung nur morgen", body: "Anmeldung Erfundene Exkursion: nur morgen, bis 16:00" },
      { title: "Anmeldung nur heute", body: "Anmeldung Erfundene Exkursion: nur heute, bis 16:00" },
    ]);
  });

  // Review 22.11. (N1-4): a window open 10:00-16:00 on one day rang "Anmeldung endet heute" at 08:00, before it opened.
  it("rings no \"endet heute\" on the morning of a one-day window, also of a talk's window ending with its one-day entry", () => {
    const trip = event({ id: "central:exkursion", source: "central", title: "Anmeldung Erfundene Exkursion", category: "deadline", start: "2026-11-26", registration: { kind: "course", from: "2026-11-26", fromMinute: 600, until: "2026-11-26", untilMinute: 960 } });
    const talk = event({ id: "central:vortrag", source: "central", title: "Erfundener Vortrag Exkursion", category: "event", start: "2026-12-03", startMinute: 1095, registration: { from: "2026-11-26" } });
    const entry = { ...trip, id: "central:anmeldefrist", title: "Anmeldefrist Erfundener Vortrag Exkursion" };
    for (const events of [[trip], [talk, entry]]) {
      const planned = planNotifications(planData(events), "2026-11-09", NOW);
      expect(planned.map((p) => [p.kind, p.at])).toEqual([
        ["registration-one-day-eve", berlinToUtc("2026-11-25", 18 * 60)],
        ["registration-one-day", berlinToUtc("2026-11-26", 10 * 60)],
      ]);
      expect(planned.some((p) => /endet/.test(notificationText(p).title))).toBe(false);
    }
    // A window over several days still rings on its last morning.
    const longer = { ...trip, registration: { ...trip.registration, from: "2026-11-24" } };
    expect(planNotifications(planData([longer]), "2026-11-09", NOW).map((p) => p.kind)).toEqual(["registration-open", "registration-eve", "registration-day"]);
  });

  // Review 22.11. (N2-1): planned after 18:00 the evening before (the entry came late, the app stayed closed), a one-day window
  // kept only 09:00 "Anmeldung offen | …: Anmeldung ab heute", which named no end and read as if it stayed open.
  it("names a one-day window's end on its day too, when the plan is made after the evening before", () => {
    const trip = event({ id: "central:exkursion", source: "central", title: "Anmeldung Erfundene Exkursion", category: "deadline", start: "2026-11-26", registration: { kind: "course", from: "2026-11-26", fromMinute: 600, until: "2026-11-26", untilMinute: 960 } });
    const talk = event({ id: "central:vortrag", source: "central", title: "Erfundener Vortrag Exkursion", category: "event", start: "2026-12-03", startMinute: 1095, registration: { from: "2026-11-26" } });
    const entry = { ...trip, id: "central:anmeldefrist", title: "Anmeldefrist Erfundener Vortrag Exkursion" };
    for (const [events, label] of [[[trip], trip.title], [[talk, entry], talk.title]] as const) {
      for (const [today, minute] of [["2026-11-25", 19 * 60], ["2026-11-26", 7 * 60]] as const) {
        const planned = planNotifications(planData([...events]), today, berlinToUtc(today, minute));
        expect(planned.map((p) => [p.kind, p.at, notificationText(p)])).toEqual([
          ["registration-one-day", berlinToUtc("2026-11-26", 10 * 60), { title: "Anmeldung nur heute", body: `${label}: nur heute, bis 16:00` }],
        ]);
      }
    }
  });

  const window = (fromMinute?: number, untilMinute?: number) =>
    event({ id: "central:fuehrung", source: "central", title: "Anmeldung Erfundene Führung", category: "deadline", start: "2026-11-26",
      registration: { kind: "course", from: "2026-11-26", until: "2026-11-26", ...(fromMinute !== undefined ? { fromMinute } : {}), ...(untilMinute !== undefined ? { untilMinute } : {}) } });
  const onTheDay = (fromMinute?: number, untilMinute?: number) =>
    planNotifications(planData([window(fromMinute, untilMinute)]), "2026-11-09", NOW).filter((p) => p.kind === "registration-one-day").map((p) => p.at);
  const at = (minute: number) => [berlinToUtc("2026-11-26", minute)];

  it("rings a one-day window on its day while it is open: 09:00, or 08:00 when it closes by 09:00, either at its later opening", () => {
    expect(onTheDay(7 * 60, 16 * 60)).toEqual(at(9 * 60));
    expect(onTheDay(undefined, 16 * 60)).toEqual(at(9 * 60));
    expect(onTheDay(13 * 60, 16 * 60)).toEqual(at(13 * 60));
    expect(onTheDay(8 * 60 + 15, 8 * 60 + 45)).toEqual(at(8 * 60 + 15));
    expect(onTheDay(8 * 60, 9 * 60)).toEqual(at(8 * 60));
  });

  // Review 22.11. (N3-1): a one-day window with no opening hour that closed between 08:01 and 09:00 rang nothing on its day, so
  // a plan made after 18:00 the evening before named its end nowhere.
  it("rings a one-day window closing by 09:00 at 08:00 on its day, also when planned after the evening before", () => {
    expect(onTheDay(undefined, 8 * 60 + 30)).toEqual(at(8 * 60));
    expect(onTheDay(undefined, 9 * 60)).toEqual(at(8 * 60));
    const late = planNotifications(planData([window(undefined, 8 * 60 + 30)]), "2026-11-25", berlinToUtc("2026-11-25", 19 * 60));
    expect(late.map((p) => [p.kind, p.at, notificationText(p)])).toEqual([
      ["registration-one-day", berlinToUtc("2026-11-26", 8 * 60), { title: "Anmeldung nur heute", body: "Anmeldung Erfundene Führung: nur heute, bis 08:30" }],
    ]);
    // Alma's window of a course drops a 00:00 opening.
    const seminar = event({ id: "central:enrollment/frueh", source: "central", title: "Beispielseminar zur Datenanalyse", category: "deadline", start: "2026-11-26",
      place: "Alma", moduleCode: "S100", registration: { kind: "course", from: "2026-11-26", until: "2026-11-26", untilMinute: 8 * 60 + 30 }, course: { semester: "WS 2026/27", kind: "seminar" } });
    const alma = planNotifications({ ...planData([]), courseWindows: [seminar] }, "2026-11-25", berlinToUtc("2026-11-25", 19 * 60));
    expect(alma.map((p) => [p.at, notificationText(p).body])).toEqual([[berlinToUtc("2026-11-26", 8 * 60), "S100 Seminar: nur heute, bis 08:30"]]);
  });

  // Review 22.11. (N3-2): hours that contradict themselves ("ab 18:00 · bis 16:00") or enclose nothing rang at or after the close.
  it("rings a one-day window whose hours close at or before its opening only the evening before", () => {
    for (const [fromMinute, untilMinute] of [[18 * 60, 16 * 60], [9 * 60, 9 * 60], [8 * 60 + 30, 8 * 60 + 30], [12 * 60, 8 * 60 + 30]]) {
      expect(onTheDay(fromMinute, untilMinute)).toEqual([]);
      expect(planNotifications(planData([window(fromMinute, untilMinute)]), "2026-11-09", NOW).map((p) => p.kind)).toEqual(["registration-one-day-eve"]);
    }
  });

  // Review 22.11. (N3-3): "ab 00:00 · bis 08:00" rang at midnight and "ab 02:30 · bis 08:00" at 02:30; every other reminder rings
  // at 08:00, 09:00 or 18:00.
  it("rings a one-day window on its day never before 08:00 and never once it has closed", () => {
    expect(onTheDay(0, 8 * 60 + 30)).toEqual(at(8 * 60));
    expect(onTheDay(7 * 60, 8 * 60 + 30)).toEqual(at(8 * 60));
    expect(onTheDay(0, 8 * 60)).toEqual([]);
    expect(onTheDay(2 * 60 + 30, 8 * 60)).toEqual([]);
    expect(onTheDay(7 * 60, 8 * 60)).toEqual([]);
    const minutes = [undefined, 0, 150, 420, 479, 480, 481, 510, 539, 540, 541, 600, 960, 1080, 1439, 1440];
    for (const fromMinute of minutes) {
      for (const untilMinute of minutes) {
        const rings = onTheDay(fromMinute, untilMinute);
        expect(rings).toHaveLength(Math.max(8 * 60, fromMinute ?? 0) < (untilMinute ?? 24 * 60) ? 1 : 0);
        for (const ring of rings) {
          expect(ring).toBeGreaterThanOrEqual(berlinToUtc("2026-11-26", Math.max(8 * 60, fromMinute ?? 0)));
          expect(ring).toBeLessThan(berlinToUtc("2026-11-26", untilMinute ?? 24 * 60));
        }
      }
    }
  });

  it("keeps a course's one-day window on the lock screen to its module code and kind", () => {
    const seminar = event({ id: "central:enrollment/eintag", source: "central", title: "Beispielseminar zur Datenanalyse", category: "deadline", start: "2026-11-26",
      place: "Alma", moduleCode: "S100", registration: { kind: "course", from: "2026-11-26", fromMinute: 600, until: "2026-11-26", untilMinute: 960 }, course: { semester: "WS 2026/27", kind: "seminar" } });
    const planned = planNotifications({ ...planData([]), courseWindows: [seminar] }, "2026-11-09", NOW);
    expect(planned.map(notificationText)).toEqual([
      { title: "Anmeldung nur morgen", body: "S100 Seminar: nur morgen, bis 16:00" },
      { title: "Anmeldung nur heute", body: "S100 Seminar: nur heute, bis 16:00" },
    ]);
  });

  it("says a talk's own one-day window is open tomorrow only, the evening before its day, and today only on it", () => {
    const talk = event({ id: "central:vortrag", source: "central", title: "Vortrag Stadtökonomie", category: "event", start: "2026-11-27", startMinute: 1095, registration: { from: "2026-11-27", until: "2026-11-27" } });
    const planned = planNotifications(planData([talk]), "2026-11-09", NOW);
    expect(planned.map((p) => [p.kind, p.at])).toEqual([
      ["registration-one-day-eve", berlinToUtc("2026-11-26", 18 * 60)],
      ["registration-one-day", berlinToUtc("2026-11-27", 9 * 60)],
    ]);
    expect(planned.map((p) => notificationText(p).title)).toEqual(["Anmeldung nur morgen", "Anmeldung nur heute"]);
  });
});
