/**
 * The end-to-end run against a running Worker: `wrangler dev` on 127.0.0.1:8787 (docs/connector.md › Running it locally), or the
 * deployed one with E2E_BASE=https://mcp.studium-autopilot.de (`scripts/deploy-phase3.sh`). Not part of `npm test`. Five steps, chosen with E2E_STEP:
 *   pair        the app links (as 1.0.0 does, without announcing decks) and uploads the demo snapshot sealed with its key; an AI
 *               client registers (DCR) and signs in with the pairing code through the official SDK's OAuth helper, playing the
 *               browser, and reads back the demo student; the
 *               link's id is printed and its credential goes to E2E_STATE as soon as the link exists, the token once it is
 *               paired (for `claude -p`); with E2E_LEDGER, the id is appended to that file too (the deploy script's ledger of the
 *               e2e's links), whether or not the state file could be written (`linkRecords.ts`).
 *   deck        (between pair and revoke) a second client connects to the link `pair` made as 1.0.0 does, without announcing decks:
 *               it isn't offered send_flashcards, and a call of it is an unknown tool. The app announces (DECKS_HEADER), and the
 *               client sends flashcards: a text with a lost line is refused, one card per line queued (a cloze beside `::` lines,
 *               no blank line); the app sees no deck while that
 *               connection is new, then one that opens with K into the notes sent; a second deck waits, replace=true replaces it,
 *               the app takes it (204, then 404); a deck sent again goes with Trennen.
 *   plan        (between pair and revoke, after deck or without it; `plan.e2e.ts`) a further client isn't offered
 *               update_study_plan until the app announces the plan; then its Lernplan change waits unseen while the connection is
 *               new, opens with K once acknowledged, goes with DELETE (204, then 404), and another goes with Trennen.
 *   revoke      the app disconnects the client, whose next call gets 401; a second client revokes itself before the app saw it and
 *               the app still sees it, ended, until it acknowledges it; the link is deleted; /open/mcp answers dates and mensa.
 *   production  the production Worker: the demo token gets 401, and `mensa` answers the Studierendenwerk's meals or
 *               `not_available`, never a meal of the demo's (no demo code in its bundle). `upstream_unavailable` (the feed didn't
 *               answer the Worker) passes with an `ADVISORY mensa` line, which the deploy script reports and never stops on.
 * Nothing secret is printed: no pairing code, token or credential; those go only to the E2E_STATE file.
 */
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { auth } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { describe, expect, it } from "vitest";
import { createMensaSource, sealSnapshot } from "@studium-autopilot/connector";
import { DECKS_HEADER, deckNotes, openDeck } from "@studium-autopilot/connector/client";
import { demoAgentSnapshot, type DemoCentralFiles } from "@studium-autopilot/connector/demo";
import { addDays, berlinToday, systemClock, weekday, type IsoDate } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { CANTEENS, createSession } from "@studium-autopilot/uni";
import angebote from "@studium-autopilot/demo/data/central-v1/angebote.json?raw";
import semester from "@studium-autopilot/demo/data/central-v1/semester.json?raw";
import termine from "@studium-autopilot/demo/data/central-v1/termine.json?raw";
import veranstaltungen from "@studium-autopilot/demo/data/central-v1/veranstaltungen.json?raw";
import { appCaller, BASE, newConnection, platform, Provider, readState, signIn, STATE, STEP, type State } from "./e2eClient";
import { recordLink } from "./linkRecords";

/** Only the deploy script sets it, so a link made by hand (Philip's demo link) is never in its ledger. */
const LEDGER = process.env.E2E_LEDGER ?? "";
/** The dev Worker's invite (`[env.dev.vars]` in wrangler.toml, public); E2E_INVITE for another. */
const INVITE = process.env.E2E_INVITE ?? "ZGV2LW9ubHktaW52aXRlLW5vdC1hLXNlY3JldC0wMDE";
const CENTRAL: DemoCentralFiles = {
  "termine.json": JSON.parse(termine),
  "veranstaltungen.json": JSON.parse(veranstaltungen),
  "semester.json": JSON.parse(semester),
  "angebote.json": JSON.parse(angebote),
};

