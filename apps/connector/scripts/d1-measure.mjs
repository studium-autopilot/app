#!/usr/bin/env node
/**
 * The deploy's D1 measurements (docs/connector.md › Deploying › D1 measurements), run by `deploy-phase3.sh` after the e2e:
 *   writes   advisory, never a stop (D226): D1's rows written per run of each statement (`wrangler d1 insights`, the last day)
 *            beside Miniflare's for the same requests (`e2e/writes.e2e.ts`, made here), compared by `d1Rules.ts`. Insights
 *            left statements out and counted others more often than the Worker ran them, so its numbers measure no write count;
 *            Limits' tables stay on Miniflare's.
 *   size     whether a query's meta reports `size_after` (the Worker refuses new links without it), and that it lies within
 *            `sizeTolerance` (`d1Rules.ts`: four pages or 1 %) of the size `wrangler d1 info` reports right after; and once
 *            more with the reclaim probe's rows in (about 1.1 MB more, `compareFilled`), where four pages are no longer a
 *            quarter of the size.
 *   reclaim  whether deleted rows give their space back: a scratch table `phase3_probe` gets 1,000 rows of 1,000 bytes, which are
 *            deleted and the table dropped, with `size_after` after each step (about 2,000 rows written, 2 % of a day). If the
 *            space stays, Limits' sums are high-water marks.
 * Sizes come only from `size_after`: D1 refuses `PRAGMA page_count` (SQLITE_AUTH, locally as on Cloudflare), and the local CLI
 * reports no `size_after`, so a dry run runs the probe's statements but measures no size.
 * Writes <out>/d1-measure.json and prints a summary, the write comparison as ADVISORY lines (`advisory` in the JSON: a count
 * that differs, a statement not in insights after 8 minutes, insights refused or answering in a shape `readInsights` doesn't
 * know, or the comparison failing in any other way). Exit 4 when size_after is missing (the Worker refuses every new link);
 * exit 1 when it lies beyond the tolerance of d1 info's size or the reclaim probe fails; exit 3 when nothing is wrong but `d1
 * info` failed, gave no size, or hadn't caught up with the probe's rows after four asks, so size_after wasn't compared with D1's
 * own, at rest or with those rows in; the write comparison changes none of them. After 1 and 3 the deployed version stays
 * (docs/connector.md › Deploying › If step 7 stops); after 4 Philip decides.
 *
 *   node apps/connector/scripts/d1-measure.mjs --out <dir>
 *   node apps/connector/scripts/d1-measure.mjs --local --persist-to <dir> --out <dir>   the dry run: no insights, no sizes
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { allListed, compareFilled, compareSizes, compareWrites, readInsights, writing } from "./d1Rules.ts";

const DATABASE = "studium-autopilot-connector";
const connector = join(dirname(fileURLToPath(import.meta.url)), "..");
const modules = join(connector, "..", "..", "node_modules");
const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? (args[args.indexOf(name) + 1] ?? "") : null);
const local = args.includes("--local");
const out = option("--out") ?? ".";
const target = local ? ["--local", "--persist-to", option("--persist-to") ?? ""] : ["--remote"];

function wrangler(...command) {
  const text = execFileSync(process.execPath, [join(modules, "wrangler", "bin", "wrangler.js"), ...command], {
    cwd: connector,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
  });
  const start = text.search(/^[[{]/m);
  if (start < 0) throw new Error(`no JSON from wrangler ${command.slice(0, 2).join(" ")}`);
  return JSON.parse(text.slice(start));
}

/** One statement on the connector's D1: its rows and meta, or the error's first line (D1 refuses some PRAGMAs). */
function execute(sql) {
  try {
    const [answer] = wrangler("d1", "execute", "DB", "--env=", ...target, "--json", "--command", sql);
    return { results: answer.results, meta: answer.meta };
  } catch (error) {
    return {
      error:
        String(error.stderr ?? error.message)
          .split("\n")
          .find((line) => line.trim()) ?? "failed",
    };
  }
}

/** The database's size after a read (`size_after`), null where it isn't reported. */
const size = () => ({ size_after: execute("SELECT COUNT(*) AS n FROM totals").meta?.size_after ?? null });

const report = {
  measured_at: new Date().toISOString(),
  where: local ? "local" : "cloudflare",
  problems: [],
  unmeasured: [],
  advisory: [],
};

/**
 * The write comparison (`report.writes`, advisory lines). Advice only (D226): whatever goes wrong in it, a refusal, an answer of a
 * shape it doesn't know or a failure of its own, is a line of advice, and the size and the space are measured all the same.
 */
