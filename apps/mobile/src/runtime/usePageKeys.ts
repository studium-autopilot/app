/**
 * The page's key listeners for the Windows app's keys (`pageKeys.ts`). Only where there is a page: the iOS app has no `window`
 * listeners, and nothing listens there.
 */
import { router } from "expo-router";
import { useEffect } from "react";
import { openPage } from "./navigation";
import { isBackKey, pageShortcut, type KeyPlace } from "./pageKeys";
import { menuPages, SETTINGS_PAGE } from "./pages";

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
 * took the press, which then goes no further (a focused button doesn't press too). Nothing where there is no page.
 */
export function listenKeys(take: (press: KeyboardEvent, place: KeyPlace) => boolean): () => void {
  if (typeof window === "undefined" || typeof window.addEventListener !== "function") return () => undefined;
  const press = (event: KeyboardEvent) => {
    if (!take(event, keyPlace())) return;
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener("keydown", press, true);
  return () => window.removeEventListener("keydown", press, true);
}

/** Esc and Alt + Left go back while `active` (the Windows app's screens), where there is a page or sheet to close. */
export function useBackKeys(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    return listenKeys((press, place) => {
      if (!isBackKey(press, place) || !router.canGoBack()) return false;
      router.back();
      return true;
    });
  }, [active]);
}

/**
 * Ctrl + 1 to 9 and Ctrl + K (`pageShortcut`) while `active` (the Windows app's screens, no sheet or flashcard session over the
 * page). A page opens as from ≡, whose list `other` shortens (`menuPages`).
 */
export function usePageShortcuts(active: boolean, other: boolean): void {
  useEffect(() => {
    if (!active) return;
    const { study, campus } = menuPages(other);
    const pages = [...study, ...campus, SETTINGS_PAGE].map((page) => page.href);
    return listenKeys((press, place) => {
      const shortcut = pageShortcut(press, place);
      const href = shortcut?.kind === "search" ? "/studium/suche" : shortcut && pages[shortcut.index];
      if (!href) return false;
      openPage(href);
      return true;
    });
  }, [active, other]);
}
