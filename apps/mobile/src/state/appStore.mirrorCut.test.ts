/**
 * The copy on the student's server when a push is cut off: an answer that never comes, a file that changes on the way, a manifest
 * the next push can't read. Whatever arrived before counts, and the next push settles it.
 */
import { renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";
import { closeStores, copied, pdfs, refreshed, shaOf } from "./testing/mirrorCopied";
import { onServer } from "./testing/mirrorStore";
import { until } from "./testing/until";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

const MANIFEST = "studium-autopilot/manifest.json";

/** The manifest names exactly what is there. */
function expectWhole({ blobs, manifest }: ReturnType<typeof onServer>): void {
  expect(new Set(manifest?.files.map((file) => file.sha256))).toEqual(new Set(blobs));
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
      const { blobs, manifest } = onServer(server);
      expect(blobs).toContain(shaOf(text));
      expect(manifest?.files.filter((file) => file.sha256 === shaOf(text))).toHaveLength(1);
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
