import { describe, expect, it } from "vitest";
import { furthestOf, neighbour, obsidianLeftOut, obsidianTaken, onboardingSteps, shownStep, sideColumns, stepColumn, stepCount, studyYears, summarySteps } from "./onboardingSteps";

describe("onboardingSteps", () => {
  it("asks every decision in order when the programme has Varianten and the groups arrived", () => {
    expect(onboardingSteps({ tracks: 3, groups: 23 })).toEqual(["welcome", "programme", "start", "track", "about", "interests", "storage", "login"]);
  });

  it("leaves out the Variante for a programme with one, and the groups while offline", () => {
    expect(onboardingSteps({ tracks: 1, groups: 0 })).toEqual(["welcome", "programme", "start", "about", "storage", "login"]);
    expect(onboardingSteps({ tracks: 0, groups: 5 })).toEqual(["welcome", "programme", "start", "about", "interests", "storage", "login"]);
  });

  it("leaves out the faculty's groups for a programme the app doesn't have yet", () => {
    expect(onboardingSteps({ tracks: 1, groups: 23, other: true })).toEqual(["welcome", "programme", "start", "about", "storage", "login"]);
  });
});

describe("the short path after Angaben from Obsidian", () => {
  const all = { programme: "ecoba-po2023", studyStart: "WS 2025/26", track: "economics", firstName: "Kim", targetGrade: 1.7, userName: "zxabc01" };

  it("leaves out what the link answered and the interests: welcome, Unterlagen and login are left", () => {
    expect(obsidianTaken(all)).toEqual(["programme", "start", "track", "about"]);
    expect(onboardingSteps({ tracks: 3, groups: 23, leftOut: obsidianLeftOut(all, []) })).toEqual(["welcome", "storage", "login"]);
  });

  it("still asks what the link lacks, in its normal step", () => {
    const some = { programme: "ecoba-po2023", firstName: "Kim" };
    expect(obsidianTaken(some)).toEqual(["programme", "about"]);
    // Über dich stays while the Zielnote is missing; Studienbeginn and Variante are asked.
    expect(onboardingSteps({ tracks: 3, groups: 23, leftOut: obsidianLeftOut(some, []) })).toEqual(["welcome", "start", "track", "about", "storage", "login"]);
    expect(onboardingSteps({ tracks: 3, groups: 0, leftOut: obsidianLeftOut({}, []) })).toEqual(["welcome", "programme", "start", "track", "about", "storage", "login"]);
  });

  it("keeps a step the student opened again from Deine Angaben", () => {
    expect(onboardingSteps({ tracks: 3, groups: 23, leftOut: obsidianLeftOut(all, ["start"]) })).toEqual(["welcome", "start", "storage", "login"]);
  });

  it("lists the answers from Obsidian in Deine Angaben from the welcome on, though the path leaves their steps out", () => {
    const steps = onboardingSteps({ tracks: 3, groups: 23, leftOut: obsidianLeftOut(all, []) });
    const taken = obsidianTaken(all);
    expect(summarySteps(steps, "welcome", "welcome", false, taken)).toEqual(["programme", "start", "track", "about"]);
    expect(summarySteps(steps, "login", "login", false, taken)).toEqual(["programme", "start", "track", "about", "storage"]);
    expect(summarySteps(steps, "storage", "storage", true, taken)).toEqual(["programme", "start", "track", "about", "storage"]);
  });

  it("never leaves out the welcome or the login", () => {
    expect(onboardingSteps({ tracks: 1, groups: 0, leftOut: ["welcome", "login", "storage"] })).toEqual(["welcome", "programme", "start", "about", "login"]);
  });
});

describe("stepCount", () => {
  it("counts the decisions without the welcome", () => {
    const steps = onboardingSteps({ tracks: 1, groups: 0 });
    expect(stepCount(steps, "welcome")).toBeNull();
    expect(stepCount(steps, "programme")).toEqual({ index: 1, count: 5 });
    expect(stepCount(steps, "login")).toEqual({ index: 5, count: 5 });
  });

  it("follows a step that appears later (the groups after the central data came)", () => {
    expect(stepCount(onboardingSteps({ tracks: 1, groups: 4 }), "storage")).toEqual({ index: 5, count: 6 });
  });
});

