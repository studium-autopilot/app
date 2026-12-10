/**
 * The production Worker in workerd, the runtime Cloudflare runs, on every `npm test`: wrangler's own bundle with
 * `wrangler.toml`'s bindings (`testingWorkerd.ts`), every outbound request answered here (`testingOutside.ts`). Node isn't
 * workerd: there a string exported from the main module stops the Worker from starting, a request waiting on another request's
 * promise is cancelled as hung, and one cancelled that way can leave a shared fetch hanging for every later request, all of which
 * passed the tests that ran `worker.ts` in Node (23.11.2026: two canteens asked at once gave an HTTP 500, every later fetch hung).
 * So everything here goes over HTTP into workerd as clients send it: the address check the deploy waits on, every tool of
 * `/open/mcp`, two canteens at once and the calls after them, an app that links and uploads, a client that pairs through OAuth
 * with Claude's metadata document and calls every tool of `/mcp` (the app announces decks and the plan, so `send_flashcards`
 * queues a deck and `update_study_plan` a Lernplan change in D1; the app's text pack, streamed into R2, gives `search_documents`
 * and `read_document`), the app's plan routes on that change once it acknowledged the connection, its text pack deleted, and both crons with the `ready` mail. A tool added without a call here fails the test. The data is the
 * demo's invented central data, plans and student. The sync relay is switched on here (`SYNC_RELAY`, off in production until it
 * goes live): every route of it is called, a route without a call fails the test, and a 4 MB file goes through workerd's
 * `FixedLengthStream` into R2 and back (`testingRelaySmoke.ts`); its janitor and sweep run with the daily and hourly crons, and the
 * hourly one asks Cloudflare's GraphQL Analytics API (stubbed) for the shared free limits. `android-key` is on: the third cron
 * fetches Google's status list (stubbed) and nothing else, after which both gates give its challenge. The `open` gate is on at both
 * sites (`SYNC_OPEN`, `LINK_OPEN`): a space and a link through its proof of work, and a join that carries an attestation.
 */