async function measureWrites() {
  // Miniflare's counts for the e2e's requests.
  const referenceFile = join(out, "d1-writes-miniflare.json");
  execFileSync(process.execPath, [join(modules, "vitest", "vitest.mjs"), "run", "--config", "e2e/vitest.config.ts"], {
    cwd: connector,
    stdio: "ignore",
    env: { ...process.env, E2E_STEP: "writes", E2E_WRITES: referenceFile },
  });
  const reference = JSON.parse(readFileSync(referenceFile, "utf8"));
  if (local) return void (report.writes = "skipped: D1's query insights exist only on Cloudflare");
  // Analytics lag a few minutes: wait until every statement that writes has shown up, at most 8 minutes.
  let insights = [];
  let unread = null;
  for (let attempt = 0; attempt < 17; attempt++) {
    let answer;
    try {
      answer = wrangler(
        "d1",
        "insights",
        DATABASE,
        "--json",
        "--sort-by",
        "writes",
        "--limit",
        "200",
        "--time-period",
        "1d",
      );
    } catch (error) {
      // D1's analytics answer through Cloudflare's GraphQL API, which may refuse a login: wrangler's OAuth login has no
      // analytics scope (it answered on 22.11.2026, docs/connector.md › Deploying › D1 measurements).
      // eslint-disable-next-line no-control-regex -- wrangler colours its errors even into a pipe
      const text = String(error.stderr ?? error.message).replace(/\x1b\[[0-9;]*m/g, "");
      unread = `refused: ${
        text
          .split(/\r?\n/)
          .find((line) => /error/i.test(line))
          ?.replace(/^\s*X \[ERROR\]\s*/, "") ?? "no answer"
      }`;
      break;
    }
    const read = readInsights(answer);
    if (!read.ok) {
      unread = `answered in a shape the comparison doesn't know: ${read.problem}`;
      break;
    }
    insights = read.rows;
    if (allListed(reference, insights)) break;
    await sleep(30_000);
  }
  if (unread !== null) {
    report.advisory.push(`d1 insights ${unread}`);
    report.writes = `unmeasured: ${writing(reference).length} statements, d1 insights ${unread.split(":")[0]}`;
    return;
  }
  const { rows, advisory } = compareWrites(reference, insights);
  report.writes = rows;
  report.advisory.push(...advisory);
  writeFileSync(join(out, "d1-insights.json"), JSON.stringify(insights, null, 2));
}

try {
  await measureWrites();
} catch (error) {
  report.advisory.push(`the write comparison failed: ${String(error?.message ?? error).split(/\r?\n/)[0]}`);
  report.writes = "unmeasured: the write comparison failed";
}

const before = size();
report.size = { ...before };
let sizeMissing = false;
if (!local) {
  let info;
  try {
    info = wrangler("d1", "info", DATABASE, "--json").database_size;
    report.size.info_database_size = info ?? null;
  } catch (error) {
    report.unmeasured.push(`d1 info failed: ${String(error.message).split(/\r?\n/)[0]}`);
  }
  if (before.size_after === null) {
    sizeMissing = true;
    report.problems.push("size_after missing: the Worker refuses every new link (size_unknown)");
  } else if (report.unmeasured.length === 0) {
    const check = compareSizes(before.size_after, info);
    report.size.comparison = check;
    if (check.kind === "no_size")
      report.unmeasured.push(`d1 info gave no database_size (${JSON.stringify(info ?? null)})`);
    if (check.kind === "beyond")
      report.problems.push(
        `size_after ${before.size_after} and d1 info's ${info} are ${check.apart} bytes apart, more than the ${check.allowed} allowed: the Worker's 400 MB check reads another size than D1 reports`,
      );
  }
}

const steps = [
  ["create", "CREATE TABLE IF NOT EXISTS phase3_probe (id INTEGER PRIMARY KEY, pad TEXT NOT NULL)"],
  [
    "insert 1,000 rows of 1,000 bytes",
    "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1000) INSERT INTO phase3_probe (pad) SELECT hex(randomblob(500)) FROM n",
  ],
  ["delete them", "DELETE FROM phase3_probe"],
  ["drop the table", "DROP TABLE phase3_probe"],
];
/**
 * The sizes once more with the probe's rows in (`compareFilled`): at today's size the tolerance's four pages would let a
 * size_after a fifth off pass. While d1 info still reports about its size from before the insert, it is asked again, at most
 * four times 10 s apart; then that comparison is unmeasured, not wrong.
 */
async function compareAtFilled(filled) {
  const start = { sizeAfter: before.size_after, info: report.size.info_database_size };
  if (local || typeof filled !== "number" || typeof start.sizeAfter !== "number" || typeof start.info !== "number")
    return;
  let info;
  let check = { kind: "lagging" };
  for (let attempt = 0; attempt < 4 && check.kind === "lagging"; attempt++) {
    if (attempt > 0) await sleep(10_000);
    try {
      info = wrangler("d1", "info", DATABASE, "--json").database_size;
    } catch (error) {
      return void report.unmeasured.push(
        `d1 info failed at the probe's filled state: ${String(error.message).split(/\r?\n/)[0]}`,
      );
    }
    check = compareFilled(start, filled, info);
  }
  report.size.filled = { size_after: filled, info_database_size: info ?? null, comparison: check };
  if (check.kind === "lagging")
    report.unmeasured.push(
      `d1 info still gave ${info}, about its size before the probe's insert, 30 s after it (size_after ${filled}): not compared at the filled state`,
    );
  if (check.kind === "no_size")
    report.unmeasured.push(
      `d1 info gave no database_size at the probe's filled state (${JSON.stringify(info ?? null)})`,
    );
  if (check.kind === "beyond")
    report.problems.push(
      `with the probe's rows in, size_after ${filled} and d1 info's ${info} are ${check.apart} bytes apart, more than the ${check.allowed} allowed: the Worker's 400 MB check reads another size than D1 reports`,
    );
}

report.reclaim = [{ step: "before", ...before }];
for (const [index, [step, sql]] of steps.entries()) {
  const done = execute(sql);
  if (done.error) report.problems.push(`reclaim probe, ${step}: ${done.error}`);
  report.reclaim.push({
    step,
    rows_written: done.meta?.rows_written ?? null,
    size_after_of_statement: done.meta?.size_after ?? null,
    ...size(),
  });
  // After the insert, before the delete.
  if (index === 1 && !done.error) await compareAtFilled(report.reclaim.at(-1).size_after);
}
const [start, , filled, emptied, dropped] = report.reclaim.map((row) => row.size_after);
const measured = [start, filled, emptied, dropped].every((value) => typeof value === "number");
const grown = measured ? filled - start : null;
report.reclaim_summary = measured
  ? {
      grown_by: grown,
      given_back_after_delete: filled - emptied,
      given_back_after_drop: filled - dropped,
      verdict: !(grown > 0)
        ? "no growth measured"
        : filled - dropped >= 0.9 * grown
          ? "space comes back"
          : "space stays: Limits' sums are high-water marks",
    }
  : { verdict: "not measured: no size_after (the statements ran)" };
if (!local && !measured) report.problems.push("reclaim probe: no size_after to measure with");

writeFileSync(join(out, "d1-measure.json"), JSON.stringify(report, null, 2));
if (Array.isArray(report.writes)) {
  const same = report.writes.filter((row) => row.d1_per_run === row.miniflare_per_run).length;
  const missing = report.writes.filter((row) => row.d1_per_run === null).length;
  console.log(
    `  writes, advisory (insights measure no write count; no stop): ${report.writes.length} statements, ${same} as on Miniflare, ${report.writes.length - same - missing} apart, ${missing} not in insights`,
  );
} else if (typeof report.writes === "string") console.log(`  writes, advisory: ${report.writes}`);
const within = (check) =>
  check?.kind === "within" ? ` (${check.apart} bytes apart, up to ${check.allowed} allowed)` : "";
console.log(
  `  size: size_after ${before.size_after ?? (local ? "not reported by the local CLI" : "NOT REPORTED")}${report.size.info_database_size !== undefined ? `, d1 info ${report.size.info_database_size}${within(report.size.comparison)}` : ""}`,
);
const withRows = report.size.filled;
if (withRows)
  console.log(
    `  size with the probe's rows in: size_after ${withRows.size_after}, d1 info ${withRows.info_database_size}${within(withRows.comparison)}`,
  );
console.log(`  reclaim: ${grown === null ? "" : `grew ${grown} bytes, `}${report.reclaim_summary.verdict}`);
for (const problem of report.problems) console.log(`  PROBLEM ${problem}`);
for (const gap of report.unmeasured) console.log(`  UNMEASURED ${gap}`);
for (const note of report.advisory) console.log(`  ADVISORY ${note}`);
// The write comparison is advisory (`d1Rules.ts`): only the size and the space decide.
process.exit(sizeMissing ? 4 : report.problems.length > 0 ? 1 : report.unmeasured.length > 0 ? 3 : 0);
