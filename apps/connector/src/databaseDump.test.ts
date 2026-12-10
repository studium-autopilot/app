/**
 * What a copy of D1 gives away (security review 17.11.2026, finding 7, and what held). A dump alone holds no key, secret or
 * plaintext. With the pepper too, an open pairing row gives K by a 2^50 search; expired rows stayed until the nightly janitor,
 * up to a day. Now an hourly cron deletes them, so a row outlives its 10 minutes by an hour at most. Also: the log names no
 * secret, and nothing of a link remains after "Alle trennen" or the janitor. A deck an AI client sent is in D1 only sealed.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { openSnapshot, type LogEntry } from "@studium-autopilot/connector";
import wranglerToml from "../wrangler.toml?raw";
import { unwrapKey } from "../../../packages/connector/src/keys";
import { pairingSecret } from "../../../packages/connector/src/pairingCode";
import { DAILY_CRON, STATUS_CRON } from "./app";
import type { D1Database } from "./d1Store";
import { variant } from "./testingAttacks";
import {
  appCall,
  authorizeQuery,
  CLAUDE,
  connect,
  dumpOf,
  json,
  linkDevice,
  mcpCall,
  newCode,
  openConsent,
  PEPPER,
  pkce,
  platform,
  redirectParams,
  submitCode,
  testDatabase,
  toolCall,
  testServer,
  tokenCall,
  upload,
} from "./testing";
import production from "./worker";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

const dump = () => dumpOf(db, ["links", "grants", "pending", "clients", "inbox"]);

const pairingRows = async (linkId: string) =>
  (await db.prepare("SELECT key, link_id, wrapped FROM pending WHERE kind = 'pairing' AND link_id = ?").bind(linkId).all<{ key: string; link_id: string; wrapped: string }>()).results;

const leftOf = (linkId: string) =>
  db
    .prepare("SELECT (SELECT COUNT(*) FROM links WHERE id = ?1) AS links, (SELECT COUNT(*) FROM grants WHERE link_id = ?1) AS grants, (SELECT COUNT(*) FROM pending WHERE link_id = ?1) AS pending")
    .bind(linkId)
    .first();

describe("a D1 dump", () => {
  it("holds no K, upload secret, token, code, sign-in or plaintext in any common encoding", async () => {
    const server = testServer(db);
    const marker = "PLAINTEXT-MARKER-Zqx";
    const link = await linkDevice(server);
    await upload(server, link, await variant((s) => ((s.modules as unknown as { name: string }[])[0]!.name = marker)));
    const pairing = pkce();
    const code = await newCode(server, link);
    const { session } = await openConsent(server, authorizeQuery(pairing));
    const authorization = redirectParams(await submitCode(server, session as string, code)).code as string;
    const open = await newCode(server, link);
    const answer = await tokenCall(server, { grant_type: "authorization_code", code: authorization, client_id: CLAUDE, redirect_uri: pairing.redirectUri, code_verifier: pairing.verifier });
    const tokens = json(answer) as { access_token: string; refresh_token: string };
    const deck = "DECK-FRONT-MARKER :: DECK-BACK-MARKER\n# DECK-CHAPTER-MARKER\nx :: y";
    expect((await toolCall(server, tokens.access_token, "send_flashcards", { title: "DECK-TITLE-MARKER", cards: deck })).status).toBe(200);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM inbox WHERE link_id = ?").bind(link.id).first()).toEqual({ n: 1 });
    const text = await dump();
    const secrets: Record<string, string[]> = {
      K: [Buffer.from(link.key).toString("base64url"), Buffer.from(link.key).toString("base64"), Buffer.from(link.key).toString("hex")],
      upload: [link.credential.split(".")[1] as string],
      access: [tokens.access_token.split(".")[1] as string],
      refresh: [tokens.refresh_token.split(".")[1] as string],
      pairing: [open, open.replace(/-/g, "")],
      session: [session as string],
      plaintext: [marker, "Einführung", "B110"],
      deck: ["DECK-FRONT-MARKER", "DECK-BACK-MARKER", "DECK-CHAPTER-MARKER", "DECK-TITLE-MARKER"],
    };
    expect(Object.entries(secrets).filter(([, spellings]) => spellings.some((one) => text.includes(one)))).toEqual([]);
  });

  it("with the pepper, an open pairing row gives K by a search of the code, and K opens the link's snapshot (the residual risk)", async () => {
    const server = testServer(db);
    const link = await linkDevice(server);
    await upload(server, link);
    const row = (await pairingRows(link.id))[0]!;
    // The attacker knows the pepper; to keep the test short, 7 of the 10 characters too (32^3 candidates of 2^50).
    const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    const real = link.code.replace(/-/g, "");
    let hit: string | null = null;
    for (const a of ALPHABET) for (const b of ALPHABET) for (const c of ALPHABET) {
      const guess = real.slice(0, 7) + a + b + c;
      if (createHmac("sha256", PEPPER).update(`pairing:${guess}`).digest("base64url") === row.key) hit = guess;
    }
    expect(hit).toBe(real);
    const key = await unwrapKey(platform, pairingSecret(platform, PEPPER, hit as string), "pairing", row.link_id, row.wrapped);
    const blob = await db.prepare("SELECT snapshot FROM links WHERE id = ?").bind(link.id).first<{ snapshot: string }>();
    expect((await openSnapshot(platform, key as Uint8Array, link.id, Uint8Array.from(Buffer.from(blob!.snapshot, "base64")))).kind).toBe("ok");
  });

  it("holds no pairing row an hour after it ran out: the hourly sweep deletes it, and only expired codes", async () => {
    const server = testServer(db);
    const link = await linkDevice(server);
    const fresh = await linkDevice(server);
    server.advance(11 * MINUTE_MS);
    await newCode(server, fresh);
    expect(await pairingRows(link.id)).toHaveLength(1);
    expect((await server.connector.sweepExpired()).pending).toBeGreaterThanOrEqual(1);
    expect(await pairingRows(link.id)).toEqual([]);
    expect(await pairingRows(fresh.id)).toHaveLength(1);
    expect(await leftOf(link.id)).toEqual({ links: 1, grants: 0, pending: 0 });
  });

  it("is swept every hour by the Worker's cron, which runs the full janitor only at its daily time", async () => {
    const crons = /^\[triggers\]\ncrons = \[(.*)\]$/m.exec(wranglerToml)?.[1]?.split(",").map((cron) => cron.trim().replace(/"/g, ""));
    expect(crons).toContain(DAILY_CRON);
    const hourly = crons?.find((cron) => /^\d+ \* \* \* \*$/.test(cron));
    expect(hourly).toBeDefined();
    // The third is the status list's, alone in its invocation (`attestStatus.test.ts`); dev runs the same three.
    expect(crons).toEqual([DAILY_CRON, hourly, STATUS_CRON]);
    expect(/^\[env\.dev\.triggers\]\ncrons = \[(.*)\]$/m.exec(wranglerToml)?.[1]).toBe(`"${DAILY_CRON}", "${hourly}", "${STATUS_CRON}"`);

    // A link the janitor would delete (paired two days ago, never connected) and its code that ran out an hour ago.
    const old = Date.now() - 2 * DAY_MS;
    await db.prepare("INSERT INTO links (id, credential_hash, created_at, paired_at, seen_at) VALUES ('cron-link', 'h', ?1, ?1, ?2)").bind(old, Date.now()).run();
    await db.prepare("INSERT INTO pending (key, kind, link_id, expires_at, data, wrapped) VALUES ('cron-code', 'pairing', 'cron-link', ?, '{}', 'w')").bind(Date.now() - 60 * MINUTE_MS).run();
    const env = { DB: db, PEPPER: Buffer.from(PEPPER).toString("base64url") };
    const run = async (cron: string) => {
      const work: Promise<unknown>[] = [];
      await production.scheduled({ cron }, env, { waitUntil: (promise) => void work.push(promise) });
      await Promise.all(work);
    };
    await run(hourly as string);
    expect(await leftOf("cron-link")).toEqual({ links: 1, grants: 0, pending: 0 });
    await run(DAILY_CRON);
    expect(await leftOf("cron-link")).toEqual({ links: 0, grants: 0, pending: 0 });
  });
});

describe("the log", () => {
  it("names no token, grant id, link id, argument or client string", async () => {
    const entries: LogEntry[] = [];
    const server = testServer(db, undefined, { log: (entry) => entries.push(entry) });
    const link = await linkDevice(server);
    await upload(server, link);
    const tokens = await connect(server, link.code);
    await mcpCall(server, tokens.access_token, { jsonrpc: "2.0", id: "ID-SECRET", method: "tools/call", params: { name: "dates", arguments: { module: "SECRET-ARG" } } });
    await mcpCall(server, tokens.access_token, { jsonrpc: "2.0", id: 2, method: "evil\nINJECTED log line", params: {} });
    await mcpCall(server, tokens.access_token, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "evil\ntool", arguments: {} } });
    const text = JSON.stringify(entries);
    expect(entries.length).toBeGreaterThan(0);
    for (const secret of [tokens.access_token, tokens.access_token.split(".")[0] as string, link.id, "SECRET-ARG", "ID-SECRET", "INJECTED", "evil"]) expect(text).not.toContain(secret);
  });
});

describe("deletion", () => {
  it("after Alle trennen nothing of the link remains; after Trennen the grant's tokens are gone", async () => {
    const server = testServer(db);
    const link = await linkDevice(server);
    await upload(server, link);
    const one = await connect(server, link.code);
    const two = await connect(server, await newCode(server, link));
    await newCode(server, link);
    expect((await appCall(server, link, "DELETE", `/v1/link/grant/${one.access_token.split(".")[0] as string}`)).status).toBe(204);
    expect((await mcpCall(server, one.access_token, { jsonrpc: "2.0", id: 1, method: "tools/list" })).status).toBe(401);
    expect((await tokenCall(server, { grant_type: "refresh_token", refresh_token: one.refresh_token, client_id: CLAUDE })).status).toBe(400);
    expect((await toolCall(server, two.access_token, "send_flashcards", { title: "Testvokabeln", cards: "Haus :: house" })).status).toBe(200);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM inbox WHERE link_id = ?").bind(link.id).first()).toEqual({ n: 1 });
    expect((await appCall(server, link, "DELETE", "/v1/link")).status).toBe(204);
    expect((await mcpCall(server, two.access_token, { jsonrpc: "2.0", id: 1, method: "tools/list" })).status).toBe(401);
    expect(await dump()).not.toContain(link.id);
  });

  it("the janitor deletes a link unseen for 30 days with its grants and codes", async () => {
    const server = testServer(db);
    const link = await linkDevice(server);
    await upload(server, link);
    await connect(server, link.code);
    await newCode(server, link);
    server.advance(31 * DAY_MS);
    await server.connector.sweep();
    expect(await leftOf(link.id)).toEqual({ links: 0, grants: 0, pending: 0 });
  });
});
