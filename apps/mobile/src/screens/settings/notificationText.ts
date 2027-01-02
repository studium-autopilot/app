/**
 * Why "Mitteilungen erlauben" is off and can't be switched on here: the student turned them off (or refused them) in the phone's
 * settings, which the row opens. Windows never says so (`desktopNotifier.ts`).
 */
export const deniedText = (system: "ios" | "android"): string =>
  `In den ${system === "android" ? "Android" : "iOS"}-Einstellungen ausgeschaltet`;

/** Under "Mitteilungen erlauben": what rings, and in the Windows app (`desktop`) when: closed too, or only while it runs (docs/desktop.md). */
export const allowDetail = (desktop: boolean, whenClosed: boolean): string => {
  if (!desktop) return "Pflichtfristen, Prüfungen, Unterlagen und Änderungen";
  return whenClosed
    ? "Auch wenn die App geschlossen ist. War der PC aus, kommt Verpasstes der letzten 24 Stunden nach dem Einschalten."
    : "Solange die App offen ist, auch minimiert. Verpasstes der letzten 24 Stunden kommt beim nächsten Start.";
};

/** When "Neue Unterlagen" rings; the Windows app (`desktop`) has no background refresh. */
export const newDocumentsDetail = (desktop: boolean): string =>
  desktop ? "Wenn du gerade in einem anderen Fenster bist" : "Nach einer Aktualisierung im Hintergrund";
