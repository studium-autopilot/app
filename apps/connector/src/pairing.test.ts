/**
 * Pairing with a code from the app, and the defences against code phishing (docs/connector.md › Pairing): single use, 10 minutes,
 * at most 3 grants per link (more on a link with its own cap, set by hand), the sign-in bound to its browser, the requesting
 * client's host on the page, and every new connection marked for the app until it acknowledges it.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import {
  appCall,
  authorizeQuery,
  CLAUDE,
  connect,
  form,
  json,
  linkDevice,
  newCode,
  openConsent,
  pkce,
  redirectParams,
  request,
  ORIGIN,
  submitCode,
  testDatabase,
  testServer,
  tokenCall,
  upload,
  type TestLink,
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

async function consent() {
  const pairing = pkce();
  const { session, response } = await openConsent(server, authorizeQuery(pairing));
  return { session: session as string, response, pairing };
}

/** The maintainer's command (docs/connector.md › Pairing): the link's own cap of grants. */
const ownCap = (link: TestLink, cap: number) => db.prepare("UPDATE links SET max_grants = ? WHERE id = ?").bind(cap, link.id).run();

/** `code` taken on the consent page: the authorization code, not yet redeemed. */
async function signedIn(code: string) {
  const { session, pairing } = await consent();
  return { code: redirectParams(await submitCode(server, session, code)).code ?? "", pairing };
}

const redeem = ({ code, pairing }: Awaited<ReturnType<typeof signedIn>>) =>
  tokenCall(server, { grant_type: "authorization_code", code, client_id: pairing.clientId, redirect_uri: pairing.redirectUri, code_verifier: pairing.verifier, resource: `${ORIGIN}/mcp` });

describe("the pairing code", () => {
  it("is single use: once redeemed it is a wrong code", async () => {
    const link = await linkDevice(server);
    expect(link.code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{2}$/);
    expect(redirectParams(await submitCode(server, (await consent()).session, link.code)).code).toEqual(expect.any(String));
    const again = await submitCode(server, (await consent()).session, link.code);
    expect(again.status).toBe(200);
    expect(again.body).toContain("Der Code stimmt nicht oder ist abgelaufen.");
  });

  it("is read leniently: lower case, spaces, O for 0, I and L for 1", async () => {
    const link = await linkDevice(server);
    const typed = link.code.toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l");
    expect(redirectParams(await submitCode(server, (await consent()).session, typed)).code).toEqual(expect.any(String));
  });

  it("is valid for 10 minutes", async () => {
    const link = await linkDevice(server);
    server.advance(9 * 60_000);
    const { session } = await consent();
    server.advance(60_001);
    expect((await submitCode(server, session, link.code)).body).toContain("Der Code stimmt nicht oder ist abgelaufen");
    const fresh = await newCode(server, link);
    expect(redirectParams(await submitCode(server, (await consent()).session, fresh)).code).toEqual(expect.any(String));
  });

  it("a new code replaces the open one", async () => {
    const link = await linkDevice(server);
    const second = await newCode(server, link);
    expect((await submitCode(server, (await consent()).session, link.code)).body).toContain("Der Code stimmt nicht");
    expect(redirectParams(await submitCode(server, (await consent()).session, second)).code).toEqual(expect.any(String));
  });

  it("at most 3 grants: the fourth client is told to disconnect one, and its code stays unused", async () => {
    const link = await linkDevice(server);
    for (let i = 0; i < 3; i++) await connect(server, i === 0 ? link.code : await newCode(server, link));
    const fourth = await newCode(server, link);
    const { session } = await consent();
    const full = await submitCode(server, session, fourth);
    expect(full.status).toBe(400);
    expect(full.body).toContain("Es sind schon drei Verbindungen eingetragen");
    const connections = json(await appCall(server, link, "GET", "/v1/link")).connections as { id: string }[];
    expect(connections).toHaveLength(3);
    expect((await appCall(server, link, "DELETE", `/v1/link/grant/${connections[0]?.id}`)).status).toBe(204);
    expect(redirectParams(await submitCode(server, session, fourth)).code).toEqual(expect.any(String));
  });

  it("a tombstone holds a place: the fourth is sent to the app, where it goes, and then the code works", async () => {
    const link = await linkDevice(server);
    const revoked = await connect(server, link.code);
    for (let i = 0; i < 2; i++) await connect(server, await newCode(server, link));
    const revoke = request({ method: "POST", path: "/revoke", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form({ token: revoked.access_token }) });
    expect((await server.connector.fetch(revoke)).status).toBe(200);
    const fourth = await newCode(server, link);
    const { session } = await consent();
    const full = await submitCode(server, session, fourth);
    expect(full.body).toContain("Öffne die App unter Einstellungen › KI-Assistenten: Dort entfernst du beendete Verbindungen");
    const ended = (json(await appCall(server, link, "GET", "/v1/link")).connections as { id: string; ended?: number }[]).find((one) => one.ended);
    expect((await appCall(server, link, "POST", `/v1/link/grant/${ended?.id}/acknowledge`)).status).toBe(204);
    expect(redirectParams(await submitCode(server, session, fourth)).code).toEqual(expect.any(String));
  });

  it("a link with its own cap, set by hand, takes more grants and lists its places; the page names them when they are taken", async () => {
    const link = await linkDevice(server);
    await ownCap(link, 5);
    for (let i = 0; i < 5; i++) await connect(server, i === 0 ? link.code : await newCode(server, link));
    const listed = json(await appCall(server, link, "GET", "/v1/link"));
    expect([(listed.connections as unknown[]).length, listed.max_connections]).toEqual([5, 5]);
    const { session } = await consent();
    const full = await submitCode(server, session, await newCode(server, link));
    expect([full.status, full.body.includes("Es sind schon fünf Verbindungen eingetragen")]).toEqual([400, true]);
    const other = await linkDevice(server);
    expect(json(await appCall(server, other, "GET", "/v1/link")).max_connections).toBe(3);
  });

  it("the token's own check counts the link's cap: of two codes signed in at its last place, only the first makes a grant", async () => {
    for (const [cap, before] of [[null, 2], [5, 4]] as const) {
      const link = await linkDevice(server);
      if (cap !== null) await ownCap(link, cap);
      for (let i = 0; i < before; i++) await connect(server, i === 0 ? link.code : await newCode(server, link));
      const first = await signedIn(await newCode(server, link));
      const second = await signedIn(await newCode(server, link));
      expect((await redeem(first)).status, `cap ${cap}`).toBe(200);
      const refused = await redeem(second);
      expect([refused.status, json(refused).error], `cap ${cap}`).toEqual([400, "invalid_grant"]);
      expect(json(await appCall(server, link, "GET", "/v1/link")).connections, `cap ${cap}`).toHaveLength(before + 1);
    }
  });

  it("a wrong code shows the form again with the same sign-in, which still takes the right code (50 bits need no count)", async () => {
    const link = await linkDevice(server);
    const { session } = await consent();
    for (let i = 0; i < 6; i++) {
      const wrong = await submitCode(server, session, "AAAA-AAAA-AA");
      expect(wrong.body).toContain("Der Code stimmt nicht oder ist abgelaufen.");
      expect(/name="session" value="([^"]+)"/.exec(wrong.body)?.[1]).toBe(session);
    }
    expect(redirectParams(await submitCode(server, session, link.code)).code).toEqual(expect.any(String));
  });

  it("ends after 10 minutes, and a changed or foreign seal is no sign-in", async () => {
    const link = await linkDevice(server);
    const { session } = await consent();
    const tampered = `${session.slice(0, -2)}${session.endsWith("AA") ? "BB" : "AA"}`;
    expect((await submitCode(server, tampered, link.code, "x".repeat(22))).body).toContain("abgelaufen oder gehört zu einem anderen Browser");
    server.advance(10 * 60_000 + 1);
    expect((await submitCode(server, session, link.code)).body).toContain("abgelaufen oder gehört zu einem anderen Browser");
  });

  it("works only in the browser that opened the sign-in: the session cookie must match", async () => {
    const link = await linkDevice(server);
    const { session } = await consent();
    const other = await submitCode(server, session, link.code, "someone-elses-session-id");
    expect(other.body).toContain("gehört zu einem anderen Browser");
    expect(other.headers.location).toBeUndefined();
  });
});

