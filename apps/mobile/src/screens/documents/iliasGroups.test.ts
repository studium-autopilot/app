import { describe, expect, it } from "vitest";
import type { FolderRow } from "../../state/documents";
import { iliasGroups } from "./folderText";

const course = (title: string, moduleCode: string | null) => ({ title, moduleCode }) as FolderRow;

describe("Studium's ILIAS courses that no row above stands for", () => {
  const courses = [course("Kriminologie I", "V Krim I"), course("Tutorium Gruppe 7", null)];
  const shown = (byTitle: boolean) =>
    iliasGroups(courses, byTitle).map((group) => [group.label, ...group.courses.map((one) => one.title)]);

  it("where titles name the lectures, the ones that found theirs stand apart and none is missing", () => {
    expect(shown(true)).toEqual([
      ["Lehrveranstaltungen in ILIAS", "Kriminologie I"],
      ["Weitere Kurse und Gruppen in ILIAS", "Tutorium Gruppe 7"],
    ]);
  });

  it("elsewhere they stay one list", () => {
    expect(shown(false)).toEqual([["Weitere Kurse und Gruppen in ILIAS", "Kriminologie I", "Tutorium Gruppe 7"]]);
  });
});
