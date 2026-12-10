/**
 * The cost of a plan link's own requests as the Worker will run them, beside rows `request.bench.ts` measures, all in one
 * comparison so they run in alternating rounds on the same machine state: check the token and unwrap K, open the sealed snapshot,
 * then `update_study_plan` with 200 ids (resolved against the module's rows, checked by the app's reader, gzipped and sealed), or
 * `study_plan` with a module's chapter rows. Run it alone:
 *   npx vitest bench --run --silent=false --project "@studium-autopilot/connector*" packages/connector/src/plan
 *
 * Snapshots: the demo student's with a module at `AGENT_PLAN_MODULE_ROWS` rows, and the worst one, the plan's 150 KB of JSON with
 * the chapter rows of modules at the caps up to `AGENT_PLAN_ROWS`. It is built down the size ladder (`fitChapterRows`) as the app
 * builds it; it gzips well, so it keeps the top rung and is the most plaintext an upload opens to. Should it climb down, rows of the
 * snapshot the app would upload instead are added. The plan inbox takes every change; for `unchanged` it holds the same change as this grant's
 * newest, which the write opens to compare. A measurement against the target of 10 ms at p99 (U4 spec §3), not a pass/fail check.
 */
import { gunzipSync, gzipSync } from "node:zlib";
import { expect, test } from "vitest";
import { AGENT_PLAN_MODULE_ROWS, AGENT_PLAN_ROWS, fitChapterRows, parseAgentSnapshot, type AgentPlanModule, type AgentSnapshot } from "@studium-autopilot/core";
import { grantAuthenticator } from "../access";
import type { Platform } from "../crypto";
import { createMcpHandler } from "../mcp/server";
import { createMensaSource } from "../mensa";
import { issueTokens } from "../oauth/grantTokens";
import { centralFromFiles } from "../open/central";
import { sealSnapshot } from "../snapshotBlob";
import type { ConnectorStore, GrantRecord, InboxStore, LinkRecord, PlanInboxStore, PlanStoreEntry } from "../store";
import { DEMO_CENTRAL, demoSnapshotAt, fixedClock, nodePlatform, request } from "../testing";
import { PERSONAL } from "../tools/registry";
import { utf8Length } from "../tools/result";
import { sealPlanChange } from "./changeBlob";
import type { PlanChange } from "./planChange";
import { plannedModules, withPlanRows, worstPlanModule, worstRowsModule } from "./testing";

const TARGET_P99_MS = 10;
const WORST_JSON = 150 * 1024;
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

const taking = (own: (PlanStoreEntry & { sealed: Uint8Array }) | null = null): PlanInboxStore => ({
  state: async () => ({ own, waiting: own ? 1 : 0, bytes: own?.sealed.length ?? 0, sentToday: 0, grantLive: true }),
  put: async () => true,
  listed: async () => [],
  served: async () => null,
  remove: async () => false,
  deleteExpired: async () => 0,
});
const noDecks = { state: async () => ({ waiting: null, sentToday: 0, grantLive: true }), put: async () => true } as unknown as InboxStore;

/** One grant of one link whose app announced decks and plan changes, over `plans`; the authenticator does the rest as in the Worker. */
async function setUp(snapshot: AgentSnapshot, plans: PlanInboxStore, plan = true) {
  const blob = await sealSnapshot(platform, key, LINK, snapshot);
  const now = clock.now();
  const issued = await issueTokens(platform, { id: GRANT, scope: "read" }, key, null, now);
  const grant = { id: GRANT, linkId: LINK, resource: "http://localhost:8787/mcp", endedAt: null, tokens: issued.tokens } as GrantRecord;
  const link = { id: LINK, snapshot: blob, uploadedAt: snapshot.builtAt, checkedAt: snapshot.builtAt, decks: true, plan } as LinkRecord;
  const store = { grantWithLink: async () => ({ grant, link }), inbox: noDecks, plans } as unknown as ConnectorStore;
  const handle = createMcpHandler({
    ...PERSONAL,
    auth: grantAuthenticator({ store, platform, clock }),
    mensa: createMensaSource({ session: null as never, clock }),
    central: centralFromFiles(DEMO_CENTRAL, clock),
    clock,
    version: "bench",
  });
  const token = issued.response.access_token;
  return async (name: string, args: Record<string, unknown>, expected: string) => {
    const answer = await handle(
      request({ headers: { authorization: `Bearer ${token}`, "mcp-protocol-version": "2025-06-18" }, body: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } } }),
    );
    if (!answer.body.includes(expected)) throw new Error(`${name}: ${answer.body.slice(0, 300)}`);
  };
}

/** The demo's lessons and dates repeated until the JSON is `bytes` long, as `request.bench.ts` grows it. */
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

const idsOf = (module: AgentPlanModule) => (module.chapterList ?? []).flatMap((chapter) => [chapter.id, ...(chapter.parts ?? []).map((part) => part.id)]);

