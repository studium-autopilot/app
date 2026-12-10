/**
 * The cost of one personal request as the Worker will run it: check the token and unwrap K (SHA-256, HKDF, AES-GCM), open the
 * sealed blob (AES-GCM, gunzip, JSON, contract check), then each tool, its result cleaned (`sanitize.ts`). Workers Free allows
 * 10 ms of CPU per request; the PC's wall time is a proxy until the Cloudflare dashboard shows the real one (phase 3). Run it in
 * its own project, or the root's lint-rules project runs it a second time in parallel and both get slower:
 *   npx vitest bench --run --silent=false --project "@studium-autopilot/connector*" packages/connector
 *
 * Two sizes: the demo student's snapshot (about 64 KB) and the plan's worst case of 150 KB (the demo's lessons and dates
 * repeated). Each row prints p50 and p99 against the plan's target of 5 ms at p99; what they justify is in docs/connector.md › CPU.
 * The tail is garbage collection of the parsed snapshot. A measurement, not a pass/fail check. `send_flashcards` opens no snapshot:
 * its rows send a deck at the text caps (400 lines, 16,000 bytes), parsed, gzipped and sealed, to a stand-in inbox that takes every
 * one: with nothing waiting (`queued`), and with this grant's own deck at the caps waiting, sent again (`unchanged`), with
 * replace=true (`replaced`) and without (`deck_waiting`). The waiting deck is compared by its digest and named by its sealed title,
 * never opened, so those rows may cost no more than `queued`. The last rows are the reader's costliest text at the caps: one block
 * that a cloze makes one note, read again line by line (`readSentDeck`'s one card per line), taken or refused at its last line.
 *
 * gunzip runs on Node's zlib, native code as workerd's `DecompressionStream` is. Node's own `DecompressionStream` wraps zlib in
 * JavaScript streams; one row measures it for comparison.
 */
import { gunzipSync, gzipSync } from "node:zlib";
import { expect, test, type TestContext } from "vitest";
import { readSentDeck, type AgentSnapshot } from "@studium-autopilot/core";
import { packDeck, sealPacked } from "./inbox/deckBlob";
import { deckDigest, sealTitle } from "./inbox/deckCheck";
import { deckPayload } from "./inbox/deckPayload";
import { grantAuthenticator } from "./access";
import type { Platform } from "./crypto";
import { createMcpHandler } from "./mcp/server";
import { createMensaSource } from "./mensa";
import { issueTokens } from "./oauth/grantTokens";
import { centralFromFiles } from "./open/central";
import { openSnapshot, sealSnapshot } from "./snapshotBlob";
import type { ConnectorStore, GrantRecord, InboxStore, LinkRecord, WaitingDeck } from "./store";
import { PERSONAL } from "./tools/registry";
import { DEMO_CENTRAL, demoSnapshotAt, fixedClock, nodePlatform, request, withAppParts } from "./testing";
import { TOOLS } from "./tools/registry";
import { utf8Length } from "./tools/result";

/** An inbox that takes every deck and keeps none, with `waiting` waiting, so each call does the same again. */
const taking = (waiting: WaitingDeck | null = null): InboxStore => ({
  state: async () => ({ waiting, sentToday: 0, grantLive: true }),
  put: async () => true,
  listed: async () => [],
  served: async () => null,
  remove: async () => false,
  deleteExpired: async () => 0,
});

/** A vocabulary deck at both text caps: 400 lines of 39 bytes and their line breaks, 15,999 bytes; `tag` makes another. */
function deckAtCaps(tag = ""): string {
  const words = ["Haus", "Baum", "Übung", "Prüfung", "Straße", "Käse", "Brücke", "Schlüssel"];
  const lines = Array.from({ length: 400 }, (_, i) => {
    const line = `${words[i % 8]} ${i} :: ${words[(i * 3) % 8]?.toLowerCase()} ${tag}${i * 7}`;
    return line + "x".repeat(39 - utf8Length(line));
  });
  return lines.join("\n");
}

/**
 * One block at both text caps that a one-line cloze makes one cloze note, so `readSentDeck` reads each line again alone: 399 `::`
 * lines with a brace, so each is read through to the gap check. With `closes` every line is a card and the block becomes 400
 * notes; without, the last line's gap stays open, so 399 lines are read alone before the block is refused.
 */
