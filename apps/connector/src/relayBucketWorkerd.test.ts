/**
 * The relay's PUT into R2 on the branch production runs: `relayBucket.ts` in workerd, where `FixedLengthStream` exists, bundled
 * with esbuild (as wrangler bundles the Worker) into a Worker of its own (`testingBucketWorker.ts`) with Miniflare's R2. The
 * relay's suites on Miniflare run the adapter in Node, which lacks that stream and reads the body whole instead (`readExactly`),
 * so they never reach this branch; the workerd smoke sends one 4 MB body that arrives whole. Here each way a client's body can
 * go wrong reaches the Worker as a request body, as a PUT's does, and meets the stream and the claim's deadline: only the exact length is stored, nothing lands past the deadline or after it, and
 * a failed replacement keeps the object before it. Every case also checks that the put made one `FixedLengthStream` of the
 * declared length, so a put that took the other branch fails it.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PutOutcome } from "./testingBucketWorker";

const HERE = dirname(fileURLToPath(import.meta.url));
const COMPATIBILITY_DATE = /^compatibility_date = "([\d-]+)"/m.exec(readFileSync(join(HERE, "..", "wrangler.toml"), "utf8"))?.[1];
/** The claim's deadline in these runs. */
const WITHIN_MS = 1_000;
/** How late a cut may come: workerd's timer and a loaded machine. */
const SLACK_MS = 1_500;
const LENGTH = 4_096;

let mf: Miniflare;
const logs: string[] = [];
/** The part of Miniflare's R2 bucket the test reads and seeds. */
interface TestBucket {
  get(key: string): Promise<{ size: number; customMetadata?: Record<string, string>; arrayBuffer(): Promise<ArrayBuffer> } | null>;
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
  const script = bundled.outputFiles[0]?.text ?? "";
  mf = new Miniflare(
    convertV4MiniflareOptions({ modules: true, script, compatibilityDate: COMPATIBILITY_DATE, r2Buckets: ["SYNC"], handleStructuredLogs: (log) => void logs.push(log.message) }),
  );
  bucket = (await mf.getR2Bucket("SYNC")) as unknown as TestBucket;
}, 120_000);
afterAll(() => mf?.dispose());

const TRICKLE_MS = 100;
const bytes = (n: number) => new Uint8Array(n).fill(7);
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The ways a client sends a body that declared `LENGTH` bytes. */
const BODIES = {
  exact: () => whole(LENGTH),
  /** A byte less than declared. */
  short: () => whole(LENGTH - 1),
  /** A byte more than declared. */
  long: () => whole(LENGTH + 1),
  /** Half, then the client goes away mid-upload: the stream errors a moment later. */
  erroring: () => {
    let sent = false;
    return new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (!sent) {
          sent = true;
          controller.enqueue(bytes(LENGTH / 2));
          return;
        }
        await pause(200);
        controller.error(new Error("the client went away"));
      },
    });
  },
  /** One byte every 100 ms: the whole would take 400 s. */
  trickle: () => {
    let sent = 0;
    return new ReadableStream<Uint8Array>({
      async pull(controller) {
        await pause(TRICKLE_MS);
        controller.enqueue(bytes(1));
        if (++sent === LENGTH) controller.close();
      },
    });
  },
  /** Half, then nothing more, the connection left open. */
  stall: () => new ReadableStream<Uint8Array>({ start: (controller) => void controller.enqueue(bytes(LENGTH / 2)), pull: () => new Promise(() => undefined) }),
} as const;
type BodyKind = keyof typeof BODIES;
function whole(n: number): ReadableStream<Uint8Array> {
  const half = Math.floor(n / 2);
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes(half));
      controller.enqueue(bytes(n - half));
      controller.close();
    },
  });
}

let keys = 0;
const newKey = () => `space/path-${++keys}`;
/** The Worker's outcome for `key`: from its answer, or from its log when the client went away and got none. */
async function put(kind: BodyKind, key: string, version = 2): Promise<PutOutcome> {
  const url = `https://relay.test/put?key=${encodeURIComponent(key)}&length=${LENGTH}&within=${WITHIN_MS}&version=${version}`;
  // A streamed request body needs `duplex`, which Miniflare's RequestInit type doesn't name.
  const init = { method: "PUT", body: BODIES[kind](), duplex: "half" } as unknown as Parameters<Miniflare["dispatchFetch"]>[1];
  try {
    const response = await mf.dispatchFetch(url, init);
    expect(response.status).toBe(200);
    return (await response.json()) as PutOutcome;
  } catch (error) {
    // Only the client that went away gets no answer.
    expect(kind, String(error)).toBe("erroring");
  }
  for (let waited = 0; waited < 10_000; waited += 50) {
    const line = logs.map((log) => JSON.parse(log) as { key: string; outcome: PutOutcome }).find((entry) => entry.key === key);
    if (line) return line.outcome;
    await pause(50);
  }
  throw new Error(`no outcome for ${key} in the Worker's log`);
}

/** What the bucket holds at `key`: its size, version and bytes, or null. */
async function held(key: string) {
  const object = await bucket.get(key);
  if (object === null) return null;
  return { size: object.size, v: object.customMetadata?.v, bytes: new Uint8Array(await object.arrayBuffer()) };
}
const onWorkerdsBranch = (outcome: PutOutcome) => expect({ fixed: outcome.fixed, made: outcome.made }).toEqual({ fixed: "function", made: [LENGTH] });

describe("the relay's PUT into R2 in workerd (FixedLengthStream under the claim's deadline)", () => {
  it("exact: the declared length is stored, with the version its claim took", async () => {
    const key = newKey();
    const outcome = await put("exact", key);
    onWorkerdsBranch(outcome);
    expect(outcome.stored).toBe(true);
    expect(await held(key)).toEqual({ size: LENGTH, v: "2", bytes: bytes(LENGTH) });
  });

  it.each([
    ["short: a byte less than declared", "short"],
    ["long: a byte more than declared", "long"],
    ["erroring: the body errors half-way (the client went away)", "erroring"],
  ] as const)("%s, nothing is stored", async (_, kind) => {
    const key = newKey();
    const outcome = await put(kind, key);
    onWorkerdsBranch(outcome);
    expect(outcome.stored).toBe(false);
    expect(outcome.ms).toBeLessThan(WITHIN_MS);
    expect(await held(key)).toBeNull();
  });

  it.each([
    ["trickle: a byte every 100 ms, which would end long after the deadline", "trickle"],
    ["stall: half the body, then nothing, the connection open", "stall"],
  ] as const)("%s, is cut at the deadline, and nothing lands after it", async (_, kind) => {
    const key = newKey();
    const outcome = await put(kind, key);
    onWorkerdsBranch(outcome);
    expect(outcome.stored).toBe(false);
    expect(outcome.ms).toBeGreaterThanOrEqual(WITHIN_MS);
    expect(outcome.ms).toBeLessThan(WITHIN_MS + SLACK_MS);
    await pause(2_000);
    expect(await held(key)).toBeNull();
  }, 30_000);

  it.each(["short", "long", "erroring", "trickle", "stall"] as const)("failed replacement (%s): the object before it is kept", async (kind) => {
    const key = newKey();
    const before = new Uint8Array(100).fill(1);
    await bucket.put(key, before, { customMetadata: { v: "1" } });
    const outcome = await put(kind, key, 2);
    onWorkerdsBranch(outcome);
    expect(outcome.stored).toBe(false);
    if (kind === "trickle" || kind === "stall") await pause(2_000);
    expect(await held(key)).toEqual({ size: 100, v: "1", bytes: before });
  }, 30_000);
});
