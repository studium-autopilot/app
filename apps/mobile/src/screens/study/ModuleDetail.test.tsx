import { bundledCatalog, type StudyData } from "@studium-autopilot/core";
import { expect, it, vi } from "vitest";
import { cleanText, renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
// The page's parts below where the module stands read the device's files and courses.
vi.mock("../documents/ModuleIlias", () => ({
  ModuleFiles: () => null,
  ModuleWeekPlan: () => null,
  moduleFolderId: (code: string) => code,
}));
vi.mock("./ModuleColumns", () => ({ ModuleColumns: () => null, useSideBySide: () => true }));
vi.mock("./ModuleInfoRow", () => ({ ModuleInfoRow: () => null }));
vi.mock("./ModuleNext", () => ({ ModuleNext: () => null }));
vi.mock("./ModuleParts", () => ({ ModuleParts: () => null, nothingFromIlias: () => null }));
vi.mock("./OwnCourses", () => ({ OwnCourses: () => null }));
vi.mock("../documents/useTreeOpen", () => ({ useTreeMemory: () => null }));
vi.mock("../model/useNow", () => ({ useNow: () => ({ today: "2027-01-18", now: { minute: 600 } }) }));
const snapshot = vi.hoisted(() => ({ current: {} }));
vi.mock("../../state/store", () => ({
  shallowEqual: Object.is,
  useSnapshotSelector: (select: (s: unknown) => unknown) => select(snapshot.current),
}));

import type { EnrollmentCheck } from "../../state/connections";
import { examOn, registered, registrationStudy, running, withPage } from "../dates/testing/registrationStudy";
import { ModuleDetail } from "./ModuleDetail";

const documents = { folder: () => null, coursePages: [] };
const timetable = { series: [], sessions: [], hiddenSeries: new Set() };
const shown = (study: StudyData, enrollments: EnrollmentCheck | null = null) => {
  snapshot.current = { study, documents, timetable, enrollments };
  return cleanText(renderUi(<ModuleDetail code="B180" />).text());
};

const refused = (dates: string[]): EnrollmentCheck => ({
  on: "2027-01-18",
  state: "entries",
  semester: "WS 2026/27",
  exams: [
    { title: "B180", moduleCode: "B180", status: "other", statusText: "nicht zugelassen", semester: null, dates },
  ],
});

it("the module page says Alma's refusal in place of the student's own \"angemeldet\"", () => {
  for (const check of [refused(["2027-01-30"]), refused([])]) {
    for (const central of [[examOn("B180", "2027-01-30")], []]) {
      const study = registrationStudy([registered("B180")], central);
      expect(shown(study)).toContain("angemeldet");
      expect(shown(withPage(study, check), check)).toContain("nicht zugelassen");
      expect(shown(withPage(study, check), check)).not.toContain("angemeldet");
    }
  }
});

it("the module page says of its exam what Prüfungen says: a refusal for the Nachholtermin isn't the Haupttermin's", () => {
  const study = registrationStudy([registered("B180")], [examOn("B180", "2027-01-30")]);
  const check = refused(["2027-04-06"]);
  expect(shown(withPage(study, check), check)).toContain("angemeldet");
});

it("the module page promises a date for an exam, and none for a Hausarbeit, also once registered", () => {
  const ecoba = bundledCatalog();
  const page = (assessment: string, state: typeof running) => {
    const catalog = { ...ecoba, modules: ecoba.modules.map((m) => (m.code === "B180" ? { ...m, assessment } : m)) };
    const study: StudyData = registrationStudy([state("B180")], [], { catalog });
    return shown(study);
  };
  for (const state of [running, registered]) {
    expect(page("Klausur 60 min", state)).toContain("Prüfung: Termin folgt");
    expect(page("Hausarbeit (15 Seiten)", state)).not.toContain("Termin folgt");
  }
});
