import { afterEach, describe, expect, it, vi } from "vitest";
import { press, renderUi } from "../testing/renderUi";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../testing/rnMocks")).rnMocks.expoRouter);

const mocks = vi.hoisted(() => ({
  showActionSheet: vi.fn(),
  escapeRegistrations: [] as Array<{ onEscape: () => void; enabled: boolean }>,
}));
vi.mock("../chrome/actionSheet", () => ({ showActionSheet: mocks.showActionSheet }));
vi.mock("../chrome/useEscape", () => ({
  useEscape: (onEscape: () => void, enabled = true) => {
    mocks.escapeRegistrations.push({ onEscape, enabled });
  },
}));

import { MenuButton } from "./MenuButton";
import { chooseInSheet, MenuPopover } from "./MenuPopover";
import { MenuRow } from "./MenuRow";

const OPTIONS = [
  { key: "main", label: "Haupttermin" },
  { key: "resit", label: "Nachholtermin" },
] as const;

const WEEK_OPTIONS = [
  { key: "full", label: "Volle Zeit" },
  { key: "half", label: "Halbe Zeit" },
] as const;

afterEach(() => {
  mocks.showActionSheet.mockReset();
  mocks.escapeRegistrations.length = 0;
});

describe("MenuRow, MenuButton, and MenuPopover", () => {
  it("MenuRow renders trigger attributes, opens action sheet on compact Android, and suppresses duplicate/cancel selection", () => {
    const onChange = vi.fn();
    const tree = renderUi(
      <MenuRow title="Prüfung" value="main" options={OPTIONS} onChange={onChange} detail="Ersttermin" />,
      {
        os: "android",
        width: 393,
      },
    );
    const trigger = tree.findByRole("button");
    expect(trigger.props.accessibilityLabel).toBe("Prüfung Haupttermin");
    expect(trigger.props["aria-haspopup"]).toBe("dialog");
    expect(trigger.props["aria-expanded"]).toBe(false);

    press(trigger);
    expect(mocks.showActionSheet).toHaveBeenCalledTimes(1);
    const [config, callback] = mocks.showActionSheet.mock.calls[0] as [
      { title: string; options: string[]; cancelButtonIndex: number },
      (i: number) => void,
    ];
    expect(config).toEqual({
      title: "Prüfung",
      options: ["✓ Haupttermin", "Nachholtermin", "Abbrechen"],
      cancelButtonIndex: 2,
    });
    callback(0);
    callback(2);
    expect(onChange).not.toHaveBeenCalled();
    callback(1);
    expect(onChange).toHaveBeenCalledWith("resit");
  });

  it("MenuButton renders hushed/active labels and opens action sheet on compact Android with selection & cancellation", () => {
    const onChange = vi.fn();
    const quietTree = renderUi(
      <MenuButton label="Wochenzeit" value="full" quiet="full" options={WEEK_OPTIONS} onChange={onChange} />,
      { os: "android", width: 393 },
    );
    const trigger = quietTree.findByRole("button");
    expect(trigger.props.accessibilityLabel).toBe("Wochenzeit Volle Zeit");
    expect(quietTree.text()).not.toContain("Volle Zeit");

    press(trigger);
    expect(mocks.showActionSheet).toHaveBeenCalledTimes(1);
    const [, cb] = mocks.showActionSheet.mock.calls[0] as [unknown, (i: number) => void];
    cb(0); // current value suppressed
    cb(2); // cancel suppressed
    expect(onChange).not.toHaveBeenCalled();
    cb(1);
    expect(onChange).toHaveBeenCalledWith("half");

    const activeTree = renderUi(
      <MenuButton label="Wochenzeit" value="half" quiet="full" options={WEEK_OPTIONS} onChange={onChange} />,
      { os: "web" },
    );
    expect(activeTree.text()).toContain("Halbe Zeit");
  });

  it("MenuPopover names the outer Modal, avoids nested dialog roles, excludes scrim from Tab order, and handles multiple mounted popovers", () => {
    const onSelect1 = vi.fn();
    const onClose1 = vi.fn();
    const onSelect2 = vi.fn();
    const onClose2 = vi.fn();

    const tree = renderUi(
      <>
        <MenuPopover
          open={false}
          label="Erster"
          anchor={null}
          options={OPTIONS}
          value="main"
          onSelect={onSelect1}
          onClose={onClose1}
        />
        <MenuPopover
          open
          label="Prüfung"
          anchor={{ top: 100, bottom: 144, left: 20, right: 320 }}
          options={OPTIONS}
          value="main"
          onSelect={onSelect2}
          onClose={onClose2}
        />
      </>,
      { os: "web" },
    );

    // Closed sibling registered useEscape with enabled=false; only the open popover enabled Escape.
    expect(mocks.escapeRegistrations).toHaveLength(2);
    expect(mocks.escapeRegistrations[0]?.enabled).toBe(false);
    expect(mocks.escapeRegistrations[1]?.enabled).toBe(true);
    mocks.escapeRegistrations[1]?.onEscape();
    expect(onClose1).not.toHaveBeenCalled();
    expect(onClose2).toHaveBeenCalledTimes(1);

    // Outer Modal carries accessibilityLabel; no nested role="dialog" inside it.
    const modals = tree.findAllByType("Modal");
    expect(modals).toHaveLength(1);
    expect(modals[0]?.props.accessibilityLabel).toBe("Prüfung");
    expect(tree.all().filter((n) => n.props.role === "dialog")).toHaveLength(0);

    const scrim = tree.findAllByType("Pressable")[0];
    expect(scrim?.props.tabIndex).toBe(-1);
    press(scrim!);
    expect(onClose2).toHaveBeenCalledTimes(2);

    const optionButtons = tree.findAllByRole("button");
    expect(optionButtons).toHaveLength(2);
    expect(optionButtons[0]?.props["aria-pressed"]).toBe(true);
    expect(optionButtons[1]?.props["aria-pressed"]).toBe(false);

    press(optionButtons[0]!);
    expect(onSelect2).not.toHaveBeenCalled();
    press(optionButtons[1]!);
    expect(onSelect2).toHaveBeenCalledWith("resit");
  });

  it("chooseInSheet suppresses current-value and cancel choices", () => {
    const onChange = vi.fn();
    chooseInSheet("Termin", "main", OPTIONS, onChange);
    const [, cb] = mocks.showActionSheet.mock.calls[0] as [unknown, (i: number) => void];
    cb(0);
    cb(2);
    expect(onChange).not.toHaveBeenCalled();
    cb(1);
    expect(onChange).toHaveBeenCalledWith("resit");
  });
});
