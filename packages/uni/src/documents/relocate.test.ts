import { describe, expect, it } from "vitest";
import { rootContainer } from "./layout";
import { finishMove, moveEntry, relocateContainer } from "./relocate";
import { createMemoryDocumentStore } from "./store";
import { createFakeFileSystem, B110_FOLDER, createHarness, documentFiles, oneCourse, pdf, serve } from "./testing";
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

describe("a folder moved whose row the store refuses", () => {
  const HOUR = 3_600_000;
  const twoFolders = (titles: readonly [string, string]) =>
    titles.map((title, index) => ({ ref: `2${index}`, type: "fold" as const, title }));

  /** Two folders with a file each, renamed in ILIAS, and a sync in which `refuse` takes the store's writes. */
  async function renamed(refuse: (h: ReturnType<typeof createHarness>) => void) {
    const h = createHarness();
    oneCourse(h, twoFolders(["Folien", "Blätter"]));
    for (const id of ["0", "1"]) {
      serve(h, `2${id}`, "fold", [{ ref: `100${id}`, type: "file", title: `Datei ${id}` }]);
      h.ilias.files.set(`100${id}`, pdf(id));
    }
    await h.sync();
    oneCourse(h, twoFolders(["Folien neu", "Blätter neu"]));
    h.clock.advance(24 * HOUR);
    const { putContainer, updateSyncState } = h.store;
    refuse(h);
    const first = await h.sync();
    Object.assign(h.store, { putContainer, updateSyncState });
    const between = documentFiles(h.fs);
    let deleted = first.deletedByStudent;
    for (let day = 0; day < 2; day++) {
      h.clock.advance(24 * HOUR);
      deleted += (await h.sync()).deletedByStudent;
    }
    const files = documentFiles(h.fs).map((path) => path.replace(`${B110_FOLDER}/`, ""));
    return { deleted, between: between.map((path) => path.replace(`${B110_FOLDER}/`, "")), files };
  }
  const MOVED = ["Blätter neu/B110 Datei 1.pdf", "Folien neu/B110 Datei 0.pdf"];

  it("goes back, and moves with the next listing (bug: its files counted as deleted by the student)", async () => {
    const result = await renamed((h) => {
      const { putContainer } = h.store;
      h.store.putContainer = async (row) => {
        if (row.name === "Folien neu") throw new Error("disk full");
        return putContainer(row);
      };
    });
    expect([result.deleted, result.files]).toEqual([0, MOVED]);
    expect(result.between).toEqual(["Blätter neu/B110 Datei 1.pdf", "Folien/B110 Datei 0.pdf"]);
  });

  it("stays when only the end of the move can't be noted", async () => {
    const result = await renamed((h) => {
      const { updateSyncState } = h.store;
      h.store.updateSyncState = (change) =>
        updateSyncState((state) => {
          const next = change(state);
          if (state.moving !== null && next.moving === null) throw new Error("disk full");
          return next;
        });
    });
    expect([result.deleted, result.between, result.files]).toEqual([0, MOVED, MOVED]);
  });
});
