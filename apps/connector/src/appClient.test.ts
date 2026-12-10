/**
 * The app's client (`@studium-autopilot/connector/client`) against the real connector on Miniflare's D1: every call the app makes,
 * read as the app reads it, and what each answer means for it (a new connection, a tombstone, the link gone). Its announcement that
 * the app shows sent decks decides whether the link's assistants are offered `send_flashcards`.
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLinkClient, deckNotes, openDeck, sealSnapshot, type AppHttp, type Credential } from "@studium-autopilot/connector/client";
import { packBytes, TEXT_SOURCES } from "../../../packages/connector/src/text/testing";
import { d1Store, type D1Database } from "./d1Store";
import type { R2BucketLike } from "./r2Text";
import { connect, demoSnapshot, INVITE, json, mcpCall, ORIGIN, platform, request, testDatabase, testServer, toolCall, type TestServer } from "./testing";

let db: D1Database;
let texts: R2BucketLike;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, texts, dispose } = await testDatabase()));
afterAll(() => dispose());

/** The app's HTTP function, answered by the connector in process; `offline` drops every request. */
function httpOf(server: TestServer, state = { offline: false }): AppHttp {
  return async ({ method, url, headers, body }) => {
    if (state.offline) return null;
    const path = url.slice(ORIGIN.length);
    // The text pack as the Worker hands it on: unread, with the length the app's fetch declares (`app.ts`).
    const text = path === "/v1/text" && body instanceof Uint8Array;
    const answer = await server.connector.fetch(
      request({
        method,
        path,
        headers: { ...headers, ...(text ? { "content-length": `${body.length}` } : {}) },
        ...(typeof body === "string" ? { body } : text ? { passed: body } : body ? { bytes: body } : {}),
      }),
    );
    const retry = answer.headers["retry-after"];
    return { status: answer.status, body: answer.body, retryAfter: retry ? Number(retry) : null };
  };
}

/** A new link, made as the app makes it once the consent was shown: announcing decks; or as 1.0.0, which never does. */
async function linked(server: TestServer, decks = true) {
  const client = createLinkClient(ORIGIN, httpOf(server), decks);
  const key = new Uint8Array(randomBytes(32));
  const secret = randomBytes(32).toString("base64url");
  const created = await client.link({ key, secret, invite: INVITE });
  if (created.kind !== "ok") throw new Error(JSON.stringify(created));
  const credential: Credential = { linkId: created.value.linkId, secret };
  return { client, key, credential, created: created.value };
}

