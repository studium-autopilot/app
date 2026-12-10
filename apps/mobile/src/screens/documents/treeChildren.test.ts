import { describe, expect, it } from "vitest";
import { course, file, folder, item, session } from "./testing/tree";
import { ordered, treeChildren, type TreeChild } from "./treeChildren";

const TODAY = "2026-11-16";
const names = (children: readonly TreeChild[]) =>
  children.map((child) =>
    child.kind === "folder" ? child.folder.id : child.kind === "file" ? child.file.id : child.kind === "item" ? child.item.id : child.kind === "sessions" ? `sessions(${child.folders.length})` : child.kind,
  );

describe("treeChildren", () => {
  it("keeps ILIAS's order and puts every session into one node at the first one's place, by date", () => {
    const innerOf = course({
      root: {
        self: folder("root"),
        folders: [folder("Organisatorisches"), session("S2", "2026-10-19"), session("S1", "2026-10-12"), folder("Folien")],
        files: [file("Formelsammlung")],
        items: [item("Probe-Zwischentest", "tst")],
      },
      Organisatorisches: { self: folder("Organisatorisches"), files: [file("Plan")] },
      Folien: { self: folder("Folien"), files: [file("Folien 1")] },
    });
    const children = treeChildren(innerOf("root")!, TODAY, innerOf);
    expect(names(children)).toEqual(["Organisatorisches", "sessions(2)", "Folien", "Formelsammlung", "Probe-Zwischentest"]);
    const sessions = children.find((child) => child.kind === "sessions");
    expect(sessions?.kind === "sessions" && sessions.folders.map((f) => f.id)).toEqual(["S1", "S2"]);
  });

  it("puts places, empty folders and files gone from ILIAS into the last node, Weiteres", () => {
    const innerOf = course({
      root: {
        self: folder("root"),
        folders: [folder("Leer", { empty: true, fileCount: 0 }), folder("Folien")],
        files: [file("Alt", { removedInIlias: true }), file("Skript")],
        items: [item("Forum", "frm")],
      },
      Folien: { self: folder("Folien"), files: [file("Folien 1")] },
    });
    const children = treeChildren(innerOf("root")!, TODAY, innerOf);
    expect(names(children)).toEqual(["Folien", "Skript", "rare"]);
    const rare = children.at(-1);
    expect(rare?.kind === "rare" && [rare.rare.empty.length, rare.rare.removed.length, rare.rare.places.length]).toEqual([1, 1, 1]);
  });

  it("says why a folder shows nothing: not read yet, empty, or read in a way the app doesn't know", () => {
    const innerOf = course({
      pending: { self: folder("pending", { pending: true, fileCount: 0 }) },
      empty: { self: folder("empty", { fileCount: 0 }) },
      odd: { self: folder("odd", { unreadable: true }), files: [file("x")] },
    });
    expect(treeChildren(innerOf("pending")!, TODAY, innerOf)).toEqual([{ kind: "note", note: "pending", url: null }]);
    expect(treeChildren(innerOf("empty")!, TODAY, innerOf)).toEqual([{ kind: "note", note: "empty", url: null }]);
    expect(names(treeChildren(innerOf("odd")!, TODAY, innerOf))).toEqual(["note", "x"]);
  });

  it("shows a folder's own page text first, unless the caller shows it otherwise (the module's Kursseite)", () => {
    const innerOf = course({ root: { self: folder("root"), files: [file("a")] } });
    const contents = { ...innerOf("root")!, page: [{ kind: "paragraph" as const, lines: ["Hallo"] }] };
    expect(names(treeChildren(contents, TODAY, innerOf))).toEqual(["page", "a"]);
    expect(names(treeChildren(contents, TODAY, innerOf, false))).toEqual(["a"]);
  });

  it("keeps the page's row while an edit that emptied it isn't seen, also in a folder now empty", () => {
    const innerOf = course({ root: { self: folder("root", { textChangeCount: 1, fileCount: 0 }) } });
    const removed = { id: "page:root", kind: "page" as const, at: 0, units: [] };
    const contents = { ...innerOf("root")!, pageChange: removed };
    expect(treeChildren(contents, TODAY, innerOf)).toEqual([{ kind: "page", folderId: "root" }, { kind: "note", note: "empty", url: null }]);
    expect(treeChildren(innerOf("root")!, TODAY, innerOf)).toEqual([{ kind: "note", note: "empty", url: null }]);
  });
});

describe("ordered", () => {
  const f = (id: string): TreeChild => ({ kind: "folder", folder: folder(id) });
  const d = (id: string): TreeChild => ({ kind: "file", file: file(id) });
  const i = (id: string): TreeChild => ({ kind: "item", item: item(id, "tst") });

  it("turns a numbered series of folders latest first, and leaves other runs in ILIAS's order", () => {
    expect(names(ordered([f("Übungsblatt 01"), f("Übungsblatt 02"), f("Übungsblatt 03"), d("Skript")]))).toEqual(["Übungsblatt 03", "Übungsblatt 02", "Übungsblatt 01", "Skript"]);
    expect(names(ordered([f("Folien"), f("Übungen"), d("Skript")]))).toEqual(["Folien", "Übungen", "Skript"]);
  });

  it("puts the solutions after the sheets they solve, before the material that opens ILIAS", () => {
    expect(names(ordered([f("Lösungen"), d("Blatt 1"), d("Blatt 2"), i("Test")]))).toEqual(["Blatt 1", "Blatt 2", "Lösungen", "Test"]);
    expect(names(ordered([f("Folien"), f("Musterlösungen"), f("Übungen")]))).toEqual(["Folien", "Übungen", "Musterlösungen"]);
  });
});
