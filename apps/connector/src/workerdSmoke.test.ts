/**
 * Production Worker smoke in Miniflare's workerd with wrangler.toml bindings, offline (unstubbed outbound fails).
 * Covers arrival/HSTS, status cron + android-key challenge, /open/mcp, OAuth + /mcp all tools + plan/text routes,
 * all sync relay routes + 4 MB R2 stream, open gate PoW + attested join, and daily/hourly crons.
 */
import { randomBytes } from "node:crypto";
import { auth, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { OAuthClientInformationMixed, OAuthClientMetadata, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import type { FetchLike } from "@modelcontextprotocol/sdk/shared/transport.js";
import { sealSnapshot } from "@studium-autopilot/connector";
import { DECKS_HEADER, FILES_HEADER, fileRequestsOf, PLAN_HEADER, sealFile, sealPushTarget, type PushTarget } from "@studium-autopilot/connector/client";
import { addDays, berlinToday, systemClock, weekday, type IsoDate } from "@studium-autopilot/core";
import { relayRoutes } from "@studium-autopilot/relay/server";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { ARRIVAL_PATH, arrival } from "../scripts/httpsRules";
import { testFile } from "../../../packages/connector/src/file/testing";
import { withPlanRows } from "../../../packages/connector/src/plan/testing";
import { packBytes, TEXT_SOURCES } from "../../../packages/connector/src/text/testing";
import { DAILY_CRON, STATUS_CRON } from "./app";
import { GRAPHQL } from "./analytics";
import { base64url, CLAUDE, CLAUDE_CALLBACK, demoSnapshot, platform } from "./testing";
import { ANALYTICS, apnsSecrets, FCM_SEND, fcmSecrets, GOOGLE_TOKEN, outside, type Outside } from "./testingOutside";
import { LARGEST_FILE_BYTES, smokeOpen, smokeRelay } from "./testingRelaySmoke";
import { alarms, entryOf, SECRETS, startProduction, type Production } from "./testingWorkerd";

const ORIGIN = "https://mcp.studium-autopilot.de";
const ANSWER_WITHIN_MS = 15_000;
const IPHONE = { kind: "apns", token: "ab".repeat(32), sandbox: false } as const;
const ANDROID = { kind: "fcm", token: `fcm-token-${"x".repeat(40)}` } as const;
const CENTRAL_WEEK = "2026-11-16";
let mealDay: IsoDate = berlinToday(systemClock);
while (weekday(mealDay) > 5) mealDay = addDays(mealDay, 1);

const OPEN_CALLS: Record<string, Record<string, unknown>> = {
  dates: { from: CENTRAL_WEEK, days: 180 },
  timetable: { module: "B110", from: CENTRAL_WEEK, days: 7 },
  mensa: { canteen: "morgenstelle", date: mealDay },
};
const PERSONAL_CALLS: Record<string, Record<string, unknown>> = {
  overview: { days: 3 }, timetable: {}, dates: {}, study_progress: {}, study_plan: {}, documents: {}, todos: {},
  mensa: { canteen: "morgenstelle", date: mealDay },
  send_flashcards: { title: "Vokabeln", cards: "# Kapitel 1\nHaus :: house\n\nDer {{c1::Hund}} bellt." },
  update_study_plan: { module: "S100", understood: "3.2", share: 60 },
  search_documents: { query: "lagrange" },
  read_document: { document: "9001", from_page: 2 },
  get_document: { document: "9001", pages: "1-2" },
};

let world: Outside;
let worker: Production;
beforeAll(async () => {
  const fcm = await fcmSecrets();
  world = outside(fcm.publicKey);
  worker = await startProduction(world.handle, {
    SYNC_RELAY: "on", ANDROID_KEY_APP: `io.github.pdotwalt.studiumautopilot:${"5a".repeat(32)}`, SYNC_OPEN: "12x4", LINK_OPEN: "12x4",
    ...ANALYTICS, ...(await apnsSecrets()), ...fcm.secrets,
  });
}, 180_000);
afterAll(() => worker?.dispose());

const read = { unknown: 0, logs: 0 };
afterEach(() => {
  const unknown = world.unknown.slice(read.unknown);
  const logs = worker.logs.slice(read.logs);
  Object.assign(read, { unknown: world.unknown.length, logs: worker.logs.length });
  expect(unknown, "unexpected outbound requests").toEqual([]);
  expect(alarms(logs), "worker/workerd alarms").toEqual([]);
});

const http: FetchLike = (url, init) => worker.fetch(String(url), init);

async function until<T>(poll: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
  for (const end = Date.now() + 10_000; ; await new Promise((resume) => setTimeout(resume, 100))) {
    const value = await poll();
    if (done(value) || Date.now() > end) return value;
  }
}

async function connect(url: string, authProvider?: OAuthClientProvider): Promise<Client> {
  const client = new Client({ name: "workerd smoke", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { fetch: http, ...(authProvider ? { authProvider } : {}) }));
  return client;
}

class Provider implements OAuthClientProvider {
  info: OAuthClientInformationMixed | undefined;
  saved: OAuthTokens | undefined;
  verifier = "";
  authorizationUrl: URL | null = null;
  readonly redirectUrl = CLAUDE_CALLBACK;
  readonly clientMetadataUrl = CLAUDE;
  get clientMetadata(): OAuthClientMetadata { return { client_name: "Claude", redirect_uris: [CLAUDE_CALLBACK], token_endpoint_auth_method: "none" }; }
  clientInformation = () => this.info;
  saveClientInformation = (info: OAuthClientInformationMixed) => void (this.info = info);
  tokens = () => this.saved;
  saveTokens = (tokens: OAuthTokens) => void (this.saved = tokens);
  redirectToAuthorization = (url: URL) => void (this.authorizationUrl = url);
  saveCodeVerifier = (verifier: string) => void (this.verifier = verifier);
  codeVerifier = () => this.verifier;
}

async function signIn(authorization: URL, code: string): Promise<URL> {
  const page = await worker.fetch(authorization.href);
  const session = /name="session" value="([^"]+)"/.exec(await page.text())?.[1] ?? "";
  expect(session).not.toBe("");
  const cookie = (page.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  const answer = await worker.fetch(`${ORIGIN}/authorize`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie },
    body: new URLSearchParams({ session, code }).toString(),
  });
  expect(answer.status).toBe(302);
  return new URL(answer.headers.get("location") ?? "");
}

