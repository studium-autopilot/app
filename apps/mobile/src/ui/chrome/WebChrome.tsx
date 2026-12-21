import type { ViewStyle } from "react-native";

/**
 * The browser's own parts of the page (scroll bars, the keyboard focus ring) in the app's colours: only the web export and the
 * Windows app have them (`WebChrome.web.tsx`); iOS and Android draw nothing here.
 */
export function WebChrome(): null {
  return null;
}

/** A page's scroll view: on the web its scroll bar's room is kept whether or not it scrolls (`WebChrome.web.tsx`). */
export const PAGE_SCROLL: ViewStyle | null = null;

/** A scroll view whose column stands in the window's middle, under a head that doesn't scroll (`WebChrome.web.tsx`). */
export const CENTRED_SCROLL: ViewStyle | null = null;
