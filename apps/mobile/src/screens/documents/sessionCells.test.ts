import { describe, expect, it } from "vitest";
import type { FolderRow } from "../../state/documents";
import { sessionCells, sessionFolderAt, sessionShelf } from "./sessionCells";

// Wednesday; the plan week runs Mo 09.11. to So 15.11.
const TODAY = "2026-11-11";
const session = (id: string, date: string, files = 0, fresh = 0, endDate: string | null = null) =>
  ({ id, title: id, fileCount: files, newCount: fresh, newVersionCount: 0, empty: files === 0, change: null, session: { date, startMinute: 615, endMinute: 705, endDate, topic: id } }) as FolderRow;
const folder = (id: string) => ({ id, title: id, fileCount: 4, newCount: 0, newVersionCount: 0, session: null }) as unknown as FolderRow;

describe("sessionCells", () => {
  it("puts a course's sessions in date order, says which have files, what is new and what is still to come", () => {
    const cells = sessionCells([session("3", "2026-11-09", 0), session("1", "2026-10-26", 3), session("2", "2026-11-02", 2, 1), session("4", "2026-11-16"), folder("Übung")], TODAY);
    expect(cells.map((c) => [c.folder.id, c.state, c.now])).toEqual([
      ["1", "files", false],
      ["2", "new", false],
      ["3", "empty", true],
      ["4", "coming", false],
    ]);
  });

  it("lists every session, also a single one", () => {
    expect(sessionCells([session("1", "2026-10-26", 3), folder("Übung")], TODAY).map((c) => c.folder.id)).toEqual(["1"]);
  });

  it("counts today's session without files as still to come", () => {
    expect(sessionCells([session("1", "2026-10-28", 1), session("2", "2026-11-04", 1), session("3", TODAY)], TODAY)[2]?.state).toBe("coming");
  });

  it("never shows a past session the sync hasn't read yet as one without files", () => {
    const unread = { ...session("2", "2026-11-02"), empty: false, pending: true };
    expect(sessionCells([session("1", "2026-10-26", 1), unread, session("3", "2026-11-09")], TODAY).map((c) => c.state)).toEqual(["files", "coming", "empty"]);
  });

  it("frames next week's sessions on a weekend, as the week grid shows that week", () => {
    expect(sessionCells([session("1", "2026-11-09", 1), session("2", "2026-11-16"), session("3", "2026-11-23")], "2026-11-14").map((c) => c.now)).toEqual([false, true, false]);
  });
});

describe("sessionShelf", () => {
  // Fourteen weekly sessions from Mo 12.10.; the plan week's is the fifth (09.11.), with files up to it.
  const DAYS = ["10-12", "10-19", "10-26", "11-02", "11-09", "11-16", "11-23", "11-30", "12-07", "12-14", "12-21", "01-11", "01-18", "01-25"];
  const term = (today: string, withFiles = 5) => sessionCells(DAYS.map((day, i) => session(String(i + 1), `${i < 11 ? 2026 : 2027}-${day}`, i < withFiles ? 2 : 0)), today);
  const shelf = (today: string, withFiles = 5) => {
    const { rows, all, news } = sessionShelf(term(today, withFiles), today);
    return { rows: rows.map((cell) => cell.folder.id), all, news };
  };

  it("names the session whose Unterlagen a student opens now, and counts all of them for the row that opens their page", () => {
    expect(shelf(TODAY)).toEqual({ rows: ["5"], all: 14, news: false });
  });

  it("names the latest one with Unterlagen while this week's has nothing yet, never an empty week", () => {
    // In the sixth session's week (16.11.) it is still empty.
    expect(shelf("2026-11-18").rows).toEqual(["5"]);
    // The Christmas break, and after the semester.
    expect(shelf("2026-12-30").rows).toEqual(["5"]);
    expect(shelf("2027-03-01").rows).toEqual(["5"]);
  });

  it("doesn't name a later session whose Unterlagen are already there: they are for a week to come", () => {
    expect(shelf("2026-10-14").rows).toEqual(["1"]);
  });

  it("names none before the first Unterlagen", () => {
    expect(shelf(TODAY, 0)).toEqual({ rows: [], all: 14, news: false });
  });

  it("says when something is new in a session only the row of all leads to", () => {
    const cells = term(TODAY).map((cell) => (cell.folder.id === "9" ? { ...cell, folder: { ...cell.folder, change: { id: "c", kind: "description", units: [], at: 0 } } as FolderRow } : cell));
    expect(sessionShelf(cells, TODAY).news).toBe(true);
    const fresh = sessionCells(DAYS.map((day, i) => session(String(i + 1), `${i < 11 ? 2026 : 2027}-${day}`, i < 5 ? 2 : 0, i === 4 ? 1 : 0)), TODAY);
    // New in the session that is a row: that row says it.
    expect(sessionShelf(fresh, TODAY).news).toBe(false);
  });

  it("lists a course's one or two sessions and needs no row for all", () => {
    expect(sessionShelf(term(TODAY).slice(0, 2), TODAY)).toMatchObject({ all: null, news: false });
    expect(sessionShelf(term(TODAY).slice(0, 2), TODAY).rows.map((cell) => cell.folder.id)).toEqual(["1", "2"]);
    expect(sessionShelf([], TODAY)).toEqual({ rows: [], all: null, news: false });
  });
});

describe("sessionFolderAt", () => {
  const at = (id: string, date: string, startMinute: number | null) => ({ ...session(id, date, 1), session: { date, startMinute, endMinute: null, endDate: null, topic: id } }) as FolderRow;

  it("finds the ILIAS session of a timetable session, ILIAS's 10:15 for the timetable's 10:00", () => {
    const folders = [at("Sitzung 5", "2026-11-09", 615), at("Sitzung 6", "2026-11-16", 615), folder("Übung")];
    expect(sessionFolderAt(folders, "2026-11-16", 600)?.id).toBe("Sitzung 6");
  });

  it("takes the nearest of a day's sessions and none that starts over half an hour apart", () => {
    const folders = [at("Vorlesung", "2026-11-16", 615), at("Übung", "2026-11-16", 855)];
    expect(sessionFolderAt(folders, "2026-11-16", 840)?.id).toBe("Übung");
    expect(sessionFolderAt(folders, "2026-11-16", 720)).toBeNull();
  });

  it("leaves a tie unresolved rather than guess", () => {
    expect(sessionFolderAt([at("A", "2026-11-16", 600), at("B", "2026-11-16", 640)], "2026-11-16", 620)).toBeNull();
  });

  it("takes a session without a time only when it is the day's only one", () => {
    expect(sessionFolderAt([at("Blockseminar", "2026-11-16", null)], "2026-11-16", 540)?.id).toBe("Blockseminar");
    expect(sessionFolderAt([at("A", "2026-11-16", null), at("B", "2026-11-16", null)], "2026-11-16", 540)).toBeNull();
  });
});
