import { describe, expect, it } from "vitest";
import type { HttpBytes } from "@studium-autopilot/core";
import { CENTRAL_RUNNING_MS, centralFromFetch } from "./central";

/** A GET whose first call never settles (its request was cancelled) and whose later calls fail at once. */
function cutOff() {
  let calls = 0;
  let now = 1_000_000;
  const get = (): Promise<HttpBytes> => (++calls === 1 ? new Promise<HttpBytes>(() => undefined) : Promise.reject(new Error("offline")));
  const source = centralFromFetch({ get, sha256: () => "", utf8: () => "", clock: { now: () => now } });
  return { source, calls: () => calls, advance: (ms: number) => void (now += ms) };
}

describe("the central data's shared fetch", () => {
  it("is shared while it runs, and a fetch cut off with its request counts as running only for CENTRAL_RUNNING_MS", async () => {
    const { source, calls, advance } = cutOff();
    void source.load();
    advance(CENTRAL_RUNNING_MS - 1);
    void source.load();
    expect(calls()).toBe(1);
    advance(1);
    expect(await source.load()).toEqual({ kind: "unavailable" });
    expect(calls()).toBe(2);
  });
});
