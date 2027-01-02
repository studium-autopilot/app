/** The one window's size (`zoom.ts`), stepped by the keys, the mouse wheel and Darstellung › Größe. */
import type { BrowserWindow } from "electron";
import type { DesktopZoom, DesktopZoomChange } from "@studium-autopilot/bridge";
import { MIN_WIDTH } from "./window";
import { minimumWidth, zoomKey, zoomStep } from "./zoom";

/**
 * Strg + Plus, Minus and 0, and Strg with the wheel (which Electron leaves to the app), step the size; the window's least width
 * follows it, also for the size Chromium kept from the last start. Returns the step itself, for the page's own buttons.
 */
export function sizeWindow(window: BrowserWindow, start: number): (change: DesktopZoomChange | null) => DesktopZoom {
  const zoomWindow = (change: DesktopZoomChange | null) => {
    const zoom = zoomStep(window.webContents, change, start);
    const least = minimumWidth(zoom, MIN_WIDTH);
    window.setMinimumSize(least, window.getMinimumSize()[1] ?? 0);
    const [width = 0, height = 0] = window.getSize();
    if (width < least && !window.isMaximized() && !window.isFullScreen()) window.setSize(least, height);
    return zoom;
  };
  window.webContents.on("before-input-event", (event, input) => {
    const change = zoomKey(input);
    if (!change) return;
    event.preventDefault();
    zoomWindow(change);
  });
  window.webContents.on("zoom-changed", (_event, direction) => void zoomWindow(direction));
  window.webContents.on("did-finish-load", () => void zoomWindow(null));
  return zoomWindow;
}
