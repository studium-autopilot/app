import { describe, expect, it } from "vitest";
import { iliasDeadlineEvents } from "@studium-autopilot/core";
import iliasFeed from "../../fixtures/ics/ilias-calendar.ics?raw";
import { deadlineKind, iliasCalendar, iliasTarget } from "./iliasCalendar";
import { calendar } from "./testing";

/** Exercise events the way the plugin saw them (no real feed has had one yet): permalink, kind suffix. Titles and passwords invented. */
const event = (uid: string, start: string, summary: string, url: string, zone = "TZID=Europe/Berlin") => [
  "DTSTAMP:20261018T080000Z",
  `UID:${uid}_pr02@https://ovidius.uni-tuebingen.de`,
  `DTSTART;${zone}:${start}`,
  `DTEND;${zone}:${start}`,
  `SUMMARY:${summary}`,
  `URL;VALUE=URI:${url}`,
];
const GOTO = "https://ovidius.uni-tuebingen.de/goto.php";

const FEED = calendar(
  [
    event("501", "20261103T235500", "Übungsblatt 3: Erfundene Kostenrechnung (Abgabetermin)", `${GOTO}/exc/9001`),
    event("502", "20261110T120000", "Übungsblatt 3: Erfundene Kostenrechnung (Feedback geben bis)", `${GOTO}/exc/9001`),
    event("503", "20261104T000000", "Essay S100 Erfunden (Abgabetermin)", `${GOTO}/exc/9002`),
    event("504", "20261106T110000Z", "Hausaufgabe 2 – Passwort: Fuchs77 (Abgabetermin)", `${GOTO}/exc/9003`, "VALUE=DATE-TIME"),
    event("505", "20261106T120000", "Blatt 4 (Abgabetermin)", `${GOTO}/exc/9004`, "TZID=Asia/Tokyo"),
    event("506", "20261113T120000", "Blatt 5 (Abgabe bis)", `${GOTO}/exc/9005`),
    event("507", "20261113T120000", "Blatt 6 (Abgabetermin)", "https://ovidius.uni-tuebingen.de/goto.php?target=exc_9006&client_id=pr02"),
    ["DTSTAMP:20261018T080000Z", "UID:508_pr02@https://ovidius.uni-tuebingen.de", "DTSTART;VALUE=DATE:20261120", "DTEND;VALUE=DATE:20261121",
      "SUMMARY:Blatt 7 (Abgabetermin)", `URL;VALUE=URI:${GOTO}/exc/9007`],
    [...event("509", "20261127T120000", "Blatt 8 (Abgabetermin)", `${GOTO}/exc/9008`), "STATUS:CANCELLED"],
    event("601", "20261012T080000", "B110 Erfundener Kurs (Passwort: Igel42) (Kursbeginn)", `${GOTO}/crs/7201`),
    event("602", "20261019T101500", "Vorlesung 1", `${GOTO}/sess/7101`),
    event("603", "20261015T120000", "Tutorium 1 (Beginn der Anmeldung)", `${GOTO}/grp/7301`),
    event("604", "20261020T120000", "Zwischentest (Beginn)", `${GOTO}/tst/7401`),
  ],
);

