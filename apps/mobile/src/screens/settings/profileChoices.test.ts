import { programmeFamilies, PROGRAMMES, type Degree, type Faculty, type Programme } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { poMeta, programmeGroups } from "./profileChoices";

// Invented programmes: two faculties under Bachelor, one under Master, one programme with two POs.
const programme = (id: string, name: string, degree: Degree, faculty: Faculty, from: Programme["po"]["from"] = null): Programme => ({
  id,
  name,
  degree,
  department: "test",
  faculty,
  family: id.replace(/-po\d{4}$/, ""),
  po: { name: `PO ${id.slice(-4)}`, from, until: null, sources: [] },
});
const FAMILIES = programmeFamilies([
  programme("bsc-zoologie-po2024", "B.Sc. Zoologie", "bachelor", "mathnat"),
  programme("ba-ethnologie-po2021", "B.A. Ethnologie", "bachelor", "phil", "WS 2021/22"),
  programme("ba-ethnologie-po2026", "B.A. Ethnologie", "bachelor", "phil", "WS 2026/27"),
  programme("bsc-astronomie-po2024", "B.Sc. Astronomie", "bachelor", "mathnat"),
  programme("bsc-oekonomie-po2024", "B.Sc. Ökonomie", "bachelor", "wiso"),
  programme("msc-astronomie-po2024", "M.Sc. Astronomie", "master", "mathnat"),
]);

describe("programmeGroups", () => {
  it("lists a programme with two POs once, by faculty in a tab with several, each by name", () => {
    const [bachelor, master] = programmeGroups(FAMILIES);
    expect(bachelor?.sections.map((s) => [s.label, s.families.map((f) => f.family)])).toEqual([
      ["Mathematik und Naturwissenschaften", ["bsc-astronomie", "bsc-zoologie"]],
      ["Philosophische Fakultät", ["ba-ethnologie"]],
      ["Wirtschafts- und Sozialwissenschaften", ["bsc-oekonomie"]],
    ]);
    expect(bachelor?.sections[1]?.families[0]?.pos.map((p) => p.id)).toEqual(["ba-ethnologie-po2026", "ba-ethnologie-po2021"]);
    // A tab of one faculty needs no heading.
    expect(master?.sections.map((s) => s.label)).toEqual([null]);
  });

  it("shows every bundled PO in exactly one row, with headings only in tabs of several faculties", () => {
    const groups = programmeGroups(programmeFamilies());
    const ids = groups.flatMap((g) => g.sections.flatMap((s) => s.families.flatMap((f) => f.pos.map((p) => p.id))));
    expect([...ids].sort()).toEqual(PROGRAMMES.map((p) => p.id).sort());
    for (const group of groups) {
      const headed = group.sections.length > 1;
      expect(group.sections.every((s) => (s.label !== null) === headed)).toBe(true);
    }
  });
});

describe("poMeta", () => {
  it("says from when and until when a PO applies, as far as the app knows", () => {
    expect(poMeta({ name: "PO 2018", from: "WS 2018/19", until: "2027-09-30", sources: [] })).toBe("Seit WS 2018/19 · gilt bis 30.09.2027");
    expect(poMeta({ name: "PO 2023", from: "WS 2023/24", until: null, sources: [] })).toBe("Seit WS 2023/24");
    expect(poMeta({ name: "PO 2015", from: null, until: null, sources: [] })).toBeNull();
  });
});
