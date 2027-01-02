import { describe, expect, it, vi } from "vitest";
import { press, renderUi, testEnv, textOf } from "../testing/renderUi";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../testing/rnMocks")).rnMocks.expoRouter);

import { DISABLED_OPACITY, PALETTES, SPACE, TAP, TYPE, TYPE_COMPACT } from "../tokens/theme";
import { Button } from "./Button";
import { Card } from "./Card";
import { ChoiceChips } from "./ChoiceChips";
import { CopyButton, CopyProvider } from "./CopyButton";
import { EmptyState } from "./EmptyState";
import { IconButton } from "./IconButton";
import { LockCard } from "./LockCard";
import { NEWS_DOT, NewsDot } from "./NewsBadge";
import { SearchField } from "./SearchField";
import { Segmented } from "./Segmented";
import { Txt } from "./Text";
import { TextField } from "./TextField";
import { ToastProvider, useToast } from "./Toast";
import { ToggleChips } from "./ToggleChips";

describe("ui/primitives component rendering, interactions & accessibility", () => {
  it("Button applies variant colours across themes, honours flush/disabled/busy, and guards presses", () => {
    const onPress = vi.fn();
    const main = renderUi(<Button label="Speichern" variant="main" onPress={onPress} />, {
      colourSet: "obsidian",
      scheme: "light",
    });
    const btn = main.findByRole("button");
    expect(btn.props.accessibilityLabel).toBe("Speichern");
    expect(btn.props.accessibilityState).toEqual({ disabled: false, busy: false });
    expect(btn.style.backgroundColor).toBe(PALETTES.obsidianLight.accent);
    expect(press(btn)).toBe(true);
    expect(onPress).toHaveBeenCalledTimes(1);

    // Cobalt dark theme changes the fill token without touching component code.
    const cobaltDark = renderUi(<Button label="Speichern" variant="main" onPress={onPress} />, {
      colourSet: "app",
      scheme: "dark",
    });
    expect(cobaltDark.findByRole("button").style.backgroundColor).toBe(PALETTES.dark.accent);

    // Disabled and busy buttons block press and report state to screen readers.
    const disabled = renderUi(<Button label="Weiter" disabled onPress={onPress} />);
    const disabledBtn = disabled.findByRole("button");
    expect(disabledBtn.props.accessibilityState).toEqual({ disabled: true, busy: false });
    expect(disabledBtn.style.opacity).toBe(DISABLED_OPACITY);
    expect(press(disabledBtn)).toBe(false);
    expect(onPress).toHaveBeenCalledTimes(1);

    const busy = renderUi(<Button label="Lädt" busy icon="checkmark" onPress={onPress} />);
    expect(busy.findByRole("button").props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(busy.findAllByType("ActivityIndicator")).toHaveLength(1);
    expect(busy.findAllByType("Icon")).toHaveLength(0);

    // Quiet flush button pulls text flush to the column edge while keeping touch area.
    const quiet = renderUi(<Button label="Später" variant="quiet" flush="leading" onPress={onPress} />);
    expect(quiet.findByRole("button").style.marginLeft).toBe(-SPACE.s);
  });

  it("Txt applies variant sizes on phone vs iPad, honours weight prop, and inserts German soft hyphens", () => {
    const phone = renderUi(
      <Txt variant="title" weight="semibold">
        Prüfungsvorbereitung
      </Txt>,
      { width: 393 },
    );
    const phoneNode = phone.findByType("Text");
    expect(phoneNode.style.fontSize).toBe(TYPE_COMPACT.title);
    expect(phoneNode.style.fontWeight).toBe("600");
    expect(textOf(phoneNode)).toContain("\u00ad");

    const ipad = renderUi(<Txt variant="title">Prüfungsvorbereitung</Txt>, { width: 1024 });
    expect(ipad.findByType("Text").style.fontSize).toBe(TYPE.display);
  });

  it("Card supports label, flush, and compact vertical density on phone vs iPad", () => {
    const compactPhone = renderUi(
      <Card label="Woche" compact>
        <Txt>Inhalt</Txt>
      </Card>,
      { width: 393 },
    );
    expect(compactPhone.roots[0]?.style.paddingVertical).toBe(SPACE.s);
    expect(compactPhone.text()).toContain("Woche");

    const compactIpad = renderUi(
      <Card compact>
        <Txt>Inhalt</Txt>
      </Card>,
      { width: 1024 },
    );
    expect(compactIpad.roots[0]?.style.paddingVertical).toBe(SPACE.m);

    const flush = renderUi(
      <Card flush>
        <Txt>Rand</Txt>
      </Card>,
      { width: 1024 },
    );
    expect(flush.roots[0]?.style.padding).toBeUndefined();
  });

  it("TextField wires label to accessibilityLabel, surfaces problem tone, and passes edits", () => {
    const onChangeText = vi.fn();
    const tree = renderUi(
      <TextField label="Benutzername" value="zxabc01" onChangeText={onChangeText} problem="Uni-Login abgelehnt." />,
      { colourSet: "obsidian", scheme: "light" },
    );
    const input = tree.findByType("TextInput");
    expect(input.props.accessibilityLabel).toBe("Benutzername");
    expect(input.style.borderColor).toBe(PALETTES.obsidianLight.warn);
    expect(tree.text()).toContain("Uni-Login abgelehnt.");
    (input.props.onChangeText as (v: string) => void)("demo");
    expect(onChangeText).toHaveBeenCalledWith("demo");
  });

  it("SearchField shows clear button only with text and clears on press", () => {
    const onChange = vi.fn();
    const empty = renderUi(<SearchField value="" onChange={onChange} placeholder="Suchen" />);
    expect(empty.findAllByRole("button")).toHaveLength(0);

    const filled = renderUi(<SearchField value="Mikro" onChange={onChange} placeholder="Suchen" />);
    const clear = filled.findByLabel("Suche leeren");
    expect(clear.props.accessibilityRole).toBe("button");
    expect(press(clear)).toBe(true);
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("SearchField tells a page of its on-screen keyboard, and never on the web, which has none", () => {
    const heard = vi.fn();
    const field = (os: "ios" | "web") =>
      renderUi(<SearchField value="" onChange={vi.fn()} onKeyboard={heard} placeholder="Suchen" />, { os }).findByType(
        "TextInput",
      ).props as { onFocus?: () => void; onBlur?: () => void };
    field("ios").onFocus?.();
    expect(heard).toHaveBeenLastCalledWith(true);
    field("ios").onBlur?.();
    expect(heard).toHaveBeenLastCalledWith(false);
    expect([field("web").onFocus, field("web").onBlur]).toEqual([undefined, undefined]);
  });

  it("NewsDot is a small round dot in the theme's info colour, silent for screen readers", () => {
    for (const [scheme, palette] of [
      ["light", PALETTES.obsidianLight],
      ["dark", PALETTES.obsidianDark],
    ] as const) {
      const dot = renderUi(<NewsDot />, { scheme }).findByType("View");
      expect(dot.style).toMatchObject({ width: NEWS_DOT, height: NEWS_DOT, backgroundColor: palette.info });
      expect(dot.props["aria-hidden"]).toBe(true);
    }
  });

  it("Segmented exposes tablist/tab roles, news badge label, ignores active re-tap, and switches on tap", () => {
    const onChange = vi.fn();
    const options = [
      { key: "overview" as const, label: "Überblick" },
      { key: "docs" as const, label: "Unterlagen", news: 3 },
    ];
    const tree = renderUi(<Segmented options={options} value="overview" onChange={onChange} />);
    expect(tree.findAllByRole("tablist")).toHaveLength(1);
    const tabs = tree.findAllByRole("tab");
    expect(tabs).toHaveLength(2);
    expect(tabs[0]?.props.accessibilityState).toEqual({ selected: true });
    expect(tabs[1]?.props.accessibilityState).toEqual({ selected: false });
    expect(tabs[1]?.props.accessibilityLabel).toBe("Unterlagen, 3 neu");
    for (const tab of tabs) expect(tab.style.minHeight).toBeGreaterThanOrEqual(TAP);

    press(tabs[0]!);
    expect(onChange).not.toHaveBeenCalled();
    press(tabs[1]!);
    expect(onChange).toHaveBeenCalledWith("docs");
    expect(testEnv.haptics).toBe(1);
  });

  it("a small Segmented is as wide as its labels: growing segments took an iPad's whole line", () => {
    const options = [
      { key: "a" as const, label: "Pflicht" },
      { key: "b" as const, label: "Alles" },
    ];
    const grows = (small: boolean) =>
      renderUi(<Segmented options={options} value="a" onChange={() => undefined} small={small} />)
        .findAllByRole("tab")
        .map((tab) => tab.style.flexGrow);
    expect(grows(true)).toEqual([0, 0]);
    expect(grows(false)).toEqual([1, 1]);
  });

  it("ChoiceChips (radio) and ToggleChips (checkbox) report selection state and fire callbacks", () => {
    const onPick = vi.fn();
    const choice = renderUi(
      <ChoiceChips
        label="Art"
        options={[
          { key: "a", label: "A" },
          { key: "b", label: "B" },
        ]}
        value="a"
        onChange={onPick}
      />,
    );
    expect(choice.findAllByRole("radiogroup")).toHaveLength(1);
    const radios = choice.findAllByRole("radio");
    expect(radios[0]?.props.accessibilityState).toEqual({ selected: true });
    expect(radios[1]?.props.accessibilityState).toEqual({ selected: false });
    press(radios[1]!);
    expect(onPick).toHaveBeenCalledWith("b");

    const onToggle = vi.fn();
    const toggle = renderUi(
      <ToggleChips
        options={[
          { key: "fs", label: "Fachschaft" },
          { key: "sport", label: "Sport" },
        ]}
        chosen={new Set(["fs"])}
        onToggle={onToggle}
      />,
    );
    const checks = toggle.findAllByRole("checkbox");
    expect(checks[0]?.props.accessibilityState).toEqual({ checked: true });
    expect(checks[1]?.props.accessibilityState).toEqual({ checked: false });
    press(checks[0]!);
    expect(onToggle).toHaveBeenCalledWith("fs", false);
    press(checks[1]!);
    expect(onToggle).toHaveBeenCalledWith("sport", true);
  });

  it("EmptyState and LockCard render state-specific German copy and CTA actions", () => {
    const onAction = vi.fn();
    const empty = renderUi(
      <EmptyState text="Noch keine Karten." action={{ label: "Karte anlegen", onPress: onAction }} />,
    );
    expect(empty.text()).toContain("Noch keine Karten.");
    press(empty.findByRole("button"));
    expect(onAction).toHaveBeenCalledTimes(1);

    const none = renderUi(<LockCard title="Postfach" text="Verbinde deinen Uni-Login." />);
    expect(none.text()).toContain("Verbinde deinen Uni-Login.");
    expect(none.findByRole("button").props.accessibilityLabel).toBe("Uni-Login eintragen");
    press(none.findByRole("button"));
    expect(testEnv.pushed).toEqual(["/uni-login"]);

    const refused = renderUi(<LockCard title="Postfach" text="Verbinde deinen Uni-Login." lock="refused" />);
    expect(refused.text()).toContain("Die Uni hat deinen Uni-Login abgelehnt.");
    expect(refused.findByRole("button").props.accessibilityLabel).toBe("Neu verbinden");
  });

  it("CopyButton delegates to CopyProvider and ToastProvider exposes a callable toast trigger", () => {
    const copied: string[] = [];
    const copyTree = renderUi(
      <CopyProvider
        value={async (text) => {
          copied.push(text);
          return true;
        }}
      >
        <CopyButton text="SA-CODE-42" />
      </CopyProvider>,
    );
    const btn = copyTree.findByRole("button");
    expect(btn.props.accessibilityLabel).toBe("Kopieren");
    expect(press(btn)).toBe(true);
    expect(copied).toEqual(["SA-CODE-42"]);

    let trigger: ReturnType<typeof useToast> | null = null;
    function Probe() {
      trigger = useToast();
      return <Txt>Bereit</Txt>;
    }
    const toastTree = renderUi(
      <ToastProvider>
        <Probe />
      </ToastProvider>,
    );
    expect(toastTree.text()).toBe("Bereit");
    expect(typeof trigger).toBe("function");
  });

  it("IconButton names itself, takes a 44 pt touch and ends at the margin where asked", () => {
    let pressed = 0;
    const tree = renderUi(
      <IconButton
        icon="line.3.horizontal.decrease.circle"
        label="Filtern"
        flush="trailing"
        onPress={() => void pressed++}
      />,
    );
    const button = tree.findByLabel("Filtern");
    press(button);
    expect(pressed).toBe(1);
    expect(button.props.accessibilityRole).toBe("button");
    expect(button.style).toMatchObject({ width: TAP, height: TAP, marginRight: -SPACE.s });
  });
});
