/** HTTPS-only enforcement, HSTS, non-canonical port/trailing-dot/scheme refusal, and loopback dev allowance. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import { HSTS } from "./https";
import { testDatabase } from "./testing";
import production from "./worker";

const HOST = "mcp.studium-autopilot.de";
const PEPPER = "ZGV2LW9ubHktcGVwcGVyLW5vdC1hLXNlY3JldC0wMDE";
const INVITE = "dGVzdC1pbnZpdGUtbm90LWEtc2VjcmV0LTAwMDAwMDA";
const METADATA = "/.well-known/oauth-authorization-server";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

function watched() {
  const touched: string[] = [];
  const DB = new Proxy(db, {
    get(target, name) {
      touched.push(String(name));
      const v: unknown = Reflect.get(target, name);
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
  return { env: { DB, PEPPER, INVITE }, touched };
}

describe("HTTPS enforcement and HSTS", () => {
  it("redirects plain HTTP GET/HEAD to https without HSTS or touching D1, and refuses POST/credentials", async () => {
    const { env, touched } = watched();
    const get = await production.fetch(new Request(`http://${HOST}${METADATA}`), env);
    expect([get.status, get.headers.get("location"), get.headers.get("strict-transport-security")]).toEqual([
      301,
      `https://${HOST}${METADATA}`,
      null,
    ]);

    const postReq = new Request(`http://${HOST}/token`, { method: "POST", body: "grant_type=refresh_token" });
    const post = await production.fetch(postReq, env);
    expect([post.status, postReq.bodyUsed]).toEqual([403, false]);
    expect(await post.json()).toEqual({ error: "https_required", origin: `https://${HOST}` });

    const authed = await production.fetch(
      new Request(`http://${HOST}/v1/link`, { headers: { authorization: "Bearer x" } }),
      env,
    );
    expect([authed.status, authed.headers.get("location")]).toEqual([403, null]);
    expect(touched).toEqual([]);
  });

  it("serves canonical HTTPS with 1-year HSTS, rejects spoofed scheme headers, and redirects non-default ports / trailing dots", async () => {
    expect(HSTS).toMatch(/^max-age=\d+; includeSubDomains$/);
    const { env, touched } = watched();
    const ok = await production.fetch(new Request(`https://${HOST}${METADATA}`), env);
    expect([ok.status, ok.headers.get("strict-transport-security")]).toEqual([200, HSTS]);
    expect(((await ok.json()) as { issuer: string }).issuer).toBe(`https://${HOST}`);

    const socket = { "x-forwarded-proto": "wss", "cf-visitor": '{"scheme":"wss"}' };
    const live = await production.fetch(new Request(`https://${HOST}${METADATA}`, { headers: socket }), env);
    expect(live.status).toBe(200);

    for (const headers of [{ "x-forwarded-proto": "http" }, { "cf-visitor": '{"scheme":"http"}' }] as Record<
      string,
      string
    >[]) {
      const bad = await production.fetch(new Request(`https://${HOST}${METADATA}`, { headers }), env);
      expect([bad.status, bad.headers.get("location")]).toEqual([403, null]);
    }
    for (const origin of [`https://${HOST}:8443`, `https://${HOST}.`, `http://${HOST}.:8080`]) {
      const redir = await production.fetch(new Request(`${origin}${METADATA}`), env);
      expect([redir.status, redir.headers.get("location")]).toEqual([301, `https://${HOST}${METADATA}`]);
      const post = await production.fetch(new Request(`${origin}/token`, { method: "POST", body: "x=1" }), env);
      expect(post.status).toBe(403);
    }
    expect(touched).toEqual([]);
  });

  it("allows plain HTTP on loopback without HSTS (wrangler dev / e2e)", async () => {
    const res = await production.fetch(new Request(`http://127.0.0.1:8787${METADATA}`), watched().env);
    expect([res.status, res.headers.get("strict-transport-security")]).toEqual([200, null]);
  });
});
