/**
 * D1 rows written by requests anyone can send (security review 17.11.2026, finding 2). Workers Free allows 100,000 rows written a
 * day; past them every write fails until 00:00 UTC, refreshes too, and every student is out within the hour. `GET /authorize`
 * wrote 3 rows with no limit at all, so 33,334 page loads did it. Now the sign-in is sealed into the page, and every endpoint
 * without a credential is listed here with the rows it writes, as Miniflare meters them (index rows included, as D1 bills them).
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { LINKS_PER_DAY, OPEN_LINKS_PER_DAY, openAttester, type HttpResponse } from "@studium-autopilot/connector";
import { linkClientData, solveWork } from "@studium-autopilot/connector/client";
import { attestation, authority } from "../../../packages/connector/src/attest/testing";
import { metered } from "./testingAttacks";
import { openSignIn, tokenOf, waitPage } from "./testingApproval";
import { d1Store, type D1Database } from "./d1Store";
import {
  appCall,
  authorizeQuery,
  CLAUDE,
  connect,
  base64url,
  json,
  linkDevice,
  MONDAY_MS,
  newCode,
  openConsent,
  pkce,
  platform,
  redirectParams,
  request,
  submitCode,
  testDatabase,
  testServer,
  tokenCall,
  type TestServer,
} from "./testing";

let raw: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db: raw, dispose } = await testDatabase()));
afterAll(() => dispose());

let meter: ReturnType<typeof metered>;
let server: TestServer;
beforeEach(() => {
  meter = metered(raw);
  server = testServer(raw, undefined, { store: d1Store(meter.db) });
});

/** Rows written by `send` alone, after `prepare` ran. */
async function rowsWritten<T>(prepare: () => Promise<T>, send: (ready: T) => Promise<HttpResponse>): Promise<{ rows: number; response: HttpResponse }> {
  const ready = await prepare();
  const before = meter.totals.written;
  const response = await send(ready);
  return { rows: meter.totals.written - before, response };
}

const nothing = async () => undefined;
const BOGUS = `${"A".repeat(22)}.${"B".repeat(43)}`;
const post = (path: string, body: string, type = "application/x-www-form-urlencoded", headers: Record<string, string> = {}) =>
  server.connector.fetch(request({ method: "POST", path, headers: { "content-type": type, ...headers }, body }));
const register = () => post("/register", JSON.stringify({ redirect_uris: ["http://127.0.0.1/cb"] }), "application/json");

const ANONYMOUS: [string, number, () => Promise<{ rows: number; response: HttpResponse }>][] = [
  ["GET /authorize (claude.ai's metadata document)", 0, () => rowsWritten(nothing, () => openConsent(server, authorizeQuery(pkce())).then((one) => one.response))],
  [
    "GET /authorize (a registered client)",
    0,
    () => rowsWritten(async () => json(await register()).client_id as string, (id) => openConsent(server, authorizeQuery(pkce(id, "http://127.0.0.1:5000/cb"))).then((one) => one.response)),
  ],
  ["POST /authorize, a wrong code", 0, () => rowsWritten(async () => (await openConsent(server, authorizeQuery(pkce()))).session as string, (session) => submitCode(server, session, "AAAA-AAAA-AA"))],
  ["POST /authorize, no sign-in", 0, () => rowsWritten(nothing, () => submitCode(server, "x".repeat(40), "AAAA-AAAA-AA"))],
  ["GET /authorize/wait, not yet answered", 0, () => rowsWritten(() => openSignIn(server), (signIn) => waitPage(server, signIn))],
  ["GET /authorize/wait, a made-up sign-in", 0, () => rowsWritten(nothing, () => server.connector.fetch(request({ path: `/authorize/wait?session=${"x".repeat(80)}` })))],
  ["GET /approve/<token> (the app's link in a browser)", 0, () => rowsWritten(async () => tokenOf(server, await openSignIn(server)), (token) => server.connector.fetch(request({ path: `/approve/${token}` })))],
  ["POST /token, an unknown code", 0, () => rowsWritten(nothing, () => tokenCall(server, { grant_type: "authorization_code", code: "x".repeat(43), client_id: CLAUDE, code_verifier: "v".repeat(43) }))],
  ["POST /token, an unknown refresh token", 0, () => rowsWritten(nothing, () => tokenCall(server, { grant_type: "refresh_token", refresh_token: BOGUS, client_id: CLAUDE }))],
  ["POST /revoke, an unknown token", 0, () => rowsWritten(nothing, () => post("/revoke", `token=${BOGUS}`))],
  ["POST /mcp, a made-up token", 0, () => rowsWritten(nothing, () => post("/mcp", "{}", "application/json", { authorization: `Bearer ${BOGUS}` }))],
  ["POST /open/mcp", 0, () => rowsWritten(nothing, () => post("/open/mcp", JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }), "application/json"))],
  ["GET /.well-known/oauth-authorization-server", 0, () => rowsWritten(nothing, () => server.connector.fetch(request({ path: "/.well-known/oauth-authorization-server" })))],
  ["GET /v1/link, a made-up credential", 0, () => rowsWritten(nothing, () => server.connector.fetch(request({ path: "/v1/link", headers: { authorization: `Bearer ${BOGUS}` } })))],
  ["any other path", 0, () => rowsWritten(nothing, () => server.connector.fetch(request({ path: "/nothing" })))],
  ["POST /register (20 an hour per address, 5,000 a UTC day in all)", 3, () => rowsWritten(nothing, register)],
  ["POST /v1/link (20 an hour per address, the caps)", 7, () => rowsWritten(nothing, async () => (await linkDevice(server), { status: 201, headers: {}, body: "" }))],
];

