import { describe, expect, it } from "vitest";
import type { FileRow, FolderRow, ItemEntry } from "../../state/documents";
import { changeSymbol, entriesInOrder, fileDetails, fileMeta, fileNote, filesByTopFolder, folderContext, fileSymbol, otherIliasCourses, folderAmount, folderLine, folderMeta, folderPills, itemMeta, itemSymbol, looseTitle, moduleFolderName, newFilesLine, sessionNumber, rareSummary, sessionPageTitle, sessionTitle } from "./folderText";

describe("session folders", () => {
  const session = { date: "2026-10-12", startMinute: 615, endMinute: 705, endDate: null, topic: "Sitzung 1: Vektoren und Matrizen" } as const;
  const folder = (patch: Partial<FolderRow>) =>
    ({ title: "2026-10-12, 10:15 - 11:45: Sitzung 1: Vektoren und Matrizen", fileCount: 2, empty: false, unreadable: false, session, ...patch }) as FolderRow;

  it("reads like the timetable: topic, then day and time, the · held to the words beside it", () => {
    expect(folderLine(folder({}), "2026-11-09")).toEqual({ title: "Sitzung\u00a01\u00a0·\u00a0Vektoren und Matrizen", meta: "Mo 12.10. · 10:15–11:45 · 2 Unterlagen" });
    expect(folderLine(folder({ fileCount: 0, empty: true }), "2026-11-09").meta).toBe("Mo 12.10. · 10:15–11:45 · leer");
  });

  it("holds \"Sitzung 5\" together, so the title never breaks between them", () => {
    expect(sessionTitle({ ...session, topic: "Sitzung 5: Ableitungen und Elastizitäten" }, "2026-11-09")).toBe("Sitzung\u00a05\u00a0·\u00a0Ableitungen und Elastizitäten");
  });

  it("names a session without topic by its day, and one over several days by both", () => {
    expect(sessionTitle({ ...session, topic: "" }, "2026-11-09")).toBe("Sitzung am Mo 12.10.");
    expect(sessionTitle({ ...session, topic: "Blockseminar" }, "2026-11-09")).toBe("Blockseminar");
    const block = folder({ session: { ...session, endDate: "2026-10-14", startMinute: null, endMinute: null } });
    expect(folderLine(block, "2026-11-09").meta).toBe("12.–14.10. · 2 Unterlagen");
  });

  it("keeps other folders as ILIAS names them", () => {
    expect(folderLine(folder({ title: "Übung", session: null }), "2026-11-09")).toEqual({ title: "Übung", meta: "2 Unterlagen" });
  });

  it("drops the code from a module folder's name, which its tag shows", () => {
    expect(moduleFolderName({ title: "S100 Mathematische Methoden", moduleCode: "S100" } as FolderRow)).toBe("Mathematische Methoden");
    expect(moduleFolderName({ title: "S100: Mathe", moduleCode: "S100" } as FolderRow)).toBe("Mathe");
    expect(moduleFolderName({ title: "Mathe", moduleCode: "S100" } as FolderRow)).toBe("Mathe");
    expect(moduleFolderName({ title: "S100", moduleCode: "S100" } as FolderRow)).toBe("S100");
  });
});

