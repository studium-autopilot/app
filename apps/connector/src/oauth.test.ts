/** Core OAuth 2.1 security invariants: redirect/client checks, PKCE S256, code binding/expiry/reuse, refresh rotation+replay revocation, resource binding and revocation. */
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

async function authorizationCode(pairing = pkce()) {
  const link = await linkDevice(server);
  const { session } = await openConsent(server, authorizeQuery(pairing));
  return { code: redirectParams(await submitCode(server, session as string, link.code)).code as string, pairing, link };
}

const exchange = (code: string, pairing: ReturnType<typeof pkce>, extra: Record<string, string> = {}) =>
  tokenCall(server, {
    grant_type: "authorization_code",
    code,
    client_id: pairing.clientId,
    redirect_uri: pairing.redirectUri,
    code_verifier: pairing.verifier,
    ...extra,
  });

describe("OAuth authorize and code exchange security", () => {
  it("refuses redirect mismatch, unknown clients, non-S256 PKCE, and wrong resource; includes iss on redirects", async () => {
    for (const redirect of [
      "https://evil.example/cb",
      "https://claude.ai/api/mcp/auth_callback/",
      "http://claude.ai/api/mcp/auth_callback",
    ]) {
      const { response, session } = await openConsent(server, authorizeQuery({ ...pkce(), redirectUri: redirect }));
      expect([response.status, response.headers.location, session]).toEqual([400, undefined, null]);
    }
    expect(
      (await openConsent(server, authorizeQuery({ ...pkce(), clientId: "https://unreachable.example/client" })))
        .response.status,
    ).toBe(400);
    const p = pkce();
    expect(
      redirectParams((await openConsent(server, authorizeQuery(p, { code_challenge_method: "plain" }))).response),
    ).toMatchObject({ error: "invalid_request", state: p.state, iss: ORIGIN });
    expect(
      redirectParams(
        (await openConsent(server, authorizeQuery(pkce(), { resource: "https://evil.example/mcp" }))).response,
      ).error,
    ).toBe("invalid_target");
  });

  it("enforces PKCE verifier, single-use, 60s expiry, and client/redirect/resource binding on code exchange", async () => {
    const first = await authorizationCode();
    expect(json(await exchange(first.code, { ...first.pairing, verifier: "x".repeat(43) })).error).toBe(
      "invalid_grant",
    );
    expect(json(await exchange(first.code, first.pairing)).error).toBe("invalid_grant");

    const second = await authorizationCode();
    expect((await exchange(second.code, second.pairing)).status).toBe(200);
    expect(json(await exchange(second.code, second.pairing)).error).toBe("invalid_grant");

    const expired = await authorizationCode();
    server.advance(61_000);
    expect(json(await exchange(expired.code, expired.pairing)).error).toBe("invalid_grant");

    const wrongClient = await authorizationCode();
    expect(
      json(
        await exchange(wrongClient.code, { ...wrongClient.pairing, clientId: "https://chatgpt.com/oauth/client.json" }),
      ).error,
    ).toBe("invalid_grant");
    const wrongTarget = await authorizationCode();
    expect(
      json(await exchange(wrongTarget.code, wrongTarget.pairing, { resource: "https://evil.example/mcp" })).error,
    ).toBe("invalid_target");
  });
});

describe("OAuth token lifecycle and revocation", () => {
  it("rotates refresh tokens, revokes grant on old-token replay, binds access tokens to MCP URL/expiry, and supports /revoke", async () => {
    const link = await linkDevice(server);
    await upload(server, link);
    const first = await connect(server, link.code);
    const refresh = (token: string) =>
      tokenCall(server, { grant_type: "refresh_token", refresh_token: token, client_id: CLAUDE });
    const second = json(await refresh(first.refresh_token));
    const third = json(await refresh(second.refresh_token as string));
    expect(json(await refresh(first.refresh_token)).error).toBe("invalid_grant");
    expect((await toolCall(server, third.access_token as string, "todos")).status).toBe(401);

    const fresh = await connect(server, (await linkDevice(server)).code);
    const elsewhere = await server.connector.fetch({
      ...request({
        method: "POST",
        path: "/mcp",
        headers: { authorization: `Bearer ${fresh.access_token}` },
        body: "{}",
      }),
      url: "https://other-host.example/mcp",
    });
    expect(elsewhere.status).toBe(401);
    const revoked = await server.connector.fetch(
      request({
        method: "POST",
        path: "/revoke",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: `token=${fresh.refresh_token}&client_id=${encodeURIComponent(CLAUDE)}`,
      }),
    );
    expect(revoked.status).toBe(200);
    const after = await mcpCall(server, fresh.access_token, { jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(after.status).toBe(401);
    expect(after.headers["www-authenticate"]).toBe(
      `Bearer resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/mcp", error="invalid_token"`,
    );
    expect(CLAUDE_CALLBACK).toContain("claude.ai");
  });
});
