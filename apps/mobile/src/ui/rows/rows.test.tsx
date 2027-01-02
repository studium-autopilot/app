import { describe, expect, it, vi } from "vitest";
import { blockTexts } from "../testing/pageBlocks";
import { cleanText, press, renderUi, textOf } from "../testing/renderUi";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../testing/rnMocks")).rnMocks.expoRouter);

import { DISABLED_OPACITY, PALETTES } from "../tokens/theme";
import { Screen } from "../chrome/Screen";
import { DenseRow, leadStacks } from "./DenseRow";
import { Row } from "./Row";
import { RowGroup } from "./RowGroup";
import { SettingRow } from "./SettingRow";
import { SwitchRow } from "./SwitchRow";

describe("ui/rows component rendering, interactions & accessibility", () => {
  it("Row caps pills at two, wires check toggle action onto pressable rows, and exposes pick/expanded state", () => {
    const onPress = vi.fn();
    const onToggle = vi.fn();
    const tree = renderUi(
      <Row
        title="Übungsblatt 4"
        pills={[{ label: "neu", tone: "info" }, { label: "Frist", tone: "warn" }, { label: "überzählig" }]}
        meta="Abgabe 12:00"
        expanded
        end={{ kind: "check", checked: false, onToggle, label: "Abhaken" }}
        onPress={onPress}
      />,
    );
    expect(tree.text()).toContain("neu");
    expect(tree.text()).toContain("Frist");
    expect(tree.text()).not.toContain("überzählig");

    const rowBtn = tree.findByRole("button");
    expect(rowBtn.props.accessibilityState).toEqual({ checked: false, expanded: true });
    expect(rowBtn.props.accessibilityActions).toEqual([{ name: "toggle", label: "Abhaken" }]);
    (rowBtn.props.onAccessibilityAction as (e: { nativeEvent: { actionName: string } }) => void)({
      nativeEvent: { actionName: "toggle" },
    });
    expect(onToggle).toHaveBeenCalledTimes(1);

    const checkbox = tree.findByRole("checkbox");
    expect(checkbox.props.accessibilityState).toEqual({ checked: false });
    press(checkbox);
    expect(onToggle).toHaveBeenCalledTimes(2);

    const picked = renderUi(<Row title="B.Sc. EcoBA" end={{ kind: "pick", picked: true }} onPress={onPress} />);
    expect(picked.findByRole("button").props.accessibilityState).toEqual({ selected: true });
  });

  it("DenseRow joins states with meta, exposes read-only vs interactive checks, and stacks lead date block at AX1+ on phone", () => {
    const onToggle = vi.fn();
    const onPress = vi.fn();
    const interactive = renderUi(
      <DenseRow
        title="Kapitel 3"
        states={[{ label: "überfällig", tone: "warn" }]}
        meta="45 Min."
        date={{ date: "2026-12-23", color: PALETTES.obsidianLight.warn }}
        end={{ kind: "check", checked: true, onToggle, label: "Kapitel abhaken" }}
        onPress={onPress}
      />,
    );
    expect(interactive.text()).toContain("überfällig · 45 Min.");
    expect(interactive.findByRole("checkbox").props.accessibilityState).toEqual({ checked: true });
    press(interactive.findByRole("checkbox"));
    expect(onToggle).toHaveBeenCalledTimes(1);

    // Without onToggle (e.g. Alma-confirmed registration), the check mark is a non-interactive image.
    const readonly = renderUi(
      <DenseRow title="Klausur B290" end={{ kind: "check", checked: true, label: "Laut Alma angemeldet" }} />,
    );
    expect(readonly.findAllByRole("checkbox")).toHaveLength(0);
    expect(readonly.findByRole("image").props.accessibilityLabel).toBe("Laut Alma angemeldet");

    expect(leadStacks({ regular: false, largeText: true })).toBe(true);
    expect(leadStacks({ regular: true, largeText: true })).toBe(false);
    expect(leadStacks({ regular: false, largeText: false })).toBe(false);
  });

  it("DenseRow strikes a cancelled lecture's title in a wide row, never the state behind it", () => {
    const tree = renderUi(
      <DenseRow title="S100 Mathe" strike states={[{ label: "fällt aus", tone: "warn" }]} inline />,
      {
        width: 1366,
        height: 1024,
      },
    );
    const struck = tree.findAllByType("Text").filter((node) => node.style.textDecorationLine === "line-through");
    expect(struck.map((node) => cleanText(textOf(node)))).toEqual(["S100 Mathe"]);
    expect(tree.text()).toContain("fällt aus");
  });

  it("SwitchRow toggles via row press and exposes switch role and checked state", () => {
    const onChange = vi.fn();
    const tree = renderUi(
      <SwitchRow title="Mitteilungen" detail="Nur Pflichttermine" value={false} onChange={onChange} />,
      { os: "ios" },
    );
    const row = tree.findByRole("switch");
    expect(row.props.accessibilityState).toEqual({ checked: false });
    expect(press(row)).toBe(true);
    expect(onChange).toHaveBeenCalledWith(true);

    const sw = tree.findByType("Switch");
    (sw.props.onValueChange as (v: boolean) => void)(true);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("SwitchRow says what it is for where a page has several of its title", () => {
    const row = <SwitchRow title="Erledigt" of="Sport" detail="offen" value={false} onChange={vi.fn()} />;
    const phone = renderUi(row, { os: "ios" });
    expect(phone.findByRole("switch").props.accessibilityLabel).toBe("Erledigt, Sport, offen");
    expect(phone.text()).not.toContain("Sport");
    expect(renderUi(row, { os: "web" }).findByType("Switch").props.accessibilityLabel).toBe("Erledigt, Sport");
  });

  it("SettingRow supports toggle, picked radio, and disabled states blocking interaction", () => {
    const onChange = vi.fn();
    const toggled = renderUi(
      <SettingRow symbol="bell" title="Prüfungen" detail="Erinnert an Fristen" toggle={{ value: true, onChange }} />,
      { os: "ios" },
    );
    const switchRow = toggled.findByRole("switch");
    expect(switchRow.props.accessibilityState).toEqual({ checked: true, disabled: false });
    expect(toggled.findByType("Switch").props.accessible).toBe(false);
    press(switchRow);
    expect(onChange).toHaveBeenCalledWith(false);

    // On web, the native Switch stays accessible directly.
    const webToggle = renderUi(<SettingRow symbol="bell" title="Prüfungen" toggle={{ value: false, onChange }} />, {
      os: "web",
    });
    expect(webToggle.findByType("Switch").props.accessible).toBeUndefined();

    // Disabled rows dim as a whole and refuse presses.
    const blocked = renderUi(
      <SettingRow symbol="bell" title="Erinnerungen" toggle={{ value: false, onChange }} disabled />,
    );
    const blockedRow = blocked.findByRole("switch");
    expect(blockedRow.props.accessibilityState).toEqual({ checked: false, disabled: true });
    expect(blockedRow.style.opacity).toBe(DISABLED_OPACITY);
    expect(press(blockedRow)).toBe(false);
    expect(onChange).toHaveBeenCalledTimes(1);

    // Single-choice radio row.
    const onPick = vi.fn();
    const choice = renderUi(<SettingRow symbol="sun.max" title="Hell" picked onPress={onPick} />);
    const radio = choice.findByRole("radio");
    expect(radio.props.accessibilityState).toEqual({ checked: true, disabled: false });
    press(radio);
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it("RowGroup renders caps label and omits falsy children cleanly", () => {
    const tree = renderUi(
      <RowGroup label="Unterlagen">
        <Row title="Skript" />
        {null}
        {false}
        <Row title="Übung" />
      </RowGroup>,
    );
    expect(tree.text()).toContain("Unterlagen");
    expect(tree.text()).toContain("Skript");
    expect(tree.text()).toContain("Übung");
  });

  it("RowGroup held gives the page each row as a block of its own", () => {
    const group = (held: boolean) =>
      blockTexts(
        renderUi(
          <Screen>
            <RowGroup held={held}>
              <Row title="Erste" />
              <Row title="Zweite" />
            </RowGroup>
          </Screen>,
        ).findByType("ScrollView"),
      ).map(cleanText);
    expect(group(true)).toEqual(["Erste", "Zweite"]);
    expect(group(false)).toEqual(["ErsteZweite"]);
  });
});
