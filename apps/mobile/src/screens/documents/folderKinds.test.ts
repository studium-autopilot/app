import { describe, expect, it } from "vitest";
import type { FileRow, FolderContents, FolderRow, ItemEntry } from "../../state/documents";
import { folderLayout } from "./folderLayout";
import { folderKinds, hasRare, shelfName } from "./folderKinds";

// Wednesday of the plan week 09.–15.11.
const TODAY = "2026-11-11";
const session = (id: string, date: string, files = 0) =>
  ({
    id, title: id, fileCount: files, newCount: 0, newVersionCount: 0, newItemCount: 0, textChangeCount: 0, change: null, empty: files === 0,
    session: { date, startMinute: 615, endMinute: 705, endDate: null, topic: `Sitzung ${id}: Thema` },
  }) as FolderRow;
const folder = (id: string, empty = false) =>
  ({ id, title: id, fileCount: empty ? 0 : 2, newCount: 0, newVersionCount: 0, newItemCount: 0, textChangeCount: 0, change: null, empty, unreadable: false, session: null }) as FolderRow;
const file = (id: string, removedInIlias = false) => ({ id, title: id, removedInIlias }) as FileRow;
const NO_FACTS = { unread: null, joinUntil: null, freePlaces: null };
const item = (id: string, type: string) => ({ id, type, title: id, change: null, facts: NO_FACTS }) as unknown as ItemEntry;

function contents(folders: FolderRow[], files: FileRow[], items: ItemEntry[], order: string[]): Pick<FolderContents, "order" | "folders" | "files" | "items"> {
  const kinds = new Map<string, "folder" | "file" | "item">([
    ...folders.map((f) => [f.id, "folder"] as const),
    ...files.map((f) => [f.id, "file"] as const),
    ...items.map((i) => [i.id, "item"] as const),
  ]);
  return { folders, files, items, order: order.map((id) => ({ kind: kinds.get(id) ?? "item", id })) };
}

describe("a folder with nothing to open in it", () => {
  const inner = (folders: FolderRow[], files: FileRow[], items: ItemEntry[]) => ({ folders, files, items });
  const rare = (folders: FolderRow[], innerOf: (id: string) => ReturnType<typeof inner> | null) => {
    const c = contents(folders, [], [], folders.map((f) => f.id));
    return folderKinds(c, folderLayout(c, TODAY, innerOf), innerOf).rare.empty.map((f) => f.id);
  };
  // ILIAS doesn't call it empty: it holds a sentence of the teacher's, and no file, folder or object.
  const textOnly = { ...folder("Tutorium 5"), fileCount: 0 };

  it("stands behind Weiteres when it holds only a line of text, as an empty one does", () => {
    expect(rare([folder("Folien"), textOnly, folder("leer", true)], () => inner([], [], []))).toEqual(["Tutorium 5", "leer"]);
  });

  it("stays a row with something to open in it, while it isn't read, or with something new or edited about it", () => {
    expect(rare([textOnly], () => inner([], [], [item("Abgabe", "exc")]))).toEqual([]);
    expect(rare([textOnly], () => inner([folder("Unterordner")], [], []))).toEqual([]);
    expect(rare([textOnly], () => null)).toEqual([]);
    expect(rare([{ ...textOnly, pending: true }], () => inner([], [], []))).toEqual([]);
    expect(rare([{ ...textOnly, textChangeCount: 1 }], () => inner([], [], []))).toEqual([]);
    expect(rare([{ ...textOnly, change: { id: "c", kind: "new", units: [], at: 0 } } as FolderRow], () => inner([], [], []))).toEqual([]);
  });

  it("is told from its row alone where nothing can look inside", () => {
    const c = contents([textOnly, folder("leer", true)], [], [], ["Tutorium 5", "leer"]);
    expect(folderKinds(c, folderLayout(c, TODAY)).rare.empty.map((f) => f.id)).toEqual(["leer"]);
  });
});

