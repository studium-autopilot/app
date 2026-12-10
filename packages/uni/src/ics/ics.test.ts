import { describe, expect, it } from "vitest";
import almaFeed from "../../fixtures/ics/alma-timetable.ics?raw";
import iliasFeed from "../../fixtures/ics/ilias-calendar.ics?raw";
import { expandCalendar, MAX_INSTANCES } from "./expand";
import { contentLines, firstTextItem, unescapeText } from "./lexer";
import { parseIcs } from "./parse";
import { calendar, NEW_YORK } from "./testing";

describe("content lines", () => {
  it("unfolds, drops trailing spaces and reads quoted parameters", () => {
    const lines = contentLines(
      "\uFEFFsummary;LANGUAGE=de:Einführung in die \r\n Beispiel\r\n\tökonomik  \r\nLOCATION;ALTREP=\"https://x.example/a;b:c\",\"cid:2\":Raum 1\r\n",
    );
    expect(lines).toEqual([
      { name: "SUMMARY", params: { LANGUAGE: "de" }, value: "Einführung in die Beispielökonomik" },
      { name: "LOCATION", params: { ALTREP: "https://x.example/a;b:c" }, value: "Raum 1" },
    ]);
  });

  it("keeps a bare LF inside a CRLF file as part of the value, as ILIAS writes descriptions", () => {
    const lines = contentLines(iliasFeed);
    expect(lines.filter((l) => l.name === "ORT" || l.name === "TUTORIN")).toEqual([]);
    expect(lines.find((l) => l.name === "DESCRIPTION" && l.value.includes("\n"))?.value).toBe("Beispielbeschreibung\\, kurz\nOrt: Beispielraum 1\nTutorin: Beispielperson");
    // Without the rule, "SUMMARY: …" at the start of a description line would replace the event's title.
    const parsed = parseIcs(calendar([["UID:1", "SUMMARY:Echt", "DESCRIPTION:Hinweis\nSUMMARY: falsch", "DTSTART:20261019T100000"]]));
    expect(parsed.kind === "calendar" ? parsed.events[0]?.summary : "").toBe("Echt");
  });

  it("reads LF-only files line by line", () => {
    expect(contentLines("BEGIN:VCALENDAR\nSUMMARY:a\n b\nEND:VCALENDAR\n").map((l) => [l.name, l.value])).toEqual([
      ["BEGIN", "VCALENDAR"],
      ["SUMMARY", "ab"],
      ["END", "VCALENDAR"],
    ]);
  });

  it("resolves escapes in one pass and reads the first list item", () => {
    expect(unescapeText("a\\,b\\;c\\\\nd\\Ne")).toBe("a,b;c\\nd\ne");
    expect(firstTextItem("Vorlesung\\, Teil 2,Pflicht")).toBe("Vorlesung, Teil 2");
  });

  it("skips lines without a value instead of failing", () => {
    expect(contentLines("NONSENSE\r\nX;BROKEN\r\nSUMMARY:ok").map((l) => l.name)).toEqual(["SUMMARY"]);
  });
});