import { randomBytes } from "node:crypto";
import { auth, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { OAuthClientInformationMixed, OAuthClientMetadata, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import type { FetchLike } from "@modelcontextprotocol/sdk/shared/transport.js";
import { sealSnapshot } from "@studium-autopilot/connector";
import { DECKS_HEADER, PLAN_HEADER } from "@studium-autopilot/connector/client";
import { addDays, berlinToday, systemClock, weekday, type IsoDate } from "@studium-autopilot/core";
import { relayRoutes } from "@studium-autopilot/relay/server";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { ARRIVAL_PATH, arrival } from "../scripts/httpsRules";
import { withPlanRows } from "../../../packages/connector/src/plan/testing";
import { packBytes, TEXT_SOURCES } from "../../../packages/connector/src/text/testing";
import { base64url, CLAUDE, CLAUDE_CALLBACK, demoSnapshot, platform } from "./testing";
import { GRAPHQL } from "./analytics";
import { DAILY_CRON, STATUS_CRON } from "./app";
import { ANALYTICS, outside, type Outside } from "./testingOutside";
import { LARGEST_FILE_BYTES, smokeOpen, smokeRelay } from "./testingRelaySmoke";
import { SECRETS, startProduction, type Production } from "./testingWorkerd";

const ORIGIN = "https://mcp.studium-autopilot.de";
/** A call that hangs gets no answer: past this it counts as none. */
const ANSWER_WITHIN_MS = 15_000;
/** A Monday inside the demo central data's semester, so its dates and lessons don't run out as the years pass. */
const CENTRAL_WEEK = "2026-11-16";
/** The next weekday from today: the demo's Studierendenwerk serves weekdays of this week and the next. */
let mealDay: IsoDate = berlinToday(systemClock);
while (weekday(mealDay) > 5) mealDay = addDays(mealDay, 1);

/** Each tool `/open/mcp` serves, its arguments, and the rows it must return. */
const OPEN_CALLS: Record<string, { args: Record<string, unknown>; rows: string }> = {
  dates: { args: { from: CENTRAL_WEEK, days: 180 }, rows: "dates" },
  timetable: { args: { module: "B110", from: CENTRAL_WEEK, days: 7 }, rows: "lessons" },
  mensa: { args: { canteen: "morgenstelle", date: mealDay }, rows: "meals" },
};
/** Each tool `/mcp` serves a linked student, and its arguments. */
const PERSONAL_CALLS: Record<string, Record<string, unknown>> = {
  overview: { days: 3 },
  timetable: {},
  dates: {},
  study_progress: {},
  study_plan: {},
  documents: {},
  todos: {},
  mensa: { canteen: "morgenstelle", date: mealDay },
  // The tools that write: a deck queued in D1's inbox (`migrations/0003_inbox.sql`), a Lernplan change in its plan inbox
  // (`migrations/0004_plan_inbox.sql`).
  send_flashcards: { title: "Vokabeln", cards: "# Kapitel 1\nHaus :: house\n\nDer {{c1::Hund}} bellt." },
  update_study_plan: { module: "S100", understood: "3.2", share: 60 },
  // The text tools, from the pack in R2 (`PUT /v1/text` streams it there).
  search_documents: { query: "lagrange" },
  read_document: { document: "9001", from_page: 2 },
};

let world: Outside;
let worker: Production;
beforeAll(async () => {
  world = outside();
  // The open gate's switches with light work (`openSwitches.ts`): both off in production until set.
  worker = await startProduction(world.handle, { SYNC_RELAY: "on", ANDROID_KEY_APP: `io.github.pdotwalt.studiumautopilot:${"5a".repeat(32)}`, SYNC_OPEN: "12x4", LINK_OPEN: "12x4", ...ANALYTICS });
}, 180_000);
afterAll(() => worker?.dispose());

const entryOf = (line: string): Record<string, unknown> | null => {
  try {
    const parsed: unknown = JSON.parse(line);
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};
/** What must never be in the log: workerd cancelling or failing a request, an alert, a health problem, a mail not sent. */
const alarms = (lines: readonly string[]) =>
  lines.filter((line) => {
    const entry = entryOf(line);
    if (entry === null) return /hung|uncaught|different request context|error/i.test(line);
    return "alert" in entry || "health" in entry || ("alert_mail" in entry && entry.alert_mail !== "sent");
  });

/** How far each list was read: a test fails for what came up while it ran, not for an earlier test's. */
const read = { unknown: 0, logs: 0 };
afterEach(() => {
  const unknown = world.unknown.slice(read.unknown);
  const logs = worker.logs.slice(read.logs);
  Object.assign(read, { unknown: world.unknown.length, logs: worker.logs.length });
  expect(unknown, "outbound requests the stub doesn't know").toEqual([]);
  expect(alarms(logs), "the Worker's and workerd's log").toEqual([]);
});

const http: FetchLike = (url, init) => worker.fetch(String(url), init);

async function connect(url: string, authProvider?: OAuthClientProvider): Promise<Client> {
  const client = new Client({ name: "workerd smoke", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { fetch: http, ...(authProvider ? { authProvider } : {}) }));
  return client;
}

/**
 * A tool's result as the SDK client gives it (its `structuredContent` checked against the tool's `outputSchema`), or the error:
 * the tool's `code` (`none` for a result) and its text, or what the client threw.
 */
async function call(client: Client, name: string, args: Record<string, unknown>): Promise<{ code: string; error?: string; content?: Record<string, unknown> }> {
  try {
    const result = await client.callTool({ name, arguments: args }, undefined, { timeout: ANSWER_WITHIN_MS });
    if (!result.isError) return { code: "none", content: result.structuredContent as Record<string, unknown> };
    const text = (result.content as { text?: string }[])[0]?.text ?? "";
    return { code: /"code":"([a-z_]+)"/.exec(text)?.[1] ?? "unreadable", error: text };
  } catch (error) {
    return { code: "thrown", error: String(error) };
  }
}

/** Status 0: no answer within `ANSWER_WITHIN_MS`. */
type MensaAnswer = { canteen: string; status: number; text: string; meals?: number; error?: { code: string; hint: string } };

/** `mensa` over plain JSON-RPC, so an HTTP 500 or a hang shows as itself. */
async function mensa(canteen: string): Promise<MensaAnswer> {
  let response: Response;
  let text: string;
  try {
    response = await worker.fetch(`${ORIGIN}/open/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "mensa", arguments: { canteen, date: mealDay } } }),
      signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
    });
    text = await response.text();
  } catch {
    return { canteen, status: 0, text: `${canteen}: no answer within ${ANSWER_WITHIN_MS} ms` };
  }
  const answer: MensaAnswer = { canteen, status: response.status, text: `${canteen}: HTTP ${response.status} ${text.slice(0, 300)}` };
  if (response.status !== 200) return answer;
  const result = (JSON.parse(text) as { result: { isError?: boolean; structuredContent?: { meals: unknown[] }; content: { text: string }[] } }).result;
  if (result.isError) return { ...answer, error: (JSON.parse(result.content[0]?.text ?? "{}") as { error: { code: string; hint: string } }).error };
  return { ...answer, meals: result.structuredContent?.meals.length ?? 0 };
}
const BUSY = { status: 200, error: { code: "upstream_unavailable", hint: expect.stringContaining("a few seconds") } };

/** An AI client as the SDK sees one, signing in as Claude does: its metadata document's URL is its client id. */
class Provider implements OAuthClientProvider {
  info: OAuthClientInformationMixed | undefined;
  saved: OAuthTokens | undefined;
  verifier = "";
  authorizationUrl: URL | null = null;
  readonly redirectUrl = CLAUDE_CALLBACK;
  readonly clientMetadataUrl = CLAUDE;
  get clientMetadata(): OAuthClientMetadata {
    return { client_name: "Claude", redirect_uris: [CLAUDE_CALLBACK], token_endpoint_auth_method: "none" };
  }
  clientInformation = () => this.info;
  saveClientInformation = (info: OAuthClientInformationMixed) => void (this.info = info);
  tokens = () => this.saved;
  saveTokens = (tokens: OAuthTokens) => void (this.saved = tokens);
  redirectToAuthorization = (url: URL) => void (this.authorizationUrl = url);
  saveCodeVerifier = (verifier: string) => void (this.verifier = verifier);
  codeVerifier = () => this.verifier;
}

/** The student's browser: the consent page, then the pairing code; where the connector sends it back to the client. */
async function signIn(authorization: URL, code: string): Promise<URL> {
  const page = await worker.fetch(authorization.href);
  const html = await page.text();
  const session = /name="session" value="([^"]+)"/.exec(html)?.[1] ?? "";
  expect(session, `the consent page: HTTP ${page.status} ${html.slice(0, 300)}`).not.toBe("");
  const cookie = (page.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  const answer = await worker.fetch(`${ORIGIN}/authorize`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie },
    body: new URLSearchParams({ session, code }).toString(),
  });
  expect(answer.status, await answer.clone().text()).toBe(302);
  return new URL(answer.headers.get("location") ?? "");
}

describe("the production Worker in workerd", () => {
  it("starts and answers the address check the deploy waits on: its issuer with HSTS, and plain HTTP redirected", async () => {
    const metadata = await worker.fetch(`${ORIGIN}${ARRIVAL_PATH}`);
    const answer = { status: metadata.status, location: null, hsts: metadata.headers.get("strict-transport-security"), body: await metadata.text() };
    expect(arrival(ORIGIN, answer)).toEqual({ kind: "arrived" });
    const plain = await worker.fetch(`http://mcp.studium-autopilot.de${ARRIVAL_PATH}`);
    expect([plain.status, plain.headers.get("location")]).toEqual([301, `${ORIGIN}${ARRIVAL_PATH}`]);
  }, 60_000);

  // First of the gates' requests: Google's list is kept before any isolate asks for it, as the cron keeps it in production.
  it("runs the status list's cron alone, and both gates then give android-key's challenge", async () => {
    expect(worker.crons).toContain(STATUS_CRON);
    // Google's list stored, then a 304 that reads the root file: nothing of the janitor, the relay or the health check.
    expect([await worker.scheduled(STATUS_CRON), await worker.scheduled(STATUS_CRON)]).toEqual(["ok", "ok"]);
    const entries = worker.logs.map(entryOf);
    expect(entries.filter((entry) => entry !== null && ("janitor" in entry || "relay_cron" in entry || "health" in entry || "alert_mail" in entry))).toEqual([]);
    expect(entries.filter((entry) => entry !== null && "attest_status" in entry)).toEqual([{ attest_status: "stored" }, { attest_status: "unchanged", attest_roots: "pinned" }]);
    for (const path of ["/v1/link/challenge", "/v1/sync/challenge"]) {
      const answer = await worker.fetch(`${ORIGIN}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: '{"kind":"android-key"}' });
      expect([path, answer.status]).toEqual([path, 200]);
    }
  }, 60_000);

  it("serves every tool of /open/mcp to an MCP client, all called at once on a cold isolate", async () => {
    const client = await connect(`${ORIGIN}/open/mcp`);
    const listed = (await client.listTools()).tools.map((tool) => tool.name);
    expect([...listed].sort(), "a tool of /open/mcp without a call here, or a call for a tool it no longer serves").toEqual(Object.keys(OPEN_CALLS).sort());
    const results = await Promise.all(listed.map(async (name) => ({ name, ...(await call(client, name, OPEN_CALLS[name]?.args ?? {})) })));
    for (const { name, code, error, content } of results) {
      expect.soft(code, `/open/mcp ${name}: ${error}`).toBe("none");
      const rows = content?.[OPEN_CALLS[name]?.rows ?? ""];
      expect.soft(Array.isArray(rows) ? rows.length : 0, `/open/mcp ${name}: its ${OPEN_CALLS[name]?.rows}`).toBeGreaterThan(0);
    }
    await client.close();
  }, 60_000);

  it("answers two different canteens asked at once, and every canteen asked after them still gets its meals", async () => {
    const together = await Promise.all([mensa("wilhelmstrasse"), mensa("cafeteria-morgenstelle")]);
    // Each gets its meals, or `busy` at once while the other's feed is fetched; never an HTTP 500 or no answer. Soft, so the
    // calls after them run either way and show whether a failure here left the feed hanging for everyone.
    for (const answer of together) {
      if (answer.meals === undefined) expect.soft(answer, answer.text).toMatchObject(BUSY);
      else expect.soft(answer.meals, answer.text).toBeGreaterThan(0);
    }
    expect.soft(together.some((answer) => answer.meals !== undefined), together.map((answer) => answer.text).join("\n")).toBe(true);
    // A canteen not asked yet, so its plan must be fetched, and each one that got no meals.
    const again = together.filter((answer) => answer.meals === undefined).map((answer) => answer.canteen);
    for (const canteen of ["cafeteria-wilhelmstrasse", ...again]) {
      const answer = await mensa(canteen);
      expect.soft(answer.meals ?? 0, answer.text).toBeGreaterThan(0);
    }
  }, 60_000);

  it("links an app, takes its sealed snapshot, pairs Claude through OAuth with the code, serves every tool of /mcp, and the plan routes", async () => {
    const key = new Uint8Array(randomBytes(32));
    const secret = randomBytes(32).toString("base64url");
    const linked = await worker.fetch(`${ORIGIN}/v1/link`, {
      method: "POST",
      // As an app at consent 3 links: it announces decks and the plan, so /mcp offers send_flashcards and update_study_plan too.
      headers: { "content-type": "application/json", [DECKS_HEADER]: "1", [PLAN_HEADER]: "1" },
      body: JSON.stringify({ invite: SECRETS.INVITE, key: base64url(key), upload_secret: secret }),
    });
    expect(linked.status, await linked.clone().text()).toBe(201);
    const link = (await linked.json()) as { link_id: string; code: string; connector_url: string };
    expect(link.connector_url).toBe(`${ORIGIN}/mcp`);
    // The demo student, with the invented study plan and its chapter rows, flashcards and documents only the device builds, so
    // every tool has rows.
    const sealed = await sealSnapshot(platform, key, link.link_id, withPlanRows(await demoSnapshot(systemClock.now())));
    const uploaded = await worker.fetch(`${ORIGIN}/v1/snapshot`, {
      method: "PUT",
      // As the app sends every call: with its announcement, which the server follows on each one.
      headers: { authorization: `Bearer ${link.link_id}.${secret}`, "content-type": "application/octet-stream", [DECKS_HEADER]: "1", [PLAN_HEADER]: "1" },
      body: new Uint8Array(sealed),
    });
    expect(uploaded.status, await uploaded.clone().text()).toBe(200);
    // The text pack, streamed into R2 as it arrives: so /mcp offers the text tools too.
    const pack = await packBytes(TEXT_SOURCES, link.link_id, key);
    const text = await worker.fetch(`${ORIGIN}/v1/text`, {
      method: "PUT",
      headers: { authorization: `Bearer ${link.link_id}.${secret}`, "content-type": "application/octet-stream", [DECKS_HEADER]: "1", [PLAN_HEADER]: "1" },
      body: new Uint8Array(pack),
    });
    expect(text.status, await text.clone().text()).toBe(200);

    const provider = new Provider();
    expect(await auth(provider, { serverUrl: link.connector_url, fetchFn: http })).toBe("REDIRECT");
    const back = await signIn(provider.authorizationUrl as URL, link.code);
    expect(world.requests, "the Worker fetched Claude's metadata document").toContain(CLAUDE);
    expect(back.searchParams.get("iss")).toBe(ORIGIN);
    expect(await auth(provider, { serverUrl: link.connector_url, authorizationCode: back.searchParams.get("code") ?? "", fetchFn: http })).toBe("AUTHORIZED");

    const client = await connect(link.connector_url, provider);
    const listed = (await client.listTools()).tools.map((tool) => tool.name);
    expect([...listed].sort(), "a tool of /mcp without a call here, or a call for a tool it no longer serves").toEqual(Object.keys(PERSONAL_CALLS).sort());
    const results = await Promise.all(listed.map(async (name) => ({ name, ...(await call(client, name, PERSONAL_CALLS[name] ?? {})) })));
    for (const { name, code, error } of results) expect.soft(code, `/mcp ${name}: ${error}`).toBe("none");
    await client.close();

    // The app's side of the change update_study_plan queued: unseen until the app acknowledges the connection, then listed,
    // served and deleted once.
    const app = (method: string, path: string) =>
      worker.fetch(`${ORIGIN}${path}`, { method, headers: { authorization: `Bearer ${link.link_id}.${secret}`, [DECKS_HEADER]: "1", [PLAN_HEADER]: "1" } });
    const planListed = async () => ((await (await app("GET", "/v1/link")).json()) as { plan: { id: string; connection: string }[] }).plan;
    expect(await planListed()).toEqual([]);
    const grant = provider.saved?.access_token.split(".")[0] ?? "";
    expect((await app("POST", `/v1/link/grant/${grant}/acknowledge`)).status).toBe(204);
    const [change] = await planListed();
    expect(change?.connection).toBe(grant);
    const served = await app("GET", `/v1/plan/${change?.id}`);
    expect([served.status, ((await served.json()) as { id: string }).id]).toEqual([200, change?.id]);
    expect([(await app("DELETE", `/v1/plan/${change?.id}`)).status, (await app("DELETE", `/v1/plan/${change?.id}`)).status]).toEqual([204, 404]);
    expect(await planListed()).toEqual([]);
    // The text pack deleted, once and again.
    expect([(await app("DELETE", "/v1/text")).status, (await app("DELETE", "/v1/text")).status]).toEqual([204, 204]);
  }, 60_000);

  it("serves every route of the sync relay, with the largest file it takes streamed into R2 and read back", async () => {
    expect(LARGEST_FILE_BYTES).toBeGreaterThan(3_990_000);
    const smoke = await smokeRelay((input, init) => worker.fetch(input, init), ORIGIN, SECRETS.INVITE);
    expect(smoke.problems).toEqual([]);
    expect(relayRoutes().filter((route) => !smoke.called.includes(route)), "a relay route without a call here").toEqual([]);
  }, 60_000);

  it("takes a space and a link through the open gate's proof of work, and a join that carries an attestation", async () => {
    expect(await smokeOpen((input, init) => worker.fetch(input, init), ORIGIN)).toEqual([]);
  }, 60_000);

  it("runs the daily and hourly crons: the janitor, then the health check, whose ready mail goes out through send_email", async () => {
    const others = worker.crons.filter((cron) => cron !== STATUS_CRON);
    expect(others.length).toBeGreaterThan(0);
    for (const cron of others) expect(await worker.scheduled(cron), cron).toBe("ok");
    const entries = worker.logs.map(entryOf);
    expect(entries.filter((entry) => entry !== null && "janitor" in entry), worker.logs.join("\n")).toHaveLength(others.length);
    expect(entries.filter((entry) => entry !== null && "relay_cron" in entry), worker.logs.join("\n")).toHaveLength(others.length);
    const mailed = entries.filter((entry) => entry?.alert_mail === "sent").flatMap((entry) => entry?.kinds as string[]);
    expect(mailed, worker.logs.join("\n")).toContain("ready");
    // The hourly one asked Cloudflare's analytics, once, and found the account quiet.
    expect(world.requests.filter((url) => url === GRAPHQL)).toHaveLength(others.filter((cron) => cron !== DAILY_CRON).length);
  }, 60_000);
});
