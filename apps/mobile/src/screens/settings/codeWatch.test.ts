import type { Connection } from "@studium-autopilot/connector/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POLL_MS, watchCode } from "./codeWatch";

const NOW = 1_800_000_000_000;

beforeEach(() => void vi.useFakeTimers({ now: NOW }));
afterEach(() => void vi.useRealTimers());

function watch(expiresAt: number, atOnce?: boolean) {
  const poll = vi.fn(async (): Promise<readonly Connection[]> => []);
  const stop = watchCode({
    expiresAt,
    before: new Set(),
    now: () => Date.now(),
    poll,
    expired: () => undefined,
    ...(atOnce === undefined ? {} : { atOnce }),
  });
  return { poll, stop };
}

describe("watchCode when the student comes back from the assistant", () => {
  it("asks for the connection at once and then goes on as before", async () => {
    const { poll, stop } = watch(NOW + 600_000, true);
    expect(poll).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(poll).toHaveBeenCalledTimes(2);
    stop();
  });

  it("asks once even when the code ran out meanwhile: it may have been used before", async () => {
    const { poll } = watch(NOW - 1, true);
    expect(poll).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(POLL_MS * 3);
    expect(poll).toHaveBeenCalledTimes(1);
  });

  it("waits its interval while the student stays, and never asks about a code that ran out", async () => {
    const fresh = watch(NOW + 600_000);
    expect(fresh.poll).not.toHaveBeenCalled();
    fresh.stop();
    expect(watch(NOW - 1).poll).not.toHaveBeenCalled();
  });
});
