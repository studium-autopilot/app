import type { ConnectionsSnapshot } from "../../state/connections";

/** Where the capsule left of ≡'s place is drawn: over the pages, or over a sheet (`SheetSyncNote`). */
export type CapsulePlace = "pages" | "sheet";

export interface CapsuleInput {
  /** The Windows app's screens (`desktopScreens`). */
  desktop: boolean;
  place: CapsulePlace;
  /** A sync note is drawn (`syncNote.ts`). */
  note: boolean;
  refresh: Pick<ConnectionsSnapshot["refresh"], "running" | "silent">;
}

/**
 * What the capsule shows: the sync note while one is drawn; in the Windows app, where a mouse can't pull, "Aktualisieren" over
 * the pages while there is none (`RefreshButton`). Over a sheet, which covers the pages and has no ≡, only the Windows app
 * draws it, since only there a refresh starts in a sheet (F5 in a field): the note, or "Aktualisieren" with its spinner while
 * the refresh runs and its note isn't up yet; a refresh of the app's own shows nothing there. iOS refreshes from a page's pull and shows the note over the pages alone.
 */
export function capsule({ desktop, place, note, refresh }: CapsuleInput): "note" | "button" | null {
  if (place === "sheet" && !desktop) return null;
  if (note) return "note";
  if (!desktop) return null;
  return place === "pages" || (refresh.running && !refresh.silent) ? "button" : null;
}
