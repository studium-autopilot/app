/**
 * One address, HTTPS only (`https.ts`), through the production Worker as Cloudflare hands it requests: plain HTTP to the custom
 * domain served its metadata with an `http://` issuer, and Cloudflare's other ports and the host with a trailing dot each served
 * a connector of their own (22.11.2026). Now GET and HEAD go to the same path on `https://<host>` without the dot, everything
 * else is refused before its body is read or D1 is touched, and every HTTPS answer carries HSTS.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import { HSTS } from "./https";
import { testDatabase } from "./testing";
import production from "./worker";

const HOST = "mcp.studium-autopilot.de";
const PEPPER = "ZGV2LW9ubHktcGVwcGVyLW5vdC1hLXNlY3JldC0wMDE";
const INVITE = "dGVzdC1pbnZpdGUtbm90LWEtc2VjcmV0LTAwMDAwMDA";
const METADATA = "/.well-known/oauth-authorization-server";
/** Invented, as a client would send them; an unknown client, so the Worker fetches nothing. */
const AUTHORIZE = "/authorize?response_type=code&client_id=https%3A%2F%2Ftool.example%2Fclient.json&state=invented-state&code_challenge=invented-challenge-invented-challenge-12345&code_challenge_method=S256";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

/** An env whose D1 records every use, so a test can say the database was never asked. */
function watched() {
  const touched: string[] = [];
  const DB = new Proxy(db, {
    get(target, name) {
      touched.push(String(name));
      const value: unknown = Reflect.get(target, name);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return { env: { DB, PEPPER, INVITE }, touched };
}

describe("plain HTTP to the custom domain", () => {
  it("redirects GET and HEAD permanently to the same path and query on https, with no body and no HSTS", async () => {
    for (const path of [METADATA, "/.well-known/oauth-protected-resource/mcp", AUTHORIZE, "/mcp", "/open/mcp", "/"]) {
      for (const method of ["GET", "HEAD"]) {
        const { env, touched } = watched();
        const answer = await production.fetch(new Request(`http://${HOST}${path}`, { method }), env);
        expect([path, method, answer.status]).toEqual([path, method, 301]);
        expect(answer.headers.get("location")).toBe(`https://${HOST}${path}`);
        expect(answer.headers.get("strict-transport-security")).toBeNull();
        expect(await answer.text()).toBe("");
        expect(touched).toEqual([]);
      }
    }
  });

  it("refuses every other method without reading the body or asking D1", async () => {
    const bodies: Record<string, string> = {
      "/token": "grant_type=refresh_token&refresh_token=invented.refresh-token&client_id=c_invented",
      "/authorize": "session=invented&code=K7QM4XPA9R",
      "/mcp": JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      "/v1/link": JSON.stringify({ invite: INVITE, key: "a".repeat(43), upload_secret: "b".repeat(43) }),
      "/v1/snapshot": "sealed bytes",
      "/register": JSON.stringify({ redirect_uris: ["http://127.0.0.1:5000/cb"] }),
      "/revoke": "token=invented",
    };
    for (const [path, body] of Object.entries(bodies)) {
      for (const method of ["POST", "PUT", "DELETE", "PATCH"]) {
        const { env, touched } = watched();
        const request = new Request(`http://${HOST}${path}`, { method, body, headers: { "content-type": "application/x-www-form-urlencoded" } });
        const answer = await production.fetch(request, env);
        expect([path, method, answer.status]).toEqual([path, method, 403]);
        expect(await answer.json()).toEqual({ error: "https_required", origin: `https://${HOST}` });
        expect(answer.headers.get("location")).toBeNull();
        expect(answer.headers.get("strict-transport-security")).toBeNull();
        expect(request.bodyUsed).toBe(false);
        expect(touched).toEqual([]);
      }
    }
    const { env } = watched();
    expect((await production.fetch(new Request(`http://${HOST}/mcp`, { method: "OPTIONS" }), env)).status).toBe(403);
  });

  it("refuses a GET that carries a credential instead of redirecting it, so a client sending it in the clear fails", async () => {
    const { env, touched } = watched();
    const answer = await production.fetch(new Request(`http://${HOST}/v1/link`, { headers: { authorization: "Bearer invented.credential" } }), env);
    expect(answer.status).toBe(403);
    expect(answer.headers.get("location")).toBeNull();
    expect(touched).toEqual([]);
  });

  it("goes to the default HTTPS port from Cloudflare's other HTTP ports", async () => {
    for (const port of [8080, 8880, 2052, 2082, 2086, 2095]) {
      const answer = await production.fetch(new Request(`http://${HOST}:${port}${AUTHORIZE}`), watched().env);
      expect(answer.status).toBe(301);
      expect(answer.headers.get("location")).toBe(`https://${HOST}${AUTHORIZE}`);
      expect(answer.headers.get("strict-transport-security")).toBeNull();
    }
  });
});

describe("HTTPS", () => {
  it("on Cloudflare's other ports is not a second connector: redirected or refused, with HSTS", async () => {
    for (const port of [8443, 2053, 2083, 2087, 2096]) {
      const redirected = await production.fetch(new Request(`https://${HOST}:${port}${METADATA}`), watched().env);
      expect(redirected.status).toBe(301);
      expect(redirected.headers.get("location")).toBe(`https://${HOST}${METADATA}`);
      expect(redirected.headers.get("strict-transport-security")).toBe(HSTS);
      const { env, touched } = watched();
      const refused = await production.fetch(new Request(`https://${HOST}:${port}/token`, { method: "POST", body: "code=invented" }), env);
      expect(refused.status).toBe(403);
      expect(refused.headers.get("strict-transport-security")).toBe(HSTS);
      expect(touched).toEqual([]);
    }
  });

  it("on the default port is served, every URL it names on https://<host>, and every answer carries HSTS for a year", async () => {
    expect(HSTS).toMatch(/^max-age=(\d+); includeSubDomains$/);
    expect(Number(/max-age=(\d+)/.exec(HSTS)?.[1])).toBeGreaterThanOrEqual(365 * 24 * 3600);
    expect(HSTS).not.toMatch(/preload/);
    const { env } = watched();
    const at = (path: string, init?: RequestInit) => production.fetch(new Request(`https://${HOST}${path}`, init), env);

    const metadata = await at(METADATA);
    expect(metadata.status).toBe(200);
    const server = (await metadata.json()) as Record<string, unknown>;
    expect(server.issuer).toBe(`https://${HOST}`);
    for (const name of ["authorization_endpoint", "token_endpoint", "registration_endpoint", "revocation_endpoint"]) expect(server[name]).toMatch(new RegExp(`^https://${HOST}/`));
    const resource = (await (await at("/.well-known/oauth-protected-resource/mcp")).json()) as { resource: string; authorization_servers: string[] };
    expect(resource).toMatchObject({ resource: `https://${HOST}/mcp`, authorization_servers: [`https://${HOST}`] });

    const unauthorized = await at("/mcp", { method: "POST", body: "{}", headers: { "content-type": "application/json" } });
    expect(unauthorized.status).toBe(401);
    expect(unauthorized.headers.get("www-authenticate")).toContain(`resource_metadata="https://${HOST}/.well-known/oauth-protected-resource/mcp"`);
    const linked = await at("/v1/link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ invite: INVITE, key: Buffer.alloc(32, 1).toString("base64url"), upload_secret: Buffer.alloc(32, 2).toString("base64url") }) });
    expect(linked.status).toBe(201);
    expect(((await linked.json()) as { connector_url: string }).connector_url).toBe(`https://${HOST}/mcp`);

    const others = [metadata, unauthorized, linked, await at(AUTHORIZE), await at("/nowhere"), await at("/mcp", { method: "POST", body: "x".repeat(70_000) })];
    expect(others.map((answer) => answer.status)).toEqual([200, 401, 201, 400, 404, 413]);
    for (const answer of others) expect(answer.headers.get("strict-transport-security")).toBe(HSTS);
    const unconfigured = await production.fetch(new Request(`https://${HOST}/mcp`, { method: "POST", body: "{}" }), { DB: db });
    expect([unconfigured.status, unconfigured.headers.get("strict-transport-security")]).toEqual([503, HSTS]);
  });

  it("keeps the consent page's cookie and its other headers when it adds HSTS", async () => {
    const { env } = watched();
    const registered = await production.fetch(
      new Request(`https://${HOST}/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: ["http://127.0.0.1:53682/callback"], token_endpoint_auth_method: "none" }) }),
      env,
    );
    const clientId = ((await registered.json()) as { client_id: string }).client_id;
    const query = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: "http://127.0.0.1:53682/callback", state: "invented-state", code_challenge: "invented-challenge-invented-challenge-12345", code_challenge_method: "S256" });
    const page = await production.fetch(new Request(`https://${HOST}/authorize?${query}`), env);
    expect(page.status).toBe(200);
    expect(page.headers.get("strict-transport-security")).toBe(HSTS);
    expect(page.headers.getSetCookie()).toEqual([expect.stringMatching(/^__Host-sa-session=[^;]+; .*Secure/)]);
    expect(page.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(await page.text()).toContain('name="session"');
  });

  it("counts as plain when Cloudflare's scheme headers say so, and is then refused rather than redirected to itself", async () => {
    const plain: Record<string, string>[] = [{ "x-forwarded-proto": "http" }, { "cf-visitor": '{"scheme":"http"}' }, { "cf-visitor": "not json" }, { "x-forwarded-proto": "" }];
    for (const headers of plain) {
      const { env, touched } = watched();
      const answer = await production.fetch(new Request(`https://${HOST}${METADATA}`, { headers }), env);
      expect([headers, answer.status, answer.headers.get("location"), answer.headers.get("strict-transport-security")]).toEqual([headers, 403, null, null]);
      expect(touched).toEqual([]);
    }
    const agreeing = await production.fetch(new Request(`https://${HOST}${METADATA}`, { headers: { "x-forwarded-proto": "https", "cf-visitor": '{"scheme":"https"}' } }), watched().env);
    expect([agreeing.status, agreeing.headers.get("strict-transport-security")]).toEqual([200, HSTS]);
  });
});

describe("the host's fully qualified form, with a trailing dot", () => {
  // Cloudflare routes `mcp.studium-autopilot.de.` to the Worker too, and to the URL parser it is another host: on 22.11.2026 it
  // served over HTTPS as a connector of its own, with the issuer `https://mcp.studium-autopilot.de.`.
  it("over HTTPS is not a second connector: GET and HEAD go to the host without the dot, with HSTS", async () => {
    for (const origin of [`https://${HOST}.`, `https://${HOST}..`, `https://MCP.Studium-Autopilot.DE.`]) {
      for (const method of ["GET", "HEAD"]) {
        const { env, touched } = watched();
        const answer = await production.fetch(new Request(`${origin}${AUTHORIZE}`, { method }), env);
        expect([origin, method, answer.status, answer.headers.get("location")]).toEqual([origin, method, 301, `https://${HOST}${AUTHORIZE}`]);
        expect(answer.headers.get("strict-transport-security")).toBe(HSTS);
        expect(await answer.text()).toBe("");
        expect(touched).toEqual([]);
      }
    }
  });

  it("over HTTPS refuses everything else, naming the host without the dot, before the body is read or D1 is asked", async () => {
    const link = JSON.stringify({ invite: INVITE, key: Buffer.alloc(32, 1).toString("base64url"), upload_secret: Buffer.alloc(32, 2).toString("base64url") });
    const requests = [
      new Request(`https://${HOST}./v1/link`, { method: "POST", headers: { "content-type": "application/json" }, body: link }),
      new Request(`https://${HOST}./token`, { method: "POST", body: "grant_type=refresh_token&refresh_token=invented.refresh-token" }),
      new Request(`https://${HOST}./mcp`, { method: "DELETE", body: "{}" }),
      new Request(`https://${HOST}./v1/link`, { headers: { authorization: "Bearer invented.credential" } }),
    ];
    for (const request of requests) {
      const { env, touched } = watched();
      const answer = await production.fetch(request, env);
      expect([request.method, answer.status, answer.headers.get("location")]).toEqual([request.method, 403, null]);
      expect(await answer.json()).toEqual({ error: "https_required", origin: `https://${HOST}` });
      expect(answer.headers.get("strict-transport-security")).toBe(HSTS);
      expect(request.bodyUsed).toBe(false);
      expect(touched).toEqual([]);
    }
  });

  it("over plain HTTP and on the other ports goes to the host without the dot too, never to the dotted one", async () => {
    for (const origin of [`http://${HOST}.`, `http://${HOST}.:8080`, `https://${HOST}.:8443`]) {
      const answer = await production.fetch(new Request(`${origin}${METADATA}`), watched().env);
      expect([origin, answer.status, answer.headers.get("location")]).toEqual([origin, 301, `https://${HOST}${METADATA}`]);
      const refused = await production.fetch(new Request(`${origin}/token`, { method: "POST", body: "code=invented" }), watched().env);
      expect(await refused.json()).toEqual({ error: "https_required", origin: `https://${HOST}` });
    }
  });

  it("is served only as the host without the dot, whatever its case: the URL parser lowercases it", async () => {
    const answer = await production.fetch(new Request(`https://MCP.Studium-Autopilot.DE${METADATA}`), watched().env);
    expect([answer.status, ((await answer.json()) as { issuer: string }).issuer]).toEqual([200, `https://${HOST}`]);
  });
});

describe("plain HTTP to a loopback host", () => {
  it("is wrangler dev (the dry run, the e2e): served as it comes, without HSTS", async () => {
    for (const host of ["127.0.0.1:8797", "localhost:8787", "[::1]:8787"]) {
      const answer = await production.fetch(new Request(`http://${host}${METADATA}`), watched().env);
      expect(answer.status).toBe(200);
      expect(((await answer.json()) as { issuer: string }).issuer).toBe(`http://${host}`);
      expect(answer.headers.get("strict-transport-security")).toBeNull();
    }
  });
});
