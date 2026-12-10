import { describe, expect, it } from "vitest";
import { rootContainer } from "./layout";
import { settleFormerRoots } from "./reconcile";
import { finishMove, moveEntry, relocateContainer } from "./relocate";
import { createMemoryDocumentStore } from "./store";
import { createFakeFileSystem } from "./testing";
import { loadTree, saveContainer, saveCourse } from "./tree";
import type { ContainerRow, CourseRow } from "./types";

// The fake file system is case-sensitive, like Android's and Windows' with per-folder case sensitivity.
const course = (refId: string, topFolder: string): CourseRow => ({
  refId, type: "crs", title: topFolder, description: "", moduleCode: null, position: 0, topFolder, subfolder: "", firstSeenAt: 0,
  removedAt: null, completeAt: null,
});
const folder = (id: string, parentId: string, courseId: string, name: string): ContainerRow => ({
  ...rootContainer(id, "crs", name, 0), type: "fold", parentId, courseId, name,
});

async function oneFolder(files: Record<string, string>) {
  const fs = createFakeFileSystem(new Map(Object.entries(files)));
  const store = createMemoryDocumentStore();
  const tree = await loadTree(store);
  await saveCourse(store, tree, course("1", "Kurs"));
  await saveContainer(store, tree, rootContainer("1", "crs", "Kurs", 0));
  await saveContainer(store, tree, folder("2", "1", "1", "Folien"));
  return { fs, store, tree };
}

describe("moveEntry", () => {
  it("renames by case through a free middle name, leaving the student's files of that name alone", async () => {
    const fs = createFakeFileSystem(new Map([["D/Folien.pdf", "a"], ["D/Folien.pdf.renaming", "mine"]]));
    const steps: string[] = [];
    expect(await moveEntry(fs, "D/Folien.pdf", "D/folien.pdf", async (step) => void steps.push(step))).toBe("moved");
    expect(steps).toEqual(["D/Folien.pdf.renaming-2"]);
    expect([...fs.files]).toEqual([["D/Folien.pdf.renaming", "mine"], ["D/folien.pdf", "a"]]);
  });

  it("never overwrites another entry a case-only rename meets on a case-sensitive file system", async () => {
    const fs = createFakeFileSystem(new Map([["D/Folien.pdf", "ilias"], ["D/folien.pdf", "student"]]));
    expect(await moveEntry(fs, "D/Folien.pdf", "D/folien.pdf")).toBe("occupied");
    expect(Object.fromEntries(fs.files)).toEqual({ "D/Folien.pdf": "ilias", "D/folien.pdf": "student" });
  });
});

describe("crash recovery", () => {
  it("finishes the second hop of a case-only rename the app was killed in", async () => {
    const { fs, store, tree } = await oneFolder({ "Documents/Kurs/Folien/a.pdf": "x" });
    const after = { ...folder("2", "1", "1", "folien") };
    fs.failMove = (from) => from.endsWith(".renaming");
    expect(await relocateContainer({ fs, store, tree }, folder("2", "1", "1", "Folien"), after)).toBe(false);
    expect([...fs.files.keys()]).toEqual(["Documents/Kurs/Folien.renaming/a.pdf"]);
    expect((await store.syncState()).moving).toMatchObject({ kind: "container", temp: "Documents/Kurs/Folien.renaming" });

    fs.failMove = null;
    const next = await loadTree(store);
    await finishMove({ fs, store, tree: next });
    expect([...fs.files.keys()]).toEqual(["Documents/Kurs/folien/a.pdf"]);
    expect(next.containers.get("2")?.name).toBe("folien");
    expect((await store.syncState()).moving).toBeNull();
  });

  it("writes a course's new place when the app was killed after moving its root", async () => {
    const { fs, store, tree } = await oneFolder({ "Documents/Neu/Folien/a.pdf": "x" });
    await store.putSyncState({ ...(await store.syncState()), moving: { kind: "root", row: course("1", "Neu"), from: "Documents/Kurs" } });
    await finishMove({ fs, store, tree });
    expect(tree.courses.get("1")?.topFolder).toBe("Neu");
    expect((await store.courses()).map((row) => row.topFolder)).toEqual(["Neu"]);
  });

  it("settles a former root whose course row a killed run left: its subtree takes the new course", async () => {
    const { fs, store, tree } = await oneFolder({});
    await saveCourse(store, tree, course("7", "Gruppe"));
    // The group's root already moved under course 1's folder; its child still names the old course.
    await saveContainer(store, tree, { ...rootContainer("7", "grp", "Gruppe", 0), parentId: "2", courseId: "1", name: "Gruppe" });
    await saveContainer(store, tree, folder("8", "7", "7", "Blätter"));
    expect(await settleFormerRoots({ fs, store, tree })).toBe(true);
    expect(tree.courses.has("7")).toBe(false);
    expect((await store.courses()).map((row) => row.refId)).toEqual(["1"]);
    expect(tree.containers.get("8")?.courseId).toBe("1");
    expect(await settleFormerRoots({ fs, store, tree })).toBe(false);
  });
});
