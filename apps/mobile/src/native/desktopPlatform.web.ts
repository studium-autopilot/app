import { useEffect, useState } from "react";
import { desktopBridge, type DesktopAppearance, type DesktopZoom, type DesktopZoomChange } from "./desktopBridge";

/** Whether the page runs inside the Windows app (`apps/desktop`, docs/desktop.md): its preload handed over the bridge. In a browser, false. */
export const insideDesktopApp = (): boolean => desktopBridge() !== null;

/**
 * The web harness's `?saDesktop=1` (`scripts/web-shot.mjs --desktop`), read once as the page loads: the router changes the address
 * later. It gives the screens the Windows app's words and controls, not its bridge: the data stays the demo's.
 */
const harnessDesktop =
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get("saDesktop") === "1";

/**
 * Whether the screens take the Windows app's words and controls (where the documents are, the refresh button beside ≡): inside
 * it, or in the web harness asked to show them.
 */
export const desktopScreens = (): boolean => harnessDesktop || insideDesktopApp();

/** Whether reminders ring while the app is closed: in the Store package, which the harness shows, not in the installer's app. */
export const remindersWhenClosed = (): boolean => desktopBridge()?.remindersWhenClosed ?? true;

/**
 * Windows started the app without a window to refresh (docs/desktop.md › Refresh while closed): runs `refresh`, and the app quits
 * after it. `shown` runs when the student opens the app meanwhile. At any other start nothing.
 */
export function refreshWithoutWindow(refresh: () => Promise<void>, shown: () => Promise<void>): void {
  const background = desktopBridge()?.background;
  if (!background?.started) return;
  background.onShown(() => void shown().catch(() => undefined));
  void refresh()
    .catch(() => undefined)
    .then(() => background.done())
    .catch(() => undefined);
}

/** Whether Windows starts the app for a refresh while it is closed. */
export const keepRefreshing = (on: boolean): void =>
  void desktopBridge()
    ?.background.keep(on)
    .catch(() => undefined);

/** False while the app refreshes without a window: no screen then draws, nor asks for what only a screen needs (the mailbox). */
export function useWindowShown(): boolean {
  const background = desktopBridge()?.background;
  const [shown, setShown] = useState(background?.started !== true);
  useEffect(() => background?.onShown(() => setShown(true)), [background]);
  return shown;
}

/**
 * Darstellung for the Windows app's window: react-native-web has no `Appearance.setColorScheme`, and its `useColorScheme` follows
 * the page's `prefers-color-scheme`, which the main process sets for Hell and Dunkel. Outside the app nothing (the harness takes
 * `--dark` from Playwright).
 */
export const setWindowAppearance = (appearance: DesktopAppearance): void =>
  void desktopBridge()
    ?.window.setAppearance(appearance)
    .catch(() => undefined);

/** Tells the Windows app that the page has drawn its first screen: an urgent fix of the page that never does is given up. */
export const pageDrawn = (): void =>
  void desktopBridge()
    ?.window.drawn()
    .catch(() => undefined);

/** When the urgent fix of the page that runs was made, in ms; null for the page the app was installed with, and outside the app. */
export const pageMadeAt = (): number | null => desktopBridge()?.pageMadeAt ?? null;

/**
 * Runs `flush` when the Windows app's window closes, before it does (the main process waits at most 5 s: docs/desktop.md › Sync
 * relay). Outside the app nothing. Returns the unsubscribe.
 */
export const onWindowClosing = (flush: () => Promise<void>): (() => void) =>
  desktopBridge()?.relay.onQuitting(flush) ?? (() => undefined);

/**
 * Runs `open` with the page of a notification the student clicked, also one clicked before the page had loaded. Outside the app
 * nothing. Returns the unsubscribe.
 */
export const onNotificationOpened = (open: (route: string) => void): (() => void) => {
  const notifications = desktopBridge()?.notifications;
  if (!notifications) return () => undefined;
  const take = () =>
    void notifications.takeOpened().then(
      (route) => route !== null && open(route),
      () => undefined,
    );
  take();
  return notifications.onOpened(take);
};

/**
 * The Windows app's window size after `change` (Darstellung › Größe, `apps/desktop/src/main/zoom.ts`), or only read ("get").
 * Outside the app null: there is no window to size.
 */
export const windowZoom = async (change: DesktopZoomChange | "get"): Promise<DesktopZoom | null> =>
  desktopBridge()?.window.zoom(change) ?? null;
