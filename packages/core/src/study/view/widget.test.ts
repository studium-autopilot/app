import { describe, expect, it } from "vitest";
import type { Timetable } from "../timetable/sessions";
import { clockAt, deadline, exam, series, session, studyData } from "../testFixtures";
import { widgetSnapshot } from "./widget";

const timetable: Timetable = {
  series: [series("b110", { moduleCode: "B110" }), series("s100", { moduleCode: "S100", kind: "exercise" })],
  sessions: [
    session("b110", "2026-11-10", "10:15", "11:45"),
    session("b110", "2026-11-17", "10:15", "11:45", { room: "HS 1" }),
    session("s100", "2026-11-18", "14:15", "15:45", { online: true }),
    session("b110", "2026-11-24", "10:15", "11:45", { status: "cancelled" }),
  ],
};
const data = studyData({
  events: [
    deadline("2026-11-16", "Abgabe Blatt 3", { moduleCode: "B110", source: "ilias", id: "ilias:b110-3", startMinute: 1439 }),
    deadline("2026-11-02", "Belegung", { end: "2026-11-20" }),
    exam("2026-11-27", "B110", { title: "Zwischentest B110", interimTest: true }),
    exam("2027-02-08", "B110", { startMinute: 540 }),
    exam("2027-02-08", "S100", { startMinute: 840 }),
    exam("2027-02-12", "E101"),
  ],
});

describe("widget snapshot", () => {
  const snapshot = widgetSnapshot(data, timetable, clockAt("2026-11-14", "12:00"));

  it("starts with the plan week (on Saturday the next one) and covers three weeks", () => {
    expect(snapshot.today).toBe("2026-11-14");
    expect(snapshot.weeks.map((w) => w.monday)).toEqual(["2026-11-16", "2026-11-23", "2026-11-30"]);
    expect(snapshot.weeks[0]?.sessions).toEqual([
      { date: "2026-11-17", startMinute: 615, endMinute: 705, moduleCode: "B110", moduleName: "BWL", kind: "lecture", room: "HS 1", colour: 1, online: false, cancelReason: null, exception: false, placeholder: false },
      { date: "2026-11-18", startMinute: 855, endMinute: 945, moduleCode: "S100", moduleName: "Mathe", kind: "exercise", colour: 2, online: true, cancelReason: null, exception: false, placeholder: false },
    ]);
    expect(snapshot.weeks[1]?.sessions[0]).toMatchObject({ cancelReason: "cancelled", exception: true });
    expect(snapshot.weeks[2]).toMatchObject({ sessions: [], empty: { kind: "noSessions" } });
  });

  it("names a module as the app's week does, and a session without a module by nothing of its course", () => {
    const table: Timetable = {
      series: [
        series("e101", { moduleCode: "E101" }),
        series("b290", { moduleCode: "B290" }),
        series("q999", { moduleCode: "Q999" }),
        series("free", { title: "Lerngruppe Passwort 1234" }),
      ],
      sessions: ["e101", "b290", "q999", "free"].map((id) => session(id, "2026-11-17", "10:15", "11:45")),
    };
    const sessions = widgetSnapshot(data, table, clockAt("2026-11-14", "12:00")).weeks[0]?.sessions ?? [];
    // E101's short name; B290 has none, so its title; Q999 is in no catalog: its code.
    expect(new Map(sessions.map((s) => [s.moduleCode, s.moduleName]))).toEqual(
      new Map([
        ["E101", "VWL"],
        ["B290", "Global Strategy"],
        ["Q999", "Q999"],
        [undefined, undefined],
      ]),
    );
    expect(JSON.stringify(sessions)).not.toContain("Passwort");
  });

  it("carries every open deadline and exam with its days, its module's name, and a title only where the lock screen may show it", () => {
    expect(snapshot.due.map((r) => `${r.kind} ${r.start}–${r.end} ${r.moduleCode ?? "-"} ${r.moduleName ?? "-"} ${r.title ?? "-"}`)).toEqual([
      "deadline 2026-11-16–2026-11-16 B110 BWL -",
      "deadline 2026-11-02–2026-11-20 - - Belegung",
      "interimTest 2026-11-27–2026-11-27 B110 BWL Zwischentest B110",
      "exam 2027-02-08–2027-02-08 B110 BWL Klausur B110",
      "exam 2027-02-08–2027-02-08 S100 Mathe Klausur S100",
      "exam 2027-02-12–2027-02-12 E101 VWL Klausur E101",
    ]);
    expect(snapshot.due[0]).toMatchObject({ startMinute: 1439 });
    expect(snapshot.generatedAt).toBe(Date.parse("2026-11-14T11:00:00Z"));
  });
});
