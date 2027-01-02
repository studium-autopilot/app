import { programmeFamilies } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { programmeGroups } from "./profileChoices";
import { programmeHits } from "./programmeHits";

const names = (query: string) => programmeHits(query)?.map((row) => row.name);

describe("programmeHits", () => {
  it("leaves the tabs alone while nothing is typed, and finds none for a programme the app doesn't have", () => {
    expect(programmeHits("  ")).toBeNull();
    expect(names("Schulpsychologie")).toEqual([]);
  });

  it("finds every row of the tabs by its own name, a renamed programme under both", () => {
    const rows = programmeGroups(programmeFamilies()).flatMap((group) =>
      group.sections.flatMap((section) => section.rows),
    );
    for (const { name } of rows) expect(names(name)).toContain(name);
    expect(names("English and American Studies")).toContain("B.A. English and American Studies");
    expect(names("Anglistik")).toContain("B.A. Anglistik / Amerikanistik");
    expect(names("MADRE")).toEqual(["M.A. Demokratie und Regieren in der Europäischen Union"]);
  });

  it("finds across the degrees, by the name in the other language too", () => {
    expect(names("politik lehramt")).toEqual([
      "B.Ed. Lehramt Gymnasium, Fach Politikwissenschaft",
      "M.Ed. Lehramt Gymnasium, Fach Politikwissenschaft",
    ]);
    expect(names("master computer science")).toContain("M.Sc. Informatik");
  });
});
