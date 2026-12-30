#!/usr/bin/env node
/**
 * The deployed connector's health, read with the PC's wrangler login and never written (docs/connector.md › Deploying): the
 * Worker's secret names, the counts in `totals`, D1's size as a query reports it (`size_after`) and as its info reports it, and
 * D1's reads and writes of the last 24 hours. Prints one JSON object (numbers and names, nothing secret) and exits 1 when
 * something needs Philip, on the conditions the Worker's alert lines name (`src/healthRules.ts`; the Worker's hourly check
 * judges what it sees itself by the same rules and mails Philip, docs/connector.md › Deploying › Alerts):
 *   invite_unset, pepper_unset   the secret is missing: no link can be made, or every request is 503
 *   size_unknown                 a query's meta has no size_after: the Worker refuses every new link
 *   connector_full               size_after past 400 MB or 3,000 links: new links stop
 *   links_today                  300 links made this UTC day: new links stop until 00:00 UTC
 *   writes_near_limit            80,000 of D1 Free's 100,000 rows written in 24 h (reads: 4,000,000 of 5,000,000)
 *   unexpected_links             with --expect-links n: more links than n (phase 3: the deploy script passes the links that were
 *                                there before its e2e, such as Philip's demo link; only he and the deploy agent have the invite)
 * and a warning at 80 % of each cap. The warning usage_unreadable says D1's 24-hour sums didn't come: `d1 info` failed, or
 * reported no read at all, which is what it does when Cloudflare's analytics refuse the login (the hourly sweep always reads);
 * writes_near_limit and reads_near_limit can't fire then. Exit 2: wrangler failed, so nothing can be said.
 *
 * With --relay (once the sync relay is live and its database bound as RELAY, docs/relay.md › Going live) it reads the relay's day,
 * totals and brake too and judges them by the rules the Worker's hourly check uses (`judgeRelay`): relay_budget_half and
 * relay_creations_day as warnings, the brake step in force (relay_new_paused, relay_writes_paused, relay_off) as an alert; and
 * D1's 24-hour sums become both databases', since the free limit is the account's.
 *
 *   node apps/connector/scripts/health.mjs [--expect-links <n>] [--relay]
 *   node apps/connector/scripts/health.mjs --local --persist-to <dir> [--expect-links <n>] [--relay]   a local D1: counts only
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
// The limits the Worker enforces, from the file that enforces them (Node strips the types of both files).
import { FULL_BYTES, LINKS_PER_DAY, MAX_LINKS } from "../../../packages/connector/src/app/capacity.ts";
import { judge, judgeRelay } from "../src/healthRules.ts";
import { BUDGETS, brakeStep } from "../../../packages/relay/src/server/budgets.ts";

const DATABASE = "studium-autopilot-connector";
const RELAY_DATABASE = "studium-autopilot-relay";
/** The relay's UTC day as its Worker counts it (`ledger.ts`), with the PUTs and bytes of its totals row and the brake. */
const RELAY_SQL = `SELECT d.requests, d.unauthenticated, d.rows_read, d.rows_written, d.r2_reads, d.r2_lists, d.creations, t.bytes,
  d.open_requests, d.open_rows_read, d.open_rows_written, d.open_r2_reads,
  CASE WHEN t.put_day = strftime('%Y-%m-%d', 'now') THEN t.puts ELSE 0 END AS puts,
  CASE WHEN t.put_day = strftime('%Y-%m-%d', 'now') THEN t.open_puts ELSE 0 END AS open_puts, b.step, b.until, b.reasons
  FROM relay_totals t JOIN relay_brake b ON b.id = 1 LEFT JOIN relay_day d ON d.day = strftime('%Y-%m-%d', 'now') WHERE t.id = 1`;
const LIMITS = {
  maxLinks: MAX_LINKS,
  linksPerDay: LINKS_PER_DAY,
  fullBytes: FULL_BYTES,
  writesPerDay: 100_000,
  readsPerDay: 5_000_000,
};

const connector = join(dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = join(connector, "..", "..", "node_modules", "wrangler", "bin", "wrangler.js");
const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? (args[args.indexOf(name) + 1] ?? "") : null);
const local = args.includes("--local");
const expectLinks = option("--expect-links");
const withRelay = args.includes("--relay");

