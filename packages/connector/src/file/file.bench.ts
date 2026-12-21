/**
 * The cost of `get_document`'s answer at the cap as the Worker will run it (docs/connector.md › Files › CPU): check the token and
 * unwrap K, open the text pack's head to find the document, find the copy stored, open its 5 MB chunk by chunk (6.7 MB of base64
 * under AES-GCM), and write the answer as parts, the JSON around the file serialized once and encoded, the chunks as they are.
 * The store serves the copy from memory: R2's own time is I/O, not CPU. Run it alone:
 *   npx vitest bench --run --silent=false --project "@studium-autopilot/connector*" packages/connector/src/file
 * A measurement against Workers Free's 10 ms, not a pass/fail check.
 */
import { expect, test } from "vitest";
import { grantAuthenticator } from "../access";
import { createMcpHandler } from "../mcp/server";
import { createMensaSource } from "../mensa";
import { issueTokens } from "../oauth/grantTokens";
import { centralFromFiles } from "../open/central";
import type { ConnectorStore, GrantRecord, LinkRecord, TextStore } from "../store";
import { DEMO_CENTRAL, fixedClock, nodePlatform, request } from "../testing";
import { packBytes, storedText, TEXT_SOURCES } from "../text/testing";
import { PERSONAL } from "../tools/registry";
import { holdsInJson, MAX_FILE_BYTES, openFile, sealFile } from "./fileBlob";
import type { FileRequestRecord, FileStore } from "./fileStore";
import { fileRequestId } from "./requestBlob";
import { testFile } from "./testing";

const LIMIT_MS = 10;
const LINK = "bench-link-0123456789ab";
const GRANT = "bench-grant-0123456789";
const platform = nodePlatform();
const clock = fixedClock();
const key = platform.crypto.randomBytes(32);

test("get_document at the cap: token, the pack's head, a 5 MB copy opened and written as parts", async ({ bench }) => {
  const now = clock.now();
  const { about, file } = testFile(MAX_FILE_BYTES);
  const id = await fileRequestId(platform, key, LINK, { document: "9001", pages: null });
  const sealed = await sealFile(platform, key, LINK, id, about, file);
  const pack = await packBytes(TEXT_SOURCES, LINK, key);
  const issued = await issueTokens(platform, { id: GRANT, scope: "read" }, key, null, now);
  const grant = {
    id: GRANT,
    linkId: LINK,
    resource: "http://localhost:8787/mcp",
    endedAt: null,
    acknowledgedAt: now,
    tokens: issued.tokens,
  } as GrantRecord;
  const link = {
    id: LINK,
    snapshot: null,
    uploadedAt: null,
    checkedAt: null,
    decks: false,
    textAt: now,
    textBytes: pack.length,
    fileKind: "apns",
    filePush: null,
  } as LinkRecord;
  const row: FileRequestRecord = {
    id,
    linkId: LINK,
    expiresAt: now + 3_600_000,
    pushedAt: now,
    sealed: new Uint8Array(0),
    state: "stored",
    reason: null,
    bytes: sealed.length,
    answeredAt: now,
    mark: "bench-claim",
  };
  const text = { get: async () => storedText(pack), reserveReads: async () => true } as unknown as TextStore;
  const files = { get: async () => row, read: async () => sealed } as unknown as FileStore;
  const store = { grantWithLink: async () => ({ grant, link }), text, files } as unknown as ConnectorStore;
  // A fresh handler every 150 calls: the authenticator counts a link's text calls (200 a day), and a bench makes thousands.
  const handler = () =>
    createMcpHandler({
      ...PERSONAL,
      auth: grantAuthenticator({ store, platform, clock, files: { sleep: async () => undefined } }),
      mensa: createMensaSource({ session: null as never, clock }),
      central: centralFromFiles(DEMO_CENTRAL, clock),
      clock,
      version: "bench",
    });
  let handle = handler();
  let calls = 0;
  const token = issued.response.access_token;
  const encoder = new TextEncoder();
  /** The call, and its answer's parts as the Worker writes them: strings encoded, chunks as they are. */
  const call = async () => {
    if (++calls % 150 === 0) handle = handler();
    const answer = await handle(
      request({
        headers: { authorization: `Bearer ${token}`, "mcp-protocol-version": "2025-06-18" },
        body: {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "get_document", arguments: { document: "9001" } },
        },
      }),
    );
    let written = 0;
    for (const part of answer.parts ?? [])
      written += typeof part === "string" ? encoder.encode(part).length : part.length;
    return written;
  };
  const written = await call();
  expect(written).toBeGreaterThan((MAX_FILE_BYTES * 4) / 3);
  const opened = await openFile(platform, key, LINK, id, sealed);
  const chunks = opened.kind === "ok" ? opened.chunks : [];
  expect(chunks.length).toBeGreaterThan(0);
  console.log(`copy: ${sealed.length} sealed bytes; answer: ${written} bytes`);
  const runs = [
    bench("token + get_document, a 5 MB file, the answer's parts written", async () => {
      await call();
    }),
    bench("open the 5 MB copy, without the token", async () => {
      await openFile(platform, key, LINK, id, sealed);
    }),
    bench("of that, the check that its chunks hold in a JSON string", () => {
      for (const chunk of chunks) holdsInJson(chunk);
    }),
  ];
  const results = await bench.compare(...runs, { time: 3_000, warmupTime: 500 });
  for (const run of runs) {
    const row = results.get(run.name).latency;
    console.log(
      `${run.name}: p50 ${row.p50.toFixed(3)} ms, p99 ${row.p99.toFixed(3)} ms (${row.p99 < LIMIT_MS ? "within" : "over"} ${LIMIT_MS} ms), ${row.samplesCount} samples`,
    );
    expect(row.samplesCount, run.name).toBeGreaterThan(20);
  }
});
