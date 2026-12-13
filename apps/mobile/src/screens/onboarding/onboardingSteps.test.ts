import { describe, expect, it } from "vitest";
import { onboardingSteps } from "./onboardingSteps";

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
