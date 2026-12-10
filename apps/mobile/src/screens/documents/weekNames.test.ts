import type { LineRun } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import type { FileRow, FolderRow } from "../../state/documents";
import type { FolderTree } from "./newFiles";
import { namedDetails, nameKey, placesByName } from "./weekNames";

const file = (id: string, title = id, removedInIlias = false) => ({ id, title, removedInIlias }) as FileRow;
const folder = (id: string, title = id) => ({ id, title }) as FolderRow;
const tree = (id: string, folders: FolderRow[], files: FileRow[]): FolderTree => ({ folder: folder(id), folders, files });
const plain = (text: string): LineRun => ({ text, target: null });

describe("nameKey", () => {
  it("compares names without case, extra blanks, leading zeros and the file type", () => {
    expect(nameKey("Übungsblatt 07")).toBe(nameKey("übungsblatt  7"));
    expect(nameKey(" Blatt 7.pdf ")).toBe("blatt 7");
    expect(nameKey("Übungsblatt 70")).not.toBe(nameKey("Übungsblatt 7"));
  });
});

describe("placesByName", () => {
  const trees = new Map<string, FolderTree>([
    ["sheets", tree("sheets", [folder("s7", "Übungsblatt 07"), folder("s6", "Übungsblatt 06")], [])],
    ["s7", tree("s7", [], [file("f7", "Übungsblatt 07"), file("d7", "Daten zu Übungsblatt 07")])],
    ["s6", tree("s6", [], [file("f6", "Übungsblatt 06"), file("f6b", "Übungsblatt 06")])],
    ["videos", tree("videos", [], [file("gone", "Altes Video", true)])],
  ]);
  const top = tree("module:S110", [folder("sheets", "Übungsblätter"), folder("videos", "Lehrvideos")], [file("slides", "Explorative_Datenanalyse")]);
  const places = placesByName(top, (id) => trees.get(id) ?? null);
  const found = (name: string) => {
    const place = places.get(nameKey(name));
    return place ? `${place.kind}:${place.kind === "file" ? place.file.id : place.folder.id}` : null;
  };

  it("finds the one file of a name anywhere below the course, before the folder of that name", () => {
    expect(found("Übungsblatt 7")).toBe("file:f7");
    expect(found("Explorative_Datenanalyse")).toBe("file:slides");
  });

  it("finds a folder where no file carries the name", () => {
    expect(found("Übungsblätter")).toBe("folder:sheets");
    expect(found("Lehrvideos")).toBe("folder:videos");
  });

  it("guesses nothing: a name two files share, a file ILIAS no longer lists, a name nothing carries", () => {
    expect(found("Übungsblatt 6")).toBeNull();
    expect(found("Altes Video")).toBeNull();
    expect(found("Übungsblatt 8")).toBeNull();
    expect(placesByName(null, () => null).size).toBe(0);
  });
});

describe("namedDetails", () => {
  const sheet = { kind: "file", file: file("f7", "Übungsblatt 07") } as const;
  const places = new Map([[nameKey("Übungsblatt 07"), sheet]]);

  it("turns a cell's plain name into one run that opens the sheet, after its column's head", () => {
    expect(namedDetails([[plain("Tutorium: "), plain("Übungsblatt 7")]], places)).toEqual([[plain("Tutorium: "), { text: "Übungsblatt 7", target: null, place: sheet }]]);
    expect(namedDetails([[plain("Übungsblatt 7")]], places)).toEqual([[{ text: "Übungsblatt 7", target: null, place: sheet }]]);
  });

  it("leaves a cell that names nothing, and one with the teacher's own link", () => {
    const linked: LineRun = { text: "Übungsblatt 7", target: { kind: "web", url: "https://example.org" } as LineRun["target"] };
    const details = [[plain("Bearbeitungszeitraum: "), plain("Übungsblatt 8")], [plain("Tutorium: "), linked], [plain("entfällt")]];
    expect(namedDetails(details, places)).toEqual(details);
  });
});