describe("folder entries", () => {
  it("calls an empty folder empty and an unreadable one by what happened", () => {
    const folder = (patch: Partial<FolderRow>) => ({ fileCount: 3, empty: false, unreadable: false, ...patch }) as FolderRow;
    expect(folderMeta(folder({}))).toBe("3 Unterlagen");
    expect(folderMeta(folder({ fileCount: 0, empty: true }))).toBe("leer");
    expect(folderMeta(folder({ unreadable: true }))).toBe("ILIAS zeigt diesen Ordner anders als erwartet");
  });

  it("says a folder the sync hasn't read yet, or one below it, isn't fetched yet, never that it holds nothing", () => {
    const folder = (patch: Partial<FolderRow>) => ({ fileCount: 0, empty: false, unreadable: false, pending: true, ...patch }) as FolderRow;
    expect(folderMeta(folder({}))).toBe("noch nicht abgerufen");
    expect(folderMeta(folder({ fileCount: 4 }))).toBe("4 Unterlagen · noch nicht alles abgerufen");
    expect(folderMeta(folder({ pending: false }))).toBe("keine Unterlagen");
  });

  it("names an item's type as ILIAS does, then its properties", () => {
    expect(itemMeta({ type: "frm", properties: ["Beiträge (Ungelesen): 4 (1)"] }, "2026-11-30")).toBe("Forum · Beiträge (Ungelesen): 4 (1)");
    expect(itemMeta({ type: "xyz", properties: [] }, "2026-11-30")).toBe("Eintrag");
    expect(itemMeta({ type: "", properties: ["Freie Plätze: 5"] }, "2026-11-30")).toBe("Eintrag · Freie Plätze: 5");
  });

  it("keeps what ILIAS writes under a file, its labels in the app's words", () => {
    expect(fileNote({ description: "Mit Lösungen", properties: ["Version: 2"], extension: "pdf" })).toBe("Mit Lösungen · Fassung\u00a02");
    expect(fileNote({ description: "", properties: ["Anzahl Seiten: 1", "Verfügbarkeit: bis 31.03."], extension: "pdf" })).toBe("Verfügbarkeit: bis 31.03.");
    expect(fileNote({ description: "", properties: [], extension: "pdf" })).toBeNull();
  });

  it("leaves out what the row already says: type, size, date, pages and neu", () => {
    expect(fileNote({ description: "", properties: ["pdf", "2.12 KB", "13. Okt 2026, 09:05", "Anzahl Seiten: 3"], extension: "pdf" })).toBeNull();
    expect(fileNote({ description: "", properties: ["pdf", "2.58 KB", "Gestern, 11:47", "Anzahl Seiten: 4", "Neu", "Version: 2"], extension: "pdf" })).toBe("Fassung\u00a02");
    expect(fileNote({ description: "", properties: ["968 Bytes", "Heute, 08:00"], extension: "pdf" })).toBeNull();
  });

  it("says a file's date in its meta line, and its type only where the symbol doesn't (module page declutter, 30.11.)", () => {
    const file = { modifiedOn: "2026-11-11", extension: "pdf", sizeBytes: 2_580, state: "seen", properties: ["pdf", "2.58 KB", "Anzahl Seiten: 4"] } as const;
    expect(fileMeta(file, "2026-11-12")).toBe("Mi 11.11.");
    expect(fileMeta({ ...file, extension: "mp4" }, "2026-11-12")).toBe("Mi 11.11. · MP4");
    expect(fileMeta({ ...file, state: "remote", modifiedOn: null }, "2026-11-12")).toBe("nicht geladen");
    // A search hit names the pages it found.
    expect(fileMeta(file, "2026-11-12", "S. 2")).toBe("S. 2 · Mi 11.11.");
  });

  it("keeps a file's type, pages and size for its long-press sheet", () => {
    const file = { extension: "pdf", sizeBytes: 2_580, properties: ["pdf", "2.58 KB", "Anzahl Seiten: 4"] };
    expect(fileDetails(file)).toBe("PDF · 4\u00a0Seiten · 3 KB");
    expect(fileDetails({ ...file, properties: ["Anzahl Seiten: 1"], sizeBytes: 968 })).toBe("PDF · 1\u00a0Seite · 1 KB");
    expect(fileDetails({ extension: "", sizeBytes: null, properties: [] })).toBe("");
  });

  it("names what \"Weiteres\" holds: places by their count or kind, empty folders, files ILIAS no longer lists", () => {
    const places = [
      { type: "grp", items: [1, 2, 3, 4, 5] },
      { type: "frm", items: [1] },
    ];
    const leer = { empty: true };
    expect(rareSummary({ places, empty: [leer], removed: [1] })).toBe("5 Gruppen · Forum · 1 leerer Ordner · 1 Datei nicht mehr in ILIAS");
    expect(rareSummary({ places: [], empty: [leer, leer], removed: [1, 2] })).toBe("2 leere Ordner · 2 Dateien nicht mehr in ILIAS");
    // A folder that holds a line of the teacher's isn't "leer".
    expect(rareSummary({ places: [], empty: [{ empty: false }], removed: [] })).toBe("1 Ordner ohne Unterlagen");
    expect(rareSummary({ places: [], empty: [leer, { empty: false }], removed: [] })).toBe("2 Ordner ohne Unterlagen");
  });

  it("leads every row of Neu und geändert with what it is (review o3: one row of three had a symbol)", () => {
    expect(changeSymbol(null)).toBe("text.alignleft");
    expect(changeSymbol({ kind: "folder", row: {} as FolderRow })).toBe("folder");
    expect(changeSymbol({ kind: "file", row: { extension: "PDF" } as FileRow })).toBe("doc.text");
    expect(changeSymbol({ kind: "item", row: { type: "webr" } as ItemEntry })).toBe("link");
    expect([itemSymbol("frm"), itemSymbol("tst"), itemSymbol("xyz"), itemSymbol("constructor")]).toEqual(["bubble.left.and.bubble.right", "checklist", "square.grid.2x2", "square.grid.2x2"]);
  });

  it("follows ILIAS order and never drops what the order misses", () => {
    const folder = { id: "d1" } as FolderRow;
    const file = { id: "f1" } as FileRow;
    const item = { id: "i1" } as ItemEntry;
    const late = { id: "f2" } as FileRow;
    expect(
      entriesInOrder({
        order: [
          { kind: "item", id: "i1" },
          { kind: "file", id: "f1" },
          { kind: "folder", id: "gone" },
          { kind: "folder", id: "d1" },
        ],
        folders: [folder],
        files: [file, late],
        items: [item],
      }),
    ).toEqual([
      { kind: "item", id: "i1" },
      { kind: "file", id: "f1" },
      { kind: "folder", id: "d1" },
      { kind: "file", id: "f2" },
    ]);
  });
});

