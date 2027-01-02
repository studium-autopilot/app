import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-native-reanimated", () => ({ ReduceMotion: { Never: "never" } }));

import { pauses, weekSaid } from "./ending";

describe("what stands over the finished week", () => {
  const facts = (counted: string | null) => ({ facts: { counted, news: null } });

  it("is what the week holds", () =>
    expect(weekSaid(facts("2 Vorlesungen."), true, true)).toEqual({ title: "Deine Woche.", text: "2 Vorlesungen." }));

  it("never calls an empty road a week", () => {
    expect(weekSaid(facts(null), false, false)).toMatchObject({
      title: "Dein Semester.",
      text: expect.stringContaining("sobald du dich verbindest"),
    });
    expect(weekSaid(facts(null), true, false)).toEqual({ title: "Dein Semester.", text: null });
  });
});

describe("the pauses of the ending", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("last as long as they are said", async () => {
    const { wait, skipped } = pauses();
    const done = vi.fn();
    void wait(500).then(done);
    await vi.advanceTimersByTimeAsync(499);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalled();
    expect(skipped()).toBe(false);
  });

  it("end at a tap, this one and every one after it", async () => {
    const { wait, skip, skipped } = pauses();
    const done = vi.fn();
    const all = wait(5000)
      .then(() => wait(5000))
      .then(done);
    skip();
    await all;
    expect(done).toHaveBeenCalled();
    expect(skipped()).toBe(true);
  });
});
