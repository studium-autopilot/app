/**
 * A gate request's read of the status row (`d1StatusSource`) when D1 never answers: workerd cancels a request's work when its
 * client goes, and a read the isolate shares then stays unsettled for good. No request waits longer than `STATUS_READ_MS` for it,
 * the next request after that reads again, and the other kinds' answers never wait on it (`attestersOf`'s refresh).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { UNREADABLE, type Attester } from "@studium-autopilot/connector";
import { androidKeyKind, attestersOf, type AttestationKind } from "./attesters";
import { d1StatusSource, STATUS_READ_MS } from "./attestStatus";
import type { D1Database } from "./d1Store";
import { platform } from "./testing";

const ROW = { serials: "", fetched_at: 0 };

/** A D1 whose reads of the status row answer as `answers` says, one per read, and never once they run out. */
function database(answers: (() => Promise<unknown>)[]) {
  let reads = 0;
  const db = { prepare: () => ({ first: () => (answers[reads++] ?? (() => new Promise(() => undefined)))() }) } as unknown as D1Database;
  return { db, reads: () => reads };
}
const never = () => new Promise(() => undefined);

afterEach(() => void vi.useRealTimers());

describe("a status read that never settles", () => {
  it("is waited on for at most STATUS_READ_MS, and read again by the next request after that", async () => {
    vi.useFakeTimers();
    const { db, reads } = database([never, async () => ROW]);
    const source = d1StatusSource(db);
    const first = source.current(0);
    const shared = source.current(STATUS_READ_MS - 1);
    await vi.advanceTimersByTimeAsync(STATUS_READ_MS);
    expect([await first, await shared, reads()]).toEqual([null, null, 1]);
    expect((await source.current(STATUS_READ_MS))?.checkedAt).toBe(0);
    expect(reads()).toBe(2);
  });

  it("holds back no other kind's refresh: android-key is off for now and comes back once a read answers", async () => {
    vi.useFakeTimers();
    const plain: Attester = { kind: "fake-key", verify: async () => ({ ok: false, reason: UNREADABLE }) };
    const FAKE: AttestationKind<object> = { kind: "fake-key", read: () => ({ kind: "on", attester: plain }) };
    const { db } = database([never, async () => ({ ...ROW, fetched_at: Date.now() })]);
    const env = { ANDROID_KEY_APP: `io.github.example.app:${"5a".repeat(32)}`, DB: db };
    const switched = attestersOf([FAKE, androidKeyKind()] as AttestationKind<typeof env>[], env, platform);
    let settled = false;
    const refreshed = switched.refresh(Date.now()).then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(STATUS_READ_MS);
    await refreshed;
    expect([settled, switched.attesters.map((attester) => attester.kind)]).toEqual([true, ["fake-key"]]);
    await switched.refresh(Date.now());
    expect(switched.attesters.map((attester) => attester.kind)).toEqual(["fake-key", "android-key"]);
  });

  it("a kind whose check fails is off, and the refresh still settles", async () => {
    const failing: AttestationKind<object> = {
      kind: "fake-key",
      read: () => ({ kind: "on", attester: { kind: "fake-key", verify: async () => ({ ok: true }) }, usable: () => Promise.reject(new Error("d1")) }),
    };
    const switched = attestersOf([failing], {}, platform);
    await switched.refresh(0);
    expect(switched.attesters).toEqual([]);
  });
});
