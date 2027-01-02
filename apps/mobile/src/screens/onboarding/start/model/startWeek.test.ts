import {
  bundledCatalog,
  publishedCalendar,
  type Session,
  type StudyProfile,
  type Timetable,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { session, TODAY } from "../world/fixtures";
import { planOf } from "../../planModel";
import { asPlanned, openWeek, startWeek } from "./startWeek";

const catalog = bundledCatalog();
const profile: StudyProfile = { programme: catalog.id, studyStart: "WS 2026/27", track: "open", leaveSemesters: [] };
/** A lecture of the first semester's first module in the plan, as the university publishes it. */
const code = planOf({ catalog, profile }, "open")?.[0]?.blocks.find((block) => block.code !== null)?.code ?? "";
const published = (sessions: readonly Session[]): Timetable => ({
  series: [
    {
      ...{ id: "beispiel", kind: "lecture", title: "Beispielkunde", source: "central", semester: "WS 2026/27" },
      moduleCode: code,
    } as Timetable["series"][number],
  ],
  sessions: [...sessions],
});
const source = (timetable: Timetable) => ({
  ...{ published: timetable, catalog, calendar: publishedCalendar(), today: TODAY },
});

describe("a semester before its answer is stored", () => {
  const plain = session("beispiel", "2026-11-09", "08:15", "09:45");
  const moved = session("beispiel", "2026-11-16", "08:15", "09:45", {
    ...{ status: "changed", room: "HS 9", usual: { startMinute: 495, endMinute: 585, room: "HS 21" } },
  } as Partial<Session>);

  it("shows the lectures as they are planned every week: what is off this time is news for later", () => {
    const week = asPlanned(published([plain, moved]));
    expect(week.sessions.map((one) => one.status)).toEqual(["normal", "normal"]);
    expect(week.sessions[1]).toMatchObject({ room: "HS 21", startMinute: 495 });
    expect(week.sessions[1]).not.toHaveProperty("usual");
  });

  it("has the lectures of the student's semester, and leaves out what nobody with this profile has", () => {
    expect(startWeek(source(published([plain])), profile).sessions).toHaveLength(1);
    const other = {
      ...published([plain]),
      series: published([plain]).series.map((one) => ({ ...one, moduleCode: "X-0" })),
    };
    expect(startWeek(source(other as Timetable), profile).sessions).toEqual([]);
  });

  it("calls a possibility only what some of the Varianten have", () => {
    const { timetable, maybe } = openWeek(source(published([plain])), profile);
    for (const id of maybe) expect(timetable.series.some((one) => one.id === id)).toBe(true);
    expect(maybe.size).toBeLessThanOrEqual(timetable.series.length);
  });
});
