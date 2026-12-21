/**
 * The connector's state, judged: the conditions the Worker's alert lines name, from D1's state instead of a request that hit
 * them, with a warning at 80 % of each cap. Both readers use it: `scripts/health.mjs` with what wrangler reads (D1's 24 hours
 * too), and the Worker's hourly check with what it sees itself (`alertCheck.ts`). Below them, the sync relay's rules (design
 * §3a): the account's shared free limits as Cloudflare's analytics report them (`judgeAccount`, layer 2) and the relay's own
 * budget as it counts it (`judgeRelay`, layer 1). Pure and without imports, so a test holds it to
 * the Worker's own limits (`healthRules.test.ts`) and Node runs it from the script with its types stripped.
 */

export interface Limits {
  maxLinks: number;
  linksPerDay: number;
  fullBytes: number;
  /** D1 Free's rows a day. */
  writesPerDay: number;
  readsPerDay: number;
}

export interface Reading {
  /** `totals` and two counts, as `health.mjs`'s query returns them; days are UTC day numbers (ms / 86,400,000). */
  totals: { links: number; links_today: number; link_day: number; links_counted: number };
  /** A read's `meta.size_after`, null when D1 reported none. */
  sizeAfter: number | null;
  /** The Worker's secret names; null when not read (a local run). */
  secrets: string[] | null;
  /** `wrangler d1 info`'s 24-hour sums, a missing one as 0; null when not read. */
  usage: { rowsWritten: number; rowsRead: number } | null;
  /** With phase 3's demo only: the links there may be (the deploy script's count before its e2e); null: not checked. */
  expectLinks: number | null;
  now: number;
}

export type Finding = { name: string } & Record<string, number | string>;

const WARN = 0.8;
const DAY_MS = 86_400_000;

/** The secrets the Worker needs, by the names it has: also when D1 can't be read. */
export function secretFindings(secrets: string[]): Finding[] {
  return [
    ...(secrets.includes("INVITE") ? [] : [{ name: "invite_unset" }]),
    ...(secrets.includes("PEPPER") ? [] : [{ name: "pepper_unset" }]),
  ];
}

export function judge(reading: Reading, limits: Limits): { alerts: Finding[]; warnings: Finding[] } {
  const alerts: Finding[] = [];
  const warnings: Finding[] = [];
  const check = (value: number, cap: number, alert: Finding, warning: Finding) => {
    if (value >= cap) alerts.push(alert);
    else if (value >= WARN * cap) warnings.push(warning);
  };
  const { totals, sizeAfter } = reading;

  if (reading.secrets !== null) alerts.push(...secretFindings(reading.secrets));
  if (sizeAfter === null) {
    if (reading.secrets !== null) alerts.push({ name: "size_unknown" });
  } else {
    check(
      sizeAfter,
      limits.fullBytes,
      { name: "connector_full", bytes: sizeAfter },
      { name: "connector_filling", bytes: sizeAfter, full_at: limits.fullBytes },
    );
  }
  check(
    totals.links,
    limits.maxLinks,
    { name: "connector_full", links: totals.links },
    { name: "links_filling", links: totals.links, full_at: limits.maxLinks },
  );
  const today = Math.floor(reading.now / DAY_MS);
  const madeToday = totals.link_day === today ? totals.links_today : 0;
  check(
    madeToday,
    limits.linksPerDay,
    { name: "links_today", links: madeToday },
    { name: "links_today_filling", links: madeToday, stop_at: limits.linksPerDay },
  );
  if (reading.expectLinks !== null && totals.links_counted > reading.expectLinks) {
    alerts.push({ name: "unexpected_links", links: totals.links_counted, expected: reading.expectLinks });
  }
  if (totals.links_counted !== totals.links)
    warnings.push({ name: "links_count_drift", counted: totals.links_counted, totals: totals.links });
  if (reading.usage !== null && reading.usage.rowsRead === 0) {
    // The hourly sweep reads the totals row every hour, so a day without a read means the analytics didn't answer: `wrangler d1
    // info` reports 0 instead of failing when Cloudflare's GraphQL refuses the login, and D1's day can't be judged.
    warnings.push({ name: "usage_unreadable", rows_read_24h: 0 });
  } else if (reading.usage !== null) {
    check(
      reading.usage.rowsWritten,
      WARN * limits.writesPerDay,
      { name: "writes_near_limit", rows_written_24h: reading.usage.rowsWritten, limit: limits.writesPerDay },
      { name: "writes_rising", rows_written_24h: reading.usage.rowsWritten },
    );
    check(
      reading.usage.rowsRead,
      WARN * limits.readsPerDay,
      { name: "reads_near_limit", rows_read_24h: reading.usage.rowsRead, limit: limits.readsPerDay },
      { name: "reads_rising", rows_read_24h: reading.usage.rowsRead },
    );
  }
  return { alerts, warnings };
}

/**
 * `android-key`'s status list (`attestStatus.ts`), while its switch is on: `attest_status_stale` once the last successful check is
 * `alertAfterMs` old or there never was one, with its age in days and when the kind goes off.
 */
export function statusFindings(
  checkedAt: number | null,
  now: number,
  alertAfterMs: number,
  offAfterMs: number,
): Finding[] {
  if (checkedAt !== null && now - checkedAt < alertAfterMs) return [];
  const off = { off_after_days: offAfterMs / DAY_MS };
  return [
    checkedAt === null
      ? { name: "attest_status_stale", ...off }
      : { name: "attest_status_stale", days: Math.floor((now - checkedAt) / DAY_MS), ...off },
  ];
}

