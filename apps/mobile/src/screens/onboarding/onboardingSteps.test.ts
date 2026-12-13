import { describe, expect, it } from "vitest";
import { onboardingSteps, shownStep, summarySteps } from "./onboardingSteps";

describe("onboardingSteps", () => {
  it("asks for the interests only where the central data brought groups and the programme is the department's", () => {
    expect(onboardingSteps({ tracks: 1, groups: 2 })).toContain("interests");
    expect(onboardingSteps({ tracks: 1, groups: 2, outside: true })).not.toContain("interests");
    expect(onboardingSteps({ tracks: 1, groups: 0 })).not.toContain("interests");
  });

  it("leaves out answered steps, never the welcome or the login", () => {
    expect(onboardingSteps({ tracks: 1, groups: 2, leftOut: ["welcome", "about", "login"] })).toEqual([
      "welcome", "programme", "start", "interests", "storage", "login",
    ]);
  });
});

describe("onboardingSteps: the Prüfungsordnung", () => {
  it("asks for it only where the study start leaves two, right after the start", () => {
    expect(onboardingSteps({ tracks: 1, groups: 2 })).not.toContain("po");
    expect(onboardingSteps({ pos: 1, tracks: 1, groups: 2 })).not.toContain("po");
    expect(onboardingSteps({ pos: 2, tracks: 3, groups: 2 }).slice(0, 5)).toEqual(["welcome", "programme", "start", "po", "track"]);
  });

  it("goes back to the start when a later start leaves one PO, and lists the answer once reached", () => {
    const two = onboardingSteps({ pos: 2, tracks: 1, groups: 2 });
    const one = onboardingSteps({ pos: 1, tracks: 1, groups: 2 });
    expect(shownStep(one, "po")).toBe("start");
    expect(summarySteps(two, "about", "about", false)).toEqual(["programme", "start", "po"]);
  });
});
