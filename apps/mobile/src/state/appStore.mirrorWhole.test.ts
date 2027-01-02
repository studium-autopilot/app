/**
 * Nothing leaves the student's server before what replaces it is there and whole: servers that keep a part of an upload that broke
 * off (rclone), or lose what they had.
 */
import { createHash } from "node:crypto";
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openNodeDb } from "../data/testing/nodeDb";
import { DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";
import { closeStores, copied, cutShort, held, named, pdfs, refreshed, shaOf } from "./testing/mirrorCopied";
import { onServer, pushed } from "./testing/mirrorStore";
import { until } from "./testing/until";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

const MORE = "the student's notes, and more of them";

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

  it.each([
    ["broken", "half"],
    ["broken", "gone"],
    ["gone", "gone"],
    ["whole", "half"],
    ["whole", "gone"],
  ] as const)(
    "keeps what an earlier push was about to delete when the server loses its successor and the file is out of reach (list %s, successor %s)",
    async (list, successor) => {
      const { env, store, state, server, documents, annotated, notes } = await copied();
      state.refusesDelete = true;
      writeFileSync(annotated, MORE);
      await refreshed(store, state);
      if (successor === "half") cutShort(server, shaOf(MORE));
      else server.files.delete(`studium-autopilot/blobs/${shaOf(MORE)}`);
      if (list === "broken") server.files.set("studium-autopilot/manifest.json", new TextEncoder().encode("{"));
      if (list === "gone") server.files.delete("studium-autopilot/manifest.json");
      await until(() => renameSync(documents, join(env.root, "Documents-out")));
      Object.assign(state, { refusesDelete: false, folder: null });
      await refreshed(store, state);
      await refreshed(store, state);
      expect(held(server, notes)).toBe("the student's notes");
    },
  );

  it.each([true, false])(
    "keeps the notes before an upload the server confirmed and lost, when the push ended before its list (file in reach: %s)",
    async (inReach) => {
      const { env, store, state, server, documents, annotated } = await copied();
      const other = pdfs(documents).sort()[1] ?? "";
      writeFileSync(other, "other notes");
      await refreshed(store, state);
      const files = [
        { file: annotated, before: "the student's notes", after: MORE },
        { file: other, before: "other notes", after: "other notes, and more of them" },
      ];
      for (const { file, after } of files) writeFileSync(file, after);
      let uploads = 0;
      state.onUpload = () => {
        if (++uploads === 2) server.state = "full";
      };
      await refreshed(store, state);
      const up = files.filter(({ after }) => held(server, shaOf(after)) !== undefined);
      expect(up).toHaveLength(1);
      server.files.delete(`studium-autopilot/blobs/${shaOf(up[0]?.after ?? "")}`);
      state.onUpload = null;
      server.state = "up";
      if (!inReach) {
        await until(() => renameSync(documents, join(env.root, "Documents-out")));
        state.folder = null;
      }
      await refreshed(store, state);
      await refreshed(store, state);
      for (const { before, after } of files)
        expect(held(server, shaOf(inReach ? after : before))).toBe(inReach ? after : before);
    },
  );

  it.each([
    [false, false],
    [true, false],
    [true, true],
  ])(
    "names notes the server confirmed before it was full, also when the file is out of reach (no sizes: %s, a HEAD fails: %s)",
    async (tellsNoSize, headFails) => {
      const { env, store, state, server, documents, annotated } = await copied();
      Object.assign(state, { tellsNoSize, full: true });
      writeFileSync(annotated, MORE);
      await refreshed(store, state);
      expect(held(server, shaOf(MORE))).toBe(MORE);
      Object.assign(state, { full: false, folder: null });
      await until(() => renameSync(documents, join(env.root, "Documents-out")));
      if (headFails) {
        const answers = server.fetch;
        server.fetch = async (url, init) => {
          if (init.method !== "HEAD") return answers(url, init);
          server.fetch = answers;
          return { status: 503, url, text: async () => "" };
        };
        await refreshed(store, state);
      }
      await refreshed(store, state);
      await refreshed(store, state);
      expect(named(server)).toContain(shaOf(MORE));
    },
  );

  it.each(["writes more", "deletes the file"])(
    "leaves a server alone that tells no sizes, once the student %s (bug: asked at every refresh)",
    async (then) => {
      const { store, state, server, annotated } = await copied();
      Object.assign(state, { tellsNoSize: true, losesAnswerTo: "PUT blob" });
      writeFileSync(annotated, "the second notes");
      await refreshed(store, state);
      if (then === "writes more") writeFileSync(annotated, MORE);
      else rmSync(annotated);
      for (let i = 0; i < 4; i++) await refreshed(store, state);
      const asked = server.requests.length;
      await refreshed(store, state);
      expect(server.requests).toHaveLength(asked);
    },
  );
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

describe("a server that tells false sizes", () => {
  it("gets no file again and again while an old version waits to be deleted (bug: all with notes, at every refresh)", async () => {
    const { env, store, state, server, documents, notes } = await copied();
    // Notes only the server has: nothing on this device can show that they are whole.
    await until(() => renameSync(documents, join(env.root, "Documents-out")));
    mkdirSync(documents);
    state.folder = "B";
    await refreshed(store, state);
    await refreshed(store, state);
    const [one = "", two = ""] = pdfs(documents).sort().slice(1);
    for (const file of [one, two]) writeFileSync(file, `notes in ${basename(file)}`);
    await refreshed(store, state);
    Object.assign(state, { tellsFalseSizes: true, refusesDelete: true });
    writeFileSync(one, MORE);
    await refreshed(store, state);
    state.refusesDelete = false;
    for (let i = 0; i < 4; i++) await refreshed(store, state);
    expect(held(server, notes)).toBe("the student's notes");
    const asked = server.requests.length;
    await refreshed(store, state);
    expect(server.requests.slice(asked).filter((request) => request.startsWith("PUT"))).toEqual([]);
  });

  it("holds every file whole although one that went up again for its size broke off (bug: a half one counted as whole)", async () => {
    const { store, state, server, documents } = await copied();
    for (const file of pdfs(documents).slice(1, 4)) writeFileSync(file, `notes in ${basename(file)}`);
    await refreshed(store, state);
    state.tellsFalseSizes = true;
    server.files.set("studium-autopilot/manifest.json", new TextEncoder().encode("{"));
    writeFileSync(pdfs(documents)[1] ?? "", MORE);
    let uploads = 0;
    state.onUpload = () => {
      if (++uploads === 12) state.cutsUpload = "lost";
    };
    for (let i = 0; i < 4; i++) await refreshed(store, state);
    expect(uploads).toBeGreaterThan(12);
    for (const sha of onServer(server).blobs)
      expect(
        createHash("sha256")
          .update(server.files.get(`studium-autopilot/blobs/${sha}`) ?? "")
          .digest("hex"),
      ).toBe(sha);
  });

  it("still gets an upload again that broke off", async () => {
    const { store, state, server, documents, annotated, notes } = await copied();
    state.tellsFalseSizes = true;
    // Every blob is asked for, goes up again for its size, and the server is known for what it tells.
    server.files.set("studium-autopilot/manifest.json", new TextEncoder().encode("{"));
    writeFileSync(pdfs(documents).sort()[1] ?? "", "other notes");
    for (let i = 0; i < 2; i++) await refreshed(store, state);
    expect(store.getSnapshot().mirror.problem).toBeNull();
    state.cutsUpload = "lost";
    writeFileSync(annotated, MORE);
    await refreshed(store, state);
    expect(onServer(server).blobs).toContain(notes);
    await refreshed(store, state);
    expect(held(server, shaOf(MORE))).toBe(MORE);
    expect(onServer(server).blobs).not.toContain(notes);
  });
});

it("names notes a server without sizes confirmed before its list was up, when their file is moved then (bug: never named)", async () => {
  const { store, state, server, documents } = await copied();
  const files = pdfs(documents).slice(1, 3);
  for (const file of files) writeFileSync(file, `notes in ${basename(file)}`);
  state.tellsNoSize = true;
  let uploads = 0;
  state.onUpload = () => {
    if (++uploads === 2) state.cutsUpload = "lost";
  };
  await refreshed(store, state);
  const confirmed = files
    .map((file) => `notes in ${basename(file)}`)
    .filter((text) => held(server, shaOf(text)) === text);
  expect(confirmed).toHaveLength(1);
  // Another program wrote the list: what is known from before counts for nothing.
  server.files.set("studium-autopilot/manifest.json", new TextEncoder().encode("{"));
  for (const file of files) rmSync(file);
  for (let i = 0; i < 2; i++) await refreshed(store, state);
  expect(named(server)).toContain(shaOf(confirmed[0] ?? ""));
});

it("forgets a copy with notes the student deleted on the server together with the list", async () => {
  const { store, state, server, documents, annotated, notes, before } = await copied();
  const other = pdfs(documents).sort()[1] ?? "";
  rmSync(annotated);
  await refreshed(store, state);
  expect(named(server)).toContain(notes);
  server.files.delete(`studium-autopilot/blobs/${notes}`);
  server.files.delete("studium-autopilot/manifest.json");
  writeFileSync(other, "other notes");
  await refreshed(store, state);
  expect(named(server)).not.toContain(notes);
  expect(named(server).length).toBe((before.manifest?.files.length ?? 0) - 1);
});
