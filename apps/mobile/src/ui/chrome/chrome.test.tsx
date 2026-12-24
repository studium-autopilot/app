import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanText, press, renderUi, testEnv, textOf } from "../testing/renderUi";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", async () => (await import("../testing/rnMocks")).rnMocks.navigation);

import { PageFrameProvider } from "../tokens/pageFrame";
import { DISABLED_OPACITY } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { Txt } from "../primitives/Text";
import { DialogHost } from "./DialogHost";
import { promptModel, sheetModel } from "./dialogModel";
import { closeDialog, showDialog, shownDialog } from "./dialogQueue";
import { PageHead } from "./PageHead";
import { Sheet } from "./Sheet";
import { TabHeadProvider, type TabHead } from "./tabHead";
import { SheetBar } from "./SheetBar";
import { SheetFloatProvider } from "./sheetFloat";
import { SheetScreen } from "./SheetScreen";

afterEach(() => {
  let active = shownDialog();
  while (active) {
    closeDialog(active);
    active = shownDialog();
  }
});

describe("ui/chrome component rendering, interactions & accessibility", () => {
  it("PageHead exposes header role, back navigation fallback, and right-aligned actions", () => {
    const onAction = vi.fn();
    const onBack = vi.fn();
    const tree = renderUi(
      <PageHead
        title="Prüfungen"
        back
        onBack={onBack}
        actions={[{ icon: "slider.horizontal.3", label: "Filtern", onPress: onAction }]}
      />,
    );
    expect(tree.findByRole("header")).toBeDefined();
    expect(tree.text()).toContain("Prüfungen");
    press(tree.findByLabel("Zurück"));
    expect(onBack).toHaveBeenCalledTimes(1);
    press(tree.findByLabel("Filtern"));
    expect(onAction).toHaveBeenCalledTimes(1);

    const defaultBack = renderUi(<PageHead title="Detail" back />);
    press(defaultBack.findByLabel("Zurück"));
    expect(testEnv.backed).toBe(1);
  });

  it("PageHead leads back from a page with a tab of its own opened over another one, and nowhere from a tab's own page", () => {
    const back = (head: ReactElement, page?: string) =>
      renderUi(head, page ? { page } : {})
        .findAllByRole("button")
        .filter((node) => node.props.accessibilityLabel === "Zurück").length;
    expect(back(<PageHead title="Prüfungen" />)).toBe(0);
    expect(back(<PageHead title="Prüfungen" />, "pruefungen")).toBe(1);
    // Beside the open mail the list is the same page as its own address: no way back.
    expect(back(<PageHead title="Postfach" back={false} />, "postfach/[uid]")).toBe(0);
  });

  it("PageHead has both titles of a tab two pages share, on their own pages only, and the way back from a listed page", () => {
    const turned: string[] = [];
    const titles = ["Termine", "Prüfungen"].map((label) => ({
      label,
      open: label === "Termine",
      onPress: () => turned.push(label),
    }));
    const head = (value: TabHead, props?: { back: boolean }) =>
      renderUi(
        <TabHeadProvider value={value}>
          <PageHead title="Termine" {...props} />
        </TabHeadProvider>,
      );
    const pair = head({ titles, listed: false });
    expect(pair.findByRole("header")?.props.accessibilityLabel).toBe("Termine");
    pair.findAllByRole("button").forEach(press);
    expect(turned).toEqual(["Prüfungen"]);
    expect(head({ titles, listed: false }, { back: true }).text()).not.toContain("Prüfungen");
    const listed = head({ titles: null, listed: true });
    expect(listed.findAllByRole("button").map((node) => node.props.accessibilityLabel)).toEqual(["Zurück"]);
  });

  it("Sheet has the window's room, also opened from a page beside a sidebar", () => {
    const seen: string[] = [];
    const Probe = ({ of }: { of: string }) => {
      const { width, side } = useLayout();
      seen.push(`${of} ${width} ${side}`);
      return null;
    };
    const window = { top: 0, bottom: 21, left: 62, right: 62 };
    renderUi(
      <PageFrameProvider frame={{ width: 736, insets: { ...window, left: 0, right: 0 }, clear: 0, window }}>
        <Probe of="page" />
        <Sheet visible title="Filter" onClose={() => {}}>
          <Probe of="sheet" />
        </Sheet>
      </PageFrameProvider>,
      { width: 874, height: 402 },
    );
    expect(seen).toEqual(["page 736 0", "sheet 874 62"]);
  });

  it("SheetBar handles close-only and form action bars including disabled actions", () => {
    const onClose = vi.fn();
    const onSave = vi.fn();
    const form = renderUi(
      <SheetBar
        title="Neuer Termin"
        closeLabel="Abbrechen"
        onClose={onClose}
        action={{ label: "Hinzufügen", onPress: onSave, disabled: true }}
      />,
    );
    expect(form.findByRole("header")).toBeDefined();
    expect(form.text()).toContain("Neuer Termin");
    const buttons = form.findAllByRole("button");
    expect(buttons).toHaveLength(2);
    expect(press(buttons[0]!)).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);

    const saveBtn = buttons[1]!;
    expect(saveBtn.props.accessibilityState).toEqual({ disabled: true });
    expect(saveBtn.style.opacity).toBe(DISABLED_OPACITY);
    expect(press(saveBtn)).toBe(false);
    expect(onSave).not.toHaveBeenCalled();

    const enabled = renderUi(
      <SheetBar
        title="Neuer Termin"
        closeLabel="Abbrechen"
        onClose={onClose}
        action={{ label: "Hinzufügen", onPress: onSave }}
      />,
    );
    expect(press(enabled.findAllByRole("button")[1]!)).toBe(true);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("DialogHost renders action sheets from the queue, blocks disabled options, and answers on selection", () => {
    expect(renderUi(<DialogHost />).roots).toHaveLength(0);

    const choose = vi.fn();
    showDialog({
      kind: "sheet",
      sheet: sheetModel({
        title: "Unterlage",
        options: ["Öffnen", "Löschen", "Gesperrt", "Abbrechen"],
        destructiveButtonIndex: 1,
        disabledButtonIndices: [2],
        cancelButtonIndex: 3,
      }),
      choose,
    });

    const tree = renderUi(<DialogHost />, { os: "android" });
    expect(tree.findByRole("header")).toBeDefined();
    expect(tree.text()).toContain("Unterlage");

    const disabledOpt = tree.findByLabel("Gesperrt");
    expect(disabledOpt.props.accessibilityState).toEqual({ disabled: true });
    expect(press(disabledOpt)).toBe(false);
    expect(choose).not.toHaveBeenCalled();

    expect(press(tree.findByLabel("Löschen"))).toBe(true);
    expect(choose).toHaveBeenCalledWith(1);
    expect(shownDialog()).toBeNull();
  });

  it("DialogHost renders text prompts from the queue and submits the default value on confirm", () => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();
    showDialog({
      kind: "prompt",
      prompt: promptModel(
        "Stapel umbenennen",
        "Neuer Name für den Stapel.",
        [
          { text: "Abbrechen", style: "cancel", onPress: onCancel },
          { text: "Sichern", onPress: onSubmit },
        ],
        "plain-text",
        "Mikro II",
      ),
    });

    const tree = renderUi(<DialogHost />, { os: "android" });
    expect(tree.findByRole("header")).toBeDefined();
    expect(tree.findByType("TextInput").props.value).toBe("Mikro II");
    expect(press(tree.findByLabel("Sichern"))).toBe(true);
    expect(onSubmit).toHaveBeenCalledWith("Mikro II");
    expect(onCancel).not.toHaveBeenCalled();
    expect(shownDialog()).toBeNull();
  });

  it("Sheet wires Modal visibility, close callbacks, platform top inset, and optional float overlay", () => {
    const onClose = vi.fn();
    const onDismissed = vi.fn();
    const Float = () => <Txt>Abgleich aktiv</Txt>;
    const iosTree = renderUi(
      <SheetFloatProvider value={Float}>
        <Sheet visible title="Filter" closeLabel="Schließen" onClose={onClose} onDismissed={onDismissed}>
          <Txt>Inhalt</Txt>
        </Sheet>
      </SheetFloatProvider>,
      { os: "ios" },
    );
    const iosModal = iosTree.findByType("Modal");
    expect(iosModal.props.visible).toBe(true);
    expect(iosModal.props.presentationStyle).toBe("pageSheet");
    expect(iosModal.props.onDismiss).toBe(onDismissed);
    expect(iosTree.text()).toContain("Filter");
    expect(iosTree.text()).toContain("Inhalt");
    expect(iosTree.text()).toContain("Abgleich aktiv");
    expect(press(iosTree.findByRole("button"))).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
    (iosModal.props.onRequestClose as () => void)();
    expect(onClose).toHaveBeenCalledTimes(2);

    const androidTree = renderUi(
      <Sheet visible title="Filter" onClose={onClose} onDismissed={onDismissed}>
        <Txt>Inhalt</Txt>
      </Sheet>,
      { os: "android" },
    );
    const androidModal = androidTree.findByType("Modal");
    expect(androidModal.props.onDismiss).toBeUndefined();
    const sheetContainer = androidModal.children.find((c) => typeof c !== "string" && c.type === "View");
    expect(typeof sheetContainer !== "string" && sheetContainer?.style.paddingTop).toBe(47);
  });

  it("SheetScreen pins its hint with the bar, over the scrolling text, and leaves the bar alone without one", () => {
    const pinned = (hint?: string) => {
      const tree = renderUi(
        <SheetScreen title="Kapitel" hint={hint} keyboard>
          <Txt>Inhalt</Txt>
        </SheetScreen>,
      );
      const scroll = tree.findByType("ScrollView");
      expect(scroll.props.stickyHeaderIndices).toEqual([0]);
      return cleanText(textOf(scroll.children.find((c) => typeof c !== "string")!));
    };
    expect(pinned("Je Zeile: 1 Märkte")).toMatch(/Kapitel.*Je Zeile: 1 Märkte$/);
    expect(pinned()).toMatch(/^Kapitel\s*Fertig$/);
  });
});