describe("shownStep and neighbour", () => {
  it("falls back to the step before one that no longer applies", () => {
    const steps = onboardingSteps({ tracks: 1, groups: 0 });
    expect(shownStep(steps, "track")).toBe("start");
    expect(shownStep(steps, "interests")).toBe("about");
    expect(shownStep(steps, "storage")).toBe("storage");
  });

  it("goes forward and back through the steps that apply, null at the ends", () => {
    const steps = onboardingSteps({ tracks: 2, groups: 0 });
    expect(neighbour(steps, "start", 1)).toBe("track");
    expect(neighbour(steps, "track", 1)).toBe("about");
    expect(neighbour(steps, "about", 1)).toBe("storage");
    expect(neighbour(steps, "programme", -1)).toBe("welcome");
    expect(neighbour(steps, "welcome", -1)).toBeNull();
    expect(neighbour(steps, "login", 1)).toBeNull();
  });
});

describe("stepColumn", () => {
  it("takes about two thirds of an iPad, at least 560 pt, never past the margins", () => {
    expect(stepColumn(1376, 20)).toBe(917);
    expect(stepColumn(1032, 20)).toBe(688);
    expect(stepColumn(744, 20)).toBe(560);
    expect(stepColumn(580, 20)).toBe(540);
  });
});

describe("summarySteps", () => {
  const steps = onboardingSteps({ tracks: 3, groups: 23 });

  it("lists nothing on the first question, and above the step leaves out the step on screen", () => {
    expect(summarySteps(steps, "programme", "programme", false)).toEqual([]);
    expect(summarySteps(steps, "about", "about", false)).toEqual(["programme", "start", "track"]);
  });

  it("beside the step lists the step on screen too", () => {
    expect(summarySteps(steps, "programme", "programme", true)).toEqual(["programme"]);
    expect(summarySteps(steps, "about", "about", true)).toEqual(["programme", "start", "track", "about"]);
  });

  it("keeps the answers past the step the student went back to, and never lists the login", () => {
    expect(summarySteps(steps, "start", "storage", false)).toEqual(["programme", "track", "about", "interests", "storage"]);
    expect(summarySteps(steps, "login", "login", true)).toEqual(["programme", "start", "track", "about", "interests", "storage"]);
  });

  it("drops a step that no longer applies (a programme with one Variante)", () => {
    expect(summarySteps(onboardingSteps({ tracks: 1, groups: 0 }), "storage", "storage", false)).toEqual(["programme", "start", "about"]);
  });

  it("knows how far the student came", () => {
    expect(furthestOf("storage", "start")).toBe("storage");
    expect(furthestOf("start", "about")).toBe("about");
  });
});

describe("studyYears", () => {
  it("pairs each winter semester with the summer semester after it, newest first", () => {
    expect(studyYears(["SS 2027", "WS 2026/27", "SS 2026", "WS 2025/26", "SS 2025"])).toEqual([
      { winter: "WS 2026/27", summer: "SS 2027" },
      { winter: "WS 2025/26", summer: "SS 2026" },
      { winter: null, summer: "SS 2025" },
    ]);
  });

  it("leaves the summer cell empty where the year's summer is not a choice yet", () => {
    expect(studyYears(["WS 2027/28", "SS 2027", "WS 2026/27"])).toEqual([
      { winter: "WS 2027/28", summer: null },
      { winter: "WS 2026/27", summer: "SS 2027" },
    ]);
  });
});

describe("sideColumns", () => {
  it("gives Deine Angaben about a third of a wide iPad and the step the rest between the margins", () => {
    // 13" landscape, 11" landscape, 13" upright.
    expect(sideColumns(1376, 20, 32)).toEqual({ side: 480, step: 824 });
    expect(sideColumns(1180, 20, 32)).toEqual({ side: 425, step: 683 });
    expect(sideColumns(1032, 20, 32)).toEqual({ side: 372, step: 588 });
  });

  it("never narrows Deine Angaben below a row's title and its state side by side", () => {
    expect(sideColumns(800, 20, 32).side).toBe(320);
  });
});
