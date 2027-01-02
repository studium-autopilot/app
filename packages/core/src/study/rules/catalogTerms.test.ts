/// <reference types="vite/client" />
/**
 * No catalog sends a student to a module in a term it isn't offered in: neither its recommended semester, where the plan suggests
 * it, nor its place in a model plan. Study semesters count from the winter, when the programmes start.
 */
import { describe, expect, it } from "vitest";
import type { ModuleFacts, ProgrammeCatalog } from "./types";

const files = import.meta.glob<{ default: unknown }>("../../../data/catalogs/*.json", { eager: true });
const catalogs = Object.values(files).map((file) => file.default as ProgrammeCatalog);

/** Whether the module runs in study semester `semester`; yes where its source names no term. */
const offeredIn = ({ offered }: ModuleFacts, semester: number) =>
  offered.length === 0 || offered.includes(semester % 2 === 1 ? "winter" : "summer");

/** Where the sources themselves disagree and no reading fits them all: the reason, which the catalog's gaps explain at length. */
const PRINTED_SO: Readonly<Record<string, string>> = {
  "bsc-psychologie-po2026 BPSY-PSYDIAG":
    "ordinance, overview and plan say FS 4, only the module's page says every winter (gap diagnosticsTerm)",
};

/** The modules the catalog recommends or plans only for terms they aren't offered in. A module over two semesters fits with one. */
function misplaced(catalog: ProgrammeCatalog): string[] {
  const plans = Object.values(catalog.rules).map(
    ({ modelPlan }) =>
      (code: string) =>
        modelPlan.flatMap((entry) => (entry.kind === "module" && entry.code === code ? [entry.studySemester] : [])),
  );
  return catalog.modules
    .filter((module) => {
      const fits = (semesters: readonly number[]) => semesters.some((semester) => offeredIn(module, semester));
      const planned = plans.map((semesters) => semesters(module.code)).filter((semesters) => semesters.length > 0);
      if (planned.some((semesters) => !fits(semesters))) return true;
      return module.recommendedSemester > 0 && !fits([module.recommendedSemester, ...planned.flat()]);
    })
    .map((module) => `${catalog.id} ${module.code}`);
}

describe("the terms of the bundled catalogs", () => {
  it("place every module in a semester it is offered in, except where the sources contradict each other", () => {
    expect(catalogs.flatMap(misplaced)).toEqual(Object.keys(PRINTED_SO));
  });

  it("finds a module planned for the wrong term, one recommended for it, and lets one over two semesters pass", () => {
    const winter = { code: "A", offered: ["winter"], recommendedSemester: 1 };
    const at = (...semesters: number[]) => ({
      modelPlan: semesters.map((studySemester) => ({ kind: "module", studySemester, ects: 3, code: "A" })),
    });
    const catalog = (module: object, plan: object) =>
      ({ id: "x", modules: [module], rules: { only: plan } }) as unknown as ProgrammeCatalog;
    expect(misplaced(catalog(winter, at(2)))).toEqual(["x A"]);
    expect(misplaced(catalog({ ...winter, recommendedSemester: 2 }, at()))).toEqual(["x A"]);
    expect(misplaced(catalog({ ...winter, recommendedSemester: 2 }, at(2, 3)))).toEqual([]);
  });
});
