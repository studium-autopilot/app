/**
 * D1 rows written by the holder of a credential (security re-review 17.11.2026, finding 1). One `POST /v1/link`, which anyone may
 * send, gives a credential. With it `POST /v1/link/code` wrote 5 rows a call without any limit (20,000 calls used up D1 Free's
 * 100,000 rows a day), a refresh 1 row a call without limit, and every repeated acknowledgement a row. Now a code needs 30 s since
 * the last and a link gets at most 20 a Berlin day, both checked by the statement that writes it; a grant refreshes at most 100
 * times a Berlin day; an acknowledgement writes only once. Every authenticated route is listed with the rows it writes, and what
 * one credential can write in D1's day is computed from them (docs/connector.md › Limits); `concurrentLimits.test.ts` shows the
 * limits hold for requests at once.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { HttpResponse } from "@studium-autopilot/connector";
import { DECKS_HEADER, PLAN_HEADER } from "@studium-autopilot/connector/client";
import { packBytes } from "../../../packages/connector/src/text/testing";
import { d1Store, type D1Database } from "./d1Store";
import type { R2BucketLike } from "./r2Text";
import { metered, toolText } from "./testingAttacks";
import {
  appCall,
  authorizeQuery,
  base64url,
  CLAUDE,
  CODE_EVERY_MS,
  connect,
  form,
  json,
  linkDevice,
  newCode,
  openConsent,
  pkce,
  redirectParams,
  request,
  submitCode,
  testDatabase,
  testServer,
  tokenCall,
  upload,
  type TestLink,
  type TestServer,
} from "./testing";
import { planShown, planStudent, tick, writePlan } from "./testingPlan";

const DAILY_WRITES = 100_000;
const DAY_MS = 86_400_000;

let raw: D1Database;
let texts: R2BucketLike;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db: raw, texts, dispose } = await testDatabase()));
afterAll(() => dispose());

let meter: ReturnType<typeof metered>;
let server: TestServer;
beforeEach(() => {
  meter = metered(raw);
  server = testServer(raw, undefined, { store: d1Store(meter.db, texts) });
});

/** Rows written while `send` runs. */
async function rowsWritten(send: () => Promise<HttpResponse>): Promise<{ rows: number; response: HttpResponse }> {
  const before = meter.totals.written;
  const response = await send();
  return { rows: meter.totals.written - before, response };
}

const askCode = (link: TestLink) => appCall(server, link, "POST", "/v1/link/code", { body: JSON.stringify({ key: base64url(link.key) }) });
const grantOf = async (link: TestLink) => (json(await appCall(server, link, "GET", "/v1/link")).connections as { id: string }[])[0]?.id as string;

describe("POST /v1/link/code", () => {
  it("writes 5 rows; another within 30 s is refused and writes nothing (the re-review's 300 calls in a row)", async () => {
    const link = await linkDevice(server);
    const before = meter.totals.written;
    const statuses: number[] = [];
    for (let i = 0; i < 300; i++) statuses.push((await askCode(link)).status);
    expect(statuses.every((status) => status === 429)).toBe(true);
    expect(meter.totals.written - before).toBe(0);
    const refused = await askCode(link);
    expect(json(refused)).toEqual({ error: "rate_limited", retry_after: 30 });
    expect(refused.headers["retry-after"]).toBe("30");
    server.advance(CODE_EVERY_MS);
    const made = await rowsWritten(() => askCode(link));
    expect([made.response.status, made.rows]).toEqual([200, 5]);
  }, 180_000);

  it("gives a link at most 20 codes a Berlin day, the first one included; the next day again", async () => {
    const link = await linkDevice(server);
    let made = 1;
    for (let tries = 0; tries < 30; tries++) {
      server.advance(CODE_EVERY_MS);
      const answer = await rowsWritten(() => askCode(link));
      if (answer.response.status !== 200) {
        expect([answer.response.status, json(answer.response).error, answer.rows]).toEqual([429, "rate_limited", 0]);
        break;
      }
      made++;
    }
    expect(made).toBe(20);
    server.advance(DAY_MS);
    expect((await askCode(link)).status).toBe(200);
  });

  it("50 requests at once get one code and write 5 rows: the limit is checked by the statement that writes", async () => {
    const link = await linkDevice(server);
    server.advance(CODE_EVERY_MS);
    const before = meter.totals.written;
    const answers = await Promise.all(Array.from({ length: 50 }, () => askCode(link)));
    expect(answers.filter((answer) => answer.status === 200)).toHaveLength(1);
    expect(answers.filter((answer) => answer.status === 429)).toHaveLength(49);
    expect(meter.totals.written - before).toBe(5);
    expect(await raw.prepare("SELECT COUNT(*) AS n FROM pending WHERE link_id = ?").bind(link.id).first()).toEqual({ n: 1 });
  });
});

