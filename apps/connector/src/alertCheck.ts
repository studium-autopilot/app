/**
 * The Worker's own health check, run by both crons after the janitor (docs/connector.md › Deploying › Alerts): what `health.mjs`
 * checks that the Worker can see itself, judged by the same rules (`healthRules.ts`), so a quiet connector is checked too, not
 * only one whose requests hit a cap. It sees its secrets (and, stricter than their names, whether they are 32 bytes), `totals`,
 * the links counted and D1's `size_after`; not D1's 24-hour reads and writes, which only Cloudflare's analytics have.
 *
 * Besides the alerts and warnings it mails two notices: `ready`, once per deployed version (its first check proves the channel
 * after each deploy or secret change), and `weekly`, so a week without a mail means the channel broke. Every run of Berlin's
 * Monday, hourly or daily, finds `weekly` due and the gate's six-day hold lets one through: a send that fails, a gate D1 refused
 * or a run Cloudflare skipped is made up by a later run that day.
 */
import { FULL_BYTES, LINKS_PER_DAY, MAX_LINKS, STATUS_ALERT_MS, STATUS_OFF_MS } from "@studium-autopilot/connector";
import { toBerlin, weekday } from "@studium-autopilot/core";
import { deliver, type MailDeps, type Origin } from "./alertMail";
import type { Numbers } from "./alertText";
import { statusCheckedAt } from "./attestStatus";
import type { D1Database } from "./d1Store";
import { judge, secretFindings, statusFindings, type Finding, type Reading } from "./healthRules";

/** D1 Free's rows a day, for the rules' warnings; the Worker can't read its usage, so they never apply here. */
const LIMITS = {
  maxLinks: MAX_LINKS,
  linksPerDay: LINKS_PER_DAY,
  fullBytes: FULL_BYTES,
  writesPerDay: 100_000,
  readsPerDay: 5_000_000,
};
/** `health.mjs`'s query, without what the rules don't read. The count reads every link: at most 3,000 rows a run, 75,000 a day. */
const TOTALS = "SELECT links, links_today, link_day, (SELECT COUNT(*) FROM links) AS links_counted FROM totals";

export interface CheckInput {
  db: D1Database;
  /** The secrets the Worker has, valid: `PEPPER`, `INVITE`. */
  secrets: string[];
  /** The deployed version's id (`CF_VERSION_METADATA`); null: no `ready` mail. */
  version: string | null;
  origin: Exclude<Origin, "request">;
  now: number;
  /** Findings of the same run from elsewhere (the sync relay's, `relayHealth.ts`), mailed with these. */
  extra?: Finding[];
  /** `android-key`'s switch is on: its status list's age is checked too (one more read). */
  attestStatus?: boolean;
}

type Read = { kind: "read"; totals: Reading["totals"]; sizeAfter: number | null } | { kind: "refused" };

async function readTotals(db: D1Database): Promise<Read> {
  try {
    const { results, meta } = await db.prepare(TOTALS).all<Reading["totals"]>();
    const row = results[0];
    if (row === undefined) return { kind: "refused" };
    return { kind: "read", totals: row, sizeAfter: typeof meta?.size_after === "number" ? meta.size_after : null };
  } catch {
    return { kind: "refused" };
  }
}

/** What the check found: the rules' alerts and warnings, `d1_unavailable` when D1 couldn't be read, and the notices due. */
export async function healthFindings(input: CheckInput): Promise<{ findings: Finding[]; numbers: Numbers | null }> {
  const read = await readTotals(input.db);
  const found: Finding[] = [];
  let numbers: Numbers | null = null;
  if (read.kind === "read") {
    const { alerts, warnings } = judge(
      {
        totals: read.totals,
        sizeAfter: read.sizeAfter,
        secrets: input.secrets,
        usage: null,
        expectLinks: null,
        now: input.now,
      },
      LIMITS,
    );
    found.push(...alerts, ...warnings);
    const today = Math.floor(input.now / 86_400_000);
    numbers = {
      links: read.totals.links,
      linksToday: read.totals.link_day === today ? read.totals.links_today : 0,
      sizeAfter: read.sizeAfter,
    };
    // A D1 that refuses this read too is `d1_unavailable`'s, said once.
    if (input.attestStatus)
      found.push(
        ...(await statusCheckedAt(input.db).then(
          (at) => statusFindings(at, input.now, STATUS_ALERT_MS, STATUS_OFF_MS),
          (): Finding[] => [],
        )),
      );
  } else {
    found.push({ name: "d1_unavailable" }, ...secretFindings(input.secrets));
  }
  found.push(...(input.extra ?? []));
  if (input.version !== null) found.push({ name: "ready", version: input.version });
  if (weekday(toBerlin(input.now).date) === 1) found.push({ name: "weekly" });
  return { findings: found, numbers };
}

/** The check, logged (names only) and mailed. Never rejects. */
export async function runHealthCheck(deps: MailDeps, input: CheckInput): Promise<void> {
  try {
    const { findings, numbers } = await healthFindings(input);
    const problems = findings
      .filter((finding) => finding.name !== "ready" && finding.name !== "weekly")
      .map((finding) => finding.name);
    if (problems.length > 0) deps.log({ health: problems });
    await deliver(deps, findings, input.now, input.origin, numbers);
  } catch {
    deps.log({ alert_mail: "error" });
  }
}
