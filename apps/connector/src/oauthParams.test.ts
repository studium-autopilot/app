/**
 * OAuth parameters that are absent or come twice: a code is redeemed only with the redirect it was sent to, named in the token
 * request (OAuth 2.1), and `client_id` twice at `/revoke` names no client, so it ends no grant (RFC 6749 §3.1: a parameter sent
 * twice is no value, and must not read as "none named").
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import {
  authorizeQuery,
  CLAUDE,
  connect,
  form,
  json,
  linkDevice,
  mcpCall,
  newCode,
  openConsent,
  pkce,
  redirectParams,
  request,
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

describe("the token request", () => {
  it("redeems a code only with the redirect it was sent to: without one it is worth nothing", async () => {
    const server = testServer(db);
    const link = await linkDevice(server);
    const issue = async () => {
      const pairing = pkce();
      const { session } = await openConsent(server, authorizeQuery(pairing));
      const code = redirectParams(await submitCode(server, session as string, await newCode(server, link))).code as string;
      return { grant_type: "authorization_code", code, client_id: pairing.clientId, redirect_uri: pairing.redirectUri, code_verifier: pairing.verifier };
    };
    const { redirect_uri: _redirect, ...without } = await issue();
    const refused = await tokenCall(server, without);
    expect([refused.status, json(refused).error]).toEqual([400, "invalid_grant"]);
    expect((await tokenCall(server, await issue())).status).toBe(200);
  });
});

describe("/revoke", () => {
  it("with client_id twice is refused and ends no grant", async () => {
    const server = testServer(db);
    const link = await linkDevice(server);
    await upload(server, link);
    const tokens = await connect(server, link.code);
    const body = `${form({ token: tokens.refresh_token, client_id: "https://evil.example/client.json" })}&client_id=${encodeURIComponent(CLAUDE)}`;
    const answer = await server.connector.fetch(request({ method: "POST", path: "/revoke", headers: { "content-type": "application/x-www-form-urlencoded" }, body }));
    expect([answer.status, json(answer).error]).toEqual([400, "invalid_request"]);
    const listed = await mcpCall(server, tokens.access_token, { jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(listed.status).toBe(200);
  });
});
