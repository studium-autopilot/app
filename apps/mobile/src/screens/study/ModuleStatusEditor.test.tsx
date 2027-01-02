import { bundledCatalog, mayBeAdditional } from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { press, renderUi } from "../../ui/testing/renderUi";

const setModuleState = vi.fn();

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("../../state/store", () => ({
  useActions: () => ({ study: { setModuleState } }),
}));
vi.mock("../../ui", async () => {
  const [text, { SPACE }, { useLayout }, { Button }, { TextField }, { MenuRow }, { RowGroup }, { SwitchRow }] =
    await Promise.all([
      import("../../ui/text"),
      import("../../ui/tokens"),
      import("../../ui/tokens/useLayout"),
      import("../../ui/primitives/Button"),
      import("../../ui/primitives/TextField"),
      import("../../ui/rows/MenuRow"),
      import("../../ui/rows/RowGroup"),
      import("../../ui/rows/SwitchRow"),
    ]);
  return { ...text, SPACE, useLayout, useToast: () => vi.fn(), Button, TextField, MenuRow, RowGroup, SwitchRow };
});

import { ModuleStatusEditor } from "./ModuleStatusEditor";

describe("ModuleStatusEditor Zusatzleistung switch", () => {
  const psychologie = bundledCatalog("bsc-psychologie-po2021");
  const psywirt = psychologie.modules.find((m) => m.code === "PSYWIRT");
  if (!psywirt) throw new Error("PSYWIRT missing in bsc-psychologie-po2021");

  it("hides the switch when additionalMaxEcts is 0 and no stored additional flag is set", () => {
    expect(mayBeAdditional(psychologie, psywirt, "standard")).toBe(false);
    const tree = renderUi(
      <ModuleStatusEditor
        module={psywirt}
        state={{ code: "PSYWIRT", status: "passed" }}
        catalog={psychologie}
        track="standard"
        semesters={["WS 2026/27"]}
      />,
    );
    expect(tree.text()).not.toContain("Zusatzleistung");
  });

  it("keeps the switch rendered to clear a previously stored additional: true even when additionalMaxEcts is 0", () => {
    setModuleState.mockClear();
    const tree = renderUi(
      <ModuleStatusEditor
        module={psywirt}
        state={{ code: "PSYWIRT", status: "passed", additional: true }}
        catalog={psychologie}
        track="standard"
        semesters={["WS 2026/27"]}
      />,
    );
    expect(tree.text()).toContain("Zusatzleistung");
    const toggle = tree.findByRole("switch");
    expect(toggle.props.accessibilityState).toEqual({ checked: true });
    press(toggle);
    expect(setModuleState).toHaveBeenCalledWith("PSYWIRT", { additional: undefined });
  });
});

it("offers no Nachholtermin where the exam days are the state's or stand in the faculty's portal: it hid the state exam's", () => {
  const rows = (programme: string, code: string) => {
    const catalog = bundledCatalog(programme);
    const module = catalog.modules.find((m) => m.code === code);
    if (!module) throw new Error(code);
    const state = { code, status: "failed" } as const;
    return renderUi(
      <ModuleStatusEditor module={module} state={state} catalog={catalog} track="open" semesters={[]} />,
    ).text();
  };
  for (const shown of [
    rows("stex-humanmedizin-po2016", "HM-M1"),
    rows("stex-humanmedizin-po2016", "HM-06"),
    rows("stex-zahnmedizin-po2022", "ZM-Z3"),
    rows("stex-pharmazie-po2008", "PHARM-P3"),
  ]) {
    expect(shown).toContain("Versuch");
    expect(shown).not.toContain("Haupttermin");
  }
  expect(rows("stex-rechtswissenschaft-po2019", "OP GL")).toContain("Haupttermin");
  expect(rows("stex-pharmazie-po2008", "PHARM-1.1")).toContain("Haupttermin");
});

it("keeps the mean of two examiners as it was typed: the field showed 2,2 and saved it over the 2,15", () => {
  setModuleState.mockClear();
  const catalog = bundledCatalog("stex-pharmazie-po2008");
  const module = catalog.modules.find((m) => m.code === "PHARM-1.2");
  if (!module) throw new Error("PHARM-1.2");
  const tree = renderUi(
    <ModuleStatusEditor
      module={module}
      state={{ code: module.code, status: "passed", grade: 2.15 }}
      catalog={catalog}
      track="main"
      semesters={[]}
    />,
  );
  expect(tree.findByType("TextInput").props.value).toBe("2,15");
  press(tree.findByLabel("Sichern"));
  expect(setModuleState).not.toHaveBeenCalled();
});
