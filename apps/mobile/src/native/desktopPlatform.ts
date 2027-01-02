/** Whether the page runs inside the Windows app (`apps/desktop`, docs/desktop.md): never in the iOS app. The web build's answer: `desktopPlatform.web.ts`. */
export const insideDesktopApp = (): boolean => false;

/** Whether the screens take the Windows app's words and controls (`desktopPlatform.web.ts`): never in the iOS app. */
export const desktopScreens = (): boolean => false;

/** Whether reminders ring while the app is closed (`desktopPlatform.web.ts`): on the phones always. */
export const remindersWhenClosed = (): boolean => true;

/** The Windows app's refresh while it is closed (`desktopPlatform.web.ts`); the phones' is `services/backgroundTask.ts`. */
export const refreshWithoutWindow = (_refresh: () => Promise<void>, _shown: () => Promise<void>): void => undefined;
export const keepRefreshing = (_on: boolean): void => undefined;
/** Whether there is a window to draw in: on the phones always. */
export const useWindowShown = (): boolean => true;

/** Darstellung for the Windows app's window (`desktopPlatform.web.ts`): iOS takes `Appearance.setColorScheme` alone. */
export const setWindowAppearance = (_appearance: "system" | "light" | "dark"): void => undefined;

/** The Windows app's page has drawn its first screen, and when the fix of it that runs was made (`desktopPlatform.web.ts`): expo-updates knows both on the phones. */
export const pageDrawn = (): void => undefined;
export const pageMadeAt = (): number | null => null;

/** The Windows app's window closing (`desktopPlatform.web.ts`): never in the iOS app. Returns the unsubscribe. */
export const onWindowClosing =
  (_flush: () => Promise<void>): (() => void) =>
  () =>
    undefined;

/** A click on one of the Windows app's notifications (`desktopPlatform.web.ts`): the phones have their own ways. Returns the unsubscribe. */
export const onNotificationOpened =
  (_open: (route: string) => void): (() => void) =>
  () =>
    undefined;

/** The Windows app's window size (`desktopPlatform.web.ts`): no such window in the iOS app, which follows the system's text size. */
export const windowZoom = async (
  _change: "in" | "out" | "reset" | "get",
): Promise<{ percent: number; smaller: boolean; larger: boolean } | null> => null;
