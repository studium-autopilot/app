import { bundledCatalog, examOverview, type ModuleState } from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import type { EnrollmentCheck } from "../../state/connections";
import { cleanText, renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => {
  const { rnMocks } = await import("../../ui/testing/rnMocks");
  return { ...rnMocks.reactNative, Linking: { openURL: () => undefined } };
});
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("./useAlmaSwitch", () => ({ useAlmaSwitch: () => () => undefined }));
vi.mock("../model/modules", () => ({
  moduleLabel: (_catalog: unknown, code: string) => code,
  moduleShort: (_catalog: unknown, code: string) => code,
  useModuleColour: () => () => "#336699",
}));

import { RegistrationBlock } from "./RegistrationBlock";
import { registrationChecklist } from "./registrationChecklist";
import { examOn, GENERAL, registered, registrationStudy, running, withPage } from "./testing/registrationStudy";

const HINT = "Erst in Alma anmelden, dann hier abhaken.";

function block(modules: readonly ModuleState[], today: string, enrollments: EnrollmentCheck | null = null) {
  const events = [GENERAL, examOn("B180", "2027-01-30"), examOn("S100", "2027-02-08")];
  const study = withPage(registrationStudy(modules, events), enrollments);
  const checklist = registrationChecklist(study, examOverview(study, today), today, enrollments);
  if (!checklist) throw new Error("expected a checklist");
  const tree = renderUi(
    <RegistrationBlock checklist={checklist} catalog={study.catalog} today={today} onOpenExam={() => undefined} />,
  );
  const circles = tree.findAllByRole("checkbox").map((node) => node.props.accessibilityLabel);
  return { text: cleanText(tree.text()), circles };
}

describe("a module examined without a date", () => {
  it("stays in the checklist and its count, with its form of assessment in place of a promised date", () => {
    const today = "2027-01-14";
    const at = (assessment: string) => {
      const ecoba = bundledCatalog();
      const catalog = { ...ecoba, modules: ecoba.modules.map((m) => (m.code === "B180" ? { ...m, assessment } : m)) };
      const study = registrationStudy([running("B180")], [GENERAL], { catalog });
      const checklist = registrationChecklist(study, examOverview(study, today), today, null)!;
      const tree = renderUi(
        <RegistrationBlock checklist={checklist} catalog={catalog} today={today} onOpenExam={() => undefined} />,
      );
      const row = tree.all().find((node) => String(node.props.accessibilityLabel).startsWith("B180 ·"));
      return { count: checklist.items.length, row: cleanText(String(row?.props.accessibilityLabel)) };
    };
    const paper = at("Hausarbeit (15 Seiten)");
    const written = at("Klausur 60 min");
    expect(paper.row).toBe("B180 · noch anmelden · Hausarbeit (15 Seiten)");
    expect(written.row).toBe("B180 · noch anmelden · Termin folgt");
    expect(paper.count).toBe(written.count);
  });
});

describe("the checklist's circle", () => {
  it("says before the tap that it registers nobody, and after it whose word it is", () => {
    const open = block([running("B180"), running("S100")], "2027-01-14");
    expect(open.text).toContain(HINT);
    expect(open.text).not.toContain("von dir eingetragen");
    expect(open.circles).toContain("B180 in Alma angemeldet");
    expect(block([registered("B180"), running("S100")], "2027-01-14").text).toContain("von dir eingetragen");
  });

  it("keeps Alma's own word, which no tap changes", () => {
    const alma: EnrollmentCheck = {
      semester: "WS 2026/27",
      on: "2027-01-14",
      state: "entries",
      exams: [
        {
          title: "B180-1 Jahresabschluss",
          moduleCode: "B180",
          semester: "WS 2026/27",
          dates: ["2027-01-30"],
          status: "admitted",
          statusText: "zugelassen",
        },
      ],
      others: [],
    } as unknown as EnrollmentCheck;
    const read = block([registered("B180"), running("S100")], "2027-01-14", alma);
    expect(read.text).toContain("laut Alma");
    expect(read.text).not.toContain("von dir eingetragen");
    expect(read.circles).not.toContain("B180 in Alma angemeldet");

    // A refusal wins over the student's tick, which no longer counts nor changes anything.
    const exams = alma.exams!.map((e) => ({ ...e, status: "other" as const, statusText: "nicht zugelassen" }));
    const refused = block([registered("B180"), running("S100")], "2027-01-14", { ...alma, exams });
    expect(refused.text).toContain("nicht zugelassen");
    expect(refused.text).toContain("0 von 2 angemeldet");
    expect(refused.circles).toEqual(["S100 in Alma angemeldet"]);
  });

  it("isn't there before the window opens, when nobody can be registered, except to take a tick back", () => {
    const before = block([registered("B180"), running("S100")], "2026-11-16");
    expect(before.circles).toEqual(["B180 in Alma angemeldet"]);
    expect(before.text).not.toContain(HINT);
  });
});
