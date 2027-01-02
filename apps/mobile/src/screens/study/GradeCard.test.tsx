import {
  bundledCatalog,
  catalogOf,
  overallGrade,
  type ModuleState,
  type ProgrammeCatalog,
  type StudyData,
  type StudyProfile,
} from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { GradeCard } from "./GradeCard";
import { NO_GESAMTNOTE } from "./gradeScalesNote";

function studyOf(
  catalog: ProgrammeCatalog,
  profile: Partial<StudyProfile>,
  modules: readonly ModuleState[] = [],
): StudyData {
  return {
    catalog,
    modules,
    courses: [],
    profile: { studyStart: "WS 2024/25", track: "open", leaveSemesters: [], ...profile },
  } as unknown as StudyData;
}

describe("GradeCard mixed-scale and Zielnote rendering", () => {
  const mixed = catalogOf({
    programme: "hf-politikwissenschaft-po2019",
    parts: ["hf-politikwissenschaft-po2019", "nf-rechtswissenschaft-po2020"],
  });

  it("renders part grades without a Zielnote row on a mixed-scale degree even when targetGrade is stored", () => {
    const study = studyOf(mixed, { track: "standard+civil", targetGrade: 2.0 }, [
      { code: "JURNF-A", status: "passed", grade: 11 },
    ]);
    expect(overallGrade(study.catalog, study.modules, study.profile.track, study.courses).mixedScales).toBe(true);

    const tree = renderUi(<GradeCard study={study} />);
    expect(tree.text()).toContain(NO_GESAMTNOTE);
    expect(tree.text()).toContain("11,00 Punkte");
    expect(tree.text()).not.toContain("Zielnote");
  });

  it("renders nothing (and no Zielnote row) on a mixed-scale degree with no grades yet even when targetGrade is stored", () => {
    const study = studyOf(mixed, { track: "standard+civil", targetGrade: 2.0 });
    expect(overallGrade(study.catalog, study.modules, study.profile.track, study.courses).mixedScales).toBe(true);

    const tree = renderUi(<GradeCard study={study} />);
    expect(tree.roots).toEqual([]);
    expect(tree.text()).not.toContain("Zielnote");
  });

  it("preserves and renders the Zielnote row on a single-scale degree with a stored targetGrade", () => {
    const ecoba = bundledCatalog("ecoba-po2023");
    const withTargetOnly = studyOf(ecoba, { track: "economics", targetGrade: 2.0 });
    const treeOnly = renderUi(<GradeCard study={withTargetOnly} />);
    expect(treeOnly.text()).toContain("Zielnote 2,0");

    const withGrade = studyOf(ecoba, { track: "economics", targetGrade: 2.0 }, [
      { code: "B110", status: "passed", grade: 1.7 },
    ]);
    const treeGraded = renderUi(<GradeCard study={withGrade} />);
    expect(treeGraded.text()).toContain("1,7");
    expect(treeGraded.text()).toContain("Zielnote 2,0");
  });

  it("says 'geschätzt' where the ordinance leaves open how the grade is formed, and only there", () => {
    const shown = (id: "nf-katholische-theologie-po2015" | "magister-theologiae-po2015", code: string) =>
      renderUi(
        <GradeCard
          study={studyOf(bundledCatalog(id), { track: "standard" }, [{ code, status: "passed", grade: 2 }])}
        />,
      ).text();
    expect(shown("nf-katholische-theologie-po2015", "NFOS 1")).toContain("Gesamtnote (geschätzt)");
    expect(shown("magister-theologiae-po2015", "MOP 1")).not.toContain("geschätzt");
  });

  it("says 'geschätzt' at the Fachnote where the degree has no Gesamtnote", () => {
    const hf = "hf-katholische-theologie-po2015";
    const degree = catalogOf({ programme: hf, parts: [hf, "nf-rechtswissenschaft-po2020"] });
    const text = renderUi(
      <GradeCard
        study={studyOf(degree, { track: "standard+civil" }, [{ code: "BAOS 1", status: "passed", grade: 2 }])}
      />,
    ).text();
    expect(text).toMatch(/Katholische Theologie\s·\sgeschätzt2,0/);
    expect(text.match(/geschätzt/g)).toHaveLength(1);
  });
});
