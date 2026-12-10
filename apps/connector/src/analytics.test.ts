/**
 * Layer 2's reading of the account (`analytics.ts`) against a stubbed GraphQL API: the answer's datasets summed across scripts,
 * databases and buckets, R2's actions told apart (reads as Class B, deletes free, anything else Class A), and every answer that
 * isn't exactly that read as `failed`, never as a number. Only the GraphQL endpoint is asked, with the token, without following
 * a redirect; without the token or the account nothing is asked.
 */
import { describe, expect, it } from "vitest";
import { ANALYTICS_MAX_BYTES, analyticsCredentials, GRAPHQL, readAccountUsage, usageOf, variables, type Fetcher } from "./analytics";

const TOKEN = "test-analytics-token-not-a-secret-00000";
const ACCOUNT = "0123456789abcdef0123456789abcdef";
const NOW = Date.UTC(2026, 11, 2, 12, 0);

/** An answer as the query asks for it, with today's figures spread over two scripts, databases and buckets. */
const ANSWER = {
  data: {
    viewer: {
      accounts: [
        {
          workers: [{ sum: { requests: 40_000 } }, { sum: { requests: 21_000 } }],
          d1: [{ sum: { rowsRead: 1_000_000, rowsWritten: 30_000 } }, { sum: { rowsRead: 200_000, rowsWritten: 5_000 } }],
          d1Storage: [
            { max: { databaseSizeBytes: 300_000_000 }, dimensions: { databaseId: "a" } },
            { max: { databaseSizeBytes: 20_000_000 }, dimensions: { databaseId: "b" } },
          ],
          r2Storage: [
            { max: { payloadSize: 4_000_000_000, metadataSize: 1_000 }, dimensions: { bucketName: "texts" } },
            { max: { payloadSize: 100_000_000, metadataSize: 500 }, dimensions: { bucketName: "sync" } },
          ],
          r2Operations: [
            { sum: { requests: 300_000 }, dimensions: { actionType: "PutObject" } },
            { sum: { requests: 2_000 }, dimensions: { actionType: "ListObjects" } },
            { sum: { requests: 4_000_000 }, dimensions: { actionType: "GetObject" } },
            { sum: { requests: 10_000 }, dimensions: { actionType: "HeadObject" } },
            { sum: { requests: 3 }, dimensions: { actionType: "GetBucketLocation" } },
            { sum: { requests: 50_000 }, dimensions: { actionType: "DeleteObject" } },
            { sum: { requests: 7 }, dimensions: { actionType: "SomethingNew" } },
          ],
        },
      ],
    },
  },
};

const stub = (status: number, body: unknown, calls: { input: string; init: RequestInit }[] = []): Fetcher => async (input, init) => {
  calls.push({ input, init });
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
};