describe("POST /token, a refresh", () => {
  it("writes 1 row; a grant refreshes at most 100 times a Berlin day, then 429 without a write; the next day the same token works", async () => {
    const link = await linkDevice(server);
    let { refresh_token } = await connect(server, link.code);
    const before = meter.totals.written;
    for (let i = 0; i < 100; i++) {
      const response = await tokenCall(server, { grant_type: "refresh_token", refresh_token, client_id: CLAUDE });
      expect(response.status).toBe(200);
      refresh_token = json(response).refresh_token as string;
    }
    expect(meter.totals.written - before).toBe(100);
    const refused = await rowsWritten(() => tokenCall(server, { grant_type: "refresh_token", refresh_token, client_id: CLAUDE }));
    expect([refused.response.status, json(refused.response).error, refused.rows]).toEqual([429, "temporarily_unavailable", 0]);
    expect(refused.response.headers["retry-after"]).toBe("3600");
    server.advance(DAY_MS);
    expect((await tokenCall(server, { grant_type: "refresh_token", refresh_token, client_id: CLAUDE })).status).toBe(200);
  });
});

describe("POST /v1/link/grant/:id/acknowledge", () => {
  it("the first writes 1 row; a repeat answers 204 and writes nothing", async () => {
    const link = await linkDevice(server);
    await connect(server, link.code);
    const grant = await grantOf(link);
    const ack = () => appCall(server, link, "POST", `/v1/link/grant/${grant}/acknowledge`);
    expect((await rowsWritten(ack)).rows).toBe(1);
    const first = await raw.prepare("SELECT acknowledged_at FROM grants WHERE id = ?").bind(grant).first();
    server.advance(1_000);
    const before = meter.totals.written;
    for (let i = 0; i < 100; i++) expect((await ack()).status).toBe(204);
    expect(meter.totals.written - before).toBe(0);
    expect(await raw.prepare("SELECT acknowledged_at FROM grants WHERE id = ?").bind(grant).first()).toEqual(first);
  });
});

describe("a valid code of one's own link", () => {
  it("POST /authorize writes 4 rows, and its token exchange 4", async () => {
    const link = await linkDevice(server);
    const pairing = pkce();
    const { session } = await openConsent(server, authorizeQuery(pairing));
    const signedIn = await rowsWritten(() => submitCode(server, session as string, link.code));
    expect([signedIn.response.status, signedIn.rows]).toEqual([302, 4]);
    const code = redirectParams(signedIn.response).code as string;
    const exchanged = await rowsWritten(() =>
      tokenCall(server, { grant_type: "authorization_code", code, client_id: pairing.clientId, redirect_uri: pairing.redirectUri, code_verifier: pairing.verifier }),
    );
    expect([exchanged.response.status, exchanged.rows]).toEqual([200, 4]);
  });
});