/**
 * Cloudflare's free limits the connector and the relay share (layer 2, design §3a): requests and D1's rows a UTC day, D1's and
 * R2's storage, and R2's operations a month, judged over the last 31 days. As Cloudflare's GraphQL Analytics API reports them
 * (`analytics.ts`), for the whole account.
 */
export interface AccountUsage {
  requests: number;
  d1RowsRead: number;
  d1RowsWritten: number;
  d1Bytes: number;
  /** The largest database's bytes: D1 refuses writes to a database past its own limit, whatever the account's total. */
  d1DatabaseBytes: number;
  r2Bytes: number;
  r2ClassA: number;
  r2ClassB: number;
}

export const FREE_LIMITS: AccountUsage = {
  requests: 100_000,
  d1RowsRead: 5_000_000,
  d1RowsWritten: 100_000,
  d1Bytes: 5_000_000_000,
  d1DatabaseBytes: 500_000_000,
  r2Bytes: 10_000_000_000,
  r2ClassA: 1_000_000,
  r2ClassB: 10_000_000,
};

/** The limits that reset at 00:00 UTC, whose day can be projected; the rest are stored or a month's. */
const DAILY: readonly (keyof AccountUsage)[] = ["requests", "d1RowsRead", "d1RowsWritten"];
/** The names a shared limit goes by in a finding and the brake's reasons. */
export const SHARED_NAMES: Record<keyof AccountUsage, string> = {
  requests: "requests",
  d1RowsRead: "d1_rows_read",
  d1RowsWritten: "d1_rows_written",
  d1Bytes: "d1_bytes",
  d1DatabaseBytes: "d1_database_bytes",
  r2Bytes: "r2_bytes",
  r2ClassA: "r2_class_a",
  r2ClassB: "r2_class_b",
};

/** The relay's own share of the day (layer 1), named beside a shared limit; null when the relay is off. */
export type RelayShare = Partial<Record<keyof AccountUsage, number>>;

/**
 * Layer 2: `free_half` when any shared limit is at half or more (each such limit with its value, its limit, the relay's share and,
 * for a day's limit, the projection to 00:00 UTC at the pace so far), and the brake step the shares call for: 1 at 70 % of any,
 * 2 at 85 % of any, 3 at 95 % of the requests or either of D1's rows. The relay's routes only: the connector is never braked.
 */
export function judgeAccount(
  usage: AccountUsage,
  limits: AccountUsage,
  now: number,
  relay: RelayShare | null,
): { findings: Finding[]; step: 0 | 1 | 2 | 3; reasons: string[] } {
  const keys = Object.keys(limits) as (keyof AccountUsage)[];
  const share = (key: keyof AccountUsage) => usage[key] / limits[key];
  const half = keys.filter((key) => share(key) >= 0.5);
  const findings: Finding[] = [];
  if (half.length > 0) {
    const sinceMidnight = Math.max(60_000, now - Math.floor(now / DAY_MS) * DAY_MS);
    const finding: Finding = { name: "free_half" };
    for (const key of half) {
      const name = SHARED_NAMES[key];
      finding[name] = usage[key];
      finding[`${name}_limit`] = limits[key];
      if (DAILY.includes(key)) finding[`${name}_projected`] = Math.round((usage[key] * DAY_MS) / sinceMidnight);
      const own = relay?.[key];
      if (own !== undefined) finding[`relay_${name}`] = own;
    }
    findings.push(finding);
  }
  const at = (fraction: number, among: readonly (keyof AccountUsage)[] = keys) =>
    among.filter((key) => share(key) >= fraction).map((key) => SHARED_NAMES[key]);
  const off = at(0.95, ["requests", "d1RowsRead", "d1RowsWritten"]);
  if (off.length > 0) return { findings, step: 3, reasons: off };
  if (at(0.85).length > 0) return { findings, step: 2, reasons: at(0.85) };
  return at(0.7).length > 0 ? { findings, step: 1, reasons: at(0.7) } : { findings, step: 0, reasons: [] };
}

/** The relay's day (layer 1) as `@studium-autopilot/relay/server` keeps it: its counts and budgets by name, and the brake row. */
export interface RelayState {
  counts: Record<string, number>;
  budgets: Record<string, number>;
  /** The step in force now: the brake row's while it holds, or the one the counts call for. */
  step: number;
  reasons: string;
}

const STEP_KINDS = ["", "relay_new_paused", "relay_writes_paused", "relay_off"];

/** Layer 1: `relay_budget_half` at half of any relay budget, `relay_creations_day` at half the day's creations, and the step in force. */
export function judgeRelay(state: RelayState): Finding[] {
  const findings: Finding[] = [];
  const half = Object.keys(state.budgets).filter(
    (name) => name !== "creations" && (state.counts[name] ?? 0) >= 0.5 * (state.budgets[name] ?? Infinity),
  );
  if (half.length > 0) {
    const finding: Finding = { name: "relay_budget_half" };
    for (const name of half)
      Object.assign(finding, { [name]: state.counts[name] ?? 0, [`${name}_budget`]: state.budgets[name] ?? 0 });
    findings.push(finding);
  }
  const creations = state.counts.creations ?? 0;
  if (creations >= 0.5 * (state.budgets.creations ?? Infinity))
    findings.push({ name: "relay_creations_day", creations, budget: state.budgets.creations ?? 0 });
  const kind = STEP_KINDS[state.step];
  if (kind) findings.push({ name: kind, step: state.step, reasons: state.reasons });
  return findings;
}
