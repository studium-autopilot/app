import { describe, expect, it } from "vitest";
import { contrast } from "./colour";
import { nextPullPhase, pullControl, pullMarkCentre, PULL_BAND, PULL_PHASE_MS, type PullEvent, type PullPhase } from "./pullPhase";
import { LOOKS, themeFor } from "./theme";

const run = (events: PullEvent[], from: PullPhase = "idle"): PullPhase[] => {
  const phases: PullPhase[] = [];
  let phase = from;
  for (const event of events) phases.push((phase = nextPullPhase(phase, event)));
  return phases;
};

describe("the pull indicator's phases", () => {
  it("a refresh that brought nothing: spinner, cross for 2 s, the spring back, then rest", () => {
    expect(run([{ kind: "pulled" }, { kind: "ended", outcome: "failed" }, { kind: "elapsed" }, { kind: "elapsed" }])).toEqual(["spinning", "failed", "closing", "idle"]);
    expect([PULL_PHASE_MS.failed, PULL_PHASE_MS.spinning, PULL_PHASE_MS.idle]).toEqual([2000, undefined, undefined]);
  });

  it("a refresh that threw left the old state too: the cross", () => {
    expect(run([{ kind: "pulled" }, { kind: "ended", outcome: "threw" }])).toEqual(["spinning", "failed"]);
  });

  it("done and partial end as today: the spinner goes, no cross (the page's line names what stayed old)", () => {
    expect(run([{ kind: "pulled" }, { kind: "ended", outcome: "done" }])).toEqual(["spinning", "idle"]);
    expect(run([{ kind: "pulled" }, { kind: "ended", outcome: "partial" }])).toEqual(["spinning", "idle"]);
  });

  it("ILIAS or Alma answered: the spinner folds at once, and the run's end no longer changes the page (Philip, 24.11.)", () => {
    expect(run([{ kind: "pulled" }, { kind: "connected" }, { kind: "ended", outcome: "done" }])).toEqual(["spinning", "idle", "idle"]);
    expect(run([{ kind: "pulled" }, { kind: "connected" }, { kind: "ended", outcome: "partial" }])).toEqual(["spinning", "idle", "idle"]);
    // Only the spinner gives way: a cross already up stays its 2 s, and nothing comes without a pull.
    expect(run([{ kind: "connected" }], "failed")).toEqual(["failed"]);
    expect(run([{ kind: "connected" }])).toEqual(["idle"]);
  });

  it("an end that comes after the pull's own phase changes nothing; a new pull spins again, also over the cross", () => {
    expect(run([{ kind: "ended", outcome: "failed" }])).toEqual(["idle"]);
    expect(run([{ kind: "ended", outcome: "done" }], "failed")).toEqual(["failed"]);
    expect(run([{ kind: "pulled" }], "failed")).toEqual(["spinning"]);
    expect(run([{ kind: "elapsed" }], "spinning")).toEqual(["spinning"]);
  });

  it("the control: the band open while it spins and while the cross shows; the spinner clear from the cross till it folded away", () => {
    expect(pullControl("idle")).toEqual({ refreshing: false, spinnerClear: false, cross: false });
    expect(pullControl("spinning")).toEqual({ refreshing: true, spinnerClear: false, cross: false });
    expect(pullControl("failed")).toEqual({ refreshing: true, spinnerClear: true, cross: true });
    expect(pullControl("closing")).toEqual({ refreshing: false, spinnerClear: true, cross: false });
  });

  it("the cross stands in the middle of the band above the content, also when a margin lifts the content", () => {
    expect(pullMarkCentre(0)).toBe(-PULL_BAND / 2);
    expect(pullMarkCentre(12)).toBe(-PULL_BAND / 2);
    expect(pullMarkCentre(-20)).toBe(-PULL_BAND / 2 + 20);
  });

  it("the cross's red stands at least 3:1 on the page in all four looks", () => {
    for (const look of LOOKS) {
      const { colors } = themeFor(look);
      expect(contrast(colors.bad, colors.bg), look).toBeGreaterThanOrEqual(3);
    }
  });
});
