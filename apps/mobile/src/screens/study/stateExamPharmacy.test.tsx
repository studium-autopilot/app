/**
 * The Staatsexamen Pharmazie on screen (invented students): its three Abschnitte with who decides on each, the Fachnoten behind the
 * grade of the first, a year of training that is no Regelstudienzeit, and where its files are.
 */
import {
  bundledCatalog,
  catalogModule,
  profileInCatalog,
  publishedCalendar,
  studyProgress,
  type ModuleState,
  type StudyData,
} from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";
import { markLabel, markValue, milestoneLabel } from "../../ui/text";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { examsModel } from "../dates/datesModel";
import { awaitsExam, elsewhereText, loginBrings, loginCardText, planElsewhere } from "../model/planElsewhere";
import { GradeCard } from "./GradeCard";
import { journeyView, type MilestoneName } from "./journeyModel";
import { regulationLine } from "./regulationLine";
import { stateExamLine, StateExams } from "./StateExams";
import { attemptChoices, moduleItems } from "./studyModel";
import { studyRuleGroups } from "./studyRules";
import { validateModuleGrade } from "./targetText";

const pharmacy = bundledCatalog("stex-pharmazie-po2008");
const TODAY = "2027-01-02";
const size = { width: 393, fontScale: 1 };

function screens(studyStart: string, modules: readonly ModuleState[] = []) {
  const profile = profileInCatalog(pharmacy, {
    programme: pharmacy.id,
    studyStart,
    track: "open",
    leaveSemesters: [],
  });
  const study = {
    catalog: pharmacy,
    modules,
    courses: [],
    calendar: publishedCalendar(),
    profile,
  } as unknown as StudyData;
  const progress = studyProgress(study, TODAY);
  const name: MilestoneName = (kind, _part, index) => milestoneLabel(pharmacy, profile.track, kind, index);
  return {
    dateToFollow: examsModel({ ...study, events: [], eventStates: [] }, TODAY).overview.dateToFollow,
    view: journeyView(study, progress, TODAY, name),
    lines: progress.stateExams.map((_, index) => stateExamLine(study, progress.stateExams, index, TODAY)),
    rules: studyRuleGroups(study, progress, name),
    exams: renderUi(
      <StateExams
        study={study}
        exams={progress.stateExams}
        items={moduleItems(study, progress.timeline)}
        today={TODAY}
        onOpen={() => undefined}
      />,
      size,
    ).text(),
    grades: renderUi(<GradeCard study={study} />, size).text(),
  };
}

describe("the three Abschnitte", () => {
  it("say their proofs, their next day and who decides on which", () => {
    const { exams, lines } = screens("WS 2025/26", [{ code: "PHARM-1.2", status: "passed", grade: 2 }]);
    expect(exams).toContain("1 / 13 Nachweise");
    expect(lines.map((line) => `${line?.name}: ${line?.next}`)).toEqual([
      "P1: Antrag bis 15.07.2027",
      "P2: Antrag bis 20.06.2029",
      "P3: Antrag bis 01.09.2030",
    ]);
    expect(exams).toContain(
      "Über die Zulassung entscheidet bei P1 der Prüfungsausschuss, danach das Landesprüfungsamt.",
    );
  });

  it("send who failed to the office that is theirs", () => {
    const failed = (code: string) => screens("WS 2022/23", [{ code, status: "failed" }]).lines;
    expect(failed("PHARM-P1")[0]?.next).toContain("sagt dir das Prüfungsamt");
    expect(failed("PHARM-P2")[1]?.next).toContain("lädt dich das Landesprüfungsamt");
  });
});

