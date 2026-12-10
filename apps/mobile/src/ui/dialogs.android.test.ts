import { afterEach, describe, expect, it, vi } from "vitest";
import { showActionSheet } from "./actionSheet.android";
import { closeDialog, shownDialog, subscribeDialogs, type ShownDialog } from "./dialogQueue";
import { showPrompt } from "./prompt.android";

/** What `DialogHost` does when the student taps row `index` (null: back button or scrim). */
function answerSheet(index: number | null) {
  const entry = shownDialog() as ShownDialog;
  if (entry.dialog.kind !== "sheet") throw new Error("no sheet shown");
  closeDialog(entry);
  entry.dialog.choose(index);
}

/** What `DialogHost` does when the student taps button `index` of the prompt with `value` in its field. */
function answerPrompt(index: number | null, value: string) {
  const entry = shownDialog() as ShownDialog;
  if (entry.dialog.kind !== "prompt") throw new Error("no prompt shown");
  closeDialog(entry);
  if (index !== null) entry.dialog.prompt.buttons[index]?.run(value);
}

describe("Android's action sheet and prompt", () => {
  afterEach(() => {
    for (let entry = shownDialog(); entry; entry = shownDialog()) closeDialog(entry);
  });

  it("shows the sheet with every option and its role, and calls back with the tapped option's index", () => {
    const onChoose = vi.fn();
    showActionSheet({ options: ["Teilen", "Als gelesen markieren", "In ILIAS öffnen", "Abbrechen"], cancelButtonIndex: 3, title: "Blatt 1", message: "PDF · 4 Seiten" }, onChoose);
    const shown = shownDialog()?.dialog;
    expect(shown?.kind === "sheet" ? [shown.sheet.title, shown.sheet.message, shown.sheet.rows.map((row) => row.label), shown.sheet.cancel?.label] : null).toEqual([
      "Blatt 1",
      "PDF · 4 Seiten",
      ["Teilen", "Als gelesen markieren", "In ILIAS öffnen"],
      "Abbrechen",
    ]);
    answerSheet(2);
    expect(onChoose.mock.calls).toEqual([[2]]);
    expect(shownDialog()).toBeNull();
  });

  it("answers the cancel index when the back button or the scrim closes it, and nothing when there is no cancel option", () => {
    const onChoose = vi.fn();
    showActionSheet({ options: ["Bearbeiten", "Löschen", "Abbrechen"], destructiveButtonIndex: 1, cancelButtonIndex: 2 }, onChoose);
    answerSheet(null);
    showActionSheet({ options: ["Teilen"] }, onChoose);
    answerSheet(null);
    expect(onChoose.mock.calls).toEqual([[2]]);
  });

  it("shows the sheets asked for while one is up in turn: one asked for meanwhile, then the one a choice opened (deck menu › Modul)", () => {
    const later = vi.fn();
    showActionSheet({ options: ["Modul", "Abbrechen"], cancelButtonIndex: 1 }, () => showActionSheet({ options: ["ohne Modul", "B110", "Abbrechen"], cancelButtonIndex: 2 }, later));
    showActionSheet({ options: ["Teilen", "Abbrechen"], cancelButtonIndex: 1 }, vi.fn());
    const seen: string[][] = [];
    const stop = subscribeDialogs(() => {
      const dialog = shownDialog()?.dialog;
      if (dialog?.kind === "sheet") seen.push(dialog.sheet.rows.map((row) => row.label));
    });
    answerSheet(0);
    answerSheet(null);
    answerSheet(1);
    stop();
    expect(seen).toEqual([["Teilen"], ["ohne Modul", "B110"]]);
    expect(later.mock.calls).toEqual([[1]]);
  });

  it("shows the prompt with the default text and runs the tapped button with the field's text; back runs the cancel button", () => {
    const save = vi.fn();
    const cancel = vi.fn();
    showPrompt("Stapel umbenennen", undefined, [{ text: "Abbrechen", style: "cancel", onPress: cancel }, { text: "Sichern", onPress: save }], "plain-text", "Makro");
    const shown = shownDialog()?.dialog;
    expect(shown?.kind === "prompt" ? [shown.prompt.title, shown.prompt.initial, shown.prompt.cancel, shown.prompt.submit] : null).toEqual(["Stapel umbenennen", "Makro", 0, 1]);
    answerPrompt(1, "Mikro");
    expect(save.mock.calls).toEqual([["Mikro"]]);
    showPrompt("Stapel umbenennen", undefined, [{ text: "Abbrechen", style: "cancel", onPress: cancel }, { text: "Sichern", onPress: save }]);
    const again = shownDialog()?.dialog;
    answerPrompt(again?.kind === "prompt" ? again.prompt.cancel : null, "");
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
