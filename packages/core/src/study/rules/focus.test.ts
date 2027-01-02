import { describe, expect, it } from "vitest";
import { focusAdviser } from "../../campus";
import { bundledCatalog } from "../catalog/registry";
import { catalogIssues } from "./check";
import { compulsorySws, focusArea, focusGroups, focusRelevant } from "./focus";
import { assignment } from "./track";

const law = bundledCatalog("stex-rechtswissenschaft-po2019");
const focus = law.focus;
if (!focus) throw new Error("law has Schwerpunktbereiche");
const area = (id: string) => {
  const found = focus.areas.find((one) => one.id === id);
  if (!found) throw new Error(id);
  return found;
};
const chosen = (countsIn: string) => [{ code: "SPB", status: "open" as const, countsIn }];

describe("the Schwerpunktbereich", () => {
  it("is one of the ordinance's 13, each with its adviser and page", () => {
    expect(focus.areas.map((one) => one.id).join(" ")).toBe("1a 1b 1c 2 3a 3b 3c 4a 4b 5 6 7a 7b");
    for (const one of focus.areas) {
      expect(focusAdviser(one.id)?.about).toContain(one.id);
      expect(one.page).toMatch(/^https:\/\/uni-tuebingen\.de\/.+\/schwerpunktbereiche\/.+/);
    }
    expect(new Set(focus.areas.map((one) => one.page)).size).toBe(13);
  });

  it("is kept with the module of the Schwerpunktstudium, which still counts where it did", () => {
    expect(focusArea(law, [])).toBeNull();
    expect(focusArea(law, chosen("7a"))?.name).toBe("Kriminalwissenschaften");
    expect(focusArea(law, chosen("8"))).toBeNull();
    const module = law.modules.find((one) => one.code === "SPB");
    expect(module && assignment(law, module, chosen("7a")[0], "winter")?.block.id).toBe("focus");
  });

  it("shows from the 4th study semester, or once chosen", () => {
    expect([1, 3, 4, 7].map((n) => focusRelevant(law, [], n))).toEqual([false, false, true, true]);
    expect(focusRelevant(law, [], null)).toBe(false);
    expect(focusRelevant(law, chosen("2"), 2)).toBe(true);
    expect(focusRelevant(bundledCatalog("ecoba-po2023"), [], 5)).toBe(false);
  });

  it("adds up the compulsory courses' SWS as the Studienplan prints them", () => {
    expect(compulsorySws(area("7a"))).toEqual({ min: 10, max: 10 });
    expect(compulsorySws(area("1a"))).toEqual({ min: 6, max: 8 });
    // The Exegese's 3 and its Seminararbeit's 2.
    expect(compulsorySws(area("3a"))).toEqual({ min: 13, max: 13 });
  });

  it("lists every course once, the running semester first and the compulsory ones before the others", () => {
    const groups = focusGroups(area("7a"), "summer");
    expect(groups.map((group) => `${group.term} ${group.duty}`)).toEqual([
      "summer compulsory",
      "summer elective",
      "winter compulsory",
      "winter elective",
      "null elective",
    ]);
    expect(groups[0]?.courses.map((course) => course.code)).toEqual(["V Krim II", "V StrVollz"]);
    for (const one of focus.areas) {
      expect(focusGroups(one, "winter").flatMap((group) => group.courses)).toHaveLength(one.courses.length);
    }
    expect(
      focusGroups(area("4b"), "winter")
        .filter((group) => group.duty === "choice")
        .flatMap((g) => g.courses),
    ).toHaveLength(4);
  });

  it("offers each course's module in the semesters the area names", () => {
    const wrong = focus.areas.flatMap((one) =>
      one.courses.flatMap(({ code, terms }) => {
        const module = law.modules.find((m) => m.code === code);
        return module && !terms.every((term) => module.offered.includes(term)) ? [`${one.id} ${code}`] : [];
      }),
    );
    expect(wrong).toEqual([]);
  });

  it("refuses an unknown module, a course without a name and a doubled area", () => {
    const broken = (areas: typeof focus.areas) => catalogIssues({ ...law, focus: { ...focus, areas } });
    const course = { duty: "elective", sws: "2", terms: ["winter"] } as const;
    expect(broken([{ ...area("2"), courses: [{ ...course, code: "V Nichts" }] }])).toEqual([
      "focus: unknown module V Nichts",
    ]);
    expect(broken([{ ...area("2"), courses: [course] }])).toEqual(["focus: a course needs a code or a title"]);
    expect(broken([area("2"), area("2")])).toEqual(["focus: duplicate area id"]);
  });
});
