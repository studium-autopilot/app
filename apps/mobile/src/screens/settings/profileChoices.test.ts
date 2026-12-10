import { PROGRAMMES } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { leaveChoices, programmeGroups, rowNames, studyStartChoices, trackChoices } from "./profileChoices";

describe("Studienbeginn choices", () => {
  it("run from the coming semester back six years, newest first", () => {
    const choices = studyStartChoices("2026-11-09");
    expect(choices).toHaveLength(13);
    expect(choices.slice(0, 3)).toEqual(["SS 2027", "WS 2026/27", "SS 2026"]);
    expect(choices.at(-1)).toBe("SS 2021");
  });

  it("keep a chosen start outside that range, so the menu still shows it", () => {
    expect(studyStartChoices("2026-11-09", "WS 2025/26")).toEqual(studyStartChoices("2026-11-09"));
    expect(studyStartChoices("2026-11-09", "WS 2018/19").slice(-2)).toEqual(["SS 2021", "WS 2018/19"]);
  });
});

describe("Urlaubssemester choices", () => {
  it("run from the study start to the coming semester and keep a marked one outside", () => {
    expect(leaveChoices("WS 2025/26", "2026-11-09", [])).toEqual(["WS 2025/26", "SS 2026", "WS 2026/27", "SS 2027"]);
    expect(leaveChoices(null, "2026-11-09", ["SS 2025"])).toEqual(["SS 2025", "WS 2026/27", "SS 2027"]);
  });
});

describe("Variante choices", () => {
  it("list the programme's Varianten and noch offen", () => {
    const tracks = [
      { id: "economics", name: "Economics" },
      { id: "business", name: "Business Administration" },
    ];
    expect(trackChoices({ tracks })).toEqual([
      { key: "economics", label: "Economics" },
      { key: "business", label: "Business Administration" },
      { key: "open", label: "noch offen" },
    ]);
  });

  it("offer nothing where the programme has a single Variante", () => {
    expect(trackChoices({ tracks: [{ id: "general", name: "General Management" }] })).toEqual([]);
  });
});

describe("programme picker", () => {
  it("groups every programme by degree, in the list's order", () => {
    const groups = programmeGroups(PROGRAMMES);
    expect(groups.map((g) => g.label)).toEqual(["Bachelor", "Master", "Lehramt", "Nebenfach"]);
    expect(groups.flatMap((g) => g.programmes)).toEqual([...PROGRAMMES]);
  });
});

describe("programme rows under their tab", () => {
  it("leave out the degree every name of the tab starts with", () => {
    expect(rowNames(["M.Sc. Economics", "M.Sc. European Management"])).toEqual(["Economics", "European Management"]);
    expect(rowNames(["Nebenfach Betriebswirtschaftslehre (Bachelor)", "Nebenfach Volkswirtschaftslehre (Bachelor)"])).toEqual([
      "Betriebswirtschaftslehre (Bachelor)",
      "Volkswirtschaftslehre (Bachelor)",
    ]);
  });

  it("keep it where the names differ in it, and for a tab of one", () => {
    expect(rowNames(["B.Ed. Lehramt Gymnasium", "M.Ed. Lehramt Gymnasium"])).toEqual(["B.Ed. Lehramt Gymnasium", "M.Ed. Lehramt Gymnasium"]);
    expect(rowNames(["B.Sc. Economics"])).toEqual(["B.Sc. Economics"]);
  });

  it("leave every row of the real tabs a name", () => {
    for (const group of programmeGroups(PROGRAMMES)) {
      for (const name of rowNames(group.programmes.map((p) => p.name))) expect(name.trim().length).toBeGreaterThan(3);
    }
  });
});
