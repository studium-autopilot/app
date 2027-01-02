/**
 * The page's key listeners (`pageKeys.ts`): the page's own in the Windows app, and on iPhone, iPad and Android the keys of a
 * connected keyboard, which the app's native part reports (`native/hardwareKeys.ts`).
 */
import { router } from "expo-router";
import { useEffect } from "react";
import { desktopScreens } from "../native/desktopPlatform";
import { hearsHardwareKeys, listenHardwareKeys } from "../native/hardwareKeys";
import { BACK_KEYS, isBackKey, PAGE_KEYS, pageShortcut, type KeyPlace, type PageKeyPress } from "./pageKeys";
import { menuPages, SETTINGS_PAGE } from "./pages";

/** Whether keys do what `pageKeys.ts` says: in the Windows app, and where the app's native part reports them; not in the web preview. */
export const takesKeys = (): boolean => desktopScreens() || hearsHardwareKeys;

/** Inputs that keep no keys of their own: a switch, a checkbox, a button. */
const KEYLESS_INPUTS = new Set(["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"]);
/** Inputs with a picker of their own, which Esc closes. */
const PICKER_INPUTS = new Set(["date", "time", "datetime-local", "month", "week"]);

/** Where the focus is (`KeyPlace`), read from the page. */
function keyPlace(): KeyPlace {
  const focused = document.activeElement as HTMLElement | null;
  const tag = focused?.tagName;
  const type = tag === "INPUT" ? (focused as HTMLInputElement).type : "";
  const input = tag === "INPUT" && !KEYLESS_INPUTS.has(type);
  const picker = PICKER_INPUTS.has(type) || tag === "SELECT";
  const text = (input && !picker) || tag === "TEXTAREA";
  return {
    editing: input || tag === "TEXTAREA" || tag === "SELECT" || focused?.isContentEditable === true,
    picker,
    typed:
      (text && (focused as HTMLInputElement).value !== "") ||
      (focused?.isContentEditable === true && (focused.textContent ?? "") !== ""),
    // Any dialog, menu or panel open, as the web harness finds one (`scripts/web-steps.mjs`): Esc is theirs.
    dialog: document.querySelector("[role=dialog], [role=alertdialog], [aria-modal=true], [role=menu]") !== null,
  };
}

/**
 * Listens to the page's key presses before any control sees them (capture), until the returned stop; `take` says whether it
 * took the press, which then goes no further (a focused button doesn't press too). `keys` are those it may take; only the native
 * part needs them said ahead. `panel`: it listens for an open panel that is no dialog of the system's, so the page's keys rest.
 */
export function listenKeys(
  take: (press: PageKeyPress, place: KeyPlace) => boolean,
  keys: readonly string[] = [],
  panel = false,
): () => void {
  if (typeof window === "undefined" || typeof window.addEventListener !== "function")
    return listenHardwareKeys({ keys, take, panel });
  const press = (event: KeyboardEvent) => {
    if (!take(event, keyPlace())) return;
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener("keydown", press, true);
  return () => window.removeEventListener("keydown", press, true);
}

/** Esc and Alt + Left go back, where there is a page or sheet to close. */
export function useBackKeys(): void {
  useEffect(() => {
    if (!takesKeys()) return;
    return listenKeys((press, place) => {
      if (!isBackKey(press, place) || !router.canGoBack()) return false;
      router.back();
      return true;
    }, BACK_KEYS);
  }, []);
}

/**
 * Ctrl + 1 to 9 and Ctrl + K (`pageShortcut`) while `active` (no sheet or flashcard session over the page). `open` opens a page as
 * ≡ does, whose list `other` shortens (`menuPages`).
 */
export function usePageShortcuts(active: boolean, other: boolean, open: (href: string) => void): void {
  useEffect(() => {
    if (!active || !takesKeys()) return;
    const { study, campus } = menuPages(other);
    const pages = [...study, ...campus, SETTINGS_PAGE].map((page) => page.href);
    return listenKeys((press, place) => {
      const shortcut = pageShortcut(press, place);
      const href = shortcut?.kind === "search" ? "/studium/suche" : shortcut && pages[shortcut.index];
      if (!href) return false;
      open(href);
      return true;
    }, PAGE_KEYS);
  }, [active, other, open]);
}
