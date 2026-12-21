import { useEffect } from "react";
import type { ViewStyle } from "react-native";
import { useTheme } from "../tokens/useTheme";
import { webChromeCss } from "./webChromeCss";

const STYLE_ID = "sa-web-chrome";

/**
 * The browser's own parts of the page in the app's colours (`webChromeCss`), following the theme: one `<style>` in the page's
 * head, rewritten when the appearance or the colour set changes. Mounted once, at the root.
 */
export function WebChrome(): null {
  const { colors } = useTheme();
  useEffect(() => {
    const { document } = globalThis;
    const sheet =
      document.getElementById(STYLE_ID) ??
      document.head.appendChild(Object.assign(document.createElement("style"), { id: STYLE_ID }));
    sheet.textContent = webChromeCss({ thumb: colors.faint, focus: colors.accentText, gap: colors.card });
  }, [colors.faint, colors.accentText, colors.card]);
  return null;
}

/**
 * A page's scroll view keeps its scroll bar's room whether or not it scrolls, so a page's column stands where it stood when the
 * next page (or the same one, grown) gets a scroll bar, instead of moving sideways.
 */
export const PAGE_SCROLL = { scrollbarGutter: "stable" } as unknown as ViewStyle;

/**
 * A centred column under a head that doesn't scroll (the welcome's steps under their progress bar): the room on both sides, so
 * the column stays centred under the head. Not for columns of fixed widths across the window (the wide welcome): they would
 * lose the room on both sides.
 */
export const CENTRED_SCROLL = { scrollbarGutter: "stable both-edges" } as unknown as ViewStyle;