function splitAtCaps(closes: boolean): string {
  const lines = Array.from({ length: 400 }, (_, i) => {
    const line =
      i === 0 ? "Die {{c1::Wirtschaft}} ist {{c2::gut}}." : i === 399 && !closes ? "Der {{c1::Hund}} und {{c2::Katze" : `Wort ${i} :: a {b} ${i * 7}`;
    return line + "x".repeat(39 - utf8Length(line));
  });
  return lines.join("\n");
}

const WORST_CASE_BYTES = 150 * 1024;
/** The tools that open the snapshot. */
const READING = TOOLS.filter((tool) => tool.personal && !tool.sends);
/** The plan's target on the PC, half the Workers limit of 10 ms. */
const TARGET_P99_MS = 5;
const LINK = "bench-link-0123456789ab";
const GRANT = "bench-grant-0123456789";

function inflate(snapshot: AgentSnapshot, bytes: number): AgentSnapshot {
  let grown = snapshot;
  for (let copy = 1; utf8Length(JSON.stringify(grown)) < bytes; copy++) {
    grown = {
      ...grown,
      lessons: [...grown.lessons, ...snapshot.lessons.map((lesson) => ({ ...lesson, title: `${lesson.title} (${copy})` }))],
      dates: [...grown.dates, ...snapshot.dates.map((row) => ({ ...row, id: `${row.id}-${copy}` }))],
    };
  }
  return grown;
}

const streams = nodePlatform();
const platform: Platform = {
  ...streams,
  gzip: async (data) => gzipSync(data),
  gunzip: async (data, maxBytes) => {
    try {
      return gunzipSync(data, { maxOutputLength: maxBytes });
    } catch {
      return null;
    }
  },
};
const clock = fixedClock();
const key = platform.crypto.randomBytes(32);

/** A store holding one grant of one link, as D1 would return it; the authenticator does the rest as in the Worker. */
async function setUp(snapshot: AgentSnapshot, inbox = taking()) {
  const blob = await sealSnapshot(platform, key, LINK, snapshot);
  const now = clock.now();
  const issued = await issueTokens(platform, { id: GRANT, scope: "read" }, key, null, now);
  const grant = { id: GRANT, linkId: LINK, resource: "http://localhost:8787/mcp", endedAt: null, tokens: issued.tokens } as GrantRecord;
  // A link whose app announced it shows sent decks: only its tokens get an inbox and `send_flashcards` (`access.ts`).
  const link = { id: LINK, snapshot: blob, uploadedAt: snapshot.builtAt, checkedAt: snapshot.builtAt, decks: true } as LinkRecord;
  const store = { grantWithLink: async () => ({ grant, link }), inbox } as unknown as ConnectorStore;
  const handle = createMcpHandler({
    ...PERSONAL,
    auth: grantAuthenticator({ store, platform, clock }),
    mensa: createMensaSource({ session: null as never, clock }),
    central: centralFromFiles(DEMO_CENTRAL, clock),
    clock,
    version: "bench",
  });
  const token = issued.response.access_token;
  const call = (name: string, args: Record<string, unknown> = {}) =>
    handle(request({ headers: { authorization: `Bearer ${token}`, "mcp-protocol-version": "2025-06-18" }, body: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } } }));
  for (const tool of READING) {
    const answer = await call(tool.name);
    if (answer.status !== 200 || answer.body.includes('"isError":true')) throw new Error(`${tool.name}: ${answer.status} ${answer.body.slice(0, 200)}`);
  }
  return { blob, call, bytes: utf8Length(JSON.stringify(snapshot)) };
}

type Bench = TestContext["bench"];

async function measure(bench: Bench, label: string, snapshot: AgentSnapshot) {
  const { blob, call, bytes } = await setUp(snapshot);
  const runs = [
    bench(`${label}: open the sealed snapshot (AES-GCM, gunzip, JSON, contract check)`, async () => {
      await openSnapshot(platform, key, LINK, blob);
    }),
    ...READING.map((tool) =>
      bench(`${label}: token, open + ${tool.name}`, async () => {
        await call(tool.name);
      }),
    ),
  ];
  const webStreams = bench(`${label}: for comparison, open with Node's DecompressionStream`, async () => {
    await openSnapshot(streams, key, LINK, blob);
  });
  const results = await bench.compare(...runs, webStreams, { time: 2_000, warmupTime: 500 });
  console.log(`${label}: ${bytes} bytes plaintext, ${blob.length} bytes sealed`);
  const rows = [...runs, webStreams].map((run) => ({ name: run.name, ...results.get(run.name).latency }));
  for (const row of rows) {
    const verdict = row.p99 < TARGET_P99_MS ? "within" : "over";
    console.log(`${row.name}: p50 ${row.p50.toFixed(3)} ms, p99 ${row.p99.toFixed(3)} ms (${verdict} ${TARGET_P99_MS} ms), ${row.samplesCount} samples`);
  }
  return rows;
}