describe("D1 rows written by a request without a credential", () => {
  it.each(ANONYMOUS)("%s: %i", async (_name, rows, send) => {
    const result = await send();
    expect(result.response.status).toBeLessThan(500);
    expect(result.rows).toBe(rows);
  });

  it("300 consent pages from one address write nothing and leave no row behind", async () => {
    const rows = () => raw.prepare("SELECT (SELECT COUNT(*) FROM pending) + (SELECT COUNT(*) FROM links) + (SELECT COUNT(*) FROM clients) AS n").first();
    const before = await rows();
    for (let i = 0; i < 300; i++) expect((await openConsent(server, authorizeQuery(pkce()))).session).not.toBeNull();
    expect(meter.totals.written).toBe(0);
    expect(await rows()).toEqual(before);
  });
});

describe("D1 rows written by a link through a gate, which marks its challenge used (d1Challenges.ts)", () => {
  const APP = "ABCDE12345.io.github.pdotwalt.studiumautopilot";
  const ca = authority(MONDAY_MS);
  let gated: TestServer;
  beforeEach(async () => {
    const appAttest = { appId: APP, development: false, root: (await ca).root };
    const openLink = { attester: openAttester(platform, { bits: 4, parts: 2 }), perDay: OPEN_LINKS_PER_DAY };
    gated = testServer(raw, undefined, { store: d1Store(meter.db), appAttest, openLink });
  });
  const call = (path: string, body: unknown) => gated.connector.fetch(request({ method: "POST", path, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  const sha256 = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  const standard = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");
  /** A link body through App Attest or through `open`, for a fresh challenge. */
  async function body(kind: "app-attest" | "open") {
    const asked = json(await call("/v1/link/challenge", kind === "open" ? { kind } : {}));
    const challenge = asked.challenge as string;
    const secret = randomBytes(32).toString("base64url");
    const proof =
      kind === "open"
        ? { kind, challenge, work: await solveWork({ crypto: platform.crypto, utf8Encode: platform.utf8Encode }, linkClientData(challenge, secret), asked.work as { bits: number; parts: number }, async () => undefined) }
        : await attestation(await ca, { appId: APP, clientDataHash: await sha256(linkClientData(challenge, secret)), now: MONDAY_MS }).then((made) => ({ challenge, key_id: standard(made.keyId), object: standard(made.object) }));
    return { key: base64url(randomBytes(32)), upload_secret: secret, attestation: proof };
  }
  const linked = async (kind: "app-attest" | "open") => {
    const result = await rowsWritten(() => body(kind), (ready) => call("/v1/link", ready));
    expect(result.response.status).toBe(201);
    return result.rows;
  };

  it(`an attested link and one through open write 9 rows, the invite's 7 and its mark 2, and 1 more per run-out mark: ${LINKS_PER_DAY} a day 3 % of D1's`, async () => {
    const [attested, open] = [await linked("app-attest"), await linked("open")];
    expect([attested, open]).toEqual([9, 9]);
    for (const id of ["run-out-1", "run-out-2"]) await raw.prepare("INSERT INTO used_challenges (id, expires_at) VALUES (?, ?)").bind(id, MONDAY_MS - 1).run();
    const perMark = ((await linked("app-attest")) - attested) / 2;
    expect(perMark).toBe(1);
    // Each link's mark is cleared once, by a later link: the day's links at their cap, all through a gate (docs/connector.md).
    expect((LINKS_PER_DAY * (attested + perMark)) / 100_000).toBeCloseTo(0.03, 6);
  });
});

describe("D1 rows written by the holder of a code", () => {
  it("the pairing code (POST /authorize) and the authorization code (POST /token) write 4 rows each", async () => {
    const link = await linkDevice(server);
    const pairing = pkce();
    const { session } = await openConsent(server, authorizeQuery(pairing));
    const signedIn = await rowsWritten(nothing, () => submitCode(server, session as string, link.code));
    expect(signedIn.rows).toBe(4);
    const code = redirectParams(signedIn.response).code as string;
    const exchanged = await rowsWritten(nothing, () =>
      tokenCall(server, { grant_type: "authorization_code", code, client_id: pairing.clientId, redirect_uri: pairing.redirectUri, code_verifier: pairing.verifier }),
    );
    expect([exchanged.response.status, exchanged.rows]).toEqual([200, 4]);
  });
});

describe("guessing a pairing code", () => {
  it("with the free plan's whole day of requests against the most codes that can be open (one per link), the chance is below one in a million", () => {
    expect((100_000 * 3_000) / 32 ** 10).toBeLessThan(1e-6);
  });

  it("has no counter to count on: 500 wrong codes from one address and one sign-in all answer, reading and writing nothing (the re-review's K)", async () => {
    const { session } = await openConsent(server, authorizeQuery(pkce()));
    const before = { ...meter.totals };
    for (let i = 0; i < 500; i++) {
      const guess = Array.from({ length: 10 }, (_, k) => "0123456789ABCDEFGHJKMNPQRSTVWXYZ"[(i * 7 + k * 13) % 32]).join("");
      expect((await submitCode(server, session as string, guess)).body).toContain("Der Code stimmt nicht");
    }
    expect(meter.totals).toEqual(before);
  }, 120_000);

  it("a valid code of a full link says so; telling that from a wrong code needs the code first", async () => {
    const link = await linkDevice(server);
    for (let i = 0; i < 3; i++) await connect(server, i === 0 ? link.code : await newCode(server, link));
    const code = await newCode(server, link);
    const { session } = await openConsent(server, authorizeQuery(pkce()));
    expect((await submitCode(server, session as string, code)).body).toContain("Es sind schon drei Verbindungen eingetragen");
    expect((await appCall(server, link, "GET", "/v1/link")).status).toBe(200);
  });
});
