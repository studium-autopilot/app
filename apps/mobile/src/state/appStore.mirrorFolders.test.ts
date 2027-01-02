/** The same document's notes in two folders on the student's server: neither goes on from the other, and a deletion counts only in its own. */
import { cpSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openNodeDb } from "../data/testing/nodeDb";
import { DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";
import { closeStores, copied, held, HOUR, named, pdfs, refreshed, shaOf } from "./testing/mirrorCopied";
import { onServer, pushed } from "./testing/mirrorStore";
import { until } from "./testing/until";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

describe("notes in the same file of two folders", () => {
  const SECOND = "notes in the second folder";

  it.each([0, 1])(
    "both stay when the student picks another folder on Android and then the first again (%s)",
    async (n) => {
      const { env, store, state, server, documents, notes } = await copied();
      const file = relative(documents, pdfs(documents).sort()[n] ?? "");
      const [first, second] = [join(env.root, "Documents-first"), join(env.root, "Documents-second")];
      await until(() => renameSync(documents, first));
      mkdirSync(documents);
      state.folder = "B";
      await refreshed(store, state);
      await refreshed(store, state);
      writeFileSync(join(documents, file), SECOND);
      await refreshed(store, state);
      expect(named(server)).toContain(shaOf(SECOND));

      await until(() => renameSync(documents, second));
      await until(() => renameSync(first, documents));
      state.folder = "A";
      await refreshed(store, state);
      await refreshed(store, state);
      expect(onServer(server).blobs).toEqual(expect.arrayContaining([notes, shaOf(SECOND)]));
      expect(named(server)).toEqual(expect.arrayContaining([notes, shaOf(SECOND)]));
    },
  );

  it("both stay at the first push after an update from a version that kept no folder", async () => {
    const { env, store, state, server, open, documents, annotated, notes } = await copied();
    const [first, second] = [join(env.root, "Documents-first"), join(env.root, "Documents-second")];
    await until(() => renameSync(documents, first));
    mkdirSync(documents);
    state.folder = "B";
    await refreshed(store, state);
    await refreshed(store, state);
    writeFileSync(annotated, SECOND);
    await refreshed(store, state);
    await closeStores();
    const db = openNodeDb(env.dbPath);
    await db.run("UPDATE device_value SET value = json_remove(value, '$.place') WHERE key = 'mirror'");
    await db.close();
    await until(() => renameSync(documents, second));
    await until(() => renameSync(first, documents));
    state.folder = "A";
    const updated = await open(env);
    await refreshed(updated, state);
    await refreshed(updated, state);
    expect(onServer(server).blobs).toEqual(expect.arrayContaining([notes, shaOf(SECOND)]));
  });

  it.each(["the app ends before it notes the folder", "ILIAS renames the file"])(
    "stay when the student deletes the file in a copy of the folder while the switch is off (%s)",
    async (then) => {
      const { env, store, state, server, open, documents, annotated, notes } = await copied();
      const [first, second] = [join(env.root, "Documents-first"), join(env.root, "Documents-second")];
      await store.actions.mirror.setMirrorOn(false);
      const db = openNodeDb(env.dbPath);
      const [stored] = await db.all<{ value: string }>("SELECT value FROM device_value WHERE key = 'mirror'");
      cpSync(documents, second, { recursive: true, preserveTimestamps: true });
      await until(() => renameSync(documents, first));
      await until(() => renameSync(second, documents));
      state.folder = "B";
      await refreshed(store, state);
      rmSync(annotated);
      await refreshed(store, state);
      await closeStores();
      if (then === "ILIAS renames the file")
        await db.run(
          "UPDATE doc_document SET data = json_set(data, '$.name', 'Neuer Name.pdf') WHERE json_extract(data, '$.deletedAt') IS NOT NULL",
        );
      else await db.run("UPDATE device_value SET value = ? WHERE key = 'mirror'", [stored?.value ?? ""]);
      await db.close();
      await until(() => renameSync(documents, second));
      await until(() => renameSync(first, documents));
      state.folder = "A";
      const again = await open(env);
      await again.actions.mirror.setMirrorOn(true);
      await pushed(again);
      await refreshed(again, state);
      expect(existsSync(annotated)).toBe(true);
      expect(held(server, notes)).toBe("the student's notes");
    },
  );

  it.each([true, false])(
    "stay when only refreshes that end early saw the folder a file was deleted in (switch on: %s)",
    async (on) => {
      const { env, store, state, server, open, documents, annotated, notes } = await copied();
      const [first, second] = [join(env.root, "Documents-first"), join(env.root, "Documents-second")];
      if (!on) await store.actions.mirror.setMirrorOn(false);
      cpSync(documents, second, { recursive: true, preserveTimestamps: true });
      await until(() => renameSync(documents, first));
      await until(() => renameSync(second, documents));
      state.folder = "B";
      state.now += HOUR;
      await store.backgroundRefresh(AbortSignal.abort());
      rmSync(annotated);
      state.now += HOUR;
      await store.backgroundRefresh(AbortSignal.abort());
      await closeStores();
      const db = openNodeDb(env.dbPath);
      const DELETED = "json_extract(data, '$.deletedAt') IS NOT NULL";
      expect(await db.all(`SELECT id FROM doc_document WHERE ${DELETED}`)).toHaveLength(1);
      await db.run(`UPDATE doc_document SET data = json_set(data, '$.name', 'Neuer Name.pdf') WHERE ${DELETED}`);
      await db.close();
      await until(() => renameSync(documents, second));
      await until(() => renameSync(first, documents));
      state.folder = "A";
      const again = await open(env);
      await again.actions.mirror.setMirrorOn(true);
      await pushed(again);
      await refreshed(again, state);
      expect(held(server, notes)).toBe("the student's notes");
    },
  );

  it("both stay when iCloud Drive goes off and comes back", async () => {
    const { env, store, state, server, documents, annotated, notes } = await copied({ inCloud: true });
    state.account = null;
    await refreshed(store, state);
    await refreshed(store, state);
    writeFileSync(join(env.root, "Documents", relative(documents, annotated)), SECOND);
    await refreshed(store, state);
    expect(named(server)).toContain(shaOf(SECOND));
    state.account = "a";
    await refreshed(store, state);
    await refreshed(store, state);
    expect(onServer(server).blobs).toEqual(expect.arrayContaining([notes, shaOf(SECOND)]));
    expect(named(server)).toEqual(expect.arrayContaining([notes, shaOf(SECOND)]));
  });

  it("both stay when the folder changes while a push runs, which then takes no file of the other one", async () => {
    const { env, store, state, server, documents, annotated } = await copied();
    const [, other = ""] = pdfs(documents).sort();
    writeFileSync(other, "notes in the other file");
    await refreshed(store, state);
    for (const file of [annotated, other]) writeFileSync(file, `more notes in ${basename(file)}`);
    state.onUpload = () => {
      state.onUpload = null;
      renameSync(documents, join(env.root, "Documents-first"));
      mkdirSync(join(other, ".."), { recursive: true });
      writeFileSync(other, SECOND);
      state.folder = "B";
    };
    await refreshed(store, state);
    await refreshed(store, state);
    expect(onServer(server).blobs).toEqual(expect.arrayContaining([shaOf("notes in the other file"), shaOf(SECOND)]));
  });
});
