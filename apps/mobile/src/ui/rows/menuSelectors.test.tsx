import { describe, expect, it, vi } from "vitest";
import { press, renderUi } from "../testing/renderUi";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../testing/rnMocks")).rnMocks.expoRouter);

const sheetSpy = vi.hoisted(() => ({
  showActionSheet: vi.fn(),
}));
vi.mock("../chrome/actionSheet", () => ({ showActionSheet: sheetSpy.showActionSheet }));

import { MenuButton } from "./MenuButton";
import { chooseInSheet, MenuPopover } from "./MenuPopover";
import { MenuRow } from "./MenuRow";

const OPTIONS = [
  { key: "main", label: "Haupttermin" },
  { key: "resit", label: "Nachholtermin" },
] as const;

describe("MenuRow, MenuButton, and MenuPopover", () => {
  it("MenuRow renders trigger accessibility attributes and opens action sheet on compact Android", () => {
    sheetSpy.showActionSheet.mockReset();
    const onChange = vi.fn();
    const tree = renderUi(<MenuRow title="Prüfung" value="main" options={OPTIONS} onChange={onChange} detail="Ersttermin" />, {
      os: "android",
      width: 393,
    });
    const trigger = tree.findByRole("button");
    expect(trigger.props.accessibilityLabel).toBe("Prüfung Haupttermin");
    expect(trigger.props["aria-haspopup"]).toBe("dialog");
    expect(trigger.props["aria-expanded"]).toBe(false);

    press(trigger);
    expect(sheetSpy.showActionSheet).toHaveBeenCalledTimes(1);
    const [config, callback] = sheetSpy.showActionSheet.mock.calls[0] as [
      { title: string; options: string[]; cancelButtonIndex: number },
      (i: number) => void,
    ];
    expect(config).toEqual({ title: "Prüfung", options: ["✓ Haupttermin", "Nachholtermin", "Abbrechen"], cancelButtonIndex: 2 });
    // Picking the current value or cancel suppresses onChange; picking a different option invokes it.
    callback(0);
    callback(2);
    expect(onChange).not.toHaveBeenCalled();
    callback(1);
    expect(onChange).toHaveBeenCalledWith("resit");
  });

  it("MenuButton renders hushed clock icon for quiet value and label text otherwise", () => {
    const onChange = vi.fn();
    const quietTree = renderUi(<MenuButton label="Wochenzeit" value="full" quiet="full" options={[{ key: "full", label: "Volle Zeit" }, { key: "half", label: "Halbe Zeit" }]} onChange={onChange} />, {
      os: "web",
    });
    expect(quietTree.findByRole("button").props.accessibilityLabel).toBe("Wochenzeit Volle Zeit");
    expect(quietTree.text()).not.toContain("Volle Zeit");

    const activeTree = renderUi(<MenuButton label="Wochenzeit" value="half" quiet="full" options={[{ key: "full", label: "Volle Zeit" }, { key: "half", label: "Halbe Zeit" }]} onChange={onChange} />, {
      os: "web",
    });
    expect(activeTree.text()).toContain("Halbe Zeit");
  });

  it("MenuPopover renders a named modal dialog, excludes the scrim from Tab order, and suppresses duplicate selection", () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const closed = renderUi(
      <MenuPopover open={false} label="Prüfung" anchor={null} options={OPTIONS} value="main" onSelect={onSelect} onClose={onClose} />,
      { os: "web" },
    );
    expect(closed.findAllByType("Modal")).toHaveLength(0);

    const openTree = renderUi(
      <MenuPopover
        open
        label="Prüfung"
        anchor={{ top: 100, bottom: 144, left: 20, right: 320 }}
        options={OPTIONS}
        value="main"
        onSelect={onSelect}
        onClose={onClose}
      />,
      { os: "web" },
    );
    const dialogs = openTree.all().filter((n) => n.props.role === "dialog");
    expect(dialogs).toHaveLength(1);
    expect(dialogs[0]?.props["aria-label"]).toBe("Prüfung");

    const pressables = openTree.findAllByType("Pressable");
    const scrim = pressables[0];
    expect(scrim?.props.tabIndex).toBe(-1);
    press(scrim!);
    expect(onClose).toHaveBeenCalledTimes(1);

    const optionButtons = openTree.findAllByRole("button");
    expect(optionButtons).toHaveLength(2);
    expect(optionButtons[0]?.props["aria-pressed"]).toBe(true);
    expect(optionButtons[1]?.props["aria-pressed"]).toBe(false);

    // Selecting already-selected value closes without firing onSelect.
    press(optionButtons[0]!);
    expect(onSelect).not.toHaveBeenCalled();

    // Selecting a new value closes and fires onSelect once.
    press(optionButtons[1]!);
    expect(onSelect).toHaveBeenCalledWith("resit");
  });

  it("chooseInSheet suppresses current-value and cancel choices", () => {
    sheetSpy.showActionSheet.mockReset();
    const onChange = vi.fn();
    chooseInSheet("Termin", "main", OPTIONS, onChange);
    const [, cb] = sheetSpy.showActionSheet.mock.calls[0] as [unknown, (i: number) => void];
    cb(0);
    cb(2);
    expect(onChange).not.toHaveBeenCalled();
    cb(1);
    expect(onChange).toHaveBeenCalledWith("resit");
  });
});
