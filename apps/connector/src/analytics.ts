/**
 * The account's usage as Cloudflare counts it (design §3a, layer 2), from its GraphQL Analytics API: today's Worker requests (every
 * script), D1's rows read and written today and its stored bytes (every database), R2's stored bytes and its operations of the
 * last 31 days (every bucket), Class A and B told apart by their action. One request an hour from the hourly cron, with a
 * read-only token Philip makes (D492): the Worker secret `CF_ANALYTICS_TOKEN`, beside the account's id in `CF_ACCOUNT_ID`.
 * Without either, nothing is asked. The query names the datasets as Cloudflare documents them; that they answer as read here is
 * unverified until the token exists (docs/relay.md › Going live), so any other answer is `failed`, never a guess.
 *
 * What the first answer with the token must settle (R7, docs/relay.md › Going live):
 * 1. `r2StorageAdaptiveGroups` is filtered by `date` here like D1's datasets; R2's docs filter it by `datetime_geq`/`datetime_leq`.
 * 2. R2's operations are asked over 31 days, which may be past the range Cloudflare keeps or allows for that dataset.
 * 3. `DeleteObjects` (a multi-delete, which the relay's deletions send) counts as free; R2's pricing page names only `DeleteObject`.
 *    If it is Class A, the relay's share of Class A is undercounted here (its own count in `relay_day` doesn't include deletes).
 * 4. Each action name in `CLASS_B` and `FREE` is as the dataset reports it (an unknown one counts as Class A).
 */
import type { AccountUsage } from "./healthRules";
import { readCapped } from "./outbound";

export const GRAPHQL = "https://api.cloudflare.com/client/v4/graphql";
export const ANALYTICS_TIMEOUT_MS = 10_000;
/** The answer is a few KB; past this it is no answer to the query, and isn't read whole. */
export const ANALYTICS_MAX_BYTES = 262_144;
const DAY_MS = 86_400_000;

export type AnalyticsRead =
  | { kind: "read"; usage: AccountUsage }
  | { kind: "failed"; reason: "http" | "graphql" | "shape" | "timeout" };

export interface AnalyticsCredentials {
  token: string;
  account: string;
}

/** The token and account as the Worker holds them, or null when either is missing or malformed (then nothing is asked). */
export function analyticsCredentials(env: {
  CF_ANALYTICS_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
}): AnalyticsCredentials | null {
  const token = (env.CF_ANALYTICS_TOKEN ?? "").trim();
  const account = (env.CF_ACCOUNT_ID ?? "").trim();
  return /^[A-Za-z0-9_-]{20,200}$/.test(token) && /^[0-9a-f]{32}$/.test(account) ? { token, account } : null;
}

export const QUERY = `query RelayUsage($account: string!, $dayStart: Time!, $now: Time!, $day: Date!, $since: Time!) {
  viewer {
    accounts(filter: { accountTag: $account }) {
      workers: workersInvocationsAdaptive(limit: 10000, filter: { datetime_geq: $dayStart, datetime_leq: $now }) { sum { requests } }
      d1: d1AnalyticsAdaptiveGroups(limit: 10000, filter: { date: $day }) { sum { rowsRead rowsWritten } }
      d1Storage: d1StorageAdaptiveGroups(limit: 10000, filter: { date: $day }) { max { databaseSizeBytes } dimensions { databaseId } }
      r2Storage: r2StorageAdaptiveGroups(limit: 10000, filter: { date: $day }) { max { payloadSize metadataSize } dimensions { bucketName } }
      r2Operations: r2OperationsAdaptiveGroups(limit: 10000, filter: { datetime_geq: $since, datetime_leq: $now }) { sum { requests } dimensions { actionType } }
    }
  }
}`;

/**
 * R2's reads (Class B, as R2's pricing page lists them) and its free operations; every other action counts as Class A, the dearer
 * one, so none is missed.
 */
const CLASS_B = new Set([
  "GetObject",
  "HeadObject",
  "HeadBucket",
  "UsageSummary",
  "GetBucketEncryption",
  "GetBucketLocation",
  "GetBucketCors",
  "GetBucketLifecycleConfiguration",
]);
const FREE = new Set(["DeleteObject", "DeleteObjects", "DeleteBucket", "AbortMultipartUpload"]);

const iso = (ms: number) => new Date(ms).toISOString();

/** The query's variables at `now`: today from 00:00 UTC, and R2's operations over the last 31 days. */
export function variables(account: string, now: number): Record<string, string> {
  const dayStart = Math.floor(now / DAY_MS) * DAY_MS;
  return {
    account,
    dayStart: iso(dayStart),
    now: iso(now),
    day: iso(dayStart).slice(0, 10),
    since: iso(now - 31 * DAY_MS),
  };
}

