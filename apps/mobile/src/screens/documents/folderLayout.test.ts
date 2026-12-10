import { describe, expect, it } from "vitest";
import type { FolderContents, FolderRow, ItemEntry } from "../../state/documents";
import {
  changesByNeed, columnSplit, folderLayout, groupRuns, INLINE_FILES, inlineFolder, labelGroups, latestFirst, newsOffPage, pageEntryKeys, placeFacts,
  repeatsFirstRow, solutionsLast, untitledFirst,
} from "./folderLayout";

const TODAY = "2026-11-11";
const session = (id: string, date: string, files = 0, change: FolderRow["change"] = null, empty = files === 0) =>
  ({
    id, title: id, fileCount: files, newCount: 0, newVersionCount: 0, newItemCount: 0, textChangeCount: 0, change, empty,
    session: { date, startMinute: 615, endMinute: 705, endDate: null, topic: id },
  }) as FolderRow;
const folder = (id: string) => ({ id, title: id, fileCount: 2, change: null, session: null }) as unknown as FolderRow;
const NO_FACTS = { unread: null, joinUntil: null, freePlaces: null };
const item = (id: string, type: string, change: ItemEntry["change"] = null, facts: Partial<ItemEntry["facts"]> = {}) =>
  ({ id, type, title: id, change, facts: { ...NO_FACTS, ...facts } }) as ItemEntry;
const NEW = { id: "new:x", kind: "new", at: 0, units: [] } as const;

function contents(folders: FolderRow[], items: ItemEntry[], order: string[]): Pick<FolderContents, "order" | "folders" | "files" | "items"> {
  const kinds = new Map<string, "folder" | "item">([...folders.map((f) => [f.id, "folder"] as const), ...items.map((i) => [i.id, "item"] as const)]);
  return { folders, items, files: [], order: order.map((id) => ({ kind: kinds.get(id) ?? "item", id })) };
}

const shape = (layout: ReturnType<typeof folderLayout>) => ({
  list: layout.list.map((part) => (part.kind === "entry" ? part.entry.id : `${part.fold}:${part.folders.map((f) => f.id).join(",")}`)),
  places: layout.places.map((group) => `${group.type}:${group.items.map((i) => i.id).join(",")}${group.changes.length ? ` ${group.changes.join(",")}` : ""}`),
});

describe("folderLayout", () => {
  it("keeps material in ILIAS order and moves places to visit to the end, one group per kind", () => {
    const c = contents([folder("Vorlesung")], [item("Forum", "frm"), item("Zwischentest", "tst"), item("Gruppe 1", "grp"), item("Videos", "webr"),
      item("Gruppe 2", "grp"), item("Neues Ding", "xyz")], ["Forum", "Vorlesung", "Zwischentest", "Gruppe 1", "Videos", "Gruppe 2", "Neues Ding"]);
    expect(shape(folderLayout(c, TODAY))).toEqual({
      list: ["Vorlesung", "Zwischentest", "Videos", "Neues Ding"],
      places: ["frm:Forum", "grp:Gruppe 1,Gruppe 2"],
    });
  });

  it("names the changes waiting in a group, to see them when it is expanded", () => {
    const c = contents([], [item("Gruppe 1", "grp"), item("Gruppe 2", "grp", NEW)], ["Gruppe 1", "Gruppe 2"]);
    expect(shape(folderLayout(c, TODAY)).places).toEqual(["grp:Gruppe 1,Gruppe 2 new:x"]);
  });

  it("folds three or more empty past sessions at the first one's place, never one with files or a video, nor a new one", () => {
    const sessions = [session("S1", "2026-10-12", 2), session("S2", "2026-10-19"), session("S3", "2026-10-26"), session("S4", "2026-11-02", 0, NEW),
      session("S5", "2026-11-09"), session("S6", "2026-11-03", 0, null, false), session("S7", "2026-11-16")];
    const c = contents([folder("Übungen"), ...sessions], [], ["Übungen", "S1", "S2", "S3", "S4", "S5", "S6", "S7"]);
    expect(shape(folderLayout(c, TODAY)).list).toEqual(["Übungen", "S1", "past:S2,S3,S5", "S4", "S6", "S7"]);
  });

  it("folds three or more empty coming sessions after the next one, which stays a row", () => {
    const sessions = ["2026-11-11", "2026-11-18", "2026-11-25", "2026-12-02", "2026-12-09"].map((date, index) => session(`S${index + 1}`, date));
    const c = contents(sessions, [], sessions.map((s) => s.id));
    expect(shape(folderLayout(c, TODAY)).list).toEqual(["S1", "coming:S2,S3,S4,S5"]);
    expect(shape(folderLayout(contents(sessions.slice(0, 3), [], ["S1", "S2", "S3"]), TODAY)).list).toEqual(["S1", "S2", "S3"]);
  });

  it("folds three or more empty folders at the first one's place, keeping one with anything in it and one new or edited", () => {
    const empty = (id: string, more: Partial<FolderRow> = {}) =>
      ({ id, title: id, fileCount: 0, newCount: 0, newVersionCount: 0, newItemCount: 0, textChangeCount: 0, change: null, empty: true, unreadable: false, session: null, ...more }) as FolderRow;
    const folders = [folder("Folien"), empty("Forum", { empty: false }), empty("Daten"), empty("Videos"), empty("Neu", { change: NEW }), empty("Zusatz"), empty("Code")];
    const c = contents(folders, [], folders.map((f) => f.id));
    expect(shape(folderLayout(c, TODAY)).list).toEqual(["Folien", "Forum", "empty:Daten,Videos,Zusatz,Code", "Neu"]);
    const two = [empty("Daten"), empty("Videos"), empty("Neu", { change: NEW })];
    expect(shape(folderLayout(contents(two, [], two.map((f) => f.id)), TODAY)).list).toEqual(["Daten", "Videos", "Neu"]);
  });

  it("keeps two past sessions without files as rows", () => {
    const c = contents([session("S1", "2026-10-12"), session("S2", "2026-10-19"), session("S3", "2026-11-16")], [], ["S1", "S2", "S3"]);
    expect(shape(folderLayout(c, TODAY)).list).toEqual(["S1", "S2", "S3"]);
  });
});

