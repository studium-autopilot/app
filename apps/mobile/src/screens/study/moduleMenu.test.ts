import { describe, expect, it } from "vitest";
import { MODULE_MENU_LABEL, moduleMenu } from "./moduleMenu";

describe("the module page's ⋯ menu", () => {
  it("offers what left the page: selecting, adding, refreshing, the status, the course in ILIAS and in Alma", () => {
    expect(moduleMenu({ files: true, ilias: true, alma: true }).map((choice) => MODULE_MENU_LABEL[choice])).toEqual([
      "Unterlagen auswählen",
      "Datei hinzufügen",
      "Aktualisieren",
      "Status ändern",
      "In ILIAS öffnen",
      "In Alma öffnen",
    ]);
  });

  it("leaves out what a module can't do: nothing to select without files, no ILIAS without a course, no Alma without a page", () => {
    expect(moduleMenu({ files: false, ilias: true, alma: false })).toEqual(["add", "refresh", "status", "ilias"]);
    expect(moduleMenu({ files: false, ilias: false, alma: true })).toEqual(["add", "refresh", "status", "alma"]);
    expect(moduleMenu({ files: false, ilias: false, alma: false })).toEqual(["add", "refresh", "status"]);
  });
});
