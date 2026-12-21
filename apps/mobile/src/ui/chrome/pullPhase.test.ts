import { describe, expect, it } from "vitest";
import { nextPullPhase, pullControl, pullHolds, type PullEvent, type PullPhase } from "./pullPhase";

const run = (events: readonly PullEvent[]): PullPhase => events.reduce<PullPhase>(nextPullPhase, "idle");

describe("pull phases", () => {
  it("on a page whose refresh shows in the sync note, the spinner only answers the pull", () => {
    expect(run([{ kind: "pulled" }])).toBe("spinning");
    expect(run([{ kind: "pulled" }, { kind: "held" }])).toBe("idle");
    // A failure is the note's to show: no cross where the spinner was.
    expect(run([{ kind: "pulled" }, { kind: "ended", outcome: "failed", noted: true }])).toBe("idle");
    expect(run([{ kind: "pulled" }, { kind: "ended", outcome: "threw", noted: true }])).toBe("idle");
  });

  it("shows the cross on a noted page when the note never came for the pull (its refresh waited for one that threw)", () => {
    const failed = run([{ kind: "pulled" }, { kind: "ended", outcome: "threw", noted: false }]);
    expect(pullControl(failed)).toEqual({ refreshing: true, spinnerClear: true, cross: true });
  });

  it("holds the spinner only once the note is up, and never past the refresh's end", () => {
    // A pull that waits for a background round: no note yet, the spinner stays.
    expect(pullHolds("spinning", true, false)).toBe(false);
    expect(pullHolds("spinning", true, true)).toBe(true);
    // The refresh ended first: the phase is idle, the hold's timer goes with it.
    expect(pullHolds(run([{ kind: "pulled" }, { kind: "ended", outcome: "done", noted: true }]), true, true)).toBe(
      false,
    );
    // A page with a refresh of its own never holds.
    expect(pullHolds("spinning", false, true)).toBe(false);
  });

  it("on a page with a refresh of its own, the spinner runs to the end and turns into a cross when nothing came", () => {
    expect(run([{ kind: "pulled" }, { kind: "ended", outcome: "done", noted: false }])).toBe("idle");
    const failed = run([{ kind: "pulled" }, { kind: "ended", outcome: "failed", noted: false }]);
    expect(failed).toBe("failed");
    expect(pullControl(failed)).toEqual({ refreshing: true, spinnerClear: true, cross: true });
    expect(
      run([
        { kind: "pulled" },
        { kind: "ended", outcome: "failed", noted: false },
        { kind: "elapsed" },
        { kind: "elapsed" },
      ]),
    ).toBe("idle");
  });
});
