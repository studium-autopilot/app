import { describe, expect, it } from "vitest";
import { documentsView } from "./queries";
import { syncDocuments } from "./sync";
import {
  B110_FOLDER,
  createHarness,
  documentFiles,
  oneCourse,
  pdf,
  serve,
  type Harness,
  type PageItem,
} from "./testing";
import { loadTree } from "./tree";

const HOUR = 3_600_000;
const folder = (ref: string, title: string): PageItem => ({ ref, type: "fold", title });
const file = (ref: string, title: string): PageItem => ({ ref, type: "file", title });

/** "Semester" holds "Folien", that holds "Kapitel" with the script; "Folien" has a file of its own, too big for a sync. */
async function before(files = true) {
  const h = createHarness();
  oneCourse(h, [folder("30", "Semester"), folder("40", "Archiv")]);
  serve(h, "30", "fold", [folder("20", "Folien")]);
  serve(h, "40", "fold", []);
  serve(h, "20", "fold", [folder("21", "Kapitel"), { ...file("1002", "Video"), props: ["mp4", "600 MB"] }]);
  serve(h, "21", "fold", [file("1001", "Skript")]);
  if (files) h.ilias.files.set("1001", pdf("Grenzkosten"));
  await h.sync();
  return h;
}

/** The teacher moves "Kapitel" up, to `to`, and "Folien" into it. */
function teacherMoves(h: Harness, to = "30") {
  serve(h, "30", "fold", []);
  serve(h, to, "fold", [folder("21", "Kapitel")]);
  serve(h, "21", "fold", [file("1001", "Skript"), folder("20", "Folien")]);
  serve(h, "20", "fold", [{ ...file("1002", "Video"), props: ["mp4", "600 MB"] }]);
}

/** The student opens "Kapitel" half an hour later, while the folder above isn't due. */
async function opens(h: Harness, openedOnly: boolean) {
  h.clock.advance(HOUR / 2);
  const attention = { opened: new Set(["21"]), today: new Set<never>() };
  return syncDocuments({ ...h, budget: { ms: 600_000 }, attention, openedOnly });
}

/** What earlier versions stored after that. */
async function storeCircle(h: Harness) {
  const row = (await loadTree(h.store)).containers.get("20");
  if (!row) throw new Error("fixture: no folder");
  await h.store.putContainer({ ...row, parentId: "21" });
}

/** The titles below a node as the app lists them, nested. */
async function shown(h: Harness, node = "module:B110"): Promise<unknown[]> {
  const { folders } = await documentsView(h.store);
  const below = (id: string): unknown[] =>
    (folders.get(id) ?? []).map((row) => (row.kind === "folder" ? [row.title, ...below(row.id)] : row.title));
  return below(node);
}
const downloads = (h: Harness) => h.requests.filter((request) => /sendfile.*1001/.test(request.url)).length;
const MOVED = [["Semester", ["Kapitel", "Skript", ["Folien", "Video"]]], ["Archiv"]];

describe("a folder moved into one it held", () => {
  it("leaves every file listed and in its place, whichever folder is read first (bug: gone from the lists, then 'deleted')", async () => {
    for (const openedOnly of [true, false]) {
      const h = await before();
      teacherMoves(h);
      await opens(h, openedOnly);
      for (let day = 0; day < 3; day++) {
        expect(await shown(h)).toEqual(MOVED);
        expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/Semester/Kapitel/B110 Skript.pdf`]);
        h.clock.advance(24 * HOUR);
        expect((await h.sync()).deletedByStudent).toBe(0);
      }
      expect(downloads(h)).toBe(1);
    }
  });

  it("follows when the other one went somewhere else, not to its place", async () => {
    const h = await before();
    teacherMoves(h, "40");
    await opens(h, true);
    h.clock.advance(24 * HOUR);
    await h.sync();
    h.clock.advance(24 * HOUR);
    expect((await h.sync()).deletedByStudent).toBe(0);
    expect(await shown(h)).toEqual([["Semester"], ["Archiv", ["Kapitel", "Skript", ["Folien", "Video"]]]]);
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/Archiv/Kapitel/B110 Skript.pdf`]);
    expect(downloads(h)).toBe(1);
  });
});

describe("a circle an earlier version stored", () => {
  it("is opened by the next refresh, with the file it has (bug: no path until the folder above was due, then 'deleted')", async () => {
    const h = await before();
    teacherMoves(h);
    await storeCircle(h);
    expect(await shown(h)).toEqual([["Semester"], ["Archiv"]]);
    h.clock.advance(HOUR / 2);
    expect((await h.sync()).deletedByStudent).toBe(0);
    expect(await shown(h)).toEqual(MOVED);
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/Semester/Kapitel/B110 Skript.pdf`]);
    h.clock.advance(24 * HOUR);
    expect((await h.sync()).deletedByStudent).toBe(0);
    expect(downloads(h)).toBe(1);
  });

  it("is opened without a file on the device too", async () => {
    const h = await before(false);
    teacherMoves(h);
    await storeCircle(h);
    h.clock.advance(HOUR / 2);
    await h.sync();
    expect(await shown(h)).toEqual(MOVED);
  });

  it("keeps the file where it is while ILIAS can't be reached", async () => {
    const h = await before();
    await storeCircle(h);
    h.ilias.pages.clear();
    h.clock.advance(HOUR / 2);
    expect((await h.sync()).deletedByStudent).toBe(0);
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/Semester/Folien/Kapitel/B110 Skript.pdf`]);
    expect(await shown(h)).toEqual([["Semester", ["Folien", ["Kapitel", "Skript"], "Video"]], ["Archiv"]]);
  });
});
