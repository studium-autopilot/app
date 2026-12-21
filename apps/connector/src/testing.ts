/**
 * Test support, imported only by tests: the connector on a real D1 (Miniflare's, in memory: no `.wrangler` folder), the real
 * pages, a clock the test moves, client metadata documents served from a map, and the app's and an AI client's side of linking
 * and pairing, so each test reads as the flow it checks.
 */
import { createHash, randomBytes } from "node:crypto";
import { constants, gunzipSync, inflateRawSync } from "node:zlib";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { appAttester, createConnector, sealSnapshot, webPlatform, type AppAttestConfig, type Connector, type HttpRequest, type HttpResponse, type MetadataFetch, type WebGlobals } from "@studium-autopilot/connector";
import { demoAgentSnapshot, type DemoCentralFiles } from "@studium-autopilot/connector/demo";
import { DECKS_HEADER } from "@studium-autopilot/connector/client";
import { berlinToUtc, type AgentSnapshot } from "@studium-autopilot/core";
import angebote from "@studium-autopilot/demo/data/central-v1/angebote.json?raw";
import semester from "@studium-autopilot/demo/data/central-v1/semester.json?raw";
import termine from "@studium-autopilot/demo/data/central-v1/termine.json?raw";
import veranstaltungen from "@studium-autopilot/demo/data/central-v1/veranstaltungen.json?raw";
import connectorMigration from "../migrations/0001_connector.sql?raw";
import alertMailMigration from "../migrations/0002_alert_mail.sql?raw";
import inboxMigration from "../migrations/0003_inbox.sql?raw";
import planInboxMigration from "../migrations/0004_plan_inbox.sql?raw";
import textMigration from "../migrations/0005_text.sql?raw";
import readsMigration from "../migrations/0006_r2_reads.sql?raw";
import statusMigration from "../migrations/0007_attest_status.sql?raw";
import openLinksMigration from "../migrations/0008_open_links.sql?raw";
import usedChallengesMigration from "../migrations/0009_used_challenges.sql?raw";
import linkMaxGrantsMigration from "../migrations/0010_link_max_grants.sql?raw";
import approvalsMigration from "../migrations/0011_approvals.sql?raw";
import filesMigration from "../migrations/0012_files.sql?raw";
import { d1Store, type D1Database } from "./d1Store";
import type { R2BucketLike } from "./r2Text";
import { renderPage } from "./pages";
import { bridgedD1, D1_EXECUTOR } from "./testingD1";

export const platform = webPlatform(globalThis as unknown as WebGlobals);
export const PEPPER = new Uint8Array(32).fill(7);
/** The connector's invite, sent to create a link. */
export const INVITE = "dGVzdC1pbnZpdGUtbm90LWEtc2VjcmV0LTAwMDAwMDA";
export const ORIGIN = "https://connector.example";
export const CLAUDE = "https://claude.ai/oauth/mcp-oauth-client-metadata";
export const CLAUDE_CALLBACK = "https://claude.ai/api/mcp/auth_callback";
/** Monday 16 November 2026, 14:02 in Berlin. */
export const MONDAY_MS = berlinToUtc("2026-11-16", 14 * 60 + 2);
export const DEMO_CENTRAL: DemoCentralFiles = {
  "termine.json": JSON.parse(termine),
  "veranstaltungen.json": JSON.parse(veranstaltungen),
  "semester.json": JSON.parse(semester),
  "angebote.json": JSON.parse(angebote),
};

/** D1 with every migration, and an R2 bucket for the text packs, which a test passes to `d1Store` when it wants text. */
export async function testDatabase(): Promise<{ db: D1Database; texts: R2BucketLike; dispose(): Promise<void> }> {
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: D1_EXECUTOR, d1Databases: ["DB"], r2Buckets: ["TEXT"], compatibilityDate: "2026-10-15" }));
  const db = bridgedD1(mf);
  const texts = (await mf.getR2Bucket("TEXT")) as unknown as R2BucketLike;
  // Every migration in order, as `wrangler d1 migrations apply` runs them.
  const migrations = [connectorMigration, alertMailMigration, inboxMigration, planInboxMigration, textMigration, readsMigration, statusMigration, openLinksMigration, usedChallengesMigration, linkMaxGrantsMigration, approvalsMigration, filesMigration].join(";\n");
  const statements = migrations.replace(/--.*$/gm, "").split(";").map((sql) => sql.trim()).filter(Boolean);
  for (const sql of statements) await db.prepare(sql).run();
  return { db, texts, dispose: () => mf.dispose() };
}

/**
 * The tables as a copy of D1 reads: the rows as JSON, plus every value that is base64 or base64url decoded, and inflated wherever
 * gzip starts in it. So a plaintext stored merely encoded or compressed (a blob written unsealed) is found too, not only one
 * written as text, also behind a header such as a sealed blob's version byte and IV.
 */