describe("parseIcs", () => {
  it("reads events case-insensitively and with trailing spaces", () => {
    const text = "begin:vcalendar\r\nBEGIN:VEVENT \r\nuid:1\r\ndtstart;tzid=Europe/Berlin:20261019t100000\r\nsummary:X100 Vorlesung\r\nEND:VEVENT  \r\nend:vcalendar";
    const parsed = parseIcs(text);
    if (parsed.kind !== "calendar") throw new Error("no calendar");
    expect(parsed.complete).toBe(true);
    expect(parsed.events).toMatchObject([{ uid: "1", summary: "X100 Vorlesung", start: { date: "2026-10-19", minute: 600, zone: { kind: "tzid", tzid: "Europe/Berlin" } } }]);
  });

  it("knows an HTML page is no calendar, and a cut-off file is incomplete", () => {
    expect(parseIcs("<html><body>Anmelden</body></html>")).toEqual({ kind: "not-calendar" });
    expect(parseIcs("")).toEqual({ kind: "not-calendar" });
    const cut = parseIcs("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\nDTSTART:20261019T100000\r\nEND:VEVENT\r\n");
    expect(cut).toMatchObject({ kind: "calendar", complete: false, events: [{ uid: "1" }] });
  });

  it("skips nested alarms and reports values it can't read, naming the event even when its UID comes later", () => {
    const parsed = parseIcs(calendar([["DTSTART:2026-10-19", "BEGIN:VALARM", "TRIGGER:-PT15M", "SUMMARY:Alarm", "END:VALARM", "SUMMARY:Echt", "UID:a"]]));
    if (parsed.kind !== "calendar") throw new Error("no calendar");
    expect(parsed.events[0]?.summary).toBe("Echt");
    expect(parsed.warnings).toEqual([{ code: "invalid-value", uid: "a", detail: "DTSTART" }]);
  });

  it("reports the date properties it doesn't read", () => {
    const parsed = parseIcs(calendar([
      ["UID:a", "DTSTART:20261019T100000", "DURATION:PT1H", "RDATE:20261021T100000"],
      ["UID:a", "RECURRENCE-ID;RANGE=THISANDFUTURE:20261019T100000", "DTSTART:20261019T120000"],
    ]));
    if (parsed.kind !== "calendar") throw new Error("no calendar");
    expect(parsed.warnings.map((w) => w.detail)).toEqual(["DURATION", "RDATE", "RANGE"]);
    expect(parsed.warnings.every((w) => w.code === "unsupported-property" && w.uid === "a")).toBe(true);
  });
});

type Row = [date: string, start: number | null, end: number | null];

function expand(events: readonly (readonly string[])[], until = "2027-03-31", extra: readonly string[] = []) {
  const parsed = parseIcs(calendar(events, extra));
  if (parsed.kind !== "calendar") throw new Error("no calendar");
  return expandCalendar(parsed, { until });
}
const rows = (events: readonly (readonly string[])[], until?: string, extra?: readonly string[]): Row[] =>
  expand(events, until, extra).occurrences.map((o) => [o.date, o.startMinute, o.endMinute]);

const BERLIN = ["UID:x", "DTSTART;TZID=Europe/Berlin:20261019T100000", "DTEND;TZID=Europe/Berlin:20261019T120000"];

