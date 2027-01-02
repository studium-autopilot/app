/**
 * The copy on the student's server when this device loses its files: their notes may be nowhere else by then (`mirrorKeep.ts`).
 */
import { copyFileSync, existsSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openNodeDb } from "../data/testing/nodeDb";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";
import { closeStores, copied, expectAllKept, HOUR, refreshed, shaOf } from "./testing/mirrorCopied";
import { LOGIN, onServer, pushed } from "./testing/mirrorStore";
import { until } from "./testing/until";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

describe("the copy on the student's server", () => {
  it.each([null, "b"])("keeps the notes when iCloud Drive goes off or changes its account (%s)", async (account) => {
    const { store, state, server, notes, before } = await copied({ inCloud: true });
    state.account = account;
    await refreshed(store, state);
    const after = onServer(server);
    expectAllKept(after, before, notes);
    // ILIAS's file has its place again, the notes lie beside it.
    expect(after.manifest?.files).toHaveLength((before.manifest?.files.length ?? 0) + 1);
    expect(after.manifest?.files.find((file) => file.sha256 === notes)?.path).toMatch(/ \(mit Notizen\)\.pdf$/);
    expect(store.getSnapshot().mirror).toMatchObject({ problem: null, files: after.manifest?.files.length });
    // Nothing more goes while nothing changes.
    const requests = server.requests.length;
    await store.foreground();
    await pushed(store);
    expect(server.requests).toHaveLength(requests);

    // The iCloud Drive of before is back with the annotated file: one file again.
    state.account = "a";
    await refreshed(store, state);
    await refreshed(store, state);
    expect(onServer(server).blobs).toContain(notes);
  });

  it("stays whole when a push runs before anything loaded again", async () => {
    const { env, state, server, open, notes, before } = await copied({ inCloud: true });
    await closeStores();
    state.account = null;
    state.now += HOUR;
    const again = await open(env);
    await again.actions.mirror.checkMirror();
    await pushed(again);
    expectAllKept(onServer(server), before, notes);
    expect(onServer(server).manifest?.files).toEqual(before.manifest?.files);
  });

  it("keeps the notes when a backup comes onto another phone, whose downloads aren't in it", async () => {
    const { env, state, server, open, notes, before } = await copied();
    await closeStores();
    const phone = createTestEnvironment();
    for (const suffix of ["", "-wal"])
      if (existsSync(env.dbPath + suffix)) copyFileSync(env.dbPath + suffix, phone.dbPath + suffix);
    for (const key of ["uni.username", "uni.password", "mirror.password"])
      await phone.secrets.set(key, (await env.secrets.get(key)) ?? "");
    state.marked = false;
    await refreshed(await open(phone), state);
    expectAllKept(onServer(server), before, notes);
  });

  it("keeps the notes when another phone without the backup takes the copy over", async () => {
    const { state, server, open, notes, before } = await copied();
    await closeStores();
    state.marked = false;
    const other = await open(createTestEnvironment());
    await other.actions.account.saveUniLogin("demo", "x");
    await other.actions.account.refresh();
    expect(await other.actions.mirror.enableMirror(LOGIN)).toBe("other-device");
    await other.actions.mirror.takeOverMirror();
    await pushed(other);
    expectAllKept(onServer(server), before, notes);
    expect(other.getSnapshot().mirror.problem).toBeNull();
  });

  it("keeps the notes when the other device deleted its own copy of the file before it takes over", async () => {
    const { state, server, open, documents, annotated, notes, before } = await copied();
    await closeStores();
    state.marked = false;
    const tablet = createTestEnvironment();
    const other = await open(tablet);
    await other.actions.account.saveUniLogin("demo", "x");
    await other.actions.account.refresh();
    state.now += HOUR;
    await other.actions.account.refresh();
    rmSync(join(tablet.root, "Documents", relative(documents, annotated)));
    state.now += HOUR;
    await other.actions.account.refresh();
    expect(await other.actions.mirror.enableMirror(LOGIN)).toBe("other-device");
    await other.actions.mirror.takeOverMirror();
    await pushed(other);
    expectAllKept(onServer(server), before, notes);
  });

  it("stays whole while Android can't read the folder", async () => {
    const { env, store, state, server, documents, before } = await copied();
    await until(() => renameSync(documents, join(env.root, "Documents-out")));
    state.folder = null;
    await refreshed(store, state);
    expect(onServer(server)).toEqual(before);
  });

  it("follows the student: more notes replace theirs without a second copy, a deleted file goes", async () => {
    const { store, state, server, annotated, notes, before } = await copied();
    writeFileSync(annotated, "the student's notes, and more of them");
    await refreshed(store, state);
    const more = shaOf("the student's notes, and more of them");
    expect(onServer(server).blobs).toContain(more);
    expect(onServer(server).blobs).not.toContain(notes);
    expect(onServer(server).manifest?.files).toHaveLength(before.manifest?.files.length ?? 0);

    rmSync(annotated);
    await refreshed(store, state);
    expect(onServer(server).blobs).not.toContain(more);
    expect(onServer(server).manifest?.files).toHaveLength((before.manifest?.files.length ?? 0) - 1);
  });

  it.each(["writes on", "deletes the file", "loses the folder"])(
    "forgets no upload whose manifest failed when the student then %s",
    async (then) => {
      const { env, store, state, server, documents, annotated, notes, before } = await copied();
      const count = before.manifest?.files.length ?? 0;
      writeFileSync(annotated, "the student's notes, and more of them");
      state.full = true;
      await refreshed(store, state);
      const more = shaOf("the student's notes, and more of them");
      expect(onServer(server).blobs).toContain(more);
      expect(onServer(server).manifest).toEqual(before.manifest);

      state.full = false;
      if (then === "writes on") writeFileSync(annotated, "the student's notes, all of them");
      else if (then === "deletes the file") rmSync(annotated);
      else {
        await until(() => renameSync(documents, join(env.root, "Documents-out")));
        state.folder = null;
      }
      await refreshed(store, state);
      const { blobs, manifest } = onServer(server);
      expect(blobs).not.toContain(notes);
      expect(blobs.includes(more)).toBe(then === "loses the folder");
      expect(blobs.includes(shaOf("the student's notes, all of them"))).toBe(then === "writes on");
      expect(manifest?.files).toHaveLength(then === "deletes the file" ? count - 1 : count);
      expect(new Set(manifest?.files.map((file) => file.sha256))).toEqual(new Set(blobs));
    },
  );

  it("takes a file ILIAS has under a new id for the one it was", async () => {
    const { env, state, server, open, annotated, notes, before } = await copied();
    await closeStores();
    const db = openNodeDb(env.dbPath);
    const rows = await db.all<{ id: string; data: string }>("SELECT id, data FROM doc_document");
    const old = rows.find((row) => annotated.endsWith((JSON.parse(row.data) as { name: string }).name));
    // What `adoptPredecessor` leaves when a teacher uploads the file anew.
    const row = JSON.stringify({ ...JSON.parse(old?.data ?? "{}"), id: "999999", replaces: [old?.id] });
    await db.run("DELETE FROM doc_document WHERE id = ?", [old?.id ?? ""]);
    await db.run("INSERT INTO doc_document (id, data) VALUES (?, ?)", ["999999", row]);
    await db.close();

    const again = await open(env);
    const push = async () => {
      state.now += HOUR;
      await again.actions.mirror.setMirrorOn(false);
      await again.actions.mirror.setMirrorOn(true);
      await pushed(again);
    };
    await push();
    expect(onServer(server).manifest?.files).toHaveLength(before.manifest?.files.length ?? 0);
    expect(onServer(server).blobs).toContain(notes);
    writeFileSync(annotated, "the student's notes, and more of them");
    await push();
    expect(onServer(server).manifest?.files).toHaveLength(before.manifest?.files.length ?? 0);
    expect(onServer(server).blobs).not.toContain(notes);
  });
});
