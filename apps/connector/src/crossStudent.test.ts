/**
 * One student's grant never reads another's snapshot (security review 17.11.2026: this held, and must keep holding): token
 * confusion, uploads into another link, replayed and swapped blobs, D1 rows tampered with, and the ids' existence oracle. A
 * deck an AI client sends lands only in its own link's inbox, and a deck row moved to another link opens with no K there.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDeck, sealSnapshot } from "@studium-autopilot/connector/client";
import { toolText, variant } from "./testingAttacks";
import type { D1Database } from "./d1Store";
import {
  appCall,
  connect,
  json,
  linkDevice,
  mcpCall,
  platform,
  request,
  testDatabase,
  testServer,
  toolCall,
  upload,
  type TestLink,
  type TestServer,
} from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

const marked = (marker: string) =>
  variant((snapshot) => {
    (snapshot.modules as unknown as { name: string }[])[0]!.name = marker;
  });

async function student(server: TestServer, marker: string) {
  const link = await linkDevice(server);
  expect((await upload(server, link, await marked(marker))).status).toBe(200);
  const tokens = await connect(server, link.code);
  return { link, tokens, grantId: tokens.access_token.split(".")[0] as string };
}

const sees = async (server: TestServer, token: string) => (await toolText(server, token, "study_progress")).text;
const listed = async (server: TestServer, token: string) =>
  (await mcpCall(server, token, { jsonrpc: "2.0", id: 1, method: "tools/list" })).status;

describe("one student's grant", () => {
  it("reads only its own link", async () => {
    const server = testServer(db);
    const a = await student(server, "MARKER-A");
    const b = await student(server, "MARKER-B");
    expect(await sees(server, a.tokens.access_token)).toContain("MARKER-A");
    expect(await sees(server, a.tokens.access_token)).not.toContain("MARKER-B");
    expect(await sees(server, b.tokens.access_token)).toContain("MARKER-B");
  });

  it("is reached by no refresh token, link credential or mixed id and secret on /mcp", async () => {
    const server = testServer(db);
    const a = await student(server, "MARKER-A");
    const b = await student(server, "MARKER-B");
    const secretA = a.tokens.access_token.split(".")[1] as string;
    for (const bearer of [
      a.tokens.refresh_token,
      a.link.credential,
      `${b.grantId}.${secretA}`,
      `${a.link.id}.${secretA}`,
      b.grantId,
    ]) {
      expect(await listed(server, bearer), bearer).toBe(401);
    }
  });

  it("can't be uploaded to or ended with another link's credential, nor with an access token", async () => {
    const server = testServer(db);
    const a = await student(server, "MARKER-A");
    const b = await student(server, "MARKER-B");
    expect((await appCall(server, { ...a.link, credential: a.tokens.access_token }, "GET", "/v1/link")).status).toBe(
      404,
    );
    const intoB: TestLink = {
      ...b.link,
      credential: `${b.link.id}.${a.link.credential.split(".")[1] as string}`,
      key: a.link.key,
    };
    expect((await upload(server, intoB, await marked("INJECTED"))).status).toBe(401);
    expect((await appCall(server, intoB, "DELETE", `/v1/link/grant/${b.grantId}`)).status).toBe(401);
    expect((await appCall(server, a.link, "DELETE", `/v1/link/grant/${b.grantId}`)).status).toBe(404);
    expect(await sees(server, b.tokens.access_token)).toContain("MARKER-B");
  });

  it("doesn't open another link's blob uploaded into its own: K and the link id as associated data", async () => {
    const server = testServer(db);
    const a = await student(server, "MARKER-A");
    const b = await student(server, "MARKER-B");
    server.advance(61_000);
    expect(
      (
        await appCall(server, a.link, "PUT", "/v1/snapshot", {
          bytes: await sealSnapshot(platform, b.link.key, b.link.id, await marked("MARKER-B")),
        })
      ).status,
    ).toBe(200);
    const read = await toolText(server, a.tokens.access_token, "study_progress");
    expect(read.isError).toBe(true);
    expect(read.text).toContain("not_available");
    server.advance(61_000);
    await appCall(server, a.link, "PUT", "/v1/snapshot", {
      bytes: await sealSnapshot(platform, a.link.key, b.link.id, await marked("MARKER-X")),
    });
    expect((await toolText(server, a.tokens.access_token, "study_progress")).text).toContain("not_available");
  });

  it("opens nothing from D1 rows tampered with: a blob copied, a grant moved to another link, token slots copied", async () => {
    const server = testServer(db);
    const a = await student(server, "MARKER-A");
    const b = await student(server, "MARKER-B");
    await db
      .prepare("UPDATE links SET snapshot = (SELECT snapshot FROM links WHERE id = ?) WHERE id = ?")
      .bind(b.link.id, a.link.id)
      .run();
    expect((await toolText(server, a.tokens.access_token, "study_progress")).text).toContain("not_available");
    server.advance(61_000);
    expect((await upload(server, a.link, await marked("MARKER-A"))).status).toBe(200);
    await db.prepare("UPDATE grants SET link_id = ? WHERE id = ?").bind(a.link.id, b.grantId).run();
    const moved = await toolText(server, b.tokens.access_token, "study_progress");
    expect(moved.text).not.toContain("MARKER-A");
    expect(moved.text).toContain("not_available");
    await db
      .prepare("UPDATE grants SET tokens = (SELECT tokens FROM grants WHERE id = ?) WHERE id = ?")
      .bind(b.grantId, a.grantId)
      .run();
    expect(await listed(server, a.tokens.access_token)).toBe(401);
  });

  it("has 128-bit random ids: a wrong link id is 404, a right one with a wrong secret 401 (an existence oracle, nothing more)", async () => {
    const server = testServer(db);
    const a = await student(server, "MARKER-A");
    const secret = "B".repeat(43);
    const unknown = await server.connector.fetch(
      request({ path: "/v1/link", headers: { authorization: `Bearer ${"A".repeat(22)}.${secret}` } }),
    );
    const known = await server.connector.fetch(
      request({ path: "/v1/link", headers: { authorization: `Bearer ${a.link.id}.${secret}` } }),
    );
    expect([unknown.status, known.status]).toEqual([404, 401]);
    expect(json(known)).toEqual({ error: "unauthorized" });
  });
});

describe("a deck one student's assistant sends", () => {
  it("lands in that link only, and moved to another link's inbox opens neither with that link's K nor under its id", async () => {
    const server = testServer(db);
    const a = await student(server, "MARKER-A");
    const b = await student(server, "MARKER-B");
    for (const one of [a, b]) await appCall(server, one.link, "POST", `/v1/link/grant/${one.grantId}/acknowledge`);
    const sent = json(
      await toolCall(server, a.tokens.access_token, "send_flashcards", { title: "Deck A", cards: "Haus :: house" }),
    ).result as { isError?: boolean };
    expect(sent.isError).toBeUndefined();
    expect(json(await appCall(server, b.link, "GET", "/v1/link")).decks).toEqual([]);
    const [deck] = json(await appCall(server, a.link, "GET", "/v1/link")).decks as { id: string }[];
    expect((await appCall(server, b.link, "GET", `/v1/deck/${deck!.id}`)).status).toBe(404);
    // D1 tampered with: A's row given to B's link, under B's grant.
    await db
      .prepare("UPDATE inbox SET link_id = ?, grant_id = ? WHERE link_id = ?")
      .bind(b.link.id, b.grantId, a.link.id)
      .run();
    const moved = json(await appCall(server, b.link, "GET", `/v1/deck/${deck!.id}`)) as { sealed: string };
    const blob = new Uint8Array(Buffer.from(moved.sealed, "base64url"));
    expect((await openDeck(platform, b.link.key, b.link.id, deck!.id, blob)).kind).toBe("undecryptable");
    expect((await openDeck(platform, a.link.key, b.link.id, deck!.id, blob)).kind).toBe("undecryptable");
    expect((await openDeck(platform, a.link.key, a.link.id, deck!.id, blob)).kind).toBe("ok");
  });
});