/** This grant's own deck at the caps, as the store keeps it: `cards` parsed, its digest and its title sealed (its blob isn't read). */
async function ownDeckWaiting(title: string, cards: string): Promise<WaitingDeck> {
  const read = readSentDeck(cards);
  if (read.kind !== "deck") throw new Error(read.kind);
  const { json, packed } = await packDeck(platform, deckPayload(title, "B110", read.notes, read.kept));
  const id = "bench-deck-0123456789a";
  if ((await sealPacked(platform, key, LINK, id, packed)).length > 8_192) throw new Error("the waiting deck is over the sealed cap");
  const now = clock.now();
  return { id, grantId: GRANT, sentAt: now - 60_000, expiresAt: now + 86_400_000, digest: await deckDigest(platform, key, json), title: await sealTitle(platform, key, LINK, id, title) };
}

test("send_flashcards: a deck at the text caps parsed, packed and sealed, with the token checked; nothing or its own deck waiting", async ({ bench }) => {
  const snapshot = withAppParts(await demoSnapshotAt());
  const cards = deckAtCaps();
  const other = deckAtCaps("w");
  const split = splitAtCaps(true);
  const almost = splitAtCaps(false);
  for (const text of [cards, other, split, almost]) expect([utf8Length(text), text.split("\n").length]).toEqual([15_999, 400]);
  const empty = (await setUp(snapshot)).call;
  const own = (await setUp(snapshot, taking(await ownDeckWaiting("Vokabeln", other)))).call;
  const args = { title: "Vokabeln", module: "B110", cards };
  const cases = [
    ["queued, nothing waiting", empty, args, '"status":"queued"'],
    ["unchanged, its own deck at the caps waiting", own, { ...args, cards: other }, '"status":"unchanged"'],
    ["replaced, its own deck at the caps waiting", own, { ...args, replace: true }, '"status":"replaced"'],
    ["deck_waiting, its own deck at the caps waiting", own, args, "deck_waiting"],
    ["queued, one block read as 400 notes", empty, { ...args, cards: split }, '"status":"queued"'],
  ] as const;
  for (const [name, call, given, expected] of cases) {
    const answer = await call("send_flashcards", given);
    if (!answer.body.includes(expected)) throw new Error(`${name}: ${answer.body.slice(0, 300)}`);
  }
  const runs = [
    ...cases.map(([name, call, given]) =>
      bench(`token + send_flashcards, ${name}`, async () => {
        await call("send_flashcards", given);
      }),
    ),
    bench("of which readSentDeck alone", () => {
      readSentDeck(cards);
    }),
    bench("readSentDeck alone, one block read as 400 notes", () => {
      readSentDeck(split);
    }),
    bench("readSentDeck alone, one block whose last of 400 lines is no card", () => {
      readSentDeck(almost);
    }),
  ];
  const results = await bench.compare(...runs, { time: 2_000, warmupTime: 500 });
  for (const run of runs) {
    const row = results.get(run.name).latency;
    console.log(`${run.name}: p50 ${row.p50.toFixed(3)} ms, p99 ${row.p99.toFixed(3)} ms (${row.p99 < TARGET_P99_MS ? "within" : "over"} ${TARGET_P99_MS} ms), ${row.samplesCount} samples`);
    expect(row.samplesCount, run.name).toBeGreaterThan(100);
  }
});

test("one personal request: open the sealed snapshot and answer, on the demo snapshot and a 150 KB one", async ({ bench }) => {
  // The app's parts (invented here) count toward a real upload's size and give study_plan and documents something to write.
  const demo = withAppParts(await demoSnapshotAt());
  for (const [label, snapshot] of [["demo", demo], ["150 KB", inflate(demo, WORST_CASE_BYTES)]] as const) {
    const rows = await measure(bench, label, snapshot);
    for (const row of rows.filter((one) => !one.name.includes("for comparison"))) expect(row.samplesCount, row.name).toBeGreaterThan(100);
  }
});
