import type { Connection } from "@studium-autopilot/connector/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POLL_MS, watchCode } from "./codeWatch";

const START = Date.UTC(2026, 10, 23, 9, 0);
const CODE_MS = 10 * 60_000;

const connection = (id: string): Connection => ({ id, client: "claude.ai", kind: "web", since: START, refreshed: null, new: true, ended: null });

/** A code made at START, the server's list as `listed` says, and what the watch did. */
function watched(options: { listed?: () => readonly Connection[]; before?: string[]; expiresAt?: number } = {}) {
  const calls = { polls: 0, expired: 0 };
  const stop = watchCode({
    expiresAt: options.expiresAt ?? START + CODE_MS,
    before: new Set(options.before ?? []),
    now: () => Date.now(),
    poll: async () => {
      calls.polls += 1;
      return options.listed?.() ?? [];
    },
    expired: () => void (calls.expired += 1),
  });
  return { calls, stop };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => void vi.useRealTimers());

describe("the code sheet's watch", () => {
  it("asks every 5 seconds while the code is up, and never again once it ran out", async () => {
    const { calls } = watched();
    await vi.advanceTimersByTimeAsync(POLL_MS * 3);
    expect(calls.polls).toBe(3);
    await vi.advanceTimersByTimeAsync(CODE_MS);
    expect(calls).toEqual({ polls: CODE_MS / POLL_MS, expired: 1 });
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(calls).toEqual({ polls: CODE_MS / POLL_MS, expired: 1 });
  });

  it("stops once the connection the code made is listed, not for one there was before", async () => {
    let listed: Connection[] = [connection("grant-old")];
    const { calls } = watched({ listed: () => listed, before: ["grant-old"] });
    await vi.advanceTimersByTimeAsync(POLL_MS * 2);
    expect(calls.polls).toBe(2);
    listed = [connection("grant-old"), connection("grant-new")];
    await vi.advanceTimersByTimeAsync(POLL_MS);
    await vi.advanceTimersByTimeAsync(POLL_MS * 20);
    expect(calls.polls).toBe(3);
  });

  it("asks nothing for a code that already ran out", async () => {
    const { calls } = watched({ expiresAt: START });
    await vi.advanceTimersByTimeAsync(POLL_MS * 4);
    expect(calls).toEqual({ polls: 0, expired: 0 });
  });

  it("asks nothing more once stopped (the app in the background, the sheet closed)", async () => {
    const { calls, stop } = watched();
    await vi.advanceTimersByTimeAsync(POLL_MS);
    stop();
    await vi.advanceTimersByTimeAsync(CODE_MS);
    expect(calls).toEqual({ polls: 1, expired: 0 });
  });
});
