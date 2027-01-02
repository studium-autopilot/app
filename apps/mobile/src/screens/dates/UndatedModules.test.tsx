import { bundledCatalog } from "@studium-autopilot/core";
import { expect, it, vi } from "vitest";
import { cleanText, renderUi } from "../../ui/testing/renderUi";
import { joinParts } from "../../ui/text";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("../../runtime/navigation", () => ({ openPageLink: () => undefined }));
vi.mock("../model/modules", () => ({
  moduleLabel: (_catalog: unknown, code: string) => code,
  moduleShort: (_catalog: unknown, code: string) => code,
  useModuleColour: () => () => "#336699",
}));

import type { AlmaExamState } from "./almaEnrollments";
import { registered, registrationStudy, running } from "./testing/registrationStudy";
import { WithoutDateGroup } from "./UndatedModules";

it("a Hausarbeit the student registered for says so, or Alma's word, and never that a date follows", () => {
  const code = "Gesch_BE_GM_1";
  const catalog = bundledCatalog("bed-geschichte-po2015");
  const row = (state: typeof registered, alma: AlmaExamState | null) => {
    const study = registrationStudy([state(code)], [], { catalog });
    const tree = renderUi(<WithoutDateGroup codes={[code]} study={study} almaOf={() => alma} />);
    const label = tree.all().find((node) => String(node.props.accessibilityLabel).startsWith(code));
    return { said: cleanText(String(label?.props.accessibilityLabel)), seen: cleanText(tree.text()) };
  };
  const says = (...states: string[]) => joinParts(code, "ohne Prüfungstermin", ...states, "Hausarbeit (Essay");
  const on = "2027-01-18";
  expect(row(running, null).said).toContain(says());
  expect(row(registered, null).said).toContain(says("angemeldet"));
  expect(row(registered, null).seen).toContain("angemeldet");
  expect(row(running, { kind: "registered", on }).said).toContain(says("angemeldet"));
  // Alma's refusal wins over the student's own "angemeldet".
  for (const state of [running, registered])
    expect(row(state, { kind: "status", text: "nicht zugelassen", on }).said).toContain(says("nicht zugelassen"));
});