export async function dumpOf(db: D1Database, tables: readonly string[]): Promise<string> {
  const forms: string[] = [];
  for (const table of tables) {
    const rows = (await db.prepare(`SELECT * FROM ${table}`).all<Record<string, unknown>>()).results;
    forms.push(JSON.stringify(rows));
    for (const value of rows.flatMap((row) => Object.values(row))) {
      if (typeof value !== "string" || !/^[A-Za-z0-9+/_-]{16,}={0,2}$/.test(value)) continue;
      const bytes = Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64");
      forms.push(bytes.toString("latin1"));
      forms.push(...inflatedIn(bytes));
    }
  }
  return forms.join("\n");
}

/**
 * What inflates from each place in `bytes` where a gzip member starts (1f 8b 08): the whole value as gzip, and from each such
 * place the deflate stream after its 10-byte header (every gzip here has no optional fields), whatever follows it (a tag) and
 * even cut short.
 */
export function inflatedIn(bytes: Buffer): string[] {
  const found: string[] = [];
  try {
    found.push(gunzipSync(bytes).toString("utf8"));
  } catch {
    // Not gzip as a whole: look inside.
  }
  for (let at = bytes.indexOf(0x1f); at !== -1; at = bytes.indexOf(0x1f, at + 1)) {
    if (bytes[at + 1] !== 0x8b || bytes[at + 2] !== 0x08 || bytes[at + 3] !== 0) continue;
    try {
      found.push(inflateRawSync(bytes.subarray(at + 10), { finishFlush: constants.Z_SYNC_FLUSH }).toString("utf8"));
    } catch {
      // Three bytes that only look like a gzip start.
    }
  }
  return found;
}

export interface TestServer {
  connector: Connector;
  db: D1Database;
  /** Moves the clock. */
  advance(ms: number): void;
  now(): number;
  /** Metadata documents by client id; a missing one fails as a network error. Each fetch is recorded. */
  documents: Map<string, MetadataFetch>;
  fetched: string[];
}

/**
 * The connector on `db` with the test's clock and documents; `deps` replaces any of its dependencies. `appAttest`: App Attest on
 * for that config, as the Worker's registry switches it on (`attesters.ts`).
 */
export function testServer(db: D1Database, start = MONDAY_MS, options: Partial<Parameters<typeof createConnector>[0]> & { appAttest?: AppAttestConfig } = {}): TestServer {
  const { appAttest, ...deps } = options;
  let now = start;
  const clock = { now: () => now };
  const documents = new Map<string, MetadataFetch>([[CLAUDE, claudeDocument()]]);
  const fetched: string[] = [];
  const connector = createConnector({
    store: d1Store(db),
    platform,
    clock,
    pepper: PEPPER,
    invite: INVITE,
    metadata: { get: async (url) => (fetched.push(url), documents.get(url) ?? { kind: "failed", reason: "network" }) },
    renderPage,
    central: { load: async () => ({ kind: "unavailable" }) },
    mensa: { plan: async () => ({ kind: "unavailable" }) },
    version: "test",
    approveInApp: true,
    ...(appAttest ? { attesters: [appAttester(platform, appAttest)] } : {}),
    ...deps,
  });
  return { connector, db, advance: (ms) => void (now += ms), now: () => now, documents, fetched };
}

export function claudeDocument(redirects = [CLAUDE_CALLBACK]): MetadataFetch {
  return { kind: "ok", status: 200, body: JSON.stringify({ client_id: CLAUDE, client_name: "Claude", redirect_uris: redirects, token_endpoint_auth_method: "none" }) };
}

export function request(init: { method?: string; path: string; headers?: Record<string, string>; body?: string; bytes?: Uint8Array; passed?: Uint8Array<ArrayBufferLike>; address?: string }): HttpRequest {
  const headers = new Map(Object.entries(init.headers ?? {}).map(([key, value]) => [key.toLowerCase(), value]));
  return {
    method: init.method ?? "GET",
    url: `${ORIGIN}${init.path}`,
    header: (name) => headers.get(name.toLowerCase()) ?? null,
    body: init.body ?? "",
    ...(init.bytes ? { bytes: init.bytes } : {}),
    // As the Worker hands on the text pack's body: unread, with the length it declared (`app.ts`).
    ...(init.passed ? { passed: { length: init.passed.length, stream: init.passed } } : {}),
    address: init.address ?? "192.0.2.1",
  };
}

