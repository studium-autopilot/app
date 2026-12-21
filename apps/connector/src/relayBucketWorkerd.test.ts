/** Relay R2 PUT in workerd (`FixedLengthStream` + claim deadline): exact length stored; short/long/error/stalled refused; previous object preserved on failed replace. */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PutOutcome } from "./testingBucketWorker";

const HERE = dirname(fileURLToPath(import.meta.url));
const COMPATIBILITY_DATE = /^compatibility_date = "([\d-]+)"/m.exec(
  readFileSync(join(HERE, "..", "wrangler.toml"), "utf8"),
)?.[1];
const WITHIN_MS = 1_000;
const LENGTH = 4_096;

let mf: Miniflare;
const logs: string[] = [];
interface TestBucket {
  get(
    key: string,
  ): Promise<{ size: number; customMetadata?: Record<string, string>; arrayBuffer(): Promise<ArrayBuffer> } | null>;
  put(key: string, value: Uint8Array, options: { customMetadata: Record<string, string> }): Promise<unknown>;
}
let bucket: TestBucket;

beforeAll(async () => {
  const bundled = await build({
    entryPoints: [join(HERE, "testingBucketWorker.ts")],
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    target: "es2022",
    conditions: ["workerd", "worker", "browser"],
    logLevel: "silent",
  });
  mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: bundled.outputFiles[0]?.text ?? "",
      ...(COMPATIBILITY_DATE !== undefined ? { compatibilityDate: COMPATIBILITY_DATE } : {}),
      r2Buckets: ["SYNC"],
      handleStructuredLogs: (log) => void logs.push(log.message),
    }),
  );
  bucket = (await mf.getR2Bucket("SYNC")) as unknown as TestBucket;
}, 120_000);
afterAll(() => mf?.dispose());

const bytes = (n: number) => new Uint8Array(n).fill(7);
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const whole = (n: number) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(bytes(n));
      c.close();
    },
  });
const BODIES = {
  exact: () => whole(LENGTH),
  short: () => whole(LENGTH - 1),
  long: () => whole(LENGTH + 1),
  stall: () =>
    new ReadableStream<Uint8Array>({
      start: (c) => void c.enqueue(bytes(LENGTH / 2)),
      pull: () => new Promise(() => undefined),
    }),
} as const;

let keys = 0;
const newKey = () => `space/path-${++keys}`;

async function put(kind: keyof typeof BODIES, key: string, version = 2): Promise<PutOutcome> {
  const url = `https://relay.test/put?key=${encodeURIComponent(key)}&length=${LENGTH}&within=${WITHIN_MS}&version=${version}`;
  const init = { method: "PUT", body: BODIES[kind](), duplex: "half" } as unknown as Parameters<
    Miniflare["dispatchFetch"]
  >[1];
  const res = await mf.dispatchFetch(url, init);
  expect(res.status).toBe(200);
  return (await res.json()) as PutOutcome;
}

async function held(key: string) {
  const obj = await bucket.get(key);
  return obj ? { size: obj.size, v: obj.customMetadata?.v, bytes: new Uint8Array(await obj.arrayBuffer()) } : null;
}

describe("relay R2 PUT in workerd (FixedLengthStream)", () => {
  it("stores exact length with version, rejects short/long/stalled bodies, and preserves prior object on failed replace", async () => {
    const okKey = newKey();
    const ok = await put("exact", okKey);
    expect([ok.fixed, ok.made, ok.stored]).toEqual(["function", [LENGTH], true]);
    expect(await held(okKey)).toEqual({ size: LENGTH, v: "2", bytes: bytes(LENGTH) });

    for (const kind of ["short", "long"] as const) {
      const k = newKey();
      const out = await put(kind, k);
      expect([out.stored, await held(k)]).toEqual([false, null]);
    }

    const stalledKey = newKey();
    const stalled = await put("stall", stalledKey);
    expect(stalled.stored).toBe(false);
    expect(stalled.ms).toBeGreaterThanOrEqual(WITHIN_MS);
    await pause(300);
    expect(await held(stalledKey)).toBeNull();

    const repKey = newKey();
    const before = new Uint8Array(100).fill(1);
    await bucket.put(repKey, before, { customMetadata: { v: "1" } });
    expect((await put("short", repKey, 2)).stored).toBe(false);
    expect(await held(repKey)).toEqual({ size: 100, v: "1", bytes: before });
  }, 30_000);
});
