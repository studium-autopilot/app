import { describe, expect, it } from "vitest";
import type { StudyEvent } from "../events/types";
import { centralDates } from "./central";

const event = (fields: Partial<StudyEvent>): StudyEvent => ({
  id: "central:x",
  source: "central",
  title: "Klausur",
  category: "exam",
  start: "2026-12-01",
  optional: false,
  estimated: false,
  resit: false,
  interimTest: false,
  cancelled: false,
  ...fields,
});

describe("central dates for the public connector", () => {
  it("lists an exam with its own sitting, a window as a registration row, and no one's state", () => {
    const rows = centralDates(
      [
        event({ id: "central:a", moduleCode: "B110", resit: true }),
        event({ id: "central:b", title: "Anmeldung B110", category: "deadline", registration: { from: "2026-11-10", until: "2026-11-20" } }),
        event({ id: "central:c", category: "exam", start: "2026-07-20", end: "2026-08-01", title: "Prüfungszeit" }),
        event({ id: "central:d", cancelled: true }),
      ],
      "2026-11-16",
    );
    expect(rows.map((row) => [row.id, row.kind, row.exam?.sitting, row.registration?.phase, row.done])).toEqual([
      ["central:c", "event", undefined, undefined, false],
      ["central:b", "registration", undefined, "open", false],
      ["central:a", "exam", "resit", undefined, false],
    ]);
  });

  // Review 21.11.: the public rows gave a talk's window that names only its opening no `closes`, while its `phase` said "closed".
  it("closes a talk's window that names only its opening on the talk's day", () => {
    const talk = event({ id: "central:vortrag", title: "Vortrag Stadtökonomie", category: "event", start: "2027-03-12", startMinute: 1095, registration: { from: "2027-03-01" } });
    const windows = centralDates([talk], "2027-03-15").filter((row) => row.kind === "registration");
    expect(windows.map((row) => row.registration)).toEqual([{ opens: "2027-03-01", closes: "2027-03-12", phase: "closed", registered: false }]);
  });

  // Review N1-6 (22.11.): the app closes a talk's window on its "Anmeldefrist" entry's earlier end (one row in Anmeldungen), while
  // the public rows still closed the talk's on its own day, so an agent could name the later one.
  describe("a talk and its Anmeldefrist entry, as Anmeldungen shows them", () => {
    const talk = event({ id: "central:hafen", title: "Erfundener Vortrag Hafenökonomik", category: "event", start: "2027-03-19", startMinute: 1095, place: "Erfundener Hörsaal 3", registration: { from: "2027-03-01" } });
    const entry = event({ id: "central:hafen-frist", title: "Anmeldefrist Erfundener Vortrag Hafenökonomik", category: "deadline", start: "2027-03-10", place: "Erfundenes Online-Formular", registration: { from: "2027-03-01", until: "2027-03-10", untilMinute: 720 } });
    const windows = (day: string, events = [talk, entry]) => centralDates(events, day).filter((row) => row.kind === "registration");

    it("is one row named by the talk that closes on the entry's end, with its hour and where to register", () => {
      expect(windows("2027-03-05")).toEqual([
        expect.objectContaining({ id: "central:hafen", title: "Erfundener Vortrag Hafenökonomik", date: "2027-03-01", place: "Erfundenes Online-Formular", registration: { opens: "2027-03-01", closes: "2027-03-10", closesAt: 720, phase: "open", registered: false } }),
      ]);
      expect(windows("2027-03-11").map((row) => row.registration?.phase)).toEqual(["closed"]);
    });

    it("keeps an entry for two talks of one opening a row of its own, and each talk closing on its day, as the app does", () => {
      const second = { ...talk, id: "central:hafen-2", title: "Erfundener Vortrag Hafenökonomik: Teil 2", start: "2027-03-26" };
      const first = { ...talk, title: "Erfundener Vortrag Hafenökonomik: Teil 1" };
      expect(windows("2027-03-05", [first, second, entry]).map((row) => [row.id, row.registration?.closes])).toEqual([
        ["central:hafen-frist", "2027-03-10"],
        ["central:hafen", "2027-03-19"],
        ["central:hafen-2", "2027-03-26"],
      ]);
    });

    // Verification of 22.11.2026 (C1-6): the merged row carried the talk's info, which its event row has, never the entry's.
    it("gives the window's row the Anmeldefrist entry's info and link, and the talk's event row its own", () => {
      const rows = centralDates(
        [
          { ...talk, info: "Erfundener Vortrag mit Fragerunde.", sourceUrl: "https://example.invalid/vortrag" },
          { ...entry, info: "Anmeldung per erfundenem Formular.", sourceUrl: "https://example.invalid/formular" },
        ],
        "2027-03-05",
      );
      expect(rows.map(({ kind, info, link }) => [kind, info, link])).toEqual([
        ["registration", "Anmeldung per erfundenem Formular.", "https://example.invalid/formular"],
        ["event", "Erfundener Vortrag mit Fragerunde.", "https://example.invalid/vortrag"],
      ]);
    });

    // 22.11.: the talk was its window's row alone, dated 01.03. with the talk's 18:15, so its day (19.03.), which Termine lists,
    // reached no agent through the public dates.
    it("keeps the talk's own day as an event row with its hours and venue, its window's row without them", () => {
      const rows = centralDates([talk, entry], "2027-03-05").map(({ id, kind, date, start, place }) => [id, kind, date, start, place]);
      expect(rows).toEqual([
        ["central:hafen", "registration", "2027-03-01", undefined, "Erfundenes Online-Formular"],
        ["central:hafen", "event", "2027-03-19", 1095, "Erfundener Hörsaal 3"],
      ]);
    });
  });

  it("keeps the day of a date whose \"Anmeldung bis …\" closes before it, beside that window", () => {
    const fair = event({ id: "central:messe", title: "Erfundene Karrieremesse", category: "event", start: "2027-03-19", startMinute: 930, place: "Erfundene Halle", registration: { until: "2027-03-10" } });
    expect(centralDates([fair], "2027-03-12").map(({ kind, date, start, place }) => [kind, date, start, place])).toEqual([
      ["registration", "2027-03-10", undefined, undefined],
      ["event", "2027-03-19", 930, "Erfundene Halle"],
    ]);
  });
});