describe("iliasCalendar", () => {
  const result = iliasCalendar(FEED, { until: "2027-03-31" });
  if (result.kind !== "calendar") throw new Error("no calendar");

  it("reads submissions and feedback deadlines in Berlin time, ILIAS's midnight as the end of the day before", () => {
    const exact = result.deadlines.filter((d) => d.kind !== "other" && !d.cancelled && d.ref !== "9007");
    expect(exact).toEqual([
      { ref: "9001", kind: "submission", title: "Übungsblatt 3: Erfundene Kostenrechnung", date: "2026-11-03", minute: 1435, url: `${GOTO}/exc/9001`, cancelled: false },
      { ref: "9002", kind: "submission", title: "Essay S100 Erfunden", date: "2026-11-03", minute: 1440, url: `${GOTO}/exc/9002`, cancelled: false },
      { ref: "9003", kind: "submission", title: "Hausaufgabe 2 – Passwort: Fuchs77", date: "2026-11-06", minute: 720, url: `${GOTO}/exc/9003`, cancelled: false },
      { ref: "9001", kind: "feedback", title: "Übungsblatt 3: Erfundene Kostenrechnung", date: "2026-11-10", minute: 720, url: `${GOTO}/exc/9001`, cancelled: false },
    ]);
  });

  it("keeps every other exercise date: an unknown kind as written, an all-day one at the end of its day, a cancelled one marked", () => {
    expect(result.deadlines.filter((d) => ["9005", "9007", "9008"].includes(d.ref)).map((d) => [d.kind, d.title, d.date, d.minute, d.cancelled])).toEqual([
      ["other", "Blatt 5 (Abgabe bis)", "2026-11-13", 720, false],
      ["submission", "Blatt 7", "2026-11-20", 1440, false],
      ["submission", "Blatt 8", "2026-11-27", 720, true],
    ]);
  });

  it("pairs a group's sign-up window and keeps every other entry as written", () => {
    expect(result.windows).toEqual([{ ref: "7301", title: "Tutorium 1", from: "2026-10-15", fromMinute: 720, url: `${GOTO}/grp/7301` }]);
    // Older permalink forms (`target=exc_…`) are not ILIAS 10's: an entry without a link.
    expect(result.entries.map((e) => [e.type, e.ref, e.title, e.date, e.startMinute, e.url])).toEqual([
      ["crs", "7201", "B110 Erfundener Kurs (Passwort: Igel42) (Kursbeginn)", "2026-10-12", 480, `${GOTO}/crs/7201`],
      ["sess", "7101", "Vorlesung 1", "2026-10-19", 615, `${GOTO}/sess/7101`],
      ["tst", "7401", "Zwischentest (Beginn)", "2026-10-20", 720, `${GOTO}/tst/7401`],
      [null, null, "Blatt 6 (Abgabetermin)", "2026-11-13", 720, null],
    ]);
  });

  it("counts what it read; an unknown kind is the sign that ILIAS changed", () => {
    expect(result.counts).toEqual({ deadlines: 7, unknownKind: 1, allDay: 1, cancelled: 1, windows: 1, entries: 4 });
    expect(result.complete).toBe(true);
    expect(result.warnings).toEqual([{ code: "unknown-timezone", uid: "505_pr02@https://ovidius.uni-tuebingen.de", detail: "Asia/Tokyo" }]);
  });

  it("reads the real feed: sign-up windows, sessions, course and group dates, nothing left out", () => {
    const real = iliasCalendar(iliasFeed, { until: "2027-03-31" });
    if (real.kind !== "calendar") throw new Error(real.kind);
    expect(real).toMatchObject({ deadlines: [], complete: true, warnings: [] });
    expect(real.counts).toEqual({ deadlines: 0, unknownKind: 0, allDay: 0, cancelled: 0, windows: 4, entries: 9 });
    // A window whose start lies before the feed's reach has only its end.
    expect(real.windows.find((w) => w.ref === "9013")).toEqual({ ref: "9013", title: "Beispielgruppe 13", until: "2026-10-26", untilMinute: 0, url: `${GOTO}/grp/9013` });
    expect(real.entries.filter((e) => e.type === "sess").map((e) => [e.title, e.date, e.startMinute, e.endMinute])).toEqual([
      ["Beispielsitzung 4, Teil 1", "2026-10-12", 615, 705],
      ["Beispielsitzung 5, Teil 1", "2026-10-12", 855, 945],
      ["Beispielsitzung 11, Teil 1", "2026-10-19", 615, 705],
    ]);
  });

  it("knows a dead link: ILIAS answers it with an empty page", () => {
    expect(iliasCalendar("", { until: "2027-03-31" })).toEqual({ kind: "not-calendar" });
  });

  it("leaves no course password in the events the app stores", () => {
    const events = iliasDeadlineEvents(result.deadlines, { moduleCodeOf: (ref) => (ref === "9001" ? "B110" : null) });
    expect(events.map((e) => [e.title, e.moduleCode])).toEqual([
      ["Übungsblatt 3: Erfundene Kostenrechnung", "B110"],
      ["Essay S100 Erfunden", "S100"],
      ["Hausaufgabe 2", undefined],
      ["Übungsblatt 3: Erfundene Kostenrechnung", "B110"],
      ["Blatt 5 (Abgabe bis)", undefined],
      ["Blatt 7", undefined],
      ["Blatt 8", undefined],
    ]);
    expect(JSON.stringify(events)).not.toMatch(/Fuchs77|Igel42/);
  });

  it("says when the download is cut off or no calendar at all", () => {
    expect(iliasCalendar(FEED.replace("END:VCALENDAR", ""), { until: "2027-03-31" })).toMatchObject({ kind: "calendar", complete: false });
    expect(iliasCalendar("<!DOCTYPE html><title>ILIAS</title>", { until: "2027-03-31" })).toEqual({ kind: "not-calendar" });
  });
});

describe("ILIAS event parts", () => {
  it.each([
    ["Übungsblatt 3 (Abgabetermin)", { kind: "submission", title: "Übungsblatt 3" }],
    ["Sheet 2 (Deadline)", { kind: "submission", title: "Sheet 2" }],
    ["Blatt 4 (Teil A) (Feedback geben bis)", { kind: "feedback", title: "Blatt 4 (Teil A)" }],
    ["Essay (Feedback Deadline)", { kind: "feedback", title: "Essay" }],
    ["Vorlesung 1", null],
    ["Tutorium 1 (Beginn der Anmeldung)", null],
  ])("kind of %s", (summary, kind) => {
    expect(deadlineKind(summary)).toEqual(kind);
  });

  it.each([
    [`${GOTO}/exc/9001`, { type: "exc", ref: "9001" }],
    [`${GOTO}/sess/7101?x=1`, { type: "sess", ref: "7101" }],
    [`${GOTO}/exc/9001abc`, null],
    ["https://ovidius.uni-tuebingen.de/", null],
  ])("target of %s", (url, target) => {
    expect(iliasTarget(url)).toEqual(target);
  });
});
