import { REGULAR_WIDTH } from "../../ui/tokens";

/**
 * How the way around the app is drawn: the bar at a phone's bottom, its five tabs at the side of a phone on its side (`tabs`), or a
 * sidebar with every page, `narrow` (a symbol over its word) or `wide` (with the semester's modules).
 */
export type NavForm = "bar" | "tabs" | "narrow" | "wide";
/** The student's choice between the two sidebars, or null: by the window. */
export type SideChoice = "wide" | "narrow" | null;

/** The five tabs name a part of the pages; the rest stands on top of Einstellungen (`bars.ts`). */
export const isFive = (form: NavForm) => form === "bar" || form === "tabs";

export const NARROW_WIDTH = 76;
/** 1366 − 216 leaves a 12.9" iPad in landscape the 1150 pt at which a module page still stands in two columns. */
export const WIDE_WIDTH = 216;
/** From this window on the wide sidebar is the default. */
const WIDE_FROM = 1366;
/** From this window on the wide one leaves an iPad's page beside it, so the student may choose. */
const CHOICE_FROM = WIDE_WIDTH + REGULAR_WIDTH;
const NARROW_FROM = NARROW_WIDTH + REGULAR_WIDTH;
/** Lower than this a window wider than tall is a phone on its side: a bar would take a sixth of its height. */
const LOW = 500;
/** From this text size on (AX1) the names no longer fit the wide sidebar. */
const LARGE_TEXT = 1.6;

export interface NavWindow {
  width: number;
  height: number;
  fontScale: number;
}

export const mayChoose = ({ width, height, fontScale }: NavWindow) =>
  width >= CHOICE_FROM && height >= LOW && fontScale < LARGE_TEXT;

export function navForm(window: NavWindow, choice: SideChoice): NavForm {
  const { width, height } = window;
  if (height < LOW && width > height) return "tabs";
  if (width < NARROW_FROM) return "bar";
  if (!mayChoose(window)) return "narrow";
  return choice ?? (width >= WIDE_FROM ? "wide" : "narrow");
}

/** The bar's words grow less than the page's text: five stand beside each other. */
export const barScale = (width: number, fontScale: number) => Math.min(Math.max(fontScale, 1), width < 360 ? 1.2 : 1.3);
export const barHeight = (scale: number) => (scale > 1.1 ? 68 : 58);
/** The home indicator's room on an iPhone (34), an iPad (20) and Android's swipe handle (24); deeper stand Android's three buttons. */
const SWIPE_ROOM = 34;
/** The handle's upper edge above the window's (Android 14, iPad 12) and a gap. */
const OVER_HANDLE = 18;
/** Between the bar and the window's edge: into the swipe handle's room but clear of it, as the system's own bar stands. */
export function barBottom(insetBottom: number): number {
  if (insetBottom > SWIPE_ROOM) return insetBottom + 8;
  return insetBottom > 0 ? Math.max(insetBottom - 12, OVER_HANDLE) : 12;
}
/** Where a page's last row ends above the window's bottom edge: 16 pt over the bar. */
export const barClear = (insetBottom: number, scale: number) => barBottom(insetBottom) + barHeight(scale) + 16;
