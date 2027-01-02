/**
 * What a server says of a file's size, and what the app makes of it: a wrong size sends nothing again and again and hides no half
 * file, and a server that names none is believed only for what it confirmed.
 */
import { createHash } from "node:crypto";
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openNodeDb } from "../data/testing/nodeDb";
import { DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";
import { closeStores, copied, cutShort, held, named, pdfs, refreshed, shaOf } from "./testing/mirrorCopied";
import { onServer } from "./testing/mirrorStore";
import { until } from "./testing/until";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

const MORE = "the student's notes, and more of them";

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

  it("has notes named whose size it didn't say, although their file is moved then (bug: whole there, never named)", async () => {
    const { store, state, server, annotated } = await copied();
    state.tellsFalseSizes = true;
    const answers = server.fetch;
    let offline = false;
    server.fetch = async (url, init) => {
      offline ||= init.method === "HEAD" && url.endsWith(shaOf(MORE)) && held(server, shaOf(MORE)) === MORE;
      if (offline) throw new TypeError("Network request failed");
      return answers(url, init);
    };
    writeFileSync(annotated, MORE);
    await refreshed(store, state);
    expect(offline).toBe(true);
    server.fetch = answers;
    rmSync(annotated);
    for (let i = 0; i < 2; i++) await refreshed(store, state);
    expect(named(server)).toContain(shaOf(MORE));
    const asked = server.requests.length;
    await refreshed(store, state);
    expect(server.requests).toHaveLength(asked);
  });

  it("gets no whole file a second time (bug: one that broke off then took the whole one's place)", async () => {
    const { store, state, server, annotated } = await copied();
    Object.assign(state, { tellsFalseSizes: true, refusesDelete: true });
    writeFileSync(annotated, MORE);
    for (let i = 0; i < 3; i++) await refreshed(store, state);
    expect(
      server.requests.filter((request) => request.startsWith("PUT") && request.endsWith(shaOf(MORE))),
    ).toHaveLength(1);
  });

  it("gets notes again that broke off although it once held them whole (bug: the size of then counted)", async () => {
    const { store, state, server, documents } = await copied();
    state.tellsFalseSizes = true;
    const files = pdfs(documents).slice(1, 3);
    const write = (text: string) => files.forEach((file, i) => writeFileSync(file, `${text} ${i}`));
    for (const text of ["first", "second, longer"]) {
      write(text);
      for (let i = 0; i < 2; i++) await refreshed(store, state);
    }
    expect(onServer(server).blobs).not.toContain(shaOf("first 0"));
    write("third");
    let uploads = 0;
    // The student takes back what they wrote into the other file, while one goes up.
    state.onUpload = () => {
      if (++uploads === 1) write("first");
      else if (uploads === 2) state.cutsUpload = "lost";
    };
    for (let i = 0; i < 4; i++) await refreshed(store, state);
    for (const text of ["first 0", "first 1"]) expect(held(server, shaOf(text))).toBe(text);
  });

  it("gets notes again of which it lost the end, by the size it told when they were whole", async () => {
    const { store, state, server, annotated, notes } = await copied();
    Object.assign(state, { tellsFalseSizes: "longer", refusesDelete: true });
    writeFileSync(annotated, MORE);
    await refreshed(store, state);
    cutShort(server, shaOf(MORE));
    state.refusesDelete = false;
    for (let i = 0; i < 2; i++) await refreshed(store, state);
    expect(held(server, shaOf(MORE))).toBe(MORE);
    expect(onServer(server).blobs).not.toContain(notes);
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

it("sends a file again when the app was ended while it went up in place of one the server had lost", async () => {
  const { env, store, state, server, open, documents } = await copied();
  const files = pdfs(documents).slice(1, 3);
  for (const file of files) writeFileSync(file, `notes in ${basename(file)}`);
  const shas = files.map((file) => shaOf(`notes in ${basename(file)}`));
  state.tellsNoSize = true;
  let uploads = 0;
  state.onUpload = () => {
    if (++uploads === 2) state.cutsUpload = "lost";
  };
  // No list names them yet: the one is confirmed, the other broke off.
  await refreshed(store, state);
  const sha = shas.find((one) => shaOf(held(server, one) ?? "") === one) ?? "";
  server.files.delete(`studium-autopilot/blobs/${sha}`);
  const stored = async (value?: string) => {
    const db = openNodeDb(env.dbPath);
    if (value) await db.run("UPDATE device_value SET value = ? WHERE key = 'mirror'", [value]);
    const [row] = await db.all<{ value: string }>("SELECT value FROM device_value WHERE key = 'mirror'");
    await db.close();
    return row?.value ?? "";
  };
  const answers = server.fetch;
  let then = "";
  server.fetch = async (url, init) => {
    if (init.method === "PUT" && url.endsWith(sha)) then ||= await stored();
    // The app is gone by then: no list goes up.
    if (init.method === "PUT" && url.endsWith("manifest.json")) return { status: 503, url, text: async () => "" };
    return answers(url, init);
  };
  await refreshed(store, state);
  await closeStores();
  server.fetch = answers;
  // As it was at that moment: what the app knew, and the beginning of the file there.
  await stored(then);
  cutShort(server, sha);
  await refreshed(await open(env), state);
  expect(shaOf(held(server, sha) ?? "")).toBe(sha);
});
