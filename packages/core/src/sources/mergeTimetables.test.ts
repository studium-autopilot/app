import { describe, expect, it } from "vitest";
import type { CourseSeries, Session } from "../events/types";
import type { Timetable } from "../study/timetable/sessions";
import { mergeTimetables } from "./mergeTimetables";
import { compatibleKinds, sameSlot } from "./sameSlot";

const series = (
  id: string,
  source: CourseSeries["source"],
  kind: CourseSeries["kind"],
  extra: Partial<CourseSeries> = {},
): CourseSeries => ({
  id,
  source,
  moduleCode: "X100",
  kind,
  title: "Beispielökonomik",
  semester: "WS 2026/27",
  ...extra,
});
const session = (
  seriesId: string,
  date: string,
  start: number,
  end: number,
  extra: Partial<Session> = {},
): Session => ({
  seriesId,
  date,
  startMinute: start,
  endMinute: end,
  online: false,
  status: "normal",
  ...extra,
});
const timetable = (s: CourseSeries[], sessions: Session[]): Timetable => ({ series: s, sessions });

describe("mergeTimetables", () => {
  const LECTURE = series("central:vl", "central", "lecture");
  const EXERCISE = series("central:ue", "central", "exercise");
  const central = timetable(
    [LECTURE, EXERCISE],
    [
      session("central:vl", "2026-10-19", 615, 705),
      session("central:ue", "2026-10-19", 735, 825),
      session("central:vl", "2026-10-26", 615, 705),
    ],
  );

  it("matches compatible slots and lets Alma replace central sessions with c.t. times", () => {
    expect(sameSlot({ startMinute: 600, endMinute: 720, ct: true }, { startMinute: 615, endMinute: 705 })).toBe(true);
    expect(sameSlot({ startMinute: 615, endMinute: 705 }, { startMinute: 735, endMinute: 825 })).toBe(false);
    expect([compatibleKinds("exercise", "tutorial"), compatibleKinds("lecture", "exercise")]).toEqual([true, false]);

    const alma = timetable(
      [series("alma:a", "alma", "lecture")],
      [session("alma:a", "2026-10-19", 600, 720, { room: "HS 9" })],
    );
    const merged = mergeTimetables({ alma, central });
    expect(merged.sessions.map((s) => [s.seriesId, s.date])).toEqual([
      ["alma:a", "2026-10-19"],
      ["central:ue", "2026-10-19"],
      ["central:vl", "2026-10-26"],
    ]);
    expect(merged.sessions[0]).toEqual(session("alma:a", "2026-10-19", 615, 705, { room: "Hörsaal 9" }));
  });

  it("propagates source cancellations (not breaks) and unofficial hints without overriding Alma cancellations", () => {
    const src = timetable(
      [LECTURE],
      [
        session("central:vl", "2026-10-19", 615, 705, { status: "cancelled", cancelledBy: "source" }),
        session("central:vl", "2026-10-26", 615, 705, {
          status: "cancelled",
          cancelledBy: "break",
          unofficial: { startMinute: 630 },
        }),
      ],
    );
    const alma = timetable(
      [series("alma:a", "alma", "lecture")],
      [
        session("alma:a", "2026-10-19", 600, 720, { room: "HS 9" }),
        session("alma:a", "2026-10-26", 600, 720, { room: "HS 1" }),
      ],
    );
    expect(mergeTimetables({ alma, central: src }).sessions).toEqual([
      session("alma:a", "2026-10-19", 615, 705, { room: "Hörsaal 9", status: "cancelled", cancelledBy: "source" }),
      session("alma:a", "2026-10-26", 615, 705, { room: "Hörsaal 1", unofficial: { startMinute: 630 } }),
    ]);
  });

  it("disambiguates simultaneous parallel groups by room when enriching Alma language from centralAll", () => {
    const g1 = { ...series("central:g1", "central", "tutorial"), group: "1", language: "englisch" };
    const g2 = { ...series("central:g2", "central", "tutorial"), group: "2", language: "deutsch" };
    const centralAll = timetable(
      [g1, g2],
      [
        session("central:g1", "2026-10-20", 615, 705, { room: "Hörsaal 1 (Bau)" }),
        session("central:g2", "2026-10-20", 615, 705, { room: "Hörsaal 2 (Bau)" }),
      ],
    );
    const almaG2 = timetable(
      [series("alma:g2", "alma", "tutorial")],
      [session("alma:g2", "2026-10-20", 615, 705, { room: "HS 2" })],
    );
    expect(mergeTimetables({ alma: almaG2, central: timetable([], []), centralAll }).series[0]?.language).toBe(
      "deutsch",
    );
    const almaNoRoom = timetable([series("alma:nr", "alma", "tutorial")], [session("alma:nr", "2026-10-20", 615, 705)]);
    expect(
      mergeTimetables({ alma: almaNoRoom, central: timetable([], []), centralAll }).series[0]?.language,
    ).toBeUndefined();
  });
});
