/**
 * ChatGPT (security re-review 17.11.2026, finding 7). Its metadata document declares `token_endpoint_auth_method:
 * "private_key_jwt"`, which the document check refused, so ChatGPT landed on the unknown-client page. Now a known client's
 * document may declare it and the client is still a public one: PKCE and the vendor's own redirect carry the security, and the
 * server checks no signature. `/token` takes the client id from a JWT client assertion's subject when the form names none (RFC
 * 7523 §3) and nothing else from it. Our metadata offers only `none`, and OpenAI's page says ChatGPT then authenticates as a public
 * client; whether the real ChatGPT does is unverified (docs/connector.md › Residual risks).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import type { D1Database } from "./d1Store";
import { authorizeQuery, json, linkDevice, openConsent, ORIGIN, pkce, redirectParams, request, submitCode, testDatabase, testServer, tokenCall, type Pairing, type TestServer } from "./testing";

const CHATGPT = "https://chatgpt.com/oauth/client.json";
const CALLBACK = "https://chatgpt.com/connector_platform_oauth_redirect";
/**
 * ChatGPT's document as https://chatgpt.com/oauth/client.json served it on 17.11.2026, byte for byte in its fields; its shape is
 * described on https://developers.openai.com/plugins/build/auth (CIMD, `token_endpoint_auth_methods_supported`, JWKS).
 */
const DOCUMENT = {
  client_id: CHATGPT,
  client_uri: "https://chatgpt.com/",
  redirect_uris: [CALLBACK],
  token_endpoint_auth_method: "private_key_jwt",
  token_endpoint_auth_methods_supported: ["none", "private_key_jwt"],
  grant_types: ["authorization_code", "refresh_token", "urn:ietf:params:oauth:grant-type:jwt-bearer"],
  response_types: ["code"],
  client_name: "ChatGPT",
  logo_uri: "https://persistent.oaistatic.com/sonic/misc/openai-logo.png",
  token_endpoint_auth_signing_alg: "RS256",
  jwks_uri: "https://chatgpt.com/oauth/jwks.json",
};
const ASSERTION_TYPE = "urn:ietf:params:oauth:client-assertion-type:jwt-bearer";

let db: D1Database;
let dispose: () => Promise<void>;
let server: TestServer;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
beforeEach(() => {
  server = testServer(db);
  server.documents.set(CHATGPT, { kind: "ok", status: 200, body: JSON.stringify(DOCUMENT) });
});

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
/** A client assertion as ChatGPT would sign it, with a signature nobody checks. */
const assertion = (claims: Record<string, unknown> = {}) =>
  `${part({ alg: "RS256", kid: "k1", typ: "JWT" })}.${part({ iss: CHATGPT, sub: CHATGPT, aud: `${ORIGIN}/token`, iat: 1, exp: 9_999_999_999, jti: "j", ...claims })}.${randomBytes(256).toString("base64url")}`;

/** ChatGPT's sign-in up to its authorization code. */
async function signIn(): Promise<{ code: string; pairing: Pairing }> {
  const link = await linkDevice(server);
  const pairing = pkce(CHATGPT, CALLBACK);
  const { response, session } = await openConsent(server, authorizeQuery(pairing));
  expect(session, response.body.slice(0, 300)).not.toBeNull();
  expect(response.body).toContain('<p class="host">chatgpt.com</p>');
  const code = redirectParams(await submitCode(server, session as string, link.code)).code as string;
  return { code, pairing };
}

const exchange = (code: string, pairing: Pairing, client: Record<string, string>) =>
  tokenCall(server, { grant_type: "authorization_code", code, redirect_uri: pairing.redirectUri, code_verifier: pairing.verifier, ...client });

describe("ChatGPT's metadata document", () => {
  it("is a known client: the consent page names chatgpt.com", async () => {
    await signIn();
  });

  it("signs in with only a client assertion: the client id is its subject, refreshes too", async () => {
    const { code, pairing } = await signIn();
    const tokens = await exchange(code, pairing, { client_assertion_type: ASSERTION_TYPE, client_assertion: assertion() });
    expect(tokens.status, tokens.body).toBe(200);
    const refreshed = await tokenCall(server, { grant_type: "refresh_token", refresh_token: json(tokens).refresh_token as string, client_assertion_type: ASSERTION_TYPE, client_assertion: assertion() });
    expect(refreshed.status).toBe(200);
  });

  it("signs in as a public client, as ChatGPT does when our metadata offers only none", async () => {
    const metadata = json(await server.connector.fetch(request({ path: "/.well-known/oauth-authorization-server" })));
    expect(metadata.token_endpoint_auth_methods_supported).toEqual(["none"]);
    const { code, pairing } = await signIn();
    expect((await exchange(code, pairing, { client_id: CHATGPT })).status).toBe(200);
  });

  it("takes nothing but the client from an assertion: another client, a mismatch or a malformed one is refused", async () => {
    const refused: Record<string, string>[] = [
      { client_assertion_type: ASSERTION_TYPE, client_assertion: assertion({ iss: "https://claude.ai/oauth/mcp-oauth-client-metadata", sub: "https://claude.ai/oauth/mcp-oauth-client-metadata" }) },
      { client_assertion_type: ASSERTION_TYPE, client_assertion: assertion({ sub: "https://claude.ai/oauth/mcp-oauth-client-metadata" }) },
      { client_assertion_type: ASSERTION_TYPE, client_assertion: "not.a.jwt" },
      { client_assertion_type: ASSERTION_TYPE, client_assertion: `${part({ alg: "none" })}.${part(["x"])}.` },
      { client_assertion_type: "urn:other", client_assertion: assertion() },
      { client_id: "https://claude.ai/oauth/mcp-oauth-client-metadata", client_assertion_type: ASSERTION_TYPE, client_assertion: assertion() },
    ];
    for (const client of refused) {
      const { code, pairing } = await signIn();
      const answer = await exchange(code, pairing, client);
      expect([answer.status, json(answer).error], JSON.stringify(client)).toEqual([400, "invalid_grant"]);
    }
    const { code, pairing } = await signIn();
    expect((await exchange(code, pairing, { client_id: CHATGPT, client_assertion_type: ASSERTION_TYPE, client_assertion: assertion() })).status).toBe(200);
  });

  it("a document that declares a client secret is still refused", async () => {
    server.documents.set(CHATGPT, { kind: "ok", status: 200, body: JSON.stringify({ ...DOCUMENT, token_endpoint_auth_method: "client_secret_basic" }) });
    expect((await openConsent(server, authorizeQuery(pkce(CHATGPT, CALLBACK)))).session).toBeNull();
  });
});
