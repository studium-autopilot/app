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

/** Whether Windows shows this app's widgets: in the Store package on Windows 11, which the harness shows, as `remindersWhenClosed`. */
export const windowsWidgetBoard = (): boolean => desktopBridge()?.widgetBoard !== "none";

/** Whether Windows' widget board is too old to show them. */
export const widgetBoardOld = (): boolean => desktopBridge()?.widgetBoard === "old";

/**
 * Darstellung for the Windows app's window: react-native-web has no `Appearance.setColorScheme`, and its `useColorScheme` follows
 * the page's `prefers-color-scheme`, which the main process sets for Hell and Dunkel. Outside the app nothing (the harness takes
 * `--dark` from Playwright).
 */
export const setWindowAppearance = (appearance: DesktopAppearance): void =>
  void desktopBridge()
    ?.window.setAppearance(appearance)
    .catch(() => undefined);

/**
 * Runs `flush` when the Windows app's window closes, before it does (the main process waits at most 5 s: docs/desktop.md › Sync
 * relay). Outside the app nothing. Returns the unsubscribe.
 */
export const onWindowClosing = (flush: () => Promise<void>): (() => void) =>
  desktopBridge()?.relay.onQuitting(flush) ?? (() => undefined);

/**
 * Runs `open` with the page of a notification the student clicked or of a link that opened the app, also one from before the page
 * had loaded. Outside the app nothing. Returns the unsubscribe.
 */
export const onOpenedFromOutside = (open: (route: string) => void): (() => void) => {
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
