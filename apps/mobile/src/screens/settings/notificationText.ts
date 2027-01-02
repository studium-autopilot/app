/**
 * Why "Mitteilungen erlauben" is off and can't be switched on here: the student turned them off (or refused them) in the phone's
 * settings, which the row opens. Windows never says so (`desktopNotifier.ts`).
 */
export const deniedText = (system: "ios" | "android"): string =>
  `In den ${system === "android" ? "Android" : "iOS"}-Einstellungen ausgeschaltet`;

/** Under "Mitteilungen erlauben": what rings, and in the Windows app (`desktop`) when, as it must run for it (docs/desktop.md). */
export const allowDetail = (desktop: boolean): string =>
  desktop
    ? "Solange die App offen ist, auch minimiert. Verpasstes der letzten 24 Stunden kommt beim nächsten Start."
    : "Pflichtfristen, Prüfungen, Unterlagen und Änderungen";

/** When "Neue Unterlagen" rings; the Windows app (`desktop`) has no background refresh. */
export const newDocumentsDetail = (desktop: boolean): string =>
  desktop ? "Wenn du gerade in einem anderen Fenster bist" : "Nach einer Aktualisierung im Hintergrund";