describe("the account's usage from Cloudflare's analytics", () => {
  it("sums every script, database and bucket, and tells R2's classes apart", () => {
    expect(usageOf(ANSWER.data)).toEqual({
      requests: 61_000,
      d1RowsRead: 1_200_000,
      d1RowsWritten: 35_000,
      d1Bytes: 320_000_000,
      d1DatabaseBytes: 300_000_000,
      r2Bytes: 4_100_001_500,
      r2ClassA: 302_007,
      r2ClassB: 4_010_003,
    });
  });

  it("asks only the GraphQL endpoint, once, with the token, for today from 00:00 UTC and R2's last 31 days", async () => {
    const calls: { input: string; init: RequestInit }[] = [];
    const read = await readAccountUsage(stub(200, ANSWER, calls), { token: TOKEN, account: ACCOUNT }, NOW);
    expect(read).toMatchObject({ kind: "read", usage: { requests: 61_000 } });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.input).toBe(GRAPHQL);
    expect(calls[0]?.init).toMatchObject({ method: "POST", redirect: "manual", headers: { authorization: `Bearer ${TOKEN}` } });
    expect(JSON.parse(String(calls[0]?.init.body)).variables).toEqual({
      account: ACCOUNT,
      dayStart: "2026-12-02T00:00:00.000Z",
      now: "2026-12-02T12:00:00.000Z",
      day: "2026-12-02",
      since: "2026-11-01T12:00:00.000Z",
    });
    expect(variables(ACCOUNT, NOW).day).toBe("2026-12-02");
  });

  it("reads every other answer as failed, with why", async () => {
    const credentials = { token: TOKEN, account: ACCOUNT };
    expect(await readAccountUsage(stub(403, { errors: [{ message: "no" }] }), credentials, NOW)).toEqual({ kind: "failed", reason: "http" });
    expect(await readAccountUsage(stub(302, {}), credentials, NOW)).toEqual({ kind: "failed", reason: "http" });
    expect(await readAccountUsage(stub(200, { data: null, errors: [{ message: "unknown field" }] }), credentials, NOW)).toEqual({ kind: "failed", reason: "graphql" });
    const missing = structuredClone(ANSWER);
    delete (missing.data.viewer.accounts[0] as Partial<(typeof missing.data.viewer.accounts)[0]>).d1;
    expect(await readAccountUsage(stub(200, missing), credentials, NOW)).toEqual({ kind: "failed", reason: "shape" });
    const negative = structuredClone(ANSWER);
    (negative.data.viewer.accounts[0]?.workers[0] as { sum: { requests: number } }).sum.requests = -1;
    expect(await readAccountUsage(stub(200, negative), credentials, NOW)).toEqual({ kind: "failed", reason: "shape" });
    expect(await readAccountUsage(stub(200, { data: { viewer: { accounts: [] } } }), credentials, NOW)).toEqual({ kind: "failed", reason: "shape" });
    const throwing: Fetcher = () => Promise.reject(Object.assign(new Error("timed out"), { name: "TimeoutError" }));
    expect(await readAccountUsage(throwing, credentials, NOW)).toEqual({ kind: "failed", reason: "timeout" });
    expect(await readAccountUsage(() => Promise.reject(new TypeError("network")), credentials, NOW)).toEqual({ kind: "failed", reason: "http" });
  });

  it("cancels the body of another status, and reads none past 256 KB", async () => {
    const credentials = { token: TOKEN, account: ACCOUNT };
    let cancelled = false;
    const body = new ReadableStream({ pull: (controller) => controller.enqueue(new TextEncoder().encode("x")), cancel: () => void (cancelled = true) });
    expect(await readAccountUsage(async () => new Response(body, { status: 503 }), credentials, NOW)).toEqual({ kind: "failed", reason: "http" });
    expect(cancelled).toBe(true);
    const padded = JSON.stringify({ ...ANSWER, padding: "x".repeat(ANALYTICS_MAX_BYTES) });
    expect(await readAccountUsage(stub(200, JSON.parse(padded)), credentials, NOW)).toEqual({ kind: "failed", reason: "shape" });
  });

  it("takes the token and the account only when both are well formed", () => {
    expect(analyticsCredentials({ CF_ANALYTICS_TOKEN: TOKEN, CF_ACCOUNT_ID: ACCOUNT })).toEqual({ token: TOKEN, account: ACCOUNT });
    expect(analyticsCredentials({ CF_ANALYTICS_TOKEN: ` ${TOKEN}\n`, CF_ACCOUNT_ID: ACCOUNT })).toEqual({ token: TOKEN, account: ACCOUNT });
    expect(analyticsCredentials({ CF_ANALYTICS_TOKEN: TOKEN })).toBeNull();
    expect(analyticsCredentials({ CF_ACCOUNT_ID: ACCOUNT })).toBeNull();
    expect(analyticsCredentials({ CF_ANALYTICS_TOKEN: "short", CF_ACCOUNT_ID: ACCOUNT })).toBeNull();
    expect(analyticsCredentials({ CF_ANALYTICS_TOKEN: `${TOKEN} x`, CF_ACCOUNT_ID: ACCOUNT })).toBeNull();
    expect(analyticsCredentials({ CF_ANALYTICS_TOKEN: TOKEN, CF_ACCOUNT_ID: "not-an-account" })).toBeNull();
  });
});
