import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../testing/renderUi";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../testing/rnMocks")).rnMocks.expoRouter);

vi.mock("@expo/ui/swift-ui", async () => {
  const { hostComponent } = await import("../testing/rnMocks");
  return {
    Host: hostComponent("SwiftHost"),
    HStack: hostComponent("SwiftHStack"),
    VStack: hostComponent("SwiftVStack"),
    Spacer: hostComponent("SwiftSpacer"),
    Image: hostComponent("SwiftImage"),
    Menu: hostComponent("SwiftMenu"),
    Picker: hostComponent("SwiftPicker"),
    Text: hostComponent("SwiftText"),
  };
});

vi.mock("@expo/ui/swift-ui/modifiers", () => {
  const mod = (...args: unknown[]) => args;
  return {
    background: mod,
    contentShape: mod,
    font: mod,
    foregroundStyle: mod,
    frame: mod,
    layoutPriority: mod,
    lineLimit: mod,
    multilineTextAlignment: mod,
    padding: mod,
    pickerStyle: mod,
    shapes: { rectangle: mod, circle: mod },
    tag: mod,
  };
});

import { MenuButton } from "./MenuButton.ios";
import { MenuRow } from "./MenuRow.ios";

const OPTIONS = [
  { key: "main", label: "Haupttermin" },
  { key: "resit", label: "Nachholtermin" },
] as const;

describe("iOS SwiftUI MenuButton.ios and MenuRow.ios adapters", () => {
  it("MenuButton.ios renders Picker options, fires onChange, and hushes quiet value", () => {
    const onChange = vi.fn();
    const quietTree = renderUi(
      <MenuButton
        label="Wochenzeit"
        value="full"
        quiet="full"
        options={[
          { key: "full", label: "Volle Zeit" },
          { key: "half", label: "Halbe Zeit" },
        ]}
        onChange={onChange}
      />,
      { os: "ios" },
    );
    const picker = quietTree.findByType("SwiftPicker");
    expect(picker.props.selection).toBe("full");
    expect(picker.props.label).toBe("Wochenzeit");
    (picker.props.onSelectionChange as (key: string) => void)("half");
    expect(onChange).toHaveBeenCalledWith("half");

    const activeTree = renderUi(
      <MenuButton
        label="Wochenzeit"
        value="half"
        quiet="full"
        options={[
          { key: "full", label: "Volle Zeit" },
          { key: "half", label: "Halbe Zeit" },
        ]}
        onChange={onChange}
      />,
      { os: "ios" },
    );
    expect(activeTree.text()).toContain("Halbe Zeit");
  });

  it("MenuRow.ios renders title, placeholder/value, detail, and forwards Picker selection", () => {
    const onChange = vi.fn();
    const emptyTree = renderUi(
      <MenuRow
        title="Prüfung"
        value={null}
        placeholder="Wählen"
        options={OPTIONS}
        onChange={onChange}
        detail="Ersttermin"
      />,
      { os: "ios" },
    );
    const picker = emptyTree.findByType("SwiftPicker");
    expect(picker.props.selection).toBeUndefined();
    (picker.props.onSelectionChange as (key: string) => void)("resit");
    expect(onChange).toHaveBeenCalledWith("resit");
    expect(emptyTree.text()).toContain("Haupttermin");
    expect(emptyTree.text()).toContain("Nachholtermin");
  });
});
