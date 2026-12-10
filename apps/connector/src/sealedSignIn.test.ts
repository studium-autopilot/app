/**
 * The sealed sign-in, attacked (security re-review 17.11.2026, E): the consent page's form carries the pending sign-in sealed
 * under the pepper and the issuer, bound to the browser by the cookie's nonce. A forged, tampered, truncated or replayed form, one
 * for another host of the Worker, another browser's cookie or one older than 10 minutes opens nothing. And "Alle trennen" right
 * after a code was typed: the authorization code redeems nothing, and no grant is written.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import {
  appCall,
  authorizeQuery,
  CLAUDE,
  form,
  linkDevice,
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

const cookieOf = (headers: Readonly<Record<string, string>>) => /^__Host-sa-session=([^;]*)/.exec(headers["set-cookie"] ?? "")?.[1] ?? "";
const post = (session: string, code: string, cookie: string, url = `${ORIGIN}/authorize`) =>
  server.connector.fetch({
    ...request({ method: "POST", path: "/authorize", headers: { "content-type": "application/x-www-form-urlencoded", cookie: `__Host-sa-session=${cookie}` }, body: form({ session, code }) }),
    url,
  });
const isExpiredPage = (body: string) => body.includes("abgelaufen oder gehört zu einem anderen Browser");

describe("the sealed sign-in", () => {
  it("forged, tampered, other issuer, other cookie, expired: all the 'expired' page; a live one opens", async () => {
    const link = await linkDevice(server);
    const opened = await openConsent(server, authorizeQuery(pkce()));
    const session = opened.session as string;
    const cookie = cookieOf(opened.response.headers);
    const flip = (s: string, at: number) => s.slice(0, at) + (s[at] === "A" ? "B" : "A") + s.slice(at + 1);
    const other = await openConsent(server, authorizeQuery(pkce()));
    const results: Record<string, boolean> = {
      forged: isExpiredPage((await post(Buffer.alloc(200, 1).toString("base64url"), link.code, cookie)).body),
      "tampered IV": isExpiredPage((await post(flip(session, 3), link.code, cookie)).body),
      "tampered ciphertext": isExpiredPage((await post(flip(session, 60), link.code, cookie)).body),
      "tampered tag": isExpiredPage((await post(flip(session, session.length - 2), link.code, cookie)).body),
      truncated: isExpiredPage((await post(session.slice(0, -4), link.code, cookie)).body),
      "other issuer (another host of the Worker)": isExpiredPage((await post(session, link.code, cookie, "https://other.example/authorize")).body),
      "issuer differing in case opens (a wrong code here)": !isExpiredPage((await post(session, "0000-0000-00", cookie, "https://CONNECTOR.example/authorize")).body),
      "no cookie": isExpiredPage((await post(session, link.code, "")).body),
      "another sign-in's cookie": isExpiredPage((await post(session, link.code, cookieOf(other.response.headers))).body),
      "another sign-in's form with this cookie": isExpiredPage((await post(other.session as string, link.code, cookie)).body),
    };
    server.advance(10 * 60_000);
    results["after 10 minutes"] = isExpiredPage((await post(session, link.code, cookie)).body);
    expect(Object.entries(results).filter(([, held]) => !held)).toEqual([]);
  });

  it("is not single use, but a second code in the same form still goes only to the sealed redirect", async () => {
    const link = await linkDevice(server);
    const opened = await openConsent(server, authorizeQuery(pkce()));
    const cookie = cookieOf(opened.response.headers);
    const first = await post(opened.session as string, link.code, cookie);
    const second = await post(opened.session as string, await newCode(server, link), cookie);
    expect([first.status, second.status]).toEqual([302, 302]);
    expect(new URL(second.headers.location as string).origin).toBe("https://claude.ai");
  });
});

describe("Alle trennen right after a code was typed", () => {
  it("the authorization code redeems nothing: invalid_grant, no grant", async () => {
    const link = await linkDevice(server);
    const pairing = pkce();
    const { session } = await openConsent(server, authorizeQuery(pairing));
    const code = redirectParams(await submitCode(server, session as string, link.code)).code as string;
    expect((await appCall(server, link, "DELETE", "/v1/link")).status).toBe(204);
    const exchange = await tokenCall(server, { grant_type: "authorization_code", code, client_id: CLAUDE, redirect_uri: pairing.redirectUri, code_verifier: pairing.verifier });
    expect([exchange.status, exchange.body]).toEqual([400, '{"error":"invalid_grant"}']);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM grants WHERE link_id = ?").bind(link.id).first()).toEqual({ n: 0 });
  });
});