describe("expandCalendar", () => {
  it.each<[string, string[], Row[], string?]>([
    ["keeps Berlin wall time across the switch to winter time", [...BERLIN, "RRULE:FREQ=WEEKLY;COUNT=3"], [["2026-10-19", 600, 720], ["2026-10-26", 600, 720], ["2026-11-02", 600, 720]]],
    ["moves a UTC rule by an hour at the switch", ["UID:x", "DTSTART:20261019T080000Z", "DTEND:20261019T100000Z", "RRULE:FREQ=WEEKLY;COUNT=3"], [["2026-10-19", 600, 720], ["2026-10-26", 540, 660], ["2026-11-02", 540, 660]]],
    ["reads Alma's form: local UNTIL, INTERVAL=1 and BYDAY of DTSTART's weekday", [...BERLIN, "RRULE:FREQ=WEEKLY;UNTIL=20261102T120000;INTERVAL=1;BYDAY=MO"], [["2026-10-19", 600, 720], ["2026-10-26", 600, 720], ["2026-11-02", 600, 720]]],
    ["stops an open weekly rule at the horizon", [...BERLIN, "RRULE:FREQ=WEEKLY"], [["2026-10-19", 600, 720], ["2026-10-26", 600, 720], ["2026-11-02", 600, 720], ["2026-11-09", 600, 720]], "2026-11-09"],
    ["compares a UTC UNTIL as an instant", [...BERLIN, "RRULE:FREQ=WEEKLY;UNTIL=20261102T000000Z"], [["2026-10-19", 600, 720], ["2026-10-26", 600, 720]]],
    ["includes the day of a DATE UNTIL", [...BERLIN, "RRULE:FREQ=WEEKLY;UNTIL=20261102"], [["2026-10-19", 600, 720], ["2026-10-26", 600, 720], ["2026-11-02", 600, 720]]],
    ["runs every other week", [...BERLIN, "RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=3;WKST=SU"], [["2026-10-19", 600, 720], ["2026-11-02", 600, 720], ["2026-11-16", 600, 720]]],
    ["reads lower-case rule parts with spaces", [...BERLIN, "RRULE:freq=weekly ; count=2 "], [["2026-10-19", 600, 720], ["2026-10-26", 600, 720]]],
    ["reads quoted and slash-prefixed zone names", ["UID:x", "DTSTART;TZID=\"/Europe/Berlin\":20261019T100000"], [["2026-10-19", 600, 600]]],
    ["places a floating time in Berlin", ["UID:x", "DTSTART:20261019T100000", "DTEND:20261019T113000"], [["2026-10-19", 600, 690]]],
    ["converts the UTC zone name", ["UID:x", "DTSTART;TZID=UTC:20261019T100000"], [["2026-10-19", 720, 720]]],
    ["spans the days of an all-day event", ["UID:x", "DTSTART;VALUE=DATE:20261224", "DTEND;VALUE=DATE:20261227"], [["2026-12-24", null, null]]],
  ])("%s", (_, lines, expected, until) => {
    expect(rows([lines], until)).toEqual(expected);
  });

  it("converts another zone through its VTIMEZONE, with both switches", () => {
    const lines = ["UID:x", "DTSTART;TZID=America/New_York:20261019T100000", "DTEND;TZID=America/New_York:20261019T110000", "RRULE:FREQ=WEEKLY;COUNT=3"];
    // New York switches on 01.11., Berlin on 25.10.: 16:00, then 15:00 for one week, then 16:00 again.
    expect(rows([lines], undefined, [NEW_YORK])).toEqual([["2026-10-19", 960, 1020], ["2026-10-26", 900, 960], ["2026-11-02", 960, 1020]]);
  });

  it.each([["Alma", almaFeed], ["ILIAS", iliasFeed]])("places %s's own Berlin VTIMEZONE like core/time", (_, feed) => {
    // Renamed, the zone is no longer known by name, so the file's definition (RDATE history, YEARLY rules with UNTIL) places it.
    const occurrences = (text: string) => {
      const parsed = parseIcs(text);
      if (parsed.kind !== "calendar") throw new Error("no calendar");
      return expandCalendar(parsed, { until: "2027-09-30" }).occurrences.map((o) => [o.date, o.startMinute, o.endMinute]);
    };
    const own = occurrences(feed.split("Europe/Berlin").join("Test/Berlin"));
    expect(own.length).toBeGreaterThan(10);
    expect(own).toEqual(occurrences(feed));
  });

  it("warns instead of guessing a zone it can't place", () => {
    const result = expand([["UID:x", "DTSTART;TZID=Europe/London:20261019T100000"]]);
    expect(result.occurrences).toEqual([]);
    expect(result.warnings).toEqual([{ code: "unknown-timezone", uid: "x", detail: "Europe/London" }]);
  });

  it("removes EXDATEs, from several lines and lists, and reports them", () => {
    const result = expand([[...BERLIN, "RRULE:FREQ=WEEKLY;COUNT=5", "EXDATE;TZID=Europe/Berlin:20261026T100000", "EXDATE:20261102T090000Z,20261109T090000Z"]]);
    expect(result.occurrences.map((o) => o.date)).toEqual(["2026-10-19", "2026-11-16"]);
    expect(result.excluded.map((e) => [e.date, e.startMinute])).toEqual([["2026-10-26", 600], ["2026-11-02", 600], ["2026-11-09", 600]]);
  });

  it("applies RECURRENCE-ID overrides, also cancelling ones", () => {
    const result = expand([
      [...BERLIN, "SUMMARY:X100 Vorlesung", "LOCATION:HS 1", "RRULE:FREQ=WEEKLY;COUNT=3"],
      ["UID:x", "RECURRENCE-ID;TZID=Europe/Berlin:20261026T100000", "DTSTART;TZID=Europe/Berlin:20261026T140000", "DTEND;TZID=Europe/Berlin:20261026T160000", "LOCATION:HS 9"],
      ["UID:x", "RECURRENCE-ID;TZID=Europe/Berlin:20261102T100000", "DTSTART;TZID=Europe/Berlin:20261102T100000", "STATUS:CANCELLED"],
    ]);
    expect(result.occurrences.map((o) => [o.date, o.startMinute, o.event.location, o.origin, o.cancelled])).toEqual([
      ["2026-10-19", 600, "HS 1", "rule", false],
      ["2026-10-26", 840, "HS 9", "override", false],
      ["2026-11-02", 600, "", "override", true],
    ]);
  });

  it("gives every instance of a recurring all-day event the event's own length", () => {
    const result = expand([["UID:x", "DTSTART;VALUE=DATE:20261224", "DTEND;VALUE=DATE:20261226", "RRULE:FREQ=WEEKLY;COUNT=2"]]);
    expect(result.occurrences.map((o) => [o.date, o.endDate])).toEqual([["2026-12-24", "2026-12-25"], ["2026-12-31", "2027-01-01"]]);
  });

  it("stops a rule at its instance limit and says so", () => {
    const result = expand([[...BERLIN, "RRULE:FREQ=WEEKLY"]], "2080-12-31");
    expect(result.occurrences).toHaveLength(MAX_INSTANCES);
    expect(result.warnings).toEqual([{ code: "unsupported-rule", uid: "x", detail: "instances" }]);
  });

  it("reads a floating UNTIL in DTSTART's zone", () => {
    const utc = ["UID:x", "DTSTART:20261019T080000Z", "DTEND:20261019T100000Z", "RRULE:FREQ=WEEKLY;UNTIL=20261102T080000"];
    expect(rows([utc]).map(([date]) => date)).toEqual(["2026-10-19", "2026-10-26", "2026-11-02"]);
  });

  it("warns about an EXDATE or RECURRENCE-ID in a zone it can't place", () => {
    const result = expand([
      [...BERLIN, "RRULE:FREQ=WEEKLY;COUNT=2", "EXDATE;TZID=Europe/London:20261026T090000"],
      ["UID:x", "RECURRENCE-ID;TZID=Mars/Olympus:20261019T100000", "DTSTART;TZID=Europe/Berlin:20261019T140000"],
    ]);
    expect(result.warnings).toEqual([
      { code: "unknown-timezone", uid: "x", detail: "Europe/London" },
      { code: "unknown-timezone", uid: "x", detail: "Mars/Olympus" },
    ]);
  });

  it("reads a zone rule's UNTIL with its time of day, and a malformed one as an unknown zone", () => {
    const zone = (until: string) => ["BEGIN:VTIMEZONE", "TZID:Test/Zone",
      "BEGIN:STANDARD", "DTSTART:19701025T030000", `RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU;UNTIL=${until}`, "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "END:STANDARD",
      "BEGIN:DAYLIGHT", "DTSTART:19700329T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "END:DAYLIGHT",
      "END:VTIMEZONE"];
    const event = ["UID:x", "DTSTART;TZID=Test/Zone:20261026T100000"];
    // The rule's last onset is 25.10.2026, 03:00 local, 01:00 UTC: from then on +01:00, so 10:00 there is 10:00 in Berlin.
    expect(rows([event], undefined, zone("20261025T010000Z"))).toEqual([["2026-10-26", 600, 600]]);
    expect(expand([event], undefined, zone("2026XX25")).warnings).toEqual([{ code: "unknown-timezone", uid: "x", detail: "Test/Zone" }]);
  });

  it("cancels every occurrence of a cancelled event", () => {
    expect(expand([[...BERLIN, "RRULE:FREQ=WEEKLY;COUNT=2", "STATUS:CANCELLED"]]).occurrences.map((o) => o.cancelled)).toEqual([true, true]);
  });

  it.each([
    ["RRULE:FREQ=MONTHLY;COUNT=3", "FREQ=MONTHLY"],
    ["RRULE:FREQ=DAILY;COUNT=3", "FREQ=DAILY"],
    ["RRULE:FREQ=WEEKLY;BYSETPOS=1;BYDAY=MO", "BYSETPOS"],
    ["RRULE:FREQ=WEEKLY;BYMONTH=10", "BYMONTH"],
    ["RRULE:FREQ=WEEKLY;BYDAY=MO,WE", "BYDAY"],
    ["RRULE:FREQ=WEEKLY;BYDAY=TU", "BYDAY"],
    ["RRULE:FREQ=WEEKLY;BYDAY=1MO", "BYDAY"],
  ])("reports %s as unsupported and keeps DTSTART", (rule, part) => {
    const result = expand([[...BERLIN, rule]]);
    expect(result.occurrences.map((o) => o.date)).toEqual(["2026-10-19"]);
    expect(result.warnings).toEqual([{ code: "unsupported-rule", uid: "x", detail: part }]);
  });
});
