/** The Postfach's keys in the Windows app: single letters, as mail programs have them, while nothing is being typed. */
import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";
import { desktopScreens } from "../../native/desktopPlatform";
import type { KeyPlace, PageKeyPress } from "../../runtime/pageKeys";
import { listenKeys } from "../../runtime/usePageKeys";

export type MailKey = "older" | "newer" | "reply" | "replyAll" | "forward" | "unread" | "delete" | "new";

const KEYS: Readonly<Record<string, MailKey>> = {
  j: "older",
  k: "newer",
  r: "reply",
  a: "replyAll",
  w: "forward",
  u: "unread",
  delete: "delete",
  n: "new",
};

/** What the press asks for; null in a field or a dialog, with a modifier or for a held key, which would delete one mail after another. */
export function mailKeyOf(press: PageKeyPress, place: KeyPlace): MailKey | null {
  if (press.ctrlKey || press.metaKey || press.altKey || press.shiftKey || press.repeat || press.isComposing)
    return null;
  if (place.editing || place.dialog) return null;
  return KEYS[press.key.toLowerCase()] ?? null;
}

/** Ctrl + Enter sends, also from the text, but not while an input method still composes a word: the text lacks it. */
export const isSendKey = (press: PageKeyPress): boolean =>
  press.key === "Enter" &&
  press.ctrlKey &&
  !(press.altKey || press.shiftKey || press.metaKey || press.repeat || press.isComposing);

/** Runs the handlers while their page is in view; a key without one goes on to the page's other listeners. */
export function useMailKeys(handlers: Partial<Record<MailKey, (() => void) | undefined>>): void {
  const latest = useRef(handlers);
  latest.current = handlers;
  useFocusEffect(
    useCallback(() => {
      if (!desktopScreens()) return;
      return listenKeys((press, place) => {
        const key = mailKeyOf(press, place);
        const run = key ? latest.current[key] : undefined;
        run?.();
        return run !== undefined;
      });
    }, []),
  );
}
