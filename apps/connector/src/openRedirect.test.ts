/**
 * `/authorize` as an open redirector (security review 17.11.2026, finding 3). Anyone may register a client with any HTTPS
 * redirect, and errors found after the client check went straight back to it: one link on the connector's own domain bounced a
 * student, without a page or a click, to an address an attacker chose (RFC 9700 §4.11.2). Now only a known client, whose own
 * metadata document vouches for its redirect, gets its errors back; everyone else gets the error page.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import { authorizeQuery, json, ORIGIN, openConsent, pkce, redirectParams, request, testDatabase, testServer, type TestServer } from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
let server: TestServer;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
beforeEach(() => {
  server = testServer(db);
});

const PHISH = "https://studium-autopilot-login.dev/uni-anmeldung";
const register = async (redirect: string) =>
  json(await server.connector.fetch(request({ method: "POST", path: "/register", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: [redirect] }) })))
    .client_id as string;
const ERRORS: Record<string, string>[] = [
  { response_type: "token" },
  { code_challenge_method: "plain" },
  { code_challenge: "too-short" },
  { resource: "https://elsewhere.example/mcp" },
];

describe("errors of a self-registered client", () => {
  it.each(ERRORS)("%o is an error page, never a redirect to the registered address", async (extra) => {
    for (const redirect of [PHISH, "http://127.0.0.1/cb"]) {
      const pairing = pkce(await register(redirect), redirect);
      const { response, session } = await openConsent(server, authorizeQuery(pairing, extra));
      expect([response.status, response.headers.location, session]).toEqual([400, undefined, null]);
    }
  });

  it("the review's one-click link: a bare response_type=token request", async () => {
    const link = `/authorize?client_id=${await register(PHISH)}&redirect_uri=${encodeURIComponent(PHISH)}&response_type=token`;
    const response = await server.connector.fetch(request({ path: link }));
    expect([response.status, response.headers.location]).toEqual([400, undefined]);
  });
});

describe("errors of a known client", () => {
  it.each(ERRORS)("%o goes back to its own redirect with state and iss", async (extra) => {
    const pairing = pkce();
    const { response } = await openConsent(server, authorizeQuery(pairing, extra));
    expect(response.status).toBe(302);
    expect(response.headers.location?.startsWith("https://claude.ai/api/mcp/auth_callback?")).toBe(true);
    expect(redirectParams(response)).toMatchObject({ state: pairing.state, iss: ORIGIN });
  });
});