describe("placeFacts", () => {
  it("adds up unread posts, finds the earliest day to join that is still ahead and counts groups with places", () => {
    const items = [item("F1", "frm", null, { unread: 2 }), item("F2", "frm", null, { unread: 1 }), item("G1", "grp", null, { joinUntil: "2026-11-01", freePlaces: 3 }),
      item("G2", "grp", null, { joinUntil: "2027-04-30", freePlaces: 0 }), item("G3", "grp", null, { joinUntil: "2027-04-28", freePlaces: 5 })];
    expect(placeFacts(items, TODAY)).toEqual({ unread: 3, joinUntil: "2027-04-28", withPlaces: 2 });
  });
});

describe("changesByNeed", () => {
  it("lists edits before new things, each newest first", () => {
    const change = (id: string, kind: "new" | "page" | "description", at: number) => ({ id, kind, at, units: [], moduleId: "m", folderId: "m", entry: null });
    expect(changesByNeed([change("a", "new", 30), change("b", "page", 10), change("c", "new", 40), change("d", "description", 20)]).map((c) => c.id)).toEqual(["d", "b", "c", "a"]);
  });
});

describe("inlineFolder", () => {
  const folder = { session: null, empty: false, unreadable: false, description: "", change: null };
  const inner = (files: number, extra: Partial<{ folders: number; items: number; page: number }> = {}) => ({
    files: Array.from({ length: files }, (_, i) => ({ id: `f${i}` })),
    folders: Array.from({ length: extra.folders ?? 0 }, (_, i) => ({ id: `d${i}` })),
    items: Array.from({ length: extra.items ?? 0 }, (_, i) => ({ id: `i${i}` })),
    page: Array.from({ length: extra.page ?? 0 }, () => ({ kind: "paragraph" })),
  }) as unknown as Parameters<typeof inlineFolder>[1];

  it("shows a small folder of files as its files under its name", () => {
    expect(inlineFolder(folder, inner(3))).toBe(true);
    expect(inlineFolder(folder, inner(INLINE_FILES))).toBe(true);
  });

  it("keeps a row for a big folder, one with more than files, a session, and one with something of its own to say", () => {
    expect(inlineFolder(folder, inner(INLINE_FILES + 1))).toBe(false);
    expect(inlineFolder(folder, inner(2, { folders: 1 }))).toBe(false);
    expect(inlineFolder(folder, inner(2, { items: 1 }))).toBe(false);
    expect(inlineFolder(folder, inner(2, { page: 1 }))).toBe(false);
    expect(inlineFolder(folder, inner(0))).toBe(false);
    expect(inlineFolder({ ...folder, description: "Bitte vorher lesen" }, inner(2))).toBe(false);
    expect(inlineFolder({ ...folder, change: { id: "new:1", kind: "new" } } as never, inner(2))).toBe(false);
    expect(inlineFolder({ ...folder, session: { date: "2026-10-12" } } as never, inner(2))).toBe(false);
    expect(inlineFolder(folder, null)).toBe(false);
  });
});