export const form = (values: Record<string, string>) => Object.entries(values).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
export const query = (values: Record<string, string>) => `?${form(values)}`;
/** The body as text, joined when it was written in parts (an answer that carries a file). */
export const bodyText = (response: HttpResponse): string =>
  response.parts ? response.parts.map((part) => (typeof part === "string" ? part : Buffer.from(part).toString("latin1"))).join("") : response.body;
export const json = (response: HttpResponse) => JSON.parse(bodyText(response)) as Record<string, unknown>;
export const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");

/** The app's side: a link with its key K and credential, and the first pairing code. */
export interface TestLink {
  id: string;
  key: Uint8Array;
  credential: string;
  code: string;
  /** The announcement headers its app sends on every call (`DECKS_HEADER`, `PLAN_HEADER`), as it made the link. */
  app: Record<string, string>;
}

/** A new link, made as an app that shows sent decks makes it (`DECKS_HEADER`), or as 1.0.0 (`decks` false). */
export async function linkDevice(server: TestServer, decks = true): Promise<TestLink> {
  const key = new Uint8Array(randomBytes(32));
  const secret = randomBytes(32).toString("base64url");
  const headers = { "content-type": "application/json", ...(decks ? { [DECKS_HEADER]: "1" } : {}) };
  const response = await server.connector.fetch(request({ method: "POST", path: "/v1/link", headers, body: JSON.stringify({ invite: INVITE, key: base64url(key), upload_secret: secret }) }));
  if (response.status !== 201) throw new Error(`link: ${response.status} ${response.body}`);
  const body = json(response);
  return { id: body.link_id as string, key, credential: `${body.link_id as string}.${secret}`, code: body.code as string, app: decks ? { [DECKS_HEADER]: "1" } : {} };
}

/** A call of `link`'s app, with the announcement it made the link with (the server follows each call's), unless `init` says otherwise. */
export const appCall = (server: TestServer, link: TestLink, method: string, path: string, init: { body?: string; bytes?: Uint8Array; passed?: Uint8Array<ArrayBufferLike>; headers?: Record<string, string> } = {}) =>
  server.connector.fetch(
    request({
      method,
      path,
      ...init,
      headers: {
        authorization: `Bearer ${link.credential}`,
        "content-type": init.bytes || init.passed ? "application/octet-stream" : "application/json",
        ...(init.passed ? { "content-length": `${init.passed.length}` } : {}),
        ...link.app,
        ...init.headers,
      },
    }),
  );

/** How long the app waits between two pairing codes of one link (`POST /v1/link/code`). */
export const CODE_EVERY_MS = 30_000;

/** A fresh pairing code, asked for as the app may: 30 s after the last one (the clock moves on). */
export async function newCode(server: TestServer, link: TestLink): Promise<string> {
  server.advance(CODE_EVERY_MS);
  const response = await appCall(server, link, "POST", "/v1/link/code", { body: JSON.stringify({ key: base64url(link.key) }) });
  if (response.status !== 200) throw new Error(`code: ${response.status}`);
  return json(response).code as string;
}

const demo = new Map<number, Promise<AgentSnapshot>>();
export function demoSnapshot(at = MONDAY_MS): Promise<AgentSnapshot> {
  const built = demo.get(at) ?? demoAgentSnapshot({ now: () => at }, DEMO_CENTRAL);
  demo.set(at, built);
  return built;
}

export async function upload(server: TestServer, link: TestLink, snapshot?: AgentSnapshot): Promise<HttpResponse> {
  const sealed = await sealSnapshot(platform, link.key, link.id, snapshot ?? (await demoSnapshot()));
  return appCall(server, link, "PUT", "/v1/snapshot", { bytes: sealed });
}

/** An AI client's side: PKCE, the authorize request, the consent page and the code, the token exchange. */
export interface Pairing {
  clientId: string;
  redirectUri: string;
  verifier: string;
  challenge: string;
  state: string;
}

export function pkce(clientId = CLAUDE, redirectUri = CLAUDE_CALLBACK): Pairing {
  const verifier = randomBytes(32).toString("base64url");
  return { clientId, redirectUri, verifier, challenge: createHash("sha256").update(verifier).digest("base64url"), state: randomBytes(8).toString("hex") };
}

export function authorizeQuery(pairing: Pairing, extra: Record<string, string> = {}): Record<string, string> {
  return {
    response_type: "code",
    client_id: pairing.clientId,
    redirect_uri: pairing.redirectUri,
    state: pairing.state,
    code_challenge: pairing.challenge,
    code_challenge_method: "S256",
    resource: `${ORIGIN}/mcp`,
    ...extra,
  };
}

/** The browser's cookie for each consent page's session. */
const cookies = new Map<string, string>();