test("a plan link: update_study_plan with 200 ids and study_plan with a module's chapters, beside the reading rows", async ({ bench }) => {
  const base = withPlanRows(await demoSnapshotAt());
  const e101 = worstPlanModule("E101");
  const demo: AgentSnapshot = { ...base, plan: { ...base.plan!, modules: [...base.plan!.modules, e101] } };
  // E101 first, so every rung that carries rows carries all of its own.
  const lists = ["E101", "S100", "B180", "B110", "B120", "B130"].slice(0, Math.ceil(AGENT_PLAN_ROWS / AGENT_PLAN_MODULE_ROWS)).map(worstRowsModule);
  const inflated = inflate(demo, WORST_JSON);
  const withRows = (rows: number): AgentSnapshot => ({ ...inflated, plan: { ...demo.plan!, modules: plannedModules(lists, rows) } });
  const worst = withRows(AGENT_PLAN_ROWS);
  const ladder = await fitChapterRows(withRows, (built) => sealSnapshot(platform, key, LINK, built));
  const uploaded = ladder.rows < AGENT_PLAN_ROWS ? ladder.built : null;
  for (const snapshot of [demo, worst, ladder.built]) expect(parseAgentSnapshot(JSON.parse(JSON.stringify(snapshot))).kind).toBe("ok");
  expect(ladder.rows).toBeGreaterThanOrEqual(AGENT_PLAN_MODULE_ROWS);
  console.log(
    `demo ${utf8Length(JSON.stringify(demo))} bytes of JSON; worst at ${AGENT_PLAN_ROWS} rows ${utf8Length(JSON.stringify(worst))} bytes, ` +
      `${(await sealSnapshot(platform, key, LINK, worst)).length} sealed; uploaded at the ladder's ${ladder.rows} rows ` +
      `${utf8Length(JSON.stringify(ladder.built))} bytes, ${ladder.sealed.length} sealed`,
  );
  const ids = idsOf(e101);
  expect(ids).toHaveLength(AGENT_PLAN_MODULE_ROWS);
  const args = { module: "E101", understood: ids.join(",") };
  // Ids no row has, of three characters or more, so each is looked for among the title words as well: the error path.
  const unknown = { module: "E101", understood: ids.map((_, i) => `zq${i.toString().padStart(3, "0")}`).join(",") };
  const change: PlanChange = { v: 1, module: "E101", semester: "WS 2026/27", understood: ids };
  const ownId = "bench-plan-0123456789a";
  const own = { id: ownId, grantId: GRANT, sentAt: clock.now() - 60_000, expiresAt: clock.now() + 86_400_000, sealed: await sealPlanChange(platform, key, LINK, ownId, change) };

  const onDemo = await setUp(demo, taking());
  const unchanged = await setUp(demo, taking(own));
  const onWorst = await setUp(worst, taking());
  const onUploaded = uploaded ? await setUp(uploaded, taking()) : null;
  const deckLink = await setUp(demo, taking(), false);
  const cases = [
    ["reference: token, open + study_plan, a deck link (demo)", deckLink, "study_plan", {}, '"as_of"'],
    ["reference: token, open + overview, a plan link (demo)", onDemo, "overview", {}, '"as_of"'],
    ["token, open + study_plan module=E101 (demo)", onDemo, "study_plan", { module: "E101" }, '"chapter_list"'],
    ["token + update_study_plan, 200 ids, demo", onDemo, "update_study_plan", args, '"status":"queued"'],
    ["token + update_study_plan, 200 ids, demo, unchanged", unchanged, "update_study_plan", args, '"status":"unchanged"'],
    ["token + update_study_plan, 200 ids, worst snapshot", onWorst, "update_study_plan", args, '"status":"queued"'],
    ["token, open + study_plan module=E101 (worst snapshot)", onWorst, "study_plan", { module: "E101" }, '"chapter_list"'],
    ["token + update_study_plan, 200 unknown ids, demo", onDemo, "update_study_plan", unknown, "unknown_chapter"],
    ["token + update_study_plan, 200 unknown ids, worst snapshot", onWorst, "update_study_plan", unknown, "unknown_chapter"],
    ...(onUploaded
      ? ([
          ["token + update_study_plan, 200 ids, worst uploaded", onUploaded, "update_study_plan", args, '"status":"queued"'],
          ["token, open + study_plan module=E101 (worst uploaded)", onUploaded, "study_plan", { module: "E101" }, '"chapter_list"'],
        ] as const)
      : []),
  ] as const;
  for (const [, call, name, given, expected] of cases) await call(name, given, expected);
  const runs = cases.map(([label, call, name, given, expected]) => bench(label, async () => call(name, given, expected)));
  const results = await bench.compare(...runs, { time: 2_000, warmupTime: 500 });
  for (const run of runs) {
    const row = results.get(run.name).latency;
    console.log(`${run.name}: p50 ${row.p50.toFixed(3)} ms, p99 ${row.p99.toFixed(3)} ms (${row.p99 < TARGET_P99_MS ? "within" : "over"} ${TARGET_P99_MS} ms), ${row.samplesCount} samples`);
    expect(row.samplesCount, run.name).toBeGreaterThan(100);
  }
});