describe("groups of a folder's list", () => {
  const groups = [
    { key: "start", rows: 2 },
    { key: "Lösungen", label: "Lösungen", inline: true, rows: 3 },
    { key: "Folien", label: "Folien", inline: true, rows: 2 },
    { key: "after", rows: 4 },
  ];

  it("labels the folder's own rows once small folders carry their names, and leaves a list without them as it is", () => {
    expect(labelGroups(groups, "Übungsblätter").map((g) => g.label)).toEqual(["Übungsblätter", "Lösungen", "Folien", "Übungsblätter"]);
    const plain: { key: string; label?: string; inline?: boolean }[] = [{ key: "start" }];
    expect(labelGroups(plain, "Übungsblätter").map((g) => g.label)).toEqual([undefined]);
  });

  it("puts consecutive small folders in one run, to stand two to a line", () => {
    expect(groupRuns(groups).map((run) => run.map((g) => g.key))).toEqual([["start"], ["Lösungen", "Folien"], ["after"]]);
  });
});

describe("latestFirst", () => {
  const run = (...labels: (string | undefined)[]) => labels.map((label, i) => ({ key: String(i + 1), ...(label === undefined ? {} : { label }) }));
  const keys = (groups: { key: string }[]) => groups.map((g) => g.key);

  it("turns a numbered series, so the latest sheet is the first", () => {
    expect(keys(latestFirst(run("Übungsblatt 01", "Übungsblatt 02", "Übungsblatt 03", "Übungsblatt 10")))).toEqual(["4", "3", "2", "1"]);
    expect(keys(latestFirst(run("Woche 1 (Grundlagen)", "woche 2 (Vertiefung)")))).toEqual(["2", "1"]);
  });

  it("keeps ILIAS's order for anything else: other names, no number, numbers that don't rise, a single group", () => {
    // Two folders whose newest files happened to rise in date changed places (the eduVPN shot of B180, round 2).
    expect(keys(latestFirst(run("Vorlesungsfolien", "Übungen")))).toEqual(["1", "2"]);
    expect(keys(latestFirst(run("Übungsblatt 01", "Lösung 02", "Übungsblatt 03")))).toEqual(["1", "2", "3"]);
    expect(keys(latestFirst(run("Übungsblatt 03", "Übungsblatt 02")))).toEqual(["1", "2"]);
    expect(keys(latestFirst(run("Übungsblatt 01", "Übungsblatt 01")))).toEqual(["1", "2"]);
    expect(keys(latestFirst(run("Übungsblatt 01", undefined)))).toEqual(["1", "2"]);
    expect(keys(latestFirst(run("Übungsblatt 01")))).toEqual(["1"]);
  });
});

describe("repeatsFirstRow", () => {
  it("says when a group's label only repeats its first row", () => {
    expect(repeatsFirstRow("Übungsblatt 01", "Übungsblatt 01")).toBe(true);
    expect(repeatsFirstRow("ÜBUNGSBLATT 01 ", "Übungsblatt 01")).toBe(true);
    expect(repeatsFirstRow("Lösungen", "Lösung Übungsblatt 01")).toBe(false);
    expect(repeatsFirstRow(undefined, "Übungsblatt 01")).toBe(false);
    expect(repeatsFirstRow("Übungsblatt 01", undefined)).toBe(false);
  });
});

describe("untitledFirst", () => {
  it("drops the first group's label where it repeats the page's title, and only there", () => {
    const groups = [{ label: "Übungsblätter" }, { label: "Lösungen" }];
    expect(untitledFirst(groups, "Übungsblätter").map((g) => g.label)).toEqual([undefined, "Lösungen"]);
    // Another title, or none (a course's top folder, whose own rows are "Weitere"), keeps every label.
    expect(untitledFirst(groups, "Blätter").map((g) => g.label)).toEqual(["Übungsblätter", "Lösungen"]);
    expect(untitledFirst([{ label: "Weitere" }, { label: "Folien" }], null).map((g) => g.label)).toEqual(["Weitere", "Folien"]);
    // A later group with the title's name keeps it: groups stand between it and the head.
    expect(untitledFirst([{ label: "Lösungen" }, { label: "Übungsblätter" }], "Übungsblätter").map((g) => g.label)).toEqual(["Lösungen", "Übungsblätter"]);
  });
});

