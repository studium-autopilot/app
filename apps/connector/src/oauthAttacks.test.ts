/**
 * OAuth under attack (security review 17.11.2026: this held, and must keep holding): exact redirect matching in every spelling,
 * loopback ports only, PKCE S256 only, codes single use and bound, `iss` on every redirect, refresh rotation (its races:
 * `refreshRaces.test.ts`), tokens bound to the MCP URL, the consent page's CSRF and framing protection, and a registration's requested secret ignored.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import {
  authorizeQuery,
  CLAUDE,
  CLAUDE_CALLBACK,
  connect,
  form,
  json,
  linkDevice,
  mcpCall,
  newCode,
  openConsent,
  ORIGIN,
  pkce,
  redirectParams,
  request,
  submitCode,
  testDatabase,
  testServer,
  tokenCall,
  upload,
  type TestServer,
} from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

const listed = async (server: TestServer, token: string) => mcpCall(server, token, { jsonrpc: "2.0", id: 1, method: "tools/list" });
const refresh = (server: TestServer, token: string) => tokenCall(server, { grant_type: "refresh_token", refresh_token: token, client_id: CLAUDE });

async function connected(server: TestServer) {
  const link = await linkDevice(server);
  await upload(server, link);
  return { link, tokens: await connect(server, link.code) };
}

describe("redirect_uri against claude.ai's registered callback", () => {
  const spellings = [
    "https://CLAUDE.ai/api/mcp/auth_callback",
    "HTTPS://claude.ai/api/mcp/auth_callback",
    "https://claude.ai/api/mcp/auth_callback/",
    "https://claude.ai/api/mcp/auth_callback?x=1",
    "https://claude.ai/api/mcp/auth_callback#x",
    "https://claude.ai/api/mcp/auth_callback/../../../evil",
    "https://claude.ai/api/mcp/%61uth_callback",
    "https://claude.ai:443/api/mcp/auth_callback",
    "https://claude.ai.evil.com/api/mcp/auth_callback",
    "https://evil.com@claude.ai/api/mcp/auth_callback",
    "https://claude.ai@evil.com/api/mcp/auth_callback",
    "https://claude.ai\\@evil.com/api/mcp/auth_callback",
    "https://claude.ai%2F@evil.com/api/mcp/auth_callback",
    "https://xn--claude-xxx.ai/api/mcp/auth_callback",
    "//evil.com/api/mcp/auth_callback",
    "http://claude.ai/api/mcp/auth_callback",
    " https://claude.ai/api/mcp/auth_callback",
  ];
  it.each(spellings)("%s gets an error page, never a redirect", async (spelling) => {
    const { response, session } = await openConsent(testServer(db), authorizeQuery({ ...pkce(), redirectUri: spelling }));
    expect(session).toBeNull();
    expect(response.status).toBe(400);
    expect(response.headers.location).toBeUndefined();
  });
});

describe("loopback redirects of a known client's program", () => {
  const LOCAL = "https://vscode.dev/oauth/client-metadata.json";
  const document = { kind: "ok", status: 200, body: JSON.stringify({ client_id: LOCAL, redirect_uris: ["http://127.0.0.1/callback", "http://localhost/cb"] }) } as const;
  it.each([
    ["http://127.0.0.1:53111/callback", true],
    ["http://127.0.0.1/callback", true],
    ["http://localhost:9/cb", true],
    ["http://localhost:9/callback", false],
    ["http://[::1]:5000/callback", false],
    ["http://127.0.0.2:5000/callback", false],
    ["http://[::ffff:127.0.0.1]:5000/callback", false],
    ["http://127.0.0.1:5000/callback?x=1", false],
    ["http://127.0.0.1:5000/callback/../x", false],
    ["http://127.0.0.1.evil.com:5000/callback", false],
    ["http://127.0.0.1:5000@evil.com/callback", false],
    ["https://127.0.0.1:5000/callback", false],
  ])("%s → allowed: %s (only the port may differ)", async (uri, allowed) => {
    const server = testServer(db);
    server.documents.set(LOCAL, document);
    const { session } = await openConsent(server, authorizeQuery(pkce(LOCAL, uri)));
    expect(session !== null).toBe(allowed);
  });
});

describe("PKCE and the authorization code", () => {
  it("a plain, missing or malformed challenge goes back as invalid_request, with iss", async () => {
    const server = testServer(db);
    const extras: Record<string, string>[] = [{ code_challenge_method: "plain" }, { code_challenge_method: "" }, { code_challenge: "abc" }, { code_challenge: "A".repeat(44) }];
    for (const extra of extras) {
      const { response } = await openConsent(server, authorizeQuery(pkce(), extra));
      expect(response.status).toBe(302);
      expect(redirectParams(response)).toMatchObject({ error: "invalid_request", iss: ORIGIN });
    }
  });

  it("a code carries state and iss, leaks no referrer, and a wrong verifier spends it", async () => {
    const server = testServer(db);
    const link = await linkDevice(server);
    const pairing = pkce();
    const { session } = await openConsent(server, authorizeQuery(pairing));
    const redirect = await submitCode(server, session as string, link.code);
    const params = redirectParams(redirect);
    expect(params).toMatchObject({ iss: ORIGIN, state: pairing.state });
    expect(redirect.headers["referrer-policy"]).toBe("no-referrer");
    const base = { grant_type: "authorization_code", code: params.code as string, client_id: pairing.clientId, redirect_uri: pairing.redirectUri, code_verifier: pairing.verifier };
    expect((await tokenCall(server, { ...base, code_verifier: "x".repeat(43) })).status).toBe(400);
    expect((await tokenCall(server, base)).status).toBe(400);
  });

  it("a code injected into another client, another redirect or exchanged after 60 s is worth nothing", async () => {
    const server = testServer(db);
    const link = await linkDevice(server);
    const issue = async () => {
      const pairing = pkce();
      const { session } = await openConsent(server, authorizeQuery(pairing));
      const code = redirectParams(await submitCode(server, session as string, await newCode(server, link))).code as string;
      return { grant_type: "authorization_code", code, client_id: pairing.clientId, redirect_uri: pairing.redirectUri, code_verifier: pairing.verifier };
    };
    expect((await tokenCall(server, { ...(await issue()), client_id: "https://evil.example/client.json" })).status).toBe(400);
    expect((await tokenCall(server, { ...(await issue()), redirect_uri: "https://claude.ai/other" })).status).toBe(400);
    const late = await issue();
    server.advance(60_001);
    expect((await tokenCall(server, late)).status).toBe(400);
  });
});

describe("refresh tokens", () => {
  it("rotate: an older one used again ends the grant, and its tokens get 401 with resource_metadata", async () => {
    const server = testServer(db);
    const { tokens } = await connected(server);
    const second = json(await refresh(server, tokens.refresh_token));
    const third = json(await refresh(server, second.refresh_token as string));
    expect(third.access_token).toEqual(expect.any(String));
    expect((await refresh(server, tokens.refresh_token)).status).toBe(400);
    const dead = await listed(server, third.access_token as string);
    expect(dead.status).toBe(401);
    expect(dead.headers["www-authenticate"]).toBe(`Bearer resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/mcp", error="invalid_token"`);
  });

  it("stolen and redeemed first: the client's own refresh is a replay that still works (the grant ends at the next reuse)", async () => {
    const server = testServer(db);
    const { tokens } = await connected(server);
    const thief = json(await refresh(server, tokens.refresh_token));
    expect((await refresh(server, tokens.refresh_token)).status).toBe(200);
    expect((await listed(server, thief.access_token as string)).status).toBe(200);
  });

  it("an access token is bound to its MCP URL: on another host of the Worker it is 401", async () => {
    const server = testServer(db);
    const { tokens } = await connected(server);
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    const elsewhere = { ...request({ method: "POST", path: "/mcp", headers: { authorization: `Bearer ${tokens.access_token}`, "content-type": "application/json" }, body }), url: "https://other-host.example/mcp" };
    expect((await server.connector.fetch(elsewhere)).status).toBe(401);
  });
});

describe("the consent page", () => {
  it("refuses a POST without its cookie or with another sign-in's", async () => {
    const server = testServer(db);
    const link = await linkDevice(server);
    const { session } = await openConsent(server, authorizeQuery(pkce()));
    const other = await openConsent(server, authorizeQuery(pkce()));
    const bare = await server.connector.fetch(request({ method: "POST", path: "/authorize", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form({ session: session as string, code: link.code }) }));
    expect(bare.status).toBe(400);
    expect((await submitCode(server, session as string, link.code, other.session as string)).status).toBe(400);
  });

  it("can't be framed, runs no script and sets a __Host- cookie", async () => {
    const { response } = await openConsent(testServer(db), authorizeQuery(pkce()));
    expect(response.headers["x-frame-options"]).toBe("DENY");
    expect(response.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(response.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(response.headers["set-cookie"]).toMatch(/^__Host-sa-session=[A-Za-z0-9_-]{22}; Path=\/; Secure; HttpOnly; SameSite=Strict/);
    expect(response.body).not.toMatch(/<script/i);
  });
});

describe("registration (DCR)", () => {
  it("ignores a requested secret: the client is public, and the page calls it unknown", async () => {
    const server = testServer(db);
    const registered = await server.connector.fetch(
      request({
        method: "POST",
        path: "/register",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ redirect_uris: [CLAUDE_CALLBACK], token_endpoint_auth_method: "client_secret_basic", client_name: "Claude", client_secret: "s" }),
      }),
    );
    const body = json(registered);
    expect(body.token_endpoint_auth_method).toBe("none");
    expect(body.client_secret).toBeUndefined();
    const { response } = await openConsent(server, authorizeQuery(pkce(body.client_id as string, CLAUDE_CALLBACK)));
    expect(/<p class="host">([^<]*)<\/p>/.exec(response.body)?.[1]).toBe("unbekanntes Programm: claude.ai");
  });
});