describe("folderPills", () => {
  const folder = (patch: Partial<FolderRow>) =>
    ({ fileCount: 5, newCount: 0, newItemCount: 0, newVersionCount: 0, textChangeCount: 0, change: null, ...patch }) as FolderRow;

  it("counts new versions in the plural: \"2 neue Fassungen\" (a hand-built count said \"2 neue Fassung\")", () => {
    expect(folderPills(folder({ newCount: 3, newVersionCount: 2 }))).toEqual([{ label: "3 neu · 2 neue Fassungen", tone: "info" }]);
    expect(folderPills(folder({ newVersionCount: 1 }))).toEqual([{ label: "1 neue Fassung", tone: "info" }]);
  });
});

describe("folderAmount", () => {
  it("splits a folder's files into new ones, new versions and the rest", () => {
    expect(folderAmount({ fileCount: 12, newCount: 2, newVersionCount: 1 })).toEqual({ fresh: 2, versions: 1, rest: 9 });
  });

  it("never draws more parts than there are files", () => {
    expect(folderAmount({ fileCount: 3, newCount: 2, newVersionCount: 4 })).toEqual({ fresh: 2, versions: 1, rest: 0 });
  });
});

describe("new files by module", () => {
  const file = (id: string, topFolderId: string, newVersion = false) => ({ id, topFolderId, newVersion: newVersion ? { changedPages: [] } : null }) as unknown as FileRow;

  it("groups them by module or course, the one with the newest file first, each in the list's order", () => {
    const groups = filesByTopFolder([file("a", "module:B110"), file("b", "module:S100"), file("c", "module:B110"), file("d", "course:7")]);
    expect(groups.map((g) => `${g.topFolderId}:${g.files.map((f) => f.id).join("")}`)).toEqual(["module:B110:ac", "module:S100:b", "course:7:d"]);
  });

  it("says how many are new, how many are new versions and in how many courses", () => {
    expect(newFilesLine([file("a", "module:B110"), file("b", "module:S100", true), file("c", "module:B110")])).toBe("2 neu · 1 neue Fassung · 2 Kurse");
    expect(newFilesLine([file("a", "module:B110")])).toBe("1 neu");
  });
});