type Group = Record<string, unknown>;
const isArray = (value: unknown): value is Group[] =>
  Array.isArray(value) && value.every((one) => typeof one === "object" && one !== null);
const numberAt = (group: Group, part: string, key: string): number | null => {
  const value = (group[part] as Record<string, unknown> | undefined)?.[key];
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
};

/** The usage in a GraphQL answer's `data`, or null when any part isn't as the query asks. */
export function usageOf(data: unknown): AccountUsage | null {
  const account = (data as { viewer?: { accounts?: unknown } } | null)?.viewer?.accounts;
  if (!isArray(account) || account.length !== 1) return null;
  const parts = account[0] as Group;
  const lists = ["workers", "d1", "d1Storage", "r2Storage", "r2Operations"].map((name) => parts[name]);
  if (!lists.every(isArray)) return null;
  const [workers, d1, d1Storage, r2Storage, r2Operations] = lists as Group[][];
  const sum = (groups: Group[], part: string, key: string): number | null =>
    groups.reduce<number | null>(
      (total, group) =>
        total === null || numberAt(group, part, key) === null ? null : total + (numberAt(group, part, key) ?? 0),
      0,
    );
  const usage = {
    requests: sum(workers as Group[], "sum", "requests"),
    d1RowsRead: sum(d1 as Group[], "sum", "rowsRead"),
    d1RowsWritten: sum(d1 as Group[], "sum", "rowsWritten"),
  };
  const d1Bytes = sum(d1Storage as Group[], "max", "databaseSizeBytes");
  const d1DatabaseBytes = (d1Storage as Group[]).reduce(
    (most, group) => Math.max(most, numberAt(group, "max", "databaseSizeBytes") ?? 0),
    0,
  );
  const payload = sum(r2Storage as Group[], "max", "payloadSize");
  const metadata = sum(r2Storage as Group[], "max", "metadataSize");
  let r2ClassA = 0;
  let r2ClassB = 0;
  for (const group of r2Operations as Group[]) {
    const action = (group.dimensions as Record<string, unknown> | undefined)?.actionType;
    const requests = numberAt(group, "sum", "requests");
    if (typeof action !== "string" || requests === null) return null;
    if (CLASS_B.has(action)) r2ClassB += requests;
    else if (!FREE.has(action)) r2ClassA += requests;
  }
  if (
    usage.requests === null ||
    usage.d1RowsRead === null ||
    usage.d1RowsWritten === null ||
    d1Bytes === null ||
    payload === null ||
    metadata === null
  )
    return null;
  return {
    requests: usage.requests,
    d1RowsRead: usage.d1RowsRead,
    d1RowsWritten: usage.d1RowsWritten,
    d1Bytes,
    d1DatabaseBytes,
    r2Bytes: payload + metadata,
    r2ClassA,
    r2ClassB,
  };
}

export type Fetcher = (input: string, init: RequestInit) => Promise<Response>;

/** One POST to the GraphQL API; never throws. */
export async function readAccountUsage(
  fetcher: Fetcher,
  credentials: AnalyticsCredentials,
  now: number,
): Promise<AnalyticsRead> {
  try {
    const response = await fetcher(GRAPHQL, {
      method: "POST",
      headers: { authorization: `Bearer ${credentials.token}`, "content-type": "application/json" },
      body: JSON.stringify({ query: QUERY, variables: variables(credentials.account, now) }),
      redirect: "manual",
      signal: AbortSignal.timeout(ANALYTICS_TIMEOUT_MS),
    });
    if (response.status !== 200) {
      // Its body unread would hold the connection until the invocation ends.
      await response.body?.cancel();
      return { kind: "failed", reason: "http" };
    }
    const bytes = await readCapped(response, ANALYTICS_MAX_BYTES);
    if (bytes === null) return { kind: "failed", reason: "shape" };
    const answer = JSON.parse(new TextDecoder().decode(bytes)) as { data?: unknown; errors?: unknown };
    if (Array.isArray(answer.errors) && answer.errors.length > 0) return { kind: "failed", reason: "graphql" };
    const usage = usageOf(answer.data);
    return usage === null ? { kind: "failed", reason: "shape" } : { kind: "read", usage };
  } catch (error) {
    return {
      kind: "failed",
      reason: (error as { name?: unknown } | null)?.name === "TimeoutError" ? "timeout" : "http",
    };
  }
}
