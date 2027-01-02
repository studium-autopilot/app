/**
 * Whether an input event of the window (`webContents`' `input-event`) is the student's own click, tap or key press. It reaches the
 * main process from Windows before the page sees it, so a click the page makes itself (`element.click()`, a dispatched event) is
 * never one. A key held down is one press.
 */
import type { InputEvent } from "electron";

export function isPress({ type, modifiers }: Pick<InputEvent, "type" | "modifiers">): boolean {
  if (type === "mouseDown" || type === "gestureTap") return true;
  return (type === "rawKeyDown" || type === "keyDown") && !modifiers?.includes("isautorepeat");
}
