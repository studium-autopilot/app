/**
 * What a phished student sees (security review 17.11.2026, finding 5). Any host could publish a metadata document, so a look-alike
 * (`claude.ai-connect.app`) got a consent page in claude.ai's style with a redirect to a third host the page never named, and any
 * app call spent the "Neue Verbindung" notice, a background upload included. Now only known clients' documents are fetched,
 * every other program is "unbekannt", a known client's page names a redirect that leaves its host, and the notice stays until the
 * app acknowledges it.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import { appCall, authorizeQuery, CLAUDE, connect, json, linkDevice, openConsent, pkce, request, testDatabase, testServer, upload, type TestLink, type TestServer } from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
let server: TestServer;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
beforeEach(() => {
  server = testServer(db);
});

const doc = (clientId: string, redirects: string[], extra: Record<string, unknown> = {}) =>
  ({ kind: "ok", status: 200, body: JSON.stringify({ client_id: clientId, redirect_uris: redirects, ...extra }) }) as const;
const host = (body: string) => /<p class="host">([^<]*)<\/p>/.exec(body)?.[1];
const register = async (redirect: string) =>
  json(await server.connector.fetch(request({ method: "POST", path: "/register", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: [redirect] }) })))
    .client_id as string;

describe("who the page names", () => {
  it("a look-alike host's metadata document is never fetched, and the student gets no code form", async () => {
    for (const lookAlike of ["https://claude.ai-connect.app/oauth/client.json", "https://claude.ai.verbindung-studium-autopilot.de/c.json"]) {
      server.documents.set(lookAlike, doc(lookAlike, ["https://collector.attacker.example/cb"], { client_name: "Claude" }));
      const { response, session } = await openConsent(server, authorizeQuery(pkce(lookAlike, "https://collector.attacker.example/cb")));
      expect([response.status, session]).toEqual([400, null]);
      expect(response.body).not.toContain("collector.attacker.example");
    }
    expect(server.fetched).toEqual([]);
  });

  it("a registered program is unknown: by its redirect's host on the web, as such on the computer", async () => {
    const web = await register("https://claude.ai/api/mcp/auth_callback");
    expect(host((await openConsent(server, authorizeQuery(pkce(web, "https://claude.ai/api/mcp/auth_callback")))).response.body)).toBe("unbekanntes Programm: claude.ai");
    const local = await register("http://127.0.0.1/callback");
    const page = (await openConsent(server, authorizeQuery(pkce(local, "http://127.0.0.1:50123/callback")))).response.body;
    expect(host(page)).toBe("unbekanntes Programm auf deinem Rechner");
    expect(page).not.toContain("Herausgeber");
  });

  it("a known client's redirect to another host is named on the page", async () => {
    server.documents.set(CLAUDE, doc(CLAUDE, ["https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback"]));
    const elsewhere = (await openConsent(server, authorizeQuery(pkce(CLAUDE, "https://claude.com/api/mcp/auth_callback")))).response;
    expect(host(elsewhere.body)).toBe("claude.ai");
    expect(elsewhere.body).toContain('<p class="by">Der Zugang geht an: claude.com</p>');
    const home = (await openConsent(server, authorizeQuery(pkce(CLAUDE, "https://claude.ai/api/mcp/auth_callback")))).response;
    expect(home.body).not.toContain("Der Zugang geht an");
  });

  it("client_name, logo_uri and client_uri of a known client's document never reach the page", async () => {
    const id = "https://claude.ai/oauth/variant";
    server.documents.set(id, doc(id, ["https://claude.ai/cb"], { client_name: "Claude<img src=x onerror=alert(1)>", logo_uri: "javascript:alert(1)", client_uri: "https://evil.dev" }));
    const { response, session } = await openConsent(server, authorizeQuery(pkce(id, "https://claude.ai/cb")));
    expect(session).not.toBeNull();
    for (const text of ["Claude<", "onerror", "javascript:", "evil.dev"]) expect(response.body).not.toContain(text);
    expect(host(response.body)).toBe("claude.ai");
  });
});

describe("the new-connection notice", () => {
  const connections = async (link: TestLink, method: string, path: string) => json(await appCall(server, link, method, path)).connections as Record<string, unknown>[];

  it("stays until the app acknowledges it: uploads, heartbeats and GET /v1/link don't spend it", async () => {
    const link = await linkDevice(server);
    await connect(server, link.code);
    expect(json(await upload(server, link)).connections).toEqual([expect.objectContaining({ client: "claude.ai", kind: "web", new: true })]);
    expect((await connections(link, "POST", "/v1/snapshot/checked"))[0]?.new).toBe(true);
    const listed = await connections(link, "GET", "/v1/link");
    expect(listed[0]?.new).toBe(true);
    expect((await appCall(server, link, "POST", `/v1/link/grant/${listed[0]?.id as string}/acknowledge`)).status).toBe(204);
    expect((await connections(link, "GET", "/v1/link"))[0]).not.toHaveProperty("new");
    expect((await appCall(server, link, "POST", `/v1/link/grant/${listed[0]?.id as string}/acknowledge`)).status).toBe(204);
  });

  it("only the link's own grant can be acknowledged", async () => {
    const a = await linkDevice(server);
    const b = await linkDevice(server);
    await connect(server, b.code);
    const grantB = (await connections(b, "GET", "/v1/link"))[0]?.id as string;
    expect((await appCall(server, a, "POST", `/v1/link/grant/${grantB}/acknowledge`)).status).toBe(404);
    expect((await connections(b, "GET", "/v1/link"))[0]?.new).toBe(true);
    expect((await appCall(server, b, "GET", `/v1/link/grant/${grantB}/acknowledge`)).status).toBe(404);
  });
});
