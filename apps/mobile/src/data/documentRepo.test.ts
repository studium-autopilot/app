import { describe, expect, it } from "vitest";
import type { DocumentRow } from "@studium-autopilot/uni";
import type { SqlParams } from "./db";
import { openDocumentStore } from "./documentRepo";
import { migrate } from "./migrations";
import { createStamper } from "./stamp";
import { openNodeDb } from "./testing/nodeDb";

const row = (id: string): DocumentRow => ({
  id,
  courseId: "1000",
  parentId: "1000",
  type: "file",
  title: id,
  url: "https://x",
  description: "",
  properties: ["pdf"],
  extension: "pdf",
  size: 1,
  modifiedDate: null,
  listing: "",
  position: 0,
  blockTitle: "",
  name: `${id}.pdf`,
  firstSeenAt: 0,
  removedAt: null,
  file: "local",
  downloadStartedAt: null,
  sha256: "a",
  bytes: 1,
  fileModifiedAt: 1,
  fileListing: "",
  downloadedAt: 0,
  oversize: false,
  failures: 0,
  retryAt: 0,
  deletedAt: null,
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
    const failing = {
      ...db,
      run: (sql: string, params?: SqlParams) =>
        full && sql.includes("document_state") ? Promise.reject(new Error("disk full")) : db.run(sql, params),
    };
    const store = await openDocumentStore(failing);
    await store.putDocument(row("1001"));
    await store.putState({ id: "1001", seenAt: 1, seenSha: "a", newVersion: null, updatedAt: 1 });
    full = true;
    await expect(
      store.putState({ id: "1001", seenAt: 2, seenSha: "b", newVersion: null, updatedAt: 2 }),
    ).rejects.toThrow("disk full");
    expect(await store.state("1001")).toMatchObject({ seenAt: 1, seenSha: "a" });
  });

  it("changes the sync-state row one change at a time: a change while another is written keeps both", async () => {
    const db = openNodeDb();
    await migrate(db);
    // The first write of the row waits until released: a sync's backoff and a pending move's state written at once.
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    let first = true;
    const slow = {
      ...db,
      run: async (sql: string, params?: SqlParams) => {
        if (sql.includes("doc_sync_state") && first) {
          first = false;
          await held;
        }
        return db.run(sql, params);
      },
    };
    const store = await openDocumentStore(slow);
    const backoff = store.updateSyncState((state) => ({ ...state, backoffUntil: 5 }));
    const version = store.updateSyncState((state) => ({ ...state, listingVersion: 7 }));
    release();
    await Promise.all([backoff, version]);
    for (const current of [store, await openDocumentStore(db)]) {
      expect(await current.syncState()).toMatchObject({ backoffUntil: 5, listingVersion: 7 });
    }
  });

  it("goes on with the next change of the sync-state row after the database refused one", async () => {
    const db = openNodeDb();
    await migrate(db);
    let refuse = true;
    const failing = {
      ...db,
      run: (sql: string, params?: SqlParams) => {
        if (sql.includes("doc_sync_state") && refuse) {
          refuse = false;
          return Promise.reject(new Error("disk full"));
        }
        return db.run(sql, params);
      },
    };
    const store = await openDocumentStore(failing);
    const refused = store.updateSyncState((state) => ({ ...state, backoffUntil: 5 }));
    const next = store.updateSyncState((state) => ({ ...state, listingVersion: 7 }));
    await expect(refused).rejects.toThrow("disk full");
    await next;
    for (const current of [store, await openDocumentStore(db)]) {
      expect(await current.syncState()).toMatchObject({ backoffUntil: null, listingVersion: 7 });
    }
  });

  it("stamps acknowledgments only on student changes and accepts only newer remote acknowledgments", async () => {
    const db = openNodeDb();
    await migrate(db);
    let asked = 0;
    const store = await openDocumentStore(
      db,
      createStamper({ now: () => 100 }, "dPhone", 100, () => void asked++),
    );
    const newVersion = { changedPages: [{ from: 2, to: 3 }], removedPages: 0, previousSha: "old", at: 5 };
    await store.putDocument(row("1001"));
    await store.putState({ id: "1001", seenAt: 50, seenSha: "old", newVersion, updatedAt: 50 });
    expect(asked).toBe(1);
    await store.putState({ id: "1001", seenAt: 50, seenSha: "old", newVersion: null, updatedAt: 60 });
    expect(asked).toBe(1);
    expect(await store.applySeen({ id: "1001", seenAt: 40, seenSha: "z", t: 100, by: "dPad" })).toBe(false);
    expect(await store.applySeen({ id: "1001", seenAt: 70, seenSha: "a", t: 500, by: "dPad" })).toBe(true);
    expect(await (await openDocumentStore(db)).state("1001")).toMatchObject({
      seenAt: 70,
      seenSha: "a",
      newVersion: null,
    });
  });

  it("drops the hint on a new version another device's student has seen, also while a newer one loads", async () => {
    const db = openNodeDb();
    await migrate(db);
    const store = await openDocumentStore(db);
    const newVersion = { changedPages: [{ from: 2, to: 3 }], removedPages: 0, previousSha: "old", at: 5 };
    await store.putDocument({ ...row("1001"), file: "downloading", downloadStartedAt: 90 });
    await store.putState({ id: "1001", seenAt: 50, seenSha: "old", newVersion, updatedAt: 50 });
    await store.applySeen({ id: "1001", seenAt: 70, seenSha: "a", t: 500, by: "dPad" });
    expect(await store.state("1001")).toMatchObject({ seenSha: "a", newVersion: null });
  });
});
