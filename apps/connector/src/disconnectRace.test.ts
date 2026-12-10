/**
 * "Alle trennen" racing a code (security review 17.11.2026, finding 8). A pairing or authorization code written for a link that
 * was deleted a moment before failed the row's foreign key and the request threw (a 500). Now the store writes no row for a link
 * that is gone and says so: the app gets 404, as for any deleted link, and the student's browser a page saying why.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ConnectorStore } from "@studium-autopilot/connector";
import { d1Store, type D1Database } from "./d1Store";
import { variant } from "./testingAttacks";
import {
  appCall,
  authorizeQuery,
  base64url,
  CODE_EVERY_MS,
  connect,
  json,
  linkDevice,
  mcpCall,
  newCode,
  openConsent,
  pkce,
  redirectParams,
  submitCode,
  testDatabase,
  testServer,
  tokenCall,
  upload,
} from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

const leftOf = (linkId: string) =>
  db
    .prepare("SELECT (SELECT COUNT(*) FROM links WHERE id = ?1) AS links, (SELECT COUNT(*) FROM grants WHERE link_id = ?1) AS grants, (SELECT COUNT(*) FROM pending WHERE link_id = ?1) AS pending")
    .bind(linkId)
    .first();

/** The D1 store, except that once `race.on` is set, "Alle trennen" lands right before the next code is written. */
function racingStore() {
  const store = d1Store(db);
  const race = { on: false };
  const racing: ConnectorStore = {
    ...store,
    async putPairing(lookup, pairing, now, limits) {
      if (race.on) await store.deleteLink(pairing.linkId);
      return store.putPairing(lookup, pairing, now, limits);
    },
    async putAuthorizationCode(key, code) {
      if (race.on) await store.deleteLink(code.linkId);
      return store.putAuthorizationCode(key, code);
    },
  };
  return { racing, race };
}

describe("Alle trennen during", () => {
  it("a code request: the app gets 404 not_found, and nothing of the link remains", async () => {
    const { racing, race } = racingStore();
    const server = testServer(db, undefined, { store: racing });
    const link = await linkDevice(server);
    race.on = true;
    server.advance(CODE_EVERY_MS);
    const answer = await appCall(server, link, "POST", "/v1/link/code", { body: JSON.stringify({ key: base64url(link.key) }) });
    expect(answer.status).toBe(404);
    expect(json(answer)).toEqual({ error: "not_found" });
    expect(await leftOf(link.id)).toEqual({ links: 0, grants: 0, pending: 0 });
  });

  it("the code's sign-in: the browser gets a page saying the link was deleted, and no redirect", async () => {
    const { racing, race } = racingStore();
    const server = testServer(db, undefined, { store: racing });
    const link = await linkDevice(server);
    const { session } = await openConsent(server, authorizeQuery(pkce()));
    race.on = true;
    const answer = await submitCode(server, session as string, link.code);
    expect(answer.status).toBe(400);
    expect(answer.headers.location).toBeUndefined();
    expect(answer.body).toContain("in der App gerade gelöscht");
    expect(await leftOf(link.id)).toEqual({ links: 0, grants: 0, pending: 0 });
  });

  it("an upload, a refresh, a code exchange and a code request at once: each answers, and nothing of the link remains", async () => {
    const server = testServer(db);
    const link = await linkDevice(server);
    expect((await upload(server, link)).status).toBe(200);
    const first = await connect(server, link.code);
    const second = pkce();
    const { session } = await openConsent(server, authorizeQuery(second));
    const authorization = redirectParams(await submitCode(server, session as string, await newCode(server, link))).code as string;
    server.advance(31_000);
    const late = await variant(() => undefined);
    const results = await Promise.allSettled([
      appCall(server, link, "DELETE", "/v1/link"),
      upload(server, link, late),
      tokenCall(server, { grant_type: "refresh_token", refresh_token: first.refresh_token, client_id: first.pairing.clientId }),
      tokenCall(server, { grant_type: "authorization_code", code: authorization, client_id: second.clientId, redirect_uri: second.redirectUri, code_verifier: second.verifier }),
      appCall(server, link, "POST", "/v1/link/code", { body: JSON.stringify({ key: base64url(link.key) }) }),
    ]);
    const statuses = results.map((one) => (one.status === "fulfilled" ? one.value.status : `threw: ${String(one.reason)}`));
    expect(statuses[0]).toBe(204);
    for (const status of statuses) expect([200, 204, 400, 401, 404]).toContain(status);
    expect(await leftOf(link.id)).toEqual({ links: 0, grants: 0, pending: 0 });
    expect((await mcpCall(server, first.access_token, { jsonrpc: "2.0", id: 1, method: "tools/list" })).status).toBe(401);
  });
});
