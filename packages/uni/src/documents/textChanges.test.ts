import { describe, expect, it } from "vitest";
import { CHANGES_COMPARABLE_SINCE, LISTING_VERSION } from "./reconcile";
import { documentsView } from "./queries";
import { markChangesSeen } from "./textChanges";
import { createHarness, oneCourse, serve, type Harness, type PageItem } from "./testing";

const DAY = 24 * 3600_000;
const text = (...paragraphs: string[]) => paragraphs.map((p) => `<p class="ilc_Paragraph ilc_text_block_Standard">${p}</p>`).join("");
const changes = async (h: Harness) => (await h.store.changes()).map((row) => [row.id, row.before]).sort();

const root = (h: Harness, items: PageItem[], page: string) => {
  serve(h, "1000", "crs", [{ ref: "1100", type: "fold", title: "Übungen", description: "Blätter jede Woche" }, ...items], page);
};

/** One course whose root has page text and a folder "Übungen" with a description and page text; the first sync sets the baseline. */
async function synced(rootItems: PageItem[] = [], page = text("Die Vorlesung ist im Hörsaal 9.")) {
  const h = createHarness();
  oneCourse(h, []);
  root(h, rootItems, page);
  serve(h, "1100", "fold", [], text("Abgabe freitags."));
  await h.sync();
  return h;
}

describe("changes the student hasn't seen", () => {
  it("records nothing in a course's first sync, however much it holds", async () => {
    const h = await synced([{ ref: "1001", type: "tst", title: "Zwischentest 1" }]);
    expect(await changes(h)).toEqual([]);
    h.clock.advance(2 * DAY);
    await h.sync();
    expect(await changes(h)).toEqual([]);
  });

  it("records an edited page against what was there, also after a second edit, and forgets an edit undone", async () => {
    const h = await synced();
    h.clock.advance(2 * DAY);
    root(h, [], text("Die Vorlesung ist im Hörsaal 21."));
    await h.sync();
    const [change] = await h.store.changes();
    expect(change).toMatchObject({ id: "page:1000", kind: "page", objectId: "1000", courseId: "1000", at: h.clock.now() });
    expect(change?.before).toEqual([{ kind: "paragraph", lines: ["Die Vorlesung ist im Hörsaal 9."] }]);

    h.clock.advance(2 * DAY);
    root(h, [], text("Die Vorlesung ist im Hörsaal 22."));
    await h.sync();
    expect(await changes(h)).toEqual([["page:1000", [{ kind: "paragraph", lines: ["Die Vorlesung ist im Hörsaal 9."] }]]]);

    h.clock.advance(2 * DAY);
    root(h, [], text("Die Vorlesung ist im Hörsaal 9."));
    await h.sync();
    expect(await changes(h)).toEqual([]);
  });

  it("records a folder's page, new objects and edited descriptions, never a property such as an unread count", async () => {
    const forum: PageItem = { ref: "1002", type: "frm", title: "Forum", props: ["Beiträge (Ungelesen): 0 (0)"] };
    const h = await synced([forum]);
    h.clock.advance(2 * DAY);
    root(h, [
      { ...forum, props: ["Beiträge (Ungelesen): 3 (3)"] },
      { ref: "1001", type: "tst", title: "Zwischentest 1", description: "bis 20.11." },
      { ref: "1200", type: "fold", title: "Altklausuren" },
    ], text("Die Vorlesung ist im Hörsaal 9."));
    serve(h, "1200", "fold", []);
    serve(h, "1100", "fold", [], text("Abgabe donnerstags."));
    h.ilias.pages.set("1000", h.ilias.pages.get("1000")?.toString().replace("Blätter jede Woche", "Blätter jede zweite Woche") ?? "");
    await h.sync();
    expect(await changes(h)).toEqual([
      ["description:1100", "Blätter jede Woche"],
      ["new:1001", null],
      ["new:1200", null],
      ["page:1100", [{ kind: "paragraph", lines: ["Abgabe freitags."] }]],
    ]);
  });

  /** The course root as last listed under `version`, then edited on ILIAS: a new test and a new page text. */
  async function listedUnder(version: number) {
    const h = await synced();
    const row = (await h.store.containers()).find((container) => container.id === "1000");
    if (!row) throw new Error("no root");
    expect(row.listingVersion).toBe(LISTING_VERSION);
    await h.store.putContainer({ ...row, listingVersion: version });
    h.clock.advance(2 * DAY);
    root(h, [{ ref: "1001", type: "tst", title: "Zwischentest 1" }], text("Die Vorlesung entfällt."));
    await h.sync();
    expect((await h.store.containers()).find((container) => container.id === "1000")?.listingVersion).toBe(LISTING_VERSION);
    return h;
  }

  it("takes the first listing after one under a version that read text differently as the baseline", async () => {
    expect(await changes(await listedUnder(CHANGES_COMPARABLE_SINCE - 1))).toEqual([]);
  });

  it("records what changed since a listing under version 3, which read text and items as versions 4 and 5 do", async () => {
    expect(await changes(await listedUnder(3))).toEqual([
      ["new:1001", null],
      ["page:1000", [{ kind: "paragraph", lines: ["Die Vorlesung ist im Hörsaal 9."] }]],
    ]);
    expect(CHANGES_COMPARABLE_SINCE).toBeLessThanOrEqual(3);
  });

  it("forgets what the student marked seen", async () => {
    const h = await synced();
    h.clock.advance(2 * DAY);
    root(h, [{ ref: "1001", type: "tst", title: "Zwischentest 1" }], text("Die Vorlesung entfällt."));
    await h.sync();
    expect(await markChangesSeen(h.store, ["page:1000", "page:1000", "new:9999"])).toBe(1);
    expect(await changes(h)).toEqual([["new:1001", null]]);
  });
});

