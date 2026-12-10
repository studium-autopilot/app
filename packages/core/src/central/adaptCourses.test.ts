import { describe, expect, it } from "vitest";
import { adaptCourses, seriesOf } from "./adaptV1/courses";
import type { V1Course } from "./schemas/courses";

const LECTURE: V1Course = {
  id: "ws-2026-27-x100-vorlesung-1-mo-1000",
  code: "X100",
  art: "Vorlesung",
  titel: "Einführung in die Beispielökonomik",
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

/** Christmas break 23.12.–06.01. and All Saints are no teaching days. */
const teachingDay = (date: string) => !(date >= "2026-12-23" && date <= "2027-01-06") && date !== "2026-11-01";
const on = (course: V1Course, date: string) => adaptCourses([course], teachingDay).sessions.filter((s) => s.date === date);

describe("adaptCourses", () => {
  it("expands a weekly c.t. series into real times on teaching days", () => {
    const { series, sessions } = adaptCourses([LECTURE], teachingDay);
    expect(series).toEqual([
      {
        id: expect.stringMatching(/^central:ws-2026-27-x100-vorlesung-[0-9a-f]{8}$/),
        source: "central",
        moduleCode: "X100",
        kind: "lecture",
        title: "Einführung in die Beispielökonomik",
        group: "1",
        semester: "WS 2026/27",
      },
    ]);
    expect(sessions[0]).toEqual({
      seriesId: series[0]?.id,
      date: "2026-10-12",
      startMinute: 615,
      endMinute: 705,
      room: "Hörsaal 1 (Beispielbau)",
      online: false,
      status: "normal",
    });
    // 17 Mondays from 12.10. to 01.02.; 28.12. and 04.01. fall into the break and show as neutral cancellations.
    expect(sessions).toHaveLength(17);
    expect(sessions.filter((s) => s.status === "cancelled").map((s) => [s.date, s.cancelledBy])).toEqual([
      ["2026-12-28", "break"],
      ["2027-01-04", "break"],
    ]);
  });

  it("marks cancellations, changes and extra dates", () => {
    const course: V1Course = {
      ...LECTURE,
      ausfall: ["2026-12-21"],
      aenderungen: [
        { datum: "2026-11-09", raum: "Hörsaal 2", zusatz: false },
        { datum: "2026-11-16", von: 840, bis: 960, zusatz: false },
        { datum: "2026-11-20", von: 480, bis: 600, raum: "Raum 3", zusatz: true },
      ],
    };
    expect(on(course, "2026-12-21")).toMatchObject([{ status: "cancelled", startMinute: 615, room: "Hörsaal 1 (Beispielbau)" }]);
    const usual = { room: "Hörsaal 1 (Beispielbau)", startMinute: 615, endMinute: 705 };
    expect(on(course, "2026-11-09")).toMatchObject([{ status: "changed", startMinute: 615, endMinute: 705, room: "Hörsaal 2", usual }]);
    expect(on(course, "2026-11-16")).toMatchObject([{ status: "changed", startMinute: 855, endMinute: 945, room: "Hörsaal 1 (Beispielbau)", usual }]);
    expect(on(course, "2026-11-20")[0]).not.toHaveProperty("usual");
    expect(on(course, "2026-11-20")).toMatchObject([{ status: "extra", startMinute: 495, endMinute: 585, room: "Raum 3" }]);
  });

  it("keeps a change on another day as a moved session instead of ignoring it", () => {
    const course: V1Course = { ...LECTURE, aenderungen: [{ datum: "2026-11-17", von: 840, bis: 960, zusatz: false }] };
    expect(on(course, "2026-11-17")).toMatchObject([{ status: "changed", startMinute: 855 }]);
  });

  it("never drops an explicit date for falling into a break", () => {
    const single: V1Course = { ...LECTURE, id: "s", rhythmus: "Einzeltermin", tag: "Mi", zeitraum: { from: "2026-12-23", until: "2026-12-23" } };
    expect(on(single, "2026-12-23")).toMatchObject([{ status: "normal" }]);
    const extra: V1Course = { ...LECTURE, aenderungen: [{ datum: "2027-01-05", von: 600, bis: 720, zusatz: true }] };
    expect(on(extra, "2027-01-05")).toMatchObject([{ status: "extra" }]);
  });

  it("a listed cancellation in a break counts as the break: no exception to show", () => {
    expect(on({ ...LECTURE, ausfall: ["2026-12-28"] }, "2026-12-28")).toMatchObject([{ status: "cancelled", cancelledBy: "break" }]);
    expect(on({ ...LECTURE, ausfall: ["2026-12-21"] }, "2026-12-21")).toMatchObject([{ status: "cancelled", cancelledBy: "source" }]);
  });

  it("runs every other week counted from the first date", () => {
    const dates = adaptCourses([{ ...LECTURE, rhythmus: "14-täglich" }], teachingDay).sessions.map((s) => s.date);
    expect(dates.slice(0, 4)).toEqual(["2026-10-12", "2026-10-26", "2026-11-09", "2026-11-23"]);
    expect(dates).not.toContain("2026-11-16");
  });

  it("uses the old room before a permanent move", () => {
    const moved: V1Course = { ...LECTURE, raum: "Hörsaal 21 (Beispielbau)", raum_seit: "2026-10-19", raum_vorher: "Hörsaal 1 (Beispielbau)" };
    expect(on(moved, "2026-10-12")[0]?.room).toBe("Hörsaal 1 (Beispielbau)");
    expect(on(moved, "2026-10-19")[0]?.room).toBe("Hörsaal 21 (Beispielbau)");
  });

  it("keeps s.t. times and detects online rooms", () => {
    const lab: V1Course = {
      ...LECTURE,
      art: "Praktikum",
      bezeichnung: "Data Science Lab",
      titel: "Data Science Lab",
      tag: "Fr",
      von: 855,
      bis: 945,
      ct: false,
      zeitraum: { from: "2026-10-23", until: "2027-02-05" },
      raum: "online per Zoom",
    };
    const { series, sessions } = adaptCourses([lab], teachingDay);
    expect(series[0]).toMatchObject({ kind: "other", title: "Data Science Lab" });
    expect(sessions[0]).toMatchObject({ date: "2026-10-23", startMinute: 855, endMinute: 945, online: true });
  });

  it("keeps the export's kind of a group course whatever Alma's title says", () => {
    // The export names groups as their teachers do; Alma says "Übung" everywhere ("Übung zu …" for S110's Tutorien, 18.11.2026).
    const group = (art: V1Course["art"], titel: string): V1Course => ({ ...LECTURE, id: `${art}-${titel}`, art, titel, gruppe: "5" });
    expect(seriesOf(group("Tutorium", "Übung zu Explorative Datenanalyse")).kind).toBe("tutorial");
    expect(seriesOf(group("Übung", "Tutorium zur Statistik")).kind).toBe("exercise");
  });

  it("puts the dates of one course into one series, and parallel groups into their own", () => {
    const single = (id: string, date: string, tag: V1Course["tag"], gruppe = "1"): V1Course => ({
      ...LECTURE,
      id,
      gruppe,
      rhythmus: "Einzeltermin",
      tag,
      zeitraum: { from: date, until: date },
    });
    const { series, sessions } = adaptCourses(
      [single("a", "2026-11-21", "Sa"), single("b", "2026-11-28", "Sa"), single("c", "2026-11-28", "Sa", "2")],
      teachingDay,
    );
    expect(series.map((s) => s.group)).toEqual(["1", "2"]);
    const byGroup = (group: string) => sessions.filter((s) => s.seriesId === series.find((one) => one.group === group)?.id).map((s) => s.date);
    expect(byGroup("1")).toEqual(["2026-11-21", "2026-11-28"]);
    expect(byGroup("2")).toEqual(["2026-11-28"]);
  });

  it("gives a series the enrollment windows of all its entries, each once and by opening", () => {
    const late = { from: "2027-03-01", fromMinute: 540, until: "2027-03-15", untilMinute: 720 };
    const early = { from: "2026-09-01", fromMinute: 0, until: "2026-10-18", untilMinute: 1439 };
    const { series } = adaptCourses(
      [
        { ...LECTURE, belegfristen: [late, early] },
        { ...LECTURE, id: "b", tag: "Do", zeitraum: { from: "2026-10-15", until: "2027-02-04" }, belegfristen: [early] },
        { ...LECTURE, id: "c", gruppe: "2" },
      ],
      teachingDay,
    );
    expect(series[0]?.enrollment).toEqual({ windows: [early, late], url: "https://alma.uni-tuebingen.de/x" });
    expect(series[1]).not.toHaveProperty("enrollment");
  });

  it("marks a series Alma cancelled as a whole, with every date cancelled by the source, listed or not", () => {
    const { series, sessions } = adaptCourses([{ ...LECTURE, abgesagt: true, ausfall: ["2026-10-12"] }], teachingDay);
    expect(series[0]).toMatchObject({ cancelled: true });
    expect(sessions.every((s) => s.status === "cancelled")).toBe(true);
    expect(sessions.filter((s) => s.cancelledBy === "source")).toHaveLength(15);
    // the Christmas break stays the break: nothing to tell there
    expect(sessions.filter((s) => s.cancelledBy === "break").map((s) => s.date)).toEqual(["2026-12-28", "2027-01-04"]);
    expect(adaptCourses([LECTURE], teachingDay).series[0]).not.toHaveProperty("cancelled");
  });

  it("calls a course with several entries cancelled only while every entry is", () => {
    const thursday = { ...LECTURE, id: "b", tag: "Do" as const, zeitraum: { from: "2026-10-15", until: "2027-02-04" } };
    const one = adaptCourses([{ ...LECTURE, abgesagt: true }, thursday], teachingDay);
    expect(one.series).toHaveLength(1);
    expect(one.series[0]).not.toHaveProperty("cancelled");
    const mondays = new Set(adaptCourses([LECTURE], teachingDay).sessions.map((s) => s.date));
    expect(one.sessions.filter((s) => mondays.has(s.date)).every((s) => s.status === "cancelled")).toBe(true);
    expect(one.sessions.filter((s) => !mondays.has(s.date) && s.status === "normal")).toHaveLength(15);
    const both = adaptCourses([{ ...LECTURE, abgesagt: true }, { ...thursday, abgesagt: true }], teachingDay);
    expect(both.series[0]).toMatchObject({ cancelled: true });
  });

  it("lays the cohort's unofficial word beside a session's official fields: one day, or from a day on", () => {
    const hinted = adaptCourses(
      [{ ...LECTURE, inoffiziell: [{ from: "2026-11-23", startMinute: 630 }, { day: "2026-11-30", cancelled: true }, { day: "2026-12-07", room: "Hörsaal 21" }] }],
      teachingDay,
    ).sessions;
    const at = (date: string) => hinted.find((s) => s.date === date);
    expect(at("2026-11-16")).not.toHaveProperty("unofficial");
    // The chat's times are real times: no c.t. on top. The official slot stays as it was.
    expect(at("2026-11-23")).toMatchObject({ startMinute: 615, endMinute: 705, status: "normal", unofficial: { startMinute: 630 } });
    expect(at("2026-11-30")?.unofficial).toEqual({ cancelled: true, startMinute: 630 });
    expect(at("2026-12-07")).toMatchObject({ room: "Hörsaal 1 (Beispielbau)", unofficial: { startMinute: 630, room: "Hörsaal 21" } });
    expect(at("2027-02-01")?.unofficial).toEqual({ startMinute: 630 });
    // The Christmas break is official: nothing unofficial on it.
    expect(at("2026-12-28")).toMatchObject({ status: "cancelled", cancelledBy: "break" });
    expect(at("2026-12-28")).not.toHaveProperty("unofficial");
  });

  it("takes a hint for the day over one from a day on, and a later `ab` over an earlier one", () => {
    const hinted = adaptCourses(
      [{ ...LECTURE, inoffiziell: [{ day: "2026-11-30", startMinute: 660 }, { from: "2026-11-30", startMinute: 645 }, { from: "2026-11-23", startMinute: 630 }] }],
      teachingDay,
    ).sessions;
    const start = (date: string) => hinted.find((s) => s.date === date)?.unofficial?.startMinute;
    expect([start("2026-11-23"), start("2026-11-30"), start("2026-12-07")]).toEqual([630, 660, 645]);
  });

  it("keeps of a hint only what differs from the official session and still gives a slot", () => {
    const hinted = adaptCourses(
      [{ ...LECTURE, inoffiziell: [{ day: "2026-11-23", room: "Beispielbau, HS 1", startMinute: 615 }, { day: "2026-11-30", endMinute: 600 }, { day: "2026-12-07", startMinute: 600, endMinute: 690 }] }],
      teachingDay,
    ).sessions;
    const at = (date: string) => hinted.find((s) => s.date === date);
    // The same room in another form and the official start say nothing new.
    expect(at("2026-11-23")).not.toHaveProperty("unofficial");
    // An end before the start gives no slot.
    expect(at("2026-11-30")).not.toHaveProperty("unofficial");
    expect(at("2026-12-07")?.unofficial).toEqual({ startMinute: 600, endMinute: 690 });
  });

  it("puts an entry's remark on each of its sessions, cancelled, changed and extra ones too", () => {
    const { series, sessions } = adaptCourses(
      [{ ...LECTURE, bemerkung: "online", ausfall: ["2026-10-19"], aenderungen: [{ datum: "2026-10-26", raum: "HS 9", zusatz: false }, { datum: "2026-10-28", zusatz: true }] }],
      teachingDay,
    );
    expect(series[0]).not.toHaveProperty("remark");
    expect(sessions).toHaveLength(18);
    expect(sessions.every((s) => s.remark === "online")).toBe(true);
    expect(sessions.slice(0, 4).map((s) => s.status)).toEqual(["normal", "cancelled", "changed", "extra"]);
  });

  it("keeps each single date's own remark in the series they share, and none where the entry has none", () => {
    const single = (id: string, date: string, bemerkung?: string): V1Course => ({
      ...LECTURE,
      id,
      rhythmus: "Einzeltermin",
      tag: "Mi",
      zeitraum: { from: date, until: date },
      ...(bemerkung ? { bemerkung } : {}),
    });
    const { series, sessions } = adaptCourses(
      [single("a", "2026-10-14"), single("b", "2026-10-21", "Übung"), single("c", "2027-02-10", "Klausur")],
      teachingDay,
    );
    expect(series).toHaveLength(1);
    expect(sessions.map((s) => [s.date, s.remark ?? null])).toEqual([
      ["2026-10-14", null],
      ["2026-10-21", "Übung"],
      ["2027-02-10", "Klausur"],
    ]);
    expect(sessions[0]).not.toHaveProperty("remark");
  });

  it("keeps the series id when only times, rooms or dates change", () => {
    expect(seriesOf({ ...LECTURE, id: "other", tag: "Di", von: 840, raum: "HS 9" }).id).toBe(seriesOf(LECTURE).id);
    expect(seriesOf({ ...LECTURE, art: "Übung" }).id).not.toBe(seriesOf(LECTURE).id);
  });

  it("puts the course's teaching language on its series and preserves it across shared entries", () => {
    const { series } = adaptCourses(
      [
        { ...LECTURE, id: "a" },
        { ...LECTURE, id: "b", tag: "Mi", zeitraum: { from: "2026-10-14", until: "2027-02-03" }, sprache: "englisch" },
      ],
      teachingDay,
    );
    expect(series).toHaveLength(1);
    expect(series[0]?.language).toBe("englisch");
    expect(seriesOf(LECTURE)).not.toHaveProperty("language");
  });
});
