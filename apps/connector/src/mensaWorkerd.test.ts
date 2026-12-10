/**
 * The production Worker's `mensa` in workerd, which Node isn't: wrangler's own bundle (`wrangler deploy --dry-run`, as
 * `deploy-phase3.sh` builds it) started unmodified in Miniflare, its outbound requests answered here after a second (nothing
 * leaves the PC; no Cloudflare API, no login). workerd cancels a request that waits on a promise only another request resolves
 * as hung, and a throttle slot handed to it then is lost for the isolate: on 23.11.2026 two canteens asked at once got one HTTP
 * 500 "hung", and every later cache miss hung (docs/connector.md › Public data). Here a call for another canteen while one is
 * fetched answers `busy` at once, and later calls still answer. The menus are invented.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { berlinToday, systemClock } from "@studium-autopilot/core";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { isolated } from "./testingScripts";

const CONNECTOR = join(dirname(fileURLToPath(import.meta.url)), "..");
const WRANGLER = join(CONNECTOR, "..", "..", "node_modules", "wrangler", "bin", "wrangler.js");
const COMPATIBILITY_DATE = /^compatibility_date = "([\d-]+)"/m.exec(readFileSync(join(CONNECTOR, "wrangler.toml"), "utf8"))?.[1];
const PEPPER = "ZGV2LW9ubHktcGVwcGVyLW5vdC1hLXNlY3JldC0wMDE";
const FEED_ANSWERS_AFTER_MS = 1_000;
/** A call that hangs gets no answer: past this it counts as none. */
const ANSWER_WITHIN_MS = 15_000;
const today = berlinToday(systemClock);

/** An invented day in the feed's frame for feed number `feed`. */
const feedOf = (feed: string) =>
  JSON.stringify({
    [feed]: {
      canteenId: feed,
      canteen: "Küche Beispiel",
      menus: [
        { id: "1", menuLine: "Tagesmenü vegan", studentPrice: "3,70", menuDate: today, menu: ["Linsencurry", "Reis"], meats: [], icons: ["vegan"], filtersInclude: [], allergens: [], additives: [] },
        { id: "2", menuLine: "Tagesmenü", studentPrice: "4,20", menuDate: today, menu: ["Kartoffelgratin"], meats: [], icons: [], filtersInclude: [], allergens: ["ML"], additives: [] },
      ],
    },
  });

/** `wrangler deploy --dry-run --env=""` into `out`, isolated from every login and from Cloudflare. */
async function buildBundle(home: string, out: string): Promise<string> {
  const env = { ...isolated(home), WRANGLER_HIDE_BANNER: "true" };
  const child = spawn(process.execPath, [WRANGLER, "deploy", "--dry-run", "--env=", "--outdir", out], { cwd: CONNECTOR, env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  child.stdout.on("data", (data) => (output += data));
  child.stderr.on("data", (data) => (output += data));
  const code = await new Promise<number | null>((resolve) => child.on("close", resolve));
  expect(output, "wrangler's dry run").toContain("--dry-run: exiting now.");
  expect(code).toBe(0);
  const bundle = readdirSync(out).find((name) => name.endsWith(".js"));
  if (!bundle) throw new Error(`no bundle in ${out}`);
  return join(out, bundle);
}

let home = "";
let mf: Miniflare;
const outbound: string[] = [];
const logs: string[] = [];

beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), "mensa-workerd-"));
  const scriptPath = await buildBundle(home, join(home, "bundle"));
  mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath,
      // As wrangler dev sets it: a module named with "../" (relative to the working folder) stops workerd from starting.
      modulesRoot: dirname(scriptPath),
      compatibilityDate: COMPATIBILITY_DATE,
      d1Databases: ["DB"],
      bindings: { PEPPER },
      handleStructuredLogs: (log) => void logs.push(log.message),
      outboundService: async (request: Request) => {
        const feed = /\/canteens\/(\d+)\?/.exec(request.url)?.[1];
        outbound.push(feed ?? request.url);
        await new Promise((resume) => setTimeout(resume, FEED_ANSWERS_AFTER_MS));
        return feed ? new Response(feedOf(feed), { headers: { "content-type": "application/json" } }) : new Response("not here", { status: 503 });
      },
    }),
  );
  await mf.ready;
}, 180_000);

afterAll(async () => {
  await mf?.dispose();
  rmSync(home, { recursive: true, force: true, maxRetries: 5 });
});

/** Status 0: no answer within `ANSWER_WITHIN_MS`. */
type Answer = { status: number; ms: number; meals?: number; error?: { code: string; hint: string }; text: string };

async function mensa(canteen: string): Promise<Answer> {
  const started = Date.now();
  let response: Awaited<ReturnType<Miniflare["dispatchFetch"]>>;
  let text: string;
  try {
    response = await mf.dispatchFetch("https://mcp.studium-autopilot.de/open/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "mensa", arguments: { canteen } } }),
      signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
    });
    text = await response.text();
  } catch {
    return { status: 0, ms: Date.now() - started, text: `no answer within ${ANSWER_WITHIN_MS} ms` };
  }
  const answer: Answer = { status: response.status, ms: Date.now() - started, text: text.slice(0, 200) };
  if (response.status !== 200) return answer;
  const result = (JSON.parse(text) as { result: { isError?: boolean; structuredContent?: { meals: unknown[] }; content: { text: string }[] } }).result;
  if (result.isError) return { ...answer, error: (JSON.parse(result.content[0]?.text ?? "{}") as { error: { code: string; hint: string } }).error };
  return { ...answer, meals: result.structuredContent?.meals.length };
}

describe("the production bundle's mensa in workerd", () => {
  it("answers a call for another canteen busy at once while one is fetched, and one for the same canteen with its meals", async () => {
    const first = mensa("morgenstelle");
    await vi.waitFor(() => expect(outbound).toEqual(["621"]), { timeout: 10_000, interval: 20 });
    const [other, same] = await Promise.all([mensa("wilhelmstrasse"), mensa("morgenstelle")]);
    const answered = await first;
    expect(answered, answered.text).toMatchObject({ status: 200, meals: 2 });
    expect(same, same.text).toMatchObject({ status: 200, meals: 2 });
    expect(other, other.text).toMatchObject({ status: 200, error: { code: "upstream_unavailable", hint: expect.stringContaining("a few seconds") } });
    expect(other.ms).toBeLessThan(FEED_ANSWERS_AFTER_MS);
    expect(outbound).toEqual(["621"]);
  }, 60_000);

  it("still answers every later call: no request was cancelled as hung, and none holds the feed", async () => {
    for (const canteen of ["wilhelmstrasse", "cafeteria-morgenstelle", "morgenstelle"]) {
      const answer = await mensa(canteen);
      expect(answer, `${canteen}: ${answer.text}`).toMatchObject({ status: 200, meals: 2 });
    }
    expect(outbound).toEqual(["621", "611", "724"]);
    expect(logs.filter((line) => /hung|different request context/i.test(line))).toEqual([]);
  }, 60_000);
});
