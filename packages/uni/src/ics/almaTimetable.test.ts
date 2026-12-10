import { describe, expect, it } from "vitest";
import { mergeTimetables, type Session } from "@studium-autopilot/core";
import almaFeed from "../../fixtures/ics/alma-timetable.ics?raw";
import { almaCourseLink, almaTimetable } from "./almaTimetable";
import { calendar } from "./testing";

const weekly = (uid: string, summary: string, start: string, end: string, count: number, room?: string, extra: string[] = []) => [
  `UID:${uid}`,
  `SUMMARY:${summary}`,
  `DTSTART;TZID=Europe/Berlin:${start}`,
  `DTEND;TZID=Europe/Berlin:${end}`,
  `RRULE:FREQ=WEEKLY;COUNT=${count}`,
  ...(room ? [`LOCATION:${room}`] : []),
  ...extra,
];
const single = (uid: string, summary: string, start: string, end: string, room?: string, extra: string[] = []) => [
  `UID:${uid}`,
  `SUMMARY:${summary}`,
  `DTSTART;TZID=Europe/Berlin:${start}`,
  `DTEND;TZID=Europe/Berlin:${end}`,
  ...(room ? [`LOCATION:${room}`] : []),
  ...extra,
];

function read(events: string[][], until = "2027-03-31") {
  const result = almaTimetable(calendar(events), { until });
  if (result.kind !== "timetable") throw new Error("no timetable");
  return result;
}
const rows = (sessions: readonly Session[]) => sessions.map((s) => [s.date, s.startMinute, s.endMinute, s.room ?? "", s.status]);

