import { describe, expect, it } from "vitest";
import type { Timetable } from "../study/timetable/sessions";
import type { CourseSeries, Session } from "../events/types";
import { mergeTimetables } from "./mergeTimetables";
import { compatibleKinds, sameSlot, slotDistance } from "./sameSlot";

const series = (id: string, source: CourseSeries["source"], kind: CourseSeries["kind"], extra: Partial<CourseSeries> = {}): CourseSeries => ({
  id,
  source,
  moduleCode: "X100",
  kind,
  title: "Beispielökonomik",
  semester: "WS 2026/27",
  ...extra,
});
const session = (seriesId: string, date: string, start: number, end: number, extra: Partial<Session> = {}): Session => ({
  seriesId,
  date,
  startMinute: start,
  endMinute: end,
  online: false,
  status: "normal",
  ...extra,
});
const timetable = (s: CourseSeries[], sessions: Session[]): Timetable => ({ series: s, sessions });

describe("sameSlot", () => {
  it.each([
    [{ startMinute: 600, endMinute: 720, ct: true }, { startMinute: 615, endMinute: 705 }, 0],
    [{ startMinute: 600, endMinute: 720 }, { startMinute: 615, endMinute: 705 }, 30],
    [{ startMinute: 615, endMinute: 705 }, { startMinute: 630, endMinute: 720 }, 30],
    [{ startMinute: 615, endMinute: 705 }, { startMinute: 631, endMinute: 705 }, null],
    [{ startMinute: 615, endMinute: 705 }, { startMinute: 735, endMinute: 825 }, null],
    [{ startMinute: 615 }, { startMinute: 615, endMinute: 900 }, 0],
  ])("%j vs %j → %s", (a, b, distance) => {
    expect(slotDistance(a, b)).toBe(distance);
    expect(sameSlot(a, b)).toBe(distance !== null);
  });

  it("treats exercise and tutorial as one kind, lecture as another, and other as anything", () => {
    expect(compatibleKinds("exercise", "tutorial")).toBe(true);
    expect(compatibleKinds("lecture", "exercise")).toBe(false);
    expect(compatibleKinds("other", "lecture")).toBe(true);
  });
});

