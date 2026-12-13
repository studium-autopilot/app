import { PICKABLE_PROGRAMMES, programmeFamilies, PROGRAMMES, type Degree, type Faculty, type Programme } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { poLabel, poMeta, programmeGroups, renamedLine } from "./profileChoices";

// Invented programmes: two faculties under Bachelor, one under Master, one programme with two POs, one renamed with its new PO.
const programme = (id: string, name: string, degree: Degree, faculty: Faculty, from: Programme["po"]["from"] = null, family?: string): Programme => ({
  id,
  name,
  degree,
  department: "test",
  faculty,
  family: family ?? id.replace(/-po\d{4}$/, ""),
  po: { name: `PO ${id.slice(-4)}`, from, until: null, sources: [] },
});
const FAMILIES = programmeFamilies([
  programme("bsc-zoologie-po2024", "B.Sc. Zoologie", "bachelor", "mathnat"),
  programme("ba-ethnologie-po2021", "B.A. Ethnologie", "bachelor", "phil", "WS 2021/22"),
  programme("ba-ethnologie-po2026", "B.A. Ethnologie", "bachelor", "phil", "WS 2026/27"),
  programme("bsc-astronomie-po2024", "B.Sc. Astronomie", "bachelor", "mathnat"),
  programme("bsc-oekonomie-po2024", "B.Sc. Ökonomie", "bachelor", "wiso"),
  programme("msc-astronomie-po2024", "M.Sc. Astronomie", "master", "mathnat"),
  programme("ma-paedagogik-po2018", "M.A. Pädagogik", "master", "wiso", "WS 2018/19", "ma-bildung"),
  programme("ma-bildung-po2026", "M.A. Bildung", "master", "wiso", "WS 2026/27"),
]);

describe("programmeGroups", () => {
  it("lists a programme with two POs once, by faculty in a tab with several, each by name", () => {
    const [bachelor, master] = programmeGroups(FAMILIES);
    expect(bachelor?.sections.map((s) => [s.label, s.rows.map((r) => r.family.family)])).toEqual([
      ["Mathematik und Naturwissenschaften", ["bsc-astronomie", "bsc-zoologie"]],
      ["Philosophische Fakultät", ["ba-ethnologie"]],
      ["Wirtschafts- und Sozialwissenschaften", ["bsc-oekonomie"]],
    ]);
    expect(bachelor?.sections[1]?.rows[0]?.family.pos.map((p) => p.id)).toEqual(["ba-ethnologie-po2026", "ba-ethnologie-po2021"]);
    expect(master?.sections.map((s) => s.label)).toEqual(["Mathematik und Naturwissenschaften", "Wirtschafts- und Sozialwissenschaften"]);
  });

  it("lists a renamed programme under each of its names, the former one saying what it is called now", () => {
    const master = programmeGroups(FAMILIES)[1];
    const rows = master?.sections[1]?.rows ?? [];
    expect(rows.map((r) => [r.name, r.family.family])).toEqual([
      ["M.A. Bildung", "ma-bildung"],
      ["M.A. Pädagogik", "ma-bildung"],
    ]);
    expect(rows.map(renamedLine)).toEqual([null, "Heißt seit WS 2026/27 Bildung"]);
    // Its POs carry the name of each; a programme with one name keeps its POs' names alone.
    const [bildung, paedagogik] = rows[0]?.family.pos ?? [];
    expect(bildung && rows[0] ? poLabel(rows[0].family, bildung) : null).toBe("PO 2026 (M.A. Bildung)");
    expect(paedagogik && rows[0] ? poLabel(rows[0].family, paedagogik) : null).toBe("PO 2018 (M.A. Pädagogik)");
    const ethnologie = FAMILIES.find((f) => f.family === "ba-ethnologie");
    expect(ethnologie?.pos.map((p) => poLabel(ethnologie, p))).toEqual(["PO 2026", "PO 2021"]);
  });

  it("gives a tab of one faculty no heading", () => {
    const groups = programmeGroups(FAMILIES.filter((f) => f.faculty !== "wiso"));
    expect(groups[1]?.sections.map((s) => s.label)).toEqual([null]);
  });

  it("shows every bundled PO under its own name, each programme once per name, with headings only in tabs of several faculties", () => {
    const groups = programmeGroups(programmeFamilies());
    const rows = groups.flatMap((g) => g.sections.flatMap((s) => s.rows));
    const ids = [...new Set(rows.map((r) => r.family))].flatMap((f) => f.pos.map((p) => p.id));
    // Every catalog the picker offers: all but the Bildungswissenschaften, which a Lehramt degree fills by itself.
    expect([...ids].sort()).toEqual(PICKABLE_PROGRAMMES.map((p) => p.id).sort());
    expect(PROGRAMMES.filter((p) => !ids.includes(p.id)).every((p) => p.part?.role === "education")).toBe(true);
    for (const programme of PICKABLE_PROGRAMMES) {
      expect(rows.filter((r) => r.name === programme.name && r.family.pos.includes(programme)), programme.id).toHaveLength(1);
    }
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
