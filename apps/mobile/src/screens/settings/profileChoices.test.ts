import {
  familyOf,
  frameOf,
  PICKABLE_PROGRAMMES,
  poChoices,
  programmeFamilies,
  PROGRAMMES,
  type Degree,
  type Faculty,
  type Frame,
  type Programme,
  type ProgrammeId,
  type SemesterName,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { partInSlot, partSections, poHint, poLabel, poMeta, programmeGroups, renamedLine } from "./profileChoices";

// Invented programmes: two faculties under Bachelor, one under Master, one programme with two POs, one renamed with its new PO.
const programme = (
  id: string,
  name: string,
  degree: Degree,
  faculty: Faculty,
  from: Programme["po"]["from"] = null,
  family?: string,
): Programme => ({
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
    expect(bachelor?.sections[1]?.rows[0]?.family.pos.map((p) => p.id)).toEqual([
      "ba-ethnologie-po2026",
      "ba-ethnologie-po2021",
    ]);
    expect(master?.sections.map((s) => s.label)).toEqual([
      "Mathematik und Naturwissenschaften",
      "Wirtschafts- und Sozialwissenschaften",
    ]);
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
      expect(
        rows.filter((r) => r.name === programme.name && r.family.pos.includes(programme)),
        programme.id,
      ).toHaveLength(1);
    }
    for (const group of groups) {
      const headed = group.sections.length > 1;
      expect(group.sections.every((s) => (s.label !== null) === headed)).toBe(true);
    }
  });
});

describe("poMeta", () => {
  it("says from when and until when a PO applies, as far as the app knows", () => {
    expect(poMeta({ name: "PO 2018", from: "WS 2018/19", until: "2027-09-30", sources: [] })).toBe(
      "Seit WS 2018/19 · gilt bis 30.09.2027",
    );
    expect(poMeta({ name: "PO 2023", from: "WS 2023/24", until: null, sources: [] })).toBe("Seit WS 2023/24");
    expect(poMeta({ name: "PO 2015", from: null, until: null, sources: [] })).toBeNull();
  });

  it("says that an old PO is only for those who applied to stay in it", () => {
    expect(
      poMeta({ name: "PO 2020", from: "WS 2021/22", until: null, onApplicationBy: "2025-03-31", sources: [] }),
    ).toBe("Seit WS 2021/22 · nur mit Antrag bis 31.03.2025");
  });
});

describe("poHint", () => {
  const hint = (id: ProgrammeId, start: SemesterName) => {
    const family = familyOf(id);
    if (!family) throw new Error(id);
    return poHint(family, poChoices(family, start, "2027-01-02"), start);
  };

  it("names the PO of the study start, and what would make it another", () => {
    expect(hint("bsc-molekulare-medizin-po2023", "WS 2022/23")).toBe(
      "Mit Studienbeginn WS 2022/23 studierst du nach der PO 2017, außer du bist in eine neuere gewechselt.",
    );
    expect(hint("bsc-hebammenwissenschaft-po2024", "WS 2023/24")).toBe(
      "Mit Studienbeginn WS 2023/24 studierst du nach der PO 2024, außer du hast bis 31.03.2025 beantragt, in der PO 2020 zu bleiben.",
    );
  });
});

describe("the part step", () => {
  const frame = (id: string) => frameOf(id) as Frame;
  const BIWI = "bed-bildungswissenschaften-po2015";

  it("finds the part in the step's slot, never the first part: a Lehramt subject's slot is the first subject's too", () => {
    expect(
      partInSlot({ frame: frame("bed2015"), parts: ["bed-wiwi-po2015", BIWI], missing: ["subject"] }),
    ).toBeUndefined();
    expect(
      partInSlot({ frame: frame("bed2015"), parts: ["bed-test-po2015", "bed-wiwi-po2015", BIWI], missing: [] }),
    ).toBe("bed-wiwi-po2015");
    expect(partInSlot({ frame: frame("krpo2021"), parts: ["hf-test-po2021"], missing: ["minor"] })).toBeUndefined();
    expect(partInSlot({ frame: frame("krpo2021"), parts: ["hf-test-po2021", "nf-bwl-po2023"], missing: [] })).toBe(
      "nf-bwl-po2023",
    );
  });

  // Invented Nebenfächer: two POs of one subject, one without a part's short name, two faculties.
  const part = (id: string, name: string, faculty: Faculty, short?: string, family?: string): Programme => ({
    ...programme(id, name, "minor", faculty, null, family),
    ...(short
      ? { part: { frame: "krpo2021", role: "minor", subject: id.split("-")[1] ?? id, name: short, sources: [] } }
      : {}),
  });
  const rows = (options: readonly Programme[]) =>
    partSections(options).map((section) => [section.label, section.rows.map((row) => row.name)]);

  it("lists one row per subject under its short name, by faculty only where there are several", () => {
    expect(partSections([])).toEqual([]);
    const geschichte = [
      part("nf-geschichte-po2021", "Nebenfach Geschichte (Bachelor)", "phil", "Geschichte"),
      part("nf-geschichte-po2026", "Nebenfach Geschichte (Bachelor)", "phil", "Geschichte"),
    ];
    expect(rows([...geschichte, part("nf-ethik-po2021", "Nebenfach Ethik (Bachelor)", "phil")])).toEqual([
      [null, ["Geschichte", "Nebenfach Ethik (Bachelor)"]],
    ]);
    const sections = rows([
      ...geschichte,
      part("nf-bwl-po2023", "Nebenfach BWL (Bachelor)", "wiso", "Betriebswirtschaftslehre"),
    ]);
    expect(sections.map(([, names]) => names)).toEqual([["Geschichte"], ["Betriebswirtschaftslehre"]]);
    expect(sections.every(([label]) => label !== null)).toBe(true);
  });

  it("expands a renamed part programme under both of its short names like programmeGroups", () => {
    const renamed = [
      part("nf-paedagogik-po2018", "Nebenfach Pädagogik (Bachelor)", "wiso", "Pädagogik", "nf-bildung"),
      part("nf-bildung-po2026", "Nebenfach Bildung (Bachelor)", "wiso", "Bildung", "nf-bildung"),
    ];
    expect(rows(renamed)).toEqual([[null, ["Bildung", "Pädagogik"]]]);
  });
});
