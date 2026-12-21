/**
 * Test support, imported only by `relayBucketWorkerd.test.ts`, which bundles it into a Worker of its own and runs it in workerd:
 * the relay's R2 adapter (`relayBucket.ts`) putting a body into Miniflare's R2 as production does, through workerd's
 * `FixedLengthStream` under `AbortSignal.timeout`. Node has no `FixedLengthStream`, so the adapter's tests there take the other
 * branch (`readExactly`); this Worker is what proves the branch production runs. `PUT /put?key=&length=&within=&version=` puts
 * the request's body, as it arrives, under the length and deadline (milliseconds from now) given, as the relay's PUT does, and
 * answers and logs the outcome (the log for a client that went away and gets no answer).
 */
import { r2SyncBucket, type R2SyncBucket } from "./relayBucket";

/** What `PUT /put` answers. */
export interface PutOutcome {
  stored: boolean;
  /** `typeof FixedLengthStream` in this isolate. */
  fixed: string;
  /** The lengths of the `FixedLengthStream`s the put made. */
  made: number[];
  ms: number;
}

type FixedLength = new (length: number) => { readable: unknown; writable: unknown };
const scope = globalThis as { FixedLengthStream?: FixedLength };
const workerds = scope.FixedLengthStream;
const made: number[] = [];
// workerd's own stream, counted, so the test sees the put take it and with which length.
if (workerds) {
  scope.FixedLengthStream = class extends workerds {
    constructor(length: number) {
      super(length);
      made.push(length);
    }
  };
}

export default {
  async fetch(
    request: Request,
    env: { SYNC: R2SyncBucket },
    context: { waitUntil(promise: Promise<unknown>): void },
  ): Promise<Response> {
    const url = new URL(request.url);
    const numberOf = (name: string) => Number(url.searchParams.get(name));
    const [length, withinMs, version] = [numberOf("length"), numberOf("within"), numberOf("version")];
    const key = url.searchParams.get("key") ?? "";
    if (!request.body || !key || [length, withinMs, version].some((n) => !Number.isSafeInteger(n)))
      return new Response("bad", { status: 400 });
    const clock = { now: () => Date.now() };
    made.length = 0;
    const started = Date.now();
    // Under waitUntil, as the relay's release after a failed upload, so a client gone doesn't end it: the log has the outcome.
    const work = (async (): Promise<PutOutcome> => {
      const stored = await r2SyncBucket(env.SYNC, clock).put(key, request.body, length, version, started + withinMs);
      const outcome: PutOutcome = { stored, fixed: typeof workerds, made: [...made], ms: Date.now() - started };
      console.log(JSON.stringify({ key, outcome }));
      return outcome;
    })();
    context.waitUntil(work);
    return Response.json(await work);
  },
};
