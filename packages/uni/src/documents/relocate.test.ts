import { describe, expect, it } from "vitest";
import { rootContainer } from "./layout";
import { finishMove, moveEntry, relocateContainer } from "./relocate";
import { createMemoryDocumentStore } from "./store";
import { createFakeFileSystem } from "./testing";
import { loadTree, saveContainer, saveCourse } from "./tree";
import type { ContainerRow, CourseRow } from "./types";

const course = (refId: string, topFolder: string): CourseRow => ({
  refId,
  type: "crs",
  title: topFolder,
  description: "",
  moduleCode: null,
  position: 0,
  topFolder,
  subfolder: "",
  firstSeenAt: 0,
  removedAt: null,
  completeAt: null,
});
const folder = (id: string, parentId: string, courseId: string, name: string): ContainerRow => ({
  ...rootContainer(id, "crs", name, 0),
  type: "fold",
  parentId,
  courseId,
  name,
});

describe("moveEntry and crash recovery", () => {
  it("never overwrites an existing entry on case-only rename and picks a free temp name", async () => {
    const busy = createFakeFileSystem(
      new Map([
        ["D/Folien.pdf", "ilias"],
        ["D/folien.pdf", "student"],
      ]),
    );
    expect(await moveEntry(busy, "D/Folien.pdf", "D/folien.pdf")).toBe("occupied");
    expect(Object.fromEntries(busy.files)).toEqual({ "D/Folien.pdf": "ilias", "D/folien.pdf": "student" });

    const fs = createFakeFileSystem(
      new Map([
        ["D/Folien.pdf", "a"],
        ["D/Folien.pdf.renaming", "mine"],
      ]),
    );
    expect(await moveEntry(fs, "D/Folien.pdf", "D/folien.pdf")).toBe("moved");
    expect([...fs.files]).toEqual([
      ["D/Folien.pdf.renaming", "mine"],
      ["D/folien.pdf", "a"],
    ]);
  });

  it("finishes a case-only container rename interrupted between hops", async () => {
    const fs = createFakeFileSystem(new Map([["Documents/Kurs/Folien/a.pdf", "x"]]));
    const store = createMemoryDocumentStore();
    const tree = await loadTree(store);
    await saveCourse(store, tree, course("1", "Kurs"));
    await saveContainer(store, tree, rootContainer("1", "crs", "Kurs", 0));
    await saveContainer(store, tree, folder("2", "1", "1", "Folien"));

    fs.failMove = (from) => from.endsWith(".renaming");
    expect(
      await relocateContainer({ fs, store, tree }, folder("2", "1", "1", "Folien"), folder("2", "1", "1", "folien")),
    ).toBe(false);
    expect([...fs.files.keys()]).toEqual(["Documents/Kurs/Folien.renaming/a.pdf"]);
    fs.failMove = null;
    const next = await loadTree(store);
    await finishMove({ fs, store, tree: next });
    expect([...fs.files.keys()]).toEqual(["Documents/Kurs/folien/a.pdf"]);
    expect((await store.syncState()).moving).toBeNull();
  });
});