const shapeOf = (c: ReturnType<typeof contents>) => {
  const shelves = folderKinds(c, folderLayout(c, TODAY));
  return {
    sessions: shelves.sessions.map((f) => f.id),
    shelf: shelves.shelf.map((part) => (part.kind === "entry" ? part.entry.id : `${part.fold}:${part.folders.map((f) => f.id).join(",")}`)),
    label: shelves.shelfLabel,
    items: shelves.items.map((i) => i.id),
    places: shelves.rare.places.map((group) => group.type),
    empty: shelves.rare.empty.map((f) => f.id),
    removed: shelves.rare.removed.map((f) => f.id),
    rare: hasRare(shelves.rare),
  };
};

describe("folderKinds", () => {
  it("parts a folder into sessions, folders before files, and what opens ILIAS, each in ILIAS order", () => {
    const c = contents(
      [folder("Vorlesungsfolien"), session("2", "2026-10-19", 1), session("6", "2026-11-09", 1), folder("Übungsblätter"), session("7", "2026-11-16")],
      [file("Formelsammlung")],
      [item("Abgabe", "exc"), item("Forum", "frm"), item("Probe", "webr")],
      ["Vorlesungsfolien", "Formelsammlung", "2", "6", "7", "Übungsblätter", "Abgabe", "Forum", "Probe"],
    );
    expect(shapeOf(c)).toEqual({
      sessions: ["2", "6", "7"],
      shelf: ["Vorlesungsfolien", "Übungsblätter", "Formelsammlung"],
      label: "Ordner und Dateien",
      items: ["Abgabe", "Probe"],
      places: ["frm"],
      empty: [],
      removed: [],
      rare: true,
    });
  });

  it("keeps what a student rarely needs apart: an empty folder, also a single one, and a file ILIAS no longer lists", () => {
    const c = contents([folder("Folien"), folder("Tutorium 4", true)], [file("Skript"), file("Alte Fassung", true)], [], ["Folien", "Tutorium 4", "Skript", "Alte Fassung"]);
    expect(shapeOf(c)).toEqual({ sessions: [], shelf: ["Folien", "Skript"], label: "Ordner und Dateien", items: [], places: [], empty: ["Tutorium 4"], removed: ["Alte Fassung"], rare: true });
    expect(shapeOf(contents([folder("Folien")], [], [], ["Folien"])).rare).toBe(false);
  });

  it("hands every session to the tiles, the quiet ones too, and every empty folder to the rare ones", () => {
    const past = ["a", "b", "c"].map((id, i) => session(id, `2026-10-0${i + 1}`));
    const coming = ["x", "y", "z"].map((id, i) => session(id, `2026-11-2${i + 3}`));
    const empties = ["E1", "E2", "E3"].map((id) => folder(id, true));
    const c = contents([...past, session("now", "2026-11-09", 2), session("next", "2026-11-19"), ...coming, ...empties], [], [], [
      ...past.map((f) => f.id), "now", "next", ...coming.map((f) => f.id), ...empties.map((f) => f.id),
    ]);
    expect(shapeOf(c)).toEqual({
      sessions: ["a", "b", "c", "now", "next", "x", "y", "z"],
      shelf: [],
      label: null,
      items: [],
      places: [],
      empty: ["E1", "E2", "E3"],
      removed: [],
      rare: true,
    });
  });

  it("names a shelf of files alone, and none when only sessions are left", () => {
    expect(shapeOf(contents([], [file("Skript")], [], ["Skript"])).label).toBe("Dateien");
    expect(shapeOf(contents([session("1", "2026-11-02", 1)], [], [], ["1"])).label).toBeNull();
  });
});

describe("shelfName", () => {
  it("names a group of rows by what it holds", () => {
    expect(shelfName(true, true)).toBe("Ordner und Dateien");
    expect(shelfName(true, false)).toBe("Ordner");
    expect(shelfName(false, true)).toBe("Dateien");
    expect(shelfName(false, false)).toBeNull();
  });
});
