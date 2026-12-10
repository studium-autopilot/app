import { describe, expect, it } from "vitest";
import type { ContainerRow, CourseRow, DocumentRow, DocumentStateRow, DocumentStore, ItemRow } from "@studium-autopilot/uni";
import type { SqlParams } from "./db";
import { openDocumentStore } from "./documentRepo";
import { migrate, MIGRATIONS } from "./migrations";
import { createStamper } from "./stamp";
import { openNodeDb } from "./testing/nodeDb";

const course = (refId: string): CourseRow => ({
  refId, type: "crs", title: refId, description: "Wintersemester", moduleCode: null, position: 0, topFolder: refId, subfolder: "",
  firstSeenAt: 0, removedAt: null, completeAt: null,
});

const row = (id: string): DocumentRow => ({
  id, courseId: "1000", parentId: "1000", type: "file", title: id, url: "https://x", description: "", properties: ["pdf"], extension: "pdf",
  size: 1, modifiedDate: null,
  listing: "", position: 0, blockTitle: "", name: `${id}.pdf`, firstSeenAt: 0, removedAt: null, file: "local", downloadStartedAt: null,
  sha256: "a", bytes: 1, fileModifiedAt: 1, fileListing: "", downloadedAt: 0, oversize: false, failures: 0, retryAt: 0, deletedAt: null,
});

describe("the SQLite document store", () => {
  it("forgets a document with its state and page keys, also after reopening", async () => {
    const db = openNodeDb();
    await migrate(db);
    const store = await openDocumentStore(db);
    for (const id of ["1001", "1005"]) {
      await store.putDocument(row(id));
      await store.putState({ id, seenAt: 1, seenSha: "a", newVersion: null, updatedAt: 1 });
      await store.putPageKeys({ documentId: id, sha256: "a", pages: [1, 2] });
    }
    await store.deleteDocument("1001");
    const reopened = await openDocumentStore(db);
    for (const current of [store, reopened]) {
      expect((await current.documents()).map((document) => document.id)).toEqual(["1005"]);
      expect((await current.states()).map((state) => state.id)).toEqual(["1005"]);
      expect([await current.pageKeys("1001", "a"), await current.pageKeys("1005", "a")]).toEqual([null, [1, 2]]);
    }
  });

  it("takes a state back in memory when the database refused it", async () => {
    const db = openNodeDb();
    await migrate(db);
    let full = false;
    const failing = { ...db, run: (sql: string, params?: SqlParams) => (full && sql.includes("document_state") ? Promise.reject(new Error("disk full")) : db.run(sql, params)) };
    const store = await openDocumentStore(failing);
    await store.putDocument(row("1001"));
    await store.putState({ id: "1001", seenAt: 1, seenSha: "a", newVersion: null, updatedAt: 1 });
    full = true;
    await expect(store.putState({ id: "1001", seenAt: 2, seenSha: "b", newVersion: null, updatedAt: 2 })).rejects.toThrow("disk full");
    await expect(store.putState({ id: "1002", seenAt: 2, seenSha: "b", newVersion: null, updatedAt: 2 })).rejects.toThrow("disk full");
    expect(await store.state("1001")).toMatchObject({ seenAt: 1, seenSha: "a" });
    expect(await store.state("1002")).toBeNull();
  });
});

describe("rows saved before a field existed", () => {
  it("load with its default", async () => {
    const db = openNodeDb();
    await migrate(db);
    const { description: _description, ...current } = course("1000");
    const oldCourse = { ...current, page: [{ kind: "paragraph", lines: ["Woche 1"] }] };
    const { description: _text, properties: _properties, ...oldDocument } = row("1001");
    const { description: _folder, problem: _problem, page: _folderPage, pageDescription: _own, listingVersion: _version, ...oldContainer }: ContainerRow = {
      id: "1100", courseId: "1000", parentId: "1000", type: "fold", title: "Folien", description: "", name: "Folien", position: 0,
      blockTitle: "", hint: "", removedAt: null, listedAt: null, changedAt: null, intervalMs: 1, nextVisitAt: 0, failures: 0,
      problem: null, page: [], pageDescription: "", listingVersion: 1,
    };
    await db.run("INSERT INTO doc_course (ref_id, data) VALUES (?, ?)", ["1000", JSON.stringify(oldCourse)]);
    await db.run("INSERT INTO doc_document (id, data) VALUES (?, ?)", ["1001", JSON.stringify(oldDocument)]);
    await db.run("INSERT INTO doc_container (id, data) VALUES (?, ?)", ["1100", JSON.stringify(oldContainer)]);
    const store = await openDocumentStore(db);
    expect(await store.courses()).toEqual([{ ...current, description: "" }]);
    expect((await store.documents()).map((one) => [one.description, one.properties])).toEqual([["", []]]);
    // Without a listing version its next listing sets the baseline for changes, not a change.
    expect((await store.containers()).map((one) => [one.description, one.problem, one.page, one.pageDescription, one.listingVersion]))
      .toEqual([["", null, [], "", 0]]);
  });
});