describe("almaTimetable", () => {
  it("reads Alma's real feed: weekly rules until UNTIL, EXDATE lists as cancellations, the kind from CATEGORIES", () => {
    const result = almaTimetable(almaFeed, { until: "2027-03-31" });
    if (result.kind !== "timetable") throw new Error(result.kind);
    const { series, sessions } = result.timetable;
    expect(Object.fromEntries(series.map((s) => [s.moduleCode, s.kind]))).toEqual({
      X110: "other",
      X120: "lecture",
      X130: "lecture",
      X140: "lecture",
      X150: "lecture",
      X160: "lecture",
    });
    expect(series.every((s) => s.sourceUrl?.startsWith("https://alma.uni-tuebingen.de/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId="))).toBe(true);
    // Alma's DESCRIPTION becomes a note only when it says more than the course type; X120's exercise part, which Alma lists
    // as a second "Vorlesung" event of the same title, is a series of its own with its note.
    expect(series.filter((s) => s.note).map((s) => [s.moduleCode, s.note])).toEqual([["X120", "Übungsteil zur Vorlesung (dazu kommen noch 2 SWS Tutorien)"]]);
    expect(series.filter((s) => s.moduleCode === "X120").map((s) => s.kind)).toEqual(["lecture", "lecture"]);
    expect(sessions).toHaveLength(122);
    expect(sessions.filter((s) => s.status === "cancelled").map((s) => s.date)).toHaveLength(15);
    expect(sessions.filter((s) => s.status === "changed" || s.status === "extra")).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it("keeps only Alma's course page as a series' link, rebuilt from its ids", () => {
    const page = "https://alma.uni-tuebingen.de/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=100001&periodId=999";
    expect(almaCourseLink("https://alma.uni-tuebingen.de:443/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=100001&periodId=999&x=1")).toBe(page);
    for (const url of [
      "https://alma.example.org/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=100001",
      "http://alma.uni-tuebingen.de/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=100001",
      "https://alma.uni-tuebingen.de/alma/pages/startFlow.xhtml?_flowId=otherView-flow&unitId=100001",
      "https://alma.uni-tuebingen.de/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=1%27",
      "",
    ]) {
      expect(almaCourseLink(url), url).toBeNull();
    }
    const { timetable } = read([weekly("u1", "X100 Vorlesung", "20261019T101500", "20261019T114500", 2, undefined, ["URL:https://alma.example.org/x"])]);
    expect(timetable.series[0]?.sourceUrl).toBeUndefined();
  });

  it("takes the kind from CATEGORIES, and from the title when the category names none", () => {
    const { timetable } = read([
      weekly("1", "X400 Beispiel", "20261019T100000", "20261019T120000", 1, "", ["CATEGORIES:Tutorium"]),
      weekly("2", "X401 Beispiel Übung", "20261020T100000", "20261020T120000", 1, "", ["CATEGORIES:Einführungskurs"]),
      weekly("3", "X402 Beispiel", "20261021T100000", "20261021T120000", 1, "", ["CATEGORIES:Vorlesung/Übung"]),
    ]);
    expect(timetable.series.map((s) => s.kind)).toEqual(["tutorial", "exercise", "lecture"]);
  });

  it("keeps Alma's description as the course's note when it says more than the course type", () => {
    const { timetable } = read([
      weekly("1", "X400 Beispiel", "20261019T100000", "20261019T120000", 1, "", ["CATEGORIES:Vorlesung", "DESCRIPTION:Vorlesung"]),
      weekly("2", "X401 Beispiel", "20261020T100000", "20261020T120000", 1, "", ["CATEGORIES:Übung", "DESCRIPTION:Übungsteil zur Vorlesung (dazu 2 SWS Tutorien)"]),
    ]);
    expect(timetable.series.map((s) => s.note)).toEqual([undefined, "Übungsteil zur Vorlesung (dazu 2 SWS Tutorien)"]);
  });

  it("keeps a part of a course that Alma describes on its own as a series of its own, so its note isn't lost", () => {
    // As on the real feed (09.11.2026): one course, two weekly events with the same title and type, the second the exercise part.
    const lecture = weekly("1", "X400 Beispiel", "20261019T100000", "20261019T120000", 2, "", ["CATEGORIES:Vorlesung", "DESCRIPTION:Vorlesung"]);
    const part = weekly("2", "X400 Beispiel", "20261019T140000", "20261019T160000", 2, "", ["CATEGORIES:Vorlesung", "DESCRIPTION:Übungsteil zur Vorlesung (dazu kommen noch 2 SWS Tutorien)"]);
    const { timetable } = read([lecture, part]);
    expect(timetable.series.map((s) => [s.kind, s.title, s.note])).toEqual([
      ["lecture", "X400 Beispiel", undefined],
      ["lecture", "X400 Beispiel", "Übungsteil zur Vorlesung (dazu kommen noch 2 SWS Tutorien)"],
    ]);
    const [main, extra] = timetable.series;
    expect(timetable.sessions.map((s) => [s.seriesId === main?.id ? "lecture" : s.seriesId === extra?.id ? "part" : "?", s.startMinute])).toEqual([
      ["lecture", 600], ["part", 840], ["lecture", 600], ["part", 840],
    ]);
    // The course's id stays what it was before the part was told apart (hidden series, group choices).
    expect(main?.id).toBe(read([lecture]).timetable.series[0]?.id);
  });

  it("makes one series per course and a session per date", () => {
    const { timetable } = read([
      weekly("1", "B110 Einführung in die BWL Vorlesung", "20261019T100000", "20261019T120000", 3, "Neue Aula HS 9"),
      weekly("2", "B110 Einführung in die BWL Vorlesung", "20261021T100000", "20261021T120000", 1, "Neue Aula HS 9"),
      weekly("3", "B130 Internes Rechnungswesen Übung", "20261020T140000", "20261020T160000", 3, "Hörsaal 9"),
    ]);
    expect(timetable.series).toEqual([
      { id: expect.stringMatching(/^alma:[0-9a-f]{8}$/), source: "alma", moduleCode: "B110", kind: "lecture", title: "B110 Einführung in die BWL Vorlesung", semester: "WS 2026/27" },
      { id: expect.stringMatching(/^alma:/), source: "alma", moduleCode: "B130", kind: "exercise", title: "B130 Internes Rechnungswesen Übung", semester: "WS 2026/27" },
    ]);
    expect(timetable.sessions.filter((s) => s.seriesId === timetable.series[0]?.id).map((s) => s.date)).toEqual([
      "2026-10-19",
      "2026-10-21",
      "2026-10-26",
      "2026-11-02",
    ]);
  });

  it("marks a single instance in another room as changed, with the usual slot", () => {
    const { timetable } = read([
      weekly("j", "X410 Beispiel Vorlesung", "20261019T100000", "20261019T120000", 5, "Hörsaal 1"),
      [...single("j", "X410 Beispiel Vorlesung", "20261102T100000", "20261102T120000", "Hörsaal 21"), "RECURRENCE-ID;TZID=Europe/Berlin:20261102T100000"],
    ]);
    const changed = timetable.sessions.filter((s) => s.status !== "normal");
    expect(changed).toEqual([
      expect.objectContaining({ date: "2026-11-02", room: "Hörsaal 21", status: "changed", usual: { startMinute: 600, endMinute: 720, room: "Hörsaal 1" } }),
    ]);
    expect(timetable.sessions).toHaveLength(5);
  });

  it("an EXDATE plus a single event that day is a moved session, not a cancellation", () => {
    const { timetable } = read([
      weekly("k", "X450 Beispiel Vorlesung", "20261019T100000", "20261019T120000", 5, "Raum 5", ["EXDATE;TZID=Europe/Berlin:20261102T100000"]),
      single("m", "X450 Beispiel Vorlesung", "20261102T140000", "20261102T160000", "Raum 7"),
    ]);
    expect(rows(timetable.sessions).filter((r) => r[0] === "2026-11-02")).toEqual([["2026-11-02", 840, 960, "Raum 7", "changed"]]);
  });

  it("an EXDATE without replacement is a cancelled session at the usual slot", () => {
    const { timetable } = read([
      [...single("n", "X470 Beispiel Vorlesung", "20261019T100000", "20261019T120000", "Raum 5"), "RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=5", "EXDATE;TZID=Europe/Berlin:20261116T100000"],
    ]);
    expect(rows(timetable.sessions)).toEqual([
      ["2026-10-19", 600, 720, "Raum 5", "normal"],
      ["2026-11-02", 600, 720, "Raum 5", "normal"],
      ["2026-11-16", 600, 720, "Raum 5", "cancelled"],
      ["2026-11-30", 600, 720, "Raum 5", "normal"],
      ["2026-12-14", 600, 720, "Raum 5", "normal"],
    ]);
    expect(timetable.sessions[2]?.cancelledBy).toBe("source");
  });

  it("keeps cancelled instances and wholly cancelled events as cancellations", () => {
    const { timetable } = read([
      weekly("p", "X460 Beispiel Vorlesung", "20261019T100000", "20261019T120000", 4),
      [...single("p", "X460 Beispiel Vorlesung", "20261019T100000", "20261019T120000"), "RECURRENCE-ID;TZID=Europe/Berlin:20261019T100000", "STATUS:CANCELLED"],
      [...single("q", "X461 Beispiel Seminar", "20261020T100000", "20261020T120000"), "STATUS:CANCELLED"],
    ]);
    expect(timetable.sessions.filter((s) => s.status === "cancelled").map((s) => [s.date, s.cancelledBy])).toEqual([
      ["2026-10-19", "source"],
      ["2026-10-20", "source"],
    ]);
  });

  it("an additional date beside a weekly rule is extra", () => {
    const { timetable } = read([
      weekly("r", "X480 Beispiel Übung", "20261019T100000", "20261019T120000", 2, "Raum 1"),
      single("s", "X480 Beispiel Übung", "20261023T140000", "20261023T160000", "Raum 1"),
    ]);
    expect(rows(timetable.sessions).map((r) => r[4])).toEqual(["normal", "extra", "normal"]);
  });

  it("detects online rooms, skips all-day entries and splits semesters", () => {
    const result = read([
      single("t", "S110 Data Science Lab", "20261023T141500", "20261023T154500", "online per Zoom"),
      ["UID:u", "SUMMARY:Exkursion", "DTSTART;VALUE=DATE:20261024"],
      single("v", "S110 Data Science Lab", "20270416T141500", "20270416T154500", "online per Zoom"),
    ], "2027-09-30");
    expect(result.allDaySkipped).toBe(1);
    expect(result.timetable.sessions.map((s) => s.online)).toEqual([true, true]);
    expect(result.timetable.series.map((s) => s.semester)).toEqual(["WS 2026/27", "SS 2027"]);
  });

  it("nominal Alma hours take the real c.t. times when merged with the central timetable", () => {
    const { timetable } = read([weekly("1", "X100 Beispiel Vorlesung", "20261019T100000", "20261019T120000", 1, "HS 9")]);
    const central = {
      series: [{ id: "central:x", source: "central" as const, moduleCode: "X100", kind: "lecture" as const, title: "Beispiel", semester: "WS 2026/27" }],
      sessions: [{ seriesId: "central:x", date: "2026-10-19", startMinute: 615, endMinute: 705, room: "HS 1", online: false, status: "normal" as const }],
    };
    expect(rows(mergeTimetables({ alma: timetable, central }).sessions)).toEqual([["2026-10-19", 615, 705, "Hörsaal 9", "normal"]]);
  });

  it("says when the text is no calendar", () => {
    expect(almaTimetable("<html>Bitte anmelden</html>", { until: "2027-03-31" })).toEqual({ kind: "not-calendar" });
  });
});
