import { searchProgrammes, UNIVERSITY_PROGRAMMES } from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({
  Keyboard: { dismiss: () => undefined },
  StyleSheet: { create: (s: unknown) => s },
  View: () => null,
}));
vi.mock("../../ui", () => ({
  Button: () => null,
  Row: () => null,
  RowGroup: () => null,
  SearchField: () => null,
  SPACE: { s: 8 },
  Txt: () => null,
}));

const { programmePickerMatches } = await import("./ProgrammePicker");

describe("programmePickerMatches", () => {
  it("excludes the already picked programme before applying the display limit so 8 rows render and more is exact", () => {
    const allMsc = searchProgrammes("M.Sc.", 1000, UNIVERSITY_PROGRAMMES).hits;
    const picked = allMsc[0]?.name ?? "";
    const result = programmePickerMatches("M.Sc.", picked, 8);
    expect(result.hits).toHaveLength(8);
    expect(result.hits.some((p) => p.name === picked)).toBe(false);
    expect(result.more).toBe(allMsc.length - 1 - 8);
    expect(result.pickedOnly).toBe(false);
  });

  it("marks pickedOnly when the already picked programme was the sole match for the query", () => {
    const result = programmePickerMatches("Global South", "M.A. Cultures of the Global South", 8);
    expect(result).toEqual({ hits: [], more: 0, pickedOnly: true });
    expect(programmePickerMatches("Biotechnologie", "M.A. Cultures of the Global South", 8)).toEqual({
      hits: [],
      more: 0,
      pickedOnly: false,
    });
  });
});