describe("items and groups", () => {
  it("keep items across a reopen, the groups in memberships order replaced as a whole, and are emptied by clear", async () => {
    const db = openNodeDb();
    await migrate(db);
    const store = await openDocumentStore(db);
    const group = (refId: string) => ({ refId, title: `Gruppe ${refId}`, description: "", heading: "" });
    const item: ItemRow = {
      id: "1001", courseId: "1000", parentId: "1000", type: "frm", title: "Forum", description: "", properties: ["Beiträge: 4"], url: null,
      position: 0, blockTitle: "", removedAt: null,
    };
    await store.putItem(item);
    await store.putGroups([group("3"), group("1"), group("2")]);
    await store.putGroups([group("2"), group("3")]);
    expect([await (await openDocumentStore(db)).items(), (await store.groups()).map((one) => one.refId)]).toEqual([[item], ["2", "3"]]);
    await store.clear();
    expect([await store.items(), await (await openDocumentStore(db)).items(), await store.groups()]).toEqual([[], [], []]);
  });
});

describe("acknowledgments between devices", () => {
  const stamper = (start: number, wrote?: () => void) => createStamper({ now: () => start }, "dPhone", start, wrote);
  const newVersion = { changedPages: [{ from: 2, to: 3 }], removedPages: 0, previousSha: "old", at: 5 };
  const stateOf = async (store: DocumentStore, id: string): Promise<DocumentStateRow> => {
    const state = await store.state(id);
    if (!state) throw new Error(`no state for ${id}`);
    return state;
  };
  const acknowledged = (store: { seenRows(): { key: string; value: string; t: number; device: string }[] }) =>
    store.seenRows().map((r) => [r.key, r.value, r.t, r.device]).sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1));

  it("stamp only a change of what the student acknowledged, not this device's new-version flag, and only it asks for a sync", async () => {
    const db = openNodeDb();
    await migrate(db);
    let asked = 0;
    const store = await openDocumentStore(db, stamper(100, () => void asked++));
    await store.putDocument(row("1001"));
    await store.putState({ id: "1001", seenAt: 50, seenSha: "a", newVersion: null, updatedAt: 50 });
    const seen = { kind: "documentSeen", key: "1001", value: '{"seenAt":50,"seenSha":"a"}', t: 101, device: "dPhone", deleted: false };
    expect([store.seenRows(), asked]).toEqual([[seen], 1]);
    // A download found a new version: the flag is this device's, the acknowledgment keeps its stamp.
    await store.putState({ id: "1001", seenAt: 50, seenSha: "a", newVersion, updatedAt: 60 });
    expect([(await openDocumentStore(db)).seenRows(), asked]).toEqual([[seen], 1]);
  });

  it("made while a download was in flight stay with their stamp, the student's and another device's", async () => {
    const db = openNodeDb();
    await migrate(db);
    const store = await openDocumentStore(db, stamper(100));
    for (const id of ["1001", "1002"]) {
      await store.putDocument(row(id));
      await store.putState({ id, seenAt: 50, seenSha: "old", newVersion: null, updatedAt: 50 });
    }
    // Both downloads read the state, then the student opens the first file here and another device acknowledges the second
    // one's new version ("a", the one these downloads put on disk), and then the downloads set the new-version flag.
    const read = [await stateOf(store, "1001"), await stateOf(store, "1002")];
    await store.putState({ id: "1001", seenAt: 80, seenSha: "old", newVersion: null, updatedAt: 80 });
    await store.applySeen({ id: "1002", seenAt: 90, seenSha: "a", t: 500, by: "dPad" });
    for (const from of read) await store.putState({ ...from, newVersion, updatedAt: 95 }, from);
    for (const current of [store, await openDocumentStore(db)]) {
      expect((await current.states()).map((s) => [s.id, s.seenAt, s.seenSha, s.newVersion !== null])).toEqual([
        ["1001", 80, "old", true],
        ["1002", 90, "a", false],
      ]);
      expect(acknowledged(current)).toEqual([
        ["1001", '{"seenAt":80,"seenSha":"old"}', 103, "dPhone"],
        ["1002", '{"seenAt":90,"seenSha":"a"}', 500, "dPad"],
      ]);
    }
  });

  it("move to a successor with their stamp, unless another device acknowledged the successor later", async () => {
    const db = openNodeDb();
    await migrate(db);
    const store = await openDocumentStore(db, stamper(100));
    for (const id of ["1001", "1002"]) {
      await store.putDocument(row(id));
      await store.putState({ id, seenAt: 50, seenSha: "a", newVersion: null, updatedAt: 50 });
    }
    // The other device listed the second successor first and acknowledged it; this one adopts both predecessors' rows.
    await store.applySeen({ id: "1006", seenAt: 70, seenSha: "b", t: 500, by: "dPad" });
    for (const [predecessor, successor] of [["1001", "1005"], ["1002", "1006"]] as const) {
      const from = await stateOf(store, predecessor);
      await store.putDocument(row(successor));
      await store.putState({ ...from, id: successor, updatedAt: 90 }, from);
      await store.deleteDocument(predecessor);
    }
    expect(acknowledged(store)).toEqual([
      ["1005", '{"seenAt":50,"seenSha":"a"}', 101, "dPhone"],
      ["1006", '{"seenAt":70,"seenSha":"b"}', 500, "dPad"],
    ]);
  });

  it("from another device are taken only over an older one, of a listed document or not", async () => {
    const db = openNodeDb();
    await migrate(db);
    const store = await openDocumentStore(db, stamper(100));
    await store.putDocument(row("1001"));
    await store.putState({ id: "1001", seenAt: 50, seenSha: "a", newVersion: null, updatedAt: 50 });
    expect(await store.applySeen({ id: "1001", seenAt: 40, seenSha: "z", t: 100, by: "dPad" })).toBe(false);
    expect(await store.applySeen({ id: "1003", seenAt: 70, seenSha: "c", t: 500, by: "dPad" })).toBe(true);
    expect(await store.applySeen({ id: "1003", seenAt: 60, seenSha: "b", t: 400, by: "dMac" })).toBe(false);
    for (const current of [store, await openDocumentStore(db)]) {
      expect((await current.states()).map((s) => [s.id, s.seenAt, s.seenSha])).toEqual([["1001", 50, "a"], ["1003", 70, "c"]]);
    }
  });

  it("made before sync existed give way to another device's, also when a download moved their row's time since", async () => {
    const db = openNodeDb();
    await migrate(db, MIGRATIONS.slice(0, 8));
    // Acknowledged long ago; this morning's download of a new version moved the row's time.
    await db.exec(`INSERT INTO device_value (key, value) VALUES ('deviceId', '"dPhone"')`);
    await db.exec(`INSERT INTO document_state (id, seen_at, seen_sha, new_version, updated_at) VALUES ('1001', 50, 'old', NULL, 1800000000000)`);
    await migrate(db);
    const store = await openDocumentStore(db, stamper(1_800_000_000_100));
    await store.putDocument(row("1001"));
    expect(store.seenRows().map((r) => [r.key, r.t, r.device])).toEqual([["1001", 1, "dPhone"]]);
    // The iPad acknowledged the new version before that download.
    expect(await store.applySeen({ id: "1001", seenAt: 1_790_000_000_000, seenSha: "a", t: 1_790_000_000_000, by: "dPad" })).toBe(true);
    expect((await store.state("1001"))?.seenSha).toBe("a");
  });

  it("pass on only documents this device lists, and none before an acknowledgment", async () => {
    const db = openNodeDb();
    await migrate(db);
    const store = await openDocumentStore(db, stamper(100));
    await store.putDocument(row("1001"));
    await store.putState({ id: "1001", seenAt: null, seenSha: null, newVersion: null, updatedAt: 1 });
    await store.putState({ id: "1002", seenAt: 7, seenSha: "b", newVersion: null, updatedAt: 7 });
    expect(store.seenRows()).toEqual([]);
  });

  it("take another device's acknowledgment, clearing a new version only when that version was acknowledged", async () => {
    const db = openNodeDb();
    await migrate(db);
    const store = await openDocumentStore(db, stamper(100));
    await store.putDocument(row("1001"));
    await store.putDocument(row("1002"));
    await store.putState({ id: "1001", seenAt: 10, seenSha: "old", newVersion, updatedAt: 10 });
    await store.putState({ id: "1002", seenAt: 10, seenSha: "old", newVersion, updatedAt: 10 });
    // The other device opened the version this one has ("a"), and an older one of the second.
    await store.applySeen({ id: "1001", seenAt: 70, seenSha: "a", t: 500, by: "dPad" });
    await store.applySeen({ id: "1002", seenAt: 70, seenSha: "older", t: 500, by: "dPad" });
    // A document this device hasn't listed yet keeps it for its first listing.
    await store.applySeen({ id: "1003", seenAt: 70, seenSha: "c", t: 500, by: "dPad" });
    for (const current of [store, await openDocumentStore(db)]) {
      expect((await current.states()).map((s) => [s.id, s.seenAt, s.seenSha, s.newVersion !== null])).toEqual([
        ["1001", 70, "a", false],
        ["1002", 70, "older", true],
        ["1003", 70, "c", false],
      ]);
      expect(current.seenRows().map((r) => [r.key, r.t, r.device])).toEqual([["1001", 500, "dPad"], ["1002", 500, "dPad"]]);
    }
  });
});
