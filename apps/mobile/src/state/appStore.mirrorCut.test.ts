/**
 * The copy on the student's server when a push is cut off: an answer that never comes, a file that changes on the way, a manifest
 * the next push can't read. Whatever arrived before counts, and the next push settles it.
 */
import { renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openNodeDb } from "../data/testing/nodeDb";
import type { MirrorValues } from "../services/mirror/values";
import { DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";
import { closeStores, copied, pdfs, refreshed, shaOf } from "./testing/mirrorCopied";
import { onServer, pushed } from "./testing/mirrorStore";
import { until } from "./testing/until";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

const MANIFEST = "studium-autopilot/manifest.json";

/** The manifest names exactly what is there. */
function expectWhole({ blobs, manifest }: ReturnType<typeof onServer>): void {
  expect(new Set(manifest?.files.map((file) => file.sha256))).toEqual(new Set(blobs));
}

/** Another manifest with the same files: the next push asks for every blob again. */
function touchManifest({ files }: { files: Map<string, Uint8Array> }): void {
  files.set(MANIFEST, new TextEncoder().encode(`${new TextDecoder().decode(files.get(MANIFEST))} `));
}

describe("a push that is cut off", () => {
  it.each(["the student's notes", "other notes"])(
    "keeps notes two files share when one is deleted and the other out of reach (%s)",
    async (text) => {
      const { env, store, state, server, documents, annotated } = await copied();
      const other = pdfs(documents).sort()[1] ?? "";
      for (const file of [annotated, other]) writeFileSync(file, text);
      state.full = true;
      await refreshed(store, state);
      rmSync(annotated);
      await refreshed(store, state);

      state.full = false;
      await until(() => renameSync(documents, join(env.root, "Documents-out")));
      state.folder = null;
      await refreshed(store, state);
      const listed = () => onServer(server).manifest?.files.filter((file) => file.sha256 === shaOf(text)) ?? [];
      expect(onServer(server).blobs).toContain(shaOf(text));
      expect(listed()).not.toHaveLength(0);

      // Only the folder itself can show that the deleted one isn't in it.
      await until(() => renameSync(join(env.root, "Documents-out"), documents));
      state.folder = "A";
      await refreshed(store, state);
      expect(onServer(server).blobs).toContain(shaOf(text));
      expect(listed()).toHaveLength(1);
    },
  );

  it.each([true, false])(
    "takes a deleted file's notes off once the folder is back in reach, and then is quiet (notes named: %s)",
    async (wereNamed) => {
      const { env, store, state, server, documents, annotated, notes, before } = await copied();
      state.full = true;
      if (!wereNamed) {
        writeFileSync(annotated, "the student's notes, and more of them");
        await refreshed(store, state);
      }
      rmSync(annotated);
      await refreshed(store, state);
      Object.assign(state, { full: false, folder: null });
      await until(() => renameSync(documents, join(env.root, "Documents-out")));
      await refreshed(store, state);
      await refreshed(store, state);
      const last = wereNamed ? notes : shaOf("the student's notes, and more of them");
      expect(onServer(server).blobs).toContain(last);

      await until(() => renameSync(join(env.root, "Documents-out"), documents));
      state.folder = "A";
      await refreshed(store, state);
      expect(onServer(server).blobs).not.toContain(notes);
      expect(onServer(server).blobs).not.toContain(last);
      expect(onServer(server).manifest?.files).toHaveLength((before.manifest?.files.length ?? 0) - 1);
      const asked = server.requests.length;
      await refreshed(store, state);
      expect(server.requests).toHaveLength(asked);
    },
  );

  it("names an upload whose answer got lost, also when the file is out of reach by then", async () => {
    const { env, store, state, server, documents, annotated, notes, before } = await copied();
    writeFileSync(annotated, "the student's notes, and more of them");
    const more = shaOf("the student's notes, and more of them");
    state.losesAnswerTo = "PUT blob";
    await refreshed(store, state);
    expect(onServer(server).blobs).toContain(more);
    expect(onServer(server).manifest?.files.map((file) => file.sha256)).not.toContain(more);

    await until(() => renameSync(documents, join(env.root, "Documents-out")));
    state.folder = null;
    await refreshed(store, state);
    const { blobs, manifest } = onServer(server);
    expect(blobs).toContain(more);
    expect(blobs).not.toContain(notes);
    expect(manifest?.files).toHaveLength(before.manifest?.files.length ?? 0);
    expect(new Set(manifest?.files.map((file) => file.sha256))).toEqual(new Set(blobs));
  });

  it("keeps notes a file got on its way up, when the file they were in first is deleted", async () => {
    const { env, store, state, server, documents, annotated, notes } = await copied();
    const [, one = "", two = ""] = pdfs(documents).sort();
    writeFileSync(one, "one");
    writeFileSync(two, "two");
    rmSync(annotated);
    // Whichever goes first, the other one gets the bytes of a file that is up already.
    state.onUpload = () => {
      state.onUpload = null;
      writeFileSync(one, "the student's notes");
      writeFileSync(two, "the student's notes");
    };
    state.full = true;
    await refreshed(store, state);

    state.full = false;
    await until(() => renameSync(documents, join(env.root, "Documents-out")));
    state.folder = null;
    await refreshed(store, state);
    expect(onServer(server).blobs).toContain(notes);
    expectWhole(onServer(server));
  });

  it("uploads a file again whose DELETE arrived without its answer", async () => {
    const { store, state, server, documents, annotated, notes } = await copied();
    const other = pdfs(documents).sort()[1] ?? "";
    rmSync(annotated);
    state.losesAnswerTo = "DELETE blob";
    await refreshed(store, state);
    expect(onServer(server).blobs).not.toContain(notes);

    writeFileSync(other, "the student's notes");
    await refreshed(store, state);
    expect(onServer(server).blobs).toContain(notes);
    expectWhole(onServer(server));
  });

  it("brings back no version a later one replaced while its DELETE waits", async () => {
    const { store, state, server, annotated, before } = await copied();
    writeFileSync(annotated, "more");
    state.full = true;
    await refreshed(store, state);
    state.full = false;
    writeFileSync(annotated, "all of them");
    state.refusesDelete = true;
    await refreshed(store, state);
    expect(onServer(server).blobs).toContain(shaOf("more"));

    state.refusesDelete = false;
    await refreshed(store, state);
    expect(onServer(server).manifest?.files).toHaveLength(before.manifest?.files.length ?? 0);
    expect(onServer(server).blobs).toContain(shaOf("all of them"));
    expectWhole(onServer(server));
  });

  it("asks the server again for what an older version of the app took for known", async () => {
    const { env, state, server, open, annotated } = await copied();
    await closeStores();
    const db = openNodeDb(env.dbPath);
    const [row] = await db.all<{ value: string }>("SELECT value FROM device_value WHERE key = 'mirror'");
    const { named: _, ...older } = JSON.parse(row?.value ?? "{}") as { named: unknown; known: string[] };
    await db.run("UPDATE device_value SET value = ? WHERE key = 'mirror'", [
      JSON.stringify({ ...older, known: [...older.known, shaOf("deleted there")] }),
    ]);
    await db.close();
    writeFileSync(annotated, "deleted there");
    await refreshed(await open(env), state);
    expect(onServer(server).blobs).toContain(shaOf("deleted there"));
    expectWhole(onServer(server));
  });

  it.each([
    ["this version of the app", false],
    ["an earlier one, which didn't keep the download", true],
  ])(
    "takes notes of an earlier download for no version of a new one iCloud only shows a placeholder of (%s)",
    async (_, old) => {
      const { env, state, server, open, documents, annotated, notes } = await copied();
      await closeStores();
      const db = openNodeDb(env.dbPath);
      const rows = await db.all<{ id: string; data: string }>("SELECT id, data FROM doc_document");
      const file = rows.find((row) => annotated.endsWith((JSON.parse(row.data) as { name: string }).name));
      const data = JSON.stringify({ ...JSON.parse(file?.data ?? "{}"), downloadedAt: state.now });
      await db.run("UPDATE doc_document SET data = ? WHERE id = ?", [data, file?.id ?? ""]);
      if (old) {
        const [row] = await db.all<{ value: string }>("SELECT value FROM device_value WHERE key = 'mirror'");
        const {
          mine: _mine,
          named: _named,
          unnamed: _unnamed,
          hashes,
          ...rest
        } = JSON.parse(row?.value ?? "{}") as MirrorValues;
        const before = Object.entries(hashes).map(([id, { downloadedAt: __, ...hash }]) => [id, hash]);
        expect(before).not.toEqual([]);
        await db.run("UPDATE device_value SET value = ? WHERE key = 'mirror'", [
          JSON.stringify({ ...rest, hashes: Object.fromEntries(before) }),
        ]);
      }
      await db.close();

      const again = await open(env);
      state.placeholder = basename(annotated);
      // Without a change elsewhere nothing would go.
      writeFileSync(pdfs(documents).sort()[1] ?? "", "other notes");
      await refreshed(again, state);
      state.placeholder = null;
      writeFileSync(annotated, "notes on the new one");
      await refreshed(again, state);
      expect(onServer(server).blobs).toEqual(expect.arrayContaining([notes, shaOf("notes on the new one")]));
      expectWhole(onServer(server));
    },
  );

  it("writes the manifest again when the server's isn't the one it last heard of", async () => {
    const { store, state, server, annotated, notes, before } = await copied();
    writeFileSync(annotated, "the student's notes, and more of them");
    state.losesAnswerTo = "PUT manifest";
    await refreshed(store, state);
    expect(onServer(server).manifest).not.toEqual(before.manifest);

    writeFileSync(annotated, "the student's notes");
    await refreshed(store, state);
    expect(onServer(server).blobs).toContain(notes);
    expectWhole(onServer(server));
  });

  it("names what only the server has again after its manifest was cut off", async () => {
    const { env, store, state, server, documents, before } = await copied();
    await until(() => renameSync(documents, join(env.root, "Documents-out")));
    state.folder = null;
    const whole = server.files.get(MANIFEST) ?? new Uint8Array();
    server.files.set(MANIFEST, whole.slice(0, whole.length / 2));
    await store.actions.mirror.setMirrorOn(false);
    await store.actions.mirror.setMirrorOn(true);
    await refreshed(store, state);
    expect(onServer(server)).toEqual(before);
  });

  it("asks for every file it names, also when the time ran out before", async () => {
    const { env, store, state, server, documents, notes } = await copied();
    await until(() => renameSync(documents, join(env.root, "Documents-out")));
    state.folder = null;
    server.files.delete(`studium-autopilot/blobs/${notes}`);
    touchManifest(server);
    state.losesAnswerTo = "HEAD blob";
    await refreshed(store, state);
    await refreshed(store, state);
    expectWhole(onServer(server));
  });

  it.each([0, 1])("uploads what two files share when one of them can't be read (%s)", async (unreadable) => {
    const { store, state, server, documents, notes } = await copied();
    const two = pdfs(documents).sort().slice(0, 2);
    for (const file of two) writeFileSync(file, "the student's notes");
    await refreshed(store, state);
    server.files.delete(`studium-autopilot/blobs/${notes}`);
    touchManifest(server);

    state.placeholder = basename(two[unreadable] ?? "");
    writeFileSync(pdfs(documents).sort()[2] ?? "", "other notes");
    await refreshed(store, state);
    expect(onServer(server).blobs).toContain(notes);
    expectWhole(onServer(server));
  });

  it("keeps the version that went up last when the push is ended there and iCloud then shows a placeholder", async () => {
    const { store, state, server, annotated } = await copied();
    writeFileSync(annotated, "the student's notes, and more of them");
    let off: Promise<unknown> = Promise.resolve();
    state.onUpload = () => {
      state.onUpload = null;
      off = store.actions.mirror.setMirrorOn(false);
    };
    await refreshed(store, state);
    await off;
    state.placeholder = basename(annotated);
    await store.actions.mirror.setMirrorOn(true);
    await pushed(store);
    expect(onServer(server).blobs).toContain(shaOf("the student's notes, and more of them"));
    expectWhole(onServer(server));
  });

  it("leaves the manifest of a later version of the app alone", async () => {
    const { store, state, server, annotated } = await copied();
    const later = new TextEncoder().encode('{"format":2,"entries":[]}');
    server.files.set(MANIFEST, later);
    writeFileSync(annotated, "the student's notes, and more of them");
    await refreshed(store, state);
    expect(server.files.get(MANIFEST)).toEqual(later);
    expect(store.getSnapshot().mirror.problem).toBe("other-device");
  });

  it("knows a file the student wrote into again when it comes back as iCloud's placeholder", async () => {
    const { env, store, state, server, documents, annotated, before } = await copied();
    const out = join(env.root, "Documents-out");
    await until(() => renameSync(documents, out));
    state.folder = null;
    await refreshed(store, state);
    await until(() => renameSync(out, documents));
    state.folder = "A";
    state.placeholder = basename(annotated);
    await refreshed(store, state);
    expect(onServer(server).manifest).toEqual(before.manifest);
  });
});
