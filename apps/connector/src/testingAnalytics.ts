/**
 * Test support, imported only by tests: Cloudflare's GraphQL Analytics API as the hourly check reads it (`analytics.ts`), stubbed
 * on `globalThis.fetch`, answering with the account's usage a test sets; every other outbound request fails the test.
 */
import { vi } from "vitest";
import { GRAPHQL } from "./analytics";
import type { AccountUsage } from "./healthRules";

/** `usage`'s D1 bytes as databases: the largest first, the rest in databases no larger. */
function databases(usage: AccountUsage): { max: { databaseSizeBytes: number }; dimensions: { databaseId: string } }[] {
  const largest = usage.d1DatabaseBytes;
  const sizes = [largest];
  for (let rest = Math.max(0, usage.d1Bytes - largest); rest > 0; rest -= largest)
    sizes.push(largest > 0 ? Math.min(largest, rest) : rest);
  return sizes.map((size, index) => ({ max: { databaseSizeBytes: size }, dimensions: { databaseId: `db${index}` } }));
}

/** A GraphQL answer that reads back as `usage`: one script and bucket, its databases, R2's operations as one action of each class. */
export function analyticsAnswer(usage: AccountUsage): unknown {
  return {
    data: {
      viewer: {
        accounts: [
          {
            workers: [{ sum: { requests: usage.requests } }],
            d1: [{ sum: { rowsRead: usage.d1RowsRead, rowsWritten: usage.d1RowsWritten } }],
            d1Storage: databases(usage),
            r2Storage: [{ max: { payloadSize: usage.r2Bytes, metadataSize: 0 }, dimensions: { bucketName: "bucket" } }],
            r2Operations: [
              { sum: { requests: usage.r2ClassA }, dimensions: { actionType: "PutObject" } },
              { sum: { requests: usage.r2ClassB }, dimensions: { actionType: "GetObject" } },
            ],
          },
        ],
      },
    },
  };
}

type Answer = { status: number; body: unknown };

/** `globalThis.fetch` answering the GraphQL API with what `answer()` says now; the calls it got. Undo with `vi.unstubAllGlobals()`. */
export function stubAnalytics(answer: () => Answer | Promise<Answer>): { calls: string[] } {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    calls.push(url);
    if (url !== GRAPHQL) throw new Error(`unexpected outbound request to ${url}`);
    const { status, body } = await answer();
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  });
  return { calls };
}
