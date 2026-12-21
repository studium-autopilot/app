import { beforeEach, describe, expect, it, vi } from "vitest";
import { showActionSheet } from "./actionSheet";
import { showPrompt } from "./prompt";

// Node has no UIKit: iOS's two calls are spies, so the test sees exactly what the app hands them.
const ios = vi.hoisted(() => ({ sheet: vi.fn(), prompt: vi.fn() }));
vi.mock("react-native", () => ({
  ActionSheetIOS: { showActionSheetWithOptions: ios.sheet },
  Alert: { prompt: ios.prompt },
}));

describe("iOS's action sheet and prompt (and the web harness's stand-ins, reached the same way)", () => {
  beforeEach(() => {
    ios.sheet.mockReset();
    ios.prompt.mockReset();
  });

  it("hands ActionSheetIOS the caller's options and callback themselves, nothing added or left out", () => {
    const options = {
      options: ["Bearbeiten", "Löschen", "Abbrechen"],
      destructiveButtonIndex: 1,
      cancelButtonIndex: 2,
      title: "Kurs",
    };
    const onChoose = vi.fn();
    showActionSheet(options, onChoose);
    expect(ios.sheet).toHaveBeenCalledTimes(1);
    expect(ios.sheet.mock.calls[0]).toHaveLength(2);
    expect(ios.sheet.mock.calls[0]?.[0]).toBe(options);
    expect(ios.sheet.mock.calls[0]?.[1]).toBe(onChoose);
    expect(options).toEqual({
      options: ["Bearbeiten", "Löschen", "Abbrechen"],
      destructiveButtonIndex: 1,
      cancelButtonIndex: 2,
      title: "Kurs",
    });
  });

  it("hands Alert.prompt the caller's five arguments in their order", () => {
    const buttons = [
      { text: "Abbrechen", style: "cancel" as const },
      { text: "Sichern", onPress: vi.fn() },
    ];
    showPrompt("Stapel umbenennen", undefined, buttons, "plain-text", "Makro");
    expect(ios.prompt.mock.calls).toEqual([["Stapel umbenennen", undefined, buttons, "plain-text", "Makro"]]);
    expect(ios.prompt.mock.calls[0]?.[2]).toBe(buttons);
  });
});
