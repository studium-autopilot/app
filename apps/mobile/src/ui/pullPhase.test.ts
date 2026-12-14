import { describe, expect, it } from "vitest";
import { nextPullPhase, pullControl, type PullEvent, type PullPhase } from "./pullPhase";

const run = (events: readonly PullEvent[]): PullPhase => events.reduce<PullPhase>(nextPullPhase, "idle");

describe("pull phases", () => {
  it("on a page whose refresh shows in the sync note, the spinner only answers the pull", () => {
    expect(run([{ kind: "pulled" }])).toBe("spinning");
    expect(run([{ kind: "pulled" }, { kind: "held" }])).toBe("idle");
    // A failure is the note's to show: no cross where the spinner was.
    expect(run([{ kind: "pulled" }, { kind: "ended", outcome: "failed", noted: true }])).toBe("idle");
    expect(run([{ kind: "pulled" }, { kind: "ended", outcome: "threw", noted: true }])).toBe("idle");
  });

  it("on a page with a refresh of its own, the spinner runs to the end and turns into a cross when nothing came", () => {
    expect(run([{ kind: "pulled" }, { kind: "ended", outcome: "done", noted: false }])).toBe("idle");
    const failed = run([{ kind: "pulled" }, { kind: "ended", outcome: "failed", noted: false }]);
    expect(failed).toBe("failed");
    expect(pullControl(failed)).toEqual({ refreshing: true, spinnerClear: true, cross: true });
    expect(run([{ kind: "pulled" }, { kind: "ended", outcome: "failed", noted: false }, { kind: "elapsed" }, { kind: "elapsed" }])).toBe("idle");
  });
});