/** GET /authorize: the consent page's session (the form's field; the browser keeps its cookie), or the response when there is none. */
export async function openConsent(server: TestServer, values: Record<string, string>): Promise<{ response: HttpResponse; session: string | null }> {
  const response = await server.connector.fetch(request({ path: `/authorize${query(values)}` }));
  const session = /name="session" value="([^"]+)"/.exec(response.body)?.[1] ?? null;
  const cookie = /^__Host-sa-session=([^;]*)/.exec(response.headers["set-cookie"] ?? "")?.[1];
  if (session !== null && cookie !== undefined) cookies.set(session, cookie);
  return { response, session };
}

/** The cookie the browser that opened `session` holds. */
export const cookieOf = (session: string): string | undefined => cookies.get(session);

/** POST /authorize from the browser that opened `session`, or with another `cookie`. */
export const submitCode = (server: TestServer, session: string, code: string, cookie = cookies.get(session) ?? session) =>
  server.connector.fetch(
    request({ method: "POST", path: "/authorize", headers: { "content-type": "application/x-www-form-urlencoded", cookie: `__Host-sa-session=${cookie}` }, body: form({ session, code }) }),
  );

/** The parameters of a redirect's query. */
export function redirectParams(response: HttpResponse): Record<string, string> {
  const location = response.headers.location ?? "";
  return Object.fromEntries(new URLSearchParams(location.slice(location.indexOf("?") + 1)));
}

export const tokenCall = (server: TestServer, values: Record<string, string>) =>
  server.connector.fetch(request({ method: "POST", path: "/token", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form(values) }));

/** The whole flow for `pairing` with `code`: the token response. */
export async function connect(server: TestServer, code: string, pairing = pkce()): Promise<{ access_token: string; refresh_token: string; pairing: Pairing }> {
  const { session } = await openConsent(server, authorizeQuery(pairing));
  if (session === null) throw new Error("no consent page");
  const redirect = await submitCode(server, session, code);
  const params = redirectParams(redirect);
  if (!params.code) throw new Error(`no code: ${redirect.status} ${redirect.body.slice(0, 200)}`);
  const response = await tokenCall(server, { grant_type: "authorization_code", code: params.code, client_id: pairing.clientId, redirect_uri: pairing.redirectUri, code_verifier: pairing.verifier, resource: `${ORIGIN}/mcp` });
  if (response.status !== 200) throw new Error(`token: ${response.status} ${response.body}`);
  return { ...(json(response) as { access_token: string; refresh_token: string }), pairing };
}

export const mcpCall = (server: TestServer, token: string, body: unknown) =>
  server.connector.fetch(
    request({ method: "POST", path: "/mcp", headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "mcp-protocol-version": "2025-06-18" }, body: JSON.stringify(body) }),
  );

export const toolCall = (server: TestServer, token: string, name: string, args: Record<string, unknown> = {}) =>
  mcpCall(server, token, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });

/** A linked app with an uploaded snapshot and one connection, as the inbox's tests start. */
export interface TestStudent {
  link: TestLink;
  access: string;
  refresh: string;
  grant: string;
}

/** The link and its first connection, acknowledged unless `fresh`. */
export async function connectedStudent(server: TestServer, fresh = false): Promise<TestStudent> {
  const link = await linkDevice(server);
  await upload(server, link);
  const tokens = await connect(server, link.code);
  const grant = tokens.access_token.split(".")[0] as string;
  if (!fresh && (await appCall(server, link, "POST", `/v1/link/grant/${grant}/acknowledge`)).status !== 204) throw new Error("not acknowledged");
  return { link, access: tokens.access_token, refresh: tokens.refresh_token, grant };
}

/** A further connection of the same link, with a new code. */
export async function secondConnection(server: TestServer, one: TestStudent, acknowledge = true): Promise<TestStudent> {
  const tokens = await connect(server, await newCode(server, one.link));
  const grant = tokens.access_token.split(".")[0] as string;
  if (acknowledge) await appCall(server, one.link, "POST", `/v1/link/grant/${grant}/acknowledge`);
  return { ...one, access: tokens.access_token, refresh: tokens.refresh_token, grant };
}

/** `send_flashcards` as `who`: the answer's text, its value, or its error. */
export async function sendDeck(server: TestServer, who: TestStudent, args: Record<string, unknown>) {
  const result = json(await toolCall(server, who.access, "send_flashcards", args)).result as { content: { text: string }[]; structuredContent?: Record<string, unknown>; isError?: boolean };
  const text = result.content[0]?.text ?? "";
  return { text, value: result.structuredContent, error: result.isError ? (JSON.parse(text).error as { code: string; message: string }) : null };
}

/** The decks the app is shown, from `GET /v1/link`. */
export const decksShown = async (server: TestServer, link: TestLink) =>
  json(await appCall(server, link, "GET", "/v1/link")).decks as { id: string; connection: string; sent: number; expires: number }[];