describe("mergeTimetables", () => {
  const LECTURE = series("central:vl", "central", "lecture");
  const EXERCISE = series("central:ue", "central", "exercise");
  const central = timetable(
    [LECTURE, EXERCISE],
    [session("central:vl", "2026-10-19", 615, 705), session("central:ue", "2026-10-19", 735, 825), session("central:vl", "2026-10-26", 615, 705)],
  );

  it("lets Alma replace the central session of the same course and slot, and only that one", () => {
    const alma = timetable([series("alma:a", "alma", "lecture")], [session("alma:a", "2026-10-19", 600, 720, { room: "HS 9" })]);
    const merged = mergeTimetables({ alma, central });
    expect(merged.sessions.map((s) => [s.seriesId, s.date])).toEqual([
      ["alma:a", "2026-10-19"],
      ["central:ue", "2026-10-19"],
      ["central:vl", "2026-10-26"],
    ]);
  });

  it("takes the real c.t. times from the replaced session when Alma lists nominal hours", () => {
    const alma = timetable([series("alma:a", "alma", "lecture")], [session("alma:a", "2026-10-19", 600, 720, { room: "HS 9" })]);
    expect(mergeTimetables({ alma, central }).sessions[0]).toEqual(session("alma:a", "2026-10-19", 615, 705, { room: "Hörsaal 9" }));
  });

  it("never merges a lecture with the exercise right after it", () => {
    const alma = timetable([series("alma:u", "alma", "exercise")], [session("alma:u", "2026-10-19", 720, 840)]);
    const merged = mergeTimetables({ alma, central });
    expect(merged.sessions.filter((s) => s.date === "2026-10-19").map((s) => s.seriesId)).toEqual(["central:vl", "alma:u"]);
  });

  it("a cancellation from a higher source wins over a normal central session", () => {
    const alma = timetable([series("alma:a", "alma", "lecture")], [session("alma:a", "2026-10-26", 615, 705, { status: "cancelled" })]);
    const merged = mergeTimetables({ alma, central });
    expect(merged.sessions.filter((s) => s.date === "2026-10-26")).toEqual([session("alma:a", "2026-10-26", 615, 705, { status: "cancelled" })]);
  });

  it("a cancellation the central data lists cancels Alma's session, which keeps its room and times; a break doesn't", () => {
    const cancelled = timetable(
      [LECTURE],
      [
        session("central:vl", "2026-10-19", 615, 705, { status: "cancelled", cancelledBy: "source" }),
        session("central:vl", "2026-10-26", 615, 705, { status: "cancelled", cancelledBy: "break" }),
      ],
    );
    const alma = timetable(
      [series("alma:a", "alma", "lecture")],
      [
        session("alma:a", "2026-10-19", 600, 720, { room: "HS 9", status: "changed", usual: { room: "HS 1", startMinute: 600, endMinute: 720 } }),
        session("alma:a", "2026-10-26", 600, 720, { room: "HS 1" }),
      ],
    );
    expect(mergeTimetables({ alma, central: cancelled }).sessions).toEqual([
      session("alma:a", "2026-10-19", 615, 705, { room: "Hörsaal 9", status: "cancelled", cancelledBy: "source" }),
      session("alma:a", "2026-10-26", 615, 705, { room: "Hörsaal 1" }),
    ]);
  });

  it("keeps other modules, other days and sessions of the same source", () => {
    const alma = timetable(
      [series("alma:y", "alma", "lecture", { moduleCode: "Y200" }), series("alma:x", "alma", "lecture")],
      [session("alma:y", "2026-10-19", 615, 705), session("alma:x", "2026-10-20", 615, 705), session("alma:x", "2026-10-20", 630, 720)],
    );
    expect(mergeTimetables({ alma, central }).sessions).toHaveLength(6);
  });

  it("writes every room in one form, the usual room of a moved session too (review o2: two forms in one week)", () => {
    const moved = { room: "Hörsaal 25 (Beispielbau)", status: "changed" as const, usual: { room: "Beispielbau HS 1", startMinute: 615, endMinute: 705 } };
    const alma = timetable([series("alma:u", "alma", "exercise")], [session("alma:u", "2026-10-20", 600, 720, { room: "Beispielbau, Hörsaal 21" })]);
    const merged = mergeTimetables({ alma, central: timetable([LECTURE], [session("central:vl", "2026-10-19", 615, 705, moved)]) });
    expect(merged.sessions.map((s) => [s.room, s.usual?.room])).toEqual([
      ["Beispielbau, Hörsaal 25", "Beispielbau, Hörsaal 1"],
      ["Beispielbau, Hörsaal 21", undefined],
    ]);
  });

  it("carries the cohort's unofficial word from the central session onto Alma's, as far as it says something else", () => {
    const hinted = timetable(
      [LECTURE],
      [
        session("central:vl", "2026-10-19", 615, 705, { unofficial: { startMinute: 630, room: "Hörsaal 21 (Beispielbau)" } }),
        session("central:vl", "2026-10-26", 615, 705, { unofficial: { cancelled: true, room: "Hörsaal 9" } }),
      ],
    );
    const alma = timetable(
      [series("alma:a", "alma", "lecture")],
      [session("alma:a", "2026-10-19", 600, 720, { room: "HS 9" }), session("alma:a", "2026-10-26", 600, 720, { room: "HS 9" })],
    );
    expect(mergeTimetables({ alma, central: hinted }).sessions).toEqual([
      // Alma's own fields stay; the room in the timetable's one form.
      session("alma:a", "2026-10-19", 615, 705, { room: "Hörsaal 9", unofficial: { startMinute: 630, room: "Beispielbau, Hörsaal 21" } }),
      // Alma has the room the chat names already: only the cancellation is news.
      session("alma:a", "2026-10-26", 615, 705, { room: "Hörsaal 9", unofficial: { cancelled: true } }),
    ]);
  });

  it("puts nothing unofficial on a session Alma cancelled", () => {
    const hinted = timetable([LECTURE], [session("central:vl", "2026-10-19", 615, 705, { unofficial: { startMinute: 630 } })]);
    const alma = timetable([series("alma:a", "alma", "lecture")], [session("alma:a", "2026-10-19", 615, 705, { status: "cancelled", cancelledBy: "source" })]);
    expect(mergeTimetables({ alma, central: hinted }).sessions).toEqual([session("alma:a", "2026-10-19", 615, 705, { status: "cancelled", cancelledBy: "source" })]);
  });

  it("keeps the unofficial word on a central session no Alma session replaces", () => {
    const hinted = timetable([LECTURE], [session("central:vl", "2026-10-19", 615, 705, { unofficial: { room: "HS 21" } })]);
    expect(mergeTimetables({ central: hinted }).sessions[0]?.unofficial).toEqual({ room: "Hörsaal 21" });
  });

  it("carries Alma's remark on the central session's date onto Alma's session, a cancelled one too", () => {
    const remarked = timetable(
      [LECTURE],
      [
        session("central:vl", "2026-10-19", 615, 705, { remark: "Übung" }),
        session("central:vl", "2026-10-26", 615, 705, { remark: "Nachholtermin", status: "cancelled", cancelledBy: "source" }),
      ],
    );
    const alma = timetable(
      [series("alma:a", "alma", "lecture")],
      [session("alma:a", "2026-10-19", 615, 705), session("alma:a", "2026-10-26", 615, 705, { status: "cancelled", cancelledBy: "source" })],
    );
    expect(mergeTimetables({ alma, central: remarked }).sessions.map((s) => [s.seriesId, s.remark])).toEqual([
      ["alma:a", "Übung"],
      ["alma:a", "Nachholtermin"],
    ]);
  });

  it("carries the central course's teaching language onto Alma's series", () => {
    const english = timetable([{ ...LECTURE, language: "englisch" }], [session("central:vl", "2026-10-19", 615, 705)]);
    const alma = timetable([series("alma:a", "alma", "lecture")], [session("alma:a", "2026-10-19", 615, 705)]);
    const merged = mergeTimetables({ alma, central: english });
    expect(merged.series.find((s) => s.id === "alma:a")?.language).toBe("englisch");
  });

  it("enriches Alma's series from centralAll without adding filtered parallel groups, and matches by slot when a module mixes languages", () => {
    const t1 = { ...series("central:t1", "central", "tutorial"), group: "1", language: "englisch" };
    const t2 = { ...series("central:t2", "central", "tutorial"), group: "2", language: "deutsch" };
    const centralAll = timetable([t1, t2], [session("central:t1", "2026-10-20", 615, 705), session("central:t2", "2026-10-21", 855, 945)]);
    const alma = timetable([series("alma:t", "alma", "tutorial")], [session("alma:t", "2026-10-20", 615, 705)]);
    const merged = mergeTimetables({ alma, central: timetable([], []), centralAll });
    expect(merged.series.map((s) => [s.id, s.language])).toEqual([["alma:t", "englisch"]]);
    expect(merged.sessions).toHaveLength(1);
    // When a slot doesn't match and central courses of the same module disagree on language, nothing is guessed.
    const movedAlma = timetable([series("alma:m", "alma", "tutorial")], [session("alma:m", "2026-10-22", 615, 705)]);
    expect(mergeTimetables({ alma: movedAlma, central: timetable([], []), centralAll }).series[0]?.language).toBeUndefined();
  });

  it("disambiguates simultaneous parallel groups by room and leaves language unset when candidates disagree", () => {
    const englishGroup = { ...series("central:g1", "central", "tutorial"), group: "1", language: "englisch" };
    const germanGroup = { ...series("central:g2", "central", "tutorial"), group: "2", language: "deutsch" };
    const centralAll = timetable(
      [englishGroup, germanGroup],
      [
        session("central:g1", "2026-10-20", 615, 705, { room: "Hörsaal 1 (Bau)" }),
        session("central:g2", "2026-10-20", 615, 705, { room: "Hörsaal 2 (Bau)" }),
      ],
    );
    // Same slot as both groups, but room identifies the German group — must not take "englisch" from the first entry.
    const almaGerman = timetable([series("alma:g2", "alma", "tutorial")], [session("alma:g2", "2026-10-20", 615, 705, { room: "HS 2" })]);
    expect(mergeTimetables({ alma: almaGerman, central: timetable([], []), centralAll }).series[0]?.language).toBe("deutsch");
    // Without a distinguishing room, conflicting languages stay unset.
    const almaNoRoom = timetable([series("alma:nr", "alma", "tutorial")], [session("alma:nr", "2026-10-20", 615, 705)]);
    expect(mergeTimetables({ alma: almaNoRoom, central: timetable([], []), centralAll }).series[0]?.language).toBeUndefined();
    // Match against Alma's original slot before a central c.t. shift changes the returned times.
    const englishCt = { ...series("central:s1", "central", "seminar"), group: "1", language: "englisch" };
    const germanEarly = { ...series("central:s2", "central", "seminar"), group: "2", language: "deutsch" };
    const centralBoth = timetable(
      [englishCt, germanEarly],
      [
        session("central:s1", "2026-10-20", 615, 705, { room: "HS 1" }),
        session("central:s2", "2026-10-20", 585, 705, { room: "HS 2" }),
      ],
    );
    const almaNominal = timetable([series("alma:s2", "alma", "seminar")], [session("alma:s2", "2026-10-20", 600, 720, { room: "HS 2" })]);
    const shifted = mergeTimetables({ alma: almaNominal, central: centralBoth, centralAll: centralBoth });
    expect(shifted.series.find((s) => s.id === "alma:s2")?.language).toBe("deutsch");
    expect(shifted.sessions.find((s) => s.seriesId === "alma:s2")).toMatchObject({ startMinute: 615, endMinute: 705, room: "Hörsaal 2" });
  });

  it("does not copy language across distinct courses of the same module with disjoint slots", () => {
    const courseB = { ...series("central:b321-b", "central", "seminar"), moduleCode: "B321", title: "B321 Course B", language: "englisch" };
    const centralAll = timetable([courseB], [session("central:b321-b", "2026-10-22", 855, 945)]);
    const almaCourseA = timetable(
      [{ ...series("alma:b321-a", "alma", "seminar"), moduleCode: "B321", title: "B321 Course A" }],
      [session("alma:b321-a", "2026-10-20", 615, 705)],
    );
    expect(mergeTimetables({ alma: almaCourseA, central: timetable([], []), centralAll }).series[0]?.language).toBeUndefined();
  });

  it("drops a series whose every session was replaced", () => {
    const alma = timetable([series("alma:u", "alma", "exercise")], [session("alma:u", "2026-10-19", 735, 825)]);
    expect(mergeTimetables({ alma, central }).series.map((s) => s.id)).toEqual(["alma:u", "central:vl"]);
  });
});