describe("what the student sees", () => {
  it("the consent page names the client's host in large type and warns against sharing the code", async () => {
    const { response } = await consent();
    expect(response.body).toContain('<p class="host">claude.ai</p>');
    expect(response.body).toContain("Gib den Code nur ein, wenn du selbst gerade auf „Verbinden“ getippt hast. Studium Autopilot fragt nie per Mail, Chat oder Telefon nach diesem Code.");
    expect(response.body).toContain("Diese Seite gehört zu Studium Autopilot, nicht zu claude.ai.");
    expect(response.headers).toMatchObject({
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://claude.ai; frame-ancestors 'none'; base-uri 'none'",
      "x-frame-options": "DENY",
      "cache-control": "no-store",
    });
    expect(response.headers["set-cookie"]).toMatch(/^__Host-sa-session=[A-Za-z0-9_-]{22}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=600$/);
    expect(response.body).not.toMatch(/<script/i);
  });

  it("a program on the computer is named as such, with who published it", async () => {
    server.documents.set("https://claude.ai/oauth/claude-code-client-metadata", {
      kind: "ok",
      status: 200,
      body: JSON.stringify({ client_id: "https://claude.ai/oauth/claude-code-client-metadata", redirect_uris: ["http://localhost/callback"], token_endpoint_auth_method: "none" }),
    });
    const { response } = await openConsent(server, authorizeQuery(pkce("https://claude.ai/oauth/claude-code-client-metadata", "http://localhost:49152/callback")));
    expect(response.body).toContain('<p class="host">ein Programm auf deinem Rechner</p><p class="by">Herausgeber: claude.ai</p>');
    // The footer said "nicht zu ein Programm auf deinem Rechner", and "nicht zu unbekanntes Programm: …" for a registered one.
    expect(response.body).toContain("Diese Seite gehört zu Studium Autopilot, nicht zu diesem Programm.");
  });

  it("a new connection is recorded for the app and marked new until the app acknowledges it", async () => {
    const link = await linkDevice(server);
    await connect(server, link.code);
    const first = json(await upload(server, link));
    expect(first.connections).toEqual([{ id: expect.any(String), client: "claude.ai", kind: "web", since: server.now(), refreshed: server.now(), new: true }]);
    const id = (first.connections as { id: string }[])[0]?.id as string;
    expect((await appCall(server, link, "POST", `/v1/link/grant/${id}/acknowledge`)).status).toBe(204);
    server.advance(61_000);
    const second = json(await upload(server, link));
    expect((second.connections as Record<string, unknown>[])[0]).not.toHaveProperty("new");
    expect((second.connections as Record<string, unknown>[])[0]?.client).toBe("claude.ai");
    expect(JSON.stringify(second)).not.toContain(CLAUDE);
  });
});
