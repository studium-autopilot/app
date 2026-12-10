import { addDays } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { autoOpen, AUTO_ROWS, chosenFiles, fileFolders, flattenTree, folderKey, hiddenNew, keptOpen, newCount, pathTo, seenChanges, sessionNodes, sessionsKey, type TreeInput, type TreeRow } from "./treeModel";
import { course, file, folder, session } from "./testing/tree";

const TODAY = "2026-11-16";
const keys = (rows: readonly TreeRow[]) => rows.map((row) => `${"  ".repeat(row.depth)}${row.key}`);

/** A course of 7 sessions, slides, sheets with solutions, and a recordings folder of `recordings` files. */
function s100(news: { slides?: boolean; recordings?: number; sheet?: boolean } = {}) {
  const fresh = (yes: boolean | undefined) => (yes ? { state: "new" as const } : {});
  // Mondays from 12.10.: S6 is today's, S7 next week's.
  const sessions = Array.from({ length: 7 }, (_, i) => session(`S${i + 1}`, addDays("2026-10-12", 7 * i)));
  const recordings = Array.from({ length: news.recordings ?? 0 }, (_, i) => file(`Aufnahme ${i + 1}`, { extension: "mp4", state: "new", modifiedOn: "2026-11-15" }));
  const count = (yes: boolean | undefined) => (yes ? 1 : 0);
  const innerOf = course({
    "module:S100": {
      self: folder("module:S100", { newCount: count(news.slides) + count(news.sheet) + recordings.length }),
      folders: [...sessions, folder("Vorlesungsfolien", { newCount: count(news.slides) }), folder("Übungsblätter", { newCount: count(news.sheet) }), folder("Aufnahmen", { newCount: recordings.length })],
      files: [file("Formelsammlung")],
    },
    ...Object.fromEntries(sessions.map((s) => [s.id, { self: s, files: [file(`Folien ${s.id}`)] }])),
    Vorlesungsfolien: { self: folder("Vorlesungsfolien"), files: [file("Folien 3", { ...fresh(news.slides), modifiedOn: "2026-11-15" }), file("Folien 2"), file("Folien 1")] },
    Übungsblätter: { self: folder("Übungsblätter"), folders: [folder("Lösungen", { newCount: count(news.sheet) })], files: [file("Blatt 1"), file("Blatt 2")] },
    Lösungen: { self: folder("Lösungen"), files: [file("Lösung 1", fresh(news.sheet))] },
    Aufnahmen: { self: folder("Aufnahmen", { fileCount: recordings.length }), files: recordings },
  });
  const input: TreeInput = { root: innerOf("module:S100")!, today: TODAY, innerOf, coursePage: true, own: true };
  const where = fileFolders(input.root, innerOf);
  const newFiles = [...where.keys()].flatMap((id) => {
    const contents = innerOf(where.get(id)!)!;
    const row = contents.files.find((f) => f.id === id)!;
    return row.state === "new" ? [{ file: row, folderId: contents.folder.id }] : [];
  });
  return { input, innerOf, news: { files: newFiles, changes: [] } };
}

describe("the module's Unterlagen tree", () => {
  it("starts with the Kursseite, then ILIAS's order, the own files before Weiteres; closed, nothing below the folders", () => {
    const { input } = s100();
    expect(keys(flattenTree(input, () => false))).toEqual(["coursePage", "sessions:module:S100", "folder:Vorlesungsfolien", "folder:Übungsblätter", "folder:Aufnahmen", "file:Formelsammlung", "own"]);
  });

  it("opens a folder in place, its rows one level in, a session through Sitzungen and Alle 7 Sitzungen", () => {
    const { input } = s100();
    const open = new Set([sessionsKey("module:S100"), folderKey("Übungsblätter")]);
    const rows = flattenTree(input, (key) => open.has(key));
    expect(keys(rows).slice(1, 9)).toEqual([
      "sessions:module:S100",
      "  folder:S6",
      "  allSessions:module:S100",
      "folder:Vorlesungsfolien",
      "folder:Übungsblätter",
      "  file:Blatt 1",
      "  file:Blatt 2",
      "  folder:Lösungen",
    ]);
  });

  it("opens the folders of something new by themselves, down from the root, and nothing else", () => {
    const { input, news } = s100({ sheet: true });
    const open = autoOpen(input, news);
    expect([...open]).toEqual([folderKey("Übungsblätter"), folderKey("Lösungen")]);
    const rows = flattenTree(input, (key) => open.has(key));
    expect(hiddenNew(rows, news.files.map(({ file }) => file))).toBe(false);
  });

  it("opens what a student reads first and stops at about 12 rows: the recordings stay closed and Alle … leads (decision 2)", () => {
    const { input, news } = s100({ slides: true, recordings: 20 });
    const open = autoOpen(input, news);
    expect(open.has(folderKey("Vorlesungsfolien"))).toBe(true);
    expect(open.has(folderKey("Aufnahmen"))).toBe(false);
    expect(hiddenNew(flattenTree(input, (key) => open.has(key)), news.files.map(({ file }) => file))).toBe(true);
  });

  it("opens the first folder whatever it holds, so the first new thing is in sight, and nothing after it past the budget", () => {
    const alone = s100({ recordings: AUTO_ROWS + 3 });
    expect([...autoOpen(alone.input, alone.news)]).toEqual([folderKey("Aufnahmen")]);
    const both = s100({ recordings: AUTO_ROWS + 3, sheet: true });
    expect([...autoOpen(both.input, both.news)]).toEqual([folderKey("Übungsblätter"), folderKey("Lösungen")]);
    expect([...autoOpen(both.input, both.news, 3)]).toEqual([folderKey("Übungsblätter")]);
  });

  it("finds a session's folder through its parent's Sitzungen", () => {
    const { input } = s100();
    expect(pathTo(input, "S3")).toEqual([sessionsKey("module:S100"), folderKey("S3")]);
    expect(pathTo(input, "Lösungen")).toEqual([folderKey("Übungsblätter"), folderKey("Lösungen")]);
    expect(pathTo(input, "module:S100")).toEqual([]);
    expect(pathTo(input, "elsewhere")).toBeNull();
  });

  it("counts on the switch what is tinted inside: new files and versions, new objects, edited texts", () => {
    expect(newCount(folder("m", { newCount: 2, newVersionCount: 1, newItemCount: 1, textChangeCount: 1 }))).toBe(5);
    expect(newCount(folder("m"))).toBe(0);
  });
});

