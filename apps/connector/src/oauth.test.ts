/**
 * OAuth's negative cases, ported from the prototype's `tests/mcp-oauth.test.js` and its plan's list, plus CIMD and DCR: every one
 * must fail closed. Against the real D1 store and pages; CIMD's fetch and its SSRF rules are in `cimd.test.ts`.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import {
  authorizeQuery,
  CLAUDE,
  CLAUDE_CALLBACK,
  connect,
  json,
  linkDevice,
  mcpCall,
  openConsent,
  ORIGIN,
  pkce,
  redirectParams,
  request,
  submitCode,
  testDatabase,
  testServer,
  tokenCall,
  toolCall,
  upload,
  type TestServer,
} from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
let server: TestServer;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
beforeEach(() => {
  server = testServer(db);
});

/** An authorization code for a fresh link, not yet exchanged. */
async function authorizationCode(pairing = pkce()) {
  const link = await linkDevice(server);
  const { session } = await openConsent(server, authorizeQuery(pairing));
  const params = redirectParams(await submitCode(server, session as string, link.code));
  return { code: params.code as string, pairing, link };
}

const exchange = (code: string, pairing: ReturnType<typeof pkce>, extra: Record<string, string> = {}) =>
  tokenCall(server, { grant_type: "authorization_code", code, client_id: pairing.clientId, redirect_uri: pairing.redirectUri, code_verifier: pairing.verifier, ...extra });

describe("authorize: who may ask, and where answers go", () => {
  it("redirect URI mismatch: another host, path, query, trailing slash or scheme gets an error page, never a redirect", async () => {
    for (const redirect of [
      "https://evil.example/api/mcp/auth_callback",
      "https://claude.ai/api/mcp/auth_callback/",
      "https://claude.ai/api/mcp/auth_callback?x=1",
      "https://claude.ai/api/mcp/other",
      "http://claude.ai/api/mcp/auth_callback",
      "http://127.0.0.1:9999/api/mcp/auth_callback",
    ]) {
      const { response, session } = await openConsent(server, authorizeQuery({ ...pkce(), redirectUri: redirect }));
      expect([response.status, response.headers.location, session], redirect).toEqual([400, undefined, null]);
    }
  });

  it("an unknown client gets an error page: no metadata document, an invalid one, an unregistered id, or no id", async () => {
    server.documents.set("https://wrong.example/client", { kind: "ok", status: 200, body: JSON.stringify({ client_id: "https://other.example/client", redirect_uris: [CLAUDE_CALLBACK] }) });
    for (const clientId of ["https://unreachable.example/client", "https://wrong.example/client", "c_AAAAAAAAAAAAAAAAAAAAAA", "claude", ""]) {
      const { response, session } = await openConsent(server, authorizeQuery({ ...pkce(), clientId }));
      expect([response.status, response.headers.location, session], clientId).toEqual([400, undefined, null]);
      expect(response.body).toContain("nicht ausgewiesen");
    }
  });

  it("PKCE missing or not S256: back to the client with invalid_request, state and iss", async () => {
    const pairing = pkce();
    for (const extra of [{ code_challenge_method: "plain" }, { code_challenge: "" }, { code_challenge: "too-short" }] as Record<string, string>[]) {
      const { response } = await openConsent(server, authorizeQuery(pairing, extra));
      expect(response.status).toBe(302);
      expect(redirectParams(response)).toMatchObject({ error: "invalid_request", state: pairing.state, iss: ORIGIN });
    }
  });

  it("another MCP URL as resource, or two, is invalid_target", async () => {
    for (const resource of ["https://connector.example/other", "https://evil.example/mcp"]) {
      const { response } = await openConsent(server, authorizeQuery(pkce(), { resource }));
      expect(redirectParams(response).error).toBe("invalid_target");
    }
  });

  it("iss present and checked: every redirect carries the issuer the metadata names", async () => {
    const metadata = json(await server.connector.fetch(request({ path: "/.well-known/oauth-authorization-server" })));
    expect(metadata).toMatchObject({ issuer: ORIGIN, authorization_response_iss_parameter_supported: true, client_id_metadata_document_supported: true, registration_endpoint: `${ORIGIN}/register` });
    const failure = await openConsent(server, authorizeQuery(pkce(), { response_type: "token" }));
    expect(redirectParams(failure.response)).toMatchObject({ error: "unsupported_response_type", iss: metadata.issuer });
    const { code, pairing } = await authorizationCode();
    expect(code).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const { session } = await openConsent(server, authorizeQuery(pairing));
    const link = await linkDevice(server);
    const success = redirectParams(await submitCode(server, session as string, link.code));
    expect(success).toMatchObject({ iss: metadata.issuer, state: pairing.state });
    const resource = json(await server.connector.fetch(request({ path: "/.well-known/oauth-protected-resource/mcp" })));
    expect(resource).toMatchObject({ resource: `${ORIGIN}/mcp`, authorization_servers: [metadata.issuer] });
  });
});

