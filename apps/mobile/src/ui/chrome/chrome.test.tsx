import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanText, press, renderUi, testEnv, textOf } from "../testing/renderUi";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../testing/rnMocks")).rnMocks.expoRouter);

import { PaneWidthProvider } from "../tokens/paneWidth";
import { DISABLED_OPACITY } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { Txt } from "../primitives/Text";
import { DialogHost } from "./DialogHost";
import { promptModel, sheetModel } from "./dialogModel";
import { closeDialog, showDialog, shownDialog } from "./dialogQueue";
import { PageHead } from "./PageHead";
import { Screen } from "./Screen";
import { Sheet } from "./Sheet";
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

  it("PageHead leads back from a page of ≡ a link in another page opened, and nowhere from one ≡ opened", () => {
    const back = (head: ReactElement, params = {}) =>
      renderUi(head, { params })
        .findAllByRole("button")
        .filter((node) => node.props.accessibilityLabel === "Zurück").length;
    expect(back(<PageHead title="Prüfungen" />)).toBe(0);
    expect(back(<PageHead title="Prüfungen" />, { von: "link" })).toBe(1);
    // Beside the open mail the list is the same page as its own address: no way back.
    expect(back(<PageHead title="Postfach" back={false} />, { von: "link" })).toBe(0);
  });

  it("Sheet has the window's room, also opened from a page in a pane", () => {
    const seen: string[] = [];
    const Probe = ({ of }: { of: string }) => {
      seen.push(`${of} ${useLayout().width}`);
      return null;
    };
    renderUi(
      <PaneWidthProvider value={376}>
        <Probe of="page" />
        <Sheet visible title="Filter" onClose={() => {}}>
          <Probe of="sheet" />
        </Sheet>
      </PaneWidthProvider>,
      { width: 1376, height: 1032 },
    );
    expect(seen).toEqual(["page 376", "sheet 1376"]);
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

  it("Android's pages and sheets end above the system's bar, which only UIKit keeps free by itself", () => {
    const end = (page: ReactElement, os: "ios" | "android") => {
      const { contentContainerStyle } = renderUi(page, { os }).findByType("ScrollView").props;
      return (contentContainerStyle as { paddingBottom: number }[])[0]!.paddingBottom;
    };
    // The harness's safe area is 34 high at the bottom.
    const text = <Txt>Inhalt</Txt>;
    const sheet = <SheetScreen title="Kapitel">{text}</SheetScreen>;
    for (const page of [<Screen key="page">{text}</Screen>, sheet])
      expect(end(page, "android") - end(page, "ios")).toBe(34);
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

  it("Screen keeps the block being read where it is on a page, not in a sheet, whose bar would always be that block", () => {
    const held = (screen: ReactElement) =>
      renderUi(screen).findByType("ScrollView").props.maintainVisibleContentPosition;
    const text = <Txt>Inhalt</Txt>;
    expect(held(<Screen head={{ title: "Termine" }}>{text}</Screen>)).toEqual({ minIndexForVisible: 0 });
    expect(held(<SheetScreen title="Kapitel">{text}</SheetScreen>)).toBeUndefined();
  });
});
