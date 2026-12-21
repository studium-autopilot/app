import { afterEach, describe, expect, it, vi } from "vitest";
import { showActionSheet } from "./actionSheet.android";
import { closeDialog, shownDialog, type ShownDialog } from "./dialogQueue";
import { showPrompt } from "./prompt.android";

function answerSheet(index: number | null) {
  const entry = shownDialog() as ShownDialog;
  if (entry.dialog.kind !== "sheet") throw new Error("no sheet shown");
  closeDialog(entry);
  entry.dialog.choose(index);
}

function answerPrompt(index: number | null, value: string) {
  const entry = shownDialog() as ShownDialog;
  if (entry.dialog.kind !== "prompt") throw new Error("no prompt shown");
  closeDialog(entry);
  if (index !== null) entry.dialog.prompt.buttons[index]?.run(value);
}

describe("Android's action sheet and prompt dispatch", () => {
  afterEach(() => {
    for (let entry = shownDialog(); entry; entry = shownDialog()) closeDialog(entry);
  });

  it("dispatches tapped index, routes dismiss to cancel index (or ignores without cancel), and queues nested sheets", () => {
    const first = vi.fn();
    const nested = vi.fn();
    showActionSheet({ options: ["Modul", "Abbrechen"], cancelButtonIndex: 1 }, () =>
      showActionSheet({ options: ["B110", "Abbrechen"], cancelButtonIndex: 1 }, nested),
    );
    showActionSheet({ options: ["Teilen", "Abbrechen"], cancelButtonIndex: 1 }, first);
    answerSheet(0);
    answerSheet(null);
    answerSheet(0);
    expect(first.mock.calls).toEqual([[1]]);
    expect(nested.mock.calls).toEqual([[0]]);
    const bare = vi.fn();
    showActionSheet({ options: ["Teilen"] }, bare);
    answerSheet(null);
    expect(bare).not.toHaveBeenCalled();
  });

  it("runs the tapped prompt button with the entered text and cancel on dismiss", () => {
    const save = vi.fn();
    const cancel = vi.fn();
    showPrompt(
      "Umbenennen",
      undefined,
      [
        { text: "Abbrechen", style: "cancel", onPress: cancel },
        { text: "Sichern", onPress: save },
      ],
      "plain-text",
      "Makro",
    );
    answerPrompt(1, "Mikro");
    expect(save.mock.calls).toEqual([["Mikro"]]);
    showPrompt("Umbenennen", undefined, [
      { text: "Abbrechen", style: "cancel", onPress: cancel },
      { text: "Sichern", onPress: save },
    ]);
    const again = shownDialog()?.dialog;
    answerPrompt(again?.kind === "prompt" ? again.prompt.cancel : null, "");
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});