describe("sessionNodes", () => {
  it("shows the session to open now and every one with something new, and counts them all", () => {
    const sessions = [
      session("S1", "2026-10-12", { newCount: 1 }),
      session("S2", "2026-10-19"),
      session("S3", "2026-11-16"),
      session("S4", "2026-11-23", { fileCount: 0 }),
    ];
    expect(sessionNodes(sessions, TODAY)).toEqual({ shown: [sessions[0], sessions[2]], all: 4 });
  });

  it("lists one or two sessions without a page of them", () => {
    const sessions = [session("S1", "2026-10-12"), session("S2", "2026-10-19")];
    expect(sessionNodes(sessions, TODAY)).toEqual({ shown: sessions, all: null });
  });
});

describe("what an open folder shows the student", () => {
  const fresh = { id: "new:Neu", kind: "new" as const, at: 0, units: [] };
  const slides = file("Folien 1", { state: "new" });
  const input = () => {
    const innerOf = course({
      root: { self: folder("root", { newCount: 1 }), folders: [folder("Übungen", { newCount: 1 })] },
      Übungen: { self: folder("Übungen"), folders: [folder("Neu", { change: fresh, newCount: 1 })] },
      Neu: { self: folder("Neu", { change: fresh }), files: [slides] },
    });
    const value: TreeInput = { root: innerOf("root")!, today: TODAY, innerOf, coursePage: false, own: false };
    return value;
  };

  it("sees a new folder that opened by itself, as one opened by hand, and not one that stays closed", () => {
    const auto = autoOpen(input(), { files: [{ file: slides, folderId: "Neu" }], changes: [] });
    expect([...auto]).toEqual([folderKey("Übungen"), folderKey("Neu")]);
    const rows = flattenTree(input(), (key) => auto.has(key));
    expect(rows.find((row) => row.key === folderKey("Neu"))).toMatchObject({ open: true, seen: "new:Neu" });
    expect(seenChanges(rows)).toEqual(["new:Neu"]);
    const closed = flattenTree(input(), (key) => key === folderKey("Übungen"));
    expect(closed.find((row) => row.key === folderKey("Neu"))).toMatchObject({ open: false, seen: null });
    expect(seenChanges(closed)).toEqual([]);
  });
});

describe("chosenFiles", () => {
  it("keeps every selected file, also one whose folder was closed or the search hides, and drops one no longer there", () => {
    const files = new Map([file("Folien 1"), file("Blatt 2")].map((one) => [one.id, one]));
    const chosen = chosenFiles(new Set(["Blatt 2", "gone", "Folien 1"]), (id) => files.get(id) ?? null);
    expect(chosen.map((one) => one.id)).toEqual(["Blatt 2", "Folien 1"]);
  });
});

describe("keptOpen", () => {
  it("keeps the first folders that opened by themselves while the page is shown, and opens nothing a refresh adds meanwhile", () => {
    const { input, news } = s100({ slides: true });
    const first = keptOpen(null, autoOpen(input, news));
    expect([...(first ?? [])]).toEqual([folderKey("Vorlesungsfolien")]);
    // A refresh brings twenty recordings and a sheet: they stay closed and tinted, within the first visit's budget.
    const more = s100({ slides: true, recordings: 20, sheet: true });
    expect(keptOpen(first, autoOpen(more.input, more.news))).toBe(first);
    // Nothing new at first (the documents still loading), then news: those open.
    expect(keptOpen(keptOpen(null, new Set()), autoOpen(input, news))).toEqual(new Set([folderKey("Vorlesungsfolien")]));
  });
});
