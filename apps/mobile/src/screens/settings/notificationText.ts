/** The system whose settings hold the app's notifications: the phone's or the PC's. */
export type NotificationSystem = "ios" | "android" | "windows";

/**
 * Why "Mitteilungen erlauben" is off and can't be switched on here: on iOS and Android the student turned them off (or refused
 * them) in the system's settings, which the row opens; the Windows app has none yet (docs/desktop.md › Not in the Windows app yet),
 * and no setting of Windows changes that.
 */
export const deniedText = (system: NotificationSystem): string =>
  system === "windows"
    ? "Gibt es in der Windows-App noch nicht"
    : `In den ${system === "android" ? "Android" : "iOS"}-Einstellungen ausgeschaltet`;

/** When "Neue Unterlagen" rings; the Windows app (`desktop`) has no background refresh. */
export const newDocumentsDetail = (desktop: boolean): string =>
  desktop ? "Nach einer Aktualisierung" : "Nach einer Aktualisierung im Hintergrund";