describe("the app's client", () => {
  it("links, uploads, sees a new connection until it says yes, ends it, and deletes everything", async () => {
    const server = testServer(db);
    const { client, key, credential, created } = await linked(server);
    expect(created.code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{2}$/);
    expect(created.connectorUrl).toBe(`${ORIGIN}/mcp`);

    const sealed = await sealSnapshot(platform, key, credential.linkId, await demoSnapshot());
    const first = await client.upload(credential, sealed);
    expect(first).toEqual({ kind: "ok", value: { at: server.now(), connections: [], maxConnections: 3, decks: [], plan: [] } });

    await connect(server, created.code);
    server.advance(60_000);
    const heartbeat = await client.checked(credential);
    if (heartbeat.kind !== "ok") throw new Error(heartbeat.kind);
    const [connection] = heartbeat.value.connections;
    expect(connection).toMatchObject({ client: "claude.ai", kind: "web", new: true, ended: null });

    expect(await client.acknowledge(credential, connection!.id)).toEqual({ kind: "ok", value: null });
    const state = await client.state(credential);
    expect(state.kind === "ok" && state.value.connections[0]?.new).toBe(false);
    expect(state.kind === "ok" && state.value.deletedAfter).toBe(server.now() + 30 * 86_400_000);

    expect(await client.endConnection(credential, connection!.id)).toEqual({ kind: "ok", value: null });
    // Trennen again (a second tap, a lost answer) is what the student asked for, not an error.
    expect(await client.endConnection(credential, connection!.id)).toEqual({ kind: "ok", value: null });

    expect(await client.deleteLink(credential)).toEqual({ kind: "ok", value: null });
    expect(await client.state(credential)).toEqual({ kind: "gone" });
    expect(await client.upload(credential, sealed)).toEqual({ kind: "gone" });
  });

  it("sees a deck an assistant sent once the connection is confirmed, opens it with K, and takes it", async () => {
    const server = testServer(db);
    const { client, key, credential, created } = await linked(server);
    expect((await client.upload(credential, await sealSnapshot(platform, key, credential.linkId, await demoSnapshot()))).kind).toBe("ok");
    const { access_token } = await connect(server, created.code);
    expect((await toolCall(server, access_token, "send_flashcards", { title: "Testvokabeln", module: "B110", cards: "# Kapitel\nHaus :: house\nBaum ::: tree" })).status).toBe(200);
    const before = await client.state(credential);
    if (before.kind !== "ok") throw new Error(before.kind);
    expect(before.value.decks).toEqual([]);
    const connection = before.value.connections[0]!;
    expect(await client.acknowledge(credential, connection.id)).toEqual({ kind: "ok", value: null });
    server.advance(60_000);
    const heard = await client.checked(credential);
    if (heard.kind !== "ok") throw new Error(heard.kind);
    const [entry] = heard.value.decks;
    expect(entry).toEqual({ id: expect.any(String), connection: connection.id, sent: server.now() - 60_000, expires: server.now() - 60_000 + 14 * 86_400_000 });

    const got = await client.deck(credential, entry!.id);
    if (got.kind !== "ok" || got.value === null) throw new Error(JSON.stringify(got));
    const opened = await openDeck(platform, key, credential.linkId, got.value.id, got.value.sealed);
    if (opened.kind !== "ok") throw new Error(opened.kind);
    expect([opened.deck.title, opened.deck.module]).toEqual(["Testvokabeln", "B110"]);
    expect(deckNotes(opened.deck)).toEqual([
      { kind: "basic", front: "Haus", back: "house", chapter: "Kapitel" },
      { kind: "reversed", front: "Baum", back: "tree", chapter: "Kapitel" },
    ]);
    expect(await client.deleteDeck(credential, entry!.id)).toEqual({ kind: "ok", value: null });
    // Taken already (a second tap, a lost answer): what the student asked for.
    expect(await client.deleteDeck(credential, entry!.id)).toEqual({ kind: "ok", value: null });
    expect(await client.deck(credential, entry!.id)).toEqual({ kind: "ok", value: null });
    const after = await client.state(credential);
    expect(after.kind === "ok" && after.value.decks).toEqual([]);
  });

  it("without the announcement (1.0.0) answers as before decks and offers no send_flashcards; announced later, from then on", async () => {
    const server = testServer(db);
    const { client, key, credential, created } = await linked(server, false);
    expect(await client.upload(credential, await sealSnapshot(platform, key, credential.linkId, await demoSnapshot()))).toEqual({ kind: "ok", value: { at: server.now(), connections: [], maxConnections: 3, decks: [], plan: [] } });
    const raw = await server.connector.fetch(request({ method: "GET", path: "/v1/link", headers: { authorization: `Bearer ${credential.linkId}.${credential.secret}` } }));
    expect(Object.keys(json(raw))).toEqual(["link_id", "created", "uploaded", "checked", "deleted_after", "connections", "max_connections"]);
    const { access_token } = await connect(server, created.code);
    const names = async () => ((json(await mcpCall(server, access_token, { jsonrpc: "2.0", id: 1, method: "tools/list" })).result as { tools: { name: string }[] }).tools.map((tool) => tool.name));
    expect(await names()).toEqual(["overview", "timetable", "dates", "study_progress", "study_plan", "documents", "todos", "mensa"]);
    const refused = json(await toolCall(server, access_token, "send_flashcards", { title: "Testvokabeln", cards: "Haus :: house" })).result as { isError: boolean; content: { text: string }[] };
    expect([refused.isError, JSON.parse(refused.content[0]!.text).error.message]).toEqual([true, 'There is no tool "send_flashcards".']);

    // The same link once its student saw the notice: the app's client announces, and the assistant's next list has the tool.
    const told = await createLinkClient(ORIGIN, httpOf(server), true).state(credential);
    expect(told.kind === "ok" && told.value.decks).toEqual([]);
    expect(await names()).toContain("send_flashcards");
  });

  it("follows the app installed now: a build without decks over one with them hides the deck and the tool, which come back with it", async () => {
    // 24.11.2026: TestFlight installed build 6 (runtime 4, no decks) over 1.0.0 (5), whose link had announced decks. The server
    // went on queuing decks for an app that couldn't show them, and the student's deck waited unseen.
    const server = testServer(db);
    const { client, key, credential, created } = await linked(server);
    expect((await client.upload(credential, await sealSnapshot(platform, key, credential.linkId, await demoSnapshot()))).kind).toBe("ok");
    const { access_token } = await connect(server, created.code);
    const names = async () => ((json(await mcpCall(server, access_token, { jsonrpc: "2.0", id: 1, method: "tools/list" })).result as { tools: { name: string }[] }).tools.map((tool) => tool.name));
    const listed = await client.state(credential);
    const [connection] = listed.kind === "ok" ? listed.value.connections : [];
    expect(await client.acknowledge(credential, connection!.id)).toEqual({ kind: "ok", value: null });
    expect((await toolCall(server, access_token, "send_flashcards", { title: "Testvokabeln", cards: "Haus :: house" })).status).toBe(200);
    const sent = await client.state(credential);
    const [waiting] = sent.kind === "ok" ? sent.value.decks : [];
    expect(waiting).toBeDefined();

    const older = createLinkClient(ORIGIN, httpOf(server), false);
    server.advance(60_000);
    const heard = await older.checked(credential);
    expect(heard.kind === "ok" && heard.value.decks).toEqual([]);
    expect(await names()).not.toContain("send_flashcards");

    // The deck waited meanwhile: the build with decks, back again, is shown it at its first call.
    const back = await client.state(credential);
    expect(back.kind === "ok" && back.value.decks).toEqual([waiting]);
    expect(await names()).toContain("send_flashcards");
  });

  it("reads a second code's limit as a wait, and a wrong secret as the link gone", async () => {
    const server = testServer(db);
    const { client, key, credential } = await linked(server);
    const soon = await client.newCode(credential, key);
    expect(soon.kind).toBe("limited");
    server.advance(30_000);
    const next = await client.newCode(credential, key);
    expect(next.kind === "ok" && next.value.code).toMatch(/^[0-9A-Z]{4}-/);
    expect(await client.state({ ...credential, secret: randomBytes(32).toString("base64url") })).toEqual({ kind: "gone" });
  });

  it("names a refusal by the server's code, and no answer as offline", async () => {
    const server = testServer(db);
    const client = createLinkClient(ORIGIN, httpOf(server));
    const refused = await client.link({ key: new Uint8Array(32), secret: randomBytes(32).toString("base64url") });
    expect(refused).toEqual({ kind: "refused", status: 403, error: "invite_required", retryAfter: null });
    expect(await client.challenge()).toEqual({ kind: "refused", status: 403, error: "app_attest_off", retryAfter: null });
    const offline = createLinkClient(ORIGIN, httpOf(server, { offline: true }));
    expect(await offline.challenge()).toEqual({ kind: "offline" });
  });

  it("brings no server code into the app's bundle", async () => {
    const graph = new Set<string>();
    // Relative imports and re-exports that carry code (not `import type` / `export type`), followed through the package.
    const visit = (path: string) => {
      if (graph.has(path)) return;
      graph.add(path);
      for (const [, spec] of readFileSync(path, "utf8").matchAll(/^(?:import|export) (?!type )[^;]*? from "(\.[^"]+)";/gm)) visit(`${resolve(dirname(path), spec as string)}.ts`);
    };
    visit(fileURLToPath(new URL("../../../packages/connector/src/client/index.ts", import.meta.url)));
    const files = [...graph].map((path) => path.replace(/\\/g, "/").replace(/^.*packages\/connector\/src\//, ""));
    // The text pack's builder and format are the app's to run (the reader and the tools are the server's), and so is the `open`
    // kind's proof of work (its check is the same file, which imports nothing). Approving in the app shares where its link points
    // and how the request reads (`client/approval.ts`), nothing of its sealing.
    expect(files.sort()).toEqual([
      "attest/work.ts",
      "bytes.ts",
      "client/approval.ts",
      "client/contract.ts",
      "client/index.ts",
      "client/linkClient.ts",
      "inbox/deckBlob.ts",
      "inbox/deckPayload.ts",
      "plan/changeBlob.ts",
      "plan/planChange.ts",
      "snapshotBlob.ts",
      "text/buildTextPack.ts",
      "text/textBlob.ts",
      "text/textDirectory.ts",
      "text/textIndex.ts",
    ]);
  });

  it("puts the text pack, is told when to come back, deletes it, and hears text_off where the server keeps none", async () => {
    const server = testServer(db, undefined, { store: d1Store(db, texts) });
    const { client, key, credential } = await linked(server);
    const pack = await packBytes(TEXT_SOURCES, credential.linkId, key);
    expect(await client.putText(credential, pack)).toEqual({ kind: "ok", value: { at: server.now() } });
    expect(await client.putText(credential, pack)).toEqual({ kind: "limited", retryAfter: 600 });
    expect(await client.deleteText(credential)).toEqual({ kind: "ok", value: null });
    expect(await client.deleteText(credential)).toEqual({ kind: "ok", value: null });
    const without = await linked(testServer(db));
    expect(await without.client.putText(without.credential, pack)).toEqual({ kind: "refused", status: 503, error: "text_off", retryAfter: null });
    expect(await client.deleteLink(credential)).toEqual({ kind: "ok", value: null });
    expect(await client.putText(credential, pack)).toEqual({ kind: "gone" });
  });
});

it("an upload refused by the app's own credential limits says when to come back", async () => {
  const server = testServer(db, undefined, { store: d1Store(db) });
  const { client, key, credential } = await linked(server);
  const sealed = await sealSnapshot(platform, key, credential.linkId, await demoSnapshot());
  expect((await client.upload(credential, sealed)).kind).toBe("ok");
  const again = await client.upload(credential, sealed);
  expect(again).toEqual({ kind: "limited", retryAfter: 60 });
});
