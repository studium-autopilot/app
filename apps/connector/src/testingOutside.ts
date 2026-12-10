/**
 * Test support, imported only by tests: the outside world the production Worker reaches (`outbound.ts`), served on this machine.
 * GitHub Pages serves the central data as published (`packages/demo/data/central-v1`, its manifest included), the
 * Studierendenwerk the demo's invented plans in the real feed's shape after `FEED_ANSWERS_AFTER_MS` (so a call can arrive while a
 * fetch runs, as on the real site), claude.ai its client metadata document, Cloudflare's GraphQL Analytics API a quiet account
 * to a request with the test's token (the relay's hourly check, `analytics.ts`), and Google its attestation status list (150
 * invented serials, then 304 to a request that names its Last-Modified) and its root file as Google publishes it
 * (`attestStatus.ts`). Every request is recorded; any other one answers 502 and is listed in `unknown`, which a test expects to
 * stay empty.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CENTRAL_BASE_URL, systemClock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { MENSA_HOST } from "@studium-autopilot/uni";
import { GRAPHQL } from "./analytics";
import { FREE_LIMITS } from "./healthRules";
import { CLAUDE, claudeDocument } from "./testing";
import { analyticsAnswer } from "./testingAnalytics";
import { ROOT_URL, STATUS_URL } from "./attestStatus";

const CENTRAL_FILES = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "packages", "demo", "data", "central-v1");
const GOOGLE_ROOTS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "packages", "connector", "src", "attest", "fixtures", "android", "roots.json");
const STATUS_MODIFIED = "Wed, 02 Dec 2026 19:48:00 GMT";
const STATUS_LIST = JSON.stringify({ entries: Object.fromEntries(Array.from({ length: 150 }, (_, i) => [(0xbeef00 + i).toString(16), { status: "REVOKED" }])) });
const FEED = new RegExp(`^https://${MENSA_HOST.replace(/\./g, "[.]")}/wp-json/mealplans/v1/canteens/(\\d+)[?]`);
export const FEED_ANSWERS_AFTER_MS = 1_000;
/** The analytics token and account the tests give the Worker: not secrets. */
export const ANALYTICS = { CF_ANALYTICS_TOKEN: "test-analytics-token-not-a-secret-00000", CF_ACCOUNT_ID: "0123456789abcdef0123456789abcdef" } as const;

export interface Outside {
  /** Miniflare's `outboundService`: every `fetch` the Worker makes. */
  handle(request: Request): Promise<Response>;
  /** What was asked, in order: a feed by its number, anything else by its URL. */
  readonly requests: string[];
  /** Requests nothing here answers, as `<method> <url>`. */
  readonly unknown: string[];
}

export function outside(): Outside {
  const requests: string[] = [];
  const unknown: string[] = [];
  const studierendenwerk = createDemoTransport({ clock: systemClock });
  const json = (body: string | Uint8Array<ArrayBuffer>) => new Response(body, { headers: { "content-type": "application/json" } });

  async function answer(request: Request): Promise<Response | null> {
    if (request.method === "POST" && request.url === GRAPHQL && request.headers.get("authorization") === `Bearer ${ANALYTICS.CF_ANALYTICS_TOKEN}`) {
      requests.push(request.url);
      // A tenth of every free limit: nothing to brake or mail.
      const quiet = { ...FREE_LIMITS };
      for (const key of Object.keys(quiet) as (keyof typeof quiet)[]) quiet[key] = FREE_LIMITS[key] / 10;
      return json(JSON.stringify(analyticsAnswer(quiet)));
    }
    if (request.method !== "GET") return null;
    const feed = FEED.exec(request.url)?.[1];
    if (feed !== undefined) {
      requests.push(feed);
      await new Promise((resume) => setTimeout(resume, FEED_ANSWERS_AFTER_MS));
      const plan = await studierendenwerk.text({ url: request.url, method: "GET", headers: {}, body: null, redirect: "manual", timeoutMs: 5_000, maxBytes: 2_000_000, signal: null });
      return new Response(plan.body, { status: plan.status, headers: plan.headers });
    }
    requests.push(request.url);
    if (request.url === STATUS_URL) {
      const since = request.headers.get("if-modified-since");
      return since === STATUS_MODIFIED ? new Response(null, { status: 304 }) : new Response(STATUS_LIST, { headers: { "content-type": "application/json", "last-modified": STATUS_MODIFIED } });
    }
    if (request.url === ROOT_URL) return json(new Uint8Array(readFileSync(GOOGLE_ROOTS)));
    if (request.url === CLAUDE) {
      const document = claudeDocument();
      return document.kind === "ok" ? json(document.body) : null;
    }
    const central = request.url.startsWith(CENTRAL_BASE_URL) ? /^([a-z]+\.json)(?:\?|$)/.exec(request.url.slice(CENTRAL_BASE_URL.length))?.[1] : undefined;
    if (central !== undefined && existsSync(join(CENTRAL_FILES, central))) return json(new Uint8Array(readFileSync(join(CENTRAL_FILES, central))));
    return null;
  }

  return {
    requests,
    unknown,
    async handle(request) {
      const answered = await answer(request);
      if (answered) return answered;
      unknown.push(`${request.method} ${request.url}`);
      return new Response("no stub for this request", { status: 502 });
    },
  };
}
