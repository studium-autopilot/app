/** The words of the refresh log (Einstellungen › Unterlagen und Daten › Aktualisierungen) that stand without a run. */
import type { RefreshRun } from "../../state/connections";

/** The line in place of the list while nothing has been logged: on a new install, before its first refresh ends. */
export function emptyLogText(runs: readonly RefreshRun[]): string | null {
  return runs.length === 0 ? "Noch keine Aktualisierung." : null;
}

/**
 * A run's part when the system ended the background refresh before it was done (`RefreshRun.expired`): iOS on an iPhone or
 * iPad, "das System" on Android (`os`, `Platform.OS`).
 */
export const expiredWord = (os = "ios"): string => (os === "android" ? "vom System beendet" : "von iOS beendet");

/** The row in Unterlagen und Daten that opens the log: its title and line, and the run whose time it states ("Noch nie" without one). */
export interface RefreshRowText {
  title: string;
  detail: string;
  last: RefreshRun | null;
}

/**
 * The row's words; `runs` are newest first. On iOS the last refresh the app ran on its own. The Windows app (`desktop`) does
 * so only from the Store, and seldom beside its refreshes while it is open, so there the row names the log it opens and states the last refresh of any kind.
 */
export function refreshRowText(runs: readonly RefreshRun[], desktop: boolean): RefreshRowText {
  if (desktop)
    return { title: "Aktualisierungen", detail: "Wann und wie die App aktualisiert hat", last: runs[0] ?? null };
  return {
    title: "Im Hintergrund",
    detail: "Wann die App von selbst aktualisiert hat",
    last: runs.find((run) => run.kind === "background") ?? null,
  };
}
