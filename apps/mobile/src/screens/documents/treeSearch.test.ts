import { describe, expect, it } from "vitest";
import { course, file, folder, item, session } from "./testing/tree";
import type { TreeInput, TreeRow } from "./treeModel";
import { searchTree, searchWords } from "./treeSearch";

const TODAY = "2026-11-16";
const keys = (rows: readonly TreeRow[]) => rows.map((row) => `${"  ".repeat(row.depth)}${row.key}${"open" in row && row.open ? " (open)" : ""}`);

function s100(): TreeInput {
  const sessions = ["2026-10-12", "2026-10-19", "2026-10-26", "2026-11-02"].map((date, i) => session(`S${i + 1}`, date));
  const innerOf = course({
    root: {
      self: folder("root"),
      folders: [folder("Übungsblätter"), folder("Leer", { empty: true, fileCount: 0 }), ...sessions],
      files: [file("Formelsammlung"), file("Alte Übung", { removedInIlias: true })],
      items: [item("Abgabe Übungsblatt 4", "exc"), item("Fragen zur Übung", "frm")],
    },
    Übungsblätter: { self: folder("Übungsblätter"), folders: [folder("Lösungen")], files: [file("Übungsblatt 1"), file("Übungsblatt 2")] },
    Lösungen: { self: folder("Lösungen"), files: [file("Lösung Übungsblatt 1")] },
    ...Object.fromEntries(sessions.map((s, i) => [s.id, { self: { ...s, title: `Sitzung ${i + 1}` }, files: [file(`Folien Sitzung ${i + 1}`)] }])),
  });
  return { root: innerOf("root")!, today: TODAY, innerOf, coursePage: true, own: true };
}

describe("searchTree", () => {
  it("finds every word typed in a title, folded as the document search folds (ubung finds Übung), under its open folders", () => {
    expect(keys(searchTree(s100(), "ubung 1", () => false))).toEqual([
      "folder:Übungsblätter (open)",
      "  file:Übungsblatt 1",
      "  folder:Lösungen (open)",
      "    file:Lösung Übungsblatt 1",
    ]);
  });

  it("finds a session that Sitzungen doesn't show, under Sitzungen", () => {
    expect(keys(searchTree(s100(), "Folien Sitzung 1", () => false))).toEqual(["sessions:root (open)", "  folder:S1 (open)", "    file:Folien Sitzung 1"]);
  });

  it("finds ILIAS objects and what Weiteres holds, but not the Kursseite or the own files", () => {
    expect(keys(searchTree(s100(), "übung", () => false))).toEqual([
      "folder:Übungsblätter (open)",
      "  file:Übungsblatt 1",
      "  file:Übungsblatt 2",
      "  folder:Lösungen (open)",
      "    file:Lösung Übungsblatt 1",
      "item:Abgabe Übungsblatt 4",
      "item:Fragen zur Übung",
      "file:Alte Übung",
    ]);
  });

  it("holds the folders on the way to a match open, so a tap can't close them, and a found folder toggles as ever", () => {
    const rows = searchTree(s100(), "Folien Sitzung 1", () => false);
    expect(rows.flatMap((row) => (row.kind === "folder" || row.kind === "sessions" ? [[row.key, row.fixed]] : []))).toEqual([
      ["sessions:root", true],
      ["folder:S1", true],
    ]);
    expect(searchTree(s100(), "lösungen", () => false).map((row) => [row.key, "fixed" in row ? row.fixed : null])).toEqual([
      ["folder:Übungsblätter", true],
      ["folder:Lösungen", false],
    ]);
  });

  it("shows a folder found by its own name closed, and all it holds once opened by hand", () => {
    expect(keys(searchTree(s100(), "lösungen", () => false))).toEqual(["folder:Übungsblätter (open)", "  folder:Lösungen"]);
    expect(keys(searchTree(s100(), "lösungen", (key) => key === "folder:Lösungen"))).toEqual(["folder:Übungsblätter (open)", "  folder:Lösungen (open)", "    file:Lösung Übungsblatt 1"]);
  });

  it("finds nothing for nothing typed, and nothing that isn't there", () => {
    expect(searchTree(s100(), "  · ", () => false)).toEqual([]);
    expect(searchTree(s100(), "Makro", () => false)).toEqual([]);
    expect(searchWords("Übung, Blatt 1")).toEqual(["ubung", "blatt", "1"]);
  });
});