describe("solutionsLast", () => {
  it("puts the groups of solutions after the sheets they solve, the rest in their order", () => {
    const groups = [{ label: "Lösungen" }, { label: "Übungsblätter" }, { label: "Folien" }, { label: "Musterlösung Klausur" }];
    expect(solutionsLast(groups).map((g) => g.label)).toEqual(["Übungsblätter", "Folien", "Lösungen", "Musterlösung Klausur"]);
  });
});

describe("pageEntryKeys", () => {
  it("names a folder's own rows and the files of small folders shown under their names, not those behind a row", () => {
    const file = (id: string) => ({ id }) as FolderContents["files"][number];
    const small = { id: "small", title: "Folien", session: null, empty: false, unreadable: false, description: "", change: null } as unknown as FolderRow;
    const big = { ...small, id: "big", title: "Übungen" } as FolderRow;
    const inner = (files: string[]) => ({ folders: [], items: [], page: [], files: files.map(file) }) as unknown as FolderContents;
    const folders: Record<string, FolderContents> = { small: inner(["f2"]), big: inner(Array.from({ length: INLINE_FILES + 1 }, (_, i) => `b${i}`)) };
    const keys = pageEntryKeys({ folders: [small, big], files: [file("f1")], items: [item("probe", "tst", NEW)] }, (id) => folders[id] ?? null);
    expect([...keys].sort()).toEqual(["file:f1", "file:f2", "folder:big", "folder:small", "item:probe"]);
    expect(keys.has("file:b0")).toBe(false);
  });
});

describe("newsOffPage", () => {
  const change = (kind: "new" | "description" | "page", entry: { kind: "file" | "folder" | "item"; id: string } | null, units = kind === "description" ? 1 : 0) =>
    ({ kind, units: Array(units).fill({ kind: "paragraph", parts: [] }), entry: entry ? { kind: entry.kind, row: { id: entry.id, iliasUrl: "https://ilias.example.org/x" } } : null }) as Parameters<
      typeof newsOffPage
    >[0][number];
  const keys = new Set(["item:probe", "folder:folien", "file:f1"]);

  it("leaves out what the Unterlagen show as a row with its mark (review o4: Probe-Zwischentest stood in both lists)", () => {
    const news = newsOffPage(
      [change("new", { kind: "item", id: "probe" }), change("description", { kind: "folder", id: "folien" }), change("new", { kind: "item", id: "forum" })],
      [{ id: "f1" }, { id: "inner" }],
      keys,
    );
    expect(news.changes.map((c) => c.entry?.row.id)).toEqual(["forum"]);
    expect(news.files.map((f) => f.id)).toEqual(["inner"]);
  });

  it("keeps the Kursseite's edit and a folder's changed page text, which no row shows", () => {
    const news = newsOffPage([change("page", null), change("page", { kind: "folder", id: "folien" })], [], keys);
    expect(news.changes).toHaveLength(2);
  });

  it("keeps an edit of several places, which the row shows only the first of, and a new object its row can't open", () => {
    const linkless = change("new", { kind: "item", id: "probe" });
    if (linkless.entry?.kind === "item") linkless.entry = { ...linkless.entry, row: { ...linkless.entry.row, iliasUrl: null } };
    const news = newsOffPage([change("description", { kind: "folder", id: "folien" }, 2), linkless], [], keys);
    expect(news.changes).toHaveLength(2);
  });
});

describe("columnSplit", () => {
  it("breaks at the half, the longer column first", () => {
    expect(columnSplit(Array.from({ length: 6 }, () => 1))).toBe(3);
    expect(columnSplit(Array.from({ length: 7 }, () => 1))).toBe(4);
  });

  it("evens the columns by the rows' heights", () => {
    expect(columnSplit([2, 1, 1, 1])).toBe(2);
    expect(columnSplit([1, 1, 1, 1, 1.1, 1.1, 1.1])).toBe(4);
  });
});