describe("grades", () => {
  it("show the Fachnoten under the Erster Abschnitt and its share of the Gesamtnote", () => {
    const { grades } = screens("WS 2025/26", [
      { code: "PHARM-1.1", status: "passed", grade: 2.15 },
      { code: "PHARM-1.2", status: "passed", grade: 1.3 },
    ]);
    expect(grades).toContain("Erster Abschnitt · 29 %");
    expect(grades).toContain("2 / 12 Leistungen benotet");
    expect(grades).toContain("Pharmazeutische Chemie und Analytik2,15");
    expect(grades).toContain("Pharmazeutische Biologie und Humanbiologie–");
    expect(grades).toContain("Zweiter Abschnitt · 43 %");
  });

  it("say a module's printed share of its Fachnote, and take a mean as its grade", () => {
    const module = catalogModule(pharmacy, "PHARM-3.3");
    expect(module && regulationLine(pharmacy, module, undefined, "main")).toBe(
      "Pharmazeutische Chemie und Analytik · 40 % der Fachnote",
    );
    expect([markLabel(2.15, pharmacy.grades), markValue(2.15, pharmacy.grades)]).toEqual(["Note 2,15", "2,15"]);
    expect(validateModuleGrade("2,15", "passed", pharmacy.grades)).toEqual({ kind: "grade", value: 2.15 });
    expect(validateModuleGrade("4,3", "passed", pharmacy.grades)).toMatchObject({ kind: "invalid" });
    expect(validateModuleGrade("4,5", "failed", pharmacy.grades)).toEqual({ kind: "grade", value: 4.5 });
  });
});

it("waits for an exam's date in every semester of a course, never for a Famulatur's or the training's", () => {
  const third = ["PHARM-3.1", "PHARM-3.2", "PHARM-3.3", "PHARM-4.1", "PHARM-4.2"];
  expect([...screens("WS 2025/26").dateToFollow].sort()).toEqual(third);
  expect(screens("WS 2022/23").dateToFollow).toEqual([]);
  const waits = (code: string) => {
    const module = catalogModule(pharmacy, code);
    return module !== undefined && awaitsExam(pharmacy, "main", module);
  };
  expect(["PHARM-E1", "PHARM-K1", "PHARM-P2", "PHARM-P3"].every(waits)).toBe(true);
  expect(["PHARM-P1", "PHARM-FAM", "PHARM-PA", "PHARM-BU"].some(waits)).toBe(false);
  const ecoba = bundledCatalog("ecoba-po2023");
  expect(ecoba.modules.every((module) => awaitsExam(ecoba, "open", module))).toBe(true);
  for (const programme of ["stex-humanmedizin-po2016", "stex-zahnmedizin-po2022"]) {
    const catalog = bundledCatalog(programme);
    const exams = catalog.modules.filter(({ code }) => /-[MZ][123]$/.test(code));
    expect(exams).toHaveLength(3);
    expect(exams.every((module) => awaitsExam(catalog, "main", module))).toBe(true);
  }
});

it("offers four attempts in a module and three in a state exam", () => {
  expect(attemptChoices(pharmacy, "PHARM-1.1", undefined)).toEqual(["1", "2", "3", "4"]);
  expect(attemptChoices(pharmacy, "PHARM-P2", undefined)).toEqual(["1", "2", "3"]);
});

it("calls the ten semesters with the training Ausbildungszeit, and no screen says ECTS or promises an admission", () => {
  const all = screens("WS 2025/26", [{ code: "PHARM-1.1", status: "passed", grade: 2 }]);
  expect(all.view.time).toBe("Ausbildungszeit");
  expect(milestoneLabel(pharmacy, "main", "degree")).toBe("Ende der Ausbildungszeit");
  const text = JSON.stringify(all, (key, value: unknown) => (key === "ects" ? undefined : value));
  expect(text).not.toMatch(/ECTS|Regelstudienzeit|bist (du )?zugelassen/i);
});

it("has its timetable from Alma and says that its files are in Moodle", () => {
  expect(elsewhereText(planElsewhere(pharmacy), "week")).toBeNull();
  expect(elsewhereText(planElsewhere(pharmacy), "exams")).toBeNull();
  expect(elsewhereText(planElsewhere(pharmacy), "documents")).toContain("liegen meist in Moodle");
  expect(elsewhereText(planElsewhere(bundledCatalog("stex-humanmedizin-po2016")), "documents")).toBeNull();
  expect(loginBrings(pharmacy)).toBe("Stundenplan und Postfach");
  expect(loginCardText(pharmacy)).toBe("Mit deinem Uni-Login kommen dein Stundenplan aus Alma und dein Postfach dazu.");
});
