/**
 * The cost of the text tools' requests as the Worker will run them (docs/connector.md › Document text › CPU): check the token and
 * unwrap K, read the head of a pack at the cap (about 3 MB) and open its directory, then the shards a search needs or the parts a
 * read needs, the result cleaned. The pack is built as the app builds it, from invented pages whose words follow a Zipf curve
 * over 30,000 invented words (lecture text's vocabulary is about that), so the index has a realistic share. The store serves
 * ranges from memory: R2's own time is I/O, not CPU. Run it alone:
 *   npx vitest bench --run --silent=false --project "@studium-autopilot/connector*" packages/connector/src/text
 * A measurement against the plan's 5 ms at p99 and Workers Free's 10 ms, not a pass/fail check.
 */
import { gunzipSync, gzipSync } from "node:zlib";
import { expect, test } from "vitest";
import { grantAuthenticator } from "../access";
import type { Platform } from "../crypto";
import { createMcpHandler } from "../mcp/server";
import { createMensaSource } from "../mensa";
import { issueTokens } from "../oauth/grantTokens";
import { centralFromFiles } from "../open/central";
import { sealSnapshot } from "../snapshotBlob";
import type { ConnectorStore, GrantRecord, LinkRecord, TextStore } from "../store";
import { DEMO_CENTRAL, demoSnapshotAt, fixedClock, nodePlatform, request, withAppParts } from "../testing";
import { PERSONAL } from "../tools/registry";
import { buildTextPack, type TextSource } from "./buildTextPack";
import { openTextPack } from "./readTextPack";
import { storedText } from "./testing";

const TARGET_P99_MS = 5;
const LINK = "bench-link-0123456789ab";
const GRANT = "bench-grant-0123456789";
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

/** The invented word of rank `index`: an `a`–`z` stem per index, so prefixes are shared as in German. */
function word(index: number): string {
  let text = "";
  for (let n = index + 1; n > 0; n = Math.floor(n / 26)) text += String.fromCharCode(97 + (n % 26));
  return `${text}ung`;
}

/** Invented documents whose words' ranks follow a Zipf curve: the i-th as likely as 1 / (i + 1). */
function semester(documents: number): TextSource[] {
  let state = 42;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  // Zipf over 30,000 words by inverting the harmonic sum's approximation.
  const pick = () => word(Math.floor(Math.exp(random() * Math.log(30_001))) - 1);
  return Array.from({ length: documents }, (_, index) => ({
    id: `${10_000 + index}`,
    module: index % 3 === 0 ? "S100" : "B180",
    title: `Vorlesung ${index}`,
    path: `Modul/Folien/Vorlesung ${index}.pdf`,
    changed: "2026-11-20",
    pages: Array.from({ length: 40 }, () => Array.from({ length: 350 }, pick).join(" ")),
  }));
}

test("the text tools on a pack at the cap: token, the head and directory, then a search's shards or a read's parts", async ({ bench }) => {
  const built = await buildTextPack(platform, key, LINK, semester(120), { built: clock.now() });
  if (!built) throw new Error("no pack");
  const stored = storedText(built.bytes);
  const pack = await openTextPack(platform, key, LINK, stored);
  if (!pack) throw new Error("not opened");
  const snapshot = withAppParts(await demoSnapshotAt());
  const now = clock.now();
  const issued = await issueTokens(platform, { id: GRANT, scope: "read" }, key, null, now);
  const grant = { id: GRANT, linkId: LINK, resource: "http://localhost:8787/mcp", endedAt: null, tokens: issued.tokens } as GrantRecord;
  const link = { id: LINK, snapshot: await sealSnapshot(platform, key, LINK, snapshot), uploadedAt: now, checkedAt: now, decks: false, textAt: now, textBytes: built.bytes.length } as LinkRecord;
  const text = { get: async () => stored, reserveReads: async () => true } as unknown as TextStore;
  const store = { grantWithLink: async () => ({ grant, link }), text } as unknown as ConnectorStore;
  // A fresh handler every 150 calls: the authenticator counts a link's text calls (200 a day), and a bench makes thousands.
  const handler = () =>
    createMcpHandler({
      ...PERSONAL,
      auth: grantAuthenticator({ store, platform, clock }),
      mensa: createMensaSource({ session: null as never, clock }),
      central: centralFromFiles(DEMO_CENTRAL, clock),
      clock,
      version: "bench",
    });
  let handle = handler();
  let calls = 0;
  const token = issued.response.access_token;
  const call = (name: string, args: Record<string, unknown>) => {
    if (++calls % 150 === 0) handle = handler();
    return handle(request({ headers: { authorization: `Bearer ${token}`, "mcp-protocol-version": "2025-06-18" }, body: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } } }));
  };
  // Words of rank 300 to 20,000: on some pages, never so many that the index leaves them out.
  const four = [300, 2_000, 8_000, 20_000].map(word).join(" ");
  const cases = [
    ["search_documents, one word", "search_documents", { query: word(2_000) }],
    ["search_documents, four words", "search_documents", { query: four }],
    ["search_documents, the list of documents", "search_documents", {}],
    ["read_document, from page 10", "read_document", { document: "10003", from_page: 10 }],
  ] as const;
  for (const [name, tool, args] of cases) {
    const answer = await call(tool, args);
    if (answer.status !== 200 || answer.body.includes('"isError":true')) throw new Error(`${name}: ${answer.body.slice(0, 300)}`);
  }
  console.log(`pack: ${built.bytes.length} bytes, ${built.documents} documents (${built.left} left out), ${pack.directory.shards.length} shards`);
  const runs = [
    ...cases.map(([name, tool, args]) =>
      bench(`token + ${name}`, async () => {
        await call(tool, args);
      }),
    ),
    bench("open the head: header and directory", async () => {
      await openTextPack(platform, key, LINK, stored);
    }),
    bench("directory and a four-word search, without the token", async () => {
      await (await openTextPack(platform, key, LINK, stored))?.search(four, null);
    }),
    bench("directory and a read from page 10, without the token", async () => {
      const opened = await openTextPack(platform, key, LINK, stored);
      const document = opened?.directory.documents[3];
      if (opened && document) await opened.pages(document, 10, 18_000);
    }),
  ];
  const results = await bench.compare(...runs, { time: 2_000, warmupTime: 500 });
  for (const run of runs) {
    const row = results.get(run.name).latency;
    console.log(`${run.name}: p50 ${row.p50.toFixed(3)} ms, p99 ${row.p99.toFixed(3)} ms (${row.p99 < TARGET_P99_MS ? "within" : "over"} ${TARGET_P99_MS} ms), ${row.samplesCount} samples`);
    expect(row.samplesCount, run.name).toBeGreaterThan(100);
  }
});
