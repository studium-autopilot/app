/** App client (@studium-autopilot/connector/client) contract against Miniflare D1/R2 and zero-server-code bundle guard. */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createLinkClient,
  deckNotes,
  openDeck,
  sealSnapshot,
  type AppHttp,
  type Credential,
} from "@studium-autopilot/connector/client";
import { packBytes, TEXT_SOURCES } from "../../../packages/connector/src/text/testing";
import { d1Store, type D1Database } from "./d1Store";
import type { R2BucketLike } from "./r2Packs";
import {
  connect,
  demoSnapshot,
  INVITE,
  ORIGIN,
  platform,
  request,
  testDatabase,
  testServer,
  toolCall,
  type TestServer,
} from "./testing";

let db: D1Database;
let texts: R2BucketLike;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, texts, dispose } = await testDatabase()));
afterAll(() => dispose());

function httpOf(server: TestServer, state = { offline: false }): AppHttp {
  return async ({ method, url, headers, body }) => {
    if (state.offline) return null;
    const path = url.slice(ORIGIN.length);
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

async function linked(server: TestServer, decks = true) {
  const client = createLinkClient(ORIGIN, httpOf(server), decks);
  const key = new Uint8Array(randomBytes(32));
  const secret = randomBytes(32).toString("base64url");
  const created = await client.link({ key, secret, invite: INVITE });
  if (created.kind !== "ok") throw new Error(JSON.stringify(created));
  return {
    client,
    key,
    credential: { linkId: created.value.linkId, secret } satisfies Credential,
    created: created.value,
  };
}

describe("app client", () => {
  it("links, uploads, acknowledges connection, opens/takes deck, uploads/deletes text pack, and deletes link", async () => {
    const server = testServer(db, undefined, { store: d1Store(db, texts) });
    const { client, key, credential, created } = await linked(server);
    const sealed = await sealSnapshot(platform, key, credential.linkId, await demoSnapshot());
    expect((await client.upload(credential, sealed)).kind).toBe("ok");
    expect(await client.upload(credential, sealed)).toEqual({ kind: "limited", retryAfter: 60 });

    const { access_token } = await connect(server, created.code);
    expect(
      (
        await toolCall(server, access_token, "send_flashcards", {
          title: "Testvokabeln",
          module: "B110",
          cards: "Haus :: house",
        })
      ).status,
    ).toBe(200);
    const before = await client.state(credential);
    if (before.kind !== "ok") throw new Error(before.kind);
    expect(before.value.decks).toEqual([]);
    const connection = before.value.connections[0]!;
    expect(await client.acknowledge(credential, connection.id)).toEqual({ kind: "ok", value: null });

    const after = await client.state(credential);
    if (after.kind !== "ok") throw new Error(after.kind);
    const entry = after.value.decks[0]!;
    const got = await client.deck(credential, entry.id);
    if (got.kind !== "ok" || !got.value) throw new Error(JSON.stringify(got));
    const opened = await openDeck(platform, key, credential.linkId, got.value.id, got.value.sealed);
    expect(opened.kind === "ok" && deckNotes(opened.deck)).toEqual([
      { kind: "basic", front: "Haus", back: "house", chapter: null },
    ]);
    expect(await client.deleteDeck(credential, entry.id)).toEqual({ kind: "ok", value: null });

    const pack = await packBytes(TEXT_SOURCES, credential.linkId, key);
    expect((await client.putText(credential, pack)).kind).toBe("ok");
    expect(await client.deleteText(credential)).toEqual({ kind: "ok", value: null });

    expect(await client.endConnection(credential, connection.id)).toEqual({ kind: "ok", value: null });
    expect(await client.deleteLink(credential)).toEqual({ kind: "ok", value: null });
    expect(await client.state(credential)).toEqual({ kind: "gone" });
  });

  it("maps server refusals, wrong secrets, and offline cleanly", async () => {
    const server = testServer(db);
    const client = createLinkClient(ORIGIN, httpOf(server));
    expect(await client.link({ key: new Uint8Array(32), secret: randomBytes(32).toString("base64url") })).toEqual({
      kind: "refused",
      status: 403,
      error: "invite_required",
      retryAfter: null,
    });
    expect(await createLinkClient(ORIGIN, httpOf(server, { offline: true })).challenge()).toEqual({ kind: "offline" });
  });

  it("imports no server code into the app's client bundle", () => {
    const graph = new Set<string>();
    const visit = (path: string) => {
      if (graph.has(path)) return;
      graph.add(path);
      for (const [, spec] of readFileSync(path, "utf8").matchAll(
        /^(?:import|export) (?!type )[^;]*? from "(\.[^"]+)";/gm,
      ))
        visit(`${resolve(dirname(path), spec as string)}.ts`);
    };
    visit(fileURLToPath(new URL("../../../packages/connector/src/client/index.ts", import.meta.url)));
    const files = [...graph].map((p) => p.replace(/\\/g, "/").replace(/^.*packages\/connector\/src\//, ""));
    expect(
      files.every(
        (f) =>
          !f.startsWith("mcp/") &&
          !f.startsWith("oauth/") &&
          !f.startsWith("tools/") &&
          f !== "connector.ts" &&
          f !== "store.ts",
      ),
    ).toBe(true);
  });
});
