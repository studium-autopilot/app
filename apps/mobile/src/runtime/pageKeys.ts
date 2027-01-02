/**
 * The keys for what a finger does, in the Windows app and on a keyboard at an iPad, iPhone or Android device (F10): Esc and Alt +
 * Left go back as the back swipe does, a flashcard is shown with Space and rated with 1 to 4, and Ctrl (on iPad and iPhone ⌘ too)
 * opens ≡'s pages and the search. Which press is which, apart from where it comes from, so it is tested in Node; the listeners
 * are `usePageKeys.ts` and the learning session's (`LearningSessionScreen.tsx`).
 */

/** What a key press carries that these read (a DOM `KeyboardEvent` has it). */
export interface PageKeyPress {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat: boolean;
  /** An input method (Japanese, Chinese) is composing: its Esc cancels the composition. */
  isComposing?: boolean;
}

/** Where the focus is when the key comes. */
export interface KeyPlace {
  /** A text field, a date or time field, a list box: Space types there, and digits. */
  editing: boolean;
  /** A date or time field or a list box: Esc closes its own picker there. */
  picker: boolean;
  /** A text field holding text: going back would drop what was typed, which no sheet asks about first. */
  typed: boolean;
  /** An open dialog, menu or panel (an action sheet, a prompt, a picker's menu, ≡'s pages): Esc closes it, not the page. */
  dialog: boolean;
}

/**
 * The keys each rule below may take, "Ctrl+k" as written by `chord`. On iPhone, iPad and Android the system keeps every other key,
 * so scrolling with Space and the arrows stays as it is where no page wants them (`native/hardwareKeys.ts`).
 */
export const BACK_KEYS: readonly string[] = ["Escape", "Alt+ArrowLeft"];
export const PAGE_KEYS: readonly string[] = [..."123456789k"].map((key) => `Ctrl+${key}`);
export const REVIEW_KEYS: readonly string[] = [..." 1234"];

const modifiers = (press: PageKeyPress) => press.ctrlKey || press.metaKey || press.altKey || press.shiftKey;

/**
 * Esc and Alt + Left go back (a page or a sheet closes), as the back swipe does; a held key's repeats go back no further. Esc
 * also from an empty text field, as it cancels a Windows dialog from its text box, but not from a date or time field or a list
 * box, whose picker it closes. Neither from a field holding text, which would be lost, nor while a dialog, menu or panel is open
 * or an input method composes.
 */
export function isBackKey(press: PageKeyPress, place: KeyPlace): boolean {
  if (press.repeat || press.isComposing || place.dialog || place.typed) return false;
  if (press.key === "Escape") return !modifiers(press) && !place.picker;
  if (press.key === "ArrowLeft") return press.altKey && !press.ctrlKey && !press.metaKey && !press.shiftKey;
  return false;
}

/** Ctrl + 1 to 9 for the pages in ≡'s order, Ctrl + K for the search. */
export type PageShortcut = { kind: "page"; index: number } | { kind: "search" };

/** The shortcut a press is. Ctrl + 0, plus and minus stay the window's zoom; AltGr (Ctrl + Alt) types characters. */
export function pageShortcut(press: PageKeyPress, place: KeyPlace): PageShortcut | null {
  if (!press.ctrlKey || press.altKey || press.shiftKey || press.metaKey || press.repeat || place.dialog) return null;
  if (/^[1-9]$/.test(press.key)) return { kind: "page", index: Number(press.key) - 1 };
  return press.key.toLowerCase() === "k" ? { kind: "search" } : null;
}

/** What a key does to the flashcard on screen: show its answer, or press the rating button at `button` (0 the first). */
export type ReviewKey = { kind: "reveal" } | { kind: "rate"; button: number };

/**
 * Space shows the answer; once it shows, 1 to 4 press the rating buttons in their order (Üben's two: 1 and 2), as Anki's keys
 * do. Nothing with a modifier, a held key's repeats, in a field or a dialog.
 */
export function reviewKey(
  press: PageKeyPress,
  place: KeyPlace,
  card: { revealed: boolean; buttons: number },
): ReviewKey | null {
  if (press.repeat || press.isComposing || modifiers(press) || place.editing || place.dialog) return null;
  if (!card.revealed) return press.key === " " ? { kind: "reveal" } : null;
  const digit = /^[1-9]$/.test(press.key) ? Number(press.key) : 0;
  return digit >= 1 && digit <= card.buttons ? { kind: "rate", button: digit - 1 } : null;
}
