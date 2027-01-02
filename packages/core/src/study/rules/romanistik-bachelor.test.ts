/**
 * The B.A. Französisch, Italienisch and Spanisch as Hauptfach and Nebenfach, PO 2022 and PO 2016, with invented students: a
 * complete plan passes in every language, a typical mistake fails, two Romance languages share the Fachwissenschaftlicher
 * Einstieg, and each Fachnote and a degree's Gesamtnote are worked out by hand.
 */
import { describe, expect, it } from "vitest";
import hfFra22Json from "../../../data/catalogs/hf-franzoesisch-po2022.json";
import hfIta22Json from "../../../data/catalogs/hf-italienisch-po2022.json";
import hfSpa22Json from "../../../data/catalogs/hf-spanisch-po2022.json";
import nfFra22Json from "../../../data/catalogs/nf-franzoesisch-po2022.json";
import nfIta22Json from "../../../data/catalogs/nf-italienisch-po2022.json";
import nfSpa22Json from "../../../data/catalogs/nf-spanisch-po2022.json";
import hfFra16Json from "../../../data/catalogs/hf-franzoesisch-po2016.json";
import hfIta16Json from "../../../data/catalogs/hf-italienisch-po2016.json";
import hfSpa16Json from "../../../data/catalogs/hf-spanisch-po2016.json";
import nfFra16Json from "../../../data/catalogs/nf-franzoesisch-po2016.json";
import nfIta16Json from "../../../data/catalogs/nf-italienisch-po2016.json";
import nfSpa16Json from "../../../data/catalogs/nf-spanisch-po2016.json";
import { catalogOf } from "../catalog/degree";
import type { ModuleState } from "../plan/status";
import { studyRulesOf } from "../regulations/registry";
import type { OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const hfFra22 = hfFra22Json as unknown as ProgrammeCatalog;
const hfIta22 = hfIta22Json as unknown as ProgrammeCatalog;
const hfSpa22 = hfSpa22Json as unknown as ProgrammeCatalog;
const nfFra22 = nfFra22Json as unknown as ProgrammeCatalog;
const nfIta22 = nfIta22Json as unknown as ProgrammeCatalog;
const nfSpa22 = nfSpa22Json as unknown as ProgrammeCatalog;
const hfFra16 = hfFra16Json as unknown as ProgrammeCatalog;
const hfIta16 = hfIta16Json as unknown as ProgrammeCatalog;
const hfSpa16 = hfSpa16Json as unknown as ProgrammeCatalog;
const nfFra16 = nfFra16Json as unknown as ProgrammeCatalog;
const nfIta16 = nfIta16Json as unknown as ProgrammeCatalog;
const nfSpa16 = nfSpa16Json as unknown as ProgrammeCatalog;

const planned = (codes: readonly string[]): ModuleState[] => codes.map((code) => ({ code, status: "planned" }));
/** Passed modules with their grades; `null` is an ungraded one. */
const passed = (grades: Readonly<Record<string, number | null>>): ModuleState[] =>
  Object.entries(grades).map(([code, grade]) => ({ code, status: "passed", ...(grade === null ? {} : { grade }) }));
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
const total = (check: ReturnType<typeof planCheck>) => check.blocks.reduce((sum, b) => sum + b.ects, 0);
const own = (block: string, ects: number): OwnCourse => ({
  id: block,
  title: "Erfundener Kurs",
  ects,
  passed: true,
  block,
});

const PO_2022 = [
  ["FRA", hfFra22, nfFra22],
  ["ITA", hfIta22, nfIta22],
  ["SPA", hfSpa22, nfSpa22],
] as const;
const PO_2016 = [
  ["FRA", hfFra16, nfFra16],
  ["ITA", hfIta16, nfIta16],
  ["SPA", hfSpa16, nfSpa16],
] as const;
const codes = (lang: string, names: readonly string[]) => names.map((name) => `${lang}_BA_${name}`);
const SHARED = ["L I", "L II", "S I", "S II", "P I", "P II", "P III"];
const MAJOR = [...SHARED, "L III", "S III", "FWE", "PS", "BA"];
const OLD_MAJOR = ["LKW I", "SW I", "SP I", "LKW II", "SW II", "SP II", "SP III", "LKW III", "SW III"];
const OLD_MINOR = ["LKW I", "SW I", "SP I", "LKW II", "SW II", "SP II", "VT"];
const keySkills = own("keySkills", 21);

describe.each(PO_2022)("B.A. %s, PO 2022", (lang, major, minor) => {
  it("passes the Hauptfach's twelve modules with 21 CP of überfachliche Kompetenzen, 120 CP", () => {
    const check = planCheck(major, planned(codes(lang, MAJOR)), [keySkills], "standard");
    expect(failing(check)).toEqual([]);
    expect(total(check)).toBe(120);
  });

  it("passes the Nebenfach with the Einstieg and one Individuelle Vertiefung, 60 CP, and fails without a Vertiefung", () => {
    const check = planCheck(minor, planned(codes(lang, [...SHARED, "FWE", "VT_L"])), [], "standard");
    expect(failing(check)).toEqual([]);
    expect(total(check)).toBe(60);
    expect(failing(planCheck(minor, planned(codes(lang, [...SHARED, "FWE"])), [], "standard"))).toEqual(["electives"]);
  });

  it("averages the graded modules by CP, the Bachelorarbeit among them (BT § 13) and the ungraded Einstieg outside", () => {
    const grades = { "L I": 2.0, "S II": 1.3, "P I": 2.7, FWE: null, BA: 1.7 };
    const transcript = passed(Object.fromEntries(Object.entries(grades).map(([m, g]) => [`${lang}_BA_${m}`, g])));
    // (6 · 2,0 + 9 · 1,3 + 6 · 2,7 + 15 · 1,7) / 36 = 65,4 / 36 = 1,8166…, cut to 1,81.
    expect(overallGrade(major, transcript, "standard", [keySkills]).grade).toBe(1.81);
  });
});

describe.each(PO_2016)("B.A. %s, PO 2016", (lang, major, minor) => {
  const thesis = `ROM16-${lang}_BA_BA`;
  const practice = `ROM16-${lang}_BA_PS`;

  it("passes the Hauptfach with 120 CP and the Nebenfach with 60, and fails with 15 CP of überfachliche Kompetenzen", () => {
    const modules = [...codes(lang, OLD_MAJOR), practice, thesis];
    const check = planCheck(major, planned(modules), [keySkills], "standard");
    expect(failing(check)).toEqual([]);
    expect(total(check)).toBe(120);
    expect(failing(planCheck(major, planned(modules), [own("keySkills", 15)], "standard"))).toEqual(["keySkills"]);
    const nebenfach = planCheck(minor, planned(codes(lang, OLD_MINOR)), [], "standard");
    expect(nebenfach.ok).toBe(true);
    expect(total(nebenfach)).toBe(60);
  });

  it("counts the thesis 20 % and LKW III and SW III double, and leaves the first year out (BT § 10 Abs. 1)", () => {
    const grades = {
      "LKW I": 4.0,
      "LKW II": 2.0,
      "SW II": 1.7,
      "SP II": 2.3,
      "SP III": 1.3,
      "LKW III": 1.0,
      "SW III": 2.0,
    };
    const transcript = Object.fromEntries(Object.entries(grades).map(([m, g]) => [`${lang}_BA_${m}`, g]));
    // (9 · 2,0 + 9 · 1,7 + 6 · 2,3 + 6 · 1,3 + 2 · 12 · 1,0 + 2 · 12 · 2,0) / (30 + 48) = 126,9 / 78 = 1,6269…;
    // 0,2 · 1,3 + 0,8 · 1,6269… = 1,5615…, cut to 1,56.
    expect(overallGrade(major, passed({ ...transcript, [thesis]: 1.3 }), "standard", [keySkills]).grade).toBe(1.56);
  });

  it("averages the Nebenfach's later modules alone (BT § 10 Abs. 2)", () => {
    const transcript = passed({ [`${lang}_BA_SP I`]: 3.7, [`${lang}_BA_LKW II`]: 2.0, [`${lang}_BA_VT`]: 1.3 });
    // (9 · 2,0 + 12 · 1,3) / 21 = 33,6 / 21 = 1,6.
    expect(overallGrade(minor, transcript, "standard").grade).toBe(1.6);
  });

  it("ends for its students on 31 March 2028", () => {
    for (const { id } of [major, minor]) expect(studyRulesOf(id)?.po.until, id).toBe("2028-03-31");
  });
});

describe("B.A. Französisch with Nebenfach Spanisch, PO 2022", () => {
  const degree = catalogOf({
    programme: "hf-franzoesisch-po2022",
    parts: ["hf-franzoesisch-po2022", "nf-spanisch-po2022"],
  });
  const french = codes("FRA", MAJOR);

  it("wants both Vertiefungen in Spanisch, since the Einstieg counts in the Hauptfach", () => {
    const check = planCheck(
      degree,
      planned([...french, ...codes("SPA", [...SHARED, "VT_L", "VT_S"])]),
      [keySkills],
      "standard",
    );
    expect(failing(check)).toEqual([]);
    expect(total(check)).toBe(180);
    // Both are compulsory, and an Einstieg taken again counts nowhere.
    const again = planCheck(degree, planned([...french, "SPA_BA_FWE"]), [keySkills], "standard");
    expect(failing(again)).toEqual([]);
    expect(total(again)).toBe(180);
  });

  it("weighs the two Fachgesamtnoten 99 : 60, cut to one decimal (KRPO § 35)", () => {
    const transcript = passed({
      "FRA_BA_L I": 2.0,
      "FRA_BA_S II": 1.3,
      "FRA_BA_P I": 2.7,
      FRA_BA_BA: 1.7,
      "SPA_BA_S II": 2.0,
      SPA_BA_VT_L: 1.0,
    });
    const grade = overallGrade(degree, transcript, "standard", [keySkills]);
    // Hauptfach 1,81 (above); Nebenfach (9 · 2,0 + 6 · 1,0) / 15 = 1,6; (99 · 1,81 + 60 · 1,6) / 159 = 1,7307… → 1,7.
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.81, 1.6]);
    expect(grade.grade).toBe(1.7);
  });
});
