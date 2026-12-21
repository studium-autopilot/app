import { describe, expect, it } from "vitest";
import gmJson from "../../../data/catalogs/msc-general-management-po2023.json";
import emJson from "../../../data/catalogs/msc-european-management-po2023.json";
import ibJson from "../../../data/catalogs/msc-international-business-po2023.json";
import afJson from "../../../data/catalogs/msc-accounting-and-finance-po2023.json";
import dsJson from "../../../data/catalogs/msc-data-science-in-business-and-economics-po2023.json";
import meJson from "../../../data/catalogs/msc-management-and-economics-po2023.json";
import type { ModuleState } from "../plan/status";
import { areaCheck } from "./areas";
import type { OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog, TrackChoice } from "./types";

const gm = gmJson as unknown as ProgrammeCatalog;
const em = emJson as unknown as ProgrammeCatalog;
const ib = ibJson as unknown as ProgrammeCatalog;
const af = afJson as unknown as ProgrammeCatalog;
const ds = dsJson as unknown as ProgrammeCatalog;
const me = meJson as unknown as ProgrammeCatalog;

const planned = (code: string, countsIn?: string): ModuleState => ({
  code,
  status: "planned",
  ...(countsIn ? { countsIn } : {}),
});
const passed = (code: string, grade: number): ModuleState => ({ code, status: "passed", grade });
const course = (id: string, block: string, ects: number, grade?: number): OwnCourse => ({
  id,
  title: `Kurs ${id}`,
  ects,
  passed: true,
  block,
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
function expectComplete(catalog: ProgrammeCatalog, states: ModuleState[], courses: OwnCourse[], track: TrackChoice) {
  const check = planCheck(catalog, states, courses, track);
  expect(check.ok).toBe(true);
  expect(areaCheck(catalog, states, track)?.ok).toBe(true);
}

describe("M.Sc. Management programmes", () => {
  it("M.Sc. General Management: example plan, missing Wahlbereich failure, and truncated grade", () => {
    const states = [
      ...["B420", "B440", "B401", "B421", "B425", "B404", "CM5_06", "MA5_06"].map((c) => planned(c)),
      planned("B430A", "hrmAndOrganization"),
    ];
    expectComplete(gm, states, [course("ethik", "externalElectives", 6)], "standard");
    expect(planCheck(gm, states, [], "standard").ok).toBe(false);
    expect(
      overallGrade(
        gm,
        [passed("B420", 1.7), passed("B440", 2.3), { ...passed("B430A", 1.3), countsIn: "hrmAndOrganization" }],
        "standard",
      ).grade,
    ).toBe(1.82);
  });

  it("M.Sc. European Management: variants A & B, overfilled sum failure, and abroad grade", () => {
    const abroad = [course("abroad", "abroad", 60)];
    const varA = [
      ...["B420", "B440", "B401", "B404", "B421", "B425", "E424"].map((c) => planned(c)),
      planned("B430A", "hrmAndOrganization"),
    ];
    expectComplete(em, varA, abroad, "variantA");
    expectComplete(
      em,
      ["B420", "B421", "B425", "B426", "CM5_05", "MA5_05"].map((c) => planned(c)),
      abroad,
      "variantB",
    );
    expect(
      planCheck(
        em,
        ["B420", "B440", "B421", "B425", "B426", "CM5_05", "MA5_05"].map((c) => planned(c)),
        abroad,
        "variantB",
      ).sums[0]?.ok,
    ).toBe(false);
    expect(overallGrade(em, [passed("B420", 1.3)], "variantB", [course("abroad", "abroad", 30, 2.0)]).grade).toBe(1.83);
  });

  it("M.Sc. International Business: with/without language, double degrees, and grade", () => {
    const withL = ["B420", "B490", "B463", "CM5_07", "MA5_07"].map((c) => planned(c));
    const without = [
      ...["B420", "B440", "S411", "B441", "B463B", "CM5_07", "MA5_07"].map((c) => planned(c)),
      planned("S422", "econometrics"),
    ];
    expectComplete(
      ib,
      withL,
      [course("sk1", "languageCulture1", 24), course("abroad", "abroadElectives", 42)],
      "withLanguage",
    );
    expectComplete(
      ib,
      without,
      [course("abroad", "abroadElectives", 33), course("sk2", "languageCulture2", 9)],
      "withoutLanguage",
    );
    expectComplete(
      ib,
      withL.filter((s) => s.code !== "MA5_07"),
      [course("sk1", "languageCulture1", 24), course("abroad", "abroad", 60)],
      "doubleDegreeWithLanguage",
    );
    expect(
      failing(
        planCheck(
          ib,
          without.map((s) => (s.code === "S422" ? planned("S422") : s)),
          [course("abroad", "abroadElectives", 42)],
          "withoutLanguage",
        ),
      ),
    ).toEqual(["core", "specializations"]);
    expect(
      overallGrade(ib, [passed("B420", 1.0), passed("B490", 2.7)], "withLanguage", [
        course("sk1", "languageCulture1", 6, 1.7),
      ]).grade,
    ).toBe(1.81);
  });

  it("M.Sc. Accounting & Finance, Data Science, and Management & Economics: plans, failures, and grades", () => {
    const afStates = [
      ...["B430B", "B400", "B404", "B434", "B464", "B457", "B451A", "CM5_01", "MA5_01"].map((c) => planned(c)),
      planned("B432B", "electives"),
    ];
    expectComplete(af, afStates, [], "standard");
    expect(failing(planCheck(af, [...afStates, planned("B401")], [], "standard"))).toContain("foundationsFinance");
    expect(overallGrade(af, [passed("B430B", 2.0), passed("B404", 1.3), passed("B434", 3.0)], "standard").grade).toBe(
      2.08,
    );

    const dsStates = [
      ...["S411", "DS400", "B420", "S414", "B421", "DS401", "S412", "DS402", "CM5_09", "DS500", "MA5_09"].map((c) =>
        planned(c),
      ),
      planned("B440", "businessAndEconomics"),
    ];
    expectComplete(ds, dsStates, [], "standard");
    expect(
      areaCheck(
        ds,
        [...dsStates.filter((s) => s.code !== "DS401" && s.code !== "DS402"), planned("E421"), planned("B402")],
        "standard",
      )?.checks.requiredAreas,
    ).toBe(false);
    expect(overallGrade(ds, [passed("DS400", 1.7), passed("S414", 1.0), passed("DS500", 2.3)], "standard").grade).toBe(
      1.91,
    );

    const meStates = [
      ...["B440", "B430B", "E411", "B417", "E432", "CM5_08", "MA5_08"].map((c) => planned(c)),
      planned("B441", "specializationStudies"),
      planned("B432A", "specializationStudies"),
    ];
    expectComplete(me, meStates, [course("health", "externalElectives", 6)], "standard");
    expect(
      planCheck(
        me,
        meStates.map((s) => planned(s.code)),
        [course("health", "externalElectives", 6)],
        "standard",
      ).blocks.find((b) => b.block === "selectedIssues")?.state,
    ).toBe("over");
    expect(overallGrade(me, [passed("E411", 2.7), passed("E432", 1.3), passed("B417", 1.0)], "standard").grade).toBe(
      1.81,
    );
  });
});
