import { describe, expect, it } from "vitest";
import almaFeed from "../../fixtures/ics/alma-timetable.ics?raw";
import iliasFeed from "../../fixtures/ics/ilias-calendar.ics?raw";
import { expandCalendar, MAX_INSTANCES } from "./expand";
import { contentLines, unescapeText } from "./lexer";
import { parseIcs } from "./parse";
import { calendar, NEW_YORK } from "./testing";

const BERLIN = ["UID:x", "DTSTART;TZID=Europe/Berlin:20261019T100000", "DTEND;TZID=Europe/Berlin:20261019T120000"];
function expand(events: readonly (readonly string[])[], until = "2027-03-31", extra: readonly string[] = []) {
  const parsed = parseIcs(calendar(events, extra));
  if (parsed.kind !== "calendar") throw new Error("no calendar");
  return expandCalendar(parsed, { until });
}

describe("ICS lexer and parser", () => {
  it("unfolds lines, preserves bare LF inside CRLF descriptions, unescapes text and detects non-calendars", () => {
    const lines = contentLines(iliasFeed);
    expect(lines.filter((l) => l.name === "ORT" || l.name === "TUTORIN")).toEqual([]);
    expect(lines.find((l) => l.name === "DESCRIPTION" && l.value.includes("\n"))?.value).toBe(
      "Beispielbeschreibung\\, kurz\nOrt: Beispielraum 1\nTutorin: Beispielperson",
    );
    expect(unescapeText("a\\,b\\;c\\\\nd\\Ne")).toBe("a,b;c\\nd\ne");

    expect(parseIcs("<html><body>Anmelden</body></html>")).toEqual({ kind: "not-calendar" });
    expect(
      parseIcs("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\nDTSTART:20261019T100000\r\nEND:VEVENT\r\n"),
    ).toMatchObject({ kind: "calendar", complete: false });
    const withAlarm = parseIcs(
      calendar([
        [
          "DTSTART:20261019T100000",
          "BEGIN:VALARM",
          "SUMMARY:Alarm",
          "END:VALARM",
          "SUMMARY:Echt",
          "UID:a",
          "DURATION:PT1H",
        ],
      ]),
    );
    expect(
      withAlarm.kind === "calendar" && [withAlarm.events[0]?.summary, withAlarm.warnings.map((w) => w.detail)],
    ).toEqual(["Echt", ["DURATION"]]);
  });
});

describe("expandCalendar", () => {
  it("keeps Berlin DST wall time, converts VTIMEZONE zones (including Alma/ILIAS feeds) and warns on unknown zones", () => {
    expect(expand([[...BERLIN, "RRULE:FREQ=WEEKLY;COUNT=3"]]).occurrences.map((o) => [o.date, o.startMinute])).toEqual([
      ["2026-10-19", 600],
      ["2026-10-26", 600],
      ["2026-11-02", 600],
    ]);
    const ny = [
      "UID:x",
      "DTSTART;TZID=America/New_York:20261019T100000",
      "DTEND;TZID=America/New_York:20261019T110000",
      "RRULE:FREQ=WEEKLY;COUNT=3",
    ];
    expect(expand([ny], undefined, [NEW_YORK]).occurrences.map((o) => [o.date, o.startMinute])).toEqual([
      ["2026-10-19", 960],
      ["2026-10-26", 900],
      ["2026-11-02", 960],
    ]);

    for (const feed of [almaFeed, iliasFeed]) {
      const occ = (text: string) => {
        const p = parseIcs(text);
        if (p.kind !== "calendar") throw new Error("no calendar");
        return expandCalendar(p, { until: "2027-09-30" }).occurrences.map((o) => [o.date, o.startMinute, o.endMinute]);
      };
      expect(occ(feed.split("Europe/Berlin").join("Test/Berlin"))).toEqual(occ(feed));
    }
    expect(expand([["UID:x", "DTSTART;TZID=Europe/London:20261019T100000"]]).warnings).toEqual([
      { code: "unknown-timezone", uid: "x", detail: "Europe/London" },
    ]);
  });

  it("handles EXDATE, RECURRENCE-ID overrides/cancellations, instance cap and unsupported rules", () => {
    const ex = expand([
      [...BERLIN, "RRULE:FREQ=WEEKLY;COUNT=4", "EXDATE;TZID=Europe/Berlin:20261026T100000", "EXDATE:20261102T090000Z"],
    ]);
    expect(ex.occurrences.map((o) => o.date)).toEqual(["2026-10-19", "2026-11-09"]);
    expect(ex.excluded.map((e) => e.date)).toEqual(["2026-10-26", "2026-11-02"]);

    const ov = expand([
      [...BERLIN, "SUMMARY:X100", "LOCATION:HS 1", "RRULE:FREQ=WEEKLY;COUNT=3"],
      [
        "UID:x",
        "RECURRENCE-ID;TZID=Europe/Berlin:20261026T100000",
        "DTSTART;TZID=Europe/Berlin:20261026T140000",
        "LOCATION:HS 9",
      ],
      [
        "UID:x",
        "RECURRENCE-ID;TZID=Europe/Berlin:20261102T100000",
        "DTSTART;TZID=Europe/Berlin:20261102T100000",
        "STATUS:CANCELLED",
      ],
    ]);
    expect(ov.occurrences.map((o) => [o.date, o.startMinute, o.event.location, o.cancelled])).toEqual([
      ["2026-10-19", 600, "HS 1", false],
      ["2026-10-26", 840, "HS 9", false],
      ["2026-11-02", 600, "", true],
    ]);

    expect(expand([[...BERLIN, "RRULE:FREQ=WEEKLY"]], "2080-12-31").occurrences).toHaveLength(MAX_INSTANCES);
    const bad = expand([[...BERLIN, "RRULE:FREQ=MONTHLY;COUNT=3"]]);
    expect([bad.occurrences.map((o) => o.date), bad.warnings]).toEqual([
      ["2026-10-19"],
      [{ code: "unsupported-rule", uid: "x", detail: "FREQ=MONTHLY" }],
    ]);
  });
});
