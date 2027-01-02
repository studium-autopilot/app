/**
 * The window's size, as a browser's zoom: Strg + Plus and Strg + Minus step it, Strg + 0 sets it back, Strg and the mouse wheel
 * step it too, and Darstellung › Größe shows and steps it (`ipc.ts`). The text size set in Windows comes on top: Chromium
 * draws the whole page larger by it on its own (measured in the package: 150 % there is 1.5 here at 100 %). Chromium keeps the size for the app's origin across restarts on its own (tried with
 * `app://studium/`). The window's least width grows with the size (`minimumWidth`), so the page never gets narrower than at 100 %.
 */
import type { DesktopZoom, DesktopZoomChange } from "@studium-autopilot/bridge";

const SMALLEST = 0.8;
const LARGEST = 2;
const CLOSE = 0.001;
/** The sizes the steps go through: a browser's from 80 % to 200 %; under 80 % the text is too small to read. */
export const ZOOM_STEPS: readonly number[] = [SMALLEST, 0.9, 1, 1.1, 1.25, 1.5, 1.75, LARGEST];

/** The size after a step from `factor` (any factor, also one between the steps). */
export function zoomed(factor: number, change: DesktopZoomChange): number {
  if (change === "reset") return 1;
  if (change === "in") return ZOOM_STEPS.find((step) => step > factor + CLOSE) ?? LARGEST;
  return [...ZOOM_STEPS].reverse().find((step) => step < factor - CLOSE) ?? SMALLEST;
}

/** What Electron's `before-input-event` says of a key. */
export interface KeyInput {
  type: string;
  key: string;
  code: string;
  control: boolean;
  alt: boolean;
  meta: boolean;
}

/**
 * The zoom a key asks for: Strg with Plus, Minus or 0, on the main keys or the number pad (Strg + Shift + = is Plus on a US
 * keyboard, and Strg + = too, as browsers take it). Not with Alt: Strg + Alt is AltGr on a German keyboard.
 */
export function zoomKey(input: KeyInput): DesktopZoomChange | null {
  if (input.type !== "keyDown" || !input.control || input.alt || input.meta) return null;
  if (input.key === "+" || input.key === "=" || input.code === "NumpadAdd") return "in";
  if (input.key === "-" || input.code === "NumpadSubtract") return "out";
  if (input.key === "0" || input.code === "Numpad0") return "reset";
  return null;
}

/** The size as the page shows it: whole percent, and whether a step down or up is left. */
export const zoomOf = (factor: number): DesktopZoom => ({
  percent: Math.round(factor * 100),
  smaller: factor > SMALLEST + CLOSE,
  larger: factor < LARGEST - CLOSE,
});

/** Steps the page's size (`change`), or only reads it (null); the size after it. */
export function zoomStep(
  page: { getZoomFactor(): number; setZoomFactor(factor: number): void },
  change: DesktopZoomChange | null,
): DesktopZoom {
  const factor = change ? zoomed(page.getZoomFactor(), change) : page.getZoomFactor();
  if (change) page.setZoomFactor(factor);
  return zoomOf(factor);
}

/**
 * The window's least width at a size: as wide as `base` (the least width at 100 %, the narrowest the screens are laid out for)
 * in the page's own points, so at 200 % a window snapped narrow doesn't leave the page half that.
 */
export const minimumWidth = (zoom: DesktopZoom, base: number): number => Math.ceil((base * zoom.percent) / 100);