describe("otherIliasCourses", () => {
  const folder = (id: string, moduleCode: string | null, fileCount: number, newCount = 0) =>
    ({ id, moduleCode, fileCount, newCount, newItemCount: 0, newVersionCount: 0, textChangeCount: 0, change: null, empty: false }) as unknown as FolderRow;

  it("lists the top folders no listed module stands for, those with documents or news first", () => {
    const shown = otherIliasCourses([folder("course:1", null, 0), folder("module:S100", "S100", 4), folder("course:2", null, 3), folder("module:V300", "V300", 0, 1)], new Set(["S100"]));
    expect(shown.map((f) => f.id)).toEqual(["course:2", "module:V300", "course:1"]);
  });

  it("says a folder without documents has none instead of counting zero", () => {
    expect(folderMeta(folder("course:1", null, 0))).toBe("keine Unterlagen");
  });
});

describe("fileSymbol", () => {
  it("names a document's kind by its extension, a plain page for the rest", () => {
    expect(["PDF", "pptx", "xlsx", "docx", "mp4", "png", "zip", "ipynb"].map(fileSymbol)).toEqual([
      "doc.text",
      "rectangle.on.rectangle",
      "tablecells",
      "doc.richtext",
      "play.rectangle",
      "photo",
      "archivebox",
      "doc",
    ]);
  });
});

describe("folderContext", () => {
  const top = (id: string, title: string) => ({ id, title }) as FolderRow;

  it("names a subfolder's module, from the folder or its top folder, and a session's day", () => {
    const session = { date: "2026-11-12", startMinute: 615, endMinute: 705, endDate: null, topic: "" } as const;
    expect(folderContext({ folder: { moduleCode: null, session } as unknown as FolderRow, ancestors: [top("module:S100", "Mathe")] }, "2026-11-09")).toEqual({
      moduleCode: "S100",
      course: null,
      session: null,
      when: "Do 12.11. · 10:15–11:45",
    });
  });

  it("names a session's number in the line under its title, the title being its topic (review o2)", () => {
    const session = { date: "2026-11-09", startMinute: 615, endMinute: 705, endDate: null, topic: "Sitzung 5: Ableitungen und Elastizitäten" } as const;
    const contents = { folder: { moduleCode: "S100", session } as unknown as FolderRow, ancestors: [top("module:S100", "Mathe")] };
    expect(folderContext(contents, "2026-11-09")).toMatchObject({ session: "Sitzung 5", when: "Mo 09.11. · 10:15–11:45" });
    expect(sessionPageTitle(session, "2026-11-09")).toBe("Ableitungen und Elastizitäten");
    expect(sessionPageTitle({ ...session, topic: "Blockseminar" }, "2026-11-09")).toBe("Blockseminar");
    expect(sessionPageTitle({ ...session, topic: "" }, "2026-11-09")).toBe("Sitzung am Mo 09.11.");
  });

  it("reads a session's number from its topic for its tile, none from a topic without one", () => {
    const session = { date: "2026-11-09", startMinute: 615, endMinute: 705, endDate: null, topic: "Sitzung 5: Ableitungen und Elastizitäten" } as const;
    expect(sessionNumber(session)).toBe("5");
    expect(sessionNumber({ ...session, topic: "Session 12: Global Value Chains" })).toBe("12");
    expect(sessionNumber({ ...session, topic: "Blockseminar" })).toBeNull();
    expect(sessionNumber({ ...session, topic: "" })).toBeNull();
  });

  it("names the course of a folder without a module", () => {
    expect(folderContext({ folder: { moduleCode: null, session: null } as unknown as FolderRow, ancestors: [top("course:7", "Tutorium 5")] }, "2026-11-09")).toEqual({
      moduleCode: null,
      course: "Tutorium 5",
      session: null,
      when: null,
    });
  });
});

describe("a session's title at the largest text sizes", () => {
  it("may break after its dot, and nowhere else it didn't before", () => {
    const title = sessionTitle({ date: "2026-11-16", startMinute: 615, endMinute: 705, endDate: null, topic: "Sitzung 6: Optimierung univariater Funktionen" }, "2026-11-16");
    expect(title.split(" ")).toHaveLength(3);
    expect(looseTitle(title).split(" ")).toEqual([expect.stringMatching(/^Sitzung.6.·$/), "Optimierung", "univariater", "Funktionen"]);
    expect(looseTitle("Übungsblätter")).toBe("Übungsblätter");
  });
});
