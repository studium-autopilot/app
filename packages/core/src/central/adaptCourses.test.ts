import { describe, expect, it } from "vitest";
import { adaptCourses, seriesOf } from "./adaptV1/courses";
import type { V1Course } from "./schemas/courses";

const LECTURE: V1Course = {
  id: "ws-2026-27-x100-vorlesung-1-mo-1000",
  code: "X100",
  art: "Vorlesung",
  titel: "Einführung",
  bezeichnung: undefined,
  gruppe: "1",
  tag: "Mo",
  von: 600,
  bis: 720,
  ct: true,
  rhythmus: "wöchentlich",
  zeitraum: { from: "2026-10-12", until: "2027-02-01" },
  raum: "Hörsaal 1 (Beispielbau)",
  ausfall: [],
  abgesagt: false,
  aenderungen: [],
  belegfristen: [],
  inoffiziell: [],
  semester: "WS 2026/27",
  quelle_url: "https://alma.uni-tuebingen.de/x",
};
const teachingDay = (date: string) => !(date >= "2026-12-23" && date <= "2027-01-06") && date !== "2026-11-01";
const on = (course: V1Course, date: string) =>
  adaptCourses([course], teachingDay).sessions.filter((s) => s.date === date);

describe("adaptCourses", () => {
  it("expands weekly c.t. and biweekly series, marks breaks as break cancellations, and handles permanent room moves", () => {
    const { series, sessions } = adaptCourses([LECTURE], teachingDay);
    expect(series[0]).toMatchObject({
      source: "central",
      moduleCode: "X100",
      kind: "lecture",
      group: "1",
      semester: "WS 2026/27",
    });
    expect(sessions).toHaveLength(17);
    expect(sessions[0]).toMatchObject({ date: "2026-10-12", startMinute: 615, endMinute: 705, status: "normal" });
    expect(sessions.filter((s) => s.status === "cancelled").map((s) => [s.date, s.cancelledBy])).toEqual([
      ["2026-12-28", "break"],
      ["2027-01-04", "break"],
    ]);
    expect(
      adaptCourses([{ ...LECTURE, rhythmus: "14-täglich" }], teachingDay)
        .sessions.slice(0, 3)
        .map((s) => s.date),
    ).toEqual(["2026-10-12", "2026-10-26", "2026-11-09"]);
    const moved: V1Course = { ...LECTURE, raum: "HS 21", raum_seit: "2026-10-19", raum_vorher: "HS 1" };
    expect([on(moved, "2026-10-12")[0]?.room, on(moved, "2026-10-19")[0]?.room]).toEqual(["HS 1", "HS 21"]);
  });

  it("handles source cancellations, room/time changes, extras, whole-series cancellation, and unofficial hints", () => {
    const course: V1Course = {
      ...LECTURE,
      ausfall: ["2026-12-21"],
      aenderungen: [
        { datum: "2026-11-09", raum: "HS 2", zusatz: false },
        { datum: "2026-11-20", von: 480, bis: 600, raum: "R3", zusatz: true },
      ],
      inoffiziell: [
        { from: "2026-11-23", startMinute: 630 },
        { day: "2026-11-30", cancelled: true },
      ],
    };
    expect(on(course, "2026-12-21")).toMatchObject([{ status: "cancelled", cancelledBy: "source" }]);
    expect(on(course, "2026-11-09")).toMatchObject([
      { status: "changed", room: "HS 2", usual: { room: "Hörsaal 1 (Beispielbau)", startMinute: 615, endMinute: 705 } },
    ]);
    expect(on(course, "2026-11-20")).toMatchObject([{ status: "extra", startMinute: 495, endMinute: 585 }]);
    expect(on(course, "2026-11-23")[0]?.unofficial).toEqual({ startMinute: 630 });
    expect(on(course, "2026-11-30")[0]?.unofficial).toEqual({ cancelled: true, startMinute: 630 });
    expect(on(course, "2026-12-28")[0]).not.toHaveProperty("unofficial");

    const allCancelled = adaptCourses([{ ...LECTURE, abgesagt: true }], teachingDay);
    expect(allCancelled.series[0]).toMatchObject({ cancelled: true });
    expect(allCancelled.sessions.every((s) => s.status === "cancelled")).toBe(true);
    expect(seriesOf({ ...LECTURE, id: "other", tag: "Di", von: 840 }).id).toBe(seriesOf(LECTURE).id);
  });
});
