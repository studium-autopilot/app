/**
 * The B.Sc. Geographie (PO 2021) with invented students: a complete plan passes, a typical mistake fails, and a whole transcript
 * gives the Gesamtnote worked out by hand from BT § 11. The programme has no Orientierungsprüfung.
 */
import { describe, expect, it } from "vitest";
import geoJson from "../../../data/catalogs/bsc-geographie-po2021.json";
import type { ModuleState } from "../plan/status";
import type { OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const geo = geoJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const course = (id: string, ects: number, grade?: number): OwnCourse => ({
  id,
  title: `Kurs ${id}`,
  ects,
  passed: true,
  block: "contextSubjects",
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);

const compulsory = [
  "GEO 11",
  "GEO 12",
  "GEO 13",
  "GEO 14",
  "GEO IMP",
  "GEO 21",
  "GEO 22",
  "GEO 23",
  "GEO 24",
  "GEO 25",
  "GEO 31",
  "GEO 32",
  "GEO 33",
  "GEO 34",
  "GEO 42",
  "GEO 43",
  "GEO 45",
  "GEO 51",
  "GEO 52",
  "GEO 61",
];
const context = [course("sq", 21), course("kontext", 3)];

describe("B.Sc. Geographie, PO 2021", () => {
  it("passes a complete plan: Pflichtmodule, one of GEO 41 and GEO 53, 24 CP GEO ÜBK and the Abschlussmodul", () => {
    const check = planCheck(geo, [...compulsory, "GEO 41", "GEO 62"].map(planned), context, "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails with both GEO 41 and GEO 53 and only 21 CP GEO ÜBK", () => {
    const states = [...compulsory, "GEO 41", "GEO 53", "GEO 62"].map(planned);
    expect(failing(planCheck(geo, states, [course("sq", 21)], "standard"))).toEqual([
      ["elective", "over"],
      ["contextSubjects", "under"],
    ]);
  });

  it("weights the Abschlussmodul 25 % and all other graded modules 75 % (BT § 11)", () => {
    const states = [
      ...compulsory.map((code) => (code === "GEO 51" ? passed(code) : passed(code, 2.0))),
      passed("GEO 41", 1.0),
      passed("GEO 62", 1.3),
    ];
    // Other graded modules: 120 CP at 2,0 = 240, GEO 41 6 CP at 1,0 = 6, GEO ÜBK 24 CP at 1,7 = 40,8: 286,8 / 150 = 1,912.
    // 0,75 · 1,912 + 0,25 · 1,3 = 1,434 + 0,325 = 1,759, cut to 1,75; GEO 51 is ungraded.
    expect(overallGrade(geo, states, "standard", [course("sq", 21, 1.7), course("kontext", 3, 1.7)]).grade).toBe(1.75);
  });
});
