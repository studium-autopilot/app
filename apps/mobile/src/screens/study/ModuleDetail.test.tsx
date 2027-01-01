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

import { registered, registrationStudy, running } from "../dates/testing/registrationStudy";
import { ModuleDetail } from "./ModuleDetail";

it("the module page promises a date for an exam, and none for a Hausarbeit, also once registered", () => {
  const ecoba = bundledCatalog();
  const page = (assessment: string, state: typeof running) => {
    const catalog = { ...ecoba, modules: ecoba.modules.map((m) => (m.code === "B180" ? { ...m, assessment } : m)) };
    const study: StudyData = registrationStudy([state("B180")], [], { catalog });
    const documents = { folder: () => null, coursePages: [] };
    snapshot.current = { study, documents, timetable: { series: [], sessions: [], hiddenSeries: new Set() } };
    return cleanText(renderUi(<ModuleDetail code="B180" />).text());
  };
  for (const state of [running, registered]) {
    expect(page("Klausur 60 min", state)).toContain("Prüfung: Termin folgt");
    expect(page("Hausarbeit (15 Seiten)", state)).not.toContain("Termin folgt");
  }
});