describe("what the screens get", () => {
  it("marks rows and pages, counts them per folder and lists them per module, newest first", async () => {
    const h = await synced([{ ref: "1002", type: "frm", title: "Forum" }]);
    h.clock.advance(2 * DAY);
    serve(h, "1100", "fold", [], text("Abgabe donnerstags."));
    await h.sync();
    h.clock.advance(2 * DAY);
    root(h, [{ ref: "1002", type: "frm", title: "Forum", description: "Fragen zur Klausur" }, { ref: "1001", type: "tst", title: "Zwischentest 1" }],
      text("Die Vorlesung ist im Hörsaal 21."));
    await h.sync();
    const view = await documentsView(h.store);
    expect(view.modules[0]).toMatchObject({ key: "module:B110", newItems: 1, textChanges: 3 });
    const rows = view.folders.get("module:B110") ?? [];
    expect(rows.map((row) => [row.id, row.change?.kind ?? null])).toEqual([["1100", null], ["1002", "description"], ["1001", "new"]]);
    expect(rows.find((row) => row.kind === "folder")).toMatchObject({ textChanges: 1, newItems: 0 });
    expect(view.pageChanges.get("1100")?.units.map((unit) => unit.parts)).toEqual([[[
      { text: "Abgabe", mark: "same" }, { text: "freitags.", mark: "removed" }, { text: "donnerstags.", mark: "added" },
    ]]]);
    expect(view.coursePages[0]?.change?.id).toBe("page:1000");
    expect(view.changes.map((change) => [change.id, change.top, change.node, change.entry?.id ?? null])).toEqual([
      ["description:1002", "module:B110", "module:B110", "1002"],
      ["new:1001", "module:B110", "module:B110", "1001"],
      ["page:1000", "module:B110", "module:B110", null],
      ["page:1100", "module:B110", "1100", "1100"],
    ]);

    await markChangesSeen(h.store, view.changes.map((change) => change.id));
    const seen = await documentsView(h.store);
    expect([seen.changes, seen.modules[0]?.newItems, seen.modules[0]?.textChanges]).toEqual([[], 0, 0]);
  });

  it("counts a new folder with nothing new in it as one new object, in every folder above it, until it is seen", async () => {
    const h = await synced();
    h.clock.advance(2 * DAY);
    serve(h, "1100", "fold", [{ ref: "1200", type: "fold", title: "Leer" }, { ref: "1300", type: "fold", title: "Links" }], text("Abgabe freitags."));
    serve(h, "1200", "fold", []);
    serve(h, "1300", "fold", [{ ref: "1301", type: "frm", title: "Fragen zu den Links" }]);
    await h.sync();
    const view = await documentsView(h.store);
    expect(view.modules[0]).toMatchObject({ newDocuments: 0, newItems: 2, textChanges: 0 });
    expect(view.folders.get("module:B110")?.find((row) => row.id === "1100")).toMatchObject({ newItems: 2 });
    expect(view.folders.get("1100")?.map((row) => [row.id, row.change?.kind ?? null, row.kind === "folder" ? row.newItems : null])).toEqual([
      ["1200", "new", 0],
      ["1300", "new", 0],
    ]);

    await markChangesSeen(h.store, ["new:1200", "new:1300"]);
    expect((await documentsView(h.store)).modules[0]).toMatchObject({ newItems: 0 });
  });

  it("keeps a course page emptied since it was seen, with what went, until that is seen", async () => {
    const h = await synced();
    h.clock.advance(2 * DAY);
    root(h, [], "");
    await h.sync();
    const view = await documentsView(h.store);
    expect(view.modules[0]).toMatchObject({ textChanges: 1 });
    expect(view.coursePages.map((page) => [page.blocks, page.change?.id])).toEqual([[[], "page:1000"]]);
    expect(view.coursePages[0]?.change?.units.map((unit) => [unit.change, unit.parts])).toEqual([["removed", [[{ text: "Die Vorlesung ist im Hörsaal 9.", mark: "removed" }]]]]);
    expect(view.changes.map((change) => change.id)).toEqual(["page:1000"]);

    await markChangesSeen(h.store, ["page:1000"]);
    expect((await documentsView(h.store)).coursePages).toEqual([]);
  });
});
