import {
  bundledCatalog,
  publishedCalendar,
  type ProgrammeCatalog,
  type StudyProfile,
  type Timetable,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { planOf } from "../../planModel";
import type { Own } from "../model/useOwn";
import { session, TODAY } from "../world/fixtures";
import { heuteRoad, ownRoad } from "./ownRoad";

const catalog: ProgrammeCatalog = bundledCatalog();
const SEMESTER = 3;
const profile: StudyProfile = { programme: catalog.id, studyStart: "WS 2025/26", track: "open", leaveSemesters: [] };
const codesOf = (track: string) =>
  (
    planOf({ catalog, profile }, track as StudyProfile["track"])?.find((one) => one.n === SEMESTER)?.blocks ?? []
  ).flatMap((block) => block.code ?? []);
/** A module of this semester that hangs on the Variante. */
const sure = new Set(codesOf("open"));
const code = catalog.tracks.flatMap((track) => codesOf(track.id)).find((one) => !sure.has(one)) ?? "";
const published: Timetable = {
  series: [
    {
      ...{ id: "beispiel", kind: "lecture", title: "Beispielkunde", source: "central", semester: "WS 2026/27" },
      moduleCode: code,
    } as Timetable["series"][number],
  ],
  sessions: [session("beispiel", "2026-11-09", "08:15", "09:45")],
};
const measures = { calendar: publishedCalendar(), today: TODAY, minute: 600, column: 68, hour: 38, pixel: 1 / 3 };
const lies = (unsaid: boolean) => {
  const own: Own = {
    ...{ semester: SEMESTER, first: SEMESTER, track: "open", catalog, profile },
    modules: [],
    open: true,
    unsaid,
  };
  const road = ownRoad(own, { published, calendar: measures.calendar }, measures, null);
  return road.weeks.find((week) => week.index === 0)?.boxes.filter((box) => box.of.includes("beispiel")).length;
};

describe("the road of a semester that hangs on a Variante", () => {
  it("shows what only some of them have until the student says something, and then no more than Heute will", () => {
    expect(code).not.toBe("");
    expect(lies(true)).toBe(1);
    expect(lies(false)).toBe(0);
  });

  it("keeps the places until the end where Heute has nothing for them yet, with no date that is made up", () => {
    const nothing = { series: [], sessions: [] };
    const due = { date: TODAY, kind: "deadline" as const, minute: 720 };
    const now = (flags: (typeof due)[]) =>
      heuteRoad({ modules: [] }, { study: { catalog }, timetable: nothing, flags }, measures).weeks;
    expect(
      now([])
        .find((week) => week.index === 0)
        ?.boxes.map((box) => box.look),
    ).toContain("empty");
    expect(now([]).flatMap((week) => week.flags)).toEqual([]);
    expect(now([due]).flatMap((week) => week.flags)).toHaveLength(1);
  });
});