type Connections = { connections: { id: string; client: string; new?: true; ended?: number }[] };

describe.runIf(STEP === "pair")("pair", () => {
  it("links the app, uploads the demo snapshot, and pairs a client through OAuth with the code", async () => {
    const key = new Uint8Array(randomBytes(32));
    const secret = randomBytes(32).toString("base64url");
    const linked = await fetch(`${BASE}/v1/link`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ invite: INVITE, key: Buffer.from(key).toString("base64url"), upload_secret: secret }) });
    expect(linked.status).toBe(201);
    const link = (await linked.json()) as { link_id: string; code: string; connector_url: string };
    const credential = `${link.link_id}.${secret}`;
    // At once, before anything else can fail: the id printed, the credential in the state file (the deploy script's exit trap
    // deletes the link with it), the id in the ledger (step 6 finds it there after a run killed meanwhile), each whatever the
    // one before did.
    const first = { credential, key: Buffer.from(key).toString("base64url"), connector: link.connector_url } satisfies Partial<State>;
    recordLink({ state: STATE, ledger: LEDGER, log: (line) => console.log(line) }, link.link_id, JSON.stringify(first), new Date());
    console.log(`pairing code: ${link.code.length} characters`);
    const demo = await demoAgentSnapshot(systemClock, CENTRAL);
    const sealed = await sealSnapshot(platform, key, link.link_id, demo);
    const uploaded = await fetch(`${BASE}/v1/snapshot`, { method: "PUT", headers: { authorization: `Bearer ${credential}`, "content-type": "application/octet-stream" }, body: new Blob([new Uint8Array(sealed)]) });
    expect(uploaded.status).toBe(200);
    console.log(`uploaded the demo snapshot, ${sealed.length} bytes sealed`);

    const provider = new Provider();
    expect(await auth(provider, { serverUrl: link.connector_url })).toBe("REDIRECT");
    const authorizationUrl = provider.authorizationUrl as URL;
    console.log(`registered ${JSON.stringify(provider.info?.client_id)}, authorize: ${authorizationUrl.origin}${authorizationUrl.pathname}`);
    const back = await signIn(authorizationUrl, link.code);
    const metadata = (await (await fetch(`${BASE}/.well-known/oauth-authorization-server`)).json()) as { issuer: string };
    expect(back.searchParams.get("iss")).toBe(metadata.issuer);
    expect(back.searchParams.get("state")).toBe(authorizationUrl.searchParams.get("state"));
    expect(await auth(provider, { serverUrl: link.connector_url, authorizationCode: back.searchParams.get("code") ?? "" })).toBe("AUTHORIZED");

    const client = new Client({ name: "phase-2 e2e", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(link.connector_url), { authProvider: provider }));
    const overview = await client.callTool({ name: "overview", arguments: { days: 3 } });
    expect(overview.isError ?? false).toBe(false);
    // The student the server answers for is the demo student this run uploaded, and nobody else.
    const progress = (await client.callTool({ name: "study_progress", arguments: {} })) as { structuredContent?: { programme?: { name: string; study_semester: number | null } } };
    expect(progress.structuredContent?.programme).toMatchObject({ name: demo.profile.programme.name, study_semester: demo.profile.studySemester });
    console.log(`read back the demo student: ${demo.profile.programme.name}, semester ${demo.profile.studySemester}`);
    await client.close();
    const access = provider.saved?.access_token ?? "";
    const state: State = { access, credential, grant: access.split(".")[0] ?? "", key: Buffer.from(key).toString("base64url"), connector: link.connector_url };
    writeFileSync(STATE, JSON.stringify(state));
    console.log(`paired: grant ${access.split(".")[0]}, access token written to the state file (not printed)`);
  });
});