describe("token: the code and its proof", () => {
  it("PKCE missing or wrong: invalid_grant, and the code is spent", async () => {
    const { code, pairing } = await authorizationCode();
    expect(json(await exchange(code, { ...pairing, verifier: "x".repeat(43) })).error).toBe("invalid_grant");
    expect(json(await exchange(code, pairing)).error).toBe("invalid_grant");
    const second = await authorizationCode();
    expect(json(await tokenCall(server, { grant_type: "authorization_code", code: second.code, client_id: CLAUDE, redirect_uri: CLAUDE_CALLBACK })).error).toBe("invalid_grant");
  });

  it("code reuse: the second exchange of a code fails", async () => {
    const { code, pairing } = await authorizationCode();
    expect((await exchange(code, pairing)).status).toBe(200);
    expect(json(await exchange(code, pairing)).error).toBe("invalid_grant");
  });

  it("expired code: after 60 seconds a code is worth nothing", async () => {
    const { code, pairing } = await authorizationCode();
    server.advance(61_000);
    expect(json(await exchange(code, pairing)).error).toBe("invalid_grant");
  });

  it("a code only for its client, redirect and MCP URL", async () => {
    let { code, pairing } = await authorizationCode();
    expect(json(await exchange(code, { ...pairing, clientId: "https://chatgpt.com/oauth/client.json" })).error).toBe("invalid_grant");
    ({ code, pairing } = await authorizationCode());
    expect(json(await exchange(code, { ...pairing, redirectUri: "https://claude.ai/other" })).error).toBe("invalid_grant");
    ({ code, pairing } = await authorizationCode());
    expect(json(await exchange(code, pairing, { resource: "https://evil.example/mcp" })).error).toBe("invalid_target");
  });
});

describe("tokens after the exchange", () => {
  it("token refresh rotation: a refresh rotates both, the old refresh token's reuse ends the grant for everyone", async () => {
    const link = await linkDevice(server);
    await upload(server, link);
    const first = await connect(server, link.code);
    const refresh = (token: string) => tokenCall(server, { grant_type: "refresh_token", refresh_token: token, client_id: CLAUDE });
    const second = json(await refresh(first.refresh_token));
    expect(second.refresh_token).not.toBe(first.refresh_token);
    expect((await toolCall(server, second.access_token as string, "todos")).status).toBe(200);
    // A lost answer: the token just redeemed may ask again, a few times.
    const replay = json(await refresh(first.refresh_token));
    expect(replay.access_token).toEqual(expect.any(String));
    const third = json(await refresh(second.refresh_token as string));
    expect(third.access_token).toEqual(expect.any(String));
    // The first refresh token is old now: whoever uses it again is a thief, and the grant ends.
    expect(json(await refresh(first.refresh_token)).error).toBe("invalid_grant");
    expect((await toolCall(server, third.access_token as string, "todos")).status).toBe(401);
    expect(json(await refresh(third.refresh_token as string)).error).toBe("invalid_grant");
  });

  it("a made-up refresh token of a real grant changes nothing", async () => {
    const link = await linkDevice(server);
    const tokens = await connect(server, link.code);
    const grant = tokens.refresh_token.split(".")[0] as string;
    const forged = `${grant}.${"A".repeat(43)}`;
    expect(json(await tokenCall(server, { grant_type: "refresh_token", refresh_token: forged, client_id: CLAUDE })).error).toBe("invalid_grant");
    expect((await tokenCall(server, { grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: CLAUDE })).status).toBe(200);
  });

  it("an access token expires after an hour, and a token for another MCP URL is refused", async () => {
    const link = await linkDevice(server);
    const tokens = await connect(server, link.code);
    const other = await server.connector.fetch(
      request({ method: "POST", path: "/mcp", headers: { authorization: `Bearer ${tokens.access_token}` }, body: "{}" }),
    );
    expect(other.status).not.toBe(401);
    const elsewhere = await server.connector.fetch({ ...request({ method: "POST", path: "/mcp", headers: { authorization: `Bearer ${tokens.access_token}` }, body: "{}" }), url: "https://other-host.example/mcp" });
    expect(elsewhere.status).toBe(401);
    server.advance(3_600_001);
    expect((await mcpCall(server, tokens.access_token, { jsonrpc: "2.0", id: 1, method: "tools/list" })).status).toBe(401);
  });

  it("a revoked grant gives 401 with resource_metadata, for its access and refresh tokens", async () => {
    const link = await linkDevice(server);
    const tokens = await connect(server, link.code);
    const revoked = await server.connector.fetch(
      request({ method: "POST", path: "/revoke", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `token=${tokens.refresh_token}&client_id=${encodeURIComponent(CLAUDE)}` }),
    );
    expect(revoked.status).toBe(200);
    const after = await mcpCall(server, tokens.access_token, { jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(after.status).toBe(401);
    expect(after.headers["www-authenticate"]).toBe(`Bearer resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/mcp", error="invalid_token"`);
    expect(json(await tokenCall(server, { grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: CLAUDE })).error).toBe("invalid_grant");
  });
});