/** Each authenticated route with the rows one call writes, measured on a link with an acknowledged grant and an open code. */
async function routeRows() {
  const link = await linkDevice(server);
  expect((await upload(server, link)).status).toBe(200);
  const tokens = await connect(server, link.code);
  const grant = tokens.access_token.split(".")[0] as string;
  const rows: Record<string, number> = {};
  const measure = async (name: string, send: () => Promise<HttpResponse>, status: number) => {
    const { rows: written, response } = await rowsWritten(send);
    expect(response.status, name).toBe(status);
    rows[name] = written;
  };
  await measure("GET /v1/link", () => appCall(server, link, "GET", "/v1/link"), 200);
  await measure("acknowledge, the first", () => appCall(server, link, "POST", `/v1/link/grant/${grant}/acknowledge`), 204);
  await measure("acknowledge, again", () => appCall(server, link, "POST", `/v1/link/grant/${grant}/acknowledge`), 204);
  server.advance(61_000);
  await measure("PUT /v1/snapshot", () => upload(server, link), 200);
  server.advance(61_000);
  await measure("POST /v1/snapshot/checked", () => appCall(server, link, "POST", "/v1/snapshot/checked"), 200);
  await measure("POST /v1/snapshot/checked, within a minute", () => appCall(server, link, "POST", "/v1/snapshot/checked"), 200);
  server.advance(CODE_EVERY_MS);
  await askCode(link);
  server.advance(CODE_EVERY_MS);
  await measure("POST /v1/link/code, replacing an open one", () => askCode(link), 200);
  await measure("POST /mcp, a tool call", () => toolText(server, tokens.access_token, "overview").then((one) => ({ status: one.status, headers: {}, body: "" })), 200);
  await measure("POST /token, a refresh", () => tokenCall(server, { grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: CLAUDE }), 200);
  // The text pack: its row's columns only; the object is R2's.
  const pack = await packBytes(undefined, link.id, link.key);
  await measure("PUT /v1/text", () => appCall(server, link, "PUT", "/v1/text", { passed: pack }), 200);
  await measure("PUT /v1/text, within 10 minutes", () => appCall(server, link, "PUT", "/v1/text", { passed: pack }), 429);
  await measure("POST /mcp, search_documents", () => toolText(server, tokens.access_token, "search_documents", { query: "lagrange" }).then((one) => ({ status: one.isError ? 400 : one.status, headers: {}, body: one.text })), 200);
  await measure("DELETE /v1/text", () => appCall(server, link, "DELETE", "/v1/text"), 204);
  await measure("DELETE /v1/text, none stored", () => appCall(server, link, "DELETE", "/v1/text"), 204);
  const second = await connect(server, await newCode(server, link));
  const secondGrant = second.access_token.split(".")[0] as string;
  await appCall(server, link, "POST", `/v1/link/grant/${secondGrant}/acknowledge`);
  await measure("POST /revoke, an acknowledged grant's token", () =>
    server.connector.fetch(request({ method: "POST", path: "/revoke", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form({ token: second.refresh_token }) })), 200);
  const sendDeck = (cards: string, replace = false) =>
    toolText(server, tokens.access_token, "send_flashcards", { title: "Testvokabeln", cards, replace }).then((one) => ({ status: one.isError ? 400 : one.status, headers: {}, body: one.text }));
  await measure("send_flashcards, a new deck", () => sendDeck("Haus :: house"), 200);
  await measure("send_flashcards, the same notes again", () => sendDeck("Haus :: house"), 200);
  await measure("send_flashcards, replacing its own", () => sendDeck("Baum :: tree", true), 200);
  const deck = (json(await appCall(server, link, "GET", "/v1/link")).decks as { id: string }[])[0]?.id as string;
  await measure("GET /v1/deck/:id", () => appCall(server, link, "GET", `/v1/deck/${deck}`), 200);
  await measure("DELETE /v1/deck/:id", () => appCall(server, link, "DELETE", `/v1/deck/${deck}`), 204);
  await measure("DELETE /v1/link/grant/:id", () => appCall(server, link, "DELETE", `/v1/link/grant/${grant}`), 204);
  const third = await connect(server, await newCode(server, link));
  await toolText(server, third.access_token, "send_flashcards", { title: "Testvokabeln", cards: "Haus :: house" });
  await measure("DELETE /v1/link/grant/:id, with a deck", () => appCall(server, link, "DELETE", `/v1/link/grant/${third.access_token.split(".")[0] as string}`), 204);
  await connect(server, await newCode(server, link));
  server.advance(CODE_EVERY_MS);
  await askCode(link);
  await measure("DELETE /v1/link, with a grant and an open code", () => appCall(server, link, "DELETE", "/v1/link"), 204);
  const other = await linkDevice(server);
  const otherTokens = await connect(server, other.code);
  server.advance(CODE_EVERY_MS);
  await appCall(server, other, "POST", "/v1/link/code", { body: JSON.stringify({ key: base64url(other.key) }) });
  await toolText(server, otherTokens.access_token, "send_flashcards", { title: "Testvokabeln", cards: "Haus :: house" });
  await measure("DELETE /v1/link, with a grant, an open code and a deck", () => appCall(server, other, "DELETE", "/v1/link"), 204);
  // A link made without the announcement (1.0.0), whose app announces later (after the K14 notice): the first call writes once.
  const later = await linkDevice(server, false);
  const announcing = { headers: { [DECKS_HEADER]: "1" } };
  await measure("GET /v1/link, announcing decks the first time", () => appCall(server, later, "GET", "/v1/link", announcing), 200);
  await measure("GET /v1/link, announcing decks again", () => appCall(server, later, "GET", "/v1/link", announcing), 200);
  // The same link's app at consent 3, after the U4 notice: it announces the plan once.
  const plan = { headers: { [DECKS_HEADER]: "1", [PLAN_HEADER]: "1" } };
  await measure("GET /v1/link, announcing the plan the first time", () => appCall(server, later, "GET", "/v1/link", plan), 200);
  await measure("GET /v1/link, announcing the plan again", () => appCall(server, later, "GET", "/v1/link", plan), 200);
  // A build without either installed over that one (TestFlight's newest, 24.11.2026): its first call writes both off, once.
  await measure("GET /v1/link, from a build without decks and plan", () => appCall(server, later, "GET", "/v1/link"), 200);
  await measure("GET /v1/link, from that build again", () => appCall(server, later, "GET", "/v1/link"), 200);
  // Lernplan changes, on a link made at consent 3 with its chapter rows uploaded.
  const planned = await planStudent(server);
  const writeChange = (i: number) => () => writePlan(server, planned, tick(i)).then((one) => ({ status: one.error ? 400 : 200, headers: {}, body: one.text }));
  await measure("update_study_plan, a new change", writeChange(0), 200);
  await measure("update_study_plan, the same change again", writeChange(0), 200);
  const [change] = (await planShown(server, planned.link)) ?? [];
  await measure("GET /v1/plan/:id", () => appCall(server, planned.link, "GET", `/v1/plan/${change?.id}`), 200);
  await measure("DELETE /v1/plan/:id", () => appCall(server, planned.link, "DELETE", `/v1/plan/${change?.id}`), 204);
  for (let i = 1; i < 6; i++) await writePlan(server, planned, tick(i));
  await measure("update_study_plan, refused: five waiting", writeChange(6), 400);
  await measure("DELETE /v1/link/grant/:id, with five plan changes", () => appCall(server, planned.link, "DELETE", `/v1/link/grant/${planned.grant}`), 204);
  return rows;
}

