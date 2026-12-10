/**
 * Dynamic client registration (RFC 7591) for clients without a metadata document (Gemini CLI, Cursor), and loopback redirects
 * (RFC 8252 §7.3): a program on the student's computer listens on whatever port is free, so only the port may differ.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import { authorizeQuery, connect, json, linkDevice, openConsent, pkce, request, testDatabase, testServer, type TestServer } from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
let server: TestServer;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
beforeEach(() => {
  server = testServer(db);
});

const register = (body: unknown, address = "198.51.100.7") =>
  server.connector.fetch(request({ method: "POST", path: "/register", headers: { "content-type": "application/json" }, body: JSON.stringify(body), address }));

describe("dynamic client registration", () => {
  it("registers HTTPS and loopback redirects as a public client, whatever auth method was asked for", async () => {
    const response = await register({ client_name: "Gemini CLI", redirect_uris: ["http://localhost:7777/oauth/callback"], token_endpoint_auth_method: "client_secret_post" });
    expect(response.status).toBe(201);
    expect(json(response)).toMatchObject({ client_id: expect.stringMatching(/^c_[A-Za-z0-9_-]{22}$/), token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"] });
    expect(json(response)).not.toHaveProperty("client_name");
  });

  it("refuses custom schemes, fragments, user info, plain http off loopback and non-JSON", async () => {
    for (const uri of ["myapp://callback", "https://tool.example/cb#x", "https://user@tool.example/cb", "http://tool.example/cb", "javascript:alert(1)", "https://tool.example;sandbox/cb"]) {
      const response = await register({ redirect_uris: [uri] });
      expect([response.status, json(response).error], uri).toEqual([400, "invalid_redirect_uri"]);
    }
    expect((await register({ redirect_uris: [] })).status).toBe(400);
    expect(json(await server.connector.fetch(request({ method: "POST", path: "/register", body: "not json" }))).error).toBe("invalid_client_metadata");
  });

  it("limits registrations per address", async () => {
    let last = 0;
    for (let i = 0; i < 21; i++) last = (await register({ redirect_uris: ["https://tool.example/cb"] }, "203.0.113.9")).status;
    expect(last).toBe(429);
    expect((await register({ redirect_uris: ["https://tool.example/cb"] }, "203.0.113.10")).status).toBe(201);
  });

  it("a registered client connects and the consent page names it as an unknown program at its redirect's host", async () => {
    const clientId = json(await register({ redirect_uris: ["https://tool.example/oauth/callback"] })).client_id as string;
    const { response } = await openConsent(server, authorizeQuery(pkce(clientId, "https://tool.example/oauth/callback")));
    expect(response.body).toContain("unbekanntes Programm: tool.example");
    const link = await linkDevice(server);
    expect((await connect(server, link.code, pkce(clientId, "https://tool.example/oauth/callback"))).access_token).toEqual(expect.any(String));
  });
});

describe("loopback redirect ports", () => {
  it("matches a loopback redirect on any port, but never another host, path or scheme", async () => {
    const clientId = json(await register({ redirect_uris: ["http://127.0.0.1/callback", "http://localhost:8787/callback"] })).client_id as string;
    for (const ok of ["http://127.0.0.1:53123/callback", "http://127.0.0.1/callback", "http://localhost:33418/callback"]) {
      const { session, response } = await openConsent(server, authorizeQuery(pkce(clientId, ok)));
      expect(session, ok).not.toBeNull();
      expect(response.body).toContain("unbekanntes Programm auf deinem Rechner");
      expect(response.headers["content-security-policy"]).toContain(`form-action 'self' ${ok.slice(0, ok.indexOf("/", 8))}`);
    }
    for (const bad of ["http://127.0.0.1:53123/other", "http://127.0.0.2:53123/callback", "https://127.0.0.1:53123/callback", "http://[::1]:53123/callback", "http://127.0.0.1:53123/callback?x=1"]) {
      expect((await openConsent(server, authorizeQuery(pkce(clientId, bad)))).session, bad).toBeNull();
    }
  });

  it("an HTTPS redirect matches only exactly, port included", async () => {
    const clientId = json(await register({ redirect_uris: ["https://tool.example/cb"] })).client_id as string;
    expect((await openConsent(server, authorizeQuery(pkce(clientId, "https://tool.example:8443/cb")))).session).toBeNull();
  });
});
