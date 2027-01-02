/** Whether the page runs inside the Windows app (`apps/desktop`, docs/desktop.md): never in the iOS app. The web build's answer: `desktopPlatform.web.ts`. */
export const insideDesktopApp = (): boolean => false;

/** Whether the screens take the Windows app's words and controls (`desktopPlatform.web.ts`): never in the iOS app. */
export const desktopScreens = (): boolean => false;

/** Whether reminders ring while the app is closed (`desktopPlatform.web.ts`): on the phones always. */
export const remindersWhenClosed = (): boolean => true;

/** Whether Windows shows this app's widgets (`desktopPlatform.web.ts`): asked of the Windows app alone. */
export const windowsWidgetBoard = (): boolean => false;

/** Whether Windows' widget board is too old to show them (`desktopPlatform.web.ts`). */
export const widgetBoardOld = (): boolean => false;

/** Darstellung for the Windows app's window (`desktopPlatform.web.ts`): iOS takes `Appearance.setColorScheme` alone. */
export const setWindowAppearance = (_appearance: "system" | "light" | "dark"): void => undefined;

/** The Windows app's window closing (`desktopPlatform.web.ts`): never in the iOS app. Returns the unsubscribe. */
export const onWindowClosing =
  (_flush: () => Promise<void>): (() => void) =>
  () =>
    undefined;

/** A click on one of the Windows app's notifications, or a link to it (`desktopPlatform.web.ts`): the phones have their own ways. Returns the unsubscribe. */
export const onOpenedFromOutside =
  (_open: (route: string) => void): (() => void) =>
  () =>
    undefined;

/** The Windows app's window size (`desktopPlatform.web.ts`): no such window in the iOS app, which follows the system's text size. */
export const windowZoom = async (
  _change: "in" | "out" | "reset" | "get",
): Promise<{ percent: number; smaller: boolean; larger: boolean } | null> => null;
