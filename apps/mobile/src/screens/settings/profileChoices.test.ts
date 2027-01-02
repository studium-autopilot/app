import {
  frameOf,
  PICKABLE_PROGRAMMES,
  programmeFamilies,
  PROGRAMMES,
  type Degree,
  type Faculty,
  type Frame,
  type Programme,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import {
  olderPoNote,
  partInSlot,
  partSections,
  poLabel,
  poMeta,
  programmeGroups,
  renamedLine,
  studyStartChoices,
} from "./profileChoices";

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
});

describe("studyStartChoices", () => {
  it("lists six years, and six more at a time until the start it has to reach", () => {
    const ends = (reach?: string[]) => {
      const choices = studyStartChoices("2026-11-09", reach);
      return [choices[0], choices.at(-1), choices.length];
    };
    expect(ends()).toEqual(["SS 2027", "SS 2021", 13]);
    expect(ends(["WS 2024/25"])).toEqual(["SS 2027", "SS 2021", 13]);
    expect(ends(["WS 2020/21"])).toEqual(["SS 2027", "SS 2015", 25]);
    expect(ends(["WS 1999/00", "WS 2020/21"])).toEqual(["SS 2027", "SS 1997", 61]);
  });
});

describe("olderPoNote", () => {
  it("says for a start before every PO of the app that it has none for it, and which one it counts by", () => {
    expect(olderPoNote("bsc-informatik-po2021", "WS 2014/15")).toBe(
      "Für B.Sc. Informatik mit Studienbeginn WS 2014/15 hat die App keine Prüfungsordnung. Sie rechnet nach der PO 2021 (seit WS 2021/22). Gilt für dich eine ältere, können Module, ECTS, Note und Fristen abweichen.",
    );
    expect(olderPoNote("bsc-informatik-po2021", "WS 2021/22")).toBeNull();
    // A start under the older of two POs has its own, also where the student counts by the newer one.
    expect(olderPoNote("bsc-physik-po2022", "WS 2014/15")).toBeNull();
    expect(olderPoNote("bsc-physik-po2013", "SS 2013")).toContain("nach der PO 2013 (seit WS 2013/14)");
    // A PO whose first semester the app doesn't know, and a programme it doesn't have, claim nothing.
    expect(olderPoNote("bed-wiwi-po2015", "WS 1999/00")).toBeNull();
    expect(olderPoNote("other", "WS 1999/00")).toBeNull();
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
