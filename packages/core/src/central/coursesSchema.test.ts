import { describe, expect, it } from "vitest";
import { parseCoursesFile } from "./schemas/courses";

const COURSE = {
  id: "ws-2026-27-x100-vorlesung-1-mo-1000",
  code: "X100",
  art: "Vorlesung",
  titel: "Einführung in die Beispielökonomik",
  gruppe: "1",
  tag: "Mo",
  von: "10:00",
  bis: "12:00",
  ct: true,
  rhythmus: "wöchentlich",
  zeitraum: { von: "2026-10-12", bis: "2027-02-01" },
  raum: "Hörsaal 1 (Beispielbau)",
  semester: "WS 2026/27",
  quelle_url: "https://alma.uni-tuebingen.de/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=1&periodId=2",
};

function courses(...entries: unknown[]) {
  const result = parseCoursesFile({ schema: 1, stand: "2026-10-17", veranstaltungen: entries });
  if (!result.ok) throw new Error(result.reason);
  return result.list;
}

describe("veranstaltungen.json", () => {
  it("keeps a valid series; an unknown kind becomes Sonstige", () => {
    const list = courses({ ...COURSE, neu: 1 }, { ...COURSE, id: "b", art: "Exkursion" });
    expect(list.rejected).toEqual([]);
    expect(list.entries[0]).toMatchObject({ art: "Vorlesung", ct: true, von: 600, bis: 720, ausfall: [], aenderungen: [] });
    expect(list.entries[0]).not.toHaveProperty("neu");
    expect(list.entries[1]?.art).toBe("Sonstige");
  });

  it.each([
    [{ rhythmus: "monatlich" }, "rhythm"],
    [{ tag: "Di" }, "weekday-mismatch"],
    [{ rhythmus: "Einzeltermin" }, "single-date-range"],
    [{ von: "12:00", bis: "10:00" }, "end-before-start"],
    [{ aenderungen: [{ datum: "2026-11-02" }] }, "empty-change"],
    [{ aenderungen: [{ datum: "2026-11-02", von: "14:00" }] }, "time-incomplete"],
    [{ aenderungen: [{ datum: "2027-04-01", raum: "HS 2" }] }, "change-outside"],
    [{ quelle_url: "https://example.org/x" }, "link"],
    [{ code: "x100" }, "module-code"],
    [{ ausfall: ["2026-02-30"] }, "date"],
  ])("drops %j", (change, code) => {
    expect(courses({ ...COURSE, ...change }).rejected).toEqual([expect.objectContaining({ code })]);
  });

  it("tolerates what has one clear meaning (the plugin dropped these entries)", () => {
    const list = courses({
      ...COURSE,
      ct: "ja",
      raum: "[[Raum]]",
      ausfall: ["2026-12-30", "2026-12-23", "2026-12-23", "2027-03-01"],
      aenderungen: [{ datum: "2026-11-09", raum: "", von: "14:00", bis: "16:00", zusatz: false }],
    });
    expect(list.rejected).toEqual([]);
    // A room move without the old room, or dated outside the series, still says where the series meets; so does a semester
    // name that doesn't match the dates.
    const loose = courses(
      { ...COURSE, id: "a", raum_seit: "2026-10-19" },
      { ...COURSE, id: "b", raum_seit: "2027-03-01", raum_vorher: "Hörsaal 7" },
      { ...COURSE, id: "c", semester: "SS 2027" },
    );
    expect(loose.rejected).toEqual([]);
    expect(list.entries[0]).toMatchObject({
      ct: false,
      raum: "[[Raum]]",
      ausfall: ["2026-12-23", "2026-12-30"],
      aenderungen: [{ datum: "2026-11-09", von: 840, bis: 960, zusatz: false }],
    });
  });

  it("keeps `bezeichnung` only for kinds without a timetable role, and never a teaching kind's name", () => {
    const lab = { ...COURSE, art: "Praktikum", tag: "Fr", zeitraum: { von: "2026-10-16", bis: "2027-02-05" }, ct: false };
    const named = (art: string, bezeichnung: unknown) => courses({ ...lab, art, bezeichnung }).entries[0]?.bezeichnung;
    expect(named("Praktikum", "Data Science Lab")).toBe("Data Science Lab");
    expect(named("Exkursion", "Data Science Lab")).toBe("Data Science Lab");
    expect(named("Übung", "Data Science Lab")).toBeUndefined();
    expect(named("Praktikum", "tutorium")).toBeUndefined();
    expect(named("Praktikum", 7)).toBeUndefined();
  });

  it("reads `belegfristen` as windows to the minute; a broken window is left out, never the series", () => {
    const window = (beginn: unknown, ende: unknown) => ({ beginn, ende });
    const list = courses(
      { ...COURSE, belegfristen: [window("2026-09-01T00:00", "2026-10-18T23:59"), window("2027-03-01T09:00", "2027-03-15T12:00")] },
      { ...COURSE, id: "b", belegfristen: [window("2026-09-01", "2026-10-18"), window("2026-10-18T23:59", "2026-09-01T00:00"),
        window("2026-09-01T24:00", "2026-10-18T23:59"), { beginn: "2026-09-01T00:00" }, "x", window("2026-10-01T10:00", "2026-10-02T12:00")] },
      { ...COURSE, id: "c", belegfristen: "2026-09-01" },
      { ...COURSE, id: "d" },
    );
    expect(list.rejected).toEqual([]);
    expect(list.entries.map((e) => e.belegfristen)).toEqual([
      [
        { from: "2026-09-01", fromMinute: 0, until: "2026-10-18", untilMinute: 1439 },
        { from: "2027-03-01", fromMinute: 540, until: "2027-03-15", untilMinute: 720 },
      ],
      [{ from: "2026-10-01", fromMinute: 600, until: "2026-10-02", untilMinute: 720 }],
      [],
      [],
    ]);
  });
  it("reads `inoffiziell` hints each on its own; a broken one is left out, never the series", () => {
    const list = courses(
      {
        ...COURSE,
        inoffiziell: [
          { ab: "2026-11-23", beginn: "08:30" },
          { datum: "2026-11-30", ausfall: true },
          { datum: "2026-12-07", raum: "  HS 21 ", ende: "11:30" },
          { datum: "2026-12-07", ab: "2026-12-07", ausfall: true },
          { beginn: "08:30" },
          { datum: "2026-12-14" },
          { datum: "2026-12-14", ausfall: false },
          { datum: "2026-12-14", ausfall: "ja" },
          { datum: "2026-12-14", beginn: "8:30" },
          { datum: "2026-12-14", beginn: "10:00", ende: "09:00" },
          { datum: "14.12.2026", ausfall: true },
          { datum: "2026-12-14", raum: "", ende: "" },
          "x",
          { ab: "2027-01-11", raum: "Hörsaal 9", beginn: "10:00", ende: "12:00", wer: "?" },
        ],
      },
      { ...COURSE, id: "b", inoffiziell: { ab: "2026-11-23", beginn: "08:30" } },
      { ...COURSE, id: "c" },
    );
    expect(list.rejected).toEqual([]);
    expect(list.entries.map((e) => e.inoffiziell)).toEqual([
      [
        { from: "2026-11-23", startMinute: 510 },
        { day: "2026-11-30", cancelled: true },
        { day: "2026-12-07", room: "HS 21", endMinute: 690 },
        { from: "2027-01-11", room: "Hörsaal 9", startMinute: 600, endMinute: 720 },
      ],
      [],
      [],
    ]);
  });

  it("reads `bemerkung` as one line of at most 200 characters; an unusable one is ignored, never the series", () => {
    const list = courses(
      { ...COURSE, bemerkung: "  Übung\n im Hörsaal  " },
      { ...COURSE, id: "b", bemerkung: "x".repeat(250) },
      { ...COURSE, id: "c", bemerkung: 7 },
      { ...COURSE, id: "d", bemerkung: "   " },
      { ...COURSE, id: "e" },
    );
    expect(list.rejected).toEqual([]);
    expect(list.entries.map((e) => e.bemerkung?.length ?? null)).toEqual([16, 200, null, null, null]);
    expect(list.entries[0]?.bemerkung).toBe("Übung im Hörsaal");
  });

  it("reads `sprache` as one line of at most 40 characters; an unusable one is ignored, never the series", () => {
    const list = courses(
      { ...COURSE, sprache: "  englisch  " },
      { ...COURSE, id: "b", sprache: "x".repeat(60) },
      { ...COURSE, id: "c", sprache: 7 },
      { ...COURSE, id: "d", sprache: "   " },
      { ...COURSE, id: "e" },
    );
    expect(list.rejected).toEqual([]);
    expect(list.entries.map((e) => e.sprache?.length ?? null)).toEqual([8, 40, null, null, null]);
    expect(list.entries[0]?.sprache).toBe("englisch");
  });
});