describe("production Worker in workerd", () => {
  it("answers arrival with HSTS, redirects HTTP, and runs status cron for android-key", async () => {
    const metadata = await worker.fetch(`${ORIGIN}${ARRIVAL_PATH}`);
    expect(arrival(ORIGIN, { status: metadata.status, location: null, hsts: metadata.headers.get("strict-transport-security"), body: await metadata.text() })).toEqual({ kind: "arrived" });
    const plain = await worker.fetch(`http://mcp.studium-autopilot.de${ARRIVAL_PATH}`);
    expect([plain.status, plain.headers.get("location")]).toEqual([301, `${ORIGIN}${ARRIVAL_PATH}`]);
    expect([await worker.scheduled(STATUS_CRON), await worker.scheduled(STATUS_CRON)]).toEqual(["ok", "ok"]);
    for (const path of ["/v1/link/challenge", "/v1/sync/challenge"]) {
      expect((await worker.fetch(`${ORIGIN}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: '{"kind":"android-key"}' })).status).toBe(200);
    }
  }, 60_000);

  it("serves every tool of /open/mcp", async () => {
    const client = await connect(`${ORIGIN}/open/mcp`);
    const listed = (await client.listTools()).tools.map((t) => t.name);
    expect([...listed].sort()).toEqual(Object.keys(OPEN_CALLS).sort());
    for (const name of listed) {
      const res = await client.callTool({ name, arguments: OPEN_CALLS[name] ?? {} }, undefined, { timeout: ANSWER_WITHIN_MS });
      expect(res.isError, name).not.toBe(true);
    }
    await client.close();
  }, 60_000);

  it("links, uploads snapshot + text pack, pairs via OAuth, serves every /mcp tool, plan and text delete", async () => {
    const key = new Uint8Array(randomBytes(32));
    const secret = randomBytes(32).toString("base64url");
    const headers = { [DECKS_HEADER]: "1", [PLAN_HEADER]: "1" };
    const linked = await worker.fetch(`${ORIGIN}/v1/link`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ invite: SECRETS.INVITE, key: base64url(key), upload_secret: secret }) });
    expect(linked.status).toBe(201);
    const link = (await linked.json()) as { link_id: string; code: string; connector_url: string };
    const authHeaders = { authorization: `Bearer ${link.link_id}.${secret}`, ...headers };
    const sealed = await sealSnapshot(platform, key, link.link_id, withPlanRows(await demoSnapshot(systemClock.now())));
    expect((await worker.fetch(`${ORIGIN}/v1/snapshot`, { method: "PUT", headers: { ...authHeaders, "content-type": "application/octet-stream" }, body: new Uint8Array(sealed) })).status).toBe(200);
    const pack = await packBytes(TEXT_SOURCES, link.link_id, key);
    expect((await worker.fetch(`${ORIGIN}/v1/text`, { method: "PUT", headers: { ...authHeaders, "content-type": "application/octet-stream" }, body: new Uint8Array(pack) })).status).toBe(200);
    const fileHeaders = { ...authHeaders, [FILES_HEADER]: "1" };
    const register = async (target: PushTarget) => {
      const push = base64url(await sealPushTarget(platform, key, link.link_id, target));
      return (await worker.fetch(`${ORIGIN}/v1/files/device`, { method: "PUT", headers: { ...fileHeaders, "content-type": "application/json" }, body: JSON.stringify({ kind: target.kind, push }) })).status;
    };
    expect(await register(IPHONE)).toBe(204);

    const provider = new Provider();
    expect(await auth(provider, { serverUrl: link.connector_url, fetchFn: http })).toBe("REDIRECT");
    const back = await signIn(provider.authorizationUrl as URL, link.code);
    expect(world.requests).toContain(CLAUDE);
    expect(await auth(provider, { serverUrl: link.connector_url, authorizationCode: back.searchParams.get("code") ?? "", fetchFn: http })).toBe("AUTHORIZED");

    const client = await connect(link.connector_url, provider);
    const listed = (await client.listTools()).tools.map((t) => t.name);
    expect([...listed].sort()).toEqual(Object.keys(PERSONAL_CALLS).sort());
    for (const name of listed.filter((n) => n !== "get_document")) {
      const res = await client.callTool({ name, arguments: PERSONAL_CALLS[name] ?? {} }, undefined, { timeout: ANSWER_WITHIN_MS });
      expect(res.isError, name).not.toBe(true);
    }
    await client.close();

    const app = (method: string, path: string, body?: string) => worker.fetch(`${ORIGIN}${path}`, { method, headers: fileHeaders, ...(body === undefined ? {} : { body }) });
    const grant = provider.saved?.access_token.split(".")[0] ?? "";
    expect((await app("POST", `/v1/link/grant/${grant}/acknowledge`)).status).toBe(204);
    const [change] = ((await (await app("GET", "/v1/link")).json()) as { plan: { id: string }[] }).plan;
    expect((await app("GET", `/v1/plan/${change?.id}`)).status).toBe(200);
    expect([(await app("DELETE", `/v1/plan/${change?.id}`)).status, (await app("DELETE", `/v1/plan/${change?.id}`)).status]).toEqual([204, 404]);

    // get_document: wakes the iPhone via APNs and waits on workerd timers while the app streams a 1 MB sealed file into R2,
    // then exercises an iPhone decline and an Android FCM wake (RS256 assertion + OAuth token exchange + messages:send).
    const files = await connect(link.connector_url, provider);
    const requests = async () => fileRequestsOf(await (await app("GET", "/v1/files")).json()) ?? [];
    const asked = files.callTool({ name: "get_document", arguments: PERSONAL_CALLS.get_document }, undefined, { timeout: 2 * ANSWER_WITHIN_MS });
    const [waiting] = await until(requests, (list) => list.length === 1);
    const { about, file } = testFile(1_000_000);
    const sealedFile = await sealFile(platform, key, link.link_id, waiting?.id ?? "", about, file);
    expect((await worker.fetch(`${ORIGIN}/v1/files/${waiting?.id}`, { method: "PUT", headers: { ...fileHeaders, "content-type": "application/octet-stream" }, body: new Uint8Array(sealedFile) })).status).toBe(200);
    const got = await asked;
    expect(got.isError).toBeFalsy();
    expect(world.pushes).toEqual([
      { url: `https://api.push.apple.com/3/device/${IPHONE.token}`, payload: { aps: expect.objectContaining({ "mutable-content": 1, alert: { body: "claude.ai möchte eine Unterlage, tippen zum Senden" } }), request: waiting?.id, assistant: "claude.ai" } },
    ]);
    const resource = (got.content as { type: string; resource?: { blob?: string } }[]).find((p) => p.type === "resource")?.resource;
    expect(Buffer.from(resource?.blob ?? "", "base64").equals(Buffer.from(file))).toBe(true);
    const declined = async (document: string) => {
      const calling = files.callTool({ name: "get_document", arguments: { document } }, undefined, { timeout: 2 * ANSWER_WITHIN_MS });
      const [other] = await until(requests, (list) => list.length === 1);
      expect((await app("POST", `/v1/files/${other?.id}/unavailable`, '{"reason":"not_downloaded"}')).status).toBe(204);
      expect((await calling).isError).toBe(true);
      return other?.id;
    };
    await declined("9002");
    await worker.database("DB").then((db) => db.prepare("UPDATE links SET file_at = file_at - 3600000 WHERE id = ?").bind(link.link_id).run());
    expect(await register(ANDROID)).toBe(204);
    const android = await declined("9003");
    expect(world.pushes.at(-1)).toEqual({
      url: FCM_SEND,
      payload: { message: { token: ANDROID.token, data: { request: android, assistant: "claude.ai" }, android: { priority: "HIGH", ttl: expect.stringMatching(/^(359\d|3600)s$/) } } },
    });
    expect(world.requests.filter((url) => url === GOOGLE_TOKEN)).toHaveLength(1);
    expect((await app("DELETE", "/v1/files/device")).status).toBe(204);
    await files.close();
    expect((await app("DELETE", "/v1/text")).status).toBe(204);
  }, 60_000);

  it("serves all sync relay routes with 4 MB R2 stream, open gate PoW, and daily/hourly crons", async () => {
    expect(LARGEST_FILE_BYTES).toBeGreaterThan(3_990_000);
    const smoke = await smokeRelay((input, init) => worker.fetch(input, init), ORIGIN, SECRETS.INVITE);
    expect(smoke.problems).toEqual([]);
    expect(relayRoutes().filter((r) => !smoke.called.includes(r))).toEqual([]);
    expect(await smokeOpen((input, init) => worker.fetch(input, init), ORIGIN)).toEqual([]);

    const others = worker.crons.filter((c) => c !== STATUS_CRON);
    for (const cron of others) expect(await worker.scheduled(cron), cron).toBe("ok");
    const entries = worker.logs.map(entryOf);
    expect(entries.filter((e) => e !== null && "janitor" in e)).toHaveLength(others.length);
    expect(entries.filter((e) => e !== null && "relay_cron" in e)).toHaveLength(others.length);
    expect(entries.filter((e) => e?.alert_mail === "sent").flatMap((e) => e?.kinds as string[])).toContain("ready");
    expect(world.requests.filter((u) => u === GRAPHQL)).toHaveLength(others.filter((c) => c !== DAILY_CRON).length);
  }, 60_000);
});
