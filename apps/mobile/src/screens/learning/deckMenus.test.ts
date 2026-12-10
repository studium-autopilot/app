import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DeckRow } from "../../state/learning";
import type { AppActions } from "../../state/store";
import { chooseFrom, openDeckMenu } from "./deckMenus";

// iOS's calls as spies (the app reaches them through ui/actionSheet and ui/prompt), so the test sees what iOS is handed.
const ios = vi.hoisted(() => ({ sheet: vi.fn(), prompt: vi.fn(), alert: vi.fn() }));
vi.mock("react-native", () => ({ ActionSheetIOS: { showActionSheetWithOptions: ios.sheet }, Alert: { prompt: ios.prompt, alert: ios.alert } }));
vi.mock("expo-router", () => ({ router: { push: vi.fn() } }));

const row = { deck: { id: "d1", title: "Makro", moduleCode: "B110", paused: false }, cardCount: 3 } as unknown as DeckRow;

/** The option labelled `label` of the sheet iOS was handed last, tapped. */
function tap(label: string) {
  const [options, onChoose] = ios.sheet.mock.calls.at(-1) as [{ options: string[] }, (index: number) => void];
  onChoose(options.options.indexOf(label));
}

describe("the deck menus hand iOS what they did before ui/actionSheet and ui/prompt", () => {
  beforeEach(() => {
    ios.sheet.mockReset();
    ios.prompt.mockReset();
  });

  it("gives the sheet the title, the labels with Abbrechen last as cancel, and the destructive option", () => {
    chooseFrom("Stapel", [{ label: "Neu", onPress: vi.fn() }, { label: "Löschen", destructive: true, onPress: vi.fn() }]);
    chooseFrom(undefined, [{ label: "Alle Karten", onPress: vi.fn() }]);
    expect(ios.sheet.mock.calls.map(([options]) => options)).toEqual([
      { title: "Stapel", options: ["Neu", "Löschen", "Abbrechen"], cancelButtonIndex: 2, destructiveButtonIndex: 1 },
      { options: ["Alle Karten", "Abbrechen"], cancelButtonIndex: 1 },
    ]);
  });

  it("runs the tapped option's handler and nothing for Abbrechen", () => {
    const first = vi.fn();
    chooseFrom("Stapel", [{ label: "Neu", onPress: first }]);
    tap("Abbrechen");
    expect(first).not.toHaveBeenCalled();
    tap("Neu");
    expect(first).toHaveBeenCalledTimes(1);
  });

  it("asks for the new name with Alert.prompt's arguments as before, and saves a name that isn't blank", () => {
    const updateDeck = vi.fn(async () => undefined);
    openDeckMenu(row, [], { updateDeck } as unknown as AppActions);
    tap("Umbenennen");
    expect(ios.prompt).toHaveBeenCalledTimes(1);
    const [title, message, buttons, type, defaultValue] = ios.prompt.mock.calls[0] as [string, undefined, { text: string; style?: string; onPress?: (value?: string) => void }[], string, string];
    expect([title, message, type, defaultValue]).toEqual(["Stapel umbenennen", undefined, "plain-text", "Makro"]);
    expect(buttons.map(({ text, style }) => ({ text, style }))).toEqual([{ text: "Abbrechen", style: "cancel" }, { text: "Sichern", style: undefined }]);
    buttons[1]?.onPress?.("   ");
    expect(updateDeck).not.toHaveBeenCalled();
    buttons[1]?.onPress?.("Mikro");
    expect(updateDeck).toHaveBeenCalledWith("d1", { title: "Mikro" });
  });
});