describe.runIf(STEP === "revoke")("revoke", () => {
  it("disconnects the client in the app, and its next call gets 401 with the metadata link", async () => {
    const state = readState();
    const call = () =>
      fetch(`${BASE}/mcp`, {
        method: "POST",
        headers: { authorization: `Bearer ${state.access}`, "content-type": "application/json", "mcp-protocol-version": "2025-06-18" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "todos", arguments: {} } }),
      });
    expect((await call()).status).toBe(200);
    const removed = await fetch(`${BASE}/v1/link/grant/${state.grant}`, { method: "DELETE", headers: { authorization: `Bearer ${state.credential}` } });
    expect(removed.status).toBe(204);
    const after = await call();
    console.log(`after Trennen: ${after.status} ${after.headers.get("www-authenticate")}`);
    expect(after.status).toBe(401);
    expect(after.headers.get("www-authenticate")).toBe(`Bearer resource_metadata="${BASE}/.well-known/oauth-protected-resource/mcp", error="invalid_token"`);
  });

  it("shows the app a client that revoked itself before the app saw it, until the app acknowledges it", async () => {
    const state = readState();
    const app = (method: string, path: string, body?: unknown) =>
      fetch(`${BASE}${path}`, {
        method,
        headers: { authorization: `Bearer ${state.credential}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    let issued = await app("POST", "/v1/link/code", { key: state.key });
    if (issued.status === 429) {
      await new Promise((done) => setTimeout(done, Number(issued.headers.get("retry-after") ?? "30") * 1000));
      issued = await app("POST", "/v1/link/code", { key: state.key });
    }
    expect(issued.status).toBe(200);
    const { code } = (await issued.json()) as { code: string };
    const provider = new Provider();
    expect(await auth(provider, { serverUrl: state.connector })).toBe("REDIRECT");
    const back = await signIn(provider.authorizationUrl as URL, code);
    expect(await auth(provider, { serverUrl: state.connector, authorizationCode: back.searchParams.get("code") ?? "" })).toBe("AUTHORIZED");
    const grant = provider.saved?.access_token.split(".")[0] ?? "";
    const revoked = await fetch(`${BASE}/revoke`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: provider.saved?.refresh_token ?? "", client_id: String(provider.info?.client_id) }).toString(),
    });
    expect(revoked.status).toBe(200);
    const listed = (await (await app("GET", "/v1/link")).json()) as Connections;
    const tombstone = listed.connections.find((connection) => connection.id === grant);
    console.log(`after the client's own /revoke, GET /v1/link: ${JSON.stringify(tombstone)}`);
    expect(tombstone).toMatchObject({ new: true, ended: expect.any(Number) });
    expect((await app("POST", `/v1/link/grant/${grant}/acknowledge`)).status).toBe(204);
    const after = (await (await app("GET", "/v1/link")).json()) as Connections;
    console.log(`after the app acknowledged it: ${after.connections.length} connections`);
    expect(after.connections.some((connection) => connection.id === grant)).toBe(false);
    expect((await app("DELETE", "/v1/link")).status).toBe(204);
  });

  it("answers /open/mcp without a token: central dates and the canteen from the demo's fixtures", async () => {
    const open = (name: string, args: Record<string, unknown>) =>
      fetch(`${BASE}/open/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json", "mcp-protocol-version": "2025-06-18" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
      });
    const dates = (await (await open("dates", { kind: "exam", days: 120 })).json()) as { result: { structuredContent: { as_of: unknown; dates: { title: string; date: string }[] } } };
    console.log(`open dates: ${JSON.stringify(dates.result.structuredContent.as_of)}, ${dates.result.structuredContent.dates.length} exams, first ${JSON.stringify(dates.result.structuredContent.dates[0])}`);
    expect(dates.result.structuredContent.dates.length).toBeGreaterThan(0);
    const mensa = (await (await open("mensa", {})).json()) as { result: { isError?: boolean; structuredContent?: { canteen: unknown; meals: unknown[] }; content: { text: string }[] } };
    console.log(`open mensa: ${mensa.result.content[0]?.text.slice(0, 300)}`);
    // The dev Worker reads the demo's canteens, production the Studierendenwerk's (step `production` tells them apart).
    expect(mensa.result.content[0]?.text).toMatch(/"meals"|not_available|upstream_unavailable/);
  });
});

describe.runIf(STEP === "deck")("deck", () => {
  // One card per line without blank lines, cloze beside `::` lines, as an assistant sent it on 24.11.2026 (refused before U2.5).
  const CARDS = "# Kapitel 1\nHaus :: house\nBaum ::: tree\nDer {{c1::Hund}} bellt {{c2::laut}}.\n";

  it("offers send_flashcards once the app announced decks; queues a deck only without lost lines, shows, replaces, takes, ends it", async () => {
    const state = readState();
    const linkId = state.credential.split(".")[0] ?? "";
    const app = appCaller(state);
    // A connection of its own, new until the app acknowledges it; `pair`'s stays for `revoke`.
    const { grant, mcp, tools } = await newConnection(state);
    const send = async (args: Record<string, unknown>) => {
      const result = (await mcp("tools/call", { name: "send_flashcards", arguments: args })) as { isError?: boolean; structuredContent?: { status: string }; content: { text: string }[] };
      type Refusal = { error: { code: string; message: string; lines?: { line: number }[] } };
      return result.isError ? { error: (JSON.parse(result.content[0]?.text ?? "{}") as Refusal).error } : { status: result.structuredContent?.status };
    };
    const decks = async () => ((await (await app("GET", "/v1/link")).json()) as { decks: { id: string; connection: string }[] }).decks;

    // `pair` linked as 1.0.0 does: no announcement, so no send_flashcards, and the link's answers carry no decks.
    const before = await tools();
    const unknown = await send({ title: "E2E-Vokabeln", cards: CARDS });
    console.log(`before the app announced decks: ${before.length} tools, send_flashcards ${unknown.error?.message}`);
    expect(before).not.toContain("send_flashcards");
    expect(unknown.error).toMatchObject({ code: "invalid_argument", message: 'There is no tool "send_flashcards".' });
    expect(await decks()).toBeUndefined();
    expect((await app("GET", "/v1/link", undefined, { [DECKS_HEADER]: "1" })).status).toBe(200);
    const after = await tools();
    console.log(`after: ${after.length} tools, the last ${after.at(-1)}`);
    expect(after.at(-1)).toBe("send_flashcards");

    const lost = await send({ title: "E2E-Vokabeln", cards: "Haus :: house\n\nnur ein Satz\n" });
    console.log(`a text with a lost line: ${lost.error?.code}, lines ${JSON.stringify(lost.error?.lines?.map((one) => one.line))}`);
    expect(lost.error).toMatchObject({ code: "invalid_argument", lines: [{ line: 3 }] });
    expect(await send({ title: "E2E-Vokabeln", module: "b 110", cards: CARDS })).toEqual({ status: "queued" });
    const unseen = await decks();
    console.log(`while the connection is new: ${unseen.length} decks listed`);
    expect(unseen).toEqual([]);

    expect((await app("POST", `/v1/link/grant/${grant}/acknowledge`)).status).toBe(204);
    const [listed] = await decks();
    expect(listed?.connection).toBe(grant);
    const got = (await (await app("GET", `/v1/deck/${listed?.id}`)).json()) as { sealed: string };
    const opened = await openDeck(platform, new Uint8Array(Buffer.from(state.key, "base64url")), linkId, listed?.id ?? "", new Uint8Array(Buffer.from(got.sealed, "base64url")));
    if (opened.kind !== "ok") throw new Error(`the deck didn't open: ${opened.kind}`);
    console.log(`acknowledged: 1 deck listed, ${got.sealed.length} characters sealed, opened with K: ${opened.deck.notes.length} notes`);
    expect([opened.deck.title, opened.deck.module, deckNotes(opened.deck)]).toEqual([
      "E2E-Vokabeln",
      "B110",
      [
        { kind: "basic", front: "Haus", back: "house", chapter: "Kapitel 1" },
        { kind: "reversed", front: "Baum", back: "tree", chapter: "Kapitel 1" },
        { kind: "cloze", front: "Der {{c1::Hund}} bellt {{c2::laut}}.", back: "", chapter: "Kapitel 1" },
      ],
    ]);

    const waiting = await send({ title: "Andere", cards: "Tisch :: table" });
    console.log(`a second deck: ${waiting.error?.code}`);
    expect(waiting.error?.code).toBe("deck_waiting");
    expect(await send({ title: "Andere", cards: "Tisch :: table", replace: true })).toEqual({ status: "replaced" });
    const [replaced] = await decks();
    expect(replaced?.id).not.toBe(listed?.id);
    expect((await app("GET", `/v1/deck/${listed?.id}`)).status).toBe(404);
    const statuses = [(await app("DELETE", `/v1/deck/${replaced?.id}`)).status, (await app("DELETE", `/v1/deck/${replaced?.id}`)).status];
    console.log(`replaced: the old one 404; taken: DELETE ${statuses.join(", then ")}`);
    expect(statuses).toEqual([204, 404]);

    expect(await send({ title: "E2E-Vokabeln", cards: CARDS })).toEqual({ status: "queued" });
    const [last] = await decks();
    expect((await app("DELETE", `/v1/link/grant/${grant}`)).status).toBe(204);
    const gone = (await app("GET", `/v1/deck/${last?.id}`)).status;
    console.log(`after Trennen: GET the deck ${gone}, ${(await decks()).length} decks listed`);
    expect(gone).toBe(404);
  });
});

/** The demo's dishes (its meals that aren't buffets, sides or desserts) in every canteen, as `counter | name`: read as the dev
 * Worker reads them, through the demo's Studierendenwerk. Invented, so none is on a real plan. */
async function demoDishes(): Promise<Set<string>> {
  const session = createSession({ service: "mensa", transport: createDemoTransport({ clock: systemClock }), throttle: { acquire: async () => () => undefined }, userAgent: "e2e" });
  const source = createMensaSource({ session, clock: systemClock });
  const dishes = new Set<string>();
  for (const canteen of CANTEENS.filter((entry) => !entry.closed)) {
    const plan = await source.plan(canteen.id);
    if (plan.kind !== "ok") continue;
    for (const meal of plan.days.flatMap((day) => day.meals)) if (!meal.side) dishes.add(`${meal.line} | ${meal.parts.join(", ")}`);
  }
  return dishes;
}

describe.runIf(STEP === "production")("production", () => {
  const post = (path: string, headers: Record<string, string>, body: unknown) =>
    fetch(`${BASE}${path}`, { method: "POST", headers: { "content-type": "application/json", "mcp-protocol-version": "2025-06-18", ...headers }, body: JSON.stringify(body) });

  it("refuses the dev Worker's demo token: the demo student is not in this bundle", async () => {
    const answer = await post("/mcp", { authorization: "Bearer dev" }, { jsonrpc: "2.0", id: 1, method: "tools/list" });
    console.log(`Bearer dev on /mcp: ${answer.status}`);
    expect(answer.status).toBe(401);
  });

  it("reads the Studierendenwerk's canteen, never the demo's", async () => {
    // A weekday, when the demo's every Mensa serves its invented dishes, so a demo answer can't hide behind a closed day.
    let date: IsoDate = berlinToday(systemClock);
    while (weekday(date) > 5) date = addDays(date, 1);
    const demo = await demoDishes();
    expect(demo.size).toBeGreaterThan(0);
    const answer = (await (await post("/open/mcp", {}, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "mensa", arguments: { date } } })).json()) as {
      result: { isError?: boolean; structuredContent?: { meals: { counter?: string; name?: string }[] }; content: { text: string }[] };
    };
    const text = answer.result.content[0]?.text ?? "";
    console.log(`open mensa on ${date}: ${text.slice(0, 160)}`);
    const meals = answer.result.isError ? [] : (answer.result.structuredContent?.meals ?? []);
    expect(meals.filter((meal) => demo.has(`${meal.counter} | ${meal.name}`))).toEqual([]);
    if (!answer.result.isError) {
      expect(meals.length).toBeGreaterThan(0);
      return;
    }
    expect(text).toMatch(/not_available|upstream_unavailable/);
    expect(text).not.toMatch(/"meals"/);
    // The feed is another site's: it being down at deploy time says nothing about this version, and the version before had no
    // feed at all, so a rollback can't help. Reported, never a stop (`scripts/deploy-phase3.sh`'s header, step 6).
    if (text.includes("upstream_unavailable")) console.log("ADVISORY mensa: upstream_unavailable, the Studierendenwerk's feed didn't answer the Worker");
  });
});