/** The relay's findings from its row, split as the mail's kinds are: a brake step is an alert, the rest warnings. */
function relayFindings(row) {
  const counts = {
    requests: row.requests ?? 0,
    rowsWritten: row.rows_written ?? 0,
    rowsRead: row.rows_read ?? 0,
    classA: (row.puts ?? 0) + (row.r2_lists ?? 0),
    classB: row.r2_reads ?? 0,
    bytes: row.bytes ?? 0,
    creations: row.creations ?? 0,
  };
  const open = {
    requests: row.open_requests ?? 0,
    rowsWritten: row.open_rows_written ?? 0,
    rowsRead: row.open_rows_read ?? 0,
    classA: row.open_puts ?? 0,
    classB: row.open_r2_reads ?? 0,
  };
  const own = brakeStep(counts, open);
  const held = row.until > now ? row.step : 0;
  const [step, reasons] = held >= own.step ? [held, row.reasons] : [own.step, own.reasons.join(",")];
  const findings = judgeRelay({
    counts: { ...counts, unauthenticated: row.unauthenticated ?? 0 },
    budgets: { ...BUDGETS },
    step,
    reasons,
  });
  const isStep = (finding) => ["relay_new_paused", "relay_writes_paused", "relay_off"].includes(finding.name);
  return { counts, alerts: findings.filter(isStep), warnings: findings.filter((finding) => !isStep(finding)) };
}

/** wrangler's JSON answer: stdout from its first `[` or `{` (it may print a banner before). */
function run(...command) {
  const out = execFileSync(process.execPath, [wrangler, ...command], {
    cwd: connector,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
  });
  const start = out.search(/^[[{]/m);
  if (start < 0) throw new Error(`no JSON from wrangler ${command.slice(0, 2).join(" ")}`);
  return JSON.parse(out.slice(start));
}

const now = Date.now();
const report = {
  checked_at: new Date(now).toISOString(),
  where: local ? "local" : "cloudflare",
  alerts: [],
  warnings: [],
  numbers: {},
};

try {
  const target = local ? ["--local", "--persist-to", option("--persist-to") ?? ""] : ["--remote"];
  const sql =
    "SELECT links, links_today, link_day, clients, registrations, registration_day, (SELECT COUNT(*) FROM links) AS links_counted, (SELECT COUNT(*) FROM grants) AS grants FROM totals";
  const [answer] = run("d1", "execute", "DB", "--env=", ...target, "--json", "--command", sql);
  const totals = answer?.results?.[0] ?? {};
  const sizeAfter = typeof answer?.meta?.size_after === "number" ? answer.meta.size_after : null;
  Object.assign(report.numbers, totals, { size_after: sizeAfter });
  if (local && sizeAfter === null)
    report.numbers.size_after_note = "the local CLI reports no size_after; the Worker's binding and D1's API do";

  let secrets = null;
  let usage = null;
  if (!local) {
    secrets = run("secret", "list", "--env=", "--format", "json").map((secret) => secret.name);
    report.numbers.secrets = secrets;
    try {
      const info = run("d1", "info", DATABASE, "--json");
      for (const key of [
        "database_size",
        "rows_written_24h",
        "rows_read_24h",
        "write_queries_24h",
        "read_queries_24h",
        "num_tables",
        "jurisdiction",
      ])
        report.numbers[key] = info[key] ?? null;
      if (sizeAfter !== null && typeof info.database_size === "number")
        report.numbers.size_after_minus_info = sizeAfter - info.database_size;
      usage = { rowsWritten: info.rows_written_24h ?? 0, rowsRead: info.rows_read_24h ?? 0 };
      if (withRelay) {
        const relayInfo = run("d1", "info", RELAY_DATABASE, "--json");
        report.numbers.relay_rows_written_24h = relayInfo.rows_written_24h ?? null;
        report.numbers.relay_rows_read_24h = relayInfo.rows_read_24h ?? null;
        usage = {
          rowsWritten: usage.rowsWritten + (relayInfo.rows_written_24h ?? 0),
          rowsRead: usage.rowsRead + (relayInfo.rows_read_24h ?? 0),
        };
      }
    } catch (error) {
      // Its 24-hour sums come from Cloudflare's GraphQL analytics, which the OAuth login may not reach: the rest still counts.
      // (When GraphQL refuses, `d1 info` mostly answers anyway, with zeros: `judge` reads those as unreadable.)
      report.warnings.push({ name: "usage_unreadable", error: String(error?.message ?? error).split(/\r?\n/)[0] });
    }
  }
  const { alerts, warnings } = judge(
    { totals, sizeAfter, secrets, usage, expectLinks: expectLinks === null ? null : Number(expectLinks), now },
    LIMITS,
  );
  report.alerts = alerts;
  report.warnings.push(...warnings);
  if (withRelay) {
    const [relayAnswer] = run("d1", "execute", "RELAY", "--env=", ...target, "--json", "--command", RELAY_SQL);
    const relay = relayFindings(relayAnswer?.results?.[0] ?? {});
    report.numbers.relay = relay.counts;
    report.alerts.push(...relay.alerts);
    report.warnings.push(...relay.warnings);
  }
} catch (error) {
  report.error = String(error?.message ?? error).split("\n")[0];
  console.log(JSON.stringify(report, null, 2));
  process.exit(2);
}

console.log(JSON.stringify(report, null, 2));
process.exit(report.alerts.length > 0 ? 1 : 0);
