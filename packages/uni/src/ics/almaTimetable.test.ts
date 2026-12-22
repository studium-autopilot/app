import { describe, expect, it } from "vitest";
import { bundledCatalog, mergeTimetables, type Session } from "@studium-autopilot/core";
import almaFeed from "../../fixtures/ics/alma-timetable.ics?raw";
import { almaCourseLink, almaTimetable } from "./almaTimetable";
import { calendar } from "./testing";

const weekly = (
  uid: string,
  summary: string,
  start: string,
  end: string,
  count: number,
  room?: string,
  extra: string[] = [],
) => [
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
const rows = (sessions: readonly Session[]) =>
  sessions.map((s) => [s.date, s.startMinute, s.endMinute, s.room ?? "", s.status]);

describe("almaTimetable", () => {
  it("reads the Alma feed: series, notes, weekly rules, EXDATE cancellations and course links", () => {
    const result = almaTimetable(almaFeed, { until: "2027-03-31" });
    if (result.kind !== "timetable") throw new Error(result.kind);
    const { series, sessions } = result.timetable;
    expect(series.map((s) => [s.moduleCode, s.kind, s.note ?? null])).toEqual([
      ["X110", "other", null],
      ["X120", "lecture", null],
      ["X120", "lecture", "Übungsteil zur Vorlesung (dazu kommen noch 2 SWS Tutorien)"],
      ["X130", "lecture", null],
    ]);
    expect(
      series.every((s) =>
        s.sourceUrl?.startsWith(
          "https://alma.uni-tuebingen.de/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=",
        ),
      ),
    ).toBe(true);
    expect(sessions).toHaveLength(52);
    expect(sessions.filter((s) => s.status === "cancelled")).toHaveLength(6);
    expect(result.warnings).toEqual([]);
  });

  it("names a course's module by the student's catalog first, then by `moduleCodeOf`, then by the first distinctive code", () => {
    const events = [
      weekly("oc", "OC1 Organische Chemie (Raum C102)", "20261020T101500", "20261020T114500", 2, "Hörsaal N6"),
      weekly("bwl", "B110 Einführung in die BWL", "20261021T101500", "20261021T114500", 2),
      weekly("ac", "Anorganische Chemie II", "20261022T101500", "20261022T114500", 2),
      weekly("acRoom", "Anorganische Chemie II (Raum H101)", "20261023T101500", "20261023T114500", 2),
    ];
    const moduleCodeOf = (title: string) => (title.startsWith("Anorganische") ? "AC2" : null);
    const result = almaTimetable(calendar(events), {
      until: "2027-03-31",
      catalog: bundledCatalog("bsc-chemie-po2025"),
      moduleCodeOf,
    });
    if (result.kind !== "timetable") throw new Error(result.kind);
    expect(result.timetable.series.map((s) => [s.title, s.moduleCode])).toEqual([
      ["OC1 Organische Chemie (Raum C102)", "OC1"],
      ["B110 Einführung in die BWL", "B110"],
      ["Anorganische Chemie II", "AC2"],
      ["Anorganische Chemie II (Raum H101)", "AC2"],
    ]);
    // Without the catalog (the demo, the canary) a title's distinctive code still names its module.
    expect(read([events[1] ?? []]).timetable.series[0]?.moduleCode).toBe("B110");
  });

  it("allows only Alma course detail URLs and rejects non-calendar input", () => {
    expect(
      almaCourseLink(
        "https://alma.uni-tuebingen.de:443/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=100001&periodId=999&x=1",
      ),
    ).toBe(
      "https://alma.uni-tuebingen.de/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=100001&periodId=999",
    );
    for (const url of [
      "https://alma.example.org/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=1",
      "http://alma.uni-tuebingen.de/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=1",
    ]) {
      expect(almaCourseLink(url)).toBeNull();
    }
    expect(almaTimetable("<html>Bitte anmelden</html>", { until: "2027-03-31" })).toEqual({ kind: "not-calendar" });
  });

  it("detects changed rooms, moved/cancelled EXDATEs, extra dates, online sessions and merges c.t. times", () => {
    const moved = read([
      weekly("k", "X450 Beispiel Vorlesung", "20261019T100000", "20261019T120000", 3, "Raum 5", [
        "EXDATE;TZID=Europe/Berlin:20261026T100000",
      ]),
      single("m", "X450 Beispiel Vorlesung", "20261026T140000", "20261026T160000", "Raum 7"),
      single("e", "X450 Beispiel Vorlesung", "20261023T140000", "20261023T160000", "Raum 5"),
    ]);
    expect(rows(moved.timetable.sessions)).toEqual([
      ["2026-10-19", 600, 720, "Raum 5", "normal"],
      ["2026-10-23", 840, 960, "Raum 5", "extra"],
      ["2026-10-26", 840, 960, "Raum 7", "changed"],
      ["2026-11-02", 600, 720, "Raum 5", "normal"],
    ]);

    const cancelled = read([
      weekly("p", "X460 Beispiel Vorlesung", "20261019T100000", "20261019T120000", 2, "HS 1", [
        "EXDATE;TZID=Europe/Berlin:20261026T100000",
      ]),
    ]);
    expect(cancelled.timetable.sessions[1]).toMatchObject({
      date: "2026-10-26",
      status: "cancelled",
      cancelledBy: "source",
    });

    const online = read([
      single("t", "S110 Lab", "20261023T141500", "20261023T154500", "online per Zoom"),
      ["UID:u", "SUMMARY:Exkursion", "DTSTART;VALUE=DATE:20261024"],
    ]);
    expect([online.allDaySkipped, online.timetable.sessions[0]?.online]).toEqual([1, true]);

    const { timetable } = read([
      weekly("1", "X100 Beispiel Vorlesung", "20261019T100000", "20261019T120000", 1, "HS 9"),
    ]);
    const central = {
      series: [
        {
          id: "central:x",
          source: "central" as const,
          moduleCode: "X100",
          kind: "lecture" as const,
          title: "Beispiel",
          semester: "WS 2026/27",
        },
      ],
      sessions: [
        {
          seriesId: "central:x",
          date: "2026-10-19",
          startMinute: 615,
          endMinute: 705,
          room: "HS 1",
          online: false,
          status: "normal" as const,
        },
      ],
    };
    expect(rows(mergeTimetables({ alma: timetable, central }).sessions)).toEqual([
      ["2026-10-19", 615, 705, "Hörsaal 9", "normal"],
    ]);
  });
});
