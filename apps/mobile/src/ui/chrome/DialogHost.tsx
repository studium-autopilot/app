import { useSyncExternalStore } from "react";
import { ActionSheetView } from "./ActionSheetView";
import { closeDialog, shownDialog, subscribeDialogs } from "./dialogQueue";
import { PromptView } from "./PromptView";

/**
 * Draws the sheet or prompt `actionSheet.android.ts` and `prompt.android.ts` ask for, once, at the root. Only Android asks;
 * on iOS and the web the system's or the harness's dialogs show and this draws nothing.
 */
export function DialogHost() {
  const entry = useSyncExternalStore(subscribeDialogs, shownDialog, shownDialog);
  if (!entry) return null;
  const { dialog } = entry;
  if (dialog.kind === "sheet") {
    return (
      <ActionSheetView
        key={entry.id}
        sheet={dialog.sheet}
        onAnswer={(index) => {
          closeDialog(entry);
          dialog.choose(index);
        }}
      />
    );
  }
  return (
    <PromptView
      key={entry.id}
      prompt={dialog.prompt}
      onAnswer={(button, value) => {
        closeDialog(entry);
        if (button !== null) dialog.prompt.buttons[button]?.run(value);
      }}
    />
  );
}
