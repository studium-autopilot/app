/**
 * Nothing leaves the student's server before what replaces it is there and whole: servers that keep a part of an upload that broke
 * off (rclone), and the same document's notes in two folders, neither of which goes on from the other.
 */
import { cpSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openNodeDb } from "../data/testing/nodeDb";
import { DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";
import { closeStores, copied, cutShort, pdfs, refreshed, shaOf } from "./testing/mirrorCopied";
import { onServer, pushed } from "./testing/mirrorStore";
import { until } from "./testing/until";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

const MORE = "the student's notes, and more of them";
type Copied = Awaited<ReturnType<typeof copied>>;
type Server = Copied["server"];

const held = ({ files }: Server, sha: string) => {
  const bytes = files.get(`studium-autopilot/blobs/${sha}`);
  return bytes && new TextDecoder().decode(bytes);
};
const named = (server: Server) => onServer(server).manifest?.files.map((file) => file.sha256) ?? [];

describe("an upload that broke off, on a server that keeps what arrived", () => {
  it.each([
    ["lost", false],
    ["late", false],
    ["lost", true],
  ] as const)(
    "goes up again, and the notes before it go only then (%s, no sizes: %s; bug: the half one counted as whole)",
    async (how, tellsNoSize) => {
      const { store, state, server, annotated, notes } = await copied();
      Object.assign(state, { cutsUpload: how, tellsNoSize });
      writeFileSync(annotated, MORE);
      await refreshed(store, state);
      expect(held(server, shaOf(MORE))).toBe(MORE.slice(0, 5));
      expect(onServer(server).blobs).toContain(notes);
      expect(named(server)).toContain(notes);

      await refreshed(store, state);
      expect(held(server, shaOf(MORE))).toBe(MORE);
      expect(named(server)).toContain(shaOf(MORE));
      expect(onServer(server).blobs).not.toContain(notes);
    },
  );

  it("is never named while the file is out of reach, and the whole notes before it stay", async () => {
    const { env, store, state, server, documents, annotated, notes } = await copied();
    state.cutsUpload = "lost";
    writeFileSync(annotated, MORE);
    await refreshed(store, state);
    await until(() => renameSync(documents, join(env.root, "Documents-out")));
    state.folder = null;
    await refreshed(store, state);
    await refreshed(store, state);
    expect(named(server)).toContain(notes);
    expect(named(server)).not.toContain(shaOf(MORE));
    expect(held(server, notes)).toBe("the student's notes");
    const asked = server.requests.length;
    await refreshed(store, state);
    expect(server.requests).toHaveLength(asked);
  });

  it("is completed after the update of an older version of the app that took it for whole, without a change", async () => {
    const { env, state, server, open, notes } = await copied();
    await closeStores();
    cutShort(server, notes);
    const db = openNodeDb(env.dbPath);
    await db.run(
      "UPDATE device_value SET value = json_remove(value, '$.named', '$.mine', '$.unnamed', '$.place') WHERE key = 'mirror'",
    );
    await db.close();
    await refreshed(await open(env), state);
    expect(held(server, notes)).toBe("the student's notes");
  });

  it("deletes nothing while a file isn't up whole, also what an earlier push was about to delete", async () => {
    const { store, state, server, annotated, notes } = await copied();
    state.refusesDelete = true;
    writeFileSync(annotated, MORE);
    await refreshed(store, state);
    expect(onServer(server).blobs).toEqual(expect.arrayContaining([notes, shaOf(MORE)]));

    // The server lost the end of both, and iCloud has the file away.
    cutShort(server, shaOf(MORE));
    server.files.set("studium-autopilot/manifest.json", new TextEncoder().encode("{"));
    Object.assign(state, { refusesDelete: false, placeholder: basename(annotated) });
    await refreshed(store, state);
    expect(held(server, notes)).toBe("the student's notes");

    state.placeholder = null;
    await refreshed(store, state);
    expect(held(server, shaOf(MORE))).toBe(MORE);
    expect(onServer(server).blobs).not.toContain(notes);
  });

  it("keeps what an earlier push was about to delete while its successor is broken and out of reach", async () => {
    const { env, store, state, server, documents, annotated, notes } = await copied();
    state.refusesDelete = true;
    writeFileSync(annotated, MORE);
    await refreshed(store, state);
    cutShort(server, shaOf(MORE));
    server.files.set("studium-autopilot/manifest.json", new TextEncoder().encode("{"));
    await until(() => renameSync(documents, join(env.root, "Documents-out")));
    Object.assign(state, { refusesDelete: false, folder: null });
    await refreshed(store, state);
    expect(held(server, notes)).toBe("the student's notes");
  });

  it("leaves a server alone that tells no sizes, once the file has other content (bug: asked at every refresh)", async () => {
    const { store, state, server, annotated } = await copied();
    Object.assign(state, { tellsNoSize: true, losesAnswerTo: "PUT blob" });
    writeFileSync(annotated, "the second notes");
    await refreshed(store, state);
    writeFileSync(annotated, MORE);
    for (let i = 0; i < 4; i++) await refreshed(store, state);
    const asked = server.requests.length;
    await refreshed(store, state);
    expect(server.requests).toHaveLength(asked);
  });
});

it("names notes only the server has again when its list is gone", async () => {
  const { env, store, state, server, documents, notes } = await copied();
  await until(() => renameSync(documents, join(env.root, "Documents-out")));
  state.folder = null;
  await refreshed(store, state);
  server.files.delete("studium-autopilot/manifest.json");
  await store.actions.mirror.checkMirror();
  await pushed(store);
  await until(() => mkdirSync(documents));
  state.folder = "B";
  for (let i = 0; i < 3; i++) await refreshed(store, state);
  expect(held(server, notes)).toBe("the student's notes");
  expect(named(server)).toContain(notes);
});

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

  it("stay when the student deletes the file in a copy of the folder while the switch is off", async () => {
    const { env, store, state, server, documents, annotated, notes } = await copied();
    const [first, second] = [join(env.root, "Documents-first"), join(env.root, "Documents-second")];
    await store.actions.mirror.setMirrorOn(false);
    cpSync(documents, second, { recursive: true, preserveTimestamps: true });
    await until(() => renameSync(documents, first));
    await until(() => renameSync(second, documents));
    state.folder = "B";
    await refreshed(store, state);
    rmSync(annotated);
    await refreshed(store, state);
    await until(() => renameSync(documents, second));
    await until(() => renameSync(first, documents));
    state.folder = "A";
    await store.actions.mirror.setMirrorOn(true);
    await pushed(store);
    await refreshed(store, state);
    expect(existsSync(annotated)).toBe(true);
    expect(held(server, notes)).toBe("the student's notes");
  });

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
    for (const file of [annotated, other]) writeFileSync(file, `${MORE} in ${basename(file)}`);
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
