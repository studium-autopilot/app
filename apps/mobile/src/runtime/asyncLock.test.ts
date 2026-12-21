import { describe, expect, it } from "vitest";
import { asyncLock, runLocked } from "./asyncLock";

describe("runLocked", () => {
  it("refuses a second run while the first is in flight", async () => {
    const lock = asyncLock();
    let release: (value: string) => void = () => {};
    let calls = 0;
    const task = () => {
      calls += 1;
      return new Promise<string>((resolve) => (release = resolve));
    };
    const first = runLocked(lock, task);
    const second = await runLocked(lock, task);
    expect(second).toEqual({ ran: false });
    release("ok");
    expect(await first).toEqual({ ran: true, value: "ok" });
    expect(calls).toBe(1);
    expect(lock.held).toBe(false);
  });

  it("releases the lock and reports the end when the task throws", async () => {
    const lock = asyncLock();
    let ended = 0;
    await expect(
      runLocked(
        lock,
        () => Promise.reject(new Error("weg")),
        () => (ended += 1),
      ),
    ).rejects.toThrow("weg");
    expect(lock.held).toBe(false);
    expect(ended).toBe(1);
    expect(await runLocked(lock, () => Promise.resolve(2))).toEqual({ ran: true, value: 2 });
  });
});