describe("every authenticated route", () => {
  it("writes the rows listed here, and one credential's whole day stays far below D1 Free's 100,000", async () => {
    const rows = await routeRows();
    expect(rows).toEqual({
      "GET /v1/link": 0,
      "acknowledge, the first": 1,
      "acknowledge, again": 0,
      "PUT /v1/snapshot": 1,
      "POST /v1/snapshot/checked": 1,
      "POST /v1/snapshot/checked, within a minute": 0,
      "POST /v1/link/code, replacing an open one": 5,
      "POST /mcp, a tool call": 0,
      "POST /token, a refresh": 1,
      "PUT /v1/text": 1,
      "PUT /v1/text, within 10 minutes": 0,
      "POST /mcp, search_documents": 1,
      "DELETE /v1/text": 1,
      "DELETE /v1/text, none stored": 0,
      "POST /revoke, an acknowledged grant's token": 1,
      "send_flashcards, a new deck": 4,
      "send_flashcards, the same notes again": 0,
      "send_flashcards, replacing its own": 2,
      "GET /v1/deck/:id": 0,
      "DELETE /v1/deck/:id": 1,
      "DELETE /v1/link/grant/:id": 1,
      "DELETE /v1/link/grant/:id, with a deck": 2,
      "DELETE /v1/link, with a grant and an open code": 4,
      "DELETE /v1/link, with a grant, an open code and a deck": 5,
      "GET /v1/link, announcing decks the first time": 1,
      "GET /v1/link, announcing decks again": 0,
      "GET /v1/link, announcing the plan the first time": 1,
      "GET /v1/link, announcing the plan again": 0,
      "GET /v1/link, from a build without decks and plan": 2,
      "GET /v1/link, from that build again": 0,
      "update_study_plan, a new change": 4,
      "update_study_plan, the same change again": 0,
      "GET /v1/plan/:id": 0,
      "DELETE /v1/plan/:id": 1,
      "update_study_plan, refused: five waiting": 0,
      "DELETE /v1/link/grant/:id, with five plan changes": 6,
    });
    // D1's day at every limit. It runs 00:00 to 00:00 UTC, so it holds parts of two Berlin days, and each Berlin day's limits
    // count twice: 2 × 20 codes, each signed in (4 rows) and exchanged (4, both measured above), its grant acknowledged and ended
    // again; in each Berlin day every grant (3 kept, 20 new) refreshed 100 times; 2 × 50 uploads. A heartbeat every minute (its
    // limit is the minute, not the day); 2 × 20 decks sent, each a new one (the most a send writes) and each deleted once, taken
    // by the app or with its grant or link (1 row whichever way); the link's one announcement of decks (an old link's, after the
    // notice; a new link announces as it is made, in its insert); the link deleted at the end, its deck counted among those.
    // 2 × 50 Lernplan changes, each a new one (4 rows, the most a write writes) and each deleted once, applied by the app, with
    // its grant or link, or by the janitor (1 row whichever way); the link's one announcement of the plan. 2 × 6 text packs,
    // each taken and deleted again (a delete with none stored writes nothing). 2 × 200 text calls, whose R2 reads an isolate
    // takes five calls' worth at a time (the first measured above; everyone's together: at most 12,000 rows a day, readBudget.ts).
    // Miniflare counts an inserted row with its index rows, a deleted or updated one as 1.
    const ending = rows["acknowledge, the first"]! + rows["POST /revoke, an acknowledged grant's token"]!;
    const day =
      2 * 20 * (rows["POST /v1/link/code, replacing an open one"]! + 4 + 4 + ending) +
      2 * (3 + 20) * 100 * rows["POST /token, a refresh"]! +
      2 * 50 * rows["PUT /v1/snapshot"]! +
      1_440 * rows["POST /v1/snapshot/checked"]! +
      2 * 20 * (rows["send_flashcards, a new deck"]! + rows["DELETE /v1/deck/:id"]!) +
      rows["GET /v1/link, announcing decks the first time"]! +
      2 * 50 * (rows["update_study_plan, a new change"]! + rows["DELETE /v1/plan/:id"]!) +
      rows["GET /v1/link, announcing the plan the first time"]! +
      2 * 6 * (rows["PUT /v1/text"]! + rows["DELETE /v1/text"]!) +
      ((2 * 200) / 5) * rows["POST /mcp, search_documents"]! +
      rows["DELETE /v1/link, with a grant and an open code"]!;
    console.log(`one credential at every limit: ${day} rows a UTC day, ${((100 * day) / DAILY_WRITES).toFixed(1)} % of D1 Free's ${DAILY_WRITES}`);
    expect(day).toBe(7_550);
  });
});
