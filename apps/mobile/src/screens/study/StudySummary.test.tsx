import {
  bundledCatalog,
  catalogOf,
  studyProgress,
  type ModuleState,
  type ProgrammeCatalog,
  type StudyData,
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

import { StudySummary } from "./StudySummary";

const TODAY = "2026-11-16";
const summary = (catalog: ProgrammeCatalog, track: string, modules: ModuleState[] = []) => {
  const study = {
    catalog,
    modules,
    courses: [],
    calendar: { semesters: [] },
    profile: { studyStart: "WS 2025/26", track, leaveSemesters: [], targetGrade: 2 },
  } as unknown as StudyData;
  const progress = studyProgress(study, TODAY);
  return (width = 393, fontScale = 1) =>
    renderUi(
      <StudySummary
        study={study}
        progress={progress}
        plannedEcts={60}
        forecast={{ text: "8 Semester", state: "late" }}
      />,
      { width, fontScale },
    );
};

describe("StudySummary", () => {
  const ecoba = bundledCatalog("ecoba-po2023");

  it("says grade, ECTS, Orientierungsprüfung and forecast, in this order, on a phone and an iPad", () => {
    const shown = summary(ecoba, "economics", [{ code: "B110", status: "passed", grade: 1.7 }]);
    const order = /Gesamtnote1,70vorläufigECTS6 \/ 18060 geplantOrientierungsprüfung6 \/ 24Prognose8 Semester/;
    expect(shown().text()).toMatch(order);
    expect(shown(1366).text()).toMatch(order);
  });

  it("says there is no grade yet, and what a passed module still lacks", () => {
    expect(summary(ecoba, "economics")().text()).toMatch(/^Gesamtnotenoch keine NoteECTS0 \/ 180/);
    const lacking = summary(ecoba, "economics", [{ code: "B110", status: "passed" }]);
    expect(lacking().text()).toContain("noch keine Note1 Note fehlt");
  });

  it("names each subject of a degree made of parts, and no Gesamtnote where a Fachnote is in Punkten", () => {
    const mixed = catalogOf({
      programme: "hf-politikwissenschaft-po2019",
      parts: ["hf-politikwissenschaft-po2019", "nf-rechtswissenschaft-po2020"],
    });
    const text = summary(mixed, "standard+civil")().text();
    expect(text).toContain("keine Gesamtnote");
    for (const part of mixed.composition?.parts ?? []) expect(text).toContain(part.name);
  });

  it("leaves out an Orientierungsprüfung the programme doesn't have", () => {
    const master = bundledCatalog("msc-economics-po2023");
    const text = summary(master, "open")().text();
    expect(text).toContain("Prognose8 Semester");
    expect(text).not.toContain("Orientierungsprüfung");
  });

  it("says 'geschätzt' under a grade the ordinance leaves open, beside 'vorläufig' while parts are missing", () => {
    const grades = (code: string): ModuleState[] => [{ code, status: "passed", grade: 2 }];
    const minor = bundledCatalog("nf-katholische-theologie-po2015");
    expect(summary(minor, "standard", grades("NFOS 1"))().text()).toMatch(/^Gesamtnote2,0geschätzt/);
    const hf = "hf-katholische-theologie-po2015";
    const degree = catalogOf({ programme: hf, parts: [hf] });
    expect(summary(degree, "standard", grades("BAOS 1"))().text()).toMatch(/^Gesamtnote2,0vorläufig\s·\sgeschätzt/);
    const magister = bundledCatalog("magister-theologiae-po2015");
    expect(summary(magister, "standard", grades("MOP 1"))().text()).toMatch(/^Gesamtnote2,0vorläufigECTS/);
  });
});
