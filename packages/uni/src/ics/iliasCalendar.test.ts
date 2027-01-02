import { describe, expect, it } from "vitest";
import { iliasDateEvents, iliasDeadlineEvents } from "@studium-autopilot/core";
import iliasFeed from "../../fixtures/ics/ilias-calendar.ics?raw";
import { iliasCalendar } from "./iliasCalendar";
import { calendar } from "./testing";

const GOTO = "https://ovidius.uni-tuebingen.de/goto.php";
const event = (uid: string, start: string, summary: string, url: string, zone = "TZID=Europe/Berlin") => [
  "DTSTAMP:20261018T080000Z",
  `UID:${uid}_pr02@https://ovidius.uni-tuebingen.de`,
  `DTSTART;${zone}:${start}`,
  `DTEND;${zone}:${start}`,
  `SUMMARY:${summary}`,
  `URL;VALUE=URI:${url}`,
];

describe("iliasCalendar", () => {
  it("reads deadlines (submission, feedback, unknown kind, midnight, cancelled), windows, entries and strips passwords", () => {
    const feed = calendar([
      event("501", "20261103T235500", "Übungsblatt 3 (Abgabetermin)", `${GOTO}/exc/9001`),
      event("502", "20261110T120000", "Übungsblatt 3 (Feedback geben bis)", `${GOTO}/exc/9001`),
      event("503", "20261104T000000", "Essay S100 – Passwort: Fuchs77 (Abgabetermin)", `${GOTO}/exc/9002`),
      event("506", "20261113T120000", "Blatt 5 (Abgabe bis)", `${GOTO}/exc/9005`),
      [...event("509", "20261127T120000", "Blatt 8 (Abgabetermin)", `${GOTO}/exc/9008`), "STATUS:CANCELLED"],
      event("603", "20261015T120000", "Tutorium 1 (Beginn der Anmeldung)", `${GOTO}/grp/7301`),
      event("604", "20261020T120000", "Zwischentest (Beginn)", `${GOTO}/tst/7401`),
    ]);
    const result = iliasCalendar(feed, { until: "2027-03-31" });
    if (result.kind !== "calendar") throw new Error("no calendar");
    expect(result.deadlines.map((d) => [d.ref, d.kind, d.date, d.minute, d.cancelled])).toEqual([
      ["9001", "submission", "2026-11-03", 1435, false],
      ["9002", "submission", "2026-11-03", 1440, false],
      ["9001", "feedback", "2026-11-10", 720, false],
      ["9005", "other", "2026-11-13", 720, false],
      ["9008", "submission", "2026-11-27", 720, true],
    ]);
    expect(result.windows).toEqual([
      { ref: "7301", title: "Tutorium 1", from: "2026-10-15", fromMinute: 720, url: `${GOTO}/grp/7301` },
    ]);
    expect(result.entries).toMatchObject([{ type: "tst", ref: "7401", title: "Zwischentest (Beginn)" }]);
    const events = iliasDeadlineEvents(result.deadlines, { moduleCodeOf: (ref) => (ref === "9001" ? "B110" : null) });
    expect(JSON.stringify(events)).not.toContain("Fuchs77");
  });

  it("keeps each entry's full description as the event's info, without a join password", () => {
    const long = "Beispieltext zum Ablauf des Kurses. ".repeat(12).trim();
    const feed = calendar([
      [...event("701", "20261012T101500", "Beispielkurs (Kursbeginn)", `${GOTO}/crs/7501`), `DESCRIPTION:${long}`],
      [
        ...event("702", "20261015T120000", "Tutorium 1 (Beginn der Anmeldung)", `${GOTO}/grp/7301`),
        "DESCRIPTION:Mo 10 Uhr",
      ],
      [
        ...event("703", "20261020T120000", "Tutorium 1 (Ende der Anmeldung)", `${GOTO}/grp/7301`),
        "DESCRIPTION:Mo 10 Uhr",
      ],
      [...event("704", "20261103T235500", "Blatt 3 (Abgabetermin)", `${GOTO}/exc/9001`), "DESCRIPTION:Als PDF"],
      [...event("705", "20261012T120000", "Kurs B", `${GOTO}/crs/7502`), "DESCRIPTION:Raum 3\\nPasswort: Fuchs77"],
      event("706", "20261013T120000", "Kurs C", `${GOTO}/crs/7503`),
    ]);
    const result = iliasCalendar(feed, { until: "2027-03-31" });
    if (result.kind !== "calendar") throw new Error("no calendar");
    const events = [...iliasDateEvents(result.windows, result.entries), ...iliasDeadlineEvents(result.deadlines)];
    expect(Object.fromEntries(events.map((e) => [e.title, e.info]))).toEqual({
      "Beispielkurs (Kursbeginn)": long,
      "Tutorium 1": "Mo 10 Uhr",
      "Blatt 3": "Als PDF",
      "Kurs B": "Raum 3",
      "Kurs C": undefined,
    });
    expect(JSON.stringify(result)).not.toContain("Fuchs77");
  });

  it("reads the ILIAS fixture feed without dropping entries and detects dead/cut-off feeds", () => {
    const real = iliasCalendar(iliasFeed, { until: "2027-03-31" });
    if (real.kind !== "calendar") throw new Error(real.kind);
    expect(real.counts).toEqual({ deadlines: 0, unknownKind: 0, allDay: 0, cancelled: 0, windows: 2, entries: 3 });
    expect(real.windows.find((w) => w.ref === "9013")).toEqual({
      ref: "9013",
      title: "Beispielgruppe 13",
      until: "2026-10-26",
      untilMinute: 0,
      description: "Beispielbeschreibung, kurz\nOrt: Beispielraum 1\nTutorin: Beispielperson",
      url: `${GOTO}/grp/9013`,
    });
    expect(real.entries.filter((e) => e.type === "sess")).toMatchObject([
      { title: "Beispielsitzung 4, Teil 1", date: "2026-10-12", startMinute: 615, endMinute: 705 },
    ]);
    expect(iliasCalendar("", { until: "2027-03-31" })).toEqual({ kind: "not-calendar" });
    expect(iliasCalendar(iliasFeed.replace("END:VCALENDAR", ""), { until: "2027-03-31" })).toMatchObject({
      kind: "calendar",
      complete: false,
    });
  });
});
