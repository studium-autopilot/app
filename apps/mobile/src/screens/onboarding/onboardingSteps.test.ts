import type { SourceGroup } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { crossesProgramme, onboardingGroups, onboardingSteps, shownStep, summarySteps } from "./onboardingSteps";

describe("onboardingSteps", () => {
  it("asks for the interests only where the central data brought groups and the programme is the department's", () => {
    expect(onboardingSteps({ tracks: 1, groups: 2 })).toContain("interests");
    expect(onboardingSteps({ tracks: 1, groups: 2, outside: true })).not.toContain("interests");
    expect(onboardingSteps({ tracks: 1, groups: 0 })).not.toContain("interests");
  });

  it("leaves out answered steps, never the welcome or the login", () => {
    expect(onboardingSteps({ tracks: 1, groups: 2, leftOut: ["welcome", "about", "login"] })).toEqual([
      "welcome",
      "programme",
      "start",
      "interests",
      "login",
    ]);
  });

  it("asks for a folder only on Android, whose documents have no place without one", () => {
    expect(onboardingSteps({ tracks: 1, groups: 2 })).not.toContain("storage");
    expect(onboardingSteps({ tracks: 1, groups: 2, folder: true }).slice(-2)).toEqual(["storage", "login"]);
  });
});

describe("summarySteps: the ways back", () => {
  it("lists every step reached but the one on screen, also after going back, and Obsidian's answers before they are reached", () => {
    const steps = onboardingSteps({ tracks: 3, groups: 2 });
    expect(summarySteps(steps, "login", "login")).toEqual(["programme", "start", "track", "about", "interests"]);
    expect(summarySteps(steps, "start", "about")).toEqual(["programme", "track", "about"]);
    expect(summarySteps(steps, "welcome", "welcome", ["start"])).toEqual(["start"]);
  });
});

describe("onboardingSteps: the degree's second part", () => {
  it("asks for it right after the programme, only for a programme that heads a degree made of parts", () => {
    expect(onboardingSteps({ tracks: 1, groups: 2 })).not.toContain("part");
    expect(onboardingSteps({ part: true, tracks: 1, groups: 2 }).slice(0, 4)).toEqual([
      "welcome",
      "programme",
      "part",
      "start",
    ]);
  });

  it("goes back to the programme when a single programme was picked instead, and lists the answer once reached", () => {
    const degree = onboardingSteps({ part: true, tracks: 1, groups: 2 });
    expect(shownStep(onboardingSteps({ tracks: 1, groups: 2 }), "part")).toBe("programme");
    expect(summarySteps(degree, "start", "start")).toEqual(["programme", "part"]);
  });
});

describe("onboardingSteps: the Prüfungsordnung", () => {
  it("asks for it only where the study start leaves two, right after the start", () => {
    expect(onboardingSteps({ tracks: 1, groups: 2 })).not.toContain("po");
    expect(onboardingSteps({ pos: 1, tracks: 1, groups: 2 })).not.toContain("po");
    expect(onboardingSteps({ pos: 2, tracks: 3, groups: 2 }).slice(0, 5)).toEqual([
      "welcome",
      "programme",
      "start",
      "po",
      "track",
    ]);
  });

  it("goes back to the start when a later start leaves one PO, and lists the answer once reached", () => {
    const two = onboardingSteps({ pos: 2, tracks: 1, groups: 2 });
    const one = onboardingSteps({ pos: 1, tracks: 1, groups: 2 });
    expect(shownStep(one, "po")).toBe("start");
    expect(summarySteps(two, "about", "about")).toEqual(["programme", "start", "po"]);
  });
});

describe("crossesProgramme", () => {
  it("detects both leaving the programme step forward and jumping past it from welcome", () => {
    expect(crossesProgramme("welcome", "start")).toBe(true);
    expect(crossesProgramme("welcome", "about")).toBe(true);
    expect(crossesProgramme("programme", "part")).toBe(true);
    expect(crossesProgramme("programme", "start")).toBe(true);
    expect(crossesProgramme("welcome", "programme")).toBe(false);
    expect(crossesProgramme("programme", "welcome")).toBe(false);
    expect(crossesProgramme("start", "about")).toBe(false);
    expect(crossesProgramme("about", "programme")).toBe(false);
  });
});

describe("onboardingGroups", () => {
  const group = (id: string, kind: SourceGroup["kind"], department?: string): SourceGroup => ({
    id,
    name: id,
    kind,
    ...(department ? { department } : {}),
    channels: [],
  });

  it("keeps university-wide groups and the student's own department(s), hiding other departments during onboarding", () => {
    const all = [
      group("universitaet", "university"),
      group("fachbereich", "department", "wiwi"),
      group("inone-consult", "initiative", "wiwi"),
      group("fachbereich-informatik", "department", "informatik"),
      group("acm-informatik", "initiative", "informatik"),
      group("fachbereich-soziologie", "department", "soziologie"),
    ];
    expect(onboardingGroups(all, new Set(["informatik"])).map((g) => g.id)).toEqual([
      "universitaet",
      "fachbereich-informatik",
      "acm-informatik",
    ]);
    expect(onboardingGroups(all, new Set(["soziologie", "wiwi"])).map((g) => g.id)).toEqual([
      "universitaet",
      "fachbereich",
      "inone-consult",
      "fachbereich-soziologie",
    ]);
    expect(onboardingGroups(all, new Set()).map((g) => g.id)).toEqual(["universitaet"]);
  });
});
